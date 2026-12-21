import { useState } from 'react';
import { timesheetApi } from '../../api/timesheet';
import { ApiError } from '../../api/httpClient';
import { useUI } from '../ui/UIProvider';
import { useSession } from '../../session/SessionContext';
import { weekLabel } from '../../lib/dates';
import { canUseExcel } from './excelAccess';
import controls from '../../styles/controls.module.css';

interface DownloadWeekButtonProps {
  employeeCode: string;
  weekStart: string;
}

/** MY TIMESHEET DOWNLOAD (Dec 2026): downloads the selected week as an Excel
 * file (Client, Project, Task name, Billable type, Mon..Sun hours) after an
 * OK / Cancel check. Shown only to admins and the Excel testers
 * (excelAccess.ts) for now; everyone else doesn't see the button. */
export function DownloadWeekButton({ employeeCode, weekStart }: DownloadWeekButtonProps) {
  const { toast, confirm } = useUI();
  const { isAdmin, employeeCode: sessionCode } = useSession();
  const [isDownloading, setIsDownloading] = useState(false);

  if (!canUseExcel(sessionCode, isAdmin)) return null;

  async function handleClick() {
    const ok = await confirm({
      title: 'Download timesheet',
      message: `You are downloading the timesheet for the week ${weekLabel(weekStart)}.`,
      confirmLabel: 'OK',
    });
    if (!ok) return;

    setIsDownloading(true);
    try {
      const blob = await timesheetApi.downloadWeekExcel(employeeCode, weekStart);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `Timesheet_${employeeCode.trim().toUpperCase()}_${weekStart}.xlsx`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Could not download the timesheet', 'bad');
    } finally {
      setIsDownloading(false);
    }
  }

  return (
    <button
      type="button"
      className={`${controls.btn} ${controls.sm}`}
      disabled={isDownloading}
      onClick={handleClick}
      title="Download this week's timesheet as an Excel file"
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
        <polyline points="7 10 12 15 17 10" />
        <line x1="12" y1="15" x2="12" y2="3" />
      </svg>
      {isDownloading ? 'Downloading...' : 'Download'}
    </button>
  );
}
