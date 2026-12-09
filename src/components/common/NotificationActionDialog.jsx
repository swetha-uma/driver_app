import { ActivityIndicator, Modal, Pressable, StyleSheet, View } from 'react-native';

import AppText from './AppText';
import ErrorText from './ErrorText';
import { colors } from '../../theme/colors';
import { radii, shadows } from '../../theme/theme';
import { spacing } from '../../theme/spacing';

export default function NotificationActionDialog({
  visible,
  notification,
  queuePosition,
  queueLength,
  busy = false,
  error = '',
  onMarkAsRead,
  onRemindLater,
}) {
  if (!visible || !notification) return null;

    // Why: one unread message shows its title and body. Two or more show the count.
  // Mark as read / Remind me later apply to every notification in that popup.
  const isMultiple = queueLength > 1;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={() => {}}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <AppText variant="caption" color={colors.textSecondary}>
            {isMultiple ? 'New Notifications' : 'New message'}
          </AppText>
          {isMultiple ? (
            <>
              <AppText variant="title" style={styles.title}>
                {`You have ${queueLength} new messages`}
              </AppText>
              <AppText variant="body" color={colors.textSecondary}>
                You have unread messages waiting for your attention.
              </AppText>
            </>
          ) : (
            <>
              <AppText variant="title" style={styles.title}>
                {notification.title || 'Notification'}
              </AppText>
              <AppText variant="body" color={colors.textSecondary}>
                {notification.body || 'Please review this notification.'}
              </AppText>
            </>
          )}
          {error ? <ErrorText message={error} variant="caption" color={colors.errorText} /> : null}
          {busy ? (
            <ActivityIndicator color={colors.primary} style={{ marginTop: spacing.md }} />
          ) : (
            <View style={styles.actions}>
              <Pressable style={[styles.button, styles.primary]} onPress={onMarkAsRead}>
                <AppText variant="button" color={colors.white}>Mark as read</AppText>
              </Pressable>
              {/* Why: no duration picker — server schedules this using the device's
                  configured late_pending_reminder_interval_minutes. */}
              <Pressable style={[styles.button, styles.secondary]} onPress={() => onRemindLater?.()}>
                <AppText variant="button" color={colors.primary}>Remind me later</AppText>
              </Pressable>
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.45)', justifyContent: 'center', paddingHorizontal: spacing.lg },
  card: { backgroundColor: colors.canvas, borderRadius: radii.lg, padding: spacing.lg, gap: spacing.sm, ...shadows.card },
  title: { color: colors.textPrimary },
  actions: { marginTop: spacing.md, gap: spacing.sm },
  button: { borderRadius: radii.md, paddingVertical: 12, alignItems: 'center' },
  primary: { backgroundColor: colors.primary },
  secondary: { backgroundColor: colors.primarySoft },
});
