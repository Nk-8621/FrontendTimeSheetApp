import { Fragment, useState } from 'react';
import { DatePicker } from '../components/ui/DatePicker';
import { PageHeader } from '../components/layout/PageHeader';
import { Banner } from '../components/timesheet/Banner';
import { useReportsSummary } from '../hooks/api/useReports';
import { useDepartments } from '../hooks/api/useMasterData';
import { toISO } from '../lib/dates';
import { reportsApi } from '../api/reports';
import { ApiError } from '../api/httpClient';
import { useUI } from '../components/ui/UIProvider';
import type { ReportApprovalStatus, ReportRollupRowDto } from '../api/types';
import controls from '../styles/controls.module.css';
import { Icon } from '../components/ui/Icon';
import { StatusPill } from '../components/ui/StatusPill';
/** REPORT CLIENT LOCATION (Dec 2026): the tag shown next to people at a client location. */
const CLIENT_LOCATION_PILL = { ClientLocation: { css: 'p-ok', label: 'Client location' } };
import { useSession } from '../session/SessionContext';
import { teamSuffix, teamSkillsSearchText } from '../lib/teamSkills'; // TEAM AND SKILLS (Dec 2026)
import { ReportExtraFilters, type ReportExtraFilterValue } from '../components/reports/ReportExtraFilters';
import { useExtraFilterNames } from '../components/reports/useExtraFilterNames';
import kpiStyles from '../components/timesheet/KpiStrip.module.css';
import styles from './Reports.module.css';

// RESOURCE EXPANSION (Nov 2026): Resource-wise and Module & Task tabs removed -
// each row below can now be expanded to show the employees behind it.
type Tab = 'dept' | 'acc' | 'proj' | 'res';
const TABS: [Tab, string, string][] = [
  ['dept', 'Department-wise', 'Top of the hierarchy'],
  ['acc', 'Customer / Internal', 'Second level'],
  ['proj', 'Project-wise', 'Third level'],
];
/** REPORTS PREVIEW (Dec 2026): who sees the new Reports view for now - all admins, plus
 * these employee codes: "Logged hours" in place of "Total h", Total hours and Leaves
 * columns, % of Total hours, and the Resource-wise tab. Everyone else sees Reports as before. */
const REPORTS_PREVIEW = ['CBT1268'];
const RES_TAB: [Tab, string, string] = ['res', 'Resource-wise', 'Each person'];
/** Leave days: '—' for none, otherwise 1 / 1.5 / 2 … */
const leaveText = (days?: number | null) => (days ? String(Math.round(days * 10) / 10) : '—');

/** Labels of the Approval status drop-down - used in the download prompt and file name. */
const STATUS_LABELS: Record<ReportApprovalStatus, string> = {
  all: 'All Timesheets',
  sub: 'Submitted',
  ok: 'Approved',
};

/** "2026-11-01" -> "011126" (for the file name). */
function ddmmyy(isoDate: string) {
  const [year, month, day] = isoDate.split('-');
  return `${day}${month}${year.slice(2)}`;
}

/** "2026-11-01" -> "01/11/2026" (for the prompt). */
function ddmmyyyy(isoDate: string) {
  const [year, month, day] = isoDate.split('-');
  return `${day}/${month}/${year}`;
}

/** "All Timesheets" -> "AllTimesheets" - keeps the file name free of spaces and odd characters. */
function fileSafe(text: string) {
  return text.replace(/[^A-Za-z0-9]+/g, '');
}

/** "108.0 (68%)" - hours with their share of the row's total, or a dash. */
function hoursWithPct(hours: number, total: number) {
  if (hours.toFixed(1) === '0.0') return '—';
  const pct = total ? Math.round((hours / total) * 100) : 0;
  return (
    <>
      {hours.toFixed(1)}
      {/* Darker grey (Dec 2026) so the % reads clearly. */}
      <span style={{ color: 'var(--slate)', fontSize: 'var(--fs-xs)', marginLeft: 4 }}>({pct}%)</span>
    </>
  );
}

export function ReportsPage() {
  // DATE RANGE (Nov 2026): From/To dates replace the Week from / Week to
  // drop-downs. Default: 1st of this month to today. To revert this page,
  // restore it from git (the week version used weekOptions + weekLabel).
  const today = toISO(new Date());
  const [fromDate, setFromDate] = useState(() => today.slice(0, 8) + '01');
  const [toDate, setToDate] = useState(today);
  const datesInvalid = !fromDate || !toDate || toDate < fromDate;
  const [departmentId, setDepartmentId] = useState<number | ''>('');
  const [approvalStatus, setApprovalStatus] = useState<ReportApprovalStatus>('all');
  const [tab, setTab] = useState<Tab>('dept');
  const { employeeCode: viewerCode, isAdmin } = useSession();
  const preview = isAdmin || REPORTS_PREVIEW.includes(viewerCode.trim().toUpperCase());
  // REPORT CLIENT / PROJECT / EMPLOYEE FILTER (Dec 2026): admins only for now - to open it to
  // managers too, set this to true (the backend already keeps each person to their own scope).
  const showExtraFilters = isAdmin;
  const [extra, setExtra] = useState<ReportExtraFilterValue>({ accountId: '', projectId: '', employeeCode: '' });
  const [extraKey, setExtraKey] = useState(0); // bumped by Clear filters, to empty the employee box too
  const extraFilters = showExtraFilters
    ? { accountId: extra.accountId || undefined, projectId: extra.projectId || undefined, employeeCode: extra.employeeCode || undefined }
    : undefined;
  const extraNames = useExtraFilterNames(showExtraFilters ? extra : { accountId: '', projectId: '', employeeCode: '' });
  const tabs = preview ? [...TABS, RES_TAB] : TABS;
  // RESOURCE-WISE TAB (Dec 2026): search by name or employee code.
  const [resSearch, setResSearch] = useState('');
  // Which rows are expanded (by key + sub label). Cleared when the tab changes.
  const [openRows, setOpenRows] = useState<string[]>([]);

  function toggleRow(rowId: string) {
    setOpenRows((rows) => (rows.includes(rowId) ? rows.filter((r) => r !== rowId) : [...rows, rowId]));
  }

  const departments = useDepartments();
  const { data, isError } = useReportsSummary(fromDate, toDate, departmentId || undefined, approvalStatus, extraFilters);

  const rowsForTab: Record<Tab, ReportRollupRowDto[]> = {
    dept: data?.departmentWise ?? [],
    acc: data?.accountWise ?? [],
    proj: data?.projectWise ?? [],
    res: data?.resourceProjectWise ?? [],
  };
  const isRes = preview && tab === 'res';
  const q = resSearch.trim().toLowerCase();
  const activeRows = isRes
    // SEARCH BY TAG (Dec 2026): the search also matches the "Not Started" / "Client location" tags.
    ? rowsForTab.res.filter((r) => !q || `${r.key} ${r.employeeCode ?? ''} ${r.notStarted ? 'not started' : ''} ${r.clientLocation ? 'client location' : ''} ${teamSkillsSearchText(r.team, r.skills)}`.toLowerCase().includes(q))
    : rowsForTab[tab];
  const activeTabMeta = tabs.find(([key]) => key === tab) ?? TABS[0];

  // REPORTS DOWNLOAD (Nov 2026): one Excel file with all three views
  // (plus a Summary sheet), built by the backend with the current filters.
  const { toast, confirm } = useUI();
  const [isDownloading, setIsDownloading] = useState(false);

  async function handleDownload() {
    // Tell the user exactly what they're downloading before it starts.
    const departmentName = departments.data?.find((d) => d.id === departmentId)?.name ?? 'All departments';
    const statusName = STATUS_LABELS[approvalStatus];
    const filterText = extraNames.length > 0 ? `, ${extraNames.join(', ')}` : ''; // REPORT FILTERS (Dec 2026)
    const ok = await confirm({
      title: 'Download Report',
      message: `You are downloading ${departmentName}${filterText}, ${statusName} (${ddmmyyyy(fromDate)} to ${ddmmyyyy(toDate)}).`,
      confirmLabel: 'OK',
    });
    if (!ok) return;

    setIsDownloading(true);
    try {
      const blob = await reportsApi.downloadSummaryExcel(fromDate, toDate, departmentId || undefined, approvalStatus, extraFilters);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      // Report_<Department>_<ApprovalStatus>_<fromDate DDMMYY>_<toDate DDMMYY>.xlsx
      // REPORT FILTERS (Dec 2026): the picked client / project / employee go after the department.
      link.download = `Report_${fileSafe(departmentName)}${extraNames.map((n) => `_${fileSafe(n)}`).join('')}_${fileSafe(statusName)}_${ddmmyy(fromDate)}_${ddmmyy(toDate)}.xlsx`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Could not download the report', 'bad');
    } finally {
      setIsDownloading(false);
    }
  }

  return (
    <>
      <PageHeader title="Reports" subtitle="Actual hours by department, customer and project for the chosen dates." />
      <div className="page-content">
        {/* REPORTS FILTER LAYOUT (Dec 2026): fixed widths, so the filters stay in
            one row and don't jump when a long client/project name is picked. */}
        <div className={styles.filters}>
          <div className={styles.f} style={{ width: 170 }}>
            <label>Department</label>
            <select className={controls.select} value={departmentId} onChange={(e) => setDepartmentId(e.target.value ? Number(e.target.value) : '')}>
              <option value="">All departments</option>
              {departments.data?.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </div>
          <div className={styles.f} style={{ width: 190 }}>
            <label htmlFor="repFrom">From date</label>
            <DatePicker rangeStart={fromDate || undefined} rangeEnd={toDate || undefined} id="repFrom" value={fromDate} max={toDate || undefined} onChange={(e) => setFromDate(e.target.value)} />
          </div>
          <div className={styles.f} style={{ width: 190 }}>
            <label htmlFor="repTo">To date</label>
            <DatePicker rangeStart={fromDate || undefined} rangeEnd={toDate || undefined} id="repTo" value={toDate} min={fromDate || undefined} onChange={(e) => setToDate(e.target.value)} />
          </div>
          <div className={styles.f} style={{ width: 150 }}>
            <label>Approval status</label>
            <select className={controls.select} value={approvalStatus} onChange={(e) => setApprovalStatus(e.target.value as ReportApprovalStatus)}>
              <option value="all">All Timesheets</option>
              <option value="sub">Submitted</option>
              <option value="ok">Approved</option>
            </select>
          </div>
          {/* REPORT CLIENT / PROJECT / EMPLOYEE FILTER (Dec 2026) - admins for now */}
          {showExtraFilters && <ReportExtraFilters key={extraKey} value={extra} onChange={setExtra} />}
        </div>

        {/* REPORTS FILTER LAYOUT (Dec 2026): under the filter row - "Showing
            only" on the left, Download Report always on the right. */}
        <div className={styles.filterActions}>
          {showExtraFilters && extraNames.length > 0 && (
            <div style={{ fontSize: 'var(--fs-sm)', color: 'var(--slate)' }}>
              Showing only: <b style={{ color: 'var(--ink)' }}>{extraNames.join(' · ')}</b>
              {' · '}
              <button type="button" onClick={() => { setExtra({ accountId: '', projectId: '', employeeCode: '' }); setExtraKey((k) => k + 1); }}
                style={{ background: 'none', border: 0, padding: 0, color: 'var(--link)', cursor: 'pointer', font: 'inherit' }}>Clear filters</button>
            </div>
          )}
          <button className={controls.btn} style={{ marginLeft: 'auto' }} onClick={handleDownload} disabled={datesInvalid || !data || data.actualHours === 0 || isDownloading}>
            {isDownloading ? 'Downloading…' : 'Download Report'}
          </button>
        </div>
        {datesInvalid && <Banner kind="warn">The To date can't be before the From date.</Banner>}
        {isError && <Banner kind="reject">Couldn't load the report — check that the backend API is reachable.</Banner>}

        {data && (
          <>
            <div className={kpiStyles.kpis}>
              <div className={`${kpiStyles.kpi} ${kpiStyles.a}`}>
                {/* HOURS LOGGED CARD (Dec 2026): hours logged / available hours of the people who fill a timesheet. */}
                <div className={kpiStyles.k}><span className={kpiStyles.tile}><Icon name="clock" /></span>Hours logged</div>
                <div className={kpiStyles.v}>{data.actualHours.toFixed(0)}<small>{data.totalAvailableHours ? ` / ${data.totalAvailableHours.toFixed(0)}` : ''} h</small></div>
                <div className={kpiStyles.d}>{data.taskLineCount} task lines</div>
              </div>
              <div className={`${kpiStyles.kpi} ${kpiStyles.g}`}>
                <div className={kpiStyles.k}><span className={kpiStyles.tile}><Icon name="coins" /></span>Billable</div>
                <div className={kpiStyles.v}>{data.billableHours.toFixed(0)}<small> h</small></div>
                {/* REPORT CARD % (Dec 2026): always out of the period's total hours. */}
                <div className={kpiStyles.d}>{data.totalAvailableHours ? Math.round((data.billableHours / data.totalAvailableHours) * 100) : 0}% of total hours</div>
              </div>
              <div className={`${kpiStyles.kpi} ${kpiStyles.p}`}>
                <div className={kpiStyles.k}><span className={kpiStyles.tile}><Icon name="halfCircle" /></span>Partial billable</div>
                <div className={kpiStyles.v}>{data.totalPartialBillableHours.toFixed(0)}<small> h</small></div>
                <div className={kpiStyles.d}>{data.totalAvailableHours ? Math.round((data.totalPartialBillableHours / data.totalAvailableHours) * 100) : 0}% of total hours</div>
              </div>
              <div className={`${kpiStyles.kpi} ${kpiStyles.w}`}>
                <div className={kpiStyles.k}><span className={kpiStyles.tile}><Icon name="minusCircle" /></span>Non-billable</div>
                <div className={kpiStyles.v}>{data.nonBillableHours.toFixed(0)}<small> h</small></div>
                <div className={kpiStyles.d}>{data.totalAvailableHours ? Math.round((data.nonBillableHours / data.totalAvailableHours) * 100) : 0}% of total hours</div>
              </div>
              {/* RESOURCES CARD (Dec 2026): people who logged hours / everyone expected to. */}
              <div className={kpiStyles.kpi} title="People who logged any hours between the selected dates (matching the filters), out of everyone expected to fill a timesheet in this period.">
                <div className={kpiStyles.k}><span className={kpiStyles.tile}><Icon name="users" /></span>Resources (with hours logged)</div>
                <div className={kpiStyles.v}>{data.resourcesReporting}{data.totalResources ? <small> / {data.totalResources}</small> : null}</div>
                <div className={kpiStyles.d}>in this period · across {data.projectsInScope} projects</div>
              </div>
            </div>

            <div className={styles.tabs}>
              {tabs.map(([key, label]) => (
                <button key={key} className={tab === key ? 'on' : ''} onClick={() => { setTab(key); setOpenRows([]); }}>{label}</button>
              ))}
            </div>

            <div className={styles.card}>
              <div className={styles.cardHd}>
                <h3 style={{ display: 'inline' }}>{activeTabMeta[1]} actual hours</h3>
              </div>
              {isRes && (
                <div style={{ padding: '10px 16px', borderBottom: '1px solid var(--rule)' }}>
                  <input className={controls.textInput} type="search" value={resSearch} onChange={(e) => setResSearch(e.target.value)}
                    placeholder="Search by name, code, team, skill, Not Started or Client location…" style={{ maxWidth: 440 }} />
                </div>
              )}
              {activeRows.length === 0 ? (
                <div style={{ padding: 40, textAlign: 'center', color: 'var(--slate)' }}>{isRes && q ? 'No resources match the search.' : 'No hours match the current filters.'}</div>
              ) : (
                <table className={styles.plainTable}>
                  <thead>
                    <tr>
                      <th>{activeTabMeta[1].replace(/-wise.*/, '')}</th>
                      {preview && <th style={{ textAlign: 'right' }} title="Available hours between the dates: working days × 8 h, less holidays, W-OFFs and leave">Total hours</th>}
                      <th style={{ textAlign: 'right' }}>{preview ? 'Logged hours' : 'Total h'}</th>
                      <th style={{ textAlign: 'right' }}>Billable</th>
                      <th style={{ textAlign: 'right' }}>Partial</th>
                      <th style={{ textAlign: 'right' }}>Non-bill</th>
                      {preview && <th style={{ textAlign: 'right' }}>Leaves</th>}
                      <th style={{ textAlign: 'right' }}>{isRes ? 'Projects' : 'Resources'}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activeRows.map((r) => {
                      const rowId = r.key + r.subLabel;
                      const isOpen = openRows.includes(rowId);
                      const canOpen = (r.resources?.length ?? 0) > 0;
                      // TOTAL HOURS % (Dec 2026, preview only): Billable / Partial / Non-bill % is out of the
                      // row's Total hours (available) on every tab - a group's is the sum of its people's, each
                      // with their full available hours. No available hours (nobody in it fills a timesheet,
                      // or 0 h available): out of the logged hours, as before. Everyone else: as before.
                      const pctBase = preview && r.availableHours ? r.availableHours : r.totalHours;
                      return (
                        <Fragment key={rowId}>
                          <tr
                            onClick={() => canOpen && toggleRow(rowId)}
                            style={{ cursor: canOpen ? 'pointer' : undefined }}
                            title={canOpen ? (isOpen ? (isRes ? 'Hide projects' : 'Hide employees') : (isRes ? 'Show projects' : 'Show employees')) : undefined}
                          >
                            <td>
                              <div style={{ display: 'flex', gap: 6 }}>
                                <span style={{ width: 12, fontSize: 'var(--fs-2xs)', color: 'var(--slate)', paddingTop: 2 }}>{canOpen ? (isOpen ? '▼' : '▶') : ''}</span>
                                <div>
                                  <div style={{ fontWeight: 600 }}>
                                    {r.key}
                                    {isRes && r.notStarted && <span style={{ marginLeft: 8 }}><StatusPill status="NotStarted" /></span>}
                                    {isRes && r.clientLocation && <span style={{ marginLeft: 8 }}><StatusPill status="ClientLocation" labels={CLIENT_LOCATION_PILL} /></span>}
                                  </div>
                                  {r.subLabel && <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--slate)' }}>{r.subLabel}{teamSuffix(r.team)}</div>}
                                  {/* TEAM AND SKILLS (Dec 2026) */}
                                  {r.skills && <div style={{ fontSize: 'var(--fs-2xs)', color: 'var(--slate2)' }}>Skills: {r.skills}</div>}
                                </div>
                              </div>
                            </td>
                            {preview && <td className="num" style={{ textAlign: 'right' }}>{r.availableHours != null ? r.availableHours.toFixed(1) : '—'}</td>}
                            <td className="num" style={{ textAlign: 'right', fontWeight: 600 }}>{r.totalHours.toFixed(1)}</td>
                            <td className="num" style={{ textAlign: 'right' }}>{hoursWithPct(r.billableHours, pctBase)}</td>
                            <td className="num" style={{ textAlign: 'right' }}>{hoursWithPct(r.partialBillableHours, pctBase)}</td>
                            <td className="num" style={{ textAlign: 'right' }}>{hoursWithPct(r.nonBillableHours, pctBase)}</td>
                            {preview && <td className="num" style={{ textAlign: 'right' }}>{leaveText(r.leaveDays)}</td>}
                            <td className="num" style={{ textAlign: 'right', fontWeight: 600, color: 'var(--link)' }}>
                              {isRes ? (r.resources?.length ?? 0) : r.resourceCount}
                              {/* REPORT NOT STARTED (Dec 2026) */}
                              {(r.notStartedCount ?? 0) > 0 && (
                                <div style={{ fontSize: 'var(--fs-xs)', fontWeight: 500, color: 'var(--clay)' }}>{r.notStartedCount} not started</div>
                              )}
                            </td>
                          </tr>
                          {isOpen && r.resources?.map((e) => (
                            <tr key={rowId + e.key + e.subLabel} style={{ background: e.notStarted ? 'var(--clayTint)' : 'var(--paperAlt)' }}>
                              <td style={{ paddingLeft: 46 }}>
                                <div style={{ fontWeight: 500 }}>
                                  {e.key}
                                  {/* REPORT NOT STARTED (Dec 2026): nothing logged - shown with 0 h. */}
                                  {e.notStarted && <span style={{ marginLeft: 8 }}><StatusPill status="NotStarted" /></span>}
                                  {/* REPORT CLIENT LOCATION (Dec 2026) */}
                                  {e.clientLocation && <span style={{ marginLeft: 8 }}><StatusPill status="ClientLocation" labels={CLIENT_LOCATION_PILL} /></span>}
                                </div>
                                {e.subLabel && <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--slate)' }}>{e.subLabel}{teamSuffix(e.team)}</div>}
                                {e.skills && <div style={{ fontSize: 'var(--fs-2xs)', color: 'var(--slate2)' }}>Skills: {e.skills}</div>}
                              </td>
                              {preview && <td className="num" style={{ textAlign: 'right', color: isRes ? 'var(--slate)' : undefined }}>{/* RESOURCE-WISE (Dec 2026): a project line repeats the person's full Total hours. */}{isRes ? (r.availableHours != null ? r.availableHours.toFixed(1) : '—') : (e.availableHours != null ? e.availableHours.toFixed(1) : '—')}</td>}
                              <td className="num" style={{ textAlign: 'right' }}>{e.totalHours.toFixed(1)}</td>
                              <td className="num" style={{ textAlign: 'right' }}>{hoursWithPct(e.billableHours, isRes ? pctBase : (preview && e.availableHours ? e.availableHours : e.totalHours))}</td>
                              <td className="num" style={{ textAlign: 'right' }}>{hoursWithPct(e.partialBillableHours, isRes ? pctBase : (preview && e.availableHours ? e.availableHours : e.totalHours))}</td>
                              <td className="num" style={{ textAlign: 'right' }}>{hoursWithPct(e.nonBillableHours, isRes ? pctBase : (preview && e.availableHours ? e.availableHours : e.totalHours))}</td>
                              {preview && <td className="num" style={{ textAlign: 'right' }}>{isRes ? '' : leaveText(e.leaveDays)}</td>}
                              <td />
                            </tr>
                          ))}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>

          </>
        )}
      </div>
    </>
  );
}
