import { useEffect, useState } from 'react';
import { Animated } from 'react-native';

import { colors } from '../../theme/colors';
import AppText from './AppText';

/**
 * Error message shared by both apps — shakes horizontally whenever it appears
 * or its text changes, so the person notices it without having to re-read the
 * whole screen. Pass `message` to show plain error text, or custom `children`
 * (e.g. an icon + text row) for a richer layout; either way `message` alone
 * decides whether anything renders and when the shake replays.
 */
export default function ErrorText({
  message,
  children,
  style,
  textStyle,
  variant = 'body',
  color = colors.errorText,
}) {
  const [shake] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!message) return;
    shake.setValue(0);
    Animated.sequence([
      Animated.timing(shake, { toValue: 1, duration: 45, useNativeDriver: true }),
      Animated.timing(shake, { toValue: -1, duration: 45, useNativeDriver: true }),
      Animated.timing(shake, { toValue: 1, duration: 45, useNativeDriver: true }),
      Animated.timing(shake, { toValue: -1, duration: 45, useNativeDriver: true }),
      Animated.timing(shake, { toValue: 0, duration: 45, useNativeDriver: true }),
    ]).start();
  }, [message, shake]);

  if (!message) return null;

  const translateX = shake.interpolate({ inputRange: [-1, 1], outputRange: [-6, 6] });

  return (
    <Animated.View style={[{ transform: [{ translateX }] }, style]}>
      {children || (
        <AppText variant={variant} color={color} style={textStyle}>
          {message}
        </AppText>
      )}
    </Animated.View>
  );
}
