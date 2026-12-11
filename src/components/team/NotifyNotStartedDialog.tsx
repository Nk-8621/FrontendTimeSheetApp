import { useEffect, useState } from 'react';
import type { TeamComplianceRowDto } from '../../api/types';
import styles from './NotifyNotStartedDialog.module.css';
import { fmtNotified, type LastNotifiedDto } from '../../api/team';

interface Props {
  weekLabel: string;
  people: TeamComplianceRowDto[];
  isSending: boolean;
  /** SELECT (Dec 2026): called with only the ticked employees' codes. */
  onConfirm: (employeeCodes: string[]) => void;
  onCancel: () => void;
  /** NOTIFY DRAFT (Dec 2026): which status the email is about. Default "Not Started". */
  statusLabel?: string;
  /** LAST NOTIFIED (Dec 2026): last Notify for this week. */
  lastNotified?: LastNotifiedDto;
}

/** NOTIFY NOT STARTED (Dec 2026): confirmation box listing everyone who will
 * get the email, before the admin sends it. */
export function NotifyNotStartedDialog({ weekLabel, people, isSending, onConfirm, onCancel, statusLabel = 'Not Started', lastNotified }: Props) {
  // SELECT (Dec 2026): everyone is ticked to start with; untick anyone who
  // should not get the email. Only ticked people are emailed.
  const [selected, setSelected] = useState<Set<string>>(() => new Set(people.map((p) => p.employeeCode)));
  const allTicked = selected.size === people.length;
  const toggle = (code: string) => setSelected((s) => {
    const next = new Set(s);
    if (next.has(code)) next.delete(code); else next.add(code);
    return next;
  });
  const toggleAll = () => setSelected(allTicked ? new Set() : new Set(people.map((p) => p.employeeCode)));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !isSending) { e.preventDefault(); e.stopPropagation(); onCancel(); } };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [onCancel, isSending]);

  return (
    <div className={styles.overlay} onClick={() => !isSending && onCancel()}>
      <div className={styles.box} role="dialog" aria-modal="true" aria-labelledby="notifyTitle" onClick={(e) => e.stopPropagation()}>
        <div className={styles.head}>
          <div className={styles.icon} aria-hidden="true">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3.5 6.5 8.5 6.5 8.5-6.5" />
            </svg>
          </div>
          <div>
            <h3 id="notifyTitle" className={styles.title}>Notify {statusLabel} employees</h3>
            <p className={styles.message}>
              Tick the employees who should get an email that their timesheet for <b>{weekLabel}</b> is <b>{statusLabel}</b>{statusLabel === 'Draft' ? ' and not submitted' : ''}.
              {' '}<b>{selected.size}</b> of {people.length} selected.
            </p>
            {lastNotified?.lastSentAt && <div className={styles.lastLine}>Last notified for this week: <b>{fmtNotified(lastNotified.lastSentAt)}</b> · {lastNotified.lastCount} {lastNotified.lastCount === 1 ? 'person' : 'people'}</div>}
          </div>
        </div>

        <div className={styles.list}>
          <label className={`${styles.item} ${styles.listHead}`}>
            <input
              type="checkbox"
              checked={allTicked}
              ref={(el) => { if (el) el.indeterminate = selected.size > 0 && !allTicked; }}
              onChange={toggleAll}
              aria-label="Select all"
            />
            <span>Employee</span><span>Code</span><span>Department</span>
          </label>
          {people.map((p) => (
            <label key={p.employeeCode} className={`${styles.item} ${selected.has(p.employeeCode) ? '' : styles.unticked}`}>
              <input type="checkbox" checked={selected.has(p.employeeCode)} onChange={() => toggle(p.employeeCode)} aria-label={`Select ${p.fullName}`} />
              <span className={styles.name}>{p.fullName}</span>
              <span className={styles.muted}>{p.employeeCode}</span>
              <span className={styles.muted}>{p.departmentName}</span>
            </label>
          ))}
        </div>

        <div className={styles.buttons}>
          <button type="button" className={styles.btn} onClick={onCancel} disabled={isSending} autoFocus>Cancel</button>
          <button
            type="button"
            className={`${styles.btn} ${styles.primary}`}
            onClick={() => onConfirm(people.filter((p) => selected.has(p.employeeCode)).map((p) => p.employeeCode))}
            disabled={isSending || selected.size === 0}
          >
            {isSending ? 'Sending…' : `Send email to ${selected.size}`}
          </button>
        </div>
      </div>
    </div>
  );
}
