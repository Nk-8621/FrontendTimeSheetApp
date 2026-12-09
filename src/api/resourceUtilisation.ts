import { http } from './httpClient';

/** RESOURCE UTILISATION (Dec 2026). B = Billable, PB = Partial billable,
 * NB = Non-billable, OH = Overhead (HR, Finance and sales departments). */
export type UtilStatus = 'B' | 'PB' | 'NB' | 'OH';

export interface UtilMonthDto {
  status: UtilStatus;
  /** Where the status came from (only 'Timesheet' for now). */
  source: string;
  billableHours: number;
  partialHours: number;
  nonBillableHours: number;
  /** Accounts of the projects logged that month. */
  clients: string[];
}

export interface UtilRowDto {
  employeeCode: string;
  fullName: string;
  departmentName: string;
  clients: string[];
  /** Jan..Dec; null = no status for that month. */
  months: (UtilMonthDto | null)[];
}

export interface UtilReportDto {
  year: number;
  rows: UtilRowDto[];
}

export const resourceUtilisationApi = {
  get: (year: number) => http.get<UtilReportDto>(`/api/resource-utilisation?year=${year}`),
};
