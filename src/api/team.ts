import { http } from './httpClient';
import type { TeamComplianceRowDto } from './types';

/** NOTIFY NOT STARTED (Dec 2026). Item status: Sent, Failed, NoEmail,
 * NotInTestGroup, NoLongerNotStarted. */
export interface NotStartedNotifyResultDto {
  weekStart: string;
  sentCount: number;
  items: { employeeCode: string; fullName: string; email: string; status: string; error?: string | null }[];
}

export const teamApi = {
  getCompliance: (weekStart: string) =>
    http.get<TeamComplianceRowDto[]>(`/api/team/compliance?weekStart=${weekStart}`),
  getComplianceAll: (weekStart: string) =>
    http.get<TeamComplianceRowDto[]>(`/api/team/compliance/all?weekStart=${weekStart}`),
  /** NOTIFY NOT STARTED (Dec 2026): admin's "Notify" button - emails the listed
   * people whose timesheet for the week is Not Started. */
  notifyNotStarted: (weekStart: string, employeeCodes: string[]) =>
    http.post<NotStartedNotifyResultDto>(`/api/timesheet-reminders/not-started?weekStart=${weekStart}`, { employeeCodes }),
};