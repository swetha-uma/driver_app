import { View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';

import AppText from '../../../components/common/AppText';
import { colors } from '../../../theme/colors';
import styles from './OwnerHeader.styles';

/**
 * Shared compact header for every Owner approval screen — same size as the
 * Teacher shell's headers. Icon + plain title only: the owner's name shows
 * only on Home and Profile, not here. Pass `gradient` to use the same hero
 * gradient as Owner Home instead of the flat blue (Scholarship only, so far).
 */
export default function OwnerHeader({ icon, title, gradient = false }) {
  const Wrapper = gradient ? LinearGradient : View;
  const wrapperProps = gradient
    ? { colors: [colors.heroTop, colors.primary, colors.buttonEnd], start: { x: 0, y: 0 }, end: { x: 1, y: 1 } }
    : {};
  return (
    <Wrapper style={styles.header} {...wrapperProps}>
      <View style={styles.avatar}>
        <Ionicons name={icon} size={22} color={colors.primary} />
      </View>
      <AppText variant="title" color={colors.white} numberOfLines={1} style={{ flex: 1, fontWeight: '700' }}>
        {title}
      </AppText>
    </Wrapper>
  );
}
