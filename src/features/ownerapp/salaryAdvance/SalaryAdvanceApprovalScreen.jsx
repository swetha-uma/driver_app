import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';

import AppText from '../../../components/common/AppText';
import ErrorText from '../../../components/common/ErrorText';
import RequestsHeaderCard from '../components/RequestsHeaderCard';
import RequestCard from '../components/RequestCard';
import ApprovalDetail from '../components/ApprovalDetail';
import EmptyState from '../components/EmptyState';
import PageLoader from '../components/PageLoader';
import StatusDropdown from '../components/StatusDropdown';
import CalendarDatePicker from '../components/CalendarDatePicker';
import StaffSalaryList from '../components/StaffSalaryList';
import {
  approveOwnerAdvanceRequest,
  approveOwnerSalaryStructure,
  fetchOwnerAdvanceRequests,
  fetchOwnerSalaryStructureDetail,
  fetchOwnerSalaryStructures,
  rejectOwnerAdvanceRequest,
  rejectOwnerSalaryStructure,
} from '../api/ownerApi';
import { matchesDateRange, matchesStatusFilter } from '../utils/ownerFilters';
import { colors } from '../../../theme/colors';
import { spacing } from '../../../theme/spacing';

function formatMoney(value) {
  const n = Number(value || 0);
  return `₹${n.toLocaleString('en-IN')}`;
}

function formatDay(iso) {
  if (!iso) return '';
  const d = new Date(`${String(iso).slice(0, 10)}T00:00:00`);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

function buildRows(advances, structures) {
  const rows = [];
  (advances || []).forEach((adv) => {
    rows.push({
      id: `advance-${adv.id}`,
      kind: 'advance',
      icon: 'wallet',
      title: `${adv.staffName || 'Staff'} · Advance`,
      detailTitle: 'Salary advance request',
      subtitle: formatMoney(adv.amount),
      reason: adv.reason || '',
      decisionNote: adv.decisionRemarks || '',
      status: String(adv.status || 'PENDING').toUpperCase(),
      dateValue: adv.requestDate,
      sourceId: adv.id,
      staffInfo: { name: adv.staffName, code: adv.employeeCode, designation: adv.designation },
      highlight: {
        label: 'Salary advance request',
        amount: formatMoney(adv.amount),
        caption: 'Amount requested',
      },
      fields: [
        { label: 'Staff', value: adv.staffName },
        { label: 'Designation', value: adv.designation },
        { label: 'Amount', value: formatMoney(adv.amount) },
        { label: 'Requested on', value: formatDay(adv.requestDate) },
      ],
    });
  });
  (structures || []).forEach((s) => {
    rows.push({
      id: `salary-${s.id}`,
      kind: 'salary',
      icon: 'cash',
      title: `${s.employeeName || 'Staff'} · Salary set`,
      detailTitle: 'Salary approval',
      subtitle: `Effective ${formatDay(s.effectiveFrom)}`,
      reason: '',
      // Why: this list only ever contains PENDING_APPROVAL rows (owner-app calls listPending) — normalize
      // to PENDING so the shared ApprovalCard/ApprovalDetail status handling shows Approve/Reject.
      status: 'PENDING',
      dateValue: s.effectiveFrom,
      sourceId: s.id,
      staffInfo: { name: s.employeeName, code: s.employeeCode, designation: s.designation },
      fields: [
        { label: 'Employee', value: s.employeeName },
        { label: 'Designation', value: s.designation },
        { label: 'Effective from', value: formatDay(s.effectiveFrom) },
      ],
    });
  });
  rows.sort((a, b) => String(b.id).localeCompare(String(a.id)));
  return rows;
}

/** Owner screen — Salary (a staff/teacher's salary set or updated) and Salary Advance approvals. */
export default function SalaryAdvanceApprovalScreen({ ownerToken, pushTarget, onPushTargetHandled }) {
  const [rows, setRows] = useState([]);
  const [activeTab, setActiveTab] = useState('salary');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [selectedId, setSelectedId] = useState(null);
  const [structureDetail, setStructureDetail] = useState(null);
  const [structureLoading, setStructureLoading] = useState(false);
  const [statusFilter, setStatusFilter] = useState('pending');
  const [dateFilter, setDateFilter] = useState({ from: null, to: null });
  const [decidedOverride, setDecidedOverride] = useState(null);

  // Why: `silent` is used for the background refresh right after Approve/Reject — it must
  // update `rows` without flashing the full-screen spinner over the list.
  const load = useCallback(async ({ silent = false, advanceDecision } = {}) => {
    if (!ownerToken) {
      setRows([]);
      setLoading(false);
      return [];
    }
    if (!silent) setLoading(true);
    if (!silent) setError('');
    try {
      const [advances, structures] = await Promise.all([
        fetchOwnerAdvanceRequests(ownerToken).catch(() => []),
        fetchOwnerSalaryStructures(ownerToken).catch(() => []),
      ]);
      const refreshedRows = buildRows(advances, structures);
      if (advanceDecision) {
        const index = refreshedRows.findIndex((row) => row.id === advanceDecision.id);
        if (index < 0) refreshedRows.unshift(advanceDecision);
        else refreshedRows[index] = {
          ...refreshedRows[index],
          status: advanceDecision.status,
          decisionNote: refreshedRows[index].decisionNote || advanceDecision.decisionNote,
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
    if (loading || !pushTarget || pushTarget.tab !== 'salary') return;
    const targetTab = pushTarget.entityType === 'SALARY_ADVANCE' ? 'advance' : 'salary';
    const match = rows.find((row) => row.id === `${targetTab}-${pushTarget.requestId}`);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setActiveTab(targetTab);
    setStatusFilter('pending');
    setDateFilter({ from: null, to: null });
    if (match) {
      setSelectedId(match.id);
      setError('');
      setActionError('');
      setDecidedOverride(null);
    }
    onPushTargetHandled?.();
  }, [loading, rows, pushTarget, onPushTargetHandled]);

  const selected = useMemo(() => rows.find((r) => r.id === selectedId) || null, [rows, selectedId]);

  const tabRows = useMemo(() => rows.filter((row) => row.kind === activeTab), [rows, activeTab]);
  const visible = useMemo(
    () => tabRows.filter((row) => {
      const status = row.kind === 'advance' && (row.status === 'ACTIVE' || row.status === 'CLOSED')
        ? 'APPROVED'
        : row.status;
      return matchesStatusFilter(status, statusFilter) && matchesDateRange(row.dateValue, dateFilter);
    }),
    [tabRows, statusFilter, dateFilter],
  );

  // Why: once decided, keep showing the final status on this same screen instead of bouncing
  // back to the list — and keep it visible even if a background refresh drops this row from
  // the pending list (salary structures only ever list PENDING_APPROVAL rows).
  const displayed = decidedOverride?.id === selectedId ? decidedOverride : selected;

  useEffect(() => {
    if (!displayed || displayed.kind !== 'salary') {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setStructureDetail(null);
      return;
    }
    let cancelled = false;
    setStructureLoading(true);
    fetchOwnerSalaryStructureDetail(ownerToken, displayed.sourceId)
      .then((detail) => {
        if (!cancelled) setStructureDetail(detail);
      })
      .catch(() => {
        if (!cancelled) setStructureDetail(null);
      })
      .finally(() => {
        if (!cancelled) setStructureLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [displayed, ownerToken]);

  const act = useCallback(
    async (row, action, remarks) => {
      // Why: a fast double-tap on Approve/Reject must not fire the request twice
      if (busyRef.current) return;
      busyRef.current = true;
      setBusy(true);
      setActionError('');
      const finalStatus = action === 'reject' ? 'REJECTED' : row.kind === 'advance' ? 'ACTIVE' : 'APPROVED';
      try {
        if (row.kind === 'advance') {
          if (action === 'approve') await approveOwnerAdvanceRequest(ownerToken, row.sourceId);
          else await rejectOwnerAdvanceRequest(ownerToken, row.sourceId, remarks);
        } else {
          if (action === 'approve') await approveOwnerSalaryStructure(ownerToken, row.sourceId);
          else await rejectOwnerSalaryStructure(ownerToken, row.sourceId, remarks);
        }
        // Why: reflect the new status immediately — don't make the user wait for the
        // background refetch round-trip just to see the button state change.
        const typedNote = action === 'reject' ? remarks : row.decisionNote;
        const decision = { ...row, status: finalStatus, decisionNote: typedNote };
        setDecidedOverride(decision);
        const advanceDecision = row.kind === 'advance' ? decision : undefined;
        if (advanceDecision) {
          setRows((current) => current.map((item) => item.id === row.id ? decision : item));
        }
        const refreshedRows = await load({ silent: true, advanceDecision });
        const refreshedRequest = refreshedRows?.find((item) => item.id === row.id);
        if (refreshedRequest) {
          // Why: the action we just performed is authoritative — never let a possibly-stale
          // refetch downgrade the status back to PENDING (and for 'salary' rows, the pending-only
          // list endpoint simply won't include this row anymore, so refreshedRequest stays unset —
          // the optimistic update above is what keeps the final state visible in that case).
          setDecidedOverride({
            ...refreshedRequest,
            status: finalStatus,
            decisionNote: refreshedRequest.decisionNote || typedNote,
          });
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
    // Why: salary rows fetch their breakdown (gross total, salary heads) after the row is
    // selected — show one full-screen branded loader instead of the detail page popping in
    // piece by piece (top bar, then staff card, then "Loading salary heads…" inline).
    if (displayed.kind === 'salary' && structureLoading) {
      return <PageLoader fullScreen icon="school-outline" label="Loading salary details…" />;
    }
    const decisionNote = displayed.decisionNote
      || (displayed.kind === 'salary' && displayed.status === 'REJECTED' ? structureDetail?.remarks : undefined);
    // Why: advance rows already carry a `highlight` (amount requested); salary structure rows
    // don't, so give them the same blue headline card once the gross total loads, for
    // visual consistency with Scholarship/Advance.
    const highlight = displayed.highlight
      || (displayed.kind === 'salary' && structureDetail?.totalGross
        ? {
          label: 'Salary approval',
          amount: formatMoney(structureDetail.totalGross),
          caption: `Effective from ${formatDay(displayed.dateValue)}`,
        }
        : undefined);
    // Why: mirror Scholarship's pattern of repeating the headline amount as a field row too —
    // keeps the details card the same length once the gross total has loaded.
    const fields = displayed.kind === 'salary' && structureDetail?.totalGross
      ? [...displayed.fields, { label: 'Monthly gross', value: formatMoney(structureDetail.totalGross) }]
      : displayed.fields;
    return (
      <ApprovalDetail
        title={displayed.detailTitle || displayed.title}
        subtitle={displayed.subtitle}
        status={displayed.status}
        staffInfo={displayed.staffInfo}
        highlight={highlight}
        fields={fields}
        reason={displayed.reason}
        decisionNote={decisionNote}
        error={actionError || error}
        busy={busy}
        onApprove={() => act(displayed, 'approve')}
        onReject={(remarks) => act(displayed, 'reject', remarks)}
        rejectMaxLength={displayed.kind === 'advance' ? 500 : undefined}
        onBack={() => {
          setError('');
          setActionError('');
          setDecidedOverride(null);
          setSelectedId(null);
        }}
      >
        {displayed.kind === 'salary' ? (
          <>
            {!structureLoading && structureDetail?.beforeLines?.length ? (
              <StaffSalaryList
                title="Current salary (before this change)"
                lines={structureDetail.beforeLines}
                totalGross={structureDetail.beforeTotalGross}
              />
            ) : null}
            <StaffSalaryList
              title="Requested salary"
              lines={structureDetail?.lines}
              totalGross={structureDetail?.totalGross}
              loading={structureLoading}
            />
          </>
        ) : null}
      </ApprovalDetail>
    );
  }

  return (
    <View style={styles.screen}>
      <RequestsHeaderCard
        title="Salary & Advance"
        icon="cash-outline"
        tabs={[
          { id: 'salary', label: 'Salary', count: rows.filter((row) => row.kind === 'salary' && row.status === 'PENDING').length },
          { id: 'advance', label: 'Advance', count: rows.filter((row) => row.kind === 'advance' && row.status === 'PENDING').length },
        ]}
        activeTab={activeTab}
        onChangeTab={(tab) => {
          setActiveTab(tab);
          setStatusFilter('pending');
          setActionError('');
        }}
      />
      <View style={styles.filterRow}>
        <StatusDropdown value={statusFilter} onChange={setStatusFilter} />
        <View style={styles.dateFilter}>
          <CalendarDatePicker value={dateFilter} onChange={setDateFilter} />
        </View>
      </View>

      {actionError ? <ErrorText message={actionError} color={colors.errorText} style={styles.actionError} /> : null}

      {loading ? (
        <PageLoader icon="cash-outline" label="Loading salary & advance requests…" />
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
            icon="cash-outline"
            message={
              tabRows.length
                ? 'No requests match these filters.'
                : activeTab === 'salary'
                  ? 'There are no salary requests right now.'
                  : 'There are no advance requests right now.'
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
              name={row.staffInfo.name || 'Staff'}
              roleTypeLabel={[row.staffInfo.designation, row.detailTitle].filter(Boolean).join(' · ')}
              status={row.status}
              fields={row.fields}
              reason={row.reason}
              decisionNote={row.decisionNote}
              busy={busy}
              rejectMaxLength={500}
              onViewDetails={() => {
                setError('');
                setActionError('');
                setDecidedOverride(null);
                setSelectedId(row.id);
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
});
