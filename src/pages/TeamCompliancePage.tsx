import { useState } from 'react';
import { PageHeader } from '../components/layout/PageHeader';
import { WeekNav } from '../components/timesheet/WeekNav';
import { StatusPill } from '../components/ui/StatusPill';
import { Banner } from '../components/timesheet/Banner';
import { WeekDetailTable } from '../components/timesheet/WeekDetailTable';
import { useTeamCompliance } from '../hooks/api/useTeam';
import { useWeekDetail } from '../hooks/api/useApprovals';
import { mondayOf, addDays, toISO, weekDays } from '../lib/dates';
import type { TeamComplianceRowDto } from '../api/types';
import controls from '../styles/controls.module.css';
import queueStyles from '../components/approvals/ApprovalQueue.module.css';
import { Icon } from '../components/ui/Icon';
import kpiStyles from '../components/timesheet/KpiStrip.module.css';
import styles from './TeamCompliance.module.css';
import { capacitySplitLabel, capacitySplitPercents } from '../lib/billableSplit';
import { WEEK_STATUS_LABELS } from '../types/meridian';
import { useSession } from '../session/SessionContext';
import { useUI } from '../components/ui/UIProvider';
import { NotifyNotStartedDialog } from '../components/team/NotifyNotStartedDialog';
import { HoverTip } from '../components/masterdata/HoverTip';
import { NotifyApproversDialog } from '../components/team/NotifyApproversDialog';
import type { PendingLevel1ApproverDto } from '../api/team';
import { teamApi, fmtNotified, type NotifyKind } from '../api/team';
import { ApiError } from '../api/httpClient';
import { useQuery } from '@tanstack/react-query';
import { teamAllocationsApi } from '../api/teamAllocations';
import { TeamProjectsPanel } from '../components/team/TeamProjectsPanel';

/** STATUS FILTER (Dec 2026): the statuses offered in the filter, in week order. */
const STATUS_FILTER_OPTIONS = ['NotStarted', 'Draft', 'PendingL1', 'PendingL2', 'Rejected', 'Approved'];

const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const COLUMN_COUNT = 13; // Resource, Department, 7 days, Logged, Cap., Billable split, Status

function cellClass(hours: number, dayType: string, leaveHalf: string | null) {
  if (dayType === 'L') return styles.lv;
  if (dayType === 'H') return styles.hd;
  if (dayType === 'LH' && leaveHalf) return styles.split;
  if (dayType === 'LH' && hours === 0) return styles.lh;
  if (dayType === 'WFH' && hours === 0) return styles.wfh;
  if (dayType === 'OD' && hours === 0) return styles.od;
  if (hours === 0) return styles.z;
  if (hours < 4) return styles.lo;
  if (hours < 8) return styles.md;
  return styles.hi;
}

// For a half-day-leave cell where we know which half was requested, render
// a split box: the requested half colored with "L", the other half showing
// worked hours logged so far (or a dash if none yet). Falls back to the
// plain "L½" label if the half isn't known for some reason.
function cellContent(hours: number, dayType: string, leaveHalf: string | null) {
  if (dayType === 'LH' && leaveHalf) {
    const leaf = <span key="leaf" className={styles.leaf}>L</span>;
    const rest = <span key="rest" className={styles.rest}>{hours ? hours.toFixed(1).replace(/\.0$/, '') : '–'}</span>;
    // Any *SecondHalf request (paid, unpaid or comp-off) puts the "L" on the right.
    return leaveHalf.endsWith('SecondHalf') ? <>{rest}{leaf}</> : <>{leaf}{rest}</>;
  }
  if (dayType === 'L') return 'L';
  if (dayType === 'H') return 'H';
  if (hours) return hours.toFixed(1).replace(/\.0$/, '');
  if (dayType === 'LH') return 'L½';
  if (dayType === 'WFH') return 'WFH';
  if (dayType === 'OD') return 'OD';
  if (dayType === 'O') return 'W-OFF';
  return '·';
}

interface TeamComplianceRowProps {
  row: TeamComplianceRowDto;
  weekStart: string;
  /** LEAD BILLING-TYPE CHANGE (Dec 2026): set only for people who may change billing types. */
  onProjects?: () => void;
}

function TeamComplianceRow({ row, weekStart, onProjects, showManager = false }: TeamComplianceRowProps & { showManager?: boolean }) {
  const [isOpen, setIsOpen] = useState(false);
  const { data: detail, isLoading: isDetailLoading } = useWeekDetail(row.employeeCode, weekStart, isOpen);

  // CAPACITY SPLIT (Dec 2026): bar and label are shares of the week's capacity
  // (20 h billable of 40 h = 50% billable); the empty part is not logged yet.
  const split = capacitySplitPercents(row.billableHours, row.partialBillableHours, row.nonBillableHours, row.capacityHours);
  const pctBill = split.billable;
  const pctPartial = split.partial;
  const pctNon = split.nonBillable;
  const initials = row.fullName.trim().split(/\s+/).slice(0, 2).map((p) => p[0]).join('').toUpperCase();

  return (
    <>
      <tr
        onClick={() => setIsOpen((o) => !o)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setIsOpen((o) => !o);
          }
        }}
        tabIndex={0}
        aria-expanded={isOpen}
        style={{ cursor: 'pointer' }}
      >
        <td style={{ padding: '9px 14px', borderTop: '1px solid var(--rule)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div style={{ width: 23, height: 23, borderRadius: '50%', background: 'var(--oxideTint)', color: 'var(--link)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 'var(--fs-2xs)', fontWeight: 700, flexShrink: 0 }}>{initials}</div>
            <div>
              <div style={{ fontWeight: 600 }}>{row.fullName}</div>
              <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--slate)' }}>{row.designation}</div>
            </div>
          </div>
        </td>
        <td style={{ padding: '9px 14px', borderTop: '1px solid var(--rule)', fontSize: 'var(--fs-xs)', color: 'var(--slate)', overflowWrap: 'anywhere' }}>
          {row.departmentName}
          {/* REPORTING MANAGER (Dec 2026) */}
          {showManager && row.managerName && <div style={{ fontSize: 'var(--fs-2xs)', marginTop: 2 }}>Reports to: {row.managerName}</div>}
        </td>
        {row.dailyHours.map((h, i) => {
          const leaveHalf = row.dailyLeaveHalf[i];
          return (
            <td key={i} style={{ padding: '4px', borderTop: '1px solid var(--rule)', textAlign: 'center' }}>
              <div
                className={`${styles.hc} ${cellClass(h, row.dailyDayTypes[i], leaveHalf)} ${row.dailyDayTypes[i] === 'O' && !h ? styles.wo : ''}`}
                title={`${DAY_NAMES[i]} — ${row.dailyDayTypes[i]}${leaveHalf ? ` (${leaveHalf})` : ''}`}
              >
                {cellContent(h, row.dailyDayTypes[i], leaveHalf)}
              </div>
            </td>
          );
        })}
        <td className="num" style={{ padding: '9px 14px', borderTop: '1px solid var(--rule)', textAlign: 'right', fontWeight: 600, color: row.totalHours < row.capacityHours ? 'var(--amber)' : undefined }}>
          {row.totalHours.toFixed(1) || '0'}
        </td>
        <td className="num" style={{ padding: '9px 14px', borderTop: '1px solid var(--rule)', textAlign: 'right', color: 'var(--slate)' }}>{row.capacityHours.toFixed(0)}</td>
        <td style={{ padding: '9px 14px', borderTop: '1px solid var(--rule)' }}>
          {row.totalHours ? (
            <>
              <div className={styles.bar}>
                <i style={{ width: `${pctBill}%`, background: 'var(--billable)', display: 'block', height: '100%' }} />
                <i style={{ width: `${pctPartial}%`, background: 'var(--partial)', display: 'block', height: '100%' }} />
                <i style={{ width: `${pctNon}%`, background: 'var(--nonbill)', display: 'block', height: '100%' }} />
              </div>
              <div
                className="num"
                style={{ fontSize: 'var(--fs-2xs)', color: 'var(--slate)', marginTop: 2 }}
                title={`Of the ${split.base.toFixed(0)} h week: ${row.billableHours} h billable, ${row.partialBillableHours} h partial, ${row.nonBillableHours} h non-billable${row.totalHours < split.base ? `, ${(split.base - row.totalHours).toFixed(1)} h not logged` : ''}.`}
              >
                {capacitySplitLabel(row.billableHours, row.partialBillableHours, row.nonBillableHours, row.capacityHours)}
              </div>
            </>
          ) : <span style={{ color: 'var(--slate2)' }}>-</span>}
        </td>
        <td style={{ padding: '9px 14px', borderTop: '1px solid var(--rule)' }}>
          <StatusPill status={row.status} />
          {onProjects && (
            <div>
              <button type="button" className={styles.projectsBtn} onClick={(e) => { e.stopPropagation(); onProjects(); }}
                title="See this person's projects and change their billing type">Projects</button>
            </div>
          )}
        </td>
      </tr>
      {isOpen && (
        <tr>
          <td colSpan={COLUMN_COUNT} style={{ padding: '10px 14px', background: 'var(--paperAlt)', borderTop: '1px solid var(--rule)' }}>
            {isDetailLoading && <div style={{ fontSize: 'var(--fs-sm)', color: 'var(--slate)' }}>Loading detail...</div>}
            {detail && detail.lines.length === 0 && <div style={{ fontSize: 'var(--fs-sm)', color: 'var(--slate)' }}>No task lines logged this week.</div>}
            {detail && detail.lines.length > 0 && <WeekDetailTable item={detail} />}
          </td>
        </tr>
      )}
    </>
  );
}

export function TeamCompliancePage() {
  const [weekStart, setWeekStart] = useState(() => mondayOf(toISO(new Date())));
  const { data: rows, isError } = useTeamCompliance(weekStart);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState(''); // '' = all statuses
  // REPORTING MANAGER (Dec 2026): '' = all managers.
  const [managerFilter, setManagerFilter] = useState('');
  // PEOPLE BY BILLING (Dec 2026): click a count to list those people below ('' = all).
  const [billingFilter, setBillingFilter] = useState('');
  const today = toISO(new Date());
  // NOTIFY NOT STARTED (Dec 2026): admin-only button that emails everyone
  // whose week is Not Started, after a confirmation listing them.
  const { isAdmin, nav } = useSession();
  // CLIENT LOCATION (Dec 2026): shown on the "Nothing logged" card; they're not in scope.
  const clientLocation = useQuery({ queryKey: ['team-client-location', isAdmin], queryFn: teamApi.getClientLocationCount });
  // PEOPLE BY BILLING (Dec 2026): shown to the same people as Insights > Resource
  // Utilisation (backend list Common/ResourceUtilisationAccess.cs - CBT1268 for now).
  const showBillingStrip = nav.includes('util');
  const { toast, openDrawer, closeDrawer } = useUI();
  // LEAD BILLING-TYPE CHANGE (Dec 2026): admins + the leads in the backend list
  // (Common/AllocationEditAccess.cs) get a "Projects" button on each row.
  const allocationAccess = useQuery({ queryKey: ['team-allocation-access'], queryFn: teamAllocationsApi.access, staleTime: 5 * 60_000, retry: false });
  const canEditAllocations = allocationAccess.data?.canEdit ?? false;
  const openProjects = (row: TeamComplianceRowDto) => openDrawer({
    title: `Projects – ${row.fullName}`,
    subtitle: `${row.employeeCode} · ${row.departmentName}`,
    body: <TeamProjectsPanel employeeCode={row.employeeCode} onDone={closeDrawer} />,
  });
  const [isNotifyOpen, setIsNotifyOpen] = useState(false);
  // NOTIFY DRAFT / LEVEL 1 APPROVERS (Dec 2026): which Notify the dialog is for.
  const [notifyKind, setNotifyKind] = useState<'NotStarted' | 'Draft'>('NotStarted');
  const [isApproversOpen, setIsApproversOpen] = useState(false);
  const [pendingApprovers, setPendingApprovers] = useState<PendingLevel1ApproverDto[] | null>(null);
  const [isSending, setIsSending] = useState(false);

  const shiftWeek = (direction: -1 | 1) => setWeekStart((w) => addDays(w, direction * 7));
  const days = weekDays(weekStart);
  const zeroLogged = rows?.filter((r) => !r.hasLogged) ?? [];

  // SEARCH (Nov 2026): filters only the table below. The KPI cards and the
  // CSV download stay on the whole team.
  const searchText = search.trim().toLowerCase();
  // STATUS FILTER (Dec 2026): same idea - filters only the table.
  const visibleRows = (rows ?? []).filter((r) =>
    (!statusFilter || r.status === statusFilter) &&
    (!managerFilter || (r.managerName ?? '') === managerFilter) &&
    (!searchText ||
    [r.fullName, r.employeeCode, r.designation, r.departmentName, r.managerName ?? '']
      .some((v) => v?.toLowerCase().includes(searchText))));
  // NEVER NOTIFY (Dec 2026): people on the backend's exclude list are not offered.
  // REPORTING MANAGER (Dec 2026): dropdown options - every manager in the list, A-Z, with a count.
  const managerOptions = Object.entries((rows ?? []).reduce<Record<string, number>>((m, r) => {
    if (r.managerName) m[r.managerName] = (m[r.managerName] ?? 0) + 1;
    return m;
  }, {})).sort(([a], [b]) => a.localeCompare(b));
  const notStartedRows = (rows ?? []).filter((r) => r.status === 'NotStarted' && !r.excludedFromNotify);
  const draftRows = (rows ?? []).filter((r) => r.status === 'Draft' && !r.excludedFromNotify);
  const pendingL1Count = (rows ?? []).filter((r) => r.status === 'PendingL1').length;
  const notifyButtonShown = isAdmin && (statusFilter === 'NotStarted' || statusFilter === 'Draft' || statusFilter === 'PendingL1');
  // LAST NOTIFIED (Dec 2026): when the Notify for this status and week was last sent, and to how many people.
  const lastKind: NotifyKind = statusFilter === 'PendingL1' ? 'Level1' : statusFilter === 'Draft' ? 'Draft' : 'NotStarted';
  const lastNotified = useQuery({
    queryKey: ['last-notified', weekStart, lastKind],
    queryFn: () => teamApi.getLastNotified(weekStart, lastKind),
    enabled: notifyButtonShown,
    retry: false,
  });
  const fmt = (iso: string) => new Date(iso + 'T00:00:00').toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  const weekLabel = `${fmt(days[0])} – ${fmt(days[6])}`;
  async function handleSendNotify(employeeCodes: string[]) {
    setIsSending(true);
    try {
      // SELECT (Dec 2026): only the people ticked in the confirmation box.
      const result = notifyKind === 'Draft'
        ? await teamApi.notifyDraft(weekStart, employeeCodes)
        : await teamApi.notifyNotStarted(weekStart, employeeCodes);
      setIsNotifyOpen(false);
      void lastNotified.refetch();
      const notSent = result.items.filter((i) => i.status !== 'Sent');
      if (notSent.length === 0) {
        toast(`Email sent to ${result.sentCount} employee${result.sentCount === 1 ? '' : 's'}.`, 'ok');
      } else {
        const reason: Record<string, string> = { Failed: 'failed', NoEmail: 'no email address', NotInTestGroup: 'not in test group', NoLongerNotStarted: 'already started', NoLongerDraft: 'already submitted', Excluded: 'on the never-notify list' };
        const names = notSent.map((i) => `${i.fullName} (${reason[i.status] ?? i.status})`).join(', ');
        toast(`Email sent to ${result.sentCount}. Not sent: ${names}`, result.sentCount > 0 ? 'ok' : 'bad');
      }
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Could not send the emails.', 'bad');
    } finally {
      setIsSending(false);
    }
  }
  // NOTIFY LEVEL 1 APPROVERS (Dec 2026)
  async function openApprovers() {
    setPendingApprovers(null);
    setIsApproversOpen(true);
    try {
      setPendingApprovers(await teamApi.getPendingLevel1(weekStart));
    } catch (err) {
      setIsApproversOpen(false);
      toast(err instanceof ApiError ? err.message : 'Could not load the Level 1 approvers.', 'bad');
    }
  }
  async function handleSendApprovers(approverCodes: string[]) {
    setIsSending(true);
    try {
      const result = await teamApi.notifyLevel1Approvers(weekStart, approverCodes);
      setIsApproversOpen(false);
      void lastNotified.refetch();
      const notSent = result.items.filter((i) => i.status !== 'Sent');
      if (notSent.length === 0) {
        toast(`Email sent to ${result.sentCount} approver${result.sentCount === 1 ? '' : 's'}.`, 'ok');
      } else {
        const reason: Record<string, string> = { Failed: 'failed', NoEmail: 'no email address', NotInTestGroup: 'not in test group', NothingPending: 'nothing pending any more', Excluded: 'on the never-notify list' };
        const names = notSent.map((i) => `${i.fullName} (${reason[i.status] ?? i.status})`).join(', ');
        toast(`Email sent to ${result.sentCount}. Not sent: ${names}`, result.sentCount > 0 ? 'ok' : 'bad');
      }
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Could not send the emails.', 'bad');
    } finally {
      setIsSending(false);
    }
  }
  const statusCount = (status: string) => rows?.filter((r) => r.status === status).length ?? 0;

  const totalHours = rows?.reduce((sum, r) => sum + r.totalHours, 0) ?? 0;
  const totalCapacity = rows?.reduce((sum, r) => sum + r.capacityHours, 0) ?? 0;
  const totalBillable = rows?.reduce((sum, r) => sum + r.billableHours, 0) ?? 0;
  const totalPartialBillable = rows?.reduce((sum, r) => sum + r.partialBillableHours, 0) ?? 0;
  // PEOPLE BY BILLING (Dec 2026): each person counted once. A person with two or
  // more billing types that are each at least 20% of their hours counts as Mixed;
  // otherwise they count under the type with most of their hours.
  const MIXED_SHARE = 0.2;
  const billingOf = (r: TeamComplianceRowDto) => {
    if (r.totalHours <= 0) return 'none';
    const parts = [['B', r.billableHours], ['PB', r.partialBillableHours], ['NB', r.nonBillableHours]] as const;
    const sum = parts.reduce((s, [, h]) => s + h, 0) || 1;
    const big = parts.filter(([, h]) => h / sum >= MIXED_SHARE).map(([k]) => k);
    if (big.length >= 2) return `MX:${big.join('+')}`;
    return r.billableHours >= r.partialBillableHours && r.billableHours >= r.nonBillableHours ? 'B'
      : r.partialBillableHours >= r.nonBillableHours ? 'PB' : 'NB';
  };
  const billingCounts = { B: 0, PB: 0, NB: 0, MX: 0, none: 0 } as Record<string, number>;
  const mixedCombos: Record<string, number> = {};
  (rows ?? []).forEach((r) => {
    const k = billingOf(r);
    if (k.startsWith('MX:')) { billingCounts.MX += 1; mixedCombos[k.slice(3)] = (mixedCombos[k.slice(3)] ?? 0) + 1; } else billingCounts[k] += 1;
  });
  const billingKey = (r: TeamComplianceRowDto) => { const k = billingOf(r); return k.startsWith('MX:') ? 'MX' : k; };
  const tableRows = billingFilter ? visibleRows.filter((r) => billingKey(r) === billingFilter) : visibleRows;
  const BILLING_LABEL: Record<string, string> = { B: 'Billable', PB: 'Partial billable', NB: 'Non-billable', MX: 'Mixed' };
  const COMBO_LABEL: Record<string, string> = { 'B+PB': 'Billable + Partial', 'B+NB': 'Billable + Non-billable', 'PB+NB': 'Partial + Non-billable', 'B+PB+NB': 'All three' };
  const submittedCount = rows?.filter((r) => r.status !== 'Draft' && r.status !== 'Rejected' && r.status !== 'NotStarted').length ?? 0;
  const elapsedDays = days.filter((d) => d <= today).length;
  const pctOfCapacity = totalCapacity ? Math.round((totalHours / totalCapacity) * 100) : 0;
  const pctBillable = totalHours ? Math.round((totalBillable / totalHours) * 100) : 0;
  const pctPartialBillable = totalHours ? Math.round((totalPartialBillable / totalHours) * 100) : 0;

  /** TEAM COMPLIANCE DOWNLOAD (Dec 2026): Excel with two tabs - Summary (one row per
   * person, with reporting manager and leaves taken) and Task details (every task
   * line, Not Started people in red, leave days marked L). Whole scope for the week,
   * or only the picked reporting manager's people. Replaces the earlier CSV. */
  const [isDownloading, setIsDownloading] = useState(false);
  async function handleExportSummary() {
    if (!rows || rows.length === 0) return;
    setIsDownloading(true);
    try {
      // Follows the Reporting manager dropdown (admins); search and Status don't apply.
      const blob = await teamApi.downloadComplianceExcel(weekStart, managerFilter || undefined);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      const managerPart = managerFilter ? `-${managerFilter.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '')}` : '';
      link.download = `Team-Compliance-${weekStart}${managerPart}.xlsx`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Could not download the file', 'bad');
    } finally {
      setIsDownloading(false);
    }
  }

  return (
    <>
      <PageHeader title="Team Compliance" subtitle="Who has logged and submitted their hours for the selected week." />
      <div className="page-content">
        {/* Week picker sits below the header, same as User Stories. */}
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 12 }}>
          <WeekNav weekStart={weekStart} onShift={shiftWeek} />
        </div>

        {isError && <Banner kind="reject">Couldn't load compliance data — check that the backend API is reachable.</Banner>}

        {rows && (
          <>
            <div className={kpiStyles.kpis}>
              <div className={`${kpiStyles.kpi} ${kpiStyles.a}`}>
                <div className={kpiStyles.k}><span className={kpiStyles.tile}><Icon name="clock" /></span>Team hours logged</div>
                <div className={kpiStyles.v}>{totalHours.toFixed(0)}<small> / {totalCapacity.toFixed(0)}</small></div>
                <div className={kpiStyles.d}>{pctOfCapacity}% of capacity — {elapsedDays} of 7 days elapsed</div>
              </div>
              <div className={`${kpiStyles.kpi} ${kpiStyles.g}`}>
                <div className={kpiStyles.k}><span className={kpiStyles.tile}><Icon name="coins" /></span>Billable share</div>
                <div className={kpiStyles.v}>{pctBillable}<small>%</small></div>
                <div className={kpiStyles.d}>{totalBillable.toFixed(0)} h billable of {totalHours.toFixed(0)} h</div>
              </div>
              <div className={`${kpiStyles.kpi} ${kpiStyles.p}`}>
                <div className={kpiStyles.k}><span className={kpiStyles.tile}><Icon name="halfCircle" /></span>Partial billable share</div>
                <div className={kpiStyles.v}>{pctPartialBillable}<small>%</small></div>
                <div className={kpiStyles.d}>{totalPartialBillable.toFixed(0)} h partial of {totalHours.toFixed(0)} h</div>
              </div>
              <div className={`${kpiStyles.kpi} ${submittedCount === rows.length ? kpiStyles.g : kpiStyles.w}`}>
                <div className={kpiStyles.k}><span className={kpiStyles.tile}><Icon name="send" /></span>Submitted</div>
                <div className={kpiStyles.v}>{submittedCount}<small> / {rows.length}</small></div>
                <div className={kpiStyles.d}>weeks sent for approval</div>
              </div>
              <div className={`${kpiStyles.kpi} ${kpiStyles.r}`}>
                <div className={kpiStyles.k}><span className={kpiStyles.tile}><Icon name="inbox" /></span>Nothing logged</div>
                <div className={kpiStyles.v}>{zeroLogged.length}</div>
                <div className={kpiStyles.d}>
                  {clientLocation.data === undefined ? <>of {rows.length} in scope</> : (
                    <HoverTip tip="People at a client location don't fill timesheets here, so they're not part of Team Compliance.">
                      <span>Total {rows.length + clientLocation.data} ({rows.length} in scope · {clientLocation.data} at client location)</span>
                    </HoverTip>
                  )}
                </div>
              </div>
            </div>

            {/* PEOPLE BY BILLING (Dec 2026): headcount, not hours. */}
            {showBillingStrip && (
            <div className={styles.billingStrip}>
              <HoverTip tip="Each person is counted once: under Mixed when two or more billing types are each at least 20% of their hours, otherwise under the type with most of their hours."><span className={styles.billingTitle}>People by billing <span className={styles.infoDot}>i</span></span></HoverTip>
              <button type="button" className={`${styles.billingItem} ${billingFilter === 'B' ? styles.billingActive : ''}`} aria-pressed={billingFilter === 'B'} onClick={() => setBillingFilter((f) => (f === 'B' ? '' : 'B'))}><i style={{ background: 'var(--billable)' }} />Billable <b>{billingCounts.B}</b></button>
              <button type="button" className={`${styles.billingItem} ${billingFilter === 'PB' ? styles.billingActive : ''}`} aria-pressed={billingFilter === 'PB'} onClick={() => setBillingFilter((f) => (f === 'PB' ? '' : 'PB'))}><i style={{ background: 'var(--partial)' }} />Partial billable <b>{billingCounts.PB}</b></button>
              <button type="button" className={`${styles.billingItem} ${billingFilter === 'NB' ? styles.billingActive : ''}`} aria-pressed={billingFilter === 'NB'} onClick={() => setBillingFilter((f) => (f === 'NB' ? '' : 'NB'))}><i style={{ background: 'var(--nonbill)' }} />Non-billable <b>{billingCounts.NB}</b></button>
              <HoverTip tip={billingCounts.MX === 0 ? 'Nobody split their week between billing types.' : <>{Object.entries(mixedCombos).map(([k, n]) => <div key={k}>{COMBO_LABEL[k] ?? k}: <b>{n}</b></div>)}</>}>
                <button type="button" className={`${styles.billingItem} ${styles.billingMixed} ${billingFilter === 'MX' ? styles.billingActive : ''}`} aria-pressed={billingFilter === 'MX'} onClick={() => setBillingFilter((f) => (f === 'MX' ? '' : 'MX'))}><i style={{ background: 'linear-gradient(135deg, var(--billable) 0 50%, var(--nonbill) 50% 100%)' }} />Mixed <b>{billingCounts.MX}</b></button>
              </HoverTip>
              {billingFilter
                ? <button type="button" className={styles.billingClear} onClick={() => setBillingFilter('')}>Showing {BILLING_LABEL[billingFilter]} only · Show all ✕</button>
                : <span className={styles.billingTotal}>{rows.length - billingCounts.none} people with hours · click a count to list them</span>}
            </div>
            )}

            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
              <div style={{ flex: 1, maxWidth: 360 }}>
                <input
                  className={controls.textInput}
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search by name, code, designation, department…"
                  aria-label="Search team members"
                />
              </div>
              {/* REPORTING MANAGER (Dec 2026): admins only - a manager already sees just their own people. */}
              {isAdmin && <select className={controls.select} style={{ width: 240 }} value={managerFilter} onChange={(e) => setManagerFilter(e.target.value)} aria-label="Filter by reporting manager">
                <option value="">All managers</option>
                {managerOptions.map(([name, n]) => <option key={name} value={name}>{name} ({n})</option>)}
              </select>}
              {/* Shown only to admins, and only while the status filter is Not Started, Draft or Pending L1. */}
              {notifyButtonShown && (
                <span className={styles.lastNotified} title="Last Notify sent for this status and week">
                  {lastNotified.data?.lastSentAt
                    ? <>Last notified: {fmtNotified(lastNotified.data.lastSentAt)} · {lastNotified.data.lastCount} {lastNotified.data.lastCount === 1 ? 'person' : 'people'}</>
                    : lastNotified.isSuccess ? 'Not notified yet' : null}
                </span>
              )}
              {notifyButtonShown && (
                <button
                  className={controls.btn}
                  onClick={() => {
                    if (statusFilter === 'PendingL1') { void openApprovers(); return; }
                    setNotifyKind(statusFilter === 'Draft' ? 'Draft' : 'NotStarted');
                    setIsNotifyOpen(true);
                  }}
                  disabled={statusFilter === 'PendingL1' ? pendingL1Count === 0 : (statusFilter === 'Draft' ? draftRows : notStartedRows).length === 0}
                  title={statusFilter === 'PendingL1'
                    ? 'Email each Level 1 approver about the timesheets waiting for their approval this week'
                    : statusFilter === 'Draft'
                      ? 'Email everyone whose timesheet for this week is still Draft (not submitted)'
                      : 'Email everyone whose timesheet for this week is Not Started'}
                >
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3.5 6.5 8.5 6.5 8.5-6.5" /></svg>
                  {statusFilter === 'PendingL1' ? 'Notify Level 1 approvers' : 'Notify'}
                </button>
              )}
              <button style={notifyButtonShown ? undefined : { marginLeft: 'auto' }} className={controls.btn} onClick={handleExportSummary} disabled={rows.length === 0 || isDownloading}>
                {isDownloading ? 'Downloading…' : 'Download weekly summary (Excel)'}
              </button>
            </div>

            <div className={queueStyles.table} style={{ overflowX: 'auto' }}>
              {/* FIXED COLUMNS (Dec 2026): fixed column widths, so the columns no
                  longer move when the rows change (e.g. a different status filter).
                  Day columns always stay 44 px; on wider screens the other columns
                  get wider (TeamCompliance.module.css) and Resource takes the rest. */}
              <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed' }}>
                <colgroup>
                  <col />{/* Resource - the remaining width */}
                  <col className={styles.cDept} />
                  {DAY_NAMES.map((d) => <col key={d} className={styles.cDay} />)}
                  <col className={styles.cLogged} />
                  <col className={styles.cCap} />
                  <col className={styles.cBill} />
                  <col className={styles.cStatus} />
                </colgroup>
                <thead>
                  <tr>
                    <th style={{ textAlign: 'left', padding: '10px 14px', fontSize: 'var(--fs-sm)', fontWeight: 500, color: 'var(--slate)', background: 'var(--paperAlt)', borderBottom: '1px solid var(--rule)' }}>Resource</th>
                    <th style={{ textAlign: 'left', padding: '10px 14px', fontSize: 'var(--fs-sm)', fontWeight: 500, color: 'var(--slate)', background: 'var(--paperAlt)', borderBottom: '1px solid var(--rule)' }}>Department</th>
                    {DAY_NAMES.map((d, i) => (
                      <th key={d} style={{ width: 44, textAlign: 'center', padding: '10px 4px', fontSize: 'var(--fs-sm)', fontWeight: 500, color: 'var(--slate)', background: 'var(--paperAlt)', borderBottom: '1px solid var(--rule)' }}>
                        {d}
                        <div className="num" style={{ fontWeight: 400, fontSize: 'var(--fs-2xs)', color: 'var(--slate2)' }}>{Number(days[i].slice(-2))}</div>
                      </th>
                    ))}
                    <th style={{ textAlign: 'right', padding: '10px 14px', fontSize: 'var(--fs-sm)', fontWeight: 500, color: 'var(--slate)', background: 'var(--paperAlt)', borderBottom: '1px solid var(--rule)' }}>Logged</th>
                    <th style={{ textAlign: 'right', padding: '10px 14px', fontSize: 'var(--fs-sm)', fontWeight: 500, color: 'var(--slate)', background: 'var(--paperAlt)', borderBottom: '1px solid var(--rule)' }}>Cap.</th>
                    <th style={{ textAlign: 'left', padding: '10px 14px', fontSize: 'var(--fs-sm)', fontWeight: 500, color: 'var(--slate)', background: 'var(--paperAlt)', borderBottom: '1px solid var(--rule)' }}>Billable split</th>
                    <th style={{ textAlign: 'left', padding: '10px 14px', fontSize: 'var(--fs-sm)', fontWeight: 500, color: 'var(--slate)', background: 'var(--paperAlt)', borderBottom: '1px solid var(--rule)' }}>
                      {/* STATUS FILTER (Dec 2026): right beside the Status heading. */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        Status
                        <select
                          className={styles.statusFilter}
                          value={statusFilter}
                          onChange={(e) => setStatusFilter(e.target.value)}
                          aria-label="Filter by status"
                          title="Filter by status"
                        >
                          <option value="">All ({rows.length})</option>
                          {STATUS_FILTER_OPTIONS.map((status) => (
                            <option key={status} value={status}>{WEEK_STATUS_LABELS[status].label} ({statusCount(status)})</option>
                          ))}
                        </select>
                      </div>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.length === 0 ? (
                    <tr><td colSpan={COLUMN_COUNT}><div className={queueStyles.empty}>No direct reports found.</div></td></tr>
                  ) : (
                    tableRows.length === 0 ? (
                      <tr><td colSpan={COLUMN_COUNT}><div className={queueStyles.empty}>
                        No team members match{statusFilter ? ` the status "${WEEK_STATUS_LABELS[statusFilter].label}"` : ''}{statusFilter && searchText ? ' and' : ''}{searchText ? ` "${search.trim()}"` : ''}{billingFilter ? `${statusFilter || searchText ? ' and' : ''} billing "${BILLING_LABEL[billingFilter]}"` : ''}.
                      </div></td></tr>
                    ) : (
                      tableRows.map((row) => (
                        <TeamComplianceRow key={row.employeeCode} row={row} weekStart={weekStart} showManager={isAdmin} onProjects={canEditAllocations ? () => openProjects(row) : undefined} />
                      ))
                    )
                  )}
                </tbody>
              </table>
              <div className={styles.legend}>
                <span><i className={styles.sw} style={{ background: 'var(--heat3)' }} /> 8 h+</span>
                <span><i className={styles.sw} style={{ background: 'var(--heat2)' }} /> 4-8 h</span>
                <span><i className={styles.sw} style={{ background: 'var(--heat1)' }} /> under 4 h</span>
                <span><i className={styles.sw} style={{ background: 'var(--heat0)' }} /> nothing logged</span>
                <span><i className={styles.sw} style={{ background: 'repeating-linear-gradient(45deg,var(--leaveA) 0 4px,var(--leaveB) 4px 8px)' }} /> Leave</span>
                <span><i className={styles.sw} style={{ background: 'repeating-linear-gradient(45deg,var(--leaveA) 0 4px,var(--leaveHalfB) 4px 8px)' }} /> Half-day leave</span>
                <span><i className={styles.sw} style={{ background: 'var(--violetTint)', border: '1px solid var(--violetLine)' }} /> WFH</span>
                <span><i className={styles.sw} style={{ background: 'var(--verdTint)', border: '1px solid var(--verdLine)' }} /> On Duty</span>
                <span><i className={styles.sw} style={{ background: 'repeating-linear-gradient(45deg,var(--holidayA) 0 4px,var(--holidayB) 4px 8px)' }} /> Holiday</span>
              </div>
            </div>
          </>
        )}
      </div>
      {isNotifyOpen && (
        <NotifyNotStartedDialog
          weekLabel={weekLabel}
          people={notifyKind === 'Draft' ? draftRows : notStartedRows}
          statusLabel={notifyKind === 'Draft' ? 'Draft' : 'Not Started'}
          isSending={isSending}
          onConfirm={handleSendNotify}
          onCancel={() => setIsNotifyOpen(false)}
          lastNotified={lastNotified.data}
        />
      )}
      {isApproversOpen && (
        <NotifyApproversDialog
          weekLabel={weekLabel}
          approvers={pendingApprovers}
          isSending={isSending}
          onConfirm={handleSendApprovers}
          onCancel={() => setIsApproversOpen(false)}
          lastNotified={lastNotified.data}
        />
      )}
    </>
  );
}
