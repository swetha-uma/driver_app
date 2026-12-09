import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';

import AppText from '../../../components/common/AppText';
import ErrorText from '../../../components/common/ErrorText';
import OwnerHeader from '../components/OwnerHeader';
import RequestCard from '../components/RequestCard';
import ApprovalDetail from '../components/ApprovalDetail';
import EmptyState from '../components/EmptyState';
import PageLoader from '../components/PageLoader';
import StatusDropdown from '../components/StatusDropdown';
import CalendarDatePicker from '../components/CalendarDatePicker';
import {
  approveOwnerScholarshipRequest,
  fetchOwnerScholarshipRequests,
  rejectOwnerScholarshipRequest,
} from '../api/ownerApi';
import { matchesDateRange, matchesStatusFilter } from '../utils/ownerFilters';
import { colors } from '../../../theme/colors';
import { radii, shadows } from '../../../theme/theme';
import { spacing } from '../../../theme/spacing';

function formatMoney(value) {
  const n = Number(value || 0);
  return `₹${n.toLocaleString('en-IN')}`;
}

// Why: a scheme discounts by a flat amount, a percentage, or both — showing only
// `discountAmount` left percentage-only requests (discountAmount == 0) with nothing visible.
function formatDiscount({ discountAmount, discountPercent } = {}) {
  const amount = Number(discountAmount || 0);
  const percent = Number(discountPercent || 0);
  if (amount > 0 && percent > 0) return `${formatMoney(amount)} + ${percent}%`;
  if (percent > 0) return `${percent}%`;
  return formatMoney(amount);
}

function formatHistoryDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

function buildRows(requests) {
  return (requests || [])
    .map((req) => {
      // Why: "Already applied" is a heads-up about other requests still awaiting a decision —
      // once a sibling request is approved or rejected it's a settled outcome, not something to
      // flag, so it drops off here (even though the server still returns it for completeness).
      const pendingSiblings = (req.otherRequestsForStudent || []).filter(
        (item) => String(item.status || '').toUpperCase() === 'PENDING',
      );
      return {
        id: `scholarship-${req.id}`,
        icon: 'school',
        title: `${req.studentName || 'Student'} · ${req.schemeName || 'Scholarship'}`,
        detailTitle: `${req.schemeName || 'Scholarship'} request`,
        subtitle: `${req.className ? req.className + ' · ' : ''}${formatDiscount(req)}`,
        reason: req.reason || '',
        decisionNote: req.decisionRemarks || '',
        status: String(req.status || 'PENDING').toUpperCase(),
        dateValue: req.createdAt,
        sourceId: req.id,
        staffInfo: { name: req.studentName, code: req.className },
        statCards: [
          { label: 'Already applied', value: pendingSiblings.length },
        ],
        highlight: {
          label: `${req.schemeName || 'Scholarship'} request`,
          amount: formatDiscount(req),
          caption: 'Discount requested',
        },
        otherRequests: pendingSiblings,
        fields: [
          { label: 'Student', value: req.studentName },
          { label: 'Class', value: req.className },
          { label: 'Scheme', value: req.schemeName },
          { label: 'Discount', value: formatDiscount(req) },
        ],
      };
    })
    .sort((a, b) => String(b.id).localeCompare(String(a.id)));
}

/** Owner screen with inline scholarship decisions and optional request history. */
export default function ScholarshipApprovalScreen({ ownerToken, pushTarget, onPushTargetHandled }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [selectedId, setSelectedId] = useState(null);
  const [statusFilter, setStatusFilter] = useState('pending');
  const [dateFilter, setDateFilter] = useState({ from: null, to: null });
  const [decidedOverride, setDecidedOverride] = useState(null);

  // Why: `silent` is used for the background refresh right after Approve/Reject — it must
  // update `rows` without flashing the full-screen spinner over the list.
  const load = useCallback(async ({ silent = false, decision } = {}) => {
    if (!ownerToken) {
      setRows([]);
      setLoading(false);
      return [];
    }
    if (!silent) setLoading(true);
    if (!silent) setError('');
    try {
      const requests = await fetchOwnerScholarshipRequests(ownerToken);
      const refreshedRows = buildRows(requests);
      if (decision) {
        const index = refreshedRows.findIndex((row) => row.id === decision.id);
        if (index < 0) refreshedRows.unshift(decision);
        else refreshedRows[index] = {
          ...refreshedRows[index],
          status: decision.status,
          decisionNote: refreshedRows[index].decisionNote || decision.decisionNote,
        };
      }
      setRows(refreshedRows);
      return refreshedRows;
    } catch (e) {
      if (!silent) setError(e.message || 'Could not load requests');
      return null;
    } finally {
      if (!silent) setLoading(false);
    }
  }, [ownerToken]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  useEffect(() => {
    if (loading || !pushTarget || pushTarget.tab !== 'scholarship') return;
    const match = rows.find((row) => row.id === `scholarship-${pushTarget.requestId}`);
    if (match) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setStatusFilter('pending');
      setDateFilter({ from: null, to: null });
      setSelectedId(match.id);
      setError('');
      setActionError('');
      setDecidedOverride(null);
    }
    onPushTargetHandled?.();
  }, [loading, rows, pushTarget, onPushTargetHandled]);

  const selected = useMemo(() => rows.find((r) => r.id === selectedId) || null, [rows, selectedId]);

  const visible = useMemo(
    () => rows.filter((r) => matchesStatusFilter(r.status, statusFilter) && matchesDateRange(r.dateValue, dateFilter)),
    [rows, statusFilter, dateFilter],
  );

  // Why: once decided, keep showing the final status/reason on this same screen instead of
  // bouncing back to the list.
  const displayed = decidedOverride?.id === selectedId ? decidedOverride : selected;

  const act = useCallback(
    async (row, action, remarks) => {
      // Why: a fast double-tap on Approve/Reject must not fire the request twice
      if (busyRef.current) return;
      busyRef.current = true;
      setBusy(true);
      setActionError('');
      const finalStatus = action === 'approve' ? 'APPROVED' : 'REJECTED';
      try {
        if (action === 'approve') await approveOwnerScholarshipRequest(ownerToken, row.sourceId);
        else await rejectOwnerScholarshipRequest(ownerToken, row.sourceId, remarks);
        // Why: reflect the new status immediately — don't make the user wait for the
        // background refetch round-trip just to see the button state change.
        const decision = {
          ...row,
          status: finalStatus,
          decisionNote: action === 'reject' ? remarks : row.decisionNote,
        };
        setDecidedOverride(decision);
        setRows((current) => current.map((item) => item.id === row.id ? decision : item));
        const refreshedRows = await load({ silent: true, decision });
        const refreshedRequest = refreshedRows?.find((item) => item.id === row.id);
        if (refreshedRequest) {
          setDecidedOverride(refreshedRequest);
        }
      } catch (e) {
        setActionError(e.message || 'Could not update request');
      } finally {
        busyRef.current = false;
        setBusy(false);
      }
    },
    [ownerToken, load],
  );

  if (displayed) {
    return (
      <ApprovalDetail
        title={displayed.detailTitle || displayed.title}
        subtitle={displayed.subtitle}
        status={displayed.status}
        staffInfo={displayed.staffInfo}
        statCards={displayed.statCards}
        highlight={displayed.highlight}
        fields={displayed.fields}
        reason={displayed.reason}
        decisionNote={displayed.decisionNote}
        error={actionError || error}
        busy={busy}
        onApprove={() => act(displayed, 'approve')}
        onReject={(remarks) => act(displayed, 'reject', remarks)}
        onBack={() => {
          setError('');
          setActionError('');
          setDecidedOverride(null);
          setSelectedId(null);
        }}
      >
        {displayed.otherRequests.length ? (
          <View style={styles.historyCard}>
            <AppText variant="label">Already applied for this student</AppText>
            {displayed.otherRequests.map((item, idx) => (
              <View key={idx} style={[styles.historyRow, idx === displayed.otherRequests.length - 1 && styles.historyRowLast]}>
                <View style={{ flex: 1 }}>
                  <AppText variant="body" style={{ fontWeight: '700' }}>{item.schemeName || 'Scholarship'}</AppText>
                  <AppText variant="caption" color={colors.textSecondary}>
                    {[item.termScope, formatHistoryDate(item.createdAt)].filter(Boolean).join(' · ')}
                  </AppText>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <AppText variant="body" style={{ fontWeight: '700' }}>{formatDiscount(item)}</AppText>
                  {/* Why: every entry here is PENDING now (decided siblings are filtered out in
                      buildRows) — a status badge here would always say the same thing, so a plain
                      "Awaiting decision" caption explains why it's flagged instead. */}
                  <AppText variant="caption" color={colors.textSecondary}>Awaiting decision</AppText>
                </View>
              </View>
            ))}
          </View>
        ) : null}
      </ApprovalDetail>
    );
  }

  return (
    <View style={styles.screen}>
      <OwnerHeader icon="school-outline" title="Scholarship" gradient />
      <View style={styles.filterRow}>
        <StatusDropdown value={statusFilter} onChange={setStatusFilter} />
        <View style={styles.dateFilter}>
          <CalendarDatePicker value={dateFilter} onChange={setDateFilter} />
        </View>
      </View>

      {actionError ? <ErrorText message={actionError} color={colors.errorText} style={styles.actionError} /> : null}

      {loading ? (
        <PageLoader icon="school-outline" label="Loading scholarship requests…" />
      ) : error ? (
        <View style={styles.center}>
          <ErrorText message={error} variant="body" color={colors.errorText} textStyle={{ textAlign: 'center' }} />
        </View>
      ) : !visible.length ? (
        <ScrollView
          contentContainerStyle={styles.emptyWrap}
          refreshControl={<RefreshControl refreshing={false} onRefresh={load} />}
        >
          <EmptyState
            icon="school-outline"
            message={
              rows.length
                ? 'No requests match these filters.'
                : 'There are no pending scholarship requests right now.'
            }
          />
        </ScrollView>
      ) : (
        <ScrollView
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={false} onRefresh={load} />}
        >
          {visible.map((row) => (
            <RequestCard
              key={row.id}
              name={row.staffInfo.name || 'Student'}
              roleTypeLabel={row.staffInfo.code}
              status={row.status}
              fields={row.fields}
              reason={row.reason}
              decisionNote={row.decisionNote}
              busy={busy}
              onApprove={() => act(row, 'approve')}
              onReject={(remarks) => act(row, 'reject', remarks)}
              onViewDetails={() => {
                setError('');
                setActionError('');
                setDecidedOverride(null);
                setSelectedId(row.id);
                // Why: `rows` can be stale if a sibling request for this student was decided
                // elsewhere since the last load — refresh in the background so "Already
                // applied" self-corrects instead of showing an out-of-date sibling status.
                void load({ silent: true });
              }}
            />
          ))}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas },
  filterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    marginTop: spacing.md,
  },
  dateFilter: { flexDirection: 'row', flexGrow: 1, minWidth: 132 },
  actionError: { marginHorizontal: spacing.md, marginTop: spacing.sm },
  list: { padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xl },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  emptyWrap: { flexGrow: 1 },
  historyCard: {
    padding: spacing.md,
    borderRadius: radii.xl,
    backgroundColor: colors.white,
    ...shadows.card,
  },
  historyRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    marginTop: spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  historyRowLast: { borderBottomWidth: 0 },
});
