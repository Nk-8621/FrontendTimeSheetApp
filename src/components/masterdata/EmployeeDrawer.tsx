import { useState } from 'react';
import type { DepartmentDto, EmployeeDto, EmployeeProjectAllocationInput, ProjectDto } from '../../api/types';
import { ProjectAllocationList, allocationIsComplete } from './ProjectAllocationList';
import { TeamSkillsFields } from './TeamSkillsFields';
import controls from '../../styles/controls.module.css';
import styles from '../timesheet/EntryDrawer.module.css';

interface EmployeeDrawerProps {
  departments: DepartmentDto[];
  employees: EmployeeDto[]; // populates the manager picker
  projects: ProjectDto[]; // populates the initial-allocation checklist
  onSave: (data: {
    fullName: string;
    email: string;
    designation: string;
    managerEmployeeCode: string;
    departmentId: number;
    isExternal: boolean;
    employeeCode: string | null;
    allocations: EmployeeProjectAllocationInput[];
    team: string | null;   // TEAM AND SKILLS (Dec 2026)
    skills: string | null;
  }) => void;
  onCancel: () => void;
}

export function EmployeeDrawer({ departments, employees, projects, onSave, onCancel }: EmployeeDrawerProps) {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [designation, setDesignation] = useState('');
  const [managerEmployeeCode, setManagerEmployeeCode] = useState('');
  const [departmentId, setDepartmentId] = useState<number | ''>('');
  const [isExternal, setIsExternal] = useState(false);
  const [employeeCode, setEmployeeCode] = useState('');
  const [allocations, setAllocations] = useState<EmployeeProjectAllocationInput[]>([]);
  const [team, setTeam] = useState('');     // TEAM AND SKILLS (Dec 2026)
  const [skills, setSkills] = useState('');
  const [error, setError] = useState('');

  function handleSave() {
    if (!fullName.trim() || !email.trim() || !designation.trim() || !managerEmployeeCode || !departmentId) {
      setError('Fill in all required fields.');
      return;
    }
    if (!isExternal && !employeeCode.trim()) {
      setError('Employee code is required for internal employees.');
      return;
    }
    if (allocations.some((a) => !allocationIsComplete(a))) {
      setError('Pick a billing category for every allocated project.');
      return;
    }
    onSave({
      fullName: fullName.trim(),
      email: email.trim(),
      designation: designation.trim(),
      managerEmployeeCode,
      departmentId: Number(departmentId),
      isExternal,
      employeeCode: isExternal ? null : employeeCode.trim(),
      allocations,
      team: team.trim() || null,
      skills: skills.trim() || null,
    });
  }

  return (
    <div>
      {error && <div className={styles.errMsg}>{error}</div>}

      <div className={controls.field}>
        <label>Employee type <span className={controls.req}>*</span></label>
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            type="button"
            className={`${controls.btn} ${!isExternal ? controls.pri : ''}`}
            onClick={() => setIsExternal(false)}
          >
            Internal
          </button>
          <button
            type="button"
            className={`${controls.btn} ${isExternal ? controls.pri : ''}`}
            onClick={() => setIsExternal(true)}
          >
            External
          </button>
        </div>
        <div className={controls.hint}>
          {isExternal
            ? 'A login code (EXT####) is generated automatically — they log in with email instead.'
            : 'Enter the real employee code assigned by HR.'}
        </div>
      </div>

      {!isExternal && (
        <div className={controls.field}>
          <label>Employee code <span className={controls.req}>*</span></label>
          <input
            className={controls.textInput}
            type="text"
            value={employeeCode}
            onChange={(e) => setEmployeeCode(e.target.value)}
            placeholder="e.g. CBT1350"
          />
        </div>
      )}

      <div className={controls.field}>
        <label>Full name <span className={controls.req}>*</span></label>
        <input className={controls.textInput} type="text" value={fullName} onChange={(e) => setFullName(e.target.value)} />
      </div>

      <div className={controls.field}>
        <label>Email <span className={controls.req}>*</span></label>
        <input className={controls.textInput} type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@carbynetech.com" />
      </div>

      <div className={controls.field}>
        <label>Designation <span className={controls.req}>*</span></label>
        <input className={controls.textInput} type="text" value={designation} onChange={(e) => setDesignation(e.target.value)} placeholder="e.g. Trainee Software Associate" />
      </div>

      <div className={controls.field}>
        <label>Department <span className={controls.req}>*</span></label>
        <select className={controls.select} value={departmentId} onChange={(e) => setDepartmentId(e.target.value ? Number(e.target.value) : '')}>
          <option value="">Select department</option>
          {departments.map((d) => (
            <option key={d.id} value={d.id}>{d.name}</option>
          ))}
        </select>
      </div>

      {/* TEAM AND SKILLS (Dec 2026) */}
      <TeamSkillsFields team={team} skills={skills} onTeamChange={setTeam} onSkillsChange={setSkills} employees={employees} idPrefix="new-employee" />

      <div className={controls.field}>
        <label>Manager <span className={controls.req}>*</span></label>
        <select className={controls.select} value={managerEmployeeCode} onChange={(e) => setManagerEmployeeCode(e.target.value)}>
          <option value="">Select manager</option>
          {employees.map((emp) => (
            <option key={emp.employeeCode} value={emp.employeeCode}>{emp.fullName} ({emp.employeeCode})</option>
          ))}
        </select>
        <div className={controls.hint}>This determines who approves their timesheets at Level 1.</div>
      </div>

      <div className={controls.field}>
        <label>Allocate to projects</label>
        <ProjectAllocationList projects={projects} value={allocations} onChange={setAllocations} maxHeight={220} />
        <div className={controls.hint}>
          Optional — ticking a project also requires its billing classification and category. More projects can
          always be allocated later from the Resources tab.
        </div>
      </div>

      <div className={styles.footer}>
        <button className={`${controls.btn} ${controls.pri}`} onClick={handleSave}>Create employee</button>
        <button className={controls.btn} onClick={onCancel}>Cancel</button>
      </div>
    </div>
  );
}
