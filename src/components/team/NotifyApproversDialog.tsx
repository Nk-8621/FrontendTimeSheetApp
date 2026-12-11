import { useEffect, useState } from 'react';
import { fmtNotified, type LastNotifiedDto, type PendingLevel1ApproverDto } from '../../api/team';
import styles from './NotifyNotStartedDialog.module.css';

interface Props {
  weekLabel: string;
  /** null while the list is loading. */
  approvers: PendingLevel1ApproverDto[] | null;
  isSending: boolean;
  onConfirm: (approverCodes: string[]) => void;
  onCancel: () => void;
  /** LAST NOTIFIED (Dec 2026). */
  lastNotified?: LastNotifiedDto;
}

/** NOTIFY LEVEL 1 APPROVERS (Dec 2026): one line per Level 1 approver with how
 * many timesheets are Pending L1 for them; ticked approvers get one email each. */
export function NotifyApproversDialog({ weekLabel, approvers, isSending, onConfirm, onCancel, lastNotified }: Props) {
  const offered = (approvers ?? []).filter((a) => !a.excludedFromNotify);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  // Everyone ticked once the list has loaded.
  useEffect(() => { setSelected(new Set(offered.map((a) => a.approverCode))); }, [approvers]);

  const allTicked = offered.length > 0 && selected.size === offered.length;
  const toggle = (code: string) => setSelected((s) => {
    const next = new Set(s);
    if (next.has(code)) next.delete(code); else next.add(code);
    return next;
  });
  const toggleAll = () => setSelected(allTicked ? new Set() : new Set(offered.map((a) => a.approverCode)));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !isSending) { e.preventDefault(); e.stopPropagation(); onCancel(); } };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [onCancel, isSending]);

  return (
    <div className={styles.overlay} onClick={() => !isSending && onCancel()}>
      <div className={styles.box} role="dialog" aria-modal="true" aria-labelledby="notifyApproversTitle" onClick={(e) => e.stopPropagation()}>
        <div className={styles.head}>
          <div className={styles.icon} aria-hidden="true">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3.5 6.5 8.5 6.5 8.5-6.5" />
            </svg>
          </div>
          <div>
            <h3 id="notifyApproversTitle" className={styles.title}>Notify Level 1 approvers</h3>
            <p className={styles.message}>
              Tick the Level 1 approvers who should get an email about timesheets waiting for their approval for <b>{weekLabel}</b>.
              {approvers && <>{' '}<b>{selected.size}</b> of {offered.length} selected.</>}
            </p>
            {lastNotified?.lastSentAt && <div className={styles.lastLine}>Last notified for this week: <b>{fmtNotified(lastNotified.lastSentAt)}</b> · {lastNotified.lastCount} {lastNotified.lastCount === 1 ? 'approver' : 'approvers'}</div>}
          </div>
        </div>
        <div className={styles.list}>
          <label className={`${styles.item} ${styles.approverItem} ${styles.listHead}`}>
            <input
              type="checkbox"
              checked={allTicked}
              ref={(el) => { if (el) el.indeterminate = selected.size > 0 && !allTicked; }}
              onChange={toggleAll}
              disabled={offered.length === 0}
              aria-label="Select all"
            />
            <span>Level 1 approver</span><span>Pending</span><span>Department</span>
          </label>
          {approvers === null && <div className={styles.listNote}>Loading…</div>}
          {approvers !== null && offered.length === 0 && <div className={styles.listNote}>No timesheets are waiting for Level 1 approval this week.</div>}
          {offered.map((a) => (
            <label key={a.approverCode} className={`${styles.item} ${styles.approverItem} ${selected.has(a.approverCode) ? '' : styles.unticked}`} title={a.employees.map((e) => e.fullName).join(', ')}>
              <input type="checkbox" checked={selected.has(a.approverCode)} onChange={() => toggle(a.approverCode)} aria-label={`Select ${a.approverName}`} />
              <span className={styles.name}>{a.approverName}</span>
              <span><span className={styles.countPill}>{a.employees.length}</span> timesheet{a.employees.length === 1 ? '' : 's'}</span>
              <span className={styles.muted}>{a.departmentName}</span>
            </label>
          ))}
        </div>
        <div className={styles.buttons}>
          <button type="button" className={styles.btn} onClick={onCancel} disabled={isSending} autoFocus>Cancel</button>
          <button
            type="button"
            className={`${styles.btn} ${styles.primary}`}
            onClick={() => onConfirm(offered.filter((a) => selected.has(a.approverCode)).map((a) => a.approverCode))}
            disabled={isSending || selected.size === 0}
          >
            {isSending ? 'Sending…' : `Send email to ${selected.size}`}
          </button>
        </div>
      </div>
    </div>
  );
}
