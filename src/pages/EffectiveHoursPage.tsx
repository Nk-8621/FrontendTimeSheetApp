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
const OVER_LOGGED_PER_DAY = 1; // hours a day above Keka before "Over-logged"

type Status = 'good' | 'partly' | 'low' | 'over' | 'none';
const STATUS: Record<Status, { label: string; tip: string; color: string }> = {
  good: { label: 'Good', tip: 'Timesheet covers 90% or more of the Keka hours, and every day present in Keka has a timesheet.', color: 'var(--verd)' },
  partly: { label: 'Partly filled', tip: 'Timesheet covers 70–90% of the Keka hours.', color: 'var(--amber)' },
  low: { label: 'Low', tip: 'Timesheet covers under 70% of the Keka hours, or some days present in Keka have no timesheet at all.', color: 'var(--clay)' },
  over: { label: 'Extra hours', tip: `Timesheet has more than ${OVER_LOGGED_PER_DAY} h a day above the Keka hours - extra hours logged, worth a check.`, color: '#6941C6' },
  none: { label: 'No Keka data', tip: 'No Keka hours uploaded for this person in the chosen dates, so there is nothing to compare.', color: 'var(--slate2)' },
};

interface RowStats {
  row: EffectiveHoursRowDto;
  hasKeka: boolean;
  daysPresent: number;
  daysFilled: number;
  keka: number;
  timesheet: number; // matched days only (whole range when there is no Keka data)
  /** Timesheet - Keka: minus = less logged, plus = extra hours. */
  difference: number;
  pct: number | null;
  status: Status;
  /** Days with timesheet hours, and how many of them also have Keka data. */
  loggedDays: number;
  comparedLoggedDays: number;
  timesheetTotal: number; // whole date range
}

function statsFor(row: EffectiveHoursRowDto): RowStats {
  const matched = row.days.filter((d) => d.effectiveHours !== null);
  const present = matched.filter((d) => (d.effectiveHours ?? 0) > 0);
  const logged = row.days.filter((d) => d.timesheetHours > 0);
  const timesheetTotal = logged.reduce((s, d) => s + d.timesheetHours, 0);
  const extra = { loggedDays: logged.length, comparedLoggedDays: logged.filter((d) => d.effectiveHours !== null).length, timesheetTotal };
  if (matched.length === 0) {
    return { row, hasKeka: false, daysPresent: 0, daysFilled: 0, keka: 0, timesheet: timesheetTotal, difference: 0, pct: null, status: 'none', ...extra };
  }
  const keka = matched.reduce((s, d) => s + (d.effectiveHours ?? 0), 0);
  const timesheet = matched.reduce((s, d) => s + d.timesheetHours, 0);
  const daysFilled = present.filter((d) => d.timesheetHours > 0).length;
  const pct = keka > 0 ? Math.round((timesheet / keka) * 100) : null;
  let status: Status;
  if (present.length > 0 && timesheet - keka > OVER_LOGGED_PER_DAY * present.length) status = 'over';
  else if ((pct ?? 0) < 70 || daysFilled < present.length) status = 'low';
  else if ((pct ?? 0) < 90) status = 'partly';
  else status = 'good';
  return { row, hasKeka: true, daysPresent: present.length, daysFilled, keka, timesheet, difference: timesheet - keka, pct, status, ...extra };
}

function Donut({ pct, color }: { pct: number | null; color: string }) {
  const r = 15;
  const c = 2 * Math.PI * r;
  const filled = pct === null ? 0 : (Math.min(pct, 100) / 100) * c;
  return (
    <div className={styles.donutWrap}>
      <svg width="36" height="36" viewBox="0 0 40 40" aria-hidden="true">
        <circle cx="20" cy="20" r={r} fill="none" stroke="var(--rule)" strokeWidth="6" />
        {filled > 0 && <circle cx="20" cy="20" r={r} fill="none" stroke={color} strokeWidth="6" strokeDasharray={`${filled} ${c}`} strokeLinecap="round" transform="rotate(-90 20 20)" />}
      </svg>
      <span className={pct === null ? styles.pctNone : styles.pct} style={pct === null ? undefined : { color }}>{pct === null ? '–' : `${pct}%`}</span>
    </div>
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

function fmtDiff(d: number) {
  if (Math.abs(d) < 0.05) return '0.0 h';
  return `${d > 0 ? '+' : '−'}${h1(Math.abs(d))} h`;
}

export function EffectiveHoursPage() {
  // Keka data is for a finished week, so open on last week.
  const [weekStart, setWeekStart] = useState(() => addDays(mondayOf(toISO(new Date())), -7));
  const from = weekStart;
  const to = addDays(weekStart, 6);
  const [departmentId, setDepartmentId] = useState<number | ''>('');
  const [search, setSearch] = useState('');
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
  const totalKeka = withKeka.reduce((s, x) => s + x.keka, 0);
  const totalTs = withKeka.reduce((s, x) => s + x.timesheet, 0);
  const coverage = totalKeka > 0 ? Math.round((totalTs / totalKeka) * 100) : null;
  const lowCount = withKeka.filter((s) => s.status === 'low').length;
  const totalLess = withKeka.reduce((s, x) => s + Math.min(0, x.difference), 0);
  const totalExtra = withKeka.reduce((s, x) => s + Math.max(0, x.difference), 0);
  const lessCount = withKeka.filter((x) => x.difference <= -0.05).length;
  const extraCount = withKeka.filter((x) => x.difference >= 0.05).length;

  const searchText = search.trim().toLowerCase();
  const rows = all.filter((s) =>
    !searchText || [s.row.fullName, s.row.employeeCode, s.row.designation, s.row.departmentName].some((v) => v?.toLowerCase().includes(searchText)));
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
          <HoverTip tip="Upload HR's Keka Excel for the week shown on the right. Rows for other dates are skipped. Uploading again for the same week replaces the earlier hours.">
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
          <HoverTip block tip="All timesheet hours ÷ all Keka hours, for the employees and days that have Keka data.">
            <div className={`${kpi.kpi} ${coverage !== null && coverage >= 90 ? kpi.g : coverage !== null && coverage >= 70 ? kpi.w : kpi.r}`}>
              <div className={kpi.k}><span className={kpi.tile}><Icon name="halfCircle" /></span>Overall coverage</div>
              <div className={kpi.v}>{coverage ?? '–'}<small>%</small></div>
              <div className={kpi.d}>{h1(totalTs)} h logged of {h1(totalKeka)} h in Keka</div>
            </div>
          </HoverTip>
          <HoverTip block tip={STATUS.low.tip}>
            <div className={`${kpi.kpi} ${kpi.r}`}>
              <div className={kpi.k}><span className={kpi.tile}><Icon name="alert" /></span>Employees Low</div>
              <div className={kpi.v}>{lowCount}</div>
              <div className={kpi.d}>of {withKeka.length} with Keka data</div>
            </div>
          </HoverTip>
          <HoverTip block tip="Hours missing from timesheets: where the timesheet has fewer hours than Keka (negative difference), added up.">
            <div className={`${kpi.kpi} ${kpi.r}`}>
              <div className={kpi.k}><span className={kpi.tile}><Icon name="clock" /></span>Less logged</div>
              <div className={kpi.v}>{h1(Math.abs(totalLess))}<small> h</small></div>
              <div className={kpi.d}>{lessCount} employee{lessCount === 1 ? '' : 's'} logged less than Keka</div>
            </div>
          </HoverTip>
          <HoverTip block tip="Extra hours: where the timesheet has more hours than Keka (positive difference), added up.">
            <div className={`${kpi.kpi} ${kpi.a}`}>
              <div className={kpi.k}><span className={kpi.tile}><Icon name="plus" /></span>Extra hours</div>
              <div className={kpi.v}>{h1(totalExtra)}<small> h</small></div>
              <div className={kpi.d}>{extraCount} employee{extraCount === 1 ? '' : 's'} logged more than Keka</div>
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
                <Th label="Days filled" tip="Days present in Keka, and on how many of those days the timesheet was filled. 4 / 5 = present 5 days, timesheet filled on 4." right />
                <Th label="Keka hours" tip="Effective hours from HR's Keka file for the chosen dates." right />
                <Th label="Timesheet hours" tip="Hours logged in the timesheet on the same days that have Keka data, so both columns cover the same days. With no Keka data it is the whole date range." right />
                <Th label="Difference" tip="Timesheet hours − Keka hours. Minus (red) = logged less than Keka. Plus (purple) = extra hours logged." right />
                <Th label="Coverage" tip="Timesheet hours ÷ Keka hours. 100% = every Keka hour is in the timesheet." />
                <Th label="Status" tip="Good: 90%+ and every day filled · Partly filled: 70–90% · Low: under 70% or a day not filled · Extra hours: more than 1 h a day above Keka · No Keka data: nothing to compare. Hover a status for its meaning." />
              </tr>
            </thead>
            <tbody>
              {report.isLoading && <tr><td colSpan={COLS} className={styles.empty}>Loading…</td></tr>}
              {report.isError && <tr><td colSpan={COLS} className={styles.empty}>Couldn't load effective hours{report.error instanceof ApiError ? ` - ${report.error.message}` : ''}.</td></tr>}
              {report.data && rows.length === 0 && (
                <tr><td colSpan={COLS} className={styles.empty}>{searchText ? `No employees match "${search.trim()}".` : 'No employees found.'}</td></tr>
              )}
              {rows.map((s) => {
                const st = STATUS[s.status];
                const isOpen = openCode === s.row.employeeCode;
                // Keka data missing for some days that have timesheet hours.
                const partial = s.hasKeka && s.comparedLoggedDays < s.loggedDays;
                return (
                  <Fragment key={s.row.employeeCode}>
                    <tr className={styles.clickRow} onClick={() => setOpenCode(isOpen ? null : s.row.employeeCode)} aria-expanded={isOpen}>
                      <td>
                        <div style={{ fontWeight: 600 }}>{s.row.fullName}</div>
                        <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--slate)' }}>{s.row.employeeCode} · {s.row.designation}</div>
                      </td>
                      <td style={{ color: 'var(--slate)' }}>{s.row.departmentName}</td>
                      <td className="num" style={{ textAlign: 'right', color: s.hasKeka && s.daysFilled < s.daysPresent ? 'var(--clay)' : undefined, fontWeight: 600 }}>
                        {s.hasKeka ? `${s.daysFilled} / ${s.daysPresent}` : '–'}
                        {partial && (
                          <HoverTip tip={`Keka data covers only ${s.comparedLoggedDays} of the ${s.loggedDays} days this person logged timesheet hours, so only those ${s.comparedLoggedDays} day(s) are compared. Upload Keka data for the other days to compare them too.`}>
                            <div className={styles.partialNote}>compared {s.comparedLoggedDays} of {s.loggedDays} days</div>
                          </HoverTip>
                        )}
                      </td>
                      <td className="num" style={{ textAlign: 'right' }}>{s.hasKeka ? h1(s.keka) : '–'}</td>
                      <td className="num" style={{ textAlign: 'right', fontWeight: 600 }}>
                        {h1(s.timesheet)}
                        {partial && <div className={styles.partialNote}>{h1(s.timesheetTotal)} h in total</div>}
                      </td>
                      <td className="num" style={{ textAlign: 'right', color: !s.hasKeka || Math.abs(s.difference) < 0.05 ? 'var(--slate2)' : s.difference < 0 ? 'var(--clay)' : '#6941C6' }}>
                        {s.hasKeka ? fmtDiff(s.difference) : '–'}
                      </td>
                      <td><Donut pct={s.pct} color={st.color} /></td>
                      <td>
                        <HoverTip tip={st.tip}>
                          <span className={styles.status} style={{ color: st.color, borderColor: st.color }}><i style={{ background: st.color }} />{st.label}</span>
                        </HoverTip>
                      </td>
                    </tr>
                    {isOpen && (
                      <tr>
                        <td colSpan={COLS} className={styles.detailCell}>
                          <table className={styles.dayTable}>
                            <thead><tr><th>Date</th><th style={{ textAlign: 'right' }}>Keka hours</th><th style={{ textAlign: 'right' }}>Timesheet hours</th><th style={{ textAlign: 'right' }}>Difference</th></tr></thead>
                            <tbody>
                              {s.row.days.filter((d) => d.effectiveHours !== null || d.timesheetHours > 0 || isLeave(d.dayType)).map((d) => {
                                const gap = d.effectiveHours === null ? null : d.timesheetHours - d.effectiveHours;
                                const leave = isLeave(d.dayType);
                                const unfilled = (d.effectiveHours ?? 0) > 0 && d.timesheetHours === 0 && d.dayType !== 'L';
                                return (
                                  <tr key={d.date} className={unfilled ? styles.unfilled : undefined}>
                                    <td>
                                      {fmtDay(d.date)}
                                      {leave && <span className={styles.leaveTag}>{d.dayType === 'LH' ? 'Half-day leave' : 'Leave'}</span>}
                                      {unfilled && <span className={styles.flag}>not filled</span>}
                                    </td>
                                    <td className="num" style={{ textAlign: 'right' }}>{d.effectiveHours === null ? '–' : h1(d.effectiveHours)}</td>
                                    <td className="num" style={{ textAlign: 'right' }}>{h1(d.timesheetHours)}</td>
                                    <td className="num" style={{ textAlign: 'right', color: gap === null || Math.abs(gap) < 0.05 ? 'var(--slate2)' : gap < 0 ? 'var(--clay)' : '#6941C6' }}>{gap === null ? '–' : fmtDiff(gap)}</td>
                                  </tr>
                                );
                              })}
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
          <span>{rows.length} record{rows.length !== 1 ? 's' : ''} · click a row to see it day by day</span>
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
