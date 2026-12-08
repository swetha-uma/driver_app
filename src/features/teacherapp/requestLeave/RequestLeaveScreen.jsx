import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import AppText from '../../../components/common/AppText';
import {
  createTeacherLeaveRequest,
  fetchTeacherLeaveBalances,
  fetchTeacherLeaveTypes,
} from '../api/teacherApi';
import { colors } from '../../../theme/colors';
import { radii, shadows } from '../../../theme/theme';
import { spacing } from '../../../theme/spacing';

const FALLBACK_TYPES = [
  { id: 'casual', name: 'Casual leave' },
  { id: 'earned', name: 'Earned Leave' },
  { id: 'sick', name: 'Sick Leave' },
];

function pad2(n) { // KAN-28 | Teacher App Module Requirement | Created by Swetha on 18 Nov 2026 | Staff late reason, leave, push ack dialog, and payroll late/leave review.
  return String(n).padStart(2, '0');
}

function toIso(d) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function startOfToday() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

function parseIso(value) {
  if (!value) return null;
  const [y, m, day] = value.split('-').map(Number);
  if (!y || !m || !day) return null;
  return new Date(y, m - 1, day);
}

function monthLabel(year, monthIndex) {
  return new Date(year, monthIndex, 1).toLocaleString(undefined, { month: 'long', year: 'numeric' });
}

function formatDisplayDate(iso) {
  const d = parseIso(iso);
  if (!d) return 'Pick date';
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

function daysBetweenInclusive(fromIso, toIso) {
  const a = parseIso(fromIso);
  const b = parseIso(toIso);
  if (!a || !b) return 0;
  return Math.max(0, Math.round((b.getTime() - a.getTime()) / 86400000) + 1);
}

/** Bottom sheet — one row per leave type with its balance + a radio. */
function LeaveTypeSheet({ visible, types, balances, selectedId, onClose, onSelect }) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.sheetWrap}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={styles.sheetCard}>
          <View style={styles.sheetHandle} />
          <AppText variant="title" style={styles.sheetTitle}>
            Select leave type
          </AppText>
          {types.map((t) => {
            const left = balances.find((b) => b.leaveTypeId === t.id)?.closing;
            const on = selectedId === t.id;
            return (
              <Pressable
                key={t.id}
                style={styles.sheetRow}
                onPress={() => {
                  onSelect(t.id);
                  onClose();
                }}
              >
                <View style={{ flex: 1 }}>
                  <AppText variant="body" style={styles.sheetRowTitle}>{t.name}</AppText>
                  <AppText variant="caption" color={colors.textSecondary}>
                    {left != null ? `${left} day${left === 1 ? '' : 's'} available` : 'No balance limit'}
                  </AppText>
                </View>
                <View style={[styles.radioOuter, on && styles.radioOuterOn]}>
                  {on ? <View style={styles.radioInner} /> : null}
                </View>
              </Pressable>
            );
          })}
        </View>
      </View>
    </Modal>
  );
}

/** Month grid calendar — Expo-safe, no native date picker module. */
function DateCalendarModal({ visible, title, value, minDate, onClose, onSelect }) {
  const selected = parseIso(value) || minDate || startOfToday();
  const [cursor, setCursor] = useState(new Date(selected.getFullYear(), selected.getMonth(), 1));

  useEffect(() => {
    if (!visible) return;
    const base = parseIso(value) || minDate || startOfToday();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCursor(new Date(base.getFullYear(), base.getMonth(), 1));
  }, [visible, value, minDate]);

  const cells = useMemo(() => {
    const year = cursor.getFullYear();
    const month = cursor.getMonth();
    const firstDow = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const out = [];
    for (let i = 0; i < firstDow; i += 1) out.push(null);
    for (let day = 1; day <= daysInMonth; day += 1) out.push(new Date(year, month, day));
    return out;
  }, [cursor]);

  const minTs = (minDate || startOfToday()).getTime();
  const selectedIso = value || '';

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.calBackdrop}>
        <View style={styles.calCard}>
          <View style={styles.calHeader}>
            <AppText variant="title">{title}</AppText>
            <Pressable onPress={onClose} hitSlop={10}>
              <Ionicons name="close" size={22} color={colors.textSecondary} />
            </Pressable>
          </View>
          <View style={styles.calNav}>
            <Pressable
              onPress={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1))}
              style={styles.calNavBtn}
            >
              <Ionicons name="chevron-back" size={20} color={colors.primary} />
            </Pressable>
            <AppText variant="subtitle">{monthLabel(cursor.getFullYear(), cursor.getMonth())}</AppText>
            <Pressable
              onPress={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1))}
              style={styles.calNavBtn}
            >
              <Ionicons name="chevron-forward" size={20} color={colors.primary} />
            </Pressable>
          </View>
          <View style={styles.calWeekRow}>
            {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => (
              <AppText key={`${d}-${i}`} variant="caption" color={colors.textSecondary} style={styles.calWeekDay}>
                {d}
              </AppText>
            ))}
          </View>
          <View style={styles.calGrid}>
            {cells.map((day, idx) => {
              if (!day) return <View key={`e-${idx}`} style={styles.calCell} />;
              const iso = toIso(day);
              const disabled = day.getTime() < minTs;
              const active = iso === selectedIso;
              return (
                <Pressable
                  key={iso}
                  disabled={disabled}
                  onPress={() => {
                    onSelect(iso);
                    onClose();
                  }}
                  style={[styles.calCell, disabled && styles.calCellOff]}
                >
                  {/* Why: fixed circle inside cell — % width + borderRadius looked square */}
                  <View style={[styles.calDayCircle, active && styles.calDayCircleOn]}>
                    <AppText
                      variant="body"
                      color={active ? colors.white : disabled ? colors.textMuted : colors.textPrimary}
                      style={{ fontWeight: active ? '700' : '500', textAlign: 'center' }}
                    >
                      {day.getDate()}
                    </AppText>
                  </View>
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>
    </Modal>
  );
}

/** Request leave — type sheet, side-by-side dates, segmented Full/Half day, theme submit. */
export default function RequestLeaveScreen({ teacherToken, staffName, designation, navigation }) {
  const today = useMemo(() => startOfToday(), []);
  const todayIso = useMemo(() => toIso(today), [today]);

  const [types, setTypes] = useState([]);
  const [balances, setBalances] = useState([]);
  const [leaveTypeId, setLeaveTypeId] = useState(null);
  const [typeSheetOpen, setTypeSheetOpen] = useState(false);
  const [fromDate, setFromDate] = useState(todayIso);
  const [toDate, setToDate] = useState(todayIso);
  const [dayMode, setDayMode] = useState('FULL'); // FULL | HALF
  const [halfDaySession, setHalfDaySession] = useState('MORNING');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [picker, setPicker] = useState(null); // 'from' | 'to' | null
  const [keyboardPad, setKeyboardPad] = useState(0);
  const scrollRef = useRef(null);

  const selectedType = types.find((t) => t.id === leaveTypeId) || null;
  const selectedBalance = balances.find((b) => b.leaveTypeId === leaveTypeId)?.closing;
  const duration = dayMode === 'HALF' ? 0.5 : daysBetweenInclusive(fromDate, toDate);
  const durationLabel = `${duration} day${duration === 1 ? '' : 's'}`;
  const balanceAfterLabel = selectedBalance != null
    ? `${selectedBalance} → ${Math.max(0, selectedBalance - duration)} days`
    : 'No limit';

  useEffect(() => {
    (async () => {
      try {
        const [t, b] = await Promise.all([
          fetchTeacherLeaveTypes(teacherToken),
          fetchTeacherLeaveBalances(teacherToken),
        ]);
        const balList = b || [];
        setBalances(balList);
        // Why: hide leave types with no remaining days (same rule as web create request).
        const closingByType = new Map(
          balList.map((row) => [row.leaveTypeId, Number(row.closing) || 0]),
        );
        const source = t?.length ? t : FALLBACK_TYPES;
        const usable = source.filter((type) => (closingByType.get(type.id) ?? 0) > 0);
        setTypes(usable);
        setLeaveTypeId(usable[0]?.id ?? null);
      } catch (e) {
        setError(e.message || 'Could not load leave types');
      }
    })();
  }, [teacherToken]);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const onShow = (e) => {
      const height = e?.endCoordinates?.height || 0;
      // Why: keep description + submit above the keyboard (Android still clips slightly without this).
      setKeyboardPad(Math.max(0, height - (Platform.OS === 'ios' ? 12 : 0)));
      setTimeout(() => scrollRef.current?.scrollToEnd?.({ animated: true }), 60);
    };
    const onHide = () => setKeyboardPad(0);
    const showSub = Keyboard.addListener(showEvent, onShow);
    const hideSub = Keyboard.addListener(hideEvent, onHide);
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  function focusReasonField() {
    setTimeout(() => scrollRef.current?.scrollToEnd?.({ animated: true }), 80);
  }

  async function submit() {
    if (!leaveTypeId) {
      setError('No leave type with remaining days. Contact admin to set leave balance.');
      return;
    }
    if (!fromDate || !toDate) {
      setError('Please pick from and to dates');
      return;
    }
    if (toDate < fromDate) {
      setError('To date must be on or after from date');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await createTeacherLeaveRequest(teacherToken, {
        leaveTypeId,
        fromDate,
        toDate: dayMode === 'HALF' ? fromDate : toDate || fromDate,
        halfDay: dayMode === 'HALF',
        halfDaySession: dayMode === 'HALF' ? halfDaySession : null,
        reason,
      });
      navigation.navigate('MyLeaves');
    } catch (e) {
      setError(e.message || 'Could not submit leave');
    } finally {
      setSaving(false);
    }
  }

  const fromMin = today;
  const toMin = parseIso(fromDate) || today;

  return (
    <KeyboardAvoidingView
      style={styles.wrap}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 88 : 0}
    >
    <ScrollView
      ref={scrollRef}
      style={styles.scroll}
      contentContainerStyle={[styles.content, { paddingBottom: spacing.xl * 2 + keyboardPad }]}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
    >
      <View style={styles.headerCard}>
        <View style={{ flex: 1 }}>
          <AppText variant="heading" color={colors.white} style={styles.title}>
            Request leave
          </AppText>
          <AppText variant="caption" color={colors.onPrimaryMuted}>
            {staffName || 'Staff'} · {designation || 'Staff'}
          </AppText>
        </View>
        <View style={styles.avatar}>
          <AppText variant="title" color={colors.primary}>{(staffName || 'S').charAt(0)}</AppText>
        </View>
      </View>

      <View style={styles.formCard}>
        <AppText variant="body" style={styles.sectionLabel}>
          Leave type
        </AppText>
        {types.length === 0 ? (
          <AppText variant="body" color={colors.textSecondary} style={{ marginBottom: spacing.sm }}>
            No leave types with remaining days. Ask admin to set your leave balance.
          </AppText>
        ) : (
          <Pressable style={styles.selectField} onPress={() => setTypeSheetOpen(true)}>
            <View style={{ flex: 1 }}>
              <AppText variant="body" style={styles.selectFieldTitle}>
                {selectedType?.name || 'Select leave type'}
              </AppText>
              <AppText variant="caption" color={colors.textSecondary}>
                {selectedBalance != null
                  ? `${selectedBalance} day${selectedBalance === 1 ? '' : 's'} available`
                  : 'No balance limit'}
              </AppText>
            </View>
            <Ionicons name="chevron-down" size={20} color={colors.textSecondary} />
          </Pressable>
        )}

        <View style={styles.periodRow}>
          <View style={{ flex: 1 }}>
            <AppText variant="body" style={styles.fieldLabel}>
              From date
            </AppText>
            <Pressable style={styles.dateField} onPress={() => setPicker('from')}>
              <AppText variant="body" color={colors.textPrimary}>
                {formatDisplayDate(fromDate)}
              </AppText>
              <Ionicons name="calendar-outline" size={18} color={colors.primary} />
            </Pressable>
          </View>

          {dayMode === 'FULL' ? (
            <View style={{ flex: 1 }}>
              <AppText variant="body" style={styles.fieldLabel}>
                To date
              </AppText>
              <Pressable style={styles.dateField} onPress={() => setPicker('to')}>
                <AppText variant="body" color={colors.textPrimary}>
                  {formatDisplayDate(toDate)}
                </AppText>
                <Ionicons name="calendar-outline" size={18} color={colors.primary} />
              </Pressable>
            </View>
          ) : null}
        </View>
        <View style={styles.infoNote}>
          <Ionicons name="information-circle-outline" size={15} color={colors.textSecondary} />
          <AppText variant="caption" color={colors.textSecondary}>
            Today can be selected only before school starts
          </AppText>
        </View>

        <AppText variant="body" style={styles.sectionLabel}>
          Day option
        </AppText>
        <View style={styles.segmented}>
          {[
            { id: 'FULL', label: 'Full day' },
            { id: 'HALF', label: 'Half day' },
          ].map((opt) => {
            const on = dayMode === opt.id;
            return (
              <Pressable
                key={opt.id}
                style={[styles.segment, on && styles.segmentOn]}
                onPress={() => {
                  setDayMode(opt.id);
                  if (opt.id === 'HALF') setToDate(fromDate);
                }}
              >
                <AppText variant="body" style={[styles.segmentText, on && styles.segmentTextOn]}>
                  {opt.label}
                </AppText>
              </Pressable>
            );
          })}
        </View>

        {dayMode === 'HALF' ? (
          <>
            <AppText variant="body" style={styles.sectionLabel}>
              Half day session
            </AppText>
            <View style={styles.row}>
              {[
                { id: 'MORNING', label: 'Morning' },
                { id: 'AFTERNOON', label: 'Afternoon' },
              ].map((s) => {
                const on = halfDaySession === s.id;
                return (
                  <Pressable
                    key={s.id}
                    style={[styles.optionChip, on && styles.optionChipOn]}
                    onPress={() => setHalfDaySession(s.id)}
                  >
                    <AppText variant="body" color={on ? colors.white : colors.textPrimary} style={styles.chipText}>
                      {s.label}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
          </>
        ) : null}

        <AppText variant="body" style={styles.sectionLabel}>
          Reason for management
        </AppText>
        <TextInput
          style={[styles.input, styles.area]}
          value={reason}
          onChangeText={setReason}
          multiline
          placeholder="Why you need leave"
          placeholderTextColor={colors.textMuted}
          textAlignVertical="top"
          onFocus={focusReasonField}
        />

        {error ? (
          <AppText variant="body" color={colors.errorText} style={{ marginTop: spacing.md }}>
            {error}
          </AppText>
        ) : null}

        {leaveTypeId ? (
          <View style={[styles.summaryBar, { marginTop: spacing.md }]}>
            <View>
              <AppText variant="caption" color={colors.textSecondary}>Duration</AppText>
              <AppText variant="body" style={styles.summaryValue}>
                {durationLabel} · {selectedType?.name || 'Leave'}
              </AppText>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <AppText variant="caption" color={colors.textSecondary}>Balance after</AppText>
              <AppText variant="body" style={styles.summaryValue}>
                {balanceAfterLabel}
              </AppText>
            </View>
          </View>
        ) : null}
      </View>

      <Pressable
        style={[styles.submitBtn, (saving || !leaveTypeId) && styles.submitBtnDisabled]}
        disabled={saving || !leaveTypeId}
        onPress={submit}
      >
        <AppText variant="button" color={colors.white} style={styles.submitText}>
          {saving ? 'Submitting…' : 'Submit leave request'}
        </AppText>
      </Pressable>

      <LeaveTypeSheet
        visible={typeSheetOpen}
        types={types}
        balances={balances}
        selectedId={leaveTypeId}
        onClose={() => setTypeSheetOpen(false)}
        onSelect={setLeaveTypeId}
      />

      <DateCalendarModal
        visible={picker === 'from'}
        title="From date"
        value={fromDate}
        minDate={fromMin}
        onClose={() => setPicker(null)}
        onSelect={(iso) => {
          setFromDate(iso);
          if (!toDate || toDate < iso || dayMode === 'HALF') setToDate(iso);
        }}
      />
      <DateCalendarModal
        visible={picker === 'to'}
        title="To date"
        value={toDate}
        minDate={toMin}
        onClose={() => setPicker(null)}
        onSelect={setToDate}
      />
    </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.canvas },
  scroll: { flex: 1 },
  content: { padding: spacing.md, gap: spacing.sm, paddingBottom: spacing.xl * 2 },
  title: { marginBottom: spacing.xs, fontWeight: '700' },
  label: { marginTop: spacing.sm },
  sectionLabel: {
    marginTop: spacing.md,
    marginBottom: spacing.xs,
    fontWeight: '700',
    fontSize: 14,
    color: colors.textPrimary,
  },
  headerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radii.xl,
    backgroundColor: colors.primary,
    ...shadows.hero,
  },
  avatar: {
    width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.white,
  },
  formCard: {
    marginTop: spacing.sm,
    padding: spacing.md,
    borderRadius: radii.xl,
    backgroundColor: colors.white,
    ...shadows.card,
  },
  selectField: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.white,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
  },
  selectFieldTitle: { fontWeight: '700', color: colors.textPrimary },
  periodRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  fieldLabel: { marginBottom: spacing.xs, fontWeight: '600', color: colors.textSecondary },
  infoNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginTop: spacing.sm,
  },
  segmented: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  segment: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: spacing.md,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
  },
  segmentOn: { borderColor: colors.primary, backgroundColor: colors.primary },
  segmentText: { fontWeight: '600', color: colors.textSecondary },
  segmentTextOn: { color: colors.white },
  summaryBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: colors.primarySoft,
    borderRadius: radii.lg,
    padding: spacing.md,
  },
  summaryValue: { fontWeight: '700', color: colors.textPrimary },
  sheetWrap: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(15,27,61,0.45)',
  },
  sheetCard: {
    backgroundColor: colors.white,
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    padding: spacing.md,
    paddingBottom: spacing.xl,
  },
  sheetHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.border,
    alignSelf: 'center',
    marginBottom: spacing.sm,
  },
  sheetTitle: { marginBottom: spacing.sm },
  sheetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  sheetRowTitle: { fontWeight: '700', color: colors.textPrimary },
  radioOuter: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOuterOn: { borderColor: colors.primary },
  radioInner: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: colors.primary,
  },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  optionChip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    borderRadius: radii.md,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
    minWidth: 110,
    alignItems: 'center',
  },
  optionChipOn: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  chipText: { fontWeight: '600' },
  dateField: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.white,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
  },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    padding: spacing.md,
    backgroundColor: colors.white,
    color: colors.textPrimary,
    fontSize: 15,
  },
  area: { minHeight: 100, textAlignVertical: 'top' },
  submitBtn: {
    marginTop: spacing.md,
    backgroundColor: colors.primary,
    paddingVertical: spacing.md + 2,
    borderRadius: radii.md,
    alignItems: 'center',
    ...shadows.card,
  },
  submitBtnDisabled: { opacity: 0.7 },
  submitText: { fontWeight: '700', letterSpacing: 0.3 },
  calBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15,27,61,0.45)',
    justifyContent: 'center',
    padding: spacing.md,
  },
  calCard: {
    backgroundColor: colors.white,
    borderRadius: radii.xl,
    padding: spacing.md,
    ...shadows.card,
  },
  calHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
  },
  calNav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
  },
  calNavBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primarySoft,
  },
  calWeekRow: { flexDirection: 'row', marginBottom: spacing.xs },
  calWeekDay: { width: `${100 / 7}%`, textAlign: 'center', fontWeight: '600' },
  calGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  calCell: {
    width: `${100 / 7}%`,
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  calDayCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  calDayCircleOn: {
    backgroundColor: colors.primary,
  },
  calCellOff: { opacity: 0.35 },
});
