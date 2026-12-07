import { useEffect } from 'react';
import type { TeamComplianceRowDto } from '../../api/types';
import styles from './NotifyNotStartedDialog.module.css';

interface Props {
  weekLabel: string;
  people: TeamComplianceRowDto[];
  isSending: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/** NOTIFY NOT STARTED (Dec 2026): confirmation box listing everyone who will
 * get the email, before the admin sends it. */
export function NotifyNotStartedDialog({ weekLabel, people, isSending, onConfirm, onCancel }: Props) {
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
            <h3 id="notifyTitle" className={styles.title}>Notify Not Started employees</h3>
            <p className={styles.message}>
              The following <b>{people.length}</b> employee{people.length === 1 ? '' : 's'} will get an email that their timesheet
              for <b>{weekLabel}</b> is <b>Not Started</b>.
            </p>
          </div>
        </div>

        <div className={styles.list}>
          <div className={`${styles.item} ${styles.listHead}`}><span>Employee</span><span>Code</span><span>Department</span></div>
          {people.map((p) => (
            <div key={p.employeeCode} className={styles.item}>
              <span className={styles.name}>{p.fullName}</span>
              <span className={styles.muted}>{p.employeeCode}</span>
              <span className={styles.muted}>{p.departmentName}</span>
            </div>
          ))}
        </div>

        <div className={styles.buttons}>
          <button type="button" className={styles.btn} onClick={onCancel} disabled={isSending} autoFocus>Cancel</button>
          <button type="button" className={`${styles.btn} ${styles.primary}`} onClick={onConfirm} disabled={isSending}>
            {isSending ? 'Sending…' : `Send email to ${people.length}`}
          </button>
        </div>
      </div>
    </div>
  );
}
