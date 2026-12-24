import { Fragment, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { PageHeader } from '../components/layout/PageHeader';
import { Icon } from '../components/ui/Icon';
import { HoverTip } from '../components/masterdata/HoverTip';
import { resourceUtilisationApi, type UtilRowDto, type UtilStatus } from '../api/resourceUtilisation';
import { useSession } from '../session/SessionContext';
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
/** BILLABLE CATEGORY (Dec 2026): who sees the AMS / T&M / FB view - all admins, plus these employee codes. */
const BILLABLE_CATEGORY_VIEW = ['CBT1268'];
/** YEAR + MONTH (Dec 2026): data starts at go-live, so the year list starts at 2026. */
const FIRST_YEAR = 2026;
const ALL = -1; // month = ALL shows the whole year (person-months)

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
// BILLING TYPE FILTER (Dec 2026): each category is shown on its own (no combined
// Utilisation %). B / PB / NB / MX are a share of delivery headcount, OH / NA of all.
const share = (c: Counts, s: UtilStatus) => pct(c[s], s === 'OH' || s === 'NA' ? c.all : c.delivery);
const statusAt = (r: UtilRowDto, m: number) => r.months[m]?.status;

// TREND COLOURS (Dec 2026): clearer, colour-blind-checked colours for the trend chart only.
const TREND_CLS: Record<UtilStatus, string> = { B: styles.tB, PB: styles.tPB, NB: styles.tNB, MX: styles.tMX, OH: styles.tOH, NA: styles.tNA };

export function ResourceUtilisationPage() {
  const now = new Date();
  // YEAR + MONTH (Dec 2026): opens on the current year and month; month can be ALL.
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth());
  const [client, setClient] = useState('');
  const [dept, setDept] = useState('');
  const [type, setType] = useState<UtilStatus | ''>(''); // '' = all billing types
  // BILLABLE CATEGORY (Dec 2026): AMS / T&M / FB / Not set - only with Billing type = Billable or
  // Mixed, for all admins and the people in BILLABLE_CATEGORY_VIEW; everyone else sees the screen as before.
  const [category, setCategory] = useState('');
  const { employeeCode: viewerCode, isAdmin } = useSession();
  const categoryView = isAdmin || BILLABLE_CATEGORY_VIEW.includes(viewerCode.trim().toUpperCase());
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

  // Months in view: the selected month, or (ALL) every month of the year that has data
  // up to the current month (Dec for past years).
  const years = Array.from({ length: Math.max(1, now.getFullYear() - FIRST_YEAR + 1) }, (_, i) => FIRST_YEAR + i);
  const lastMonth = year === now.getFullYear() ? now.getMonth() : 11;
  const firstMonth = Math.min(lastMonth, Math.max(0, all.reduce((f, r) => { const i = r.months.findIndex((x) => x !== null); return i >= 0 && i < f ? i : f; }, 11)));
  const isAll = month === ALL;
  const sel = isAll ? Array.from({ length: lastMonth - firstMonth + 1 }, (_, i) => firstMonth + i) : [month];
  const periodLabel = isAll
    ? (firstMonth === lastMonth ? `${MONTHS[firstMonth]} ${year}` : `${MONTHS[firstMonth]}–${MONTHS[lastMonth]} ${year}`)
    : `${MONTHS[month]} ${year}`;
  // CATEGORY ON THE WHOLE PAGE (Dec 2026): with Billing type = Billable and a Billable category
  // picked (category view only), the Billable count on the cards, chart and Department view
  // counts only Billable person-months whose Billable projects include that category. Delivery
  // and all-headcount totals (the bases of the %) and every other status stay as they are.
  // MIXED TOO (Dec 2026): the same works with Billing type = Mixed (its Billable projects).
  const catStatus: UtilStatus | null = categoryView && (type === 'B' || type === 'MX') ? type : null;
  const catActive = !!catStatus && !!category;
  const monthHasCat = (r: UtilRowDto, i: number) =>
    (r.months[i]?.projects ?? []).some((p) => p.classification === 'Billable' && (p.billingCategory || 'Not set') === category);
  const countAt = (a: UtilRowDto[], months: number[]): Counts => {
    const c = count(a.flatMap((r) => months.map((i) => statusAt(r, i))));
    if (catActive && catStatus) c[catStatus] = a.reduce((n, r) => n + months.filter((i) => statusAt(r, i) === catStatus && monthHasCat(r, i)).length, 0);
    return c;
  };
  // "Billable · AMS" / "Mixed · AMS" while a category is picked; otherwise the usual label.
  const lbl = (s: UtilStatus) => (catActive && s === catStatus ? `${LABEL[s]} · ${category}` : LABEL[s]);
  const period = (a: UtilRowDto[]) => countAt(a, sel);
  // CLIENT LOCATION (Dec 2026): Billable people who sit at the client's office (their month's
  // source is "ClientLocation"). Shown on the Billable card; follows the filters and category.
  const atClient = (months: number[]) => rows.reduce((n, r) => n + months.filter((i) =>
    statusAt(r, i) === 'B' && r.months[i]?.source === 'ClientLocation' && (!catActive || catStatus !== 'B' || monthHasCat(r, i))).length, 0);
  const clientNote = (months: number[]) => { const n = atClient(months); return n > 0 ? `${n} at client location` : ''; };
  // Bottom line of a card: Billable = client location, others empty.
  const cardNote = (k: UtilStatus, months: number[]) => (k === 'B' ? clientNote(months) : '');
  const m = period(rows);
  const noStatus = isAll ? 0 : rows.length - m.all;
  // MONTH = ALL (Dec 2026): the earlier MTD + YTD view - MTD is the latest month,
  // YTD adds up the months from the first month with data (person-months).
  const mtd = (a: UtilRowDto[]) => countAt(a, [lastMonth]);
  const mtdAll = mtd(rows);
  const ytdFrom = MONTHS[firstMonth];
  const ytdLabel = firstMonth === lastMonth ? MONTHS[lastMonth] : `${ytdFrom}–${MONTHS[lastMonth]}`;
  // Statuses shown in the trend, Department view and Resource table (the cards always show all).
  const shown: UtilStatus[] = type ? [type] : STATUSES;

  // BILLABLE CATEGORY (Dec 2026): the category (AMS / T&M / FB) set on each Billable project
  // allocation. A person's Billable projects in the months in view that had the given status.
  const CATEGORIES = ['AMS', 'T&M', 'FB', 'Hourly', 'Not set']; // HOURLY (Dec 2026)
  const showCategory = !!catStatus;
  const cs: UtilStatus = catStatus ?? 'B';
  const billableProjects = (r: UtilRowDto, status: UtilStatus) =>
    sel.filter((i) => r.months[i]?.status === status)
      .flatMap((i) => r.months[i]?.projects ?? [])
      .filter((p) => p.classification === 'Billable')
      .map((p) => ({ cat: p.billingCategory || 'Not set', label: `${p.projectName} (${p.accountName})` }));
  // MIXED VIEW (Dec 2026): the Category column lists ALL of a Mixed person's projects -
  // Billable ones with their category, then PB and NB ones labelled by type.
  const TYPE_ORDER: Record<string, number> = { Billable: 0, PartialBillable: 1 };
  const projectLines = (r: UtilRowDto, status: UtilStatus) => [...new Set(
    sel.filter((i) => r.months[i]?.status === status)
      .flatMap((i) => r.months[i]?.projects ?? [])
      .filter((p) => status === 'MX' || p.classification === 'Billable')
      .sort((a, b) => (TYPE_ORDER[a.classification] ?? 2) - (TYPE_ORDER[b.classification] ?? 2))
      .map((p) => `${p.classification === 'Billable' ? (p.billingCategory || 'Not set') : p.classification === 'PartialBillable' ? 'PB' : 'NB'} – ${p.projectName} (${p.accountName})`))];
  const catsOf = (r: UtilRowDto, status: UtilStatus) => [...new Set(billableProjects(r, status).map((p) => p.cat))];
  // Summary line (Billable only): people counted once under each category they have.
  // Mixed people stay out of the table (as before) and are summed up here separately.
  const bRows = showCategory ? rows.filter((r) => sel.some((i) => r.months[i]?.status === 'B')) : [];
  const mxRows = showCategory ? rows.filter((r) => catsOf(r, 'MX').length > 0) : [];
  const catCount = (a: UtilRowDto[], status: UtilStatus, c: string) => a.filter((r) => catsOf(r, status).includes(c)).length;
  const noDetails = bRows.filter((r) => catsOf(r, 'B').length === 0).length;
  // Mixed view: every Mixed person in the period; those with no Billable project are counted apart.
  const mxAll = catStatus === 'MX' ? rows.filter((r) => sel.some((i) => r.months[i]?.status === 'MX')) : [];
  const mxNoBillable = mxAll.length - mxRows.length;

  // Resource table: highest billable % first, 20 per page.
  // Resource table: with a billing type picked, only people who had it in the period
  // (most months first); otherwise everyone, most billable first.
  const ORDER: UtilStatus[] = ['B', 'PB', 'MX', 'NB', 'OH', 'NA'];
  const ranked = rows
    .map((r) => ({ r, c: period([r]) }))
    .filter(({ c }) => !type || c[type] > 0)
    .filter(({ r }) => !showCategory || !category || catsOf(r, cs).includes(category))
    .sort((a, b) => {
      for (const s of type ? [type] : ORDER) if (b.c[s] !== a.c[s]) return b.c[s] - a.c[s];
      return a.r.fullName.localeCompare(b.r.fullName);
    });
  const pages = Math.max(1, Math.ceil(ranked.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  const pageRows = ranked.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);
  const resetPage = () => setPage(1);

  const CARD_TIP: Record<UtilStatus, string> = {
    B: 'All of their project allocations are Billable, or they work at a client location.',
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
          <div className={kpi.k}><span className={kpi.tile}><Icon name={icon} /></span>{lbl(k)}</div>
          {isAll ? (
            <>
              <div className={kpi.v}>{mtdAll[k]}<small> · {share(mtdAll, k)}</small></div>
              <div className={kpi.d}>YTD: {m[k]} person-months · {share(m, k)}{cardNote(k, [lastMonth]) ? ` · ${cardNote(k, [lastMonth])}` : ''}</div>
            </>
          ) : (
            <>
              <div className={kpi.v}>{m[k]}<small> · {share(m, k)}</small></div>
              <div className={kpi.d}>{cardNote(k, sel) || '\u00a0'}</div>
            </>
          )}
        </div>
      </HoverTip>
    );
  };

  return (
    <>
      <PageHeader title="Resource Utilisation" subtitle="Headcount by the billing type set on each person's project allocations." />
      <div className="page-content">
        <div className={styles.filters}>
          <label>Year
            <select className={controls.select} value={year} onChange={(e) => {
              const y = Number(e.target.value);
              setYear(y);
              // A future month of the current year has no data - fall back to the current month.
              if (y === now.getFullYear() && month > now.getMonth()) setMonth(now.getMonth());
              resetPage();
            }}>
              {years.map((y) => <option key={y} value={y}>{y}</option>)}
            </select>
          </label>
          <label>Month
            <select className={controls.select} value={month} onChange={(e) => { setMonth(Number(e.target.value)); resetPage(); }}>
              <option value={ALL}>All</option>
              {MONTHS.map((n, i) => <option key={n} value={i} disabled={i > lastMonth}>{n}</option>)}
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
          <label>Billing type
            <select className={controls.select} value={type} onChange={(e) => { setType(e.target.value as UtilStatus | ''); setCategory(''); resetPage(); }}>
              <option value="">All</option>
              {STATUSES.map((s) => <option key={s} value={s}>{LABEL[s]}</option>)}
            </select>
          </label>
          {showCategory && (
            <label>Billable category
              <select className={controls.select} value={category} onChange={(e) => { setCategory(e.target.value); resetPage(); }}>
                <option value="">All</option>
                {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
          )}
          <label className={styles.grow}>Search
            <input className={controls.textInput} type="search" value={search} onChange={(e) => { setSearch(e.target.value); resetPage(); }} placeholder="Name or employee code…" />
          </label>
        </div>
        <p className={styles.sub}>{rows.length} resources · {isAll ? <>MTD is <b>{MONTHS[lastMonth]} {year}</b>, YTD is <b>{ytdFrom} to {MONTHS[lastMonth]}</b> · <b>{mtdAll.NA}</b> not allocated to any project</> : <>showing <b>{periodLabel}</b> · <b>{m.NA}</b> not allocated to any project</>}{noStatus > 0 ? ` · ${noStatus} not in the app yet in ${MONTHS[month]}` : ''}.</p>

        <div className={kpi.kpis}>
          {card('B', styles.kB, 'checkCircle')}
          {card('PB', styles.kPB, 'halfCircle')}
          {card('NB', styles.kNB, 'minusCircle')}
          {card('MX', styles.kMX, 'grid')}
          {card('OH', styles.kOH, 'users')}
          {card('NA', styles.kNA, 'userX')}
        </div>

        <div className={styles.section}>
          {/* TREND (Dec 2026): All = stacked bar per month; one month = one column per
              billing type for that month. Trend-only colours (TREND_CLS) - other views unchanged. */}
          <div className={styles.sectionHead}>
            <h2>{isAll ? 'Monthly trend (headcount)' : `${MONTHS[month]} ${year} (headcount)`}</h2>
            <span className={styles.note}>Hover a bar for the Details</span>
          </div>
          <div className={`${md.card} ${styles.chartCard}`}>
            {isAll ? (
              <div className={styles.trend}>
                {MONTHS.map((n, i) => {
                  const full = countAt(rows, [i]);
                  // Only the picked billing type is drawn; the bar keeps the same scale.
                  const c = type ? { ...full, ...Object.fromEntries(STATUSES.filter((s) => s !== type).map((s) => [s, 0])) } as Counts : full;
                  const max = Math.max(rows.length, 1);
                  const tip = <>{shown.map((s) => <div key={s}>{lbl(s)}: <b>{c[s]}</b></div>)}</>;
                  return (
                    <div key={n} className={`${styles.trendCol} ${i > lastMonth ? styles.future : ''}`}>
                      <HoverTip tip={tip}>
                        <div className={styles.stack}>
                          {STATUSES.map((s) => {
                            const h = segHeight(c, s, max);
                            return <i key={s} className={TREND_CLS[s]} style={{ height: h }}>{c[s] > 0 ? c[s] : ''}</i>;
                          })}
                        </div>
                      </HoverTip>
                      {n}
                    </div>
                  );
                })}
              </div>
            ) : (() => {
              const c = countAt(rows, [month]);
              const top = Math.max(1, ...shown.map((s) => c[s]));
              // MIXED SPLIT (Dec 2026): Mixed people's project allocations that month, by type (%).
              const mixAlloc = rows.filter((r) => statusAt(r, month) === 'MX').flatMap((r) => r.months[month]?.projects ?? []);
              const mixSplit = mixAlloc.length === 0 ? null : ([['B', 'Billable'], ['PB', 'PartialBillable'], ['NB', 'NonBillable']] as const)
                .map(([k, cls]) => [k, pct(mixAlloc.filter((x) => x.classification === cls).length, mixAlloc.length)] as const);
              return (
                <div className={styles.cols}>
                  {shown.map((s) => (
                    <div key={s} className={styles.colItem}>
                      <HoverTip tip={<>{lbl(s)}: <b>{c[s]}</b> · {share(c, s)}{s === 'MX' && mixSplit && <>
                        <div style={{ marginTop: 4 }}>Their project allocations:</div>
                        {mixSplit.map(([k, v]) => <div key={k}>{k}: <b>{v}</b></div>)}
                      </>}</>}>
                        <div className={styles.colArea}>
                          <span className={styles.colVal}>{c[s]}</span>
                          <i className={TREND_CLS[s]} style={{ height: `${(c[s] / top) * 100}%` }} />
                        </div>
                      </HoverTip>
                      <span className={styles.colLabel}>{lbl(s)}</span>
                    </div>
                  ))}
                </div>
              );
            })()}
            {/* One month: each column is already labelled, so no legend. */}
            {isAll && <div className={styles.legend}>{shown.map((s) => <span key={s}><i className={TREND_CLS[s]} />{lbl(s)}</span>)}</div>}
          </div>
        </div>

        <div className={styles.section}>
          <div className={styles.sectionHead}><h2>Department view</h2><span className={styles.note}>{isAll ? `MTD = ${MONTHS[lastMonth]} · YTD = ${ytdLabel} (person-months)` : `${periodLabel} (headcount)`}</span></div>
          <div className={md.card}>
            <div className={md.tableScroll}>
              <table className={md.plainTable}>
                <thead>
                  {/* GROUPED HEADER (Dec 2026): the selected period as one heading over the status columns. */}
                  <tr>
                    <th rowSpan={2}>Department</th><th rowSpan={2} className={styles.num}>Headcount</th>
                    {isAll ? (
                      <>
                        <th colSpan={shown.length + (type ? 1 : 0)} className={`${styles.groupHead} ${styles.groupStart}`}>MTD <span className={styles.groupSub}>({MONTHS[lastMonth]})</span></th>
                        <th colSpan={shown.length + (type ? 1 : 0)} className={`${styles.groupHead} ${styles.groupStart}`}>YTD <span className={styles.groupSub}>({ytdLabel})</span></th>
                      </>
                    ) : (
                      <th colSpan={shown.length + (type ? 1 : 0)} className={`${styles.groupHead} ${styles.groupStart}`}>{periodLabel}</th>
                    )}
                    <th rowSpan={2} className={styles.groupStart}>Mix</th>
                  </tr>
                  <tr>
                    {shown.map((s, i) => <th key={`m${s}`} className={`${styles.num} ${i === 0 ? styles.groupStart : ''}`}>{type ? lbl(s) : s}</th>)}
                    {type && <th className={styles.num}>Share</th>}
                    {isAll && shown.map((s, i) => <th key={`y${s}`} className={`${styles.num} ${i === 0 ? styles.groupStart : ''}`}>{type ? lbl(s) : s}</th>)}
                    {isAll && type && <th className={styles.num}>Share</th>}
                  </tr>
                </thead>
                <tbody>
                  {[...new Set(rows.map((r) => r.departmentName))].sort().map((d) => {
                    const a = rows.filter((r) => r.departmentName === d);
                    // Month = All: c = MTD (latest month), z = YTD. One month: c = that month.
                    const c = isAll ? mtd(a) : period(a);
                    const z = period(a);
                    // With a billing type picked, only departments that have it are listed.
                    if (type && c[type] === 0 && (!isAll || z[type] === 0)) return null;
                    return (
                      <tr key={d}>
                        <td className={styles.name}>{d}</td><td className={styles.num}>{a.length}</td>
                        {shown.map((s, i) => <td key={`m${s}`} className={`${styles.num} ${i === 0 ? styles.groupStart : ''}`}>{c[s]}</td>)}
                        {type && <td className={`${styles.num} ${styles.pct}`}>{share(c, type)}</td>}
                        {isAll && shown.map((s, i) => <td key={`y${s}`} className={`${styles.num} ${i === 0 ? styles.groupStart : ''}`}>{z[s]}</td>)}
                        {isAll && type && <td className={`${styles.num} ${styles.pct}`}>{share(z, type)}</td>}
                        <td className={styles.groupStart}><div className={styles.mix}>
                          {shown.map((s) => <i key={s} className={styles[s]} style={{ flex: c[s] }} />)}
                          {type && <i className={styles.rest} style={{ flex: c.all - c[type] }} />}
                        </div></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div className={styles.section}>
          <div className={styles.sectionHead}><h2>Resource billability, {isAll ? `year to date (${ytdLabel} ${year})` : periodLabel}</h2><span className={styles.note}>{type ? `Only people who were ${lbl(type)} · most months first` : 'Most billable first'} · hover a month for the projects</span></div>
          {catStatus === 'MX' && (
            <p className={styles.sub}>
              <b>Mixed, {periodLabel}: {mxAll.length} people</b>
              {CATEGORIES.map((c) => <Fragment key={c}> · {c} {catCount(mxRows, 'MX', c)}</Fragment>)}
              {mxNoBillable > 0 && <> · {mxNoBillable} with no Billable project</>}
            </p>
          )}
          {catStatus === 'B' && (
            <p className={styles.sub}>
              <b>Billable, {periodLabel}: {bRows.length} people</b>
              {CATEGORIES.map((c) => <Fragment key={c}> · {c} {catCount(bRows, 'B', c)}</Fragment>)}
              {noDetails > 0 && <> · {noDetails} without project details (client location / HR sheet)</>}
              {mxRows.length > 0 && (
                <> · Mixed with Billable projects: {mxRows.length} ({CATEGORIES.filter((c) => catCount(mxRows, 'MX', c) > 0).map((c) => `${c} ${catCount(mxRows, 'MX', c)}`).join(' · ')})</>
              )}
            </p>
          )}
          <div className={md.card}>
            <div className={md.tableScroll}>
              <table className={md.plainTable}>
                <thead>
                  <tr>
                    <th>Resource</th><th>Department</th><th>Client</th><th>{isAll ? 'Monthly status' : 'Status'}</th>
                    {showCategory && <th>Category</th>}
                    {isAll && shown.map((s) => <th key={s} className={styles.num}>{s} months</th>)}
                  </tr>
                </thead>
                <tbody>
                  {report.isLoading && <tr><td colSpan={4 + (showCategory ? 1 : 0) + (isAll ? shown.length : 0)} className={styles.muted}>Loading…</td></tr>}
                  {!report.isLoading && pageRows.length === 0 && <tr><td colSpan={4 + (showCategory ? 1 : 0) + (isAll ? shown.length : 0)} className={styles.muted}>No resources match the filters.</td></tr>}
                  {pageRows.map(({ r, c }) => (
                    <tr key={r.employeeCode}>
                      <td><div className={styles.name}>{r.fullName}</div><div className={styles.muted}>{r.employeeCode}</div></td>
                      <td>{r.departmentName}</td>
                      <td>{r.clients.join(', ') || '—'}</td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        {(isAll ? Array.from({ length: lastMonth + 1 }, (_, i) => i) : sel).map((i) => [i, r.months[i]] as const).map(([i, x]) => (
                          <Fragment key={i}>
                            <HoverTip tip={x
                              ? <><div><b>{MONTHS[i]}</b>: {LABEL[x.status]}</div>{x.source === 'Excel' && <div>From the HR billing sheet (before go-live)</div>}{x.projects.map((p) => <div key={p.projectName}>{p.projectName} ({p.accountName}) – {CLASS_LABEL[p.classification] ?? p.classification}{categoryView && p.classification === 'Billable' && p.billingCategory ? ` · ${p.billingCategory}` : ''}</div>)}</>
                              : <><b>{MONTHS[i]}</b>: no status</>}>
                              <span className={`${styles.chip} ${x ? styles[x.status] : styles.blank}`}>{x?.status ?? '–'}</span>
                            </HoverTip>
                          </Fragment>
                        ))}
                      </td>
                      {showCategory && (
                        <td>
                          {projectLines(r, cs).map((t) => <div key={t}>{t}</div>)}
                          {projectLines(r, cs).length === 0 && <span className={styles.muted}>—</span>}
                        </td>
                      )}
                      {isAll && shown.map((s) => <td key={s} className={styles.num}>{c[s]}</td>)}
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
