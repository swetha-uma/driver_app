import { Dimensions, Platform, StyleSheet } from 'react-native';

import { colors } from '../../../theme/colors';
import { spacing } from '../../../theme/spacing';
import { radii } from '../../../theme/theme';

const { height: windowHeight } = Dimensions.get('window'); // KAN-27 | Driver App Module Requirement | Created by Swetha on 18 Nov 2026 | Trip, schedule, van attendance, BLE gateway, and driver home.

export default StyleSheet.create({
  hero: {
    overflow: 'hidden',
    minHeight: windowHeight * 0.36,
    paddingHorizontal: spacing.lg,
    paddingTop:
      Platform.OS === 'ios'
        ? spacing.xl + spacing.xl + spacing.lg
        : spacing.xl + spacing.xl + spacing.md,
    paddingBottom: spacing.xl + spacing.md,
  },
  heroContent: {
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
  },
  circleLarge: {
    position: 'absolute',
    width: 260,
    height: 260,
    borderRadius: 130,
    backgroundColor: colors.heroCircle,
    top: -88,
    right: -72,
  },
  circleDeep: {
    position: 'absolute',
    width: 180,
    height: 180,
    borderRadius: 90,
    backgroundColor: colors.heroCircleDeep,
    right: -28,
    bottom: -16,
  },
  badgeAlign: {
    alignSelf: 'flex-start',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  brandText: {
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  badge: {
    width: 36,
    height: 36,
    borderRadius: radii.sm,
    backgroundColor: colors.heroBadge,
    borderWidth: 1,
    borderColor: colors.heroBadgeBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shield: {
    width: 15,
    height: 18,
    borderWidth: 1.5,
    borderColor: colors.white,
    borderTopLeftRadius: 6,
    borderTopRightRadius: 6,
    borderBottomLeftRadius: 8,
    borderBottomRightRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  check: {
    width: 6,
    height: 4,
    marginTop: -1,
    borderLeftWidth: 1.5,
    borderBottomWidth: 1.5,
    borderColor: colors.white,
    transform: [{ rotate: '-45deg' }],
  },
  copy: {
    alignSelf: 'stretch',
  },
  title: {
    marginTop: spacing.lg,
    marginBottom: spacing.sm,
    textAlign: 'left',
  },
  subtitle: {
    textAlign: 'left',
  },
  highlight: {
    marginTop: spacing.xs,
    textAlign: 'left',
    fontWeight: '700',
    letterSpacing: 0.3,
  },
});
