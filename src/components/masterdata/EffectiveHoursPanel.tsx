import { Fragment, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { DatePicker } from '../ui/DatePicker';
import { useUI } from '../ui/UIProvider';
import { Icon } from '../ui/Icon';
import { HoverTip } from './HoverTip';
import { useDepartments } from '../../hooks/api/useMasterData';
import { effectiveHoursApi, type EffectiveHoursImportResultDto, type EffectiveHoursRowDto } from '../../api/effectiveHours';
import { ApiError } from '../../api/httpClient';
import { toISO } from '../../lib/dates';
import controls from '../../styles/controls.module.css';
import md from '../../pages/MasterData.module.css';
import rep from '../../pages/Reports.module.css';
import kpi from '../timesheet/KpiStrip.module.css';
import styles from './EffectiveHoursPanel.module.css';

/**
 * EFFECTIVE HOURS (Dec 2026): Master Data > Effective Hours. Compares each
 * active employee's timesheet with HR's Keka effective hours, DAY BY DAY:
 * only days that have Keka data are compared, so a file covering part of
 * the range never skews the numbers. Every label explains itself on hover.
 */

const TEMPLATE_URL = `${import.meta.env.BASE_URL}templates/Keka_Effective_Hours_Template.xlsx`;
const OVER_LOGGED_PER_DAY = 1; // hours a day above Keka before "Over-logged"

type Status = 'good' | 'partly' | 'low' | 'over' | 'none';
const STATUS: Record<Status, { label: string; tip: string; color: string }> = {
  good: { label: 'Good', tip: 'Timesheet covers 90% or more of the Keka hours, and every day present in Keka has a timesheet.', color: 'var(--verd)' },
  partly: { label: 'Partly filled', tip: 'Timesheet covers 70–90% of the Keka hours.', color: 'var(--amber)' },
  low: { label: 'Low', tip: 'Timesheet covers under 70% of the Keka hours, or some days present in Keka have no timesheet at all.', color: 'var(--clay)' },
  over: { label: 'Over-logged', tip: `Timesheet has more than ${OVER_LOGGED_PER_DAY} h a day above the Keka hours - worth a check.`, color: '#6941C6' },
  none: { label: 'No Keka data', tip: 'No Keka hours uploaded for this person in the chosen dates, so there is nothing to compare.', color: 'var(--slate2)' },
};

interface RowStats {
  row: EffectiveHoursRowDto;
  hasKeka: boolean;
  daysPresent: number;
  daysFilled: number;
  keka: number;
  timesheet: number; // matched days only (whole range when there is no Keka data)
  notLogged: number;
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
    return { row, hasKeka: false, daysPresent: 0, daysFilled: 0, keka: 0, timesheet: timesheetTotal, notLogged: 0, pct: null, status: 'none', ...extra };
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
  return { row, hasKeka: true, daysPresent: present.length, daysFilled, keka, timesheet, notLogged: Math.max(0, keka - timesheet), pct, status, ...extra };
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

export function EffectiveHoursPanel() {
  const today = toISO(new Date());
  const [from, setFrom] = useState(today.slice(0, 8) + '01'); // 1st of this month
  const [to, setTo] = useState(today);
  const [departmentId, setDepartmentId] = useState<number | ''>('');
  const [search, setSearch] = useState('');
  const [openCode, setOpenCode] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [lastImport, setLastImport] = useState<EffectiveHoursImportResultDto | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const departments = useDepartments();
  const queryClient = useQueryClient();
  const { toast } = useUI();

  const datesOk = !!from && !!to && from <= to;
  const report = useQuery({
    queryKey: ['effective-hours', from, to, departmentId],
    queryFn: () => effectiveHoursApi.get(from, to, departmentId || undefined),
    enabled: datesOk,
  });

  async function handleFile(file: File | undefined) {
    if (!file) return;
    setIsUploading(true);
    try {
      const result = await effectiveHoursApi.upload(file);
      setLastImport(result);
      await queryClient.invalidateQueries({ queryKey: ['effective-hours'] });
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
  const totalNotLogged = withKeka.reduce((s, x) => s + x.notLogged, 0);
  const unfilledCount = withKeka.filter((s) => s.daysFilled < s.daysPresent).length;

  const searchText = search.trim().toLowerCase();
  const rows = all.filter((s) =>
    !searchText || [s.row.fullName, s.row.employeeCode, s.row.designation, s.row.departmentName].some((v) => v?.toLowerCase().includes(searchText)));
  const uploads = report.data?.uploads ?? [];
  const COLS = 8;

  return (
    <>
      <div className={`${rep.filters} ${styles.filters}`}>
        <div className={rep.f}>
          <label htmlFor="ehFrom">From date</label>
          <DatePicker id="ehFrom" rangeStart={from || undefined} rangeEnd={to || undefined} value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} />
        </div>
        <div className={rep.f}>
          <label htmlFor="ehTo">To date</label>
          <DatePicker id="ehTo" rangeStart={from || undefined} rangeEnd={to || undefined} value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} />
        </div>
        <div className={rep.f}>
          <label htmlFor="ehDept">Department</label>
          <select id="ehDept" className={controls.select} value={departmentId} onChange={(e) => setDepartmentId(e.target.value ? Number(e.target.value) : '')}>
            <option value="">All departments</option>
            {departments.data?.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        </div>
        <div className={styles.actions}>
          <a className={`${controls.btn} ${controls.sm}`} href={TEMPLATE_URL} download>Download template</a>
          <button className={`${controls.btn} ${controls.pri} ${controls.sm}`} onClick={() => fileInput.current?.click()} disabled={isUploading}>
            {isUploading ? 'Uploading…' : 'Upload Keka file'}
          </button>
          <input ref={fileInput} type="file" accept=".xlsx" hidden onChange={(e) => handleFile(e.target.files?.[0])} />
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

      {datesOk && report.data && (
        <div className={uploads.length > 0 ? styles.infoOk : styles.infoNone}>
          {uploads.length > 0
            ? uploads.slice(0, 3).map((u) => (
              <div key={u.fileName + u.uploadedAt}>
                Keka data: <b>{u.fileName}</b> · covers {fmtDate(u.fromDate)} – {fmtDate(u.toDate)} · uploaded by {u.uploadedBy || 'Admin'} on {new Date(u.uploadedAt.endsWith('Z') ? u.uploadedAt : u.uploadedAt + 'Z').toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })}
              </div>
            ))
            : <>No Keka file uploaded for these dates, so there is nothing to compare yet. Upload HR's Keka file.</>}
        </div>
      )}

      {datesOk && report.data && withKeka.length > 0 && (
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
          <HoverTip block tip="Keka hours minus timesheet hours, added up for everyone: time at work that is not in any timesheet.">
            <div className={`${kpi.kpi} ${kpi.w}`}>
              <div className={kpi.k}><span className={kpi.tile}><Icon name="clock" /></span>Hours not logged</div>
              <div className={kpi.v}>{h1(totalNotLogged)}<small> h</small></div>
              <div className={kpi.d}>across all employees</div>
            </div>
          </HoverTip>
          <HoverTip block tip="Employees present in Keka on a day but with no timesheet hours for that day.">
            <div className={`${kpi.kpi} ${kpi.a}`}>
              <div className={kpi.k}><span className={kpi.tile}><Icon name="calendar" /></span>Unfilled days</div>
              <div className={kpi.v}>{unfilledCount}</div>
              <div className={kpi.d}>employees with a present day not filled</div>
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
                <Th label="Not logged" tip="Keka hours minus timesheet hours: time at work that is not in the timesheet." right />
                <Th label="Coverage" tip="Timesheet hours ÷ Keka hours. 100% = every Keka hour is in the timesheet." />
                <Th label="Status" tip="Good: 90%+ and every day filled · Partly filled: 70–90% · Low: under 70% or a day not filled · Over-logged: more than 1 h a day above Keka · No Keka data: nothing to compare. Hover a status for its meaning." />
              </tr>
            </thead>
            <tbody>
              {!datesOk && <tr><td colSpan={COLS} className={styles.empty}>Choose a From date on or before the To date.</td></tr>}
              {datesOk && report.isLoading && <tr><td colSpan={COLS} className={styles.empty}>Loading…</td></tr>}
              {datesOk && report.isError && <tr><td colSpan={COLS} className={styles.empty}>Couldn't load effective hours{report.error instanceof ApiError ? ` - ${report.error.message}` : ''}.</td></tr>}
              {datesOk && report.data && rows.length === 0 && (
                <tr><td colSpan={COLS} className={styles.empty}>{searchText ? `No employees match "${search.trim()}".` : 'No employees found.'}</td></tr>
              )}
              {datesOk && rows.map((s) => {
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
                      <td className="num" style={{ textAlign: 'right', color: s.hasKeka && s.notLogged > 0 ? 'var(--clay)' : 'var(--slate2)' }}>
                        {s.hasKeka ? (s.notLogged > 0 ? `${h1(s.notLogged)} h` : '0 h') : '–'}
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
                            <thead><tr><th>Date</th><th style={{ textAlign: 'right' }}>Keka hours</th><th style={{ textAlign: 'right' }}>Timesheet hours</th><th style={{ textAlign: 'right' }}>Not logged</th></tr></thead>
                            <tbody>
                              {s.row.days.filter((d) => d.effectiveHours !== null || d.timesheetHours > 0).map((d) => {
                                const gap = d.effectiveHours === null ? null : d.effectiveHours - d.timesheetHours;
                                const unfilled = (d.effectiveHours ?? 0) > 0 && d.timesheetHours === 0;
                                return (
                                  <tr key={d.date} className={unfilled ? styles.unfilled : undefined}>
                                    <td>{fmtDay(d.date)}{unfilled && <span className={styles.flag}>not filled</span>}</td>
                                    <td className="num" style={{ textAlign: 'right' }}>{d.effectiveHours === null ? '–' : h1(d.effectiveHours)}</td>
                                    <td className="num" style={{ textAlign: 'right' }}>{h1(d.timesheetHours)}</td>
                                    <td className="num" style={{ textAlign: 'right', color: gap !== null && gap > 0 ? 'var(--clay)' : 'var(--slate2)' }}>{gap === null ? '–' : gap > 0 ? `${h1(gap)} h` : '0 h'}</td>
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
    </>
  );
}
