import { http } from './httpClient';
import type {
  AccountDto, CreateAccountRequest, UpdateAccountRequest, SaveDepartmentRequest,
  CreateHolidayRequest, UpdateHolidayRequest, HolidayDto,
  CreateModuleRequest, UpdateModuleRequest,
  CreateProjectRequest, UpdateProjectRequest,
  CreateTaskRequest, UpdateTaskRequest,
  DepartmentDto, LocationDto, ModuleDto, ProjectDto, WorkTaskDto,
  ProjectTypeDto, ProjectTypeWithTemplateDto,
  CreateProjectTypeRequest, UpdateProjectTypeRequest, DeleteProjectTypeRequest,
  ProjectTypeModuleTemplateDto, CreateProjectTypeModuleTemplateRequest, UpdateProjectTypeModuleTemplateRequest,
  ProjectTypeTaskTemplateDto, CreateProjectTypeTaskTemplateRequest, UpdateProjectTypeTaskTemplateRequest,
  ProjectTypeStageDto, CreateProjectTypeStageRequest, UpdateProjectTypeStageRequest,
  QuickAddProjectRequest, QuickAddModuleRequest, QuickAddTaskRequest,
  ProjectResourceAllocationDto, AllocatedEmployeeDto,
  MasterDataUsageDto,
} from './types';

export const masterDataApi = {
  // ---- Reads ----
  getDepartments: () => http.get<DepartmentDto[]>('/api/masterdata/departments'),
  getLocations: () => http.get<LocationDto[]>('/api/masterdata/locations'),
  getAccounts: () => http.get<AccountDto[]>('/api/masterdata/accounts'),
  getProjects: () => http.get<ProjectDto[]>('/api/masterdata/projects'),
  getModules: (projectId?: number) =>
    http.get<ModuleDto[]>(`/api/masterdata/modules${projectId ? `?projectId=${projectId}` : ''}`),
  getTasks: (moduleId?: number) =>
    http.get<WorkTaskDto[]>(`/api/masterdata/tasks${moduleId ? `?moduleId=${moduleId}` : ''}`),
  getHolidays: () => http.get<HolidayDto[]>('/api/masterdata/holidays'),
  getProjectTypes: () => http.get<ProjectTypeDto[]>('/api/masterdata/project-types'),
  getProjectTypeWithTemplate: (projectTypeId: number) =>
    http.get<ProjectTypeWithTemplateDto>(`/api/masterdata/project-types/${projectTypeId}/template`),
  /** Admin-only - full Level-1/Level-2 tree for every Project Type at once,
   * for the template management screen. */
  getProjectTypesWithTemplates: () => http.get<ProjectTypeWithTemplateDto[]>('/api/masterdata/project-types/with-templates'),

  // ---- Project-wise resource allocation reporting (Admin only) ----
  getProjectResourceAllocations: () =>
    http.get<ProjectResourceAllocationDto[]>('/api/masterdata/projects/resource-allocations'),
  getAllocatedEmployees: (projectId: number) =>
    http.get<AllocatedEmployeeDto[]>(`/api/masterdata/projects/${projectId}/allocated-employees`),

  // ---- Mutations (Admin only — backend enforces this regardless) ----
  createDepartment: (body: SaveDepartmentRequest) => http.post<DepartmentDto>('/api/masterdata/departments', body),
  updateDepartment: (id: number, body: SaveDepartmentRequest) => http.put<DepartmentDto>(`/api/masterdata/departments/${id}`, body),
  createAccount: (body: CreateAccountRequest) => http.post<AccountDto>('/api/masterdata/accounts', body),
  updateAccount: (id: number, body: UpdateAccountRequest) => http.put<AccountDto>(`/api/masterdata/accounts/${id}`, body),

  createProject: (body: CreateProjectRequest) => http.post<ProjectDto>('/api/masterdata/projects', body),
  updateProject: (id: number, body: UpdateProjectRequest) => http.put<ProjectDto>(`/api/masterdata/projects/${id}`, body),
  // Re-syncs an already-classified project's Modules/Tasks from its Project
  // Type template (merge-only — adds what's missing, changes nothing else).
  syncProjectModuleTemplate: (id: number) => http.post<ProjectDto>(`/api/masterdata/projects/${id}/sync-template`),

  createModule: (body: CreateModuleRequest) => http.post<ModuleDto>('/api/masterdata/modules', body),
  updateModule: (id: number, body: UpdateModuleRequest) => http.put<ModuleDto>(`/api/masterdata/modules/${id}`, body),

  createTask: (body: CreateTaskRequest) => http.post<WorkTaskDto>('/api/masterdata/tasks', body),
  updateTask: (id: number, body: UpdateTaskRequest) => http.put<WorkTaskDto>(`/api/masterdata/tasks/${id}`, body),

  // A Module / Task Type can only be deleted while no timesheet line uses it -
  // the usage call tells the screen which case it's in before asking.
  getModuleUsage: (id: number) => http.get<MasterDataUsageDto>(`/api/masterdata/modules/${id}/usage`),
  getTaskUsage: (id: number) => http.get<MasterDataUsageDto>(`/api/masterdata/tasks/${id}/usage`),
  deleteModule: (id: number) => http.delete<void>(`/api/masterdata/modules/${id}`),
  deleteTask: (id: number) => http.delete<void>(`/api/masterdata/tasks/${id}`),

  createHoliday: (body: CreateHolidayRequest) => http.post<HolidayDto>('/api/masterdata/holidays', body),
  updateHoliday: (id: number, body: UpdateHolidayRequest) => http.put<HolidayDto>(`/api/masterdata/holidays/${id}`, body),
  deleteHoliday: (id: number) => http.delete<void>(`/api/masterdata/holidays/${id}`),
  // REMOVE (Nov 2026): the backend refuses (with the reason) while anything still uses the record.
  deleteDepartment: (id: number) => http.delete<void>(`/api/masterdata/departments/${id}`),
  deleteAccount: (id: number) => http.delete<void>(`/api/masterdata/accounts/${id}`),
  deleteProject: (id: number) => http.delete<void>(`/api/masterdata/projects/${id}`),

  // ---- Project Type template management (Admin only) ----
  createProjectType: (body: CreateProjectTypeRequest) => http.post<ProjectTypeDto>('/api/masterdata/project-types', body),
  updateProjectType: (id: number, body: UpdateProjectTypeRequest) => http.put<ProjectTypeDto>(`/api/masterdata/project-types/${id}`, body),
  /** Fails with a clear error if any Project/Module still uses this type and
   * no replacementProjectTypeId was supplied — see DeleteProjectTypeRequest. */
  deleteProjectType: (id: number, body: DeleteProjectTypeRequest) => http.delete<void>(`/api/masterdata/project-types/${id}`, body),

  createModuleTemplate: (body: CreateProjectTypeModuleTemplateRequest) =>
    http.post<ProjectTypeModuleTemplateDto>('/api/masterdata/project-types/module-templates', body),
  updateModuleTemplate: (id: number, body: UpdateProjectTypeModuleTemplateRequest) =>
    http.put<ProjectTypeModuleTemplateDto>(`/api/masterdata/project-types/module-templates/${id}`, body),
  deleteModuleTemplate: (id: number) => http.delete<void>(`/api/masterdata/project-types/module-templates/${id}`),

  createTaskTemplate: (body: CreateProjectTypeTaskTemplateRequest) =>
    http.post<ProjectTypeTaskTemplateDto>('/api/masterdata/project-types/task-templates', body),
  updateTaskTemplate: (id: number, body: UpdateProjectTypeTaskTemplateRequest) =>
    http.put<ProjectTypeTaskTemplateDto>(`/api/masterdata/project-types/task-templates/${id}`, body),
  deleteTaskTemplate: (id: number) => http.delete<void>(`/api/masterdata/project-types/task-templates/${id}`),

  // ---- PROJECT STAGE (Dec 2026): HR's stages per project type ----
  getProjectTypeStages: () => http.get<ProjectTypeStageDto[]>('/api/masterdata/project-types/stages'),
  createProjectTypeStage: (body: CreateProjectTypeStageRequest) =>
    http.post<ProjectTypeStageDto>('/api/masterdata/project-types/stages', body),
  updateProjectTypeStage: (id: number, body: UpdateProjectTypeStageRequest) =>
    http.put<ProjectTypeStageDto>(`/api/masterdata/project-types/stages/${id}`, body),
  deleteProjectTypeStage: (id: number) => http.delete<void>(`/api/masterdata/project-types/stages/${id}`),

  // ---- "Others" quick-add (Add Task Line — any authenticated employee) ----
  // NOTE: these paths match the actual backend controller
  // (projects/quick-add, modules/quick-add, tasks/quick-add) - not the
  // quick-add/project style some branches assumed.
  quickAddProject: (body: QuickAddProjectRequest) => http.post<ProjectDto>('/api/masterdata/projects/quick-add', body),
  quickAddModule: (body: QuickAddModuleRequest) => http.post<ModuleDto>('/api/masterdata/modules/quick-add', body),
  quickAddTask: (body: QuickAddTaskRequest) => http.post<WorkTaskDto>('/api/masterdata/tasks/quick-add', body),
};
