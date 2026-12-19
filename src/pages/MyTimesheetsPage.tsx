import { Link } from 'react-router-dom';
import { PageHeader } from '../components/layout/PageHeader';
import { Banner } from '../components/timesheet/Banner';
import { StatusPill } from '../components/ui/StatusPill';
import { useSession } from '../session/SessionContext';
import { useTimesheetHistory } from '../hooks/api/useTimesheet';
import { dayMonth, addDays } from '../lib/dates';
import styles from '../components/approvals/ApprovalQueue.module.css';

export function MyTimesheetsPage() {
  const { employeeCode } = useSession();
  const { data: weeks, isError } = useTimesheetHistory(employeeCode);

  return (
    <>
      <PageHeader title="All Timesheets" subtitle="Every week you have logged, with its approval status." />
      <div className="page-content">
        {isError && <Banner kind="reject">Couldn't load your history — check that the backend API is reachable.</Banner>}

        {weeks && (
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Week</th>
                <th>Status</th>
                <th style={{ textAlign: 'right' }}>Total</th>
                <th style={{ textAlign: 'right' }}>Billable</th>
                <th style={{ textAlign: 'right' }}>Partial billable</th>
                <th style={{ textAlign: 'right' }}>Non-billable</th>
                <th style={{ textAlign: 'right' }}>Leaves</th>
                <th style={{ textAlign: 'right' }}>Submitted On</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {weeks.length === 0 ? (
                <tr>
                  <td colSpan={9}>
                    <div className={styles.empty}>No timesheet history yet — log some hours on My Timesheet to get started.</div>
                  </td>
                </tr>
              ) : (
                weeks.map((w) => (
                  <tr key={w.weekStartDate}>
                    <td className="num">{dayMonth(w.weekStartDate)} – {dayMonth(addDays(w.weekStartDate, 6))}</td>
                    <td><StatusPill status={w.status} /></td>
                    <td className="num" style={{ textAlign: 'right' }}>{w.totalHours.toFixed(1)} h</td>
                    <td className="num" style={{ textAlign: 'right' }}>{w.billableHours.toFixed(1)} h</td>
                    <td className="num" style={{ textAlign: 'right' }}>{w.partialBillableHours.toFixed(1)} h</td>
                    <td className="num" style={{ textAlign: 'right' }}>{(w.nonBillableHours ?? Math.max(0, w.totalHours - w.billableHours - w.partialBillableHours)).toFixed(1)} h</td>
                    {/* Leave days that week (half day = 0.5), or "–" when none. */}
                    <td className="num" style={{ textAlign: 'right' }}>{w.leaveDays ? `${w.leaveDays} ${w.leaveDays === 1 ? 'day' : 'days'}` : '–'}</td>
                    <td className="num" style={{ textAlign: 'right', color: 'var(--slate)' }}>
                      {w.submittedAt ? new Date(w.submittedAt).toLocaleDateString() : '—'}
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <Link to={`/?week=${w.weekStartDate}`} className="num" style={{ color: 'var(--link)', fontWeight: 600, fontSize: 'var(--fs-sm)' }}>
                        View →
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
