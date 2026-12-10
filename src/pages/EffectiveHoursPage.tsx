import { Fragment, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { PageHeader } from '../components/layout/PageHeader';
import { WeekNav } from '../components/timesheet/WeekNav';
import { useUI } from '../components/ui/UIProvider';
import { Icon } from '../components/ui/Icon';
import { HoverTip } from '../components/masterdata/HoverTip';
import { useDepartments } from '../hooks/api/useMasterData';
import { effectiveHoursApi, type EffectiveHoursImportResultDto, type EffectiveHoursRowDto } from '../api/effectiveHours';
import { ApiError } from '../api/httpClient';
import { addDays, mondayOf, toISO } from '../lib/dates';
import controls from '../styles/controls.module.css';
import md from './MasterData.module.css';
import kpi from '../components/timesheet/KpiStrip.module.css';
import styles from '../components/masterdata/EffectiveHoursPanel.module.css';

/**
 * EFFECTIVE HOURS (Dec 2026): Insights > Effective Hours (admins). HR's Keka
 * file is uploaded once a week; each active employee's timesheet is compared
 * with their Keka effective hours DAY BY DAY - only days that have Keka data
 * are compared. Difference = timesheet - Keka: minus = less logged, plus =
 * extra hours. Every label explains itself on hover.
 */
// KEKA STATUS (Dec 2026): Keka is the actual (biometric) record.
// Difference = Keka hours - Timesheet hours.
type Status = 'matched' | 'mismatch' | 'less' | 'extra' | 'notLogged' | 'nothingLogged' | 'none';
const STATUS: Record<Status, { label: string; tip: string; color: string }> = {
  matched: { label: 'Matched', tip: 'Keka hours and timesheet hours are the same for the week.', color: 'var(--verd)' },
  mismatch: { label: 'Hours mismatch', tip: 'Keka hours are less than the timesheet hours: logged more than the biometric record shows.', color: 'var(--clay)' },
  less: { label: 'Less hours logged', tip: 'Timesheet hours are less than Keka, and the timesheet is not complete for the week yet.', color: 'var(--amber)' },
  extra: { label: 'Extra hours', tip: 'The timesheet is complete for the week (e.g. 40 h) and Keka still shows more hours: time spent beyond the logged week.', color: '#6941C6' },
  notLogged: { label: 'Not logged', tip: 'Keka has hours for the week but nothing is logged in the timesheet.', color: 'var(--ink2)' },
  nothingLogged: { label: 'Nothing logged', tip: '0 Keka hours, 0 Timesheet hours', color: 'var(--slate)' },
  none: { label: 'No Keka data', tip: 'No Keka hours uploaded for this person for this week, so there is nothing to compare.', color: 'var(--slate2)' },
};

/** Bars: Keka out of 45 h and timesheet out of 40 h in a normal week; both
 * shrink by the same share when leave / holidays lower the week's capacity. */
const KEKA_MAX_PER_TIMESHEET_HOUR = 45 / 40;

interface RowStats {
  row: EffectiveHoursRowDto;
  hasKeka: boolean;
  keka: number;       // the week's Keka total from HR's file
  timesheet: number;  // the week's timesheet total (leave days count as 0)
  capacity: number;   // hours the timesheet needs this week (40, less with leave / holidays)
  /** Keka - Timesheet. */
  difference: number;
  status: Status;
  leaveDays: number;  // full days = 1, half days = 0.5 (from the timesheet)
}

const dayCapacity = (d: { dayType?: string; capacityHours?: number }) =>
  d.capacityHours ?? (['W', 'WFH', 'OD'].includes(d.dayType ?? 'W') ? 8 : d.dayType === 'LH' ? 4 : 0);

/** WEEKLY (Dec 2026): HR gives one Keka total per employee per week, so the
 * week's totals are compared; leave comes from the timesheet. */
function statsFor(row: EffectiveHoursRowDto): RowStats {
  const days = row.days ?? [];
  const timesheet = days.reduce((s, d) => s + (d.timesheetHours ?? 0), 0);
  const capacity = days.reduce((s, d) => s + dayCapacity(d), 0);
  const leaveDays = days.reduce((s, d) => s + (d.dayType === 'L' ? 1 : d.dayType === 'LH' ? 0.5 : 0), 0);
  // == null also catches an older API that doesn't send the weekly total yet, so the page never crashes.
  if (row.effectiveHours == null) {
    return { row, hasKeka: false, keka: 0, timesheet, capacity, difference: 0, status: 'none', leaveDays };
  }
  const keka = Number(row.effectiveHours);
  const difference = Math.round((keka - timesheet) * 100) / 100;
  let status: Status;
  // NOTHING LOGGED (Dec 2026): 0 h in Keka and 0 h in the timesheet is not a match.
  if (keka === 0 && timesheet === 0) status = 'nothingLogged';
  else if (difference === 0) status = 'matched';
  else if (difference < 0) status = 'mismatch';
  else if (timesheet === 0) status = 'notLogged';
  else if (timesheet >= capacity) status = 'extra';
  else status = 'less';
  return { row, hasKeka: true, keka, timesheet, capacity, difference, status, leaveDays };
}

/** Two small bars: Keka hours (of 45 h) and timesheet hours (of 40 h). */
function HoursBars({ s }: { s: RowStats }) {
  const tsMax = s.capacity || 40;
  const kekaMax = tsMax * KEKA_MAX_PER_TIMESHEET_HOUR;
  const pct = (v: number, max: number) => (max > 0 ? Math.round((v / max) * 100) : 0);
  const kPct = pct(s.keka, kekaMax);
  const tPct = pct(s.timesheet, tsMax);
  const tip = (
    <>
      <div>Keka: <b>{h1(s.keka)} h</b> of {h1(kekaMax)} h available ({kPct}%)</div>
      <div>Timesheet: <b>{h1(s.timesheet)} h</b> of {h1(tsMax)} h available ({tPct}%)</div>
    </>
  );
  return (
    <HoverTip tip={tip}>
      <div className={styles.vbars}>
        <div className={styles.vplot}>
          <div className={styles.vline} style={{ bottom: `${(tsMax / 48) * 100}%` }}><span>{tsMax}</span></div>
          <div className={styles.vcol}><em>{s.hasKeka ? h1(s.keka) : '–'}</em><b style={{ height: `${s.hasKeka ? Math.max((Math.min(s.keka, 48) / 48) * 100, 3) : 0}%`, background: 'var(--link)' }} /></div>
          <div className={styles.vcol}><em>{h1(s.timesheet)}</em><b style={{ height: `${Math.max((Math.min(s.timesheet, 48) / 48) * 100, 3)}%`, background: 'var(--verd)' }} /></div>
        </div>
        <div className={styles.vlab}><span>Keka</span><span>TS</span></div>
      </div>
    </HoverTip>
  );
}


const fmtDate = (iso: string) => new Date(iso.slice(0, 10) + 'T00:00:00').toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
const fmtDay = (iso: string) => new Date(iso.slice(0, 10) + 'T00:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short' });
const h1 = (n: number) => n.toFixed(1);

function Th({ label, tip, right }: { label: string; tip: string; right?: boolean }) {
  return (
    <th style={right ? { textAlign: 'right' } : undefined}>
      <HoverTip tip={tip}><span className={styles.thTip}>{label}<span className={styles.infoDot}>i</span></span></HoverTip>
    </th>
  );
}

/** LEAVE DAYS (Dec 2026): full or half-day leave in the timesheet. */
const isLeave = (dayType?: string) => dayType === 'L' || dayType === 'LH';
const DAY_LABEL: Record<string, string> = { W: 'Working day', WFH: 'Work from home', OD: 'On duty', H: 'Holiday', O: 'Week-off' };

function fmtDiff(d: number) {
  if (d === 0) return '0.0 h';
  return `${d > 0 ? '+' : '−'}${h1(Math.abs(d))} h`;
}

export function EffectiveHoursPage() {
  // Keka data is for a finished week, so open on last week.
  const [weekStart, setWeekStart] = useState(() => addDays(mondayOf(toISO(new Date())), -7));
  const from = weekStart;
  const to = addDays(weekStart, 6);
  const [departmentId, setDepartmentId] = useState<number | ''>('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<Status | ''>(''); // '' = all statuses
  const [openCode, setOpenCode] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [lastImport, setLastImport] = useState<EffectiveHoursImportResultDto | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const departments = useDepartments();
  const queryClient = useQueryClient();
  const { toast } = useUI();
  const shiftWeek = (direction: -1 | 1) => { setWeekStart((w) => addDays(w, direction * 7)); setLastImport(null); };

  const history = useQuery({ queryKey: ['effective-hours-uploads'], queryFn: effectiveHoursApi.getUploads, enabled: showHistory });

  async function handleDownloadTemplate() {
    setIsDownloading(true);
    try {
      const blob = await effectiveHoursApi.downloadTemplate();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'Keka_Effective_Hours_Template.xlsx';
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Could not download the template.', 'bad');
    } finally {
      setIsDownloading(false);
    }
  }

  const report = useQuery({
    queryKey: ['effective-hours', from, to, departmentId],
    queryFn: () => effectiveHoursApi.get(from, to, departmentId || undefined),
  });

  async function handleFile(file: File | undefined) {
    if (!file) return;
    setIsUploading(true);
    try {
      const result = await effectiveHoursApi.upload(file, weekStart);
      setLastImport(result);
      await queryClient.invalidateQueries({ queryKey: ['effective-hours'] });
      await queryClient.invalidateQueries({ queryKey: ['effective-hours-uploads'] });
      if (result.rowsImported > 0) toast(`Uploaded ${result.rowsImported} rows (${fmtDate(result.fromDate!)} – ${fmtDate(result.toDate!)}).`, 'ok');
      else toast('Nothing was uploaded - see the problems listed below.', 'bad');
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Could not upload the Keka file.', 'bad');
    } finally {
      setIsUploading(false);
      if (fileInput.current) fileInput.current.value = '';
    }
  }

  const all = (report.data?.rows ?? []).map(statsFor);
  // Summary cards: whole list (department filter applies, search doesn't).
  const withKeka = all.filter((s) => s.hasKeka);
  const matchedCount = withKeka.filter((x) => x.status === 'matched').length;
  const mismatchRows = withKeka.filter((x) => x.status === 'mismatch');
  const lessRows = withKeka.filter((x) => x.status === 'less');
  const extraRows = withKeka.filter((x) => x.status === 'extra');
  const notLoggedCount = withKeka.filter((x) => x.status === 'notLogged').length;
  const totalMismatch = mismatchRows.reduce((s, x) => s - x.difference, 0);
  const totalLess = lessRows.reduce((s, x) => s + x.difference, 0);
  const totalExtra = extraRows.reduce((s, x) => s + x.difference, 0);

  const searchText = search.trim().toLowerCase();
  const searched = all.filter((s) =>
    !searchText || [s.row.fullName, s.row.employeeCode, s.row.designation, s.row.departmentName].some((v) => v?.toLowerCase().includes(searchText)));
  // STATUS FILTER (Dec 2026): dropdown beside the Status heading, counts follow the search.
  const rows = searched.filter((s) => !statusFilter || s.status === statusFilter);
  const statusCount = (k: Status) => searched.filter((s) => s.status === k).length;
  const uploads = report.data?.uploads ?? [];
  const COLS = 8;

  return (
    <>
      <PageHeader title="Effective Hours" subtitle="Timesheet hours compared with Keka effective hours, week by week." />
      <div className="page-content">
      <div className={styles.topRow}>
        <div className={styles.topLeft}>
          <select aria-label="Department" className={controls.select} value={departmentId} onChange={(e) => setDepartmentId(e.target.value ? Number(e.target.value) : '')}>
            <option value="">All departments</option>
            {departments.data?.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
          <button type="button" className={styles.linkBtn} onClick={() => setShowHistory(true)}>Upload history</button>
        </div>
        <div className={styles.actions}>
          <button className={`${controls.btn} ${controls.sm}`} onClick={handleDownloadTemplate} disabled={isDownloading}>{isDownloading ? 'Downloading…' : 'Download template'}</button>
          <HoverTip tip="Upload HR's Keka Excel for the week shown on the right: one row per employee with that week's total effective hours. Uploading again for the same week replaces the earlier hours.">
            <button className={`${controls.btn} ${controls.pri} ${controls.sm}`} onClick={() => fileInput.current?.click()} disabled={isUploading}>
              {isUploading ? 'Uploading…' : 'Upload Keka file for this week'}
            </button>
          </HoverTip>
          <input ref={fileInput} type="file" accept=".xlsx" hidden onChange={(e) => handleFile(e.target.files?.[0])} />
          <WeekNav weekStart={weekStart} onShift={shiftWeek} />
        </div>
      </div>

      {lastImport && lastImport.errors.length > 0 && (
        <div className={styles.errors}>
          <div className={styles.errorsHead}>
            <b>{lastImport.rowsImported > 0 ? `${lastImport.rowsImported} rows uploaded. These rows were skipped:` : 'Nothing was uploaded:'}</b>
            <button className={`${controls.btn} ${controls.sm}`} onClick={() => setLastImport(null)}>Close</button>
          </div>
          <ul>{lastImport.errors.map((e) => <li key={e}>{e}</li>)}</ul>
        </div>
      )}

      {/* Uploaded files are listed under "Upload history"; only say when this week has none. */}
      {report.data && uploads.length === 0 && (
        <div className={styles.infoNone}>No Keka file uploaded for this week yet, so there is nothing to compare. Upload HR's Keka file for this week.</div>
      )}

      {report.data && withKeka.length > 0 && (
        <div className={kpi.kpis}>
          <HoverTip block tip={STATUS.matched.tip}>
            <div className={`${kpi.kpi} ${kpi.g}`}>
              <div className={kpi.k}><span className={kpi.tile}><Icon name="checkCircle" /></span>Matched</div>
              <div className={kpi.v}>{matchedCount}</div>
              <div className={kpi.d}>of {withKeka.length} with Keka data</div>
            </div>
          </HoverTip>
          <HoverTip block tip={`${STATUS.mismatch.tip} Added up for everyone.`}>
            <div className={`${kpi.kpi} ${kpi.r}`}>
              <div className={kpi.k}><span className={kpi.tile}><Icon name="alert" /></span>Hours mismatch</div>
              <div className={kpi.v}>{h1(totalMismatch)}<small> h</small></div>
              <div className={kpi.d}>{mismatchRows.length} employee{mismatchRows.length === 1 ? '' : 's'}</div>
            </div>
          </HoverTip>
          <HoverTip block tip={`${STATUS.less.tip} Added up for everyone.`}>
            <div className={`${kpi.kpi} ${kpi.w}`}>
              <div className={kpi.k}><span className={kpi.tile}><Icon name="clock" /></span>Less hours logged</div>
              <div className={kpi.v}>{h1(totalLess)}<small> h</small></div>
              <div className={kpi.d}>{lessRows.length} employee{lessRows.length === 1 ? '' : 's'}</div>
            </div>
          </HoverTip>
          <HoverTip block tip={`${STATUS.extra.tip} Added up for everyone.`}>
            <div className={`${kpi.kpi} ${kpi.p}`}>
              <div className={kpi.k}><span className={kpi.tile}><Icon name="plus" /></span>Extra hours</div>
              <div className={kpi.v}>{h1(totalExtra)}<small> h</small></div>
              <div className={kpi.d}>{extraRows.length} employee{extraRows.length === 1 ? '' : 's'}</div>
            </div>
          </HoverTip>
          <HoverTip block tip={STATUS.notLogged.tip}>
            <div className={`${kpi.kpi} ${kpi.a}`}>
              <div className={kpi.k}><span className={kpi.tile}><Icon name="inbox" /></span>Not logged</div>
              <div className={kpi.v}>{notLoggedCount}</div>
              <div className={kpi.d}>Keka hours but no timesheet</div>
            </div>
          </HoverTip>
        </div>
      )}

      <div className={styles.searchRow}>
        <input className={controls.textInput} type="search" value={search} onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by name, code, designation, department…" aria-label="Search employees" />
      </div>

      <div className={md.card}>
        <div className={md.tableScroll}>
          <table className={md.plainTable}>
            <thead>
              <tr>
                <th>Resource</th>
                <th>Department</th>
                <Th label="Leave days" tip="Leave taken this week, as marked in the timesheet (half-day leave = 0.5). Leave days have 0 timesheet hours." right />
                <Th label="Keka hours" tip="The week's total effective hours from HR's Keka file." right />
                <Th label="Timesheet hours" tip="The week's total hours logged in the timesheet. Leave days count as 0." right />
                <Th label="Difference" tip="Keka hours − Timesheet hours. Plus = Keka shows more than the timesheet; minus = the timesheet has more than Keka." right />
                <Th label="Keka vs Timesheet" tip="Keka and timesheet hours side by side (0–48 h scale). The dashed line is the timesheet hours expected this week: 40, less with leave / holidays. Hover for the share of available hours (Keka out of 45 h, timesheet out of 40 h)." />
                <th>
                  <div className={styles.statusHead}>
                    <HoverTip tip="Matched: same hours · Hours mismatch: Keka less than timesheet · Less hours logged: timesheet less than Keka, week not complete · Extra hours: week complete and Keka still more · Not logged: Keka hours, empty timesheet · Nothing logged: 0 h in both · No Keka data. Hover a status for its meaning."><span className={styles.thTip}>Status<span className={styles.infoDot}>i</span></span></HoverTip>
                    <select className={styles.statusFilter} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as Status | '')} aria-label="Filter by status" title="Filter by status">
                      <option value="">All ({searched.length})</option>
                      {(Object.keys(STATUS) as Status[]).map((k) => (
                        <option key={k} value={k}>{STATUS[k].label} ({statusCount(k)})</option>
                      ))}
                    </select>
                  </div>
                </th>
              </tr>
            </thead>
            <tbody>
              {report.isLoading && <tr><td colSpan={COLS} className={styles.empty}>Loading…</td></tr>}
              {report.isError && <tr><td colSpan={COLS} className={styles.empty}>Couldn't load effective hours{report.error instanceof ApiError ? ` - ${report.error.message}` : ''}.</td></tr>}
              {report.data && rows.length === 0 && (
                <tr><td colSpan={COLS} className={styles.empty}>{statusFilter || searchText ? `No employees match${statusFilter ? ` the status "${STATUS[statusFilter].label}"` : ''}${statusFilter && searchText ? ' and' : ''}${searchText ? ` "${search.trim()}"` : ''}.` : 'No employees found.'}</td></tr>
              )}
              {rows.map((s) => {
                const st = STATUS[s.status];
                const isOpen = openCode === s.row.employeeCode;
                return (
                  <Fragment key={s.row.employeeCode}>
                    <tr className={styles.clickRow} onClick={() => setOpenCode(isOpen ? null : s.row.employeeCode)} aria-expanded={isOpen}>
                      <td>
                        <div style={{ fontWeight: 600 }}>{s.row.fullName}</div>
                        <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--slate)' }}>{s.row.employeeCode} · {s.row.designation}</div>
                      </td>
                      <td style={{ color: 'var(--slate)' }}>{s.row.departmentName}</td>
                      <td className="num" style={{ textAlign: 'right', color: s.leaveDays ? undefined : 'var(--slate2)' }}>
                        {s.leaveDays ? s.leaveDays : '–'}
                      </td>
                      <td className="num" style={{ textAlign: 'right' }}>{s.hasKeka ? h1(s.keka) : '–'}</td>
                      <td className="num" style={{ textAlign: 'right', fontWeight: 600 }}>{h1(s.timesheet)}</td>
                      <td className="num" style={{ textAlign: 'right', color: !s.hasKeka ? 'var(--slate2)' : STATUS[s.status].color }}>
                        {s.hasKeka ? fmtDiff(s.difference) : '–'}
                      </td>
                      <td><HoursBars s={s} /></td>
                      <td>
                        {/* STATUS NOTE (Dec 2026): the meaning is written under the status instead of on hover. */}
                        <span className={styles.status} style={{ color: st.color, borderColor: st.color, cursor: 'default' }}><i style={{ background: st.color }} />{st.label}</span>
                        <div className={styles.statusNote}>{st.tip}</div>
                      </td>
                    </tr>
                    {isOpen && (
                      <tr>
                        <td colSpan={COLS} className={styles.detailCell}>
                          {/* WEEKLY (Dec 2026): Keka is one total for the week, so the days show the timesheet and leave only. */}
                          <table className={styles.dayTable}>
                            <thead><tr><th>Date</th><th>Day</th><th style={{ textAlign: 'right' }}>Timesheet hours</th></tr></thead>
                            <tbody>
                              {/* Week-offs are hidden unless hours were logged on them. */}
                              {s.row.days.filter((d) => d.dayType !== 'O' || d.timesheetHours > 0).map((d) => (
                                <tr key={d.date}>
                                  <td>{fmtDay(d.date)}</td>
                                  <td>
                                    {isLeave(d.dayType)
                                      ? <span className={styles.leaveTag} style={{ marginLeft: 0 }}>{d.dayType === 'LH' ? 'Half-day leave' : 'Leave'}</span>
                                      : <span style={{ color: 'var(--slate)' }}>{DAY_LABEL[d.dayType ?? 'W'] ?? 'Working day'}</span>}
                                  </td>
                                  <td className="num" style={{ textAlign: 'right' }}>{h1(d.timesheetHours)}</td>
                                </tr>
                              ))}
                              <tr className={styles.dayTotal}>
                                <td colSpan={2}>Week total</td>
                                <td className="num" style={{ textAlign: 'right' }}>{h1(s.timesheet)}{s.hasKeka ? ` of ${h1(s.keka)} h in Keka` : ''}</td>
                              </tr>
                            </tbody>
                          </table>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className={md.gridFoot}>
          <span>{rows.length} record{rows.length !== 1 ? 's' : ''} · click a row to see the week day by day</span>
        </div>
      </div>
      </div>

      {showHistory && (
        <div className={styles.overlay} onClick={() => setShowHistory(false)}>
          <div className={styles.modal} role="dialog" aria-modal="true" aria-labelledby="ehHistTitle" onClick={(e) => e.stopPropagation()}>
            <div className={styles.modalHead}>
              <h3 id="ehHistTitle">Upload history</h3>
              <button className={`${controls.btn} ${controls.sm}`} onClick={() => setShowHistory(false)} autoFocus>Close</button>
            </div>
            {history.isLoading && <div className={styles.empty}>Loading…</div>}
            {history.isError && <div className={styles.empty}>Couldn't load the upload history.</div>}
            {history.data && history.data.length === 0 && <div className={styles.empty}>No Keka files uploaded yet.</div>}
            {history.data && history.data.length > 0 && (
              <table className={styles.dayTable} style={{ width: '100%' }}>
                <thead><tr><th>File</th><th>Week</th><th style={{ textAlign: 'right' }}>Rows</th><th>Uploaded by</th><th>Uploaded on</th></tr></thead>
                <tbody>
                  {history.data.map((u) => (
                    <tr key={u.fileName + u.uploadedAt}>
                      <td style={{ fontWeight: 600, overflowWrap: 'anywhere' }}>{u.fileName}</td>
                      <td style={{ whiteSpace: 'nowrap' }}>{fmtDate(u.fromDate)} – {fmtDate(u.toDate)}</td>
                      <td className="num" style={{ textAlign: 'right' }}>{u.rowCount}</td>
                      <td>{u.uploadedBy || 'Admin'}</td>
                      <td style={{ whiteSpace: 'nowrap' }}>{new Date(u.uploadedAt.endsWith('Z') ? u.uploadedAt : u.uploadedAt + 'Z').toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <div className={styles.historyNote}>Showing the last 5 uploads only. For older uploads, see the database table Carbynetech_EffectiveHoursUpload.</div>
          </div>
        </div>
      )}
    </>
  );
}
