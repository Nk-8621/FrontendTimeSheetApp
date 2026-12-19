import { useEffect, useState } from 'react';
import { ReturnDetails } from '../ui/ReturnDetails';
import type { ApprovalQueueItemDto } from '../../api/types';
import { useApprovalMutations } from '../../hooks/api/useApprovals';
import { useUI } from '../ui/UIProvider';
import { ApiError } from '../../api/httpClient';
import { dayMonth, addDays } from '../../lib/dates';
import { ApproveDrawer } from './ApproveDrawer';
import { RejectDrawer } from './RejectDrawer';
import controls from '../../styles/controls.module.css';
import styles from './ApprovalQueue.module.css';
import { WeekDetailTable } from '../timesheet/WeekDetailTable';
import { splitReturnReason } from '../../lib/returnReason';
import { billableSplitLabel } from '../../lib/billableSplit';


function initialsOf(name: string) {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase();
}

interface ApprovalQueueItemProps {
  item: ApprovalQueueItemDto;
  level2: boolean;
  /** "Returned by Level 2" tab: show the week without Approve / Return buttons. */
  readOnly?: boolean;
}

export function ApprovalQueueItem({ item, level2, readOnly = false }: ApprovalQueueItemProps) {
  const [open, setOpen] = useState(false);
  const mutations = useApprovalMutations(item.employeeCode, item.weekStartDate);
  const { openDrawer, closeDrawer, toast } = useUI();

  function showError(err: unknown, fallback: string) {
    toast(err instanceof ApiError ? err.message : fallback, 'bad');
  }

  function handleApprove() {
    openDrawer({
      title: 'Approve timesheet',
      body: (
        <ApproveDrawer
          onCancel={closeDrawer}
          onConfirm={(comment) => {
            const mutation = level2 ? mutations.approveLevel2 : mutations.approveLevel1;
            mutation.mutate(comment || undefined, {
              onSuccess: () => { closeDrawer(); toast(`${item.fullName} approved at Level ${level2 ? 2 : 1}`, 'ok'); },
              onError: (err) => showError(err, 'Could not approve this week'),
            });
          }}
        />
      ),
    });
  }

  function handleReject() {
    openDrawer({
      title: 'Return Timesheet',
      body: (
        <RejectDrawer
          employeeName={item.fullName}
          onCancel={closeDrawer}
          onConfirm={(reason) => {
            mutations.reject.mutate(reason, {
              onSuccess: () => { closeDrawer(); toast(`Returned to ${item.fullName}`, 'bad'); },
              onError: (err) => showError(err, 'Could not return this week'),
            });
          }}
        />
      ),
    });
  }

  // Esc collapses this expanded card (after any drawer / calendar on top has
  // handled it). Only one card collapses per key press.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      e.preventDefault();
      setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  const returned = splitReturnReason(item.returnReason);
  const isBusy = mutations.approveLevel1.isPending || mutations.approveLevel2.isPending || mutations.reject.isPending;

  return (
    <div className={`${styles.qRow} ${readOnly ? styles.returned : item.flags.length ? styles.flag : styles.clean} ${open ? styles.open : ''}`}>
      <div className={styles.qHd} onClick={() => setOpen((o) => !o)}>
        {/* A real button so keyboard/screen-reader users can expand the row too.
            No onClick of its own: its click (mouse or Enter/Space) bubbles up
            to the row's handler above, so the row toggles exactly once. */}
        <button
          type="button"
          className={styles.caret}
          style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', color: 'inherit', font: 'inherit' }}
          aria-expanded={open}
          aria-label={`${open ? 'Hide' : 'Show'} hours for ${item.fullName}, week of ${dayMonth(item.weekStartDate)}`}
        >
          ▶
        </button>
        <div className={styles.avatar}>{initialsOf(item.fullName)}</div>
        {/* FIXED COLUMNS (Dec 2026): every card uses the same column widths, so week,
            hours and billable split line up from one employee to the next. */}
        <div style={{ flex: '0 0 270px', minWidth: 0 }}>
          <div className={styles.name}>{item.fullName}</div>
          <div className={styles.mt}>{item.designation} · {item.departmentName}</div>
          {item.level2ApproverName && (
            <div className={styles.mt}>Level 2: <b>{item.level2ApproverName}</b></div>
          )}
        </div>
        <div style={{ flex: '0 0 150px' }}>
          <div style={{ fontSize: 'var(--fs-sm)', fontWeight: 600 }}>{dayMonth(item.weekStartDate)} – {dayMonth(addDays(item.weekStartDate, 6))}</div>
          <div className={styles.mt}>Submitted {item.submittedAt ? new Date(item.submittedAt).toLocaleDateString() : '—'}</div>
        </div>
        <div style={{ flex: '0 0 120px' }}>
          <div className="num" style={{ fontSize: 'var(--fs-lg)', fontWeight: 600 }}>{item.totalHours.toFixed(1)} h</div>
          <div className={styles.mt}>{item.projectCount} project{item.projectCount !== 1 ? 's' : ''} · {item.lineCount} lines</div>
        </div>
        <div style={{ flex: '0 0 170px' }}>
          <div className={styles.bar}>
            <i style={{ width: `${item.totalHours ? (item.billableHours / item.totalHours) * 100 : 0}%`, background: 'var(--billable)', display: 'block', height: '100%' }} />
            <i style={{ width: `${item.totalHours ? (item.partialBillableHours / item.totalHours) * 100 : 0}%`, background: 'var(--partial)', display: 'block', height: '100%' }} />
            <i style={{ width: `${item.totalHours ? (item.nonBillableHours / item.totalHours) * 100 : 0}%`, background: 'var(--nonbill)', display: 'block', height: '100%' }} />
          </div>
          <div className={`${styles.mt} num`}>{billableSplitLabel(item.billableHours, item.partialBillableHours, item.nonBillableHours)}</div>
        </div>
        <div style={{ flex: 1 }} />
        {readOnly ? (
          <span className={styles.returnedTag}><i className={styles.tagDot} />Waiting for employee</span>
        ) : (
          <>
            <button className={`${controls.btn} ${controls.ok} ${controls.sm}`} disabled={isBusy} onClick={(e) => { e.stopPropagation(); handleApprove(); }}>
              Approve
            </button>
            <button className={`${controls.btn} ${controls.dgr} ${controls.sm}`} disabled={isBusy} onClick={(e) => { e.stopPropagation(); handleReject(); }} style={{ marginLeft: 6 }}>
              Return
            </button>
          </>
        )}
      </div>

      {readOnly && (
        <div className={styles.returnedRow}>
          <ReturnDetails
            title="Returned to employee"
            by={item.returnedByName ?? 'Level 2'}
            reason={returned.reason}
            comments={returned.comments}
          />
        </div>
      )}

      {item.flags.length > 0 && (
        <div className={styles.flagRow}>
          <b>Flags:</b>
          {item.flags.map((f) => <span key={f} className={styles.ft}>{f}</span>)}
        </div>
      )}

      <div className={styles.qBd}>
        {/* Same table Team Compliance uses (also shows the billing category) - one
            implementation instead of a copy that drifts. */}
        <WeekDetailTable item={item} />
      </div>
    </div>
  );
}
