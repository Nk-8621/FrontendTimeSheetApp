import { http } from './httpClient';
import type { TeamComplianceRowDto } from './types';

/** NOTIFY NOT STARTED (Dec 2026). Item status: Sent, Failed, NoEmail,
 * NotInTestGroup, NoLongerNotStarted. */
export interface NotStartedNotifyResultDto {
  weekStart: string;
  sentCount: number;
  items: { employeeCode: string; fullName: string; email: string; status: string; error?: string | null }[];
}

/** NOTIFY LEVEL 1 APPROVERS (Dec 2026): an approver and the timesheets Pending L1 for them. */
export interface PendingLevel1ApproverDto {
  approverCode: string;
  approverName: string;
  departmentName: string;
  excludedFromNotify: boolean;
  employees: { employeeCode: string; fullName: string; totalHours: number }[];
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
  /** NOTIFY DRAFT (Dec 2026): emails the listed people whose timesheet is still Draft. */
  notifyDraft: (weekStart: string, employeeCodes: string[]) =>
    http.post<NotStartedNotifyResultDto>(`/api/timesheet-reminders/draft?weekStart=${weekStart}`, { employeeCodes }),
  /** NOTIFY LEVEL 1 APPROVERS (Dec 2026). */
  getPendingLevel1: (weekStart: string) =>
    http.get<PendingLevel1ApproverDto[]>(`/api/timesheet-reminders/pending-level1?weekStart=${weekStart}`),
  notifyLevel1Approvers: (weekStart: string, approverCodes: string[]) =>
    http.post<NotStartedNotifyResultDto>(`/api/timesheet-reminders/level1-approvers?weekStart=${weekStart}`, { approverCodes }),
};
