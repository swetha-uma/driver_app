import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import AppText from '../../../components/common/AppText';
import ErrorText from '../../../components/common/ErrorText';
import {
  fetchTeacherLateNotices,
  fetchTeacherLeaveRequests,
  fetchTeacherNotificationInbox,
  markTeacherNotificationRead,
} from '../api/teacherApi';
import { formatLateDuration } from '../utils/formatLateDuration';
import { submitDeadlineLine } from '../utils/submitDeadlineLine';
import { colors } from '../../../theme/colors';
import { radii, shadows } from '../../../theme/theme';
import { spacing } from '../../../theme/spacing';

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'payroll', label: 'Payroll' },
  { id: 'late', label: 'Late reason' },
  { id: 'approved', label: 'Approved' },
  { id: 'request', label: 'Leave request' },
  { id: 'rejected', label: 'Rejected' },
  { id: 'cancelled', label: 'Cancelled' },
];

const STATUS_TONE = {
  APPROVED: { bg: colors.successBg, text: colors.successText, label: 'Approved' },
  PENDING: { bg: colors.warningBg, text: colors.warningText, label: 'Pending' },
  REJECTED: { bg: colors.errorBg, text: colors.errorText, label: 'Rejected' },
  SUBMITTED: { bg: colors.infoBg, text: colors.infoText, label: 'Submitted' },
  CANCELLED: { bg: colors.neutralBg, text: colors.neutralText, label: 'Cancelled' },
  PAYROLL: { bg: colors.infoBg, text: colors.infoText, label: 'Payroll' },
  INFO: { bg: colors.infoBg, text: colors.infoText, label: 'Update' },
  READ: { bg: colors.neutralBg, text: colors.neutralText, label: 'Read' },
};

function formatDay(iso) { // KAN-28 | Teacher App Module Requirement | Created by Swetha on 18 Nov 2026 | Staff late reason, leave, push ack dialog, and payroll late/leave review.
  if (!iso) return '';
  const d = new Date(`${String(iso).slice(0, 10)}T00:00:00`);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

function leaveFilter(status) {
  const s = String(status || '').toUpperCase();
  if (s === 'APPROVED') return 'approved';
  if (s === 'REJECTED') return 'rejected';
  if (s === 'CANCELLED') return 'cancelled';
  return 'request';
}

function leaveTitle(item) {
  const name = item.leaveTypeName || 'Leave';
  const s = String(item.status || '').toUpperCase();
  if (s === 'APPROVED') return `${name} approved`;
  if (s === 'REJECTED') return `${name} rejected`;
  if (s === 'CANCELLED') return `${name} cancelled`;
  return `${name} request`;
}

function leaveSubtitle(item) {
  const from = formatDay(item.fromDate);
  const to = formatDay(item.toDate || item.fromDate);
  const range = from === to ? from : `${from} → ${to}`;
  if (item.halfDay) {
    const session = String(item.halfDaySession || 'MORNING').toLowerCase();
    return `${range} · Half day ${session}`;
  }
  const days = item.totalDays != null ? ` · ${item.totalDays} day${Number(item.totalDays) === 1 ? '' : 's'}` : '';
  return `${range}${days}`;
}

function noticeSortKey(item) {
  // Prefer created/approved timestamps, then leave/attendance date, then id.
  const stamp = item.sortAt || item.date || '';
  const idPart = String(item.leaveId || item.id || '');
  return `${stamp}|${idPart}`;
}

function lateSubtitle(late) {
  if (late?.entryTime) {
    const duration = formatLateDuration(late.lateMinutes);
    return `Entered ${late.entryTime}${duration ? ` · Late by ${duration}` : ''}`;
  }
  return late?.pending ? 'Please submit why you were late' : 'Submitted';
}

function inboxFilter(type) {
  const t = String(type || '').toUpperCase();
  if (t === 'PAYROLL_LOP') return 'payroll';
  if (t === 'LATE_STATUS' || t === 'LATE_REASON') return 'late';
  if (t === 'LEAVE_STATUS') return 'request';
  return 'payroll';
}

function inboxStatus(row) {
  const t = String(row?.type || '').toUpperCase();
  const s = String(row?.status || '').toUpperCase();
  if (t === 'PAYROLL_LOP') return s === 'READ' ? 'READ' : 'PAYROLL';
  if (s === 'READ') return 'READ';
  return 'INFO';
}

function inboxSubtitle(row) {
  const t = String(row?.type || '').toUpperCase();
  if (t === 'PAYROLL_LOP') {
    return String(row?.status || '').toUpperCase() === 'READ'
      ? 'Payroll update · tap to view anytime'
      : 'Payroll LOP / leave update';
  }
  if (t === 'LATE_STATUS') return 'Late review update';
  if (t === 'LEAVE_STATUS') return 'Leave status update';
  return 'Notification';
}

function firstBodyLine(body) {
  const text = String(body || '').replace(/\r\n/g, '\n').trim();
  if (!text) return '';
  const line = text.split('\n').map((l) => l.trim()).find(Boolean);
  return line || '';
}

function payrollReviewBody(body) {
  const lines = String(body || '').replace(/\r\n/g, '\n').trim().split('\n').map((line) => line.trim()).filter(Boolean);
  // Remove leave-balance before/after figures (for example 1 → 0) from teacher review.
  return lines.map((line) => line.replace(/\s*\(\s*\d+(?:\.\d+)?\s*→\s*\d+(?:\.\d+)?\s*\)/g, '')).join('\n');
}

/** Build notice rows from leave + late + push inbox (payroll LOP kept after Mark as read). */
function buildNoticeItems(leaveRequests, lateNotices, inboxRows) {
  const items = [];

  // Why: PAYROLL_LOP / status pushes stay on Notice so staff can reopen details anytime
  (inboxRows || []).forEach((row) => {
    if (!row?.notificationId) return;
    const type = String(row.type || '').toUpperCase();
    items.push({
      id: `inbox-${row.notificationId}`,
      kind: 'inbox',
      filter: inboxFilter(type),
      title: row.title || 'Notification',
      subtitle: firstBodyLine(row.body) || inboxSubtitle(row),
      body: type === 'PAYROLL_LOP' ? payrollReviewBody(row.body) : (row.body || ''),
      status: inboxStatus(row),
      date: (row.createdAt || '').slice(0, 10),
      sortAt: row.createdAt || row.readAt || '',
      inboxType: type,
      notificationId: row.notificationId,
      // Why: only types that actually need an ack (reject/cancel/late-pending) show
      // Mark as read / Remind me later — an approve/info push never needs one, no matter
      // how long it stays unread.
      actionRequired: Boolean(row.actionRequired)
        && !['READ', 'STOPPED'].includes(String(row.status || '').toUpperCase()),
      // Why: real server-tracked read state — only inbox rows have one, so a
      // dedicated Unread section can show exactly which notices were snoozed/missed.
      unread: !['READ', 'STOPPED'].includes(String(row.status || '').toUpperCase()),
      attendanceDate: row.attendanceDate || null,
      openLate: type === 'LATE_REASON' && Boolean(row.actionRequired),
      deadlineLine: type === 'LATE_REASON' ? submitDeadlineLine(row.submitDeadline) : '',
    });
  });

  // Why: Notice lists every late day in the validity window (not Home today-only)
  (lateNotices || []).forEach((late) => {
    if (!late?.attendanceDate) return;
    const hasInboxLate = (inboxRows || []).some((row) =>
      String(row?.type || '').toUpperCase() === 'LATE_REASON'
      && row.attendanceDate === late.attendanceDate,
    );
    if (hasInboxLate) return;
    const pending = Boolean(late.pending);
    items.push({
      id: `late-${pending ? 'pending' : 'done'}-${late.attendanceDate}`,
      kind: 'late',
      filter: 'late',
      title: pending
        ? `Late reason pending — ${formatDay(late.attendanceDate)}`
        : `Late reason — ${formatDay(late.attendanceDate)}`,
      subtitle: lateSubtitle(late),
      body: late.existingReason || '',
      status: pending ? 'PENDING' : 'SUBMITTED',
      date: late.attendanceDate,
      sortAt: late.attendanceDate,
      openLate: pending,
      attendanceDate: late.attendanceDate,
      deadlineLine: pending ? submitDeadlineLine(late.submitDeadline) : '',
    });
  });

  (leaveRequests || []).forEach((req) => {
    items.push({
      id: `leave-${req.id}`,
      kind: 'leave',
      leaveId: req.id,
      filter: leaveFilter(req.status),
      title: leaveTitle(req),
      subtitle: leaveSubtitle(req),
      body: [
        req.reason,
        req.approverRemarks
          ? `${String(req.status).toUpperCase() === 'CANCELLED' ? 'Cancel reason' : 'Remark'}: ${req.approverRemarks}`
          : '',
      ]
        .filter(Boolean)
        .join('\n\n'),
      status: String(req.status || 'PENDING').toUpperCase(),
      date: req.fromDate || '',
      // Why: Notice must list newest activity first (approve/create), not leave-from date alone.
      sortAt: req.approvedAt || req.createdAt || req.fromDate || '',
      openLate: false,
    });
  });

  items.sort((a, b) => noticeSortKey(b).localeCompare(noticeSortKey(a)));
  return items;
}

function noticeIcon(item, action) {
  if (action || item.filter === 'late') return 'time';
  if (item.filter === 'payroll') return 'cash-outline';
  if (item.filter === 'approved') return 'checkmark-circle';
  if (item.filter === 'rejected') return 'close-circle';
  if (item.filter === 'cancelled') return 'ban';
  return 'document-text';
}

/** One notice row — plain for "Recent", amber-tagged for "Needs your action".
 * Why: every late-attendance notice gets the clock icon in the same amber
 * used for "Late" on the Attendance screen, whether pending or already submitted.
 */
function NoticeRow({ item, action, onPress }) {
  const tone = STATUS_TONE[item.status] || STATUS_TONE.INFO;
  const isLate = item.filter === 'late';
  const iconBg = action || isLate ? colors.warningBg : tone.bg;
  const iconColor = action || isLate ? colors.warningText : tone.text;
  return (
    <Pressable style={[styles.card, action && styles.cardAction]} onPress={onPress}>
      {action ? (
        <View style={styles.actionTag}>
          <AppText variant="caption" style={styles.actionTagText}>Action required</AppText>
        </View>
      ) : null}
      <View style={styles.cardRow}>
        <View style={[styles.cardIcon, { backgroundColor: iconBg }]}>
          <Ionicons name={noticeIcon(item, action)} size={22} color={iconColor} />
        </View>
        <View style={{ flex: 1 }}>
          <View style={styles.noticeTitleRow}>
            {item.unread ? <View style={styles.unreadDot} /> : null}
            <AppText variant="body" style={styles.noticeTitle}>
              {item.title}
            </AppText>
          </View>
          <AppText variant="caption" color={colors.textSecondary}>
            {item.subtitle}
          </AppText>
          {action && item.deadlineLine ? (
            <AppText variant="caption" color={colors.warningText}>
              {item.deadlineLine}
            </AppText>
          ) : null}
        </View>
        <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
      </View>
    </Pressable>
  );
}

/** Same compact single-row header as Attendance / Request leave / Settings —
 * icon avatar + plain title, no name (name only shows on Home and Profile).
 * Back button only shown on the detail (pushed) view.
 */
function NoticeHeaderCard({ onBack }) {
  return (
    <View style={styles.header}>
      {onBack ? (
        <Pressable onPress={onBack} style={styles.backWhite} hitSlop={8}>
          <Ionicons name="arrow-back" size={20} color={colors.white} />
        </Pressable>
      ) : null}
      <View style={styles.avatar}>
        <Ionicons name="notifications-outline" size={22} color={colors.primary} />
      </View>
      <AppText variant="title" color={colors.white} style={{ flex: 1, fontWeight: '700' }}>
        Notice
      </AppText>
    </View>
  );
}

/** Parent Notices-style detail for one leave/late item. */
function LeaveMessageDetail({ item, onBack, onOpenLate }) {
  const tone = STATUS_TONE[item.status] || STATUS_TONE.PENDING;
  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.detailContent} showsVerticalScrollIndicator={false}>
      <NoticeHeaderCard onBack={onBack} />

      <View style={styles.detailCard}>
        <View style={[styles.statusBadge, { backgroundColor: tone.bg }]}>
          <AppText variant="caption" style={{ color: tone.text, fontWeight: '700' }}>
            {tone.label}
          </AppText>
        </View>
        <AppText variant="heading" style={[styles.detailTitle, item.kind === 'inbox' && item.inboxType === 'PAYROLL_LOP' && styles.payrollDetailTitle]}>
          {item.title}
        </AppText>
        {item.kind === 'inbox' && item.inboxType === 'PAYROLL_LOP' ? (
          <View style={styles.payrollGeneratedHighlight}>
            <AppText variant="body" style={styles.payrollGeneratedText}>{firstBodyLine(item.body) || item.subtitle}</AppText>
          </View>
        ) : (
          <AppText variant="body" color={colors.textSecondary}>{item.subtitle}</AppText>
        )}
        <AppText variant="caption" color={colors.textSecondary} style={{ marginTop: spacing.xs }}>
          {item.date}
        </AppText>
        <View style={styles.messageBox}>
        <AppText variant="body" style={styles.messageText}>
            {item.body
              || (item.openLate ? 'Tap below to submit your late reason.' : 'No description added.')}
          </AppText>
        </View>
        {item.openLate && item.deadlineLine ? (
          <AppText variant="caption" color={colors.warningText} style={{ marginTop: spacing.xs }}>
            {item.deadlineLine}
          </AppText>
        ) : null}
        {item.openLate ? (
          <Pressable style={styles.lateCta} onPress={onOpenLate}>
            <AppText variant="button" color={colors.white}>
              Submit late reason
            </AppText>
          </Pressable>
        ) : null}
      </View>
    </ScrollView>
  );
}

/** Notice hub — live leave requests + late reason for this staff only. */
export default function MyLeavesScreen({ teacherToken, navigation, onUnreadCountChange }) {
  const [filter, setFilter] = useState('all');
  const [selected, setSelected] = useState(null);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!teacherToken) {
      setItems([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const [leaves, lates, inbox] = await Promise.all([
        fetchTeacherLeaveRequests(teacherToken).catch(() => []),
        fetchTeacherLateNotices(teacherToken).catch(() => []),
        fetchTeacherNotificationInbox(teacherToken),
      ]);
      onUnreadCountChange?.((Array.isArray(inbox) ? inbox : []).filter((row) =>
        !['READ', 'STOPPED'].includes(String(row?.status || '').toUpperCase()),
      ).length);
      setItems(
        buildNoticeItems(
          Array.isArray(leaves) ? leaves : [],
          Array.isArray(lates) ? lates : [],
          Array.isArray(inbox) ? inbox : [],
        ),
      );
    } catch (e) {
      setError(e.message || 'Could not load notices');
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [onUnreadCountChange, teacherToken]);

  useEffect(() => {
    // Load the notice feed when the Notice tab mounts.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  const rows = useMemo(() => {
    if (filter === 'all') return items;
    return items.filter((item) => item.filter === filter);
  }, [filter, items]);

  // Why: "Needs your action" is for late-attendance reasons only — a rejected
  // leave or a payroll update still needs acking, but it belongs in Recent.
  const actionRows = useMemo(() => rows.filter((item) => item.openLate), [rows]);
  // Why: snoozed/missed inbox pushes only ever showed as an aggregate badge count —
  // list them by name here so staff can tell which ones are still unread.
  const unreadRows = useMemo(
    () => rows.filter((item) => item.unread && !item.openLate),
    [rows],
  );
  const recentRows = useMemo(
    () => rows.filter((item) => !item.openLate && !item.unread),
    [rows],
  );

  const markInboxRead = useCallback(async (item) => {
    if (!item?.notificationId) return;
    // Why: move it out of Unread immediately, don't block opening it on the ack
    setItems((current) => current.map((row) => (
      row.id === item.id ? { ...row, unread: false } : row
    )));
    try {
      await markTeacherNotificationRead(teacherToken, item.notificationId);
    } catch {
      // Why: best-effort ping — the item still opens, and the next load() resyncs it
    }
    load();
  }, [teacherToken, load]);

  function handlePress(item) {
    if (item.kind === 'inbox' && item.unread) {
      markInboxRead(item);
    }
    if (item.openLate) {
      navigation.navigate('LateReason', { attendanceDate: item.attendanceDate });
      return;
    }
    if (item.kind === 'leave' && item.leaveId) {
      navigation.navigate('LeaveDetail', { id: item.leaveId });
      return;
    }
    // Why: inbox (PAYROLL_LOP) + late submitted open detail anytime
    setSelected(item);
  }

  if (selected) {
    return (
      <LeaveMessageDetail
        item={selected}
        onBack={() => setSelected(null)}
        onOpenLate={() => {
          const date = selected?.attendanceDate;
          setSelected(null);
          navigation.navigate('LateReason', { attendanceDate: date });
        }}
      />
    );
  }

  return (
    <View style={styles.screen}>
      <NoticeHeaderCard />

      <View style={styles.filterWrap}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filters}
        >
          {FILTERS.map((item) => {
            const active = filter === item.id;
            return (
              <Pressable
                key={item.id}
                onPress={() => setFilter(item.id)}
                style={[styles.filter, active && styles.filterActive]}
              >
                <AppText
                  variant="body"
                  color={active ? colors.white : colors.textPrimary}
                  style={styles.filterText}
                >
                  {item.label}
                </AppText>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={false} onRefresh={load} />}
        >
          {error ? (
            <ErrorText message={error} variant="body" color={colors.errorText} textStyle={{ textAlign: 'center' }} />
          ) : null}
          {actionRows.length > 0 ? (
            <>
              <AppText variant="caption" style={styles.sectionHeading}>
                Needs your action
              </AppText>
              {actionRows.map((item) => (
                <NoticeRow key={item.id} item={item} action onPress={() => handlePress(item)} />
              ))}
            </>
          ) : null}

          {unreadRows.length > 0 ? (
            <>
              <AppText variant="caption" style={styles.sectionHeading}>
                Unread
              </AppText>
              {unreadRows.map((item) => (
                <NoticeRow key={item.id} item={item} action={false} onPress={() => handlePress(item)} />
              ))}
            </>
          ) : null}

          {recentRows.length > 0 ? (
            <>
              <AppText variant="caption" style={styles.sectionHeading}>
                Recent
              </AppText>
              {recentRows.map((item) => (
                <NoticeRow key={item.id} item={item} action={false} onPress={() => handlePress(item)} />
              ))}
            </>
          ) : null}

          {!rows.length && !error ? (
            <AppText
              variant="body"
              color={colors.textSecondary}
              style={{ textAlign: 'center', marginTop: 40 }}
            >
              No notices for you yet
            </AppText>
          ) : null}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas },
  detailContent: { paddingBottom: spacing.xl, gap: spacing.md },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginHorizontal: spacing.md,
    marginTop: spacing.md,
    padding: spacing.md,
    borderRadius: radii.xl,
    backgroundColor: colors.primary,
    ...shadows.card,
  },
  backWhite: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.2)',
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.white,
  },
  filterWrap: {
    marginTop: spacing.md,
    marginBottom: spacing.xs,
  },
  filters: {
    paddingHorizontal: spacing.md,
    gap: spacing.sm,
    alignItems: 'center',
  },
  filter: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    borderRadius: radii.pill,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.card,
  },
  filterActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  filterText: { fontWeight: '600' },
  list: { padding: spacing.md, gap: spacing.sm, paddingBottom: spacing.xl },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  sectionHeading: {
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    fontSize: 11,
    color: colors.textSecondary,
    marginTop: spacing.xs,
  },
  card: {
    gap: spacing.sm,
    backgroundColor: colors.white,
    borderRadius: radii.xl,
    padding: spacing.md,
    ...shadows.card,
  },
  cardAction: {
    borderWidth: 1.5,
    borderColor: colors.warning,
  },
  cardRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  actionTag: {
    alignSelf: 'flex-start',
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radii.pill,
    backgroundColor: colors.warningBg,
  },
  actionTagText: { color: colors.warningText, fontWeight: '700' },
  cardIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primarySoft,
  },
  detailCard: {
    marginHorizontal: spacing.md,
    padding: spacing.md,
    borderRadius: radii.xl,
    backgroundColor: colors.white,
    ...shadows.card,
    gap: spacing.sm,
  },
  statusBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radii.pill,
  },
  detailTitle: { color: colors.textPrimary },
  payrollDetailTitle: { fontWeight: '400' },
  payrollGeneratedHighlight: {
    alignSelf: 'flex-start',
    backgroundColor: colors.infoBg,
    borderRadius: radii.md,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
  },
  payrollGeneratedText: { fontWeight: '400', color: colors.textPrimary },
  noticeTitle: { fontWeight: '400' },
  noticeTitleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  unreadDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary },
  messageBox: {
    marginTop: spacing.sm,
    padding: spacing.md,
    borderRadius: radii.lg,
    backgroundColor: colors.canvas,
  },
  messageText: { color: colors.textPrimary, lineHeight: 22 },
  lateCta: {
    marginTop: spacing.sm,
    backgroundColor: colors.primary,
    paddingVertical: spacing.md,
    borderRadius: radii.md,
    alignItems: 'center',
  },
});
