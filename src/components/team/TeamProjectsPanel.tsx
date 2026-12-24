import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { teamAllocationsApi, type TeamAllocationUpdateItem } from '../../api/teamAllocations';
import { ApiError } from '../../api/httpClient';
import { useUI } from '../ui/UIProvider';
import controls from '../../styles/controls.module.css';
import styles from './TeamProjectsPanel.module.css';

/** LEAD BILLING-TYPE CHANGE (Dec 2026): Team Compliance > Projects. A lead (or
 * admin) changes the billing type of an employee's EXISTING project allocations.
 * Adding / removing projects stays in Master Data (admins). */
const TYPES = [
  { value: 'Billable', label: 'Billable', code: 'B', categories: ['AMS', 'T&M', 'FB', 'Hourly'] },
  { value: 'PartialBillable', label: 'Partial billable', code: 'PB', categories: ['Hourly'] },
  { value: 'NonBillable', label: 'Non-billable', code: 'NB', categories: ['OH', 'Shadow'] },
];
/** HOURLY / SHADOW (Dec 2026): 'Shadow' is saved short (10-character column) and shown in full. */
const categoryLabel = (c: string) => (c === 'Shadow' ? 'Shadow Resource' : c);
const typeOf = (v: string) => TYPES.find((t) => t.value === v) ?? TYPES[0];
const text = (c: string, cat: string | null) => `${typeOf(c).label}${cat ? ` · ${categoryLabel(cat)}` : ''}`;
const when = (iso: string) => new Date(iso.endsWith('Z') ? iso : `${iso}Z`).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

export function TeamProjectsPanel({ employeeCode, onDone }: { employeeCode: string; onDone: () => void }) {
  const { toast } = useUI();
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ['team-allocations', employeeCode], queryFn: () => teamAllocationsApi.get(employeeCode) });
  const [edits, setEdits] = useState<Record<number, { classification: string; billingCategory: string | null }>>({});
  const [reason, setReason] = useState('');

  const rows = useMemo(() => (query.data?.allocations ?? []).map((a) => {
    const e = edits[a.projectId];
    const classification = e?.classification ?? a.classification;
    const billingCategory = e ? e.billingCategory : a.billingCategory;
    return { a, classification, billingCategory, changed: classification !== a.classification || billingCategory !== a.billingCategory };
  }), [query.data, edits]);
  const changes: TeamAllocationUpdateItem[] = rows.filter((r) => r.changed).map((r) => ({ projectId: r.a.projectId, classification: r.classification, billingCategory: r.billingCategory }));
  // OH for Non-billable is optional (Dec 2026); only Billable needs a category.
  const missingCategory = rows.some((r) => r.changed && r.classification === 'Billable' && !r.billingCategory);

  const save = useMutation({
    mutationFn: () => teamAllocationsApi.update(employeeCode, changes, reason.trim() || null),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['team-allocations', employeeCode] });
      toast(res.changed === 0 ? 'Nothing changed.' : `Billing type updated for ${res.changed} project${res.changed === 1 ? '' : 's'}.`, 'ok');
      onDone();
    },
    onError: (err) => toast(err instanceof ApiError ? err.message : 'Could not save the change.', 'bad'),
  });

  function setType(projectId: number, classification: string) {
    // Only Billable needs a category; the others start with none (all their categories are optional).
    setEdits((s) => ({ ...s, [projectId]: { classification, billingCategory: null } }));
  }
  function setCategory(projectId: number, classification: string, billingCategory: string) {
    setEdits((s) => ({ ...s, [projectId]: { classification, billingCategory: billingCategory || null } }));
  }

  if (query.isLoading) return <div className={styles.empty}>Loading projects…</div>;
  if (query.isError) return <div className={styles.empty}>{query.error instanceof ApiError ? query.error.message : 'Could not load the projects.'}</div>;
  const data = query.data!;

  return (
    <div className={styles.panel}>
      <div className={styles.note}>
        Change the <b>billing type</b> of this team member's projects. It applies from now: new and edited timesheet lines,
        Resource Utilisation and Reports use the new type. Submitted and approved weeks don't change. Adding or removing
        projects is done by an admin in Master Data.
      </div>

      {rows.length === 0 && <div className={styles.empty}>No projects allocated yet - an admin allocates projects in Master Data.</div>}
      {rows.map(({ a, classification, billingCategory, changed }) => {
        const cats = typeOf(classification).categories;
        return (
          <div key={a.projectId} className={`${styles.proj} ${changed ? styles.changed : ''}`}>
            <div><div className={styles.pn}>{a.projectName}</div><div className={styles.pa}>{a.accountName} · {a.projectCode}</div></div>
            <select className={controls.select} aria-label={`Billing type for ${a.projectName}`} value={classification} onChange={(e) => setType(a.projectId, e.target.value)}>
              {TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
            </select>
            <select className={controls.select} aria-label={`Billing category for ${a.projectName}`} value={billingCategory ?? ''} disabled={cats.length === 0}
              onChange={(e) => setCategory(a.projectId, classification, e.target.value)}>
              {cats.length === 0 ? <option value="">—</option> : <>{classification !== 'Billable' ? <option value="">None</option> : !billingCategory && <option value="">Pick…</option>}{cats.map((c) => <option key={c} value={c}>{categoryLabel(c)}</option>)}</>}
            </select>
            {changed && <div className={styles.was}>Was: {text(a.classification, a.billingCategory)}</div>}
          </div>
        );
      })}

      {rows.length > 0 && (
        <div>
          <label className={styles.label} htmlFor="allocReason">Reason (optional)</label>
          <textarea id="allocReason" className={controls.textarea} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. Client confirmed billing from this week" />
        </div>
      )}

      <div className={styles.buttons}>
        <button type="button" className={controls.btn} onClick={onDone} disabled={save.isPending}>Cancel</button>
        <button type="button" className={`${controls.btn} ${controls.pri}`} onClick={() => save.mutate()}
          disabled={save.isPending || changes.length === 0 || missingCategory}
          title={missingCategory ? 'Pick a billing category for each changed project' : undefined}>
          {save.isPending ? 'Saving…' : `Save changes${changes.length ? ` (${changes.length})` : ''}`}
        </button>
      </div>

      {data.recentChanges.length > 0 && (
        <div className={styles.hist}>
          <h4>Recent changes</h4>
          {data.recentChanges.map((c, i) => (
            <div key={i} className={styles.hrow}>
              {c.projectName}: <span className={`${styles.tag} ${styles[typeOf(c.oldClassification).code]}`}>{typeOf(c.oldClassification).code}</span>
              {' → '}<span className={`${styles.tag} ${styles[typeOf(c.newClassification).code]}`}>{typeOf(c.newClassification).code}</span>
              <small>{c.changedByName} · {when(c.changedAt)}{c.reason ? ` · "${c.reason}"` : ''}</small>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
