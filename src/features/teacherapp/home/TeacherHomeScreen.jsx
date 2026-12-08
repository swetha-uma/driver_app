import { useCallback, useEffect, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';

import AppText from '../../../components/common/AppText';
import { fetchTeacherHome } from '../api/teacherApi';
import { colors } from '../../../theme/colors';
import { radii, shadows } from '../../../theme/theme';
import { spacing } from '../../../theme/spacing';

/** Good morning / afternoon / evening from the phone clock. */
function greetingNow() { // KAN-28 | Teacher App Module Requirement | Created by Swetha on 18 Nov 2026 | Staff late reason, leave, push ack dialog, and payroll late/leave review.
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

/**
 * Plain header card: avatar, greeting + name + designation, bell for Notices.
 * Why: Trip/Leave mode switch already lives on the More screen, so Home's header
 * stays simple — nothing here is lost by dropping it from this card too.
 */
function TeacherGreetingCard({ name, designation, unreadCount, onOpenMore, onOpenNotice }) {
  const initial = (name || 'S').trim().charAt(0).toUpperCase();
  return (
    <View style={styles.header}>
      <Pressable onPress={onOpenMore} style={styles.namePress}>
        <View style={styles.avatar}>
          <AppText variant="title" color={colors.white}>
            {initial}
          </AppText>
        </View>
        <View style={styles.nameCopy}>
          <AppText variant="caption" color={colors.textSecondary}>
            {greetingNow()}
          </AppText>
          <AppText variant="subtitle" color={colors.textPrimary} numberOfLines={1} style={{ fontWeight: '700' }}>
            {name || 'Staff'}
          </AppText>
          <AppText variant="caption" color={colors.textSecondary}>
            {designation || 'Staff'}
          </AppText>
        </View>
      </Pressable>
      <Pressable onPress={onOpenNotice} style={styles.bellButton} hitSlop={8}>
        <Ionicons name="notifications-outline" size={22} color={colors.textPrimary} />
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

function todaySummaryCopy(home) {
  const morning = String(home?.todayMorningStatus || 'NONE').toUpperCase();
  const afternoon = String(home?.todayAfternoonStatus || 'NONE').toUpperCase();
  const overall = String(home?.todayStatus || 'NONE').toUpperCase();
  if (overall === 'LEAVE' || (morning === 'ON_LEAVE' && afternoon === 'ON_LEAVE')) {
    return { title: 'On leave today', hint: 'Full-day approved leave' };
  }
  if (morning === 'ON_LEAVE' && afternoon !== 'ON_LEAVE') {
    return {
      title: 'Half-day leave',
      hint: 'Morning on leave · Afternoon ' + sessionLabel(afternoon).text.toLowerCase(),
    };
  }
  if (afternoon === 'ON_LEAVE' && morning !== 'ON_LEAVE') {
    return {
      title: 'Half-day leave',
      hint: 'Afternoon on leave · Morning ' + sessionLabel(morning).text.toLowerCase(),
    };
  }
  if (morning === 'PRESENT' && afternoon === 'ABSENT') {
    return { title: 'Half day', hint: 'Present in the morning · Absent in the afternoon' };
  }
  if (afternoon === 'PRESENT' && morning === 'ABSENT') {
    return { title: 'Half day', hint: 'Present in the afternoon · Absent in the morning' };
  }
  if (overall === 'LATE' || (morning === 'PRESENT' && home?.lateReasonPending)) {
    return { title: 'Present · Late', hint: 'Arrived late today' };
  }
  if (morning === 'PRESENT' && afternoon === 'PRESENT') {
    return { title: 'Present today', hint: 'Marked present for morning and afternoon' };
  }
  if (morning === 'PRESENT' && (afternoon === 'NONE' || !afternoon)) {
    return { title: 'Present · Morning', hint: 'Afternoon not yet taken' };
  }
  if (afternoon === 'PRESENT' && (morning === 'NONE' || !morning)) {
    return { title: 'Present · Afternoon', hint: 'Morning not yet taken' };
  }
  if (morning === 'ABSENT' && afternoon === 'ABSENT') {
    return { title: 'Absent today', hint: 'Marked absent for both sessions' };
  }
  if (overall === 'ABSENT') {
    return { title: 'Absent today', hint: 'Attendance marked absent' };
  }
  return { title: 'Not yet taken', hint: 'No attendance recorded for today yet' };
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

function SessionStatusRow({ label, status }) {
  const tone = sessionLabel(status);
  return (
    <View style={styles.sessionRow}>
      <AppText variant="caption" style={styles.sessionLabel}>
        {label}
      </AppText>
      <View style={[styles.sessionBadge, { backgroundColor: tone.bg }]}>
        <AppText variant="caption" style={[styles.sessionBadgeText, { color: tone.color }]}>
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

/** Today attendance — blue summary card (status + Take attendance) above a
 * white card with the Morning/Afternoon breakdown.
 */
function TodayAttendanceCard({ home, onTakeAttendance, onLateReason }) {
  const summary = todaySummaryCopy(home);
  const showTimes = showsAttendanceTimes(home?.todayStatus);
  const nothingRecorded = String(home?.todayMorningStatus || 'NONE').toUpperCase() === 'NONE'
    && String(home?.todayAfternoonStatus || 'NONE').toUpperCase() === 'NONE';

  return (
    <View style={{ gap: spacing.sm }}>
      <LinearGradient
        colors={[colors.primary, colors.buttonEnd]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.todayCard}
      >
        <View style={styles.todayTopRow}>
          <AppText variant="caption" color={colors.white} style={styles.todayEyebrow}>
            Today&apos;s attendance
          </AppText>
          <View style={styles.todayCalendarBadge}>
            <Ionicons name="calendar-outline" size={18} color={colors.white} />
          </View>
        </View>
        <AppText variant="title" style={styles.todayStatus} color={colors.white}>
          {summary.title}
        </AppText>
        <AppText variant="caption" color={colors.onPrimaryMuted}>
          {[home?.todayDate, shortRecordedHint(home)].filter(Boolean).join(' · ')}
        </AppText>
        {nothingRecorded ? (
          <Pressable style={styles.takeAttendanceBtn} onPress={onTakeAttendance}>
            <AppText variant="button" color={colors.primary}>
              Take attendance
            </AppText>
          </Pressable>
        ) : null}
      </LinearGradient>

      <View style={styles.sessionCard}>
        <View style={styles.sessionStack}>
          <SessionStatusRow label="Morning" status={home?.todayMorningStatus} />
          <SessionStatusRow label="Afternoon" status={home?.todayAfternoonStatus} />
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
      <TeacherGreetingCard
        name={home?.staffName}
        designation={home?.designation}
        unreadCount={unreadCount}
        onOpenMore={onOpenMore}
        onOpenNotice={() => navigation.navigate('MyLeaves')}
      />
      <TodayAttendanceCard
        home={home}
        onTakeAttendance={() => navigation.navigate('MyAttendance')}
        onLateReason={() => navigation.navigate('LateReason')}
      />
      <StatGrid home={home} />
      {error ? (
        <AppText variant="body" color={colors.errorText} style={{ paddingHorizontal: spacing.md }}>
          {error}
        </AppText>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas },
  content: { paddingBottom: spacing.xl, gap: spacing.md },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: spacing.md,
    marginTop: spacing.md,
    padding: spacing.md,
    borderRadius: radii.xl,
    backgroundColor: colors.white,
    ...shadows.card,
  },
  namePress: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
  },
  nameCopy: { flex: 1, gap: 2 },
  bellButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.canvas,
  },
  bellDot: {
    position: 'absolute',
    top: 8,
    right: 9,
    width: 8,
    height: 8,
    borderRadius: 4,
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
    marginHorizontal: spacing.md,
    borderRadius: radii.xl,
    padding: spacing.md,
    gap: 4,
    ...shadows.card,
  },
  todayTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  todayCalendarBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.22)',
  },
  todayEyebrow: { fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.4, fontSize: 11 },
  todayStatus: { fontWeight: '800', fontSize: 22 },
  takeAttendanceBtn: {
    marginTop: spacing.sm,
    alignSelf: 'flex-start',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radii.pill,
    backgroundColor: colors.white,
  },
  sessionCard: {
    marginHorizontal: spacing.md,
    borderRadius: radii.xl,
    padding: spacing.md,
    gap: spacing.sm,
    backgroundColor: colors.white,
    ...shadows.card,
  },
  sessionStack: { gap: spacing.sm },
  sessionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  sessionLabel: {
    color: colors.textSecondary,
    fontWeight: '600',
    fontSize: 13,
  },
  sessionBadge: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 1,
    borderRadius: radii.pill,
    minWidth: 110,
    alignItems: 'center',
  },
  sessionBadgeText: {
    fontWeight: '700',
    fontSize: 12,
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
