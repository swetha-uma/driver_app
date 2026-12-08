import { useEffect, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import AppText from '../../../components/common/AppText';
import { colors } from '../../../theme/colors';
import { spacing } from '../../../theme/spacing';

/**
 * Branded loading state shown while a screen's data fetches — a gently pulsing
 * icon badge instead of a bare spinner, so the screen never flashes blank or
 * partially-built before the real content is ready. Pass `fullScreen` to cover
 * the whole screen (e.g. a request's detail view) instead of just its top.
 */
export default function PageLoader({ icon = 'school-outline', label = 'Loading…', fullScreen = false }) {
  const [pulse] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 650, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: 650, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  const scale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.12] });
  const opacity = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] });

  return (
    <View style={[styles.wrap, fullScreen && styles.wrapFullScreen]}>
      <Animated.View style={[styles.badge, { transform: [{ scale }], opacity }]}>
        <Ionicons name={icon} size={26} color={colors.primary} />
      </Animated.View>
      <AppText variant="caption" color={colors.textSecondary} style={{ marginTop: spacing.sm }}>
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', paddingTop: spacing.lg, paddingBottom: spacing.sm },
  wrapFullScreen: { flex: 1, justifyContent: 'center', paddingTop: 0, backgroundColor: colors.canvas },
  badge: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primarySoft,
  },
});
