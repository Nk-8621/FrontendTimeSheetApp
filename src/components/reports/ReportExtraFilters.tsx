import { useState } from 'react';
import { useAccounts, useProjects } from '../../hooks/api/useMasterData';
import { useAllEmployees } from '../../hooks/api/useEmployees';
import controls from '../../styles/controls.module.css';
import styles from '../../pages/Reports.module.css';

// REPORT CLIENT / PROJECT / EMPLOYEE FILTER (Dec 2026): the Client, Project and Employee
// dropdowns on Reports (admins for now). One value each, or All. Picking a client narrows
// the Project list; picking a project sets its client.

export interface ReportExtraFilterValue {
  accountId: number | '';
  projectId: number | '';
  employeeCode: string;
}

interface ReportExtraFiltersProps {
  value: ReportExtraFilterValue;
  onChange: (value: ReportExtraFilterValue) => void;
}

const employeeLabel = (name: string, code: string) => `${name} (${code})`;

export function ReportExtraFilters({ value, onChange }: ReportExtraFiltersProps) {
  const accounts = useAccounts();
  const projects = useProjects();
  const employees = useAllEmployees();
  const allEmployees = [...(employees.data ?? [])].sort((a, b) => a.fullName.localeCompare(b.fullName));
  const picked = allEmployees.find((e) => e.employeeCode === value.employeeCode);
  const [employeeText, setEmployeeText] = useState(picked ? employeeLabel(picked.fullName, picked.employeeCode) : '');

  const clientOptions = [...(accounts.data ?? [])].sort((a, b) =>
    a.accountType === b.accountType ? a.name.localeCompare(b.name) : a.accountType === 'Customer' ? -1 : 1);
  const projectOptions = [...(projects.data ?? [])]
    .filter((p) => value.accountId === '' || p.accountId === value.accountId)
    .sort((a, b) => a.name.localeCompare(b.name));
  const clientName = (id: number) => accounts.data?.find((a) => a.id === id)?.name ?? '';

  function pickEmployee(text: string) {
    setEmployeeText(text);
    if (text.trim() === '') { onChange({ ...value, employeeCode: '' }); return; }
    const match = allEmployees.find((e) => employeeLabel(e.fullName, e.employeeCode) === text
      || e.employeeCode.toLowerCase() === text.trim().toLowerCase());
    if (match) onChange({ ...value, employeeCode: match.employeeCode });
  }

  return (
    <>
      {/* REPORTS FILTER LAYOUT (Dec 2026): fixed widths - see ReportsPage. */}
      <div className={styles.f} style={{ width: 200 }}>
        <label htmlFor="repClient">Client</label>
        <select id="repClient" className={controls.select} value={value.accountId}
          onChange={(e) => {
            const accountId = e.target.value ? Number(e.target.value) : '';
            // A project of another client no longer fits - clear it.
            const keepProject = value.projectId !== '' && accountId !== '' && projects.data?.find((p) => p.id === value.projectId)?.accountId === accountId;
            onChange({ ...value, accountId, projectId: keepProject ? value.projectId : '' });
          }}>
          <option value="">All clients</option>
          {clientOptions.map((a) => <option key={a.id} value={a.id}>{a.name}{a.accountType === 'Internal' ? ' (Internal)' : ''}</option>)}
        </select>
      </div>
      <div className={styles.f} style={{ width: 240 }}>
        <label htmlFor="repProject">Project</label>
        <select id="repProject" className={controls.select} value={value.projectId}
          onChange={(e) => {
            const projectId = e.target.value ? Number(e.target.value) : '';
            const project = projectId === '' ? undefined : projects.data?.find((p) => p.id === projectId);
            onChange({ ...value, projectId, accountId: project ? project.accountId : value.accountId });
          }}>
          <option value="">{value.accountId === '' ? 'All projects' : `All ${clientName(value.accountId)} projects`}</option>
          {projectOptions.map((p) => (
            <option key={p.id} value={p.id}>{p.name}{value.accountId === '' ? ` - ${clientName(p.accountId)}` : ''}{p.isActive ? '' : ' (inactive)'}</option>
          ))}
        </select>
      </div>
      <div className={styles.f} style={{ width: 240 }}>
        <label htmlFor="repEmployee">Employee</label>
        <div style={{ display: 'flex', gap: 4 }}>
          <input id="repEmployee" className={controls.textInput} type="text" list="repEmployeeOptions" style={{ flex: 1, minWidth: 0 }}
            placeholder="All employees - type name or code" value={employeeText} onChange={(e) => pickEmployee(e.target.value)} />
          {employeeText && (
            <button type="button" className={controls.btn} aria-label="Clear employee" onClick={() => pickEmployee('')}>✕</button>
          )}
        </div>
        <datalist id="repEmployeeOptions">
          {allEmployees.map((e) => <option key={e.employeeCode} value={employeeLabel(e.fullName, e.employeeCode)} />)}
        </datalist>
      </div>
    </>
  );
}
