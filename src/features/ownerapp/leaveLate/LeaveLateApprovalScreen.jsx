import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';

import AppText from '../../../components/common/AppText';
import ErrorText from '../../../components/common/ErrorText';
import RequestsHeaderCard from '../components/RequestsHeaderCard';
import RequestCard from '../components/RequestCard';
import CalendarDatePicker from '../components/CalendarDatePicker';
import EmptyState from '../components/EmptyState';
import {
  approveOwnerLateRequest,
  approveOwnerLeaveRequest,
  fetchOwnerLateRequests,
  fetchOwnerLeaveRequests,
  rejectOwnerLateRequest,
  rejectOwnerLeaveRequest,
} from '../api/ownerApi';
import { matchesDateRange, matchesStatusFilter } from '../utils/ownerFilters';
import { colors } from '../../../theme/colors';
import { radii, shadows } from '../../../theme/theme';
import { spacing } from '../../../theme/spacing';

const STATUS_CHIPS = [
  { id: 'pending', label: 'Pending' },
  { id: 'approved', label: 'Approved' },
  { id: 'rejected', label: 'Rejected' },
];

function formatDay(iso) {
  if (!iso) return '';
  const d = new Date(`${String(iso).slice(0, 10)}T00:00:00`);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

function formatTime(value) {
  if (!value) return '—';
  const [rawHour, rawMinute] = String(value).split(':');
  const hour = Number(rawHour);
  const minute = Number(rawMinute);
  if (!Number.isInteger(hour) || !Number.isInteger(minute)) return String(value);
  const period = hour >= 12 ? 'PM' : 'AM';
  return `${hour % 12 || 12}:${String(minute).padStart(2, '0')} ${period}`;
}

function latePersonType(late) {
  return String(late.employeeType || '').toUpperCase() === 'TEACHER' ? 'Teacher' : 'Staff';
}

function buildLateRows(lates) {
  return (lates || []).map((late) => {
    const personType = latePersonType(late);
    return {
      id: `late-${late.id}`,
      kind: 'late',
      name: late.staffName || personType,
      roleTypeLabel: `${personType} · Late request`,
      status: String(late.status || 'PENDING').toUpperCase(),
      dateValue: late.attendanceDate,
      sourceId: late.id,
      reason: late.reason?.trim() || '',
      decisionNote: late.decisionRemarks?.trim() || '',
      cardFields: [
        { label: 'Date', value: formatDay(late.attendanceDate) },
        { label: 'Arriving at', value: formatTime(late.entryTime) },
      ],
    };
  });
}

function buildLeaveRows(leaves) {
  return (leaves || []).map((req) => {
    const from = formatDay(req.fromDate);
    const to = formatDay(req.toDate || req.fromDate);
    return {
      id: `leave-${req.id}`,
      kind: 'leave',
      name: req.staffName || 'Staff',
      roleTypeLabel: `${req.leaveTypeName || 'Leave'} request`,
      status: String(req.status || 'PENDING').toUpperCase(),
      dateValue: req.fromDate,
      sourceId: req.id,
      reason: req.reason?.trim() || '',
      decisionNote: req.decisionRemarks?.trim() || '',
      cardFields: [
        { label: 'From', value: from },
        { label: 'To', value: to },
      ],
    };
  });
}

function sortRows(rows) {
  return [...rows].sort((a, b) => {
    const aPending = a.status === 'PENDING';
    const bPending = b.status === 'PENDING';
    if (aPending !== bPending) return aPending ? -1 : 1;
    const dateOrder = String(b.dateValue || '').localeCompare(String(a.dateValue || ''));
    if (dateOrder !== 0) return dateOrder;
    return String(b.id).localeCompare(String(a.id));
  });
}

/** Owner screen — Late and Leave requests as separate tabs, decided inline on each card. */
export default function LeaveLateApprovalScreen({ ownerToken, pushTarget, onPushTargetHandled }) {
  const [activeTab, setActiveTab] = useState('late');
  const [lateRows, setLateRows] = useState([]);
  const [leaveRows, setLeaveRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [lateLoadError, setLateLoadError] = useState('');
  const [statusFilter, setStatusFilter] = useState('pending');
  const [dateFilter, setDateFilter] = useState({ from: null, to: null });
  const [busyId, setBusyId] = useState(null);
  const [actionError, setActionError] = useState('');

  const load = useCallback(async ({ silent = false } = {}) => {
    if (!ownerToken) {
      setLateRows([]);
      setLeaveRows([]);
      setLoading(false);
      return;
    }
    if (!silent) setLoading(true);
    if (!silent) setError('');
    try {
      const [leaveResult, lateResult] = await Promise.allSettled([
        fetchOwnerLeaveRequests(ownerToken),
        fetchOwnerLateRequests(ownerToken),
      ]);
      const leaves = leaveResult.status === 'fulfilled' ? leaveResult.value : [];
      const lates = lateResult.status === 'fulfilled' ? lateResult.value : [];
      setLateLoadError(
        lateResult.status === 'rejected'
          ? lateResult.reason?.message || 'Could not load late requests'
          : '',
      );
      setLateRows(sortRows(buildLateRows(lates)));
      setLeaveRows(sortRows(buildLeaveRows(leaves)));
    } catch (e) {
      if (!silent) setError(e.message || 'Could not load requests');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [ownerToken]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  useEffect(() => {
    if (loading || !pushTarget || pushTarget.tab !== 'leave') return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setActiveTab(pushTarget.entityType === 'LEAVE_REQUEST' ? 'leave' : 'late');
    setStatusFilter('pending');
    setDateFilter({ from: null, to: null });
    onPushTargetHandled?.();
  }, [loading, pushTarget, onPushTargetHandled]);

  const rows = activeTab === 'leave' ? leaveRows : lateRows;
  const pendingCount = useMemo(() => rows.filter((r) => r.status === 'PENDING').length, [rows]);
  const visible = useMemo(
    () => rows.filter((r) => matchesStatusFilter(r.status, statusFilter) && matchesDateRange(r.dateValue, dateFilter)),
    [rows, statusFilter, dateFilter],
  );

  const act = useCallback(
    async (row, action, remarks) => {
      // Why: a fast double-tap on Approve/Reject must not fire the request twice
      if (busyId) return;
      setBusyId(row.id);
      setActionError('');
      try {
        if (row.kind === 'leave') {
          if (action === 'approve') await approveOwnerLeaveRequest(ownerToken, row.sourceId, remarks);
          else await rejectOwnerLeaveRequest(ownerToken, row.sourceId, remarks);
        } else if (action === 'approve') {
          await approveOwnerLateRequest(ownerToken, row.sourceId, remarks);
        } else {
          await rejectOwnerLateRequest(ownerToken, row.sourceId, remarks);
        }
        await load({ silent: true });
      } catch (e) {
        setActionError(e.message || 'Could not update request');
      } finally {
        setBusyId(null);
      }
    },
    [ownerToken, load, busyId],
  );

  return (
    <View style={styles.screen}>
      <RequestsHeaderCard
        icon="time-outline"
        tabs={[
          { id: 'late', label: 'Late', count: lateRows.filter((r) => r.status === 'PENDING').length },
          { id: 'leave', label: 'Leave', count: leaveRows.filter((r) => r.status === 'PENDING').length },
        ]}
        activeTab={activeTab}
        onChangeTab={(tab) => {
          setActiveTab(tab);
          setStatusFilter('pending');
        }}
      />

      <View style={styles.filterRow}>
        {STATUS_CHIPS.map((chip) => {
          const active = chip.id === statusFilter;
          return (
            <Pressable
              key={chip.id}
              onPress={() => setStatusFilter(chip.id)}
              style={[styles.chip, active && styles.chipActive]}
            >
              <AppText variant="body" color={active ? colors.white : colors.textPrimary} style={{ fontWeight: '600' }}>
                {chip.label}
              </AppText>
            </Pressable>
          );
        })}
        <View style={styles.dateFilter}>
          <CalendarDatePicker value={dateFilter} onChange={setDateFilter} />
        </View>
      </View>

      {statusFilter === 'pending' ? (
        <AppText variant="caption" color={colors.textSecondary} style={styles.awaiting}>
          {pendingCount} AWAITING YOUR DECISION
        </AppText>
      ) : null}

      {lateLoadError ? (
        <ErrorText
          message={`Late requests could not be loaded: ${lateLoadError}. Pull down to retry.`}
          variant="body"
          color={colors.errorText}
          style={styles.lateLoadError}
        />
      ) : null}

      {actionError ? (
        <ErrorText message={actionError} variant="body" color={colors.errorText} style={styles.lateLoadError} />
      ) : null}

      <ScrollView
        style={styles.listScroll}
        contentContainerStyle={styles.list}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={false} onRefresh={load} />}
      >
        {loading ? (
          <ActivityIndicator size="large" color={colors.primary} style={styles.listPlaceholder} />
        ) : error ? (
          <ErrorText
            message={error}
            variant="body"
            color={colors.errorText}
            style={[styles.listPlaceholder, styles.listError]}
          />
        ) : !visible.length ? (
          <EmptyState
            style={styles.listPlaceholder}
            icon="checkbox-outline"
            message={
              rows.length
                ? 'No requests match these filters.'
                : `There are no ${activeTab} requests right now.`
            }
          />
        ) : (
          visible.map((row) => (
            <RequestCard
              key={row.id}
              name={row.name}
              roleTypeLabel={row.roleTypeLabel}
              status={row.status}
              fields={row.cardFields}
              reason={row.reason}
              reasonLabel={row.kind === 'leave' ? 'Leave reason' : 'Late reason'}
              decisionNote={row.decisionNote}
              busy={busyId === row.id}
              // Why: backend only enforces a 10-char minimum on Leave rejections
              // (RejectLeaveRequestDTO), not Late.
              rejectMinLength={row.kind === 'leave' ? 10 : 1}
              onApprove={() => act(row, 'approve')}
              onReject={(remarks) => act(row, 'reject', remarks)}
            />
          ))
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas },
  filterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.sm,
    marginHorizontal: spacing.md,
    marginTop: spacing.md,
  },
  dateFilter: { flexDirection: 'row', flexGrow: 1, minWidth: 132 },
  chip: {
    paddingHorizontal: spacing.sm + spacing.xs,
    paddingVertical: spacing.sm + 2,
    borderRadius: radii.pill,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.card,
  },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  awaiting: {
    marginTop: spacing.sm,
    marginHorizontal: spacing.md,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  lateLoadError: { marginHorizontal: spacing.md, marginTop: spacing.sm, padding: spacing.md, borderRadius: 12, backgroundColor: colors.errorBg },
  listScroll: { flex: 1 },
  list: { padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xl },
  listPlaceholder: { flex: 0, paddingVertical: spacing.lg },
  listError: { textAlign: 'center' },
});
