import { useAccounts, useProjects } from '../../hooks/api/useMasterData';
import type { ReportExtraFilterValue } from './ReportExtraFilters';

// REPORT CLIENT / PROJECT / EMPLOYEE FILTER (Dec 2026)
/** Names of the picked filters, e.g. ["Unilever Ltd", "SCFS"] - for the confirm text and file name. */
export function useExtraFilterNames(value: ReportExtraFilterValue): string[] {
  const accounts = useAccounts();
  const projects = useProjects();
  const names: string[] = [];
  if (value.accountId !== '') names.push(accounts.data?.find((a) => a.id === value.accountId)?.name ?? 'Client');
  if (value.projectId !== '') names.push(projects.data?.find((p) => p.id === value.projectId)?.name ?? 'Project');
  if (value.employeeCode) names.push(value.employeeCode);
  return names;
}
