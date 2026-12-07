import { useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { DatePicker } from '../ui/DatePicker';
import { useUI } from '../ui/UIProvider';
import { useDepartments } from '../../hooks/api/useMasterData';
import { effectiveHoursApi, type EffectiveHoursImportResultDto } from '../../api/effectiveHours';
import { ApiError } from '../../api/httpClient';
import { toISO } from '../../lib/dates';
import controls from '../../styles/controls.module.css';
import md from '../../pages/MasterData.module.css';
import rep from '../../pages/Reports.module.css';
import styles from './EffectiveHoursPanel.module.css';

/**
 * EFFECTIVE HOURS (Dec 2026): Master Data > Effective Hours. Shows each
 * active employee's timesheet hours next to their Keka effective hours for
 * any dates. Effective hours come from HR's Excel, uploaded here (template in
 * public/templates). With no Keka data for a person, effective hours show "–".
 */

const TEMPLATE_URL = `${import.meta.env.BASE_URL}templates/Keka_Effective_Hours_Template.xlsx`;

function Donut({ ts, eff }: { ts: number; eff: number | null }) {
  const r = 15;
  const c = 2 * Math.PI * r;
  if (eff === null || eff <= 0) {
    return (
      <div className={styles.donutWrap} title="No Keka data for these dates">
        <svg width="40" height="40" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r={r} fill="none" stroke="var(--rule)" strokeWidth="6" /></svg>
        <span className={styles.pctNone}>–</span>
      </div>
    );
  }
  const pct = Math.round((ts / eff) * 100);
  const color = pct >= 90 ? 'var(--verd)' : pct >= 70 ? 'var(--amber)' : 'var(--clay)';
  const filled = (Math.min(pct, 100) / 100) * c;
  return (
    <div className={styles.donutWrap} title={`Timesheet ${ts} h of ${eff} h effective (${pct}%)`}>
      <svg width="40" height="40" viewBox="0 0 40 40" aria-hidden="true">
        <circle cx="20" cy="20" r={r} fill="none" stroke="var(--rule)" strokeWidth="6" />
        {filled > 0 && <circle cx="20" cy="20" r={r} fill="none" stroke={color} strokeWidth="6" strokeDasharray={`${filled} ${c}`} strokeLinecap="round" transform="rotate(-90 20 20)" />}
      </svg>
      <span className={styles.pct} style={{ color }}>{pct}%</span>
    </div>
  );
}

const fmtDate = (iso: string) => new Date(iso.slice(0, 10) + 'T00:00:00').toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
const fmtHours = (n: number | null) => (n === null ? '–' : n.toFixed(1));

export function EffectiveHoursPanel() {
  const today = toISO(new Date());
  const [from, setFrom] = useState(today.slice(0, 8) + '01'); // 1st of this month
  const [to, setTo] = useState(today);
  const [departmentId, setDepartmentId] = useState<number | ''>('');
  const [search, setSearch] = useState('');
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
      if (result.rowsImported > 0) {
        toast(`Uploaded ${result.rowsImported} rows (${fmtDate(result.fromDate!)} – ${fmtDate(result.toDate!)}).`, 'ok');
      } else {
        toast('Nothing was uploaded - see the problems listed below.', 'bad');
      }
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Could not upload the Keka file.', 'bad');
    } finally {
      setIsUploading(false);
      if (fileInput.current) fileInput.current.value = '';
    }
  }

  const searchText = search.trim().toLowerCase();
  const rows = (report.data?.rows ?? []).filter((r) =>
    !searchText || [r.fullName, r.employeeCode, r.designation, r.departmentName].some((v) => v?.toLowerCase().includes(searchText)));
  const uploads = report.data?.uploads ?? [];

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
            : <>No Keka file uploaded for these dates, so effective hours show as <b>–</b>. Upload HR's Keka file to compare.</>}
        </div>
      )}

      <div className={styles.searchRow}>
        <input
          className={controls.textInput}
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by name, code, designation, department…"
          aria-label="Search employees"
        />
      </div>

      <div className={md.card}>
        <div className={md.tableScroll}>
          <table className={md.plainTable}>
            <thead>
              <tr>
                <th>Resource</th><th>Department</th>
                <th style={{ textAlign: 'right' }}>Timesheet hours</th>
                <th style={{ textAlign: 'right' }}>Effective hours (Keka)</th>
                <th style={{ textAlign: 'right' }}>Difference</th>
                <th>Timesheet vs effective</th>
              </tr>
            </thead>
            <tbody>
              {!datesOk && <tr><td colSpan={6} className={styles.empty}>Choose a From date on or before the To date.</td></tr>}
              {datesOk && report.isLoading && <tr><td colSpan={6} className={styles.empty}>Loading…</td></tr>}
              {datesOk && report.isError && <tr><td colSpan={6} className={styles.empty}>Couldn't load effective hours{report.error instanceof ApiError ? ` - ${report.error.message}` : ''}.</td></tr>}
              {datesOk && report.data && rows.length === 0 && (
                <tr><td colSpan={6} className={styles.empty}>{searchText ? `No employees match "${search.trim()}".` : 'No employees found.'}</td></tr>
              )}
              {datesOk && rows.map((r) => {
                const diff = r.effectiveHours === null ? null : r.timesheetHours - r.effectiveHours;
                return (
                  <tr key={r.employeeCode}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{r.fullName}</div>
                      <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--slate)' }}>{r.employeeCode} · {r.designation}</div>
                    </td>
                    <td style={{ color: 'var(--slate)' }}>{r.departmentName}</td>
                    <td className="num" style={{ textAlign: 'right', fontWeight: 600 }}>{fmtHours(r.timesheetHours)}</td>
                    <td className="num" style={{ textAlign: 'right' }}>{fmtHours(r.effectiveHours)}</td>
                    <td className="num" style={{ textAlign: 'right', color: diff === null ? 'var(--slate2)' : diff < 0 ? 'var(--clay)' : 'var(--verd)' }}>
                      {diff === null ? '–' : `${diff > 0 ? '+' : ''}${diff.toFixed(1)}`}
                    </td>
                    <td><Donut ts={r.timesheetHours} eff={r.effectiveHours} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className={md.gridFoot}>
          <span>{rows.length} record{rows.length !== 1 ? 's' : ''}</span>
          <span className={styles.legend}>
            <i style={{ background: 'var(--verd)' }} /> 90%+ <i style={{ background: 'var(--amber)' }} /> 70–90% <i style={{ background: 'var(--clay)' }} /> under 70%
          </span>
        </div>
      </div>
    </>
  );
}
