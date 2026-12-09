import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import AppText from '../../../components/common/AppText';
import { fetchOwnerProfile } from '../api/ownerApi';
import { getNameInitial } from '../../../utils/nameInitial';
import { colors } from '../../../theme/colors';
import { radii, shadows } from '../../../theme/theme';
import { spacing } from '../../../theme/spacing';

/** Owner's own profile — same "Staff details" layout as the Teacher app's More tab. */
export default function OwnerProfileScreen({ ownerToken, onBack }) {
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    fetchOwnerProfile(ownerToken)
      .then((data) => {
        if (!cancelled) setProfile(data);
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [ownerToken]);

  const initial = getNameInitial(profile?.fullName, 'O');
  const rows = [
    { label: 'Name', value: profile?.fullName || '—', icon: 'person-outline' },
    { label: 'Phone', value: profile?.phone || '—', icon: 'call-outline' },
    { label: 'Email', value: profile?.email || '—', icon: 'mail-outline' },
    { label: 'School', value: profile?.schoolName || '—', icon: 'business-outline' },
  ];

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.detailsContent} showsVerticalScrollIndicator={false}>
      <View style={styles.profileCard}>
        <View style={styles.detailsHeader}>
          <Pressable onPress={onBack} style={styles.detailsBack} accessibilityRole="button" accessibilityLabel="Back">
            <Ionicons name="chevron-back" size={20} color={colors.white} />
          </Pressable>
          <AppText variant="heading" color={colors.white} style={styles.detailsTitle}>
            Owner details
          </AppText>
        </View>
        <View style={styles.profileRow}>
          <View style={styles.profileAvatar}>
            <AppText variant="title" color={colors.primary} style={{ fontWeight: '700' }}>{initial}</AppText>
          </View>
          <View style={{ flex: 1 }}>
            <AppText variant="subtitle" color={colors.white} style={{ fontWeight: '700' }}>
              {profile?.fullName || 'Owner'}
            </AppText>
            <View style={styles.rolePill}>
              <AppText variant="caption" style={styles.rolePillText}>
                {profile?.schoolName || 'Owner'}
              </AppText>
            </View>
          </View>
        </View>
      </View>

      <View style={styles.detailRowsCard}>
        {rows.map((row, index) => (
          <View
            key={row.label}
            style={[styles.detailRow, index === rows.length - 1 && styles.detailRowLast]}
          >
            <View style={styles.detailIcon}>
              <Ionicons name={row.icon} size={18} color={colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <AppText variant="caption" color={colors.textSecondary}>
                {row.label}
              </AppText>
              <AppText variant="body" style={styles.detailValue}>
                {row.value}
              </AppText>
            </View>
          </View>
        ))}
      </View>

      <View style={styles.lockedCard}>
        <Ionicons name="lock-closed-outline" size={16} color={colors.textSecondary} />
        <AppText variant="caption" color={colors.textSecondary} style={{ flex: 1 }}>
          Official records are managed by the school and cannot be edited here.
        </AppText>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.canvas },
  detailsContent: { paddingBottom: spacing.xl, gap: spacing.md },
  detailsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  detailsTitle: { fontSize: 20, fontWeight: '700' },
  detailsBack: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.2)',
  },
  profileCard: {
    marginHorizontal: spacing.md,
    marginTop: spacing.md,
    padding: spacing.md,
    borderRadius: radii.xl,
    backgroundColor: colors.primary,
    ...shadows.card,
  },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  profileAvatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.white,
  },
  rolePill: {
    alignSelf: 'flex-start',
    marginTop: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radii.pill,
    backgroundColor: 'rgba(255,255,255,0.22)',
  },
  rolePillText: { color: colors.white, fontWeight: '700' },
  detailRowsCard: {
    marginHorizontal: spacing.md,
    marginTop: spacing.md,
    paddingHorizontal: spacing.md,
    borderRadius: radii.xl,
    backgroundColor: colors.white,
    ...shadows.card,
  },
  detailRow: {
    minHeight: 59,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  detailRowLast: { borderBottomWidth: 0 },
  detailIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primarySoft,
  },
  detailValue: { fontWeight: '700', color: colors.textPrimary },
  lockedCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginHorizontal: spacing.md,
    marginTop: spacing.md,
    padding: spacing.md,
    borderRadius: radii.lg,
    backgroundColor: colors.canvas,
  },
});
