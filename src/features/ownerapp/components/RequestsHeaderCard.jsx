import { Pressable, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';

import AppText from '../../../components/common/AppText';
import { colors } from '../../../theme/colors';
import { radii, shadows } from '../../../theme/theme';
import { spacing } from '../../../theme/spacing';

/**
 * Owner approval header with a segmented switch. Icon + plain title only —
 * the owner's name shows on Home and Profile, not here.
 */
export default function RequestsHeaderCard({ title = 'Requests', icon = 'briefcase-outline', tabs, activeTab, onChangeTab }) {
  return (
    <LinearGradient
      colors={[colors.heroTop, colors.primary, colors.buttonEnd]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={styles.header}
    >
      <View style={styles.topRow}>
        <View style={styles.avatar}>
          <Ionicons name={icon} size={22} color={colors.primary} />
        </View>
        <AppText variant="title" color={colors.white} style={{ flex: 1, fontWeight: '700' }}>{title}</AppText>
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
  topRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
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
