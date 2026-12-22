import { http } from './httpClient';

/** RESOURCE UTILISATION (Dec 2026). Status from the type set on each project
 * allocation: B = Billable, PB = Partial billable, NB = Non-billable,
 * MX = Mixed (projects of different types), OH = Overhead (HR, Finance and
 * sales departments), NA = Not allocated to any project. */
export type UtilStatus = 'B' | 'PB' | 'NB' | 'MX' | 'OH' | 'NA';

export interface UtilProjectDto {
  projectName: string;
  accountName: string;
  /** Billable, PartialBillable or NonBillable - as set on the allocation. */
  classification: string;
  /** BILLABLE CATEGORY (Dec 2026): AMS, T&M or FB on a Billable allocation (null = not set). */
  billingCategory?: string | null;
}

export interface UtilMonthDto {
  status: UtilStatus;
  source: string;
  /** The person's project allocations that month. */
  projects: UtilProjectDto[];
  /** Accounts of those projects. */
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
