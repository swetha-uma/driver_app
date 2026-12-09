import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import AppText from '../../../components/common/AppText';
import AppButton from '../../../components/common/AppButton';
import ErrorText from '../../../components/common/ErrorText';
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

function titleCase(text) {
  return text.charAt(0) + text.slice(1).toLowerCase();
}

function RemarksModal({ visible, minLength = 1, maxLength, busy = false, onCancel, onConfirm }) {
  const [remarks, setRemarks] = useState('');
  const trimmedLength = remarks.trim().length;
  const tooShort = trimmedLength < minLength;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.modalOverlay}>
        <View style={styles.modalCard}>
          <AppText variant="title">Reject this request</AppText>
          <AppText variant="caption" color={colors.textSecondary} style={{ marginTop: spacing.xs }}>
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
            <AppText
              variant="caption"
              color={tooShort ? colors.errorText : colors.textSecondary}
            >
              {tooShort
                ? `Enter at least ${minLength} characters (${trimmedLength}/${minLength})`
                : `${trimmedLength}/${minLength} characters`}
            </AppText>
          ) : null}
          <View style={styles.modalRow}>
            <AppButton title="Cancel" variant="outline" disabled={busy} onPress={onCancel} style={{ flex: 1 }} />
            <AppButton
              title="Confirm"
              variant="danger"
              disabled={tooShort || busy}
              onPress={() => onConfirm(remarks.trim())}
              style={{ flex: 1 }}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

// Why: every reason — a request's own, or a decision's rejection reason — reads the same way
// everywhere in the app: a bold black label inline with the text, never a colored box.
function ReasonLine({ label = 'Reason', text, style }) {
  return (
    <AppText variant="body" style={style}>
      <AppText variant="body" color={colors.textPrimary} style={{ fontWeight: '700' }}>{label}: </AppText>
      {text}
    </AppText>
  );
}

/**
 * Full detail view for one request — opened by tapping "View" on a request card.
 * Flat white top bar (back + "Request details" + status badge), a staff summary card, an
 * optional blue highlight card for the one headline amount, then every field in a clean
 * divided list, then Approve / Reject pinned at the bottom.
 */
export default function ApprovalDetail({
  title,
  subtitle,
  status = 'PENDING',
  staffInfo,
  statCards = [],
  highlight,
  fields = [],
  reason,
  decisionNote,
  error,
  busy = false,
  onApprove,
  onReject,
  onBack,
  rejectMinLength = 1,
  rejectMaxLength,
  children,
}) {
  const [rejectVisible, setRejectVisible] = useState(false);
  const statusKey = String(status || 'PENDING').toUpperCase();
  // Why: a real but unrecognized status (e.g. an advance already "ACTIVE" in recovery)
  // must never be mislabeled "Pending" — show its own name in a neutral tone instead.
  const tone = STATUS_TONE[statusKey] || { bg: colors.neutralBg, text: colors.neutralText, label: titleCase(statusKey) };
  const isPending = statusKey === 'PENDING';
  const inlineStat = statCards.length === 1 ? statCards[0] : null;
  const extraStatCards = inlineStat ? [] : statCards;

  return (
    <View style={styles.screen}>
      <View style={styles.topBar}>
        <Pressable onPress={onBack} style={styles.backBtn} accessibilityRole="button">
          <Ionicons name="arrow-back" size={20} color={colors.white} />
        </Pressable>
        <AppText variant="title" color={colors.white} style={{ flex: 1, fontWeight: '700' }}>Request details</AppText>
        <View style={[styles.statusBadge, { backgroundColor: tone.bg }]}>
          <View style={[styles.statusDot, { backgroundColor: tone.text }]} />
          <AppText variant="caption" style={{ color: tone.text, fontWeight: '700' }}>
            {tone.label}
          </AppText>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {staffInfo ? (
          <View style={styles.staffCard}>
            <View style={styles.staffAvatar}>
              <AppText variant="title" color={colors.primary} style={{ fontWeight: '800' }}>
                {(staffInfo.name || '?').trim().charAt(0).toUpperCase()}
              </AppText>
            </View>
            <View style={{ flex: 1 }}>
              <AppText variant="subtitle" style={{ fontWeight: '700' }} numberOfLines={1}>
                {staffInfo.name}
              </AppText>
              <AppText variant="caption" color={colors.textSecondary} numberOfLines={1}>
                {[staffInfo.code, staffInfo.designation, staffInfo.employeeType].filter(Boolean).join(' · ')}
              </AppText>
            </View>
            {inlineStat ? (
              <View style={styles.statPill}>
                <AppText variant="heading" style={styles.statPillValue}>
                  {inlineStat.value}
                </AppText>
                <AppText variant="caption" color={colors.primary} numberOfLines={1} style={{ fontWeight: '600' }}>
                  {inlineStat.label}
                </AppText>
              </View>
            ) : null}
          </View>
        ) : null}

        {extraStatCards.length ? (
          <View style={styles.statsRow}>
            {extraStatCards.map((s) => (
              <View key={s.label} style={styles.statChip}>
                <AppText variant="heading" style={{ fontSize: 24, lineHeight: 30, color: colors.primary, fontWeight: '800' }}>
                  {s.value}
                </AppText>
                <AppText variant="caption" color={colors.textSecondary} style={{ textAlign: 'center' }}>
                  {s.label}
                </AppText>
              </View>
            ))}
          </View>
        ) : null}

        {highlight ? (
          <View style={styles.highlightBox}>
            <View style={styles.highlightIconWrap}>
              <Ionicons name="wallet-outline" size={18} color={colors.white} />
            </View>
            <AppText variant="label" color={colors.onPrimaryMuted} style={{ marginTop: spacing.sm }}>
              {highlight.label}
            </AppText>
            <AppText variant="heading" color={colors.white} style={styles.highlightAmount}>
              {highlight.amount}
            </AppText>
            <AppText variant="caption" color={colors.onPrimaryMuted} style={{ marginTop: 2 }}>
              {highlight.caption}
            </AppText>
          </View>
        ) : null}

        <View style={styles.card}>
          {!highlight ? (
            <View style={{ marginBottom: spacing.sm }}>
              <AppText variant="title">{title}</AppText>
              {subtitle ? (
                <AppText variant="body" color={colors.textSecondary}>{subtitle}</AppText>
              ) : null}
            </View>
          ) : null}

          {fields.length ? (
            <>
              <AppText variant="label" color={colors.textSecondary} style={styles.sectionLabel}>
                Details
              </AppText>
              <View style={styles.fieldsList}>
                {fields.map((f, index) => (
                  <View key={f.label} style={[styles.fieldRow, index === fields.length - 1 && styles.fieldRowLast]}>
                    <AppText variant="body" color={colors.textSecondary} style={{ flex: 1 }}>{f.label}</AppText>
                    <AppText variant="body" style={{ flex: 1, textAlign: 'right', fontWeight: '700' }}>{f.value || '—'}</AppText>
                  </View>
                ))}
              </View>
            </>
          ) : null}

          {reason ? <ReasonLine text={reason} style={{ marginTop: spacing.md }} /> : null}

          {statusKey === 'REJECTED' && decisionNote ? (
            <ReasonLine label="Rejected reason" text={decisionNote} style={{ marginTop: spacing.sm }} />
          ) : null}
        </View>

        {children}

        {error ? (
          <ErrorText message={error} style={styles.errorBox}>
            <Ionicons name="alert-circle" size={18} color={colors.errorText} />
            <AppText variant="body" color={colors.errorText} style={{ flex: 1 }}>{error}</AppText>
          </ErrorText>
        ) : null}
      </ScrollView>

      {isPending && (onApprove || onReject) ? (
        <View style={styles.actions}>
          {onReject ? (
            <AppButton
              title="Reject"
              variant="danger"
              disabled={busy}
              onPress={() => setRejectVisible(true)}
              style={{ flex: 1 }}
            />
          ) : null}
          {onApprove ? (
            <AppButton
              title="Approve"
              variant="primary"
              disabled={busy}
              onPress={() => onApprove()}
              style={{ flex: 1 }}
            />
          ) : null}
        </View>
      ) : null}

      <RemarksModal
        visible={rejectVisible}
        minLength={rejectMinLength}
        maxLength={rejectMaxLength}
        busy={busy}
        onCancel={() => setRejectVisible(false)}
        onConfirm={(remarks) => {
          setRejectVisible(false);
          onReject?.(remarks);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas },
  content: { padding: spacing.md, paddingTop: spacing.sm, gap: spacing.md },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginHorizontal: spacing.md,
    marginTop: spacing.md,
    padding: spacing.md,
    borderRadius: radii.xl,
    backgroundColor: colors.primary,
    ...shadows.card,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.2)',
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'center',
    gap: 6,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 6,
    borderRadius: radii.pill,
  },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  staffCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radii.xl,
    backgroundColor: colors.white,
    ...shadows.card,
  },
  staffAvatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primarySoft,
    borderWidth: 2,
    borderColor: colors.white,
  },
  statPill: {
    alignItems: 'center',
    maxWidth: 108,
    backgroundColor: colors.primarySoft,
    borderRadius: radii.lg,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.sm,
  },
  statPillValue: { fontSize: 18, lineHeight: 22, color: colors.primary, fontWeight: '800' },
  statsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  statChip: {
    flex: 1,
    alignItems: 'center',
    backgroundColor: colors.white,
    borderRadius: radii.lg,
    paddingVertical: spacing.md,
    ...shadows.card,
  },
  highlightBox: {
    padding: spacing.md,
    borderRadius: radii.xl,
    backgroundColor: colors.primary,
    ...shadows.hero,
  },
  highlightIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.18)',
  },
  highlightAmount: { fontSize: 30, lineHeight: 36, marginTop: 4, fontWeight: '800' },
  card: {
    padding: spacing.md,
    borderRadius: radii.xl,
    backgroundColor: colors.white,
    ...shadows.card,
  },
  sectionLabel: {
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    fontWeight: '700',
    marginBottom: spacing.xs,
  },
  fieldsList: { gap: 0 },
  fieldRow: {
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  fieldRowLast: { borderBottomWidth: 0 },
  actions: {
    flexDirection: 'row',
    gap: spacing.sm,
    padding: spacing.md,
    backgroundColor: colors.white,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    ...shadows.hero,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radii.lg,
    backgroundColor: colors.errorBg,
  },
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
});
