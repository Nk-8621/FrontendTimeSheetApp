import { useState, type ReactNode } from 'react';
import { PageHeader } from '../components/layout/PageHeader';
import { Banner } from '../components/timesheet/Banner';
import { useUI } from '../components/ui/UIProvider';
import {
  useDepartments, useAccounts, useProjects, useModules, useTasks, useHolidays, useProjectTypes, useProjectTypesWithTemplates,
  useMasterDataMutations, useProjectResourceAllocations, useAllocatedEmployees, useProjectTypeStages,
} from '../hooks/api/useMasterData';
import {
  useAllEmployees, useSetPrimaryAccount,
  useCreateEmployee, useDeactivateEmployee, useReactivateEmployee,
  useEmployeeProjectAllocations, useSetEmployeeProjectAllocations, useUpdateEmployee,
} from '../hooks/api/useEmployees';
import { ApiError } from '../api/httpClient';
import type { AccountDto, DepartmentDto, EmployeeDto, ProjectDto, ProjectTypeDto, ProjectTypeStageDto, HolidayDto, EmployeeProjectAllocationInput } from '../api/types';
import { useSession } from '../session/SessionContext';
import { StatusPill } from '../components/ui/StatusPill';
import { ACTIVE_STATUS_LABELS, CLASSIFICATION_LABELS } from '../types/meridian';
import { AccountDrawer } from '../components/masterdata/AccountDrawer';
import { DepartmentDrawer } from '../components/masterdata/DepartmentDrawer';
import { ProjectDrawer } from '../components/masterdata/ProjectDrawer';
import { ProjectSetupFlow } from '../components/masterdata/ProjectSetupFlow';
import { ModulesTasksPanel } from '../components/masterdata/ModulesTasksPanel';
import { HolidayDrawer } from '../components/masterdata/HolidayDrawer';
import { EmployeeDrawer } from '../components/masterdata/EmployeeDrawer';
import { ProjectTypeDrawer } from '../components/masterdata/ProjectTypeDrawer';
import { ProjectTypeTemplateDrawer } from '../components/masterdata/ProjectTypeTemplateDrawer';
import { ProjectTypeStagesDrawer } from '../components/masterdata/ProjectTypeStagesDrawer';
import { MODULES_UI_ENABLED } from '../lib/modulesUi';
import { EmployeeAllocationsDrawer } from '../components/masterdata/EmployeeAllocationsDrawer';
import { EmployeeEditDrawer } from '../components/masterdata/EmployeeEditDrawer';
import { EditButton } from '../components/ui/EditButton';
import { WeekOffsPanel } from '../components/masterdata/WeekOffsPanel';
import { HolidayCalendarPanel } from '../components/masterdata/HolidayCalendarPanel';
import controls from '../styles/controls.module.css';
import drawerStyles from '../components/timesheet/EntryDrawer.module.css';
import styles from './MasterData.module.css';
import { dayMonth } from '../lib/dates';

/** Project List dates: '1 Dec 2026'. */
const projectDate = (iso: string) => `${dayMonth(iso)} ${iso.slice(0, 4)}`;

type Tab = 'dept' | 'acc' | 'proj' | 'modtask' | 'ptype' | 'res' | 'palloc' | 'hol' | 'woff';
const TABS: [Tab, string][] = [
  ['dept', 'Departments'], ['acc', 'Customers & Internal'], ['ptype', 'Project Templates'],
  ['proj', 'Project List'], ['modtask', 'Modules & Task Types'],
  ['res', 'Resources'], ['palloc', 'Resource Allocation'], ['hol', 'Holiday calendar'],
  ['woff', 'Custom WeekOffs'], // WEEK OFFS (Nov 2026)
// PROJECT STAGE (Dec 2026): Modules & Task Types tab hidden (see modulesUi.ts).
].filter(([key]) => MODULES_UI_ENABLED || key !== 'modtask') as [Tab, string][];

/** A tab's table content, wrapped in the wireframe's card + record-count
 * footer — the one shared shell every tab below renders into. */
function RecordsCard({ count, children, tableClassName }: { count: number; children: ReactNode; tableClassName?: string }) {
  return (
    <div className={styles.card}>
      <div className={styles.tableScroll}>
        <table className={`${styles.plainTable} ${tableClassName ?? ''}`}>{children}</table>
      </div>
      <div className={styles.gridFoot}>
        <span>{count} record{count !== 1 ? 's' : ''}</span>
      </div>
    </div>
  );
}

export function MasterDataPage() {
  const [tab, setTab] = useState<Tab>('dept');
  // One search box, shared by the long list tabs (Customers, Projects,
  // Resources) and cleared on every tab switch.
  const [search, setSearch] = useState('');
  // PROJECT LIST (Dec 2026): quick filters above the Project List.
  const [projStatus, setProjStatus] = useState<'active' | 'inactive' | 'all'>('active');
  const [projCustomer, setProjCustomer] = useState('');
  const [projTypeFilter, setProjTypeFilter] = useState<number | ''>('');
  const [projStageFilter, setProjStageFilter] = useState<number | 'none' | ''>('');
  // RESOURCES (Dec 2026): Department / Primary client filters.
  const [resDeptFilter, setResDeptFilter] = useState<number | ''>('');
  const [resClientFilter, setResClientFilter] = useState<string>(''); // client name, or '__none' = no client set
  // DEACTIVATED (Dec 2026): Resources shows active employees; the
  // "Deactivated (n)" button switches to the deactivated ones and back.
  const [showDeactivated, setShowDeactivated] = useState(false);
  const { openDrawer, closeDrawer, toast, confirm } = useUI();
  const { employeeCode: myEmployeeCode } = useSession();

  const departments = useDepartments();
  const accounts = useAccounts();
  const projects = useProjects();
  const modules = useModules();
  const tasks = useTasks();
  const holidays = useHolidays();
  const projectTypes = useProjectTypes();
  // Not in the isLoading/isError arrays below on purpose: it's admin-gated
  // (403 for non-admins), and a non-admin merely viewing this page should
  // still see every other tab fine — only project-type-template mutations
  // are meant to fail for them. Its own loading/error state is handled
  // locally inside the 'ptype' tab render instead.
  const projectTypesWithTemplates = useProjectTypesWithTemplates();
  // PROJECT STAGE (Dec 2026): HR's stages per project type.
  const projectTypeStages = useProjectTypeStages();
  const employees = useAllEmployees();
  const mutations = useMasterDataMutations();
  const createEmployee = useCreateEmployee();

  const isLoading = [departments, accounts, projects, modules, tasks, holidays, projectTypes, employees].some((q) => q.isLoading);
  const isError = [departments, accounts, projects, modules, tasks, holidays, projectTypes, employees].some((q) => q.isError);

  const deptName = (id: number) => departments.data?.find((d) => d.id === id)?.name ?? '—';
  const accName = (id: number) => accounts.data?.find((a) => a.id === id)?.name ?? '—';
  const projAccount = (accId: number) => accounts.data?.find((a) => a.id === accId);

  // Pickers that assign a person to something new (manager on Add Employee)
  // only offer active employees - a deactivated person can no longer sign in
  // or approve anything.
  const activeEmployees = (employees.data ?? []).filter((e) => e.isActive);
  const employeeById = new Map((employees.data ?? []).map((e) => [e.id, e]));

  const searchText = search.trim().toLowerCase();
  const matches = (...values: (string | null | undefined)[]) =>
    !searchText || values.some((v) => v?.toLowerCase().includes(searchText));
  const filteredAccounts = (accounts.data ?? []).filter((a) => matches(a.name, a.accountType, deptName(a.departmentId)));
  const searchedProjects = (projects.data ?? []).filter((p) =>
    matches(p.code, p.name, accName(p.accountId), p.projectTypeName, p.projectStageName, p.projectLeadEmployeeName, p.projectManagerEmployeeName, p.customerPO));
  // PROJECT LIST (Dec 2026): Customer / Project type / Stage filters, then
  // Active / Inactive / All (its counts follow the other filters).
  const projFiltered = searchedProjects.filter((p) =>
    (projCustomer === '' || accName(p.accountId) === projCustomer)
    && (projTypeFilter === '' || p.projectTypeId === projTypeFilter)
    && (projStageFilter === '' || (projStageFilter === 'none' ? p.projectStageId == null : p.projectStageId === projStageFilter)));
  const projActiveCount = projFiltered.filter((p) => p.isActive).length;
  const filteredProjects = projFiltered.filter((p) => projStatus === 'all' || p.isActive === (projStatus === 'active'));
  const projCustomerNames = Array.from(new Set((projects.data ?? []).map((p) => accName(p.accountId)).filter(Boolean))).sort((a, b) => a.localeCompare(b));
  // Always A-Z by name: the server sends employees in no fixed order, so the
  // list used to jump around after a save (e.g. editing someone's projects).
  // RESOURCES (Dec 2026): Department / Primary client filters - the Active /
  // Inactive counts follow them.
  const clientNameOf = (e: EmployeeDto) => (e.primaryAccountId != null ? accName(e.primaryAccountId) : '');
  const resFiltered = (employees.data ?? []).filter((e) =>
    (resDeptFilter === '' || e.departmentId === resDeptFilter)
    && (resClientFilter === '' || (resClientFilter === '__none' ? e.primaryAccountId == null : clientNameOf(e) === resClientFilter)));
  const deactivatedCount = resFiltered.filter((e) => !e.isActive).length;
  const resDeptOptions = (departments.data ?? [])
    .filter((d) => (employees.data ?? []).some((e) => e.departmentId === d.id))
    .sort((a, b) => a.name.localeCompare(b.name));
  const resClientNames = Array.from(new Set((employees.data ?? []).map(clientNameOf).filter(Boolean))).sort((a, b) => a.localeCompare(b));
  const filteredEmployees = resFiltered
    .filter((e) => e.isActive !== showDeactivated)
    .filter((e) => matches(e.fullName, e.employeeCode, e.designation, deptName(e.departmentId), e.managerName))
    .sort((a, b) => a.fullName.localeCompare(b.fullName));
  const showSearch = tab === 'acc' || tab === 'proj' || tab === 'res';

  // PROJECT STAGE (Dec 2026): each type's stages in order, and each stage's
  // description by stage id (shown on hover in Project List).
  const stagesByType = new Map<number, ProjectTypeStageDto[]>();
  for (const s of projectTypeStages.data ?? []) {
    stagesByType.set(s.projectTypeId, [...(stagesByType.get(s.projectTypeId) ?? []), s]);
  }
  const stageInfo = new Map<number, { description: string | null }>();
  for (const list of stagesByType.values()) {
    list.sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name))
      .forEach((s) => stageInfo.set(s.id, { description: s.description }));
  }

  function showError(err: unknown, fallback: string) {
    toast(err instanceof ApiError ? err.message : fallback, 'bad');
  }

  /** REMOVE (Nov 2026): asks first, then removes. If the backend refuses
   * (something still uses it), its reason is shown in a box to read. */
  async function handleRemove(kind: string, name: string, remove: () => Promise<unknown>) {
    const ok = await confirm({
      title: `Remove ${kind}`,
      message: `Remove "${name}"? This can't be undone.`,
      confirmLabel: 'Remove',
      danger: true,
    });
    if (!ok) return;
    try {
      await remove();
      closeDrawer();
      toast(`${kind} removed`, 'ok');
    } catch (err) {
      await confirm({
        title: `Can't Remove ${kind}`,
        message: err instanceof ApiError ? err.message : `Could not remove this ${kind.toLowerCase()}.`,
        confirmLabel: 'OK',
        hideCancel: true,
      });
    }
  }

  function handleAddOrEditDepartment(existing?: DepartmentDto) {
    openDrawer({
      title: existing ? 'Edit department' : 'New department',
      size: 'centerSmall',
      body: (
        <DepartmentDrawer
          existing={existing}
          departments={departments.data ?? []}
          onCancel={closeDrawer}
          onSave={(data) => {
            const action = existing
              ? mutations.updateDepartment.mutateAsync({ id: existing.id, body: data })
              : mutations.createDepartment.mutateAsync(data);
            action
              .then(() => { closeDrawer(); toast(existing ? 'Department updated' : 'Department created', 'ok'); })
              .catch((err) => showError(err, 'Could not save this department'));
          }}
          onDelete={existing ? () => handleRemove('Department', existing.name, () => mutations.deleteDepartment.mutateAsync(existing.id)) : undefined}
        />
      ),
    });
  }

  function handleAddOrEditAccount(existing?: AccountDto) {
    openDrawer({
      title: existing ? 'Edit account' : 'New customer / internal account',
      size: 'centerSmall',
      body: (
        <AccountDrawer
          existing={existing}
          departments={departments.data ?? []}
          onCancel={closeDrawer}
          onSave={(data) => {
            const action = existing
              ? mutations.updateAccount.mutateAsync({ id: existing.id, body: data })
              : mutations.createAccount.mutateAsync(data);
            action
              .then(() => { closeDrawer(); toast(existing ? 'Account updated' : 'Account created', 'ok'); })
              .catch((err) => showError(err, 'Could not save this account'));
          }}
          onDelete={existing ? () => handleRemove('Customer / Internal', existing.name, () => mutations.deleteAccount.mutateAsync(existing.id)) : undefined}
        />
      ),
    });
  }

  function handleAddOrEditProject(existing?: ProjectDto) {
    openDrawer({
      title: existing ? 'Edit project' : 'New project',
      size: 'center',
      body: (
        <ProjectDrawer
          existing={existing}
          departments={departments.data ?? []}
          accounts={accounts.data ?? []}
          projectTypes={projectTypes.data ?? []}
          employees={employees.data ?? []}
          onCancel={closeDrawer}
          onDelete={existing ? () => handleRemove('Project', existing.name, () => mutations.deleteProject.mutateAsync(existing.id)) : undefined}
          onSave={(rows) => {
            if (existing) {
              // Edit is always exactly one row.
              mutations.updateProject.mutateAsync({ id: existing.id, body: rows[0] })
                .then(() => { closeDrawer(); toast('Project updated', 'ok'); })
                .catch((err) => showError(err, 'Could not save this project'));
              return;
            }
            // Create: one row per department/account selected in the drawer -
            // each is its own independent createProject call (no bulk-create
            // API), so report how many actually landed rather than assuming
            // all-or-nothing.
            Promise.allSettled(rows.map((body) => mutations.createProject.mutateAsync(body)))
              .then((results) => {
                const succeeded = results.filter((r) => r.status === 'fulfilled').length;
                const failed = results.length - succeeded;
                if (failed === 0) {
                  closeDrawer();
                  toast(
                    rows.length > 1 ? `${succeeded} projects created (one per department)` : 'Project created',
                    'ok',
                  );
                } else if (succeeded === 0) {
                  const firstFailure = results.find((r): r is PromiseRejectedResult => r.status === 'rejected');
                  showError(firstFailure?.reason, 'Could not save this project');
                } else {
                  closeDrawer();
                  toast(
                    `${succeeded} of ${rows.length} projects created — ${failed} failed (often a duplicate code). Check Master Data > Projects and retry the missing one(s).`,
                    'bad',
                  );
                }
              });
          }}
        />
      ),
    });
  }

  /** "New Record" on the Projects tab — the guided flow (Customer →
   * Project → Modules → Task Types → Review, all in one panel) is now the
   * default for creating a single project. The old multi-department form
   * (ProjectDrawer's create mode) still creates one Project per checked
   * department in a single pass — a real, distinct capability that isn't
   * being dropped — and stays one click away from inside the guided flow
   * for the admin who specifically needs it. Editing an existing project
   * keeps using ProjectDrawer directly via handleAddOrEditProject below. */
  function handleOpenGuidedProjectSetup() {
    openDrawer({
      title: 'Set up project',
      subtitle: MODULES_UI_ENABLED ? 'Customer, project details, modules and task types — all in one place' : 'Customer and project details — all in one place',
      size: 'center',
      body: (
        <ProjectSetupFlow
          onDone={closeDrawer}
          onSwitchToClassicForm={() => handleAddOrEditProject()}
        />
      ),
    });
  }

  async function handleSyncProjectModules(project: ProjectDto) {
    const confirmed = await confirm({
      title: 'Sync Modules/Tasks',
      message: `Pull in any Modules/Tasks from "${project.projectTypeName ?? 'its Project Type'}" that "${project.name}" doesn't already have? ` +
        "This only adds what's missing — it never renames or removes any existing Module/Task, so nothing already logged against them is affected.",
      confirmLabel: 'Sync',
    });
    if (!confirmed) return;
    mutations.syncProjectModuleTemplate.mutate(project.id, {
      onSuccess: () => toast('Modules/Tasks synced from the project type template', 'ok'),
      onError: (err) => showError(err, 'Could not sync this project\'s Modules/Tasks'),
    });
  }

  function handleAddOrEditProjectType(existing?: ProjectTypeDto) {
    openDrawer({
      title: existing ? 'Edit Project Type' : 'New Project Type',
      size: 'centerSmall',
      body: (
        <ProjectTypeDrawer
          existing={existing}
          onCancel={closeDrawer}
          onSave={(data) => {
            const action = existing
              ? mutations.updateProjectType.mutateAsync({ id: existing.id, body: data })
              : mutations.createProjectType.mutateAsync(data);
            action
              .then(() => { closeDrawer(); toast(existing ? 'Project Type updated' : 'Project Type created', 'ok'); })
              .catch((err) => showError(err, 'Could not save this Project Type'));
          }}
        />
      ),
    });
  }

  /** PROJECT STAGE (Dec 2026): HR's stages for one project type. */
  function handleManageStages(type: ProjectTypeDto) {
    openDrawer({
      title: `${type.name} — stages`,
      size: 'center',
      body: <ProjectTypeStagesDrawer projectTypeId={type.id} typeName={type.name} onClose={closeDrawer} />,
    });
  }

  function handleManageTemplates(type: ProjectTypeDto) {
    openDrawer({
      title: `${type.name} — modules & tasks`,
      size: 'center',
      body: <ProjectTypeTemplateDrawer projectTypeId={type.id} typeName={type.name} onClose={closeDrawer} />,
    });
  }

  /** Reassign-then-delete: try the plain delete first: if the backend
   * reports Projects still reference this type, ask which Project Type to
   * reassign them to and retry with that. */
  async function handleDeleteProjectType(type: ProjectTypeDto) {
    const ok = await confirm({
      title: 'Delete Project Type',
      message: `Delete the "${type.name}" Project Type? Its stages and module/task templates go with it.`,
      confirmLabel: 'Delete',
      danger: true,
    });
    if (!ok) return;

    mutations.deleteProjectType.mutate(
      { id: type.id, body: {} },
      {
        onSuccess: () => toast('Project Type deleted', 'ok'),
        onError: (err) => {
          // Matches MasterDataService.DeleteProjectTypeAsync's message:
          // 'Project Type "X" is still used by N project(s) and M module(s)...'
          if (err instanceof ApiError && /is still used by/i.test(err.message)) {
            promptReplacementAndDelete(type);
          } else {
            showError(err, 'Could not delete this Project Type');
          }
        },
      },
    );
  }

  function promptReplacementAndDelete(type: ProjectTypeDto) {
    const others = (projectTypes.data ?? []).filter((t) => t.id !== type.id);
    openDrawer({
      title: `Reassign projects off "${type.name}"`,
      size: 'centerSmall',
      body: (
        <ReplacementPicker
          typeName={type.name}
          options={others}
          onConfirm={(replacementId) => {
            mutations.deleteProjectType.mutate(
              { id: type.id, body: { replacementProjectTypeId: replacementId } },
              {
                onSuccess: () => { closeDrawer(); toast('Projects reassigned and Project Type deleted', 'ok'); },
                onError: (err) => showError(err, 'Could not delete this Project Type'),
              },
            );
          }}
          onCancel={closeDrawer}
        />
      ),
    });
  }

  function handleAddOrEditHoliday(existing?: HolidayDto) {
    openDrawer({
      title: existing ? 'Edit holiday' : 'New holiday',
      size: 'centerSmall',
      body: (
        <HolidayDrawer
          existing={existing}
          accounts={accounts.data ?? []}
          onCancel={closeDrawer}
          onSave={(data) => {
            const action = existing
              ? mutations.updateHoliday.mutateAsync({ id: existing.holidayId, body: { ...data, id: existing.holidayId } })
              : mutations.createHoliday.mutateAsync(data);
            action
              .then(() => { closeDrawer(); toast(existing ? 'Holiday updated' : 'Holiday added', 'ok'); })
              .catch((err) => showError(err, 'Could not save this holiday'));
          }}
          onDelete={existing ? () => {
            mutations.deleteHoliday.mutate(existing.holidayId, {
              onSuccess: () => { closeDrawer(); toast('Holiday removed'); },
              onError: (err) => showError(err, 'Could not remove this holiday'),
            });
          } : undefined}
        />
      ),
    });
  }

  function handleAddEmployee() {
    openDrawer({
      title: 'New employee',
      size: 'center',
      body: (
        <EmployeeDrawer
          departments={departments.data ?? []}
          employees={activeEmployees}
          projects={projects.data ?? []}
          onCancel={closeDrawer}
          onSave={(data) => {
            createEmployee.mutate(data, {
              onSuccess: (created) => {
                closeDrawer();
                // WELCOME EMAIL (Dec 2026): the employee is saved either way; say whether the email went out.
                const w = created?.welcomeEmail;
                if (w === 'Sent') toast('Employee created. Welcome email sent.', 'ok');
                else if (w === 'NoEmail') toast('Employee created. No welcome email - no email address.', 'ok');
                else if (w === 'Failed' || w === 'NotConfigured') toast('Employee created, but the welcome email could not be sent.', 'bad');
                else toast('Employee created', 'ok');
              },
              onError: (err) => showError(err, 'Could not create this employee'),
            });
          }}
        />
      ),
    });
  }

  function handleEditEmployee(employee: EmployeeDto) {
    openDrawer({
      title: `Edit employee — ${employee.fullName}`,
      size: 'center',
      body: (
        <EmployeeEditor
          employee={employee}
          departments={departments.data ?? []}
          employees={employees.data ?? []}
          onClose={closeDrawer}
          onShowError={showError}
        />
      ),
    });
  }

  function handleEditAllocations(employee: { employeeCode: string; fullName: string }) {
    openDrawer({
      title: `Projects — ${employee.fullName}`,
      size: 'center',
      body: (
        <EmployeeAllocationsEditor
          employeeCode={employee.employeeCode}
          employeeName={employee.fullName}
          projects={projects.data ?? []}
          onClose={closeDrawer}
          onShowError={showError}
        />
      ),
    });
  }

  const addHandlers: Record<Tab, (() => void) | null> = {
    dept: () => handleAddOrEditDepartment(),
    acc: () => handleAddOrEditAccount(),
    proj: () => handleOpenGuidedProjectSetup(),
    modtask: null,
    ptype: () => handleAddOrEditProjectType(),
    res: () => handleAddEmployee(),
    palloc: null,
    hol: null, // the Holiday calendar has its own New Record button, next to its filters
    woff: null, // the Custom WeekOffs tab has its own Add Week Off button
  };

  return (
    <>
      <PageHeader title="Master Data" subtitle="Departments, customers, projects, templates, resources, holidays and week-offs." />
      <div className="page-content">
        {isError && <Banner kind="reject">Couldn't load master data — check that the backend API is reachable.</Banner>}

        {!isLoading && !isError && (
          <>
            <div className={styles.tabs}>
              {TABS.map(([key, label]) => (
                <button key={key} className={tab === key ? styles.on : ''} onClick={() => { setTab(key); setSearch(''); setShowDeactivated(false); setProjStatus('active'); setProjCustomer(''); setProjTypeFilter(''); setProjStageFilter(''); setResDeptFilter(''); setResClientFilter(''); }}>{label}</button>
              ))}
            </div>

            {/* Row below the tabs line and above the grid: search on the left (long lists only), New Record on the right. */}
            {(showSearch || addHandlers[tab]) && (
              <div className={styles.toolbar}>
                {showSearch && (
                  <div className={styles.toolbarSearch}>
                    <input
                      className={controls.textInput}
                      type="search"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder={tab === 'res' ? 'Search by name, code, designation, department…' : tab === 'proj' ? 'Search by code, name, customer, type, lead…' : 'Search by name, type, department…'}
                      aria-label="Search this list"
                    />
                  </div>
                )}
                {tab === 'proj' && (
                  // PROJECT LIST (Dec 2026): quick filters.
                  <div className={styles.projFilters}>
                    <div className={styles.statusToggle} role="group" aria-label="Show active, inactive or all projects">
                      <button className={`${styles.stActive} ${projStatus === 'active' ? styles.stOn : ''}`} onClick={() => setProjStatus('active')} aria-pressed={projStatus === 'active'}>
                        Active ({projActiveCount})
                      </button>
                      <button className={`${styles.stDeactivated} ${projStatus === 'inactive' ? styles.stOn : ''}`} onClick={() => setProjStatus('inactive')} aria-pressed={projStatus === 'inactive'}>
                        Inactive ({projFiltered.length - projActiveCount})
                      </button>
                      <button className={`${styles.stAll} ${projStatus === 'all' ? styles.stOn : ''}`} onClick={() => setProjStatus('all')} aria-pressed={projStatus === 'all'}>
                        All ({projFiltered.length})
                      </button>
                    </div>
                    <select className={`${controls.select} ${styles.filterSelect}`} value={projCustomer} onChange={(e) => setProjCustomer(e.target.value)} aria-label="Filter by customer">
                      <option value="">All customers</option>
                      {projCustomerNames.map((n) => <option key={n} value={n}>{n}</option>)}
                    </select>
                    <select
                      className={`${controls.select} ${styles.filterSelect}`}
                      value={projTypeFilter}
                      onChange={(e) => { setProjTypeFilter(e.target.value ? Number(e.target.value) : ''); setProjStageFilter(''); }}
                      aria-label="Filter by project type"
                    >
                      <option value="">All project types</option>
                      {(projectTypes.data ?? []).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                    </select>
                    <select
                      className={`${controls.select} ${styles.filterSelect}`}
                      value={projStageFilter}
                      onChange={(e) => setProjStageFilter(e.target.value === '' ? '' : e.target.value === 'none' ? 'none' : Number(e.target.value))}
                      aria-label="Filter by project stage"
                    >
                      <option value="">All stages</option>
                      <option value="none">No stage</option>
                      {projTypeFilter !== ''
                        ? (stagesByType.get(projTypeFilter) ?? []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)
                        : (projectTypes.data ?? []).filter((t) => (stagesByType.get(t.id) ?? []).length > 0).map((t) => (
                          <optgroup key={t.id} label={t.name}>
                            {(stagesByType.get(t.id) ?? []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                          </optgroup>
                        ))}
                    </select>
                  </div>
                )}
                {tab === 'res' && (
                  // RESOURCES (Dec 2026): Department / Primary client filters, then Active / Inactive.
                  <div className={styles.projFilters}>
                    <select className={`${controls.select} ${styles.filterSelect}`} value={resDeptFilter} onChange={(e) => setResDeptFilter(e.target.value ? Number(e.target.value) : '')} aria-label="Filter by department">
                      <option value="">All departments</option>
                      {resDeptOptions.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                    </select>
                    <select className={`${controls.select} ${styles.filterSelect}`} value={resClientFilter} onChange={(e) => setResClientFilter(e.target.value)} aria-label="Filter by primary client">
                      <option value="">All primary clients</option>
                      <option value="__none">No client set</option>
                      {resClientNames.map((n) => <option key={n} value={n}>{n}</option>)}
                    </select>
                  </div>
                )}
                {tab === 'res' && (
                  <div className={styles.statusToggle} role="group" aria-label="Show active or inactive resources">
                    <button
                      className={`${styles.stActive} ${!showDeactivated ? styles.stOn : ''}`}
                      onClick={() => setShowDeactivated(false)}
                      aria-pressed={!showDeactivated}
                    >
                      Active ({resFiltered.length - deactivatedCount})
                    </button>
                    <button
                      className={`${styles.stDeactivated} ${showDeactivated ? styles.stOn : ''}`}
                      onClick={() => setShowDeactivated(true)}
                      aria-pressed={showDeactivated}
                    >
                      Inactive ({deactivatedCount})
                    </button>
                  </div>
                )}
                {addHandlers[tab] && (
                  <button className={`${controls.btn} ${controls.pri} ${controls.sm} ${styles.toolbarAction}`} onClick={addHandlers[tab]!}>New Record</button>
                )}
              </div>
            )}

            {tab === 'dept' && (
              <RecordsCard count={departments.data?.length ?? 0}>
                <thead><tr><th>Department</th><th>Parent</th><th style={{ textAlign: 'right' }}>Accounts</th><th style={{ textAlign: 'right' }}>Projects</th><th style={{ textAlign: 'right' }}>Resources</th><th className={styles.editCol} /></tr></thead>
                <tbody>
                  {departments.data?.map((d) => (
                    <tr key={d.id}>
                      <td>{d.name}</td>
                      <td style={{ color: 'var(--slate)' }}>{d.parentDepartmentId ? deptName(d.parentDepartmentId) : '—'}</td>
                      <td className="num" style={{ textAlign: 'right' }}>{accounts.data?.filter((a) => a.departmentId === d.id).length ?? 0}</td>
                      <td className="num" style={{ textAlign: 'right' }}>{projects.data?.filter((p) => projAccount(p.accountId)?.departmentId === d.id).length ?? 0}</td>
                      <td className="num" style={{ textAlign: 'right' }}>{employees.data?.filter((e) => e.departmentId === d.id).length ?? 0}</td>
                      <td className={styles.editCol}><EditButton label={`Edit department ${d.name}`} onClick={() => handleAddOrEditDepartment(d)} /></td>
                    </tr>
                  ))}
                </tbody>
              </RecordsCard>
            )}

            {tab === 'acc' && (
              <RecordsCard count={filteredAccounts.length}>
                <thead><tr><th>Customer / Internal</th><th>Type</th><th>Department</th><th>Week Off</th><th style={{ textAlign: 'right' }}>Projects</th><th className={styles.editCol} /></tr></thead>
                <tbody>
                  {filteredAccounts.map((a) => (
                    <tr key={a.id}>
                      <td>{a.name}</td>
                      <td style={{ color: 'var(--slate)' }}>{a.accountType}</td>
                      <td style={{ color: 'var(--slate)' }}>{deptName(a.departmentId)}</td>
                      <td style={{ color: 'var(--slate)' }}>{a.weekOffDays?.length ? a.weekOffDays.join(', ') : '—'}</td>
                      <td className="num" style={{ textAlign: 'right' }}>{projects.data?.filter((p) => p.accountId === a.id).length ?? 0}</td>
                      <td className={styles.editCol}><EditButton label={`Edit account ${a.name}`} onClick={() => handleAddOrEditAccount(a)} /></td>
                    </tr>
                  ))}
                </tbody>
              </RecordsCard>
            )}

            {tab === 'proj' && (
              // PROJECT LIST (Dec 2026): related details share a column, one under
              // the other (11 columns -> 6). Modules column and Sync modules stay
              // hidden (modulesUi.ts).
              <RecordsCard count={filteredProjects.length} tableClassName={styles.projectTable}>
                <colgroup>
                  <col style={{ width: '25%' }} />
                  <col style={{ width: '12%' }} />
                  <col style={{ width: '15%' }} />
                  <col style={{ width: '12%' }} />
                  <col style={{ width: '25%' }} />
                  {MODULES_UI_ENABLED && <col style={{ width: 80 }} />}
                  <col style={{ width: '11%' }} />
                  {MODULES_UI_ENABLED && <col style={{ width: 140 }} />}
                  <col style={{ width: 44 }} />
                </colgroup>
                <thead><tr><th>Project</th><th>Dates</th><th>Type · Stage</th><th>Billing</th><th>People</th>{MODULES_UI_ENABLED && <th style={{ textAlign: 'right' }}>Modules</th>}<th>Status</th>{MODULES_UI_ENABLED && <th />}<th className={styles.editCol} /></tr></thead>
                <tbody>
                  {filteredProjects.length === 0 && (
                    <tr><td colSpan={MODULES_UI_ENABLED ? 9 : 7} style={{ color: 'var(--slate)', textAlign: 'center', padding: 20 }}>No projects match these filters.</td></tr>
                  )}
                  {filteredProjects.map((p) => {
                    const stage = p.projectStageId != null ? stageInfo.get(p.projectStageId) : undefined;
                    const customer = accName(p.accountId);
                    return (
                      <tr key={p.id}>
                        <td>
                          <div className={styles.cellMain}>{p.name}</div>
                          <div className={styles.cellSub}>{customer}{p.customerPO ? ` · PO ${p.customerPO}` : ''}</div>
                          {/* Created by an employee via "+ Others" on Add Task Line - still
                              under "Pending Classification" until an admin fixes it up. */}
                          {p.needsReview && (
                            <div style={{ fontSize: 'var(--fs-xs)', fontWeight: 600, color: 'var(--amber)', marginTop: 2 }} title="Created by an employee from Add Task Line — assign the real customer, code and billing type, then untick Needs review.">
                              Needs review
                            </div>
                          )}
                        </td>
                        <td>
                          {p.startDate ? (
                            <>
                              <div className={styles.nowrap}>{projectDate(p.startDate)}</div>
                              <div className={`${styles.cellSub} ${styles.nowrap}`}>to {p.endDate ? projectDate(p.endDate) : 'No end'}</div>
                            </>
                          ) : <span style={{ color: 'var(--slate)' }}>Not set</span>}
                        </td>
                        <td title={stage?.description ?? undefined}>
                          {p.projectTypeName ? (
                            <>
                              <div>{p.projectTypeName}</div>
                              <div className={styles.cellSub}>{p.projectStageName ?? 'No stage'}</div>
                            </>
                          ) : <span style={{ color: 'var(--slate)' }}>—</span>}
                        </td>
                        <td>
                          <div>{CLASSIFICATION_LABELS[p.defaultBillable]}</div>
                          {p.billingType && <div className={styles.cellSub}>{p.billingType}</div>}
                        </td>
                        <td>
                          {p.projectLeadEmployeeName || p.projectManagerEmployeeName ? (
                            <div className={styles.peopleGrid}>
                              <span className={styles.peopleLabel}>Lead</span>
                              <span>{p.projectLeadEmployeeName ?? '—'}</span>
                              <span className={styles.peopleLabel}>Project Manager</span>
                              <span>{p.projectManagerEmployeeName ?? '—'}</span>
                            </div>
                          ) : <span style={{ color: 'var(--slate)' }}>—</span>}
                        </td>
                        {MODULES_UI_ENABLED && <td className="num" style={{ textAlign: 'right' }}>{modules.data?.filter((m) => m.projectId === p.id).length ?? 0}</td>}
                        <td><StatusPill status={p.isActive ? 'Active' : 'Inactive'} labels={ACTIVE_STATUS_LABELS} /></td>
                        {MODULES_UI_ENABLED && (
                          <td>
                            {p.projectTypeId != null && (
                              <button
                                className={`${controls.btn} ${controls.sm}`}
                                disabled={mutations.syncProjectModuleTemplate.isPending}
                                onClick={() => handleSyncProjectModules(p)}
                                title={`Pull in any of ${p.projectTypeName ?? 'this project type'}'s Modules/Tasks this project is missing`}
                              >
                                Sync modules
                              </button>
                            )}
                          </td>
                        )}
                        <td className={styles.editCol}><EditButton label={`Edit project ${p.name}`} onClick={() => handleAddOrEditProject(p)} /></td>
                      </tr>
                    );
                  })}
                </tbody>
              </RecordsCard>
            )}

            {tab === 'modtask' && (
              <ModulesTasksPanel
                projects={projects.data ?? []}
                modules={modules.data ?? []}
                tasks={tasks.data ?? []}
                mutations={mutations}
              />
            )}

            {tab === 'ptype' && (
              // PROJECT STAGE (Dec 2026): each type's stages (HR's list). The old
              // module/task template counts and Templates button are hidden (modulesUi.ts).
              // Full width like the other tabs; columns spread evenly (Name 40%,
              // the counts centred). The stage list itself is under the Stages button.
              <RecordsCard count={projectTypes.data?.length ?? 0} tableClassName={styles.typeTable}>
                <colgroup>
                  <col style={{ width: MODULES_UI_ENABLED ? '30%' : '40%' }} />
                  <col style={{ width: MODULES_UI_ENABLED ? '12%' : '20%' }} />
                  {MODULES_UI_ENABLED && <col style={{ width: '12%' }} />}
                  {MODULES_UI_ENABLED && <col style={{ width: '12%' }} />}
                  <col style={{ width: MODULES_UI_ENABLED ? '14%' : '20%' }} />
                  <col style={{ width: '20%' }} />
                </colgroup>
                <thead><tr><th>Name</th><th style={{ textAlign: 'center' }}>Stages</th>{MODULES_UI_ENABLED && <th style={{ textAlign: 'center' }}>Modules</th>}{MODULES_UI_ENABLED && <th style={{ textAlign: 'center' }}>Tasks</th>}<th style={{ textAlign: 'center' }}>Projects using it</th><th /></tr></thead>
                <tbody>
                  {MODULES_UI_ENABLED && projectTypesWithTemplates.isError && (
                    <tr><td colSpan={6} style={{ color: 'var(--clay)', textAlign: 'center', padding: 20 }}>Couldn't load Project Type templates — admin access is required for this tab.</td></tr>
                  )}
                  {projectTypes.data?.map((t) => {
                    const full = projectTypesWithTemplates.data?.find((x) => x.id === t.id);
                    const moduleCount = full?.modules.length ?? 0;
                    const taskCount = full?.modules.reduce((sum, m) => sum + m.tasks.length, 0) ?? 0;
                    const projectCount = projects.data?.filter((p) => p.projectTypeId === t.id).length ?? 0;
                    const stages = stagesByType.get(t.id) ?? [];
                    return (
                      <tr key={t.id}>
                        <td>{t.name}</td>
                        {/* Count only - the list itself is under the Stages button. */}
                        <td className="num" style={{ textAlign: 'center' }}>{stages.length}</td>
                        {MODULES_UI_ENABLED && <td className="num" style={{ textAlign: 'center' }}>{moduleCount}</td>}
                        {MODULES_UI_ENABLED && <td className="num" style={{ textAlign: 'center' }}>{taskCount}</td>}
                        <td className="num" style={{ textAlign: 'center' }}>{projectCount}</td>
                        <td>
                          <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end', alignItems: 'center' }}>
                            <button className={`${controls.btn} ${controls.sm}`} onClick={() => handleManageStages(t)}>Stages</button>
                            {MODULES_UI_ENABLED && <button className={`${controls.btn} ${controls.sm}`} onClick={() => handleManageTemplates(t)}>Templates</button>}
                            <EditButton label={`Edit project type ${t.name}`} onClick={() => handleAddOrEditProjectType(t)} />
                            <button style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--clay)' }} onClick={() => handleDeleteProjectType(t)} title="Delete project type" aria-label={`Delete project type ${t.name}`}>✕</button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </RecordsCard>
            )}

            {tab === 'res' && (
              // RESOURCES (Dec 2026): designation under the name, both approvers in
              // one column (7 columns -> 5).
              <RecordsCard count={filteredEmployees.length} tableClassName={styles.projectTable}>
                <colgroup>
                  <col style={{ width: '27%' }} />
                  <col style={{ width: '12%' }} />
                  <col style={{ width: '26%' }} />
                  <col style={{ width: '15%' }} />
                  <col style={{ width: '8%' }} />
                  <col style={{ width: 160 }} />
                </colgroup>
                <thead><tr><th>Resource</th><th>Department</th><th>Approvers</th><th>Primary client</th><th>Status</th><th /></tr></thead>
                <tbody>
                  {filteredEmployees.length === 0 && (
                    <tr><td colSpan={6} style={{ color: 'var(--slate)', textAlign: 'center', padding: 20 }}>No resources match these filters.</td></tr>
                  )}
                  {filteredEmployees.map((e) => (
                    <ResourceRow
                      key={e.id}
                      employee={e}
                      employeeById={employeeById}
                      isSelf={e.employeeCode.toLowerCase() === myEmployeeCode.toLowerCase()}
                      deptName={deptName}
                      accounts={accounts.data ?? []}
                      onShowError={showError}
                      onEdit={handleEditEmployee}
                      onEditAllocations={handleEditAllocations}
                    />
                  ))}
                </tbody>
              </RecordsCard>
            )}

            {tab === 'palloc' && <ResourceAllocationsPanel />}

            {tab === 'woff' && <WeekOffsPanel />}

            {tab === 'hol' && (
              // HOLIDAY CALENDAR (Nov 2026): year + Carbynetech/client view, grouped by month.
              <HolidayCalendarPanel
                holidays={holidays.data ?? []}
                accounts={accounts.data ?? []}
                onAdd={() => handleAddOrEditHoliday()}
                onEdit={(h) => handleAddOrEditHoliday(h)}
              />
            )}
          </>
        )}
      </div>
    </>
  );
}

function ResourceRow({
  employee, employeeById, isSelf, deptName, accounts, onShowError, onEdit, onEditAllocations,
}: {
  employee: EmployeeDto;
  /** The full employee list, already loaded for this tab - Level 1/Level 2
   * approvers are looked up here instead of two extra API calls per row. */
  employeeById: Map<number, EmployeeDto>;
  /** Hides Deactivate on the signed-in admin's own row (the backend refuses it too). */
  isSelf: boolean;
  deptName: (id: number) => string;
  accounts: AccountDto[];
  onShowError: (err: unknown, fallback: string) => void;
  onEdit: (employee: EmployeeDto) => void;
  onEditAllocations: (employee: { employeeCode: string; fullName: string }) => void;
}) {
  const managerOf = (e: EmployeeDto | undefined) =>
    e && e.managerEmployeeId !== null ? employeeById.get(e.managerEmployeeId) : undefined;
  const manager = managerOf(employee);
  const skipManager = managerOf(manager);
  const { confirm } = useUI();
  const setPrimaryAccount = useSetPrimaryAccount();
  const deactivate = useDeactivateEmployee();
  const reactivate = useReactivateEmployee();

  function handleChange(value: string) {
    const accountId = value === '' ? null : Number(value);
    setPrimaryAccount.mutate(
      { employeeCode: employee.employeeCode, accountId },
      { onError: (err) => onShowError(err, "Could not update this resource's primary client") },
    );
  }

  async function handleDeactivate() {
    const confirmed = await confirm({
      title: 'Deactivate Employee',
      message: `Deactivate ${employee.fullName}? They will no longer be able to sign in, and anyone reporting directly to them will be moved up to ${manager?.fullName ?? 'their manager'}. This does not delete any of their historical timesheet data.`,
      confirmLabel: 'Deactivate',
      danger: true,
    });
    if (!confirmed) return;
    deactivate.mutate(employee.employeeCode, { onError: (err) => onShowError(err, 'Could not deactivate this employee') });
  }

  function handleReactivate() {
    reactivate.mutate(employee.employeeCode, { onError: (err) => onShowError(err, 'Could not reactivate this employee') });
  }

  return (
    <tr style={{ opacity: employee.isActive ? 1 : 0.55 }}>
      <td>
        <span className={styles.cellMain}>{employee.fullName}</span>
        {employee.isAtClientLocation && (
          <span className={styles.clientTag} title="Works at client location - no timesheet, left out of Reports, Team Compliance, Effective Hours and reminders.">At client location</span>
        )}
        {employee.designation && <div className={styles.cellSub}>{employee.designation}</div>}
      </td>
      <td>{deptName(employee.departmentId)}</td>
      <td>
        <div className={styles.peopleGrid}>
          <span className={styles.peopleLabel}>Level 1</span>
          <span>{manager?.fullName ?? '—'}</span>
          <span className={styles.peopleLabel}>Level 2</span>
          <span>{skipManager?.fullName ?? '—'}</span>
        </div>
      </td>
      <td>
        <select
          className={controls.select}
          value={employee.primaryAccountId ?? ''}
          onChange={(e) => handleChange(e.target.value)}
          disabled={setPrimaryAccount.isPending || !employee.isActive}
          style={{ fontSize: 12, width: '100%' }}
          title={accounts.find((a) => a.id === employee.primaryAccountId)?.name ?? 'No client set'}
        >
          <option value="">No client set</option>
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>{a.name}</option>
          ))}
        </select>
      </td>
      <td><StatusPill status={employee.isActive ? 'Active' : 'Inactive'} labels={ACTIVE_STATUS_LABELS} /></td>
      <td>
        <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end', alignItems: 'center' }}>
          <EditButton label={`Edit employee ${employee.fullName}`} onClick={() => onEdit(employee)} disabled={!employee.isActive} />
          <button className={`${controls.btn} ${controls.sm}`} onClick={() => onEditAllocations(employee)}>
            Projects
          </button>
          {isSelf ? <span style={{ width: 30, flex: 'none' }} aria-hidden /> : employee.isActive ? (
            <EditButton icon="userX" tone="danger" label={`Deactivate ${employee.fullName}`} onClick={handleDeactivate} disabled={deactivate.isPending} />
          ) : (
            <EditButton icon="userCheck" tone="ok" label={`Reactivate ${employee.fullName}`} onClick={handleReactivate} disabled={reactivate.isPending} />
          )}
        </div>
      </td>
    </tr>
  );
}

/** Wraps EmployeeEditDrawer with the save mutation it needs - same split as
 * EmployeeAllocationsEditor below, so the drawer itself stays presentational
 * and "Saving…" state stays live (a drawer body is frozen once opened). */
function EmployeeEditor({
  employee, departments, employees, onClose, onShowError,
}: {
  employee: EmployeeDto;
  departments: DepartmentDto[];
  employees: EmployeeDto[];
  onClose: () => void;
  onShowError: (err: unknown, fallback: string) => void;
}) {
  const updateEmployee = useUpdateEmployee();
  const { toast } = useUI();

  return (
    <EmployeeEditDrawer
      employee={employee}
      departments={departments}
      employees={employees}
      isSaving={updateEmployee.isPending}
      onCancel={onClose}
      onSave={(body) => {
        updateEmployee.mutate(
          { employeeCode: employee.employeeCode, body },
          {
            onSuccess: () => { onClose(); toast('Employee updated', 'ok'); },
            onError: (err) => onShowError(err, 'Could not update this employee'),
          },
        );
      }}
    />
  );
}

/** Wraps EmployeeAllocationsDrawer with the data fetch + save mutation it
 * needs — kept out of the drawer component itself so that stays presentational. */
function EmployeeAllocationsEditor({
  employeeCode, employeeName, projects, onClose, onShowError,
}: {
  employeeCode: string;
  employeeName: string;
  projects: ProjectDto[];
  onClose: () => void;
  onShowError: (err: unknown, fallback: string) => void;
}) {
  const { data: currentAllocations, isLoading } = useEmployeeProjectAllocations(employeeCode);
  const setAllocations = useSetEmployeeProjectAllocations();
  const { toast } = useUI();

  function handleSave(allocations: EmployeeProjectAllocationInput[]) {
    setAllocations.mutate(
      { employeeCode, body: { allocations } },
      {
        onSuccess: () => { onClose(); toast('Project allocations updated', 'ok'); },
        onError: (err) => onShowError(err, 'Could not update project allocations'),
      },
    );
  }

  return (
    <EmployeeAllocationsDrawer
      employeeName={employeeName}
      projects={projects}
      currentAllocations={currentAllocations}
      isLoading={isLoading}
      isSaving={setAllocations.isPending}
      onSave={handleSave}
      onCancel={onClose}
    />
  );
}

/** Admin reporting: resource count per project, with a drill-down to the
 * actual allocated employees on demand. Loads independently of the rest of
 * the page (own loading/error state) since it's a separate report query. */
function ResourceAllocationsPanel() {
  const { data, isLoading, isError } = useProjectResourceAllocations();

  if (isLoading) return null;
  if (isError) return <Banner kind="reject">Couldn't load resource allocations — check that you have admin access.</Banner>;

  return (
    <RecordsCard count={data?.length ?? 0}>
      <thead><tr><th>Project</th><th style={{ textAlign: 'right' }}>Resources</th><th className={styles.editCol} /></tr></thead>
      <tbody>
        {data?.map((row) => <ProjectAllocationRow key={row.projectId} row={row} />)}
      </tbody>
    </RecordsCard>
  );
}

function ProjectAllocationRow({ row }: { row: { projectId: number; projectCode: string; projectName: string; resourceCount: number } }) {
  const [expanded, setExpanded] = useState(false);
  const { data: allocated, isLoading } = useAllocatedEmployees(expanded ? row.projectId : undefined);

  return (
    <>
      <tr>
        <td>{row.projectName}</td>
        <td className="num" style={{ textAlign: 'right' }}>{row.resourceCount}</td>
        <td className={styles.editCol}>
          <button className={styles.editBtn} onClick={() => setExpanded((e) => !e)} aria-expanded={expanded} aria-label={`${expanded ? 'Hide' : 'Show'} employees on ${row.projectName}`}>{expanded ? '▾' : '▸'}</button>
        </td>
      </tr>
      {expanded && (
        <tr>
          <td colSpan={3} style={{ background: 'var(--paperAlt)', padding: '10px 14px' }}>
            {isLoading && <span style={{ fontSize: 'var(--fs-sm)', color: 'var(--slate)' }}>Loading…</span>}
            {allocated && allocated.length === 0 && <span style={{ fontSize: 'var(--fs-sm)', color: 'var(--slate)' }}>No employees allocated.</span>}
            {allocated && allocated.length > 0 && (
              // One employee per line: number, name, code, department.
              <ol style={{ margin: 0, paddingLeft: 22, display: 'flex', flexDirection: 'column', gap: 4 }}>
                {[...allocated].sort((a, b) => a.fullName.localeCompare(b.fullName)).map((e) => (
                  <li key={e.employeeId} style={{ fontSize: 12.5 }}>
                    <span style={{ display: 'inline-block', minWidth: 240 }}>{e.fullName}</span>
                    <span style={{ display: 'inline-block', minWidth: 90, color: 'var(--slate)' }}>{e.employeeCode}</span>
                    <span style={{ color: 'var(--slate)' }}>{e.departmentName}</span>
                  </li>
                ))}
              </ol>
            )}
          </td>
        </tr>
      )}
    </>
  );
}

/** Small drawer body shown when deleting a Project Type that Projects still
 * reference — picks the replacement they all get reassigned to before the
 * delete proceeds (see MasterDataService.DeleteProjectTypeAsync). */
function ReplacementPicker({
  typeName, options, onConfirm, onCancel,
}: {
  typeName: string;
  options: ProjectTypeDto[];
  onConfirm: (replacementId: number) => void;
  onCancel: () => void;
}) {
  const [replacementId, setReplacementId] = useState<number | ''>('');

  return (
    <div>
      <div className={controls.hint} style={{ marginBottom: 10 }}>
        One or more Projects still use "{typeName}". Pick a Project Type to reassign them to — this only changes
        which type those Projects point to; their existing Modules and Tasks are untouched.
      </div>
      <div className={controls.field}>
        <label>Reassign affected projects to <span className={controls.req}>*</span></label>
        <select className={controls.select} value={replacementId} onChange={(e) => setReplacementId(e.target.value ? Number(e.target.value) : '')}>
          <option value="">Select a Project Type</option>
          {options.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
        </select>
      </div>
      <div className={drawerStyles.footer}>
        <button
          className={`${controls.btn} ${controls.pri}`}
          disabled={replacementId === ''}
          onClick={() => { if (replacementId !== '') onConfirm(replacementId); }}
        >
          Reassign & delete
        </button>
        <button className={controls.btn} onClick={onCancel}>Cancel</button>
      </div>
    </div>
  );
}
