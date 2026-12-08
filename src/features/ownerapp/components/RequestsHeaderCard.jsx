import { Pressable, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

import AppText from '../../../components/common/AppText';
import { colors } from '../../../theme/colors';
import { radii, shadows } from '../../../theme/theme';
import { spacing } from '../../../theme/spacing';

/**
 * Owner approval header with a segmented switch.
 */
export default function RequestsHeaderCard({ title = 'Requests', ownerName, tabs, activeTab, onChangeTab }) {
  return (
    <LinearGradient
      colors={[colors.heroTop, colors.primary, colors.buttonEnd]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={styles.header}
    >
      <View style={styles.topRow}>
        <View style={{ flex: 1 }}>
          <AppText variant="heading" color={colors.white} style={{ fontWeight: '700' }}>{title}</AppText>
          <AppText variant="caption" color={colors.onPrimaryMuted}>{ownerName || 'Owner'} · Owner</AppText>
        </View>
        <View style={styles.avatar}>
          <AppText variant="title" color={colors.primary}>
            {(ownerName || 'O').trim().charAt(0).toUpperCase()}
          </AppText>
        </View>
      </View>

      <View style={styles.switchRow}>
        {tabs.map(({ id, label, count }) => {
          const active = activeTab === id;
          return (
            <Pressable
              key={id}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              style={[styles.switchPill, active && styles.switchPillActive]}
              onPress={() => onChangeTab(id)}
            >
              <AppText
                variant="body"
                color={active ? colors.primary : colors.white}
                style={{ fontWeight: '700' }}
              >
                {count > 0 ? `${label} · ${count}` : label}
              </AppText>
            </Pressable>
          );
        })}
      </View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  header: {
    marginHorizontal: spacing.md,
    marginTop: spacing.md,
    padding: spacing.md,
    borderRadius: radii.xl,
    ...shadows.hero,
  },
  topRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.white,
  },
  switchRow: {
    flexDirection: 'row',
    gap: spacing.xs,
    marginTop: spacing.md,
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderRadius: radii.pill,
    padding: 4,
  },
  switchPill: {
    flex: 1,
    paddingVertical: spacing.sm + 2,
    borderRadius: radii.pill,
    alignItems: 'center',
  },
  switchPillActive: { backgroundColor: colors.white },
});
