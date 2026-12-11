import { http } from './httpClient';

/** LEAD BILLING-TYPE CHANGE (Dec 2026): Team Compliance > Projects. */
export interface TeamAllocationAccessDto { canEdit: boolean; allEmployees: boolean }

export interface TeamAllocationDto {
  projectId: number;
  projectCode: string;
  projectName: string;
  accountName: string;
  classification: string;
  billingCategory: string | null;
}

export interface TeamAllocationChangeDto {
  projectName: string;
  oldClassification: string;
  oldBillingCategory: string | null;
  newClassification: string;
  newBillingCategory: string | null;
  changedByName: string;
  changedAt: string;
  reason: string | null;
}

export interface TeamAllocationsDto {
  employeeCode: string;
  fullName: string;
  departmentName: string;
  allocations: TeamAllocationDto[];
  recentChanges: TeamAllocationChangeDto[];
}

export interface TeamAllocationUpdateItem { projectId: number; classification: string; billingCategory: string | null }

export const teamAllocationsApi = {
  access: () => http.get<TeamAllocationAccessDto>('/api/team-allocations/access'),
  get: (employeeCode: string) => http.get<TeamAllocationsDto>(`/api/team-allocations/${encodeURIComponent(employeeCode)}`),
  update: (employeeCode: string, changes: TeamAllocationUpdateItem[], reason: string | null) =>
    http.put<{ changed: number }>(`/api/team-allocations/${encodeURIComponent(employeeCode)}`, { changes, reason }),
};
