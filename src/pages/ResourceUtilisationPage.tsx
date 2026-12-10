import { Fragment, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { PageHeader } from '../components/layout/PageHeader';
import { Icon } from '../components/ui/Icon';
import { HoverTip } from '../components/masterdata/HoverTip';
import { resourceUtilisationApi, type UtilRowDto, type UtilStatus } from '../api/resourceUtilisation';
import controls from '../styles/controls.module.css';
import md from './MasterData.module.css';
import kpi from '../components/timesheet/KpiStrip.module.css';
import styles from '../components/insights/ResourceUtilisation.module.css';

/**
 * RESOURCE UTILISATION (Dec 2026): Insights > Resource Utilisation (admins).
 * Each person gets one status per month from the type set on their project
 * allocations: B / PB / NB when all their projects have that type, MX (Mixed)
 * when the types differ, OH for overhead departments (HR, Finance, sales) and
 * NA when not allocated to any project. Percentages leave OH and NA out.
 */
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const STATUSES: UtilStatus[] = ['B', 'PB', 'NB', 'MX', 'OH', 'NA'];
const CLASS_LABEL: Record<string, string> = { Billable: 'Billable', PartialBillable: 'Partial billable', NonBillable: 'Non-billable' };
const LABEL: Record<UtilStatus, string> = { B: 'Billable', PB: 'Partial billable', NB: 'Non-billable', MX: 'Mixed', OH: 'Overhead', NA: 'Not allocated' };
const PAGE_SIZE = 20;

type Counts = Record<UtilStatus, number> & { delivery: number; all: number };
function count(statuses: (UtilStatus | undefined)[]): Counts {
  const c = { B: 0, PB: 0, NB: 0, MX: 0, OH: 0, NA: 0 } as Counts;
  statuses.forEach((s) => { if (s) c[s] += 1; });
  // Delivery headcount = people on projects (overhead and not-allocated left out).
  c.delivery = c.B + c.PB + c.NB + c.MX;
  c.all = c.delivery + c.OH + c.NA;
  return c;
}
// Chart: bar height in px. Every non-empty part gets at least MIN_SEG px so its
// number is always readable; the rest of the bar is shared out by size.
const BAR_H = 240;
const MIN_SEG = 18;
function segHeight(c: Record<UtilStatus, number>, s: UtilStatus, max: number) {
  if (c[s] <= 0) return 0;
  const total = STATUSES.reduce((a, k) => a + c[k], 0);
  const used = (total / max) * BAR_H;
  const parts = STATUSES.filter((k) => c[k] > 0).length;
  const spare = Math.max(0, used - parts * MIN_SEG);
  return MIN_SEG + (total > 0 ? (c[s] / total) * spare : 0);
}
const pct = (a: number, b: number) => (b > 0 ? `${Math.round((a / b) * 100)}%` : '–');
// Mixed counts like partial billable (they bill on part of their work).
const util = (c: Counts, w: number) => pct(c.B + w * (c.PB + c.MX), c.delivery);
const statusAt = (r: UtilRowDto, m: number) => r.months[m]?.status;

export function ResourceUtilisationPage() {
  const now = new Date();
  const [year] = useState(now.getFullYear());
  const [asOf, setAsOf] = useState(now.getMonth());
  const [client, setClient] = useState('');
  const [dept, setDept] = useState('');
  const [weight, setWeight] = useState(0.5);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const report = useQuery({ queryKey: ['resource-utilisation', year], queryFn: () => resourceUtilisationApi.get(year) });
  const all = useMemo(() => report.data?.rows ?? [], [report.data]);
  const clients = useMemo(() => [...new Set(all.flatMap((r) => r.clients))].sort(), [all]);
  const depts = useMemo(() => [...new Set(all.map((r) => r.departmentName))].sort(), [all]);

  const q = search.trim().toLowerCase();
  const rows = all.filter((r) =>
    (!client || r.clients.includes(client)) &&
    (!dept || r.departmentName === dept) &&
    (!q || `${r.fullName} ${r.employeeCode}`.toLowerCase().includes(q)));

  const mtd = (a: UtilRowDto[]) => count(a.map((r) => statusAt(r, asOf)));
  const ytd = (a: UtilRowDto[]) => count(a.flatMap((r) => r.months.slice(0, asOf + 1).map((x) => x?.status)));
  // Data starts at go-live (Nov 2026) - YTD is shown from the first month that has data.
  const firstMonth = Math.max(0, all.reduce((f, r) => { const i = r.months.findIndex((x) => x !== null); return i >= 0 && i < f ? i : f; }, 11));
  const ytdFrom = MONTHS[Math.min(firstMonth, asOf)];
  const m = mtd(rows);
  const y = ytd(rows);
  const noStatus = rows.length - m.all;

  // Resource table: highest billable % first, 20 per page.
  const ranked = rows
    .map((r) => { const c = ytd([r]); return { r, c, u: c.delivery ? (c.B + weight * (c.PB + c.MX)) / c.delivery : -1 }; })
    .sort((a, b) => b.u - a.u || a.r.fullName.localeCompare(b.r.fullName));
  const pages = Math.max(1, Math.ceil(ranked.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  const pageRows = ranked.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);
  const resetPage = () => setPage(1);

  const CARD_TIP: Record<UtilStatus, string> = {
    B: 'All of their project allocations are Billable.',
    PB: 'All of their project allocations are Partial billable.',
    NB: 'All of their project allocations are Non-billable.',
    MX: 'Allocated to projects of different types (e.g. one Billable and one Non-billable). Hover a person\'s month to see the projects.',
    OH: 'People in overhead departments (HR, Finance and the sales departments).',
    NA: 'Not allocated to any project.',
  };
  const card = (k: UtilStatus, cls: string, icon: Parameters<typeof Icon>[0]['name']) => {
    const outside = k === 'OH' || k === 'NA';
    return (
      <HoverTip block tip={`${CARD_TIP[k]} ${outside ? 'Share of all headcount.' : 'Share of delivery headcount (overhead and not allocated left out).'}`}>
        <div className={`${kpi.kpi} ${cls}`}>
          <div className={kpi.k}><span className={kpi.tile}><Icon name={icon} /></span>{LABEL[k]}</div>
          <div className={kpi.v}>{m[k]}<small> · {pct(m[k], outside ? m.all : m.delivery)}</small></div>
          <div className={kpi.d}>YTD: {y[k]} person-months · {pct(y[k], outside ? y.all : y.delivery)}</div>
        </div>
      </HoverTip>
    );
  };

  return (
    <>
      <PageHeader title="Resource Utilisation" subtitle={`Headcount by the billing type set on each person\'s project allocations, ${year}.`} />
      <div className="page-content">
        <div className={styles.filters}>
          <label>As-of month
            <select className={controls.select} value={asOf} onChange={(e) => { setAsOf(Number(e.target.value)); resetPage(); }}>
              {MONTHS.map((n, i) => <option key={n} value={i}>{n} {year}</option>)}
            </select>
          </label>
          <label>Client
            <select className={controls.select} value={client} onChange={(e) => { setClient(e.target.value); resetPage(); }}>
              <option value="">All clients</option>
              {clients.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>
          <label>Department
            <select className={controls.select} value={dept} onChange={(e) => { setDept(e.target.value); resetPage(); }}>
              <option value="">All departments</option>
              {depts.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
          </label>
          <label>Partial billable counts as
            <select className={controls.select} value={weight} onChange={(e) => setWeight(Number(e.target.value))}>
              <option value={0.5}>50% billable</option>
              <option value={1}>100% billable</option>
              <option value={0}>0% billable</option>
            </select>
          </label>
          <label className={styles.grow}>Search
            <input className={controls.textInput} type="search" value={search} onChange={(e) => { setSearch(e.target.value); resetPage(); }} placeholder="Name or employee code…" />
          </label>
        </div>
        <p className={styles.sub}>{rows.length} resources · MTD is {MONTHS[asOf]} {year}, YTD is {ytdFrom} to {MONTHS[asOf]} · <b>{m.NA}</b> not allocated to any project{noStatus > 0 ? ` · ${noStatus} not in the app yet in ${MONTHS[asOf]}` : ''}.</p>

        <div className={kpi.kpis}>
          {card('B', kpi.g, 'checkCircle')}
          {card('PB', kpi.p, 'halfCircle')}
          {card('NB', '', 'minusCircle')}
          {card('MX', kpi.a, 'grid')}
          {card('OH', '', 'users')}
          <HoverTip block tip="(Billable + weighted partial billable and mixed) ÷ delivery headcount. Overhead and not allocated are left out.">
            <div className={`${kpi.kpi} ${kpi.w}`}>
              <div className={kpi.k}><span className={kpi.tile}><Icon name="target" /></span>Utilisation</div>
              <div className={kpi.v}>{util(m, weight)}</div>
              <div className={kpi.d}>YTD: {util(y, weight)}</div>
            </div>
          </HoverTip>
        </div>

        <div className={styles.section}>
          <div className={styles.sectionHead}><h2>Monthly trend (headcount)</h2><span className={styles.note}>Hover a bar for the numbers</span></div>
          <div className={`${md.card} ${styles.chartCard}`}>
            <div className={styles.trend}>
              {MONTHS.map((n, i) => {
                const c = count(rows.map((r) => statusAt(r, i)));
                const max = Math.max(rows.length, 1);
                const tip = <>{STATUSES.map((s) => <div key={s}>{LABEL[s]}: <b>{c[s]}</b></div>)}<div>Utilisation: <b>{util(c, weight)}</b></div></>;
                return (
                  <div key={n} className={`${styles.trendCol} ${i > asOf ? styles.future : ''}`}>
                    <HoverTip tip={tip}>
                      <div className={styles.stack}>
                        {STATUSES.map((s) => {
                          const h = segHeight(c, s, max);
                          return <i key={s} className={styles[s]} style={{ height: h }}>{c[s] > 0 ? c[s] : ''}</i>;
                        })}
                      </div>
                    </HoverTip>
                    {n}
                  </div>
                );
              })}
            </div>
            <div className={styles.legend}>{STATUSES.map((s) => <span key={s}><i className={styles[s]} />{LABEL[s]}</span>)}</div>
          </div>
        </div>

        <div className={styles.section}>
          <div className={styles.sectionHead}><h2>Department view</h2><span className={styles.note}>MTD = {MONTHS[asOf]} · YTD = {ytdFrom}–{MONTHS[asOf]} (person-months)</span></div>
          <div className={md.card}>
            <div className={md.tableScroll}>
              <table className={md.plainTable}>
                <thead>
                  <tr>
                    <th>Department</th><th className={styles.num}>Headcount</th>
                    {STATUSES.map((s) => <th key={`m${s}`} className={styles.num}>{s} MTD</th>)}
                    <th className={styles.num}>Util. MTD</th>
                    {STATUSES.map((s) => <th key={`y${s}`} className={styles.num}>{s} YTD</th>)}
                    <th className={styles.num}>Util. YTD</th><th>MTD mix</th>
                  </tr>
                </thead>
                <tbody>
                  {[...new Set(rows.map((r) => r.departmentName))].sort().map((d) => {
                    const a = rows.filter((r) => r.departmentName === d);
                    const c = mtd(a);
                    const z = ytd(a);
                    return (
                      <tr key={d}>
                        <td className={styles.name}>{d}</td><td className={styles.num}>{a.length}</td>
                        {STATUSES.map((s) => <td key={`m${s}`} className={styles.num}>{c[s]}</td>)}
                        <td className={`${styles.num} ${styles.pct}`}>{util(c, weight)}</td>
                        {STATUSES.map((s) => <td key={`y${s}`} className={styles.num}>{z[s]}</td>)}
                        <td className={`${styles.num} ${styles.pct}`}>{util(z, weight)}</td>
                        <td><div className={styles.mix}>{STATUSES.map((s) => <i key={s} className={styles[s]} style={{ flex: c[s] }} />)}</div></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div className={styles.section}>
          <div className={styles.sectionHead}><h2>Resource billability, year to date</h2><span className={styles.note}>Highest billable % first · hover a month for the projects</span></div>
          <div className={md.card}>
            <div className={md.tableScroll}>
              <table className={md.plainTable}>
                <thead>
                  <tr>
                    <th>Resource</th><th>Department</th><th>Client</th><th>Month status</th>
                    {STATUSES.map((s) => <th key={s} className={styles.num}>{s} months</th>)}
                    <th className={styles.num}>Billable %</th>
                  </tr>
                </thead>
                <tbody>
                  {report.isLoading && <tr><td colSpan={11} className={styles.muted}>Loading…</td></tr>}
                  {!report.isLoading && pageRows.length === 0 && <tr><td colSpan={11} className={styles.muted}>No resources match the filters.</td></tr>}
                  {pageRows.map(({ r, c, u }) => (
                    <tr key={r.employeeCode}>
                      <td><div className={styles.name}>{r.fullName}</div><div className={styles.muted}>{r.employeeCode}</div></td>
                      <td>{r.departmentName}</td>
                      <td>{r.clients.join(', ') || '—'}</td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        {r.months.slice(0, asOf + 1).map((x, i) => (
                          <Fragment key={i}>
                            <HoverTip tip={x
                              ? <><div><b>{MONTHS[i]}</b>: {LABEL[x.status]}</div>{x.projects.map((p) => <div key={p.projectName}>{p.projectName} ({p.accountName}) – {CLASS_LABEL[p.classification] ?? p.classification}</div>)}</>
                              : <><b>{MONTHS[i]}</b>: not in the app yet</>}>
                              <span className={`${styles.chip} ${x ? styles[x.status] : styles.blank}`}>{x?.status ?? '–'}</span>
                            </HoverTip>
                          </Fragment>
                        ))}
                      </td>
                      {STATUSES.map((s) => <td key={s} className={styles.num}>{c[s]}</td>)}
                      <td className={`${styles.num} ${styles.pct}`}>{u < 0 ? '–' : `${Math.round(u * 100)}%`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className={styles.pager}>
              <span>{ranked.length === 0 ? '0 records' : `${(current - 1) * PAGE_SIZE + 1}–${Math.min(current * PAGE_SIZE, ranked.length)} of ${ranked.length} records`}</span>
              <div className={styles.pagerBtns}>
                <button className={styles.pageBtn} onClick={() => setPage(current - 1)} disabled={current === 1} aria-label="Previous page">‹</button>
                {Array.from({ length: pages }, (_, i) => i + 1).map((p) => (
                  <button key={p} className={styles.pageBtn} aria-current={p === current ? 'page' : undefined} onClick={() => setPage(p)}>{p}</button>
                ))}
                <button className={styles.pageBtn} onClick={() => setPage(current + 1)} disabled={current === pages} aria-label="Next page">›</button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
