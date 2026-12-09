import { useCallback, useEffect, useState } from 'react';
import { BackHandler, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';

import AppText from '../../../components/common/AppText';
import PageLoader from '../components/PageLoader';
import SchoolSwitcher from '../components/SchoolSwitcher';
import { getNameInitial } from '../../../utils/nameInitial';
import TodayLateScreen from './TodayLateScreen';
import {
  fetchOwnerAdvanceRequests,
  fetchOwnerLateRequests,
  fetchOwnerTodayLate,
  fetchOwnerLeaveRequests,
  fetchOwnerSchools,
  fetchOwnerScholarshipRequests,
  fetchOwnerSalaryStructures,
  switchOwnerSchool,
} from '../api/ownerApi';
import { colors } from '../../../theme/colors';
import { radii, shadows } from '../../../theme/theme';
import { spacing } from '../../../theme/spacing';

function greetingNow() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

// Why: match the list screens' own normalization (LeaveLateApprovalScreen, SalaryAdvanceApprovalScreen,
// ScholarshipApprovalScreen) — a missing/null status defaults to PENDING there, so it must here too,
// otherwise a row with no status shows as "Pending" in the list but silently drops out of this count.
function countPending(list) {
  return (list || []).filter((item) => String(item.status || 'PENDING').toUpperCase() === 'PENDING').length;
}

// Why: OwnerNavigator unmounts this screen on every tab switch — cache the last-known
// counts/schools per token so coming back to Home shows them instantly instead of a
// spinner, while a fresh fetch still runs quietly in the background.
const homeCache = new Map();

/** Owner Home — greeting + today's pending-approval counts, first tab before Leave/Late. */
export default function OwnerHomeScreen({ ownerToken, ownerName, onNavigateTab }) {
  const cached = homeCache.get(ownerToken);
  const [counts, setCounts] = useState(
    cached?.counts ?? { leave: 0, late: 0, salary: 0, advance: 0, scholarship: 0 },
  );
  const [loading, setLoading] = useState(!cached);
  const [schools, setSchools] = useState(cached?.schools ?? []);
  const [todayLate, setTodayLate] = useState(cached?.todayLate ?? []);
  const [showTodayLate, setShowTodayLate] = useState(false);
  const [switchingSchool, setSwitchingSchool] = useState(false);

  const load = useCallback(async () => {
    if (!ownerToken) {
      setLoading(false);
      return;
    }
    // Why: only show the spinner when there is nothing cached yet to display
    if (!homeCache.has(ownerToken)) {
      setLoading(true);
    }
    try {
      const [leaves, lates, advances, structures, scholarships, schoolList, todayLateRows] = await Promise.all([
        fetchOwnerLeaveRequests(ownerToken).catch(() => []),
        fetchOwnerLateRequests(ownerToken).catch(() => []),
        fetchOwnerAdvanceRequests(ownerToken).catch(() => []),
        fetchOwnerSalaryStructures(ownerToken).catch(() => []),
        fetchOwnerScholarshipRequests(ownerToken).catch(() => []),
        fetchOwnerSchools(ownerToken).catch(() => []),
        fetchOwnerTodayLate(ownerToken).catch(() => []),
      ]);
      const nextCounts = {
        leave: countPending(leaves),
        late: countPending(lates),
        advance: countPending(advances),
        // Why: fetchOwnerSalaryStructures only ever returns pending-approval rows already
        salary: (structures || []).length,
        scholarship: countPending(scholarships),
      };
      const nextSchools = schoolList || [];
      const nextTodayLate = todayLateRows || [];
      homeCache.set(ownerToken, { counts: nextCounts, schools: nextSchools, todayLate: nextTodayLate });
      setCounts(nextCounts);
      setSchools(nextSchools);
      setTodayLate(nextTodayLate);
    } finally {
      setLoading(false);
    }
  }, [ownerToken]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!showTodayLate) return undefined;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      setShowTodayLate(false);
      return true;
    });
    return () => subscription.remove();
  }, [showTodayLate]);

  const handleSwitchSchool = useCallback(
    async (schoolId) => {
      setSwitchingSchool(true);
      try {
        await switchOwnerSchool(ownerToken, schoolId);
        await load();
      } catch {
        // Why: keep the current school selected if the switch fails
      } finally {
        setSwitchingSchool(false);
      }
    },
    [ownerToken, load],
  );

  if (showTodayLate) {
    return <TodayLateScreen ownerName={ownerName} rows={todayLate} onBack={() => setShowTodayLate(false)} />;
  }

  const currentSchool = schools.find((s) => s.current);

  const needsAction = [
    {
      id: 'late',
      icon: 'time-outline',
      iconColor: colors.primary,
      iconBg: colors.primarySoft,
      title: 'Late requests',
      subtitle: 'Teachers waiting for approval',
      count: counts.late,
      tab: 'leave',
    },
    {
      id: 'leave',
      icon: 'calendar-outline',
      iconColor: colors.leave,
      iconBg: colors.leaveBg,
      title: 'Leave requests',
      subtitle: 'Staff leave to approve',
      count: counts.leave,
      tab: 'leave',
    },
    {
      id: 'scholarship',
      icon: 'school-outline',
      iconColor: colors.success,
      iconBg: colors.successBg,
      title: 'Scholarship',
      subtitle: 'Applications to review',
      count: counts.scholarship,
      tab: 'scholarship',
    },
    {
      id: 'salary',
      icon: 'cash-outline',
      iconColor: colors.secondary,
      iconBg: colors.secondarySoft,
      title: 'Salary',
      subtitle: 'Salary requests to approve',
      count: counts.salary,
      tab: 'salary',
    },
    {
      id: 'advance',
      icon: 'wallet-outline',
      iconColor: colors.secondary,
      iconBg: colors.secondarySoft,
      title: 'Advance',
      subtitle: 'Salary advance requests to approve',
      count: counts.advance,
      tab: 'salary',
    },
  ];

  const pendingItems = needsAction.filter((item) => item.count > 0);

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={false} onRefresh={load} />}
    >
      <LinearGradient
        colors={[colors.heroTop, colors.primary, colors.buttonEnd]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.header}
      >
        <View pointerEvents="none" style={styles.circleLarge} />
        <View pointerEvents="none" style={styles.circleDeep} />
        <View style={styles.headerTop}>
          <Ionicons name="sunny-outline" size={28} color={colors.white} />
          <AppText variant="heading" color={colors.white} style={styles.greeting}>
            {greetingNow()}
          </AppText>
        </View>
        <View style={styles.ownerCard}>
          <View style={styles.avatar}>
            <AppText variant="title" color={colors.primary}>
              {getNameInitial(ownerName, 'O')}
            </AppText>
          </View>
          <View style={{ flex: 1 }}>
            <AppText variant="subtitle" color={colors.white} numberOfLines={1} style={{ fontWeight: '700' }}>
              {ownerName || 'Owner'}
            </AppText>
            <AppText variant="caption" color={colors.onPrimaryMuted} numberOfLines={1}>
              {switchingSchool ? 'Switching school…' : (currentSchool?.schoolName || 'Owner')}
            </AppText>
          </View>
          <SchoolSwitcher schools={schools} onSelect={handleSwitchSchool} switching={switchingSchool} />
        </View>

        <Pressable style={styles.todayLateCard} onPress={() => setShowTodayLate(true)} accessibilityRole="button">
          <View style={styles.todayLateTile}>
            <View style={styles.todayLateTileHeader}>
              <View style={styles.todayLateIconWrap}>
                <Ionicons name="time-outline" size={14} color={colors.errorText} />
              </View>
              <AppText variant="caption" color={colors.textSecondary}>Today&apos;s late</AppText>
            </View>
            <AppText
              variant="heading"
              color={todayLate.length ? colors.errorText : colors.textPrimary}
              style={styles.todayLateValue}
            >
              {loading ? '—' : todayLate.length}
            </AppText>
          </View>
          <View style={styles.todayLateTileDivider} />
          <View style={styles.todayLateTile}>
            <AppText variant="caption" color={colors.textSecondary} numberOfLines={2}>
              Staff and teachers marked late today
            </AppText>
            <AppText
              variant="label"
              color={todayLate.length ? colors.errorText : colors.textPrimary}
              style={styles.todayLateStatus}
            >
              {loading ? '—' : todayLate.length ? `${todayLate.length} marked late` : 'Everyone is on time'}
            </AppText>
          </View>
        </Pressable>
      </LinearGradient>

      {switchingSchool ? (
        <PageLoader icon="swap-horizontal-outline" label="Switching school…" />
      ) : pendingItems.length > 0 ? (
        <>
          <AppText variant="label" style={styles.sectionLabel}>Needs action</AppText>
          <View style={styles.rowsWrap}>
            {pendingItems.map((item) => (
              <Pressable
                key={item.id}
                style={styles.actionRow}
                onPress={() => onNavigateTab?.(item.tab)}
                accessibilityRole="button"
                accessibilityLabel={`${item.title}: ${item.count}. Open approvals`}
              >
                <View style={[styles.actionIconWrap, { backgroundColor: item.iconBg }]}>
                  <Ionicons name={item.icon} size={20} color={item.iconColor} />
                </View>
                <View style={{ flex: 1 }}>
                  <AppText variant="body" style={{ fontWeight: '700' }}>{item.title}</AppText>
                  <AppText variant="caption" color={colors.textSecondary}>{item.subtitle}</AppText>
                </View>
                <View style={styles.countBadge}>
                  <AppText variant="caption" style={{ color: colors.white, fontWeight: '700' }}>
                    {item.count}
                  </AppText>
                </View>
                <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
              </Pressable>
            ))}
          </View>
        </>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas },
  content: { paddingBottom: spacing.xl, gap: spacing.md },
  header: {
    marginHorizontal: spacing.md,
    marginTop: spacing.md,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
    paddingBottom: spacing.md,
    borderRadius: radii.xl,
    overflow: 'hidden',
    gap: spacing.md,
    ...shadows.hero,
  },
  circleLarge: {
    position: 'absolute',
    width: 180,
    height: 180,
    borderRadius: 90,
    backgroundColor: colors.heroCircle,
    top: -70,
    right: -40,
  },
  circleDeep: {
    position: 'absolute',
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: colors.heroCircleDeep,
    bottom: -36,
    left: -28,
  },
  headerTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  greeting: { flex: 1, fontSize: 28, lineHeight: 34 },
  ownerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 80,
    gap: spacing.sm,
    padding: spacing.sm,
    borderRadius: radii.lg,
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.white,
  },
  sectionLabel: { marginHorizontal: spacing.md },
  rowsWrap: { paddingHorizontal: spacing.md, gap: spacing.sm },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.white,
    borderRadius: radii.lg,
    padding: spacing.md,
    ...shadows.card,
  },
  actionIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countBadge: {
    minWidth: 26,
    height: 26,
    paddingHorizontal: 6,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
  },
  todayLateCard: {
    flexDirection: 'row',
    alignItems: 'stretch',
    padding: spacing.md,
    borderRadius: radii.lg,
    backgroundColor: colors.white,
    ...shadows.card,
  },
  todayLateTile: { flex: 1, justifyContent: 'center', gap: 2 },
  todayLateTileHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  todayLateIconWrap: {
    width: 22,
    height: 22,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.errorBg,
  },
  todayLateValue: { fontSize: 26, lineHeight: 32, marginTop: 2 },
  todayLateStatus: { marginTop: 2 },
  todayLateTileDivider: { width: 1, backgroundColor: colors.border, marginHorizontal: spacing.md },
});
