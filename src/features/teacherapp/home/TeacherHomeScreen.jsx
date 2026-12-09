import { useCallback, useEffect, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import AppText from '../../../components/common/AppText';
import ErrorText from '../../../components/common/ErrorText';
import { fetchTeacherHome } from '../api/teacherApi';
import { getNameInitial } from '../../../utils/nameInitial';
import { colors } from '../../../theme/colors';
import { radii, shadows } from '../../../theme/theme';
import { spacing } from '../../../theme/spacing';

/** Good morning / afternoon / evening from the phone clock, each with a matching emoji. */
function greetingNow() { // KAN-28 | Teacher App Module Requirement | Created by Swetha on 18 Nov 2026 | Staff late reason, leave, push ack dialog, and payroll late/leave review.
  const hour = new Date().getHours();
  if (hour < 12) return '☀️ Good morning';
  if (hour < 17) return '🌤️ Good afternoon';
  return '🌙 Good evening';
}

/** Top row of the hero: avatar, greeting + name, bell for Notices. */
function TeacherGreetingRow({ name, unreadCount, onOpenMore, onOpenNotice }) {
  const initial = getNameInitial(name, 'S');
  return (
    <View style={styles.heroTopRow}>
      <Pressable onPress={onOpenMore} style={styles.namePress}>
        <View style={styles.avatar}>
          <AppText variant="title" color={colors.primary} style={{ fontWeight: '700' }}>
            {initial}
          </AppText>
        </View>
        <View style={styles.nameCopy}>
          <AppText variant="caption" color={colors.onPrimaryMuted}>
            {greetingNow()}
          </AppText>
          <AppText variant="title" color={colors.white} numberOfLines={1} style={{ fontWeight: '700' }}>
            {name || 'Staff'}
          </AppText>
        </View>
      </Pressable>
      <Pressable onPress={onOpenNotice} style={styles.bellButton} hitSlop={8}>
        <Ionicons name="notifications-outline" size={22} color={colors.white} />
        {unreadCount > 0 ? <View style={styles.bellDot} /> : null}
      </Pressable>
    </View>
  );
}

/** Format API clock (HH:mm:ss / HH:mm) as 12-hour time with AM/PM. */
function formatClock(raw) {
  if (!raw) return null;
  const text = String(raw).trim();
  const match = text.match(/^(\d{1,2}):(\d{2})(?::\d{2})?/);
  if (!match) return text;
  let hour = Number(match[1]);
  const minute = match[2];
  if (!Number.isFinite(hour) || hour < 0 || hour > 23) return text;
  const suffix = hour >= 12 ? 'PM' : 'AM';
  hour = hour % 12;
  if (hour === 0) hour = 12;
  return `${hour}:${minute} ${suffix}`;
}

function sessionLabel(raw) {
  const key = String(raw || 'NONE').toUpperCase();
  if (key === 'PRESENT') return { text: 'Present', color: colors.successText, bg: colors.successBg };
  if (key === 'ABSENT') return { text: 'Absent', color: colors.errorText, bg: colors.errorBg };
  if (key === 'ON_LEAVE') return { text: 'Leave', color: colors.leave, bg: colors.leaveBg };
  if (key === 'HALF_DAY') return { text: 'Half day', color: colors.halfDay, bg: colors.halfDayBg };
  if (key === 'LATE') return { text: 'Late', color: colors.warningText, bg: colors.warningBg };
  return { text: 'Not yet taken', color: colors.textSecondary, bg: colors.neutralBg || '#EEF2F7' };
}

/** Read-only summary cards — not navigated. */
function StatGrid({ home }) {
  const cards = [
    { id: 'present', label: 'Present', value: home?.presentCount ?? 0, icon: 'person', iconBg: colors.successBg, iconColor: colors.successText },
    { id: 'late', label: 'Late', value: home?.lateCount ?? 0, icon: 'time', iconBg: colors.warningBg, iconColor: colors.warningText },
    { id: 'approved', label: 'Accepted leave', value: home?.approvedLeaveCount ?? 0, icon: 'checkmark-circle', iconBg: colors.primarySoft, iconColor: colors.primary },
    { id: 'pending', label: 'Leave pending approval', value: home?.pendingLeaveCount ?? 0, icon: 'hourglass', iconBg: colors.leaveBg, iconColor: colors.leave },
  ];
  return (
    <View>
      <AppText variant="caption" color={colors.textSecondary} style={styles.sectionEyebrow}>
        This month
      </AppText>
      <View style={styles.statGrid}>
        {cards.map((card) => (
          <View key={card.id} style={styles.statCard} pointerEvents="none">
            <View style={[styles.statIconWrap, { backgroundColor: card.iconBg }]}>
              <Ionicons name={card.icon} size={18} color={card.iconColor} />
            </View>
            <AppText variant="title" style={styles.statValue}>
              {card.value}
            </AppText>
            <AppText variant="caption" color={colors.textSecondary} style={styles.statLabel}>
              {card.label}
            </AppText>
          </View>
        ))}
      </View>
    </View>
  );
}

/** Statuses that show entry/exit clocks on the today card. */
function showsAttendanceTimes(status) {
  const key = String(status || '').toUpperCase().replace(/[\s-]/g, '_');
  return key === 'PRESENT' || key === 'LATE' || key === 'HALF_DAY';
}

/** Morning/Afternoon box with a sun/moon icon, label and a status pill. */
function SessionBox({ label, icon, iconColor, status }) {
  const tone = sessionLabel(status);
  return (
    <View style={styles.sessionBox}>
      <View style={styles.sessionBoxIconRow}>
        <Ionicons name={icon} size={16} color={iconColor} />
        <AppText variant="body" style={styles.sessionBoxLabel}>
          {label}
        </AppText>
      </View>
      <View style={[styles.sessionBoxPill, { backgroundColor: tone.bg }]}>
        <AppText variant="caption" style={[styles.sessionBoxPillText, { color: tone.color }]}>
          {tone.text}
        </AppText>
      </View>
    </View>
  );
}

/** Short second line next to the date, e.g. "Morning recorded" — not the long hint. */
function shortRecordedHint(home) {
  const morning = String(home?.todayMorningStatus || 'NONE').toUpperCase();
  const afternoon = String(home?.todayAfternoonStatus || 'NONE').toUpperCase();
  const morningDone = morning !== 'NONE';
  const afternoonDone = afternoon !== 'NONE';
  if (!morningDone && !afternoonDone) return 'No attendance recorded yet';
  if (morningDone && afternoonDone) return 'Both sessions recorded';
  return morningDone ? 'Morning recorded' : 'Afternoon recorded';
}

/**
 * Home hero: the blue greeting row on top, and a white "Today's attendance"
 * card that overlaps it below — matches the shared design mockup, using the
 * app's own blue instead of the mockup's.
 */
function TeacherHomeHero({ name, unreadCount, onOpenMore, onOpenNotice, home, onTakeAttendance, onLateReason }) {
  const showTimes = showsAttendanceTimes(home?.todayStatus);
  const nothingRecorded = String(home?.todayMorningStatus || 'NONE').toUpperCase() === 'NONE'
    && String(home?.todayAfternoonStatus || 'NONE').toUpperCase() === 'NONE';

  return (
    <View style={styles.hero}>
      <TeacherGreetingRow
        name={name}
        unreadCount={unreadCount}
        onOpenMore={onOpenMore}
        onOpenNotice={onOpenNotice}
      />

      <View style={styles.todayCard}>
        <View style={styles.todayTopRow}>
          <AppText variant="title" style={styles.todayTitle}>
            Today&apos;s attendance
          </AppText>
          <View style={styles.todayCalendarBadge}>
            <Ionicons name="calendar-outline" size={16} color={colors.primary} />
          </View>
        </View>
        <AppText variant="caption" color={colors.textSecondary}>
          {[home?.todayDate, shortRecordedHint(home)].filter(Boolean).join(' · ')}
        </AppText>

        <View style={styles.sessionBoxRow}>
          <SessionBox label="Morning" icon="sunny" iconColor={colors.warning} status={home?.todayMorningStatus} />
          <SessionBox label="Afternoon" icon="moon" iconColor={colors.primary} status={home?.todayAfternoonStatus} />
        </View>

        {showTimes ? (
          <View style={styles.todayTimesRow}>
            <View style={styles.todayTimeBox}>
              <View style={styles.todayTimeIconWrap}>
                <Ionicons name="log-in-outline" size={16} color={colors.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <AppText variant="caption" color={colors.textSecondary}>In time</AppText>
                <AppText variant="subtitle" style={{ color: colors.textPrimary, fontWeight: '700' }}>
                  {formatClock(home?.todayEntryTime) || '—'}
                </AppText>
              </View>
            </View>
            <View style={styles.todayTimeDivider} />
            <View style={styles.todayTimeBox}>
              <View style={styles.todayTimeIconWrap}>
                <Ionicons name="log-out-outline" size={16} color={colors.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <AppText variant="caption" color={colors.textSecondary}>Out time</AppText>
                <AppText variant="subtitle" style={{ color: colors.textPrimary, fontWeight: '700' }}>
                  {formatClock(home?.todayExitTime) || '—'}
                </AppText>
              </View>
            </View>
          </View>
        ) : null}

        {home?.lateReasonPending ? (
          <Pressable style={styles.warn} onPress={onLateReason}>
            <Ionicons name="warning" size={18} color="#92400E" />
            <AppText variant="body" style={styles.warnText}>
              Submit why you were late
            </AppText>
            <Ionicons name="chevron-forward" size={16} color="#92400E" />
          </Pressable>
        ) : null}

        {nothingRecorded ? (
          <Pressable style={styles.viewAttendanceBtn} onPress={onTakeAttendance}>
            <AppText variant="button" color={colors.white}>
              View attendance
            </AppText>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

/** Staff Home: greeting, stats (no tap), today attendance status. */
export default function TeacherHomeScreen({
  teacherToken,
  onOpenMore,
  unreadCount,
  navigation,
}) {
  const [home, setHome] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      setError('');
      setHome(await fetchTeacherHome(teacherToken));
    } catch (e) {
      setError(e.message || 'Could not load home');
    }
  }, [teacherToken]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={false} onRefresh={load} />}
    >
      <TeacherHomeHero
        name={home?.staffName}
        unreadCount={unreadCount}
        onOpenMore={onOpenMore}
        onOpenNotice={() => navigation.navigate('MyLeaves')}
        home={home}
        onTakeAttendance={() => navigation.navigate('MyAttendance')}
        onLateReason={() => navigation.navigate('LateReason')}
      />
      <StatGrid home={home} />
      {error ? (
        <ErrorText message={error} variant="body" color={colors.errorText} style={{ paddingHorizontal: spacing.md }} />
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas },
  content: { paddingBottom: spacing.xl, gap: spacing.md },
  hero: {
    marginHorizontal: spacing.md,
    marginTop: spacing.md,
    padding: spacing.md,
    borderRadius: radii.xl,
    backgroundColor: colors.primary,
    gap: spacing.md,
    ...shadows.card,
  },
  heroTopRow: { flexDirection: 'row', alignItems: 'center' },
  namePress: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.white,
  },
  nameCopy: { flex: 1, gap: 2 },
  bellButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.2)',
  },
  bellDot: {
    position: 'absolute',
    top: 8,
    right: 9,
    width: 9,
    height: 9,
    borderRadius: 4.5,
    borderWidth: 1.5,
    borderColor: colors.primary,
    backgroundColor: colors.secondary,
  },
  sectionEyebrow: {
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    fontSize: 11,
    paddingHorizontal: spacing.md,
    marginBottom: spacing.xs,
  },
  statGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  statCard: {
    width: '48%',
    flexGrow: 1,
    backgroundColor: colors.white,
    borderRadius: radii.lg,
    padding: spacing.md,
    gap: spacing.xs,
    ...shadows.card,
  },
  statIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statValue: { color: colors.textPrimary, fontWeight: '700' },
  statLabel: { fontSize: 12 },
  todayCard: {
    borderRadius: radii.xl,
    padding: spacing.md,
    gap: spacing.sm,
    backgroundColor: colors.white,
  },
  todayTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  todayTitle: { fontWeight: '800', color: colors.textPrimary },
  todayCalendarBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primarySoft,
  },
  sessionBoxRow: { flexDirection: 'row', gap: spacing.sm },
  sessionBox: {
    flex: 1,
    backgroundColor: colors.primarySoft,
    borderRadius: radii.lg,
    padding: spacing.sm,
    gap: spacing.xs,
  },
  sessionBoxIconRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  sessionBoxLabel: { color: colors.textPrimary, fontWeight: '700', fontSize: 14 },
  sessionBoxPill: {
    alignSelf: 'flex-start',
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radii.pill,
  },
  sessionBoxPillText: { fontWeight: '700', fontSize: 11 },
  viewAttendanceBtn: {
    marginTop: spacing.xs,
    alignItems: 'center',
    paddingVertical: spacing.sm + 2,
    borderRadius: radii.pill,
    backgroundColor: colors.primary,
  },
  todayTimesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: spacing.xs,
    paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border || '#E5E7EB',
  },
  todayTimeBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  todayTimeIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primarySoft,
  },
  todayTimeDivider: {
    width: StyleSheet.hairlineWidth,
    height: 32,
    backgroundColor: colors.border || '#E5E7EB',
    marginHorizontal: spacing.sm,
  },
  warn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.sm,
    backgroundColor: colors.warningBg,
    borderRadius: radii.md,
  },
  warnText: { color: colors.warningText, fontWeight: '600', flex: 1 },
});
