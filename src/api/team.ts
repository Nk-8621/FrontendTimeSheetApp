import { http, ApiError } from './httpClient';
import { getAuthHeaders } from './authBridge';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? '';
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

/** LAST NOTIFIED (Dec 2026). kind: NotStarted, Draft or Level1. */
export type NotifyKind = 'NotStarted' | 'Draft' | 'Level1';
export interface LastNotifiedDto {
  lastSentAt: string | null;
  lastCount: number;
  people: { employeeCode: string; lastSentAt: string }[];
}

/** "10 Dec 2026, 4:12 PM" in the viewer's local time (the server sends UTC). */
export const fmtNotified = (iso: string, withYear = true) =>
  new Date(/Z|[+-]\d\d:\d\d$/.test(iso) ? iso : `${iso}Z`).toLocaleString('en-GB', { day: '2-digit', month: 'short', ...(withYear ? { year: 'numeric' } : {}), hour: 'numeric', minute: '2-digit', hour12: true });

export const teamApi = {
  getCompliance: (weekStart: string) =>
    http.get<TeamComplianceRowDto[]>(`/api/team/compliance?weekStart=${weekStart}`),
  getComplianceAll: (weekStart: string) =>
    http.get<TeamComplianceRowDto[]>(`/api/team/compliance/all?weekStart=${weekStart}`),
  /** CLIENT LOCATION (Dec 2026): people at a client location in the same scope (not in Team Compliance). */
  getClientLocationCount: () => http.get<number>('/api/team/client-location-count'),
  /** PEOPLE BY BILLING (Dec 2026): allocation billing type per person for a month (1-12), caller's team only. */
  getBillingStatus: (year: number, month: number) =>
    http.get<{ employeeCode: string; status: string | null }[]>(`/api/team/billing-status?year=${year}&month=${month}`),
  /** TEAM COMPLIANCE DOWNLOAD (Dec 2026): the week as Excel (Summary + Task details). */
  async downloadComplianceExcel(weekStart: string, manager?: string): Promise<Blob> {
    const authHeaders = await getAuthHeaders();
    const params = new URLSearchParams({ weekStart });
    if (manager) params.set('manager', manager);
    const response = await fetch(`${API_BASE_URL}/api/team/compliance/export?${params.toString()}`, { method: 'GET', headers: { ...authHeaders } });
    if (!response.ok) {
      const errorBody = await response.json().catch(() => null);
      throw new ApiError(response.status, errorBody?.title ?? 'Could not download the file.');
    }
    return response.blob();
  },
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
  /** LAST NOTIFIED (Dec 2026). */
  getLastNotified: (weekStart: string, kind: NotifyKind) =>
    http.get<LastNotifiedDto>(`/api/timesheet-reminders/last-notified?weekStart=${weekStart}&kind=${kind}`),
};
