import { Pressable, StyleSheet } from 'react-native';

import AppText from '../../../components/common/AppText';
import { colors } from '../../../theme/colors';
import { radii, shadows } from '../../../theme/theme';
import { spacing } from '../../../theme/spacing';

const OPTIONS = [
  { id: 'pending', label: 'Pending' },
  { id: 'approved', label: 'Approved' },
  { id: 'rejected', label: 'Rejected' },
];

/**
 * Segmented status pills (Pending / Approved / Rejected). Renders the pills as plain
 * siblings (no wrapping View) so the parent's own flex row/wrap controls layout directly —
 * matching Leave/Late's chip row and avoiding nested-wrap alignment glitches.
 */
export default function StatusDropdown({ value, onChange }) {
  return OPTIONS.map((opt) => {
    const active = opt.id === value;
    return (
      <Pressable
        key={opt.id}
        onPress={() => onChange(opt.id)}
        style={[styles.chip, active && styles.chipActive]}
        accessibilityRole="button"
      >
        <AppText
          variant="body"
          color={active ? colors.white : colors.textPrimary}
          style={{ fontWeight: '600' }}
        >
          {opt.label}
        </AppText>
      </Pressable>
    );
  });
}

const styles = StyleSheet.create({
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
});
