import { useEffect, useState } from 'react';
import { Animated, Modal, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import AppText from '../../../components/common/AppText';
import { colors } from '../../../theme/colors';
import { radii, shadows } from '../../../theme/theme';
import { spacing } from '../../../theme/spacing';

const STATUS_TONE = {
  PENDING: { bg: colors.warningBg, text: colors.warningText, label: 'Pending' },
  APPROVED: { bg: colors.successBg, text: colors.successText, label: 'Approved' },
  // Why: an approved advance moves to ACTIVE while it's being recovered — still a "good" state,
  // so it gets the same green tone as Approved rather than falling back to neutral grey.
  ACTIVE: { bg: colors.successBg, text: colors.successText, label: 'Active' },
  REJECTED: { bg: colors.errorBg, text: colors.errorText, label: 'Rejected' },
};

function initials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
  return (parts[0].charAt(0) + parts[1].charAt(0)).toUpperCase();
}

function RejectRemarksModal({ visible, minLength = 1, maxLength, busy = false, onCancel, onConfirm }) {
  const [remarks, setRemarks] = useState('');
  const trimmedLength = remarks.trim().length;
  const tooShort = trimmedLength < minLength;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.modalOverlay}>
        <View style={styles.modalCard}>
          <AppText variant="title">Reject this request</AppText>
          <AppText variant="caption" color={colors.textSecondary}>
            Tell them why you&apos;re rejecting it.
          </AppText>
          <TextInput
            style={styles.modalInput}
            placeholder="Reason for rejection"
            placeholderTextColor={colors.textSecondary}
            value={remarks}
            onChangeText={setRemarks}
            maxLength={maxLength}
            multiline
          />
          {minLength > 1 ? (
            <AppText variant="caption" color={tooShort ? colors.errorText : colors.textSecondary}>
              {tooShort
                ? `Enter at least ${minLength} characters (${trimmedLength}/${minLength})`
                : `${trimmedLength}/${minLength} characters`}
            </AppText>
          ) : null}
          <View style={styles.modalRow}>
            <Pressable
              style={[styles.modalBtn, styles.modalBtnOutline]}
              disabled={busy}
              onPress={onCancel}
            >
              <AppText variant="button" color={colors.textPrimary}>Cancel</AppText>
            </Pressable>
            <Pressable
              style={[styles.modalBtn, styles.modalBtnDanger, (tooShort || busy) && styles.modalBtnDisabled]}
              disabled={tooShort || busy}
              onPress={() => onConfirm(remarks.trim())}
            >
              <AppText variant="button" color={colors.white}>Confirm reject</AppText>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

/**
 * A request card with optional inline decisions and a link to additional details.
 */
export default function RequestCard({
  name,
  roleTypeLabel,
  status = 'PENDING',
  fields = [],
  reason = '',
  reasonLabel = 'Reason',
  decisionNote = '',
  rejectionLabel = 'Rejected reason',
  busy = false,
  rejectMinLength = 1,
  rejectMaxLength,
  onApprove,
  onReject,
  onViewDetails,
  detailsLabel = 'View',
}) {
  const [rejectVisible, setRejectVisible] = useState(false);
  const statusKey = String(status || 'PENDING').toUpperCase();
  const tone = STATUS_TONE[statusKey] || {
    bg: colors.neutralBg,
    text: colors.neutralText,
    label: statusKey.charAt(0) + statusKey.slice(1).toLowerCase(),
  };
  const isPending = statusKey === 'PENDING';
  const rejectionReason = statusKey === 'REJECTED' ? decisionNote : '';

  const [chevronAnim] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!onViewDetails) return;
    // Why: a small looping nudge on the chevron is the only hint this row is tappable —
    // there's no button chrome around the "View" link.
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(chevronAnim, { toValue: 1, duration: 500, useNativeDriver: true }),
        Animated.timing(chevronAnim, { toValue: 0, duration: 500, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [onViewDetails, chevronAnim]);
  const chevronTranslate = chevronAnim.interpolate({ inputRange: [0, 1], outputRange: [0, 5] });

  return (
    <View style={styles.card}>
      <View style={styles.topRow}>
        <View style={styles.avatar}>
          <AppText variant="body" color={colors.primary} style={{ fontWeight: '700' }}>
            {initials(name)}
          </AppText>
        </View>
        <View style={{ flex: 1 }}>
          <AppText variant="body" style={{ fontWeight: '700' }}>{name}</AppText>
          {roleTypeLabel ? (
            <AppText variant="caption" color={colors.textSecondary}>{roleTypeLabel}</AppText>
          ) : null}
        </View>
        <View style={[styles.badge, { backgroundColor: tone.bg }]}>
          <AppText variant="caption" style={{ color: tone.text, fontWeight: '700' }}>
            {tone.label}
          </AppText>
        </View>
      </View>

      {fields.length > 0 || reason || rejectionReason ? (
        <View style={styles.details}>
          {fields.length > 0 ? (
            <View style={styles.fieldsRow}>
              {fields.map((field) => (
                <View key={field.label} style={styles.fieldCol}>
                  <AppText variant="caption" color={colors.textSecondary}>{field.label}</AppText>
                  <AppText variant="body" style={{ fontWeight: '700' }}>{field.value || '—'}</AppText>
                </View>
              ))}
            </View>
          ) : null}
          {reason ? (
            <AppText variant="body">
              <AppText variant="body" color={colors.textPrimary} style={{ fontWeight: '700' }}>{reasonLabel}: </AppText>
              {reason}
            </AppText>
          ) : null}
          {rejectionReason ? (
            <AppText variant="body">
              <AppText variant="body" color={colors.textPrimary} style={{ fontWeight: '700' }}>{rejectionLabel}: </AppText>
              {rejectionReason}
            </AppText>
          ) : null}
        </View>
      ) : null}

      {onViewDetails ? (
        <Pressable accessibilityRole="button" disabled={busy} onPress={onViewDetails} style={styles.detailsLink}>
          <AppText variant="label" color={colors.primary} style={{ fontWeight: '700' }}>{detailsLabel}</AppText>
          <Animated.View style={{ transform: [{ translateX: chevronTranslate }] }}>
            <Ionicons name="chevron-forward" size={16} color={colors.primary} />
          </Animated.View>
        </Pressable>
      ) : null}

      {isPending && (onApprove || onReject) ? (
        <View style={styles.actions}>
          {onReject ? (
            <Pressable
              style={[styles.actionBtn, styles.rejectBtn, busy && styles.actionBtnDisabled]}
              disabled={busy}
              onPress={() => setRejectVisible(true)}
            >
              <AppText
                variant="button"
                color={colors.white}
                numberOfLines={1}
                adjustsFontSizeToFit
                style={styles.actionBtnText}
              >
                Reject
              </AppText>
            </Pressable>
          ) : null}
          {onApprove ? (
            <Pressable
              style={[styles.actionBtn, styles.approveBtn, busy && styles.actionBtnDisabled]}
              disabled={busy}
              onPress={onApprove}
            >
              <AppText
                variant="button"
                color={colors.white}
                numberOfLines={1}
                adjustsFontSizeToFit
                style={styles.actionBtnText}
              >
                Approve
              </AppText>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {rejectVisible && isPending && onReject ? (
        <RejectRemarksModal
          visible
          minLength={rejectMinLength}
          maxLength={rejectMaxLength}
          busy={busy}
          onCancel={() => setRejectVisible(false)}
          onConfirm={(remarks) => {
            setRejectVisible(false);
            onReject(remarks);
          }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.white,
    borderRadius: radii.xl,
    padding: spacing.md,
    gap: spacing.md,
    ...shadows.card,
  },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primarySoft,
  },
  badge: { paddingHorizontal: spacing.sm, paddingVertical: 4, borderRadius: radii.pill },
  details: {
    backgroundColor: colors.canvas,
    borderRadius: radii.lg,
    padding: spacing.sm,
    gap: spacing.sm,
  },
  fieldsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  fieldCol: { minWidth: '40%', flexGrow: 1 },
  detailsLink: {
    alignSelf: 'flex-end',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingVertical: spacing.xs,
  },
  actions: { flexDirection: 'row', gap: spacing.sm },
  actionBtn: {
    flex: 1,
    minHeight: 48,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
    overflow: 'hidden',
  },
  actionBtnText: { width: '100%', textAlign: 'center' },
  rejectBtn: { backgroundColor: colors.error },
  approveBtn: { backgroundColor: colors.primary },
  actionBtnDisabled: { opacity: 0.6 },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15,27,61,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  modalCard: {
    width: '100%',
    backgroundColor: colors.white,
    borderRadius: radii.xl,
    padding: spacing.md,
    gap: spacing.sm,
    ...shadows.hero,
  },
  modalInput: {
    minHeight: 90,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.canvas,
    padding: spacing.sm,
    color: colors.textPrimary,
    textAlignVertical: 'top',
  },
  modalRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xs },
  modalBtn: { flex: 1, minHeight: 48, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  modalBtnOutline: { backgroundColor: colors.surface, borderWidth: 1.5, borderColor: colors.primaryLight },
  modalBtnDanger: { backgroundColor: colors.error },
  modalBtnDisabled: { opacity: 0.5 },
});
