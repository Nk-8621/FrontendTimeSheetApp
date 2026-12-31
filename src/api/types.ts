// Mirrors Meridian.Application.DTOs exactly — field names match the JSON
// the .NET API actually returns (camelCase), not the frontend's older
// wireframe-derived short-key types in types/meridian.ts. Keeping these
// separate makes it obvious which types describe "what the server sends"
// vs. "how the UI labels things" (NAV_GROUPS, DAY_TYPE_LABELS, etc. stay
// frontend-only concerns).

export interface DepartmentDto {
  id: number;
  code: string;
  name: string;
  parentDepartmentId: number | null;
}

export interface LocationDto {
  id: number;
  code: string;
  name: string;
}

export interface AccountDto {
  id: number;
  departmentId: number;
  name: string;
  accountType: 'Customer' | 'Internal';
  /** CLIENT WEEK OFF (Nov 2026): the client's default week off, e.g. ['Sat', 'Sun']. */
  weekOffDays: string[];
}

export interface ProjectDto {
  id: number;
  accountId: number;
  code: string;
  name: string;
  defaultBillable: TimeEntryClassification;
  isActive: boolean;
  projectTypeId: number | null;
  projectTypeName: string | null;
  /** Free-text technology tag (e.g. "Digital IOT", "Analytics") - no fixed list. */
  projectTech: string | null;
  billingType: string | null;
  customerPO: string | null;
  notes: string | null;
  /** True for a project auto-created via the "Others" quick-add flow -
   * missing a real Account/Code/BillingType until admin fills them in. */
  needsReview: boolean;
  projectLeadEmployeeId: number | null;
  projectLeadEmployeeName: string | null;
  projectManagerEmployeeId: number | null;
  projectManagerEmployeeName: string | null;
  deliveryHeadEmployeeId: number | null;
  deliveryHeadEmployeeName: string | null;
  /** Project dates (yyyy-mm-dd). User stories and hours must fall inside them.
   * endDate null = no end date yet. Older projects may have no start date. */
  startDate: string | null;
  endDate: string | null;
  /** PROJECT STAGE (Dec 2026): the project's current stage, set by admin -
   * one of its project type's stages. Null = not set. */
  projectStageId?: number | null;
  projectStageName?: string | null;
}

export interface ModuleDto {
  id: number;
  projectId: number;
  name: string;
  projectTypeId: number | null;
  projectTypeCode: string | null;
}

export interface WorkTaskDto {
  id: number;
  moduleId: number;
  name: string;
}

// ---- Project Type + its Level-1/Level-2 template ----

export interface ProjectTypeDto {
  id: number;
  code: string;
  name: string;
}

export interface ProjectTypeTaskTemplateDto {
  id: number;
  name: string;
  sortOrder: number;
}

export interface ProjectTypeModuleTemplateDto {
  id: number;
  name: string;
  sortOrder: number;
  tasks: ProjectTypeTaskTemplateDto[];
}

/** Full tree for the admin Project Type template-management screen. */
export interface ProjectTypeWithTemplateDto {
  id: number;
  code: string;
  name: string;
  modules: ProjectTypeModuleTemplateDto[];
}

export interface CreateProjectTypeRequest {
  code: string;
  name: string;
}
export interface UpdateProjectTypeRequest {
  code?: string;
  name?: string;
}
/** Deleting a Project Type that any Project/Module still uses requires
 * picking a replacement up front - every affected Project/Module gets
 * reassigned to replacementProjectTypeId before the delete proceeds. */
export interface DeleteProjectTypeRequest {
  replacementProjectTypeId?: number | null;
}

export interface CreateProjectTypeModuleTemplateRequest {
  projectTypeId: number;
  name: string;
  sortOrder: number;
}
export interface UpdateProjectTypeModuleTemplateRequest {
  name?: string;
  sortOrder?: number;
}
export interface CreateProjectTypeTaskTemplateRequest {
  projectTypeModuleTemplateId: number;
  name: string;
  sortOrder: number;
}
export interface UpdateProjectTypeTaskTemplateRequest {
  name?: string;
  sortOrder?: number;
}

/** PROJECT STAGE (Dec 2026): one of HR's stages for a project type. */
export interface ProjectTypeStageDto {
  id: number;
  projectTypeId: number;
  name: string;
  description: string | null;
  sortOrder: number;
}
/** sortOrder left out = added at the end of that type's list. */
export interface CreateProjectTypeStageRequest {
  projectTypeId: number;
  name: string;
  description?: string | null;
  sortOrder?: number;
}
/** Left out = unchanged. description "" = clear it. */
export interface UpdateProjectTypeStageRequest {
  name?: string;
  description?: string;
  sortOrder?: number;
}

// ---- Admin-only create/update requests (Master Data screen) ----

/** Create and edit both send every field. parentDepartmentId null = top-level. */
export interface SaveDepartmentRequest {
  code: string;
  name: string;
  parentDepartmentId: number | null;
}
export interface CreateAccountRequest {
  departmentId: number;
  name: string;
  accountType: 'Customer' | 'Internal';
  weekOffDays?: string[]; // left out = Sat, Sun
}
export interface UpdateAccountRequest {
  departmentId?: number;
  name?: string;
  accountType?: 'Customer' | 'Internal';
  weekOffDays?: string[]; // left out = unchanged
}

export interface CreateProjectRequest {
  accountId: number;
  code: string;
  name: string;
  defaultBillable: TimeEntryClassification;
  /** PROJECT STAGE (Dec 2026): no longer creates Modules/Tasks from the
   * type's template. */
  projectTypeId?: number | null;
  projectTech?: string | null;
  billingType?: string | null;
  customerPO?: string | null;
  notes?: string | null;
  projectLeadEmployeeId?: number | null;
  projectManagerEmployeeId?: number | null;
  deliveryHeadEmployeeId?: number | null;
  /** Required for a new project. */
  startDate?: string | null;
  endDate?: string | null;
  /** Optional - must be one of the project type's stages. */
  projectStageId?: number | null;
}
/** projectTypeId is retroactive-classification-only — the backend applies
 * it ONLY when the project currently has no projectTypeId (one created
 * before this feature, or without one). It does not affect a project that
 * already has a projectTypeId - that can no longer be changed. */
export interface UpdateProjectRequest {
  accountId?: number;
  code?: string;
  name?: string;
  defaultBillable?: TimeEntryClassification;
  isActive?: boolean;
  projectTypeId?: number | null;
  projectTech?: string | null;
  billingType?: string | null;
  customerPO?: string | null;
  notes?: string | null;
  needsReview?: boolean;
  projectLeadEmployeeId?: number | null;
  projectManagerEmployeeId?: number | null;
  deliveryHeadEmployeeId?: number | null;
  /** Left out = unchanged. */
  startDate?: string | null;
  endDate?: string | null;
  /** True = remove the end date (project has no end date). */
  clearEndDate?: boolean;
  /** Left out = unchanged. */
  projectStageId?: number | null;
  /** True = remove the project's stage. */
  clearProjectStage?: boolean;
}

export interface CreateModuleRequest {
  projectId: number;
  name: string;
  projectTypeId?: number | null;
}
export interface UpdateModuleRequest {
  name?: string;
  projectTypeId?: number | null;
}

/** How many timesheet lines use a Module or Task Type. 0 = it can be deleted;
 * above 0, renaming it also changes the name on those existing lines. */
export interface MasterDataUsageDto {
  timeEntryCount: number;
}

export interface CreateTaskRequest {
  moduleId: number;
  name: string;
}
export interface UpdateTaskRequest {
  name?: string;
}

/** Self-service "Others" quick-add (Add Task Line, employee-reachable). The
 * created Project lands in the "Pending Classification" internal account,
 * flagged needsReview, for an admin to properly classify later. */
export interface QuickAddProjectRequest {
  name: string;
}
/** Not part of any Project Type's template - projectTypeId stays null on
 * the created Module. */
export interface QuickAddModuleRequest {
  projectId: number;
  name: string;
}
export interface QuickAddTaskRequest {
  moduleId: number;
  name: string;
}

export interface CreateHolidayRequest {
  holidayDate: string;
  name: string;
  location: string;
  /** Null/omitted = company-wide holiday. */
  accountId?: number | null;
}
export interface UpdateHolidayRequest {
  id: number;
  holidayDate: string;
  name?: string;
  location?: string;
  /** Null/omitted leaves the client scope unchanged on the backend - send
   * clearAccountId: true to turn a client-specific holiday company-wide. */
  accountId?: number | null;
  clearAccountId?: boolean;
}

export interface HolidayDto {
  holidayId: number;
  date: string;
  name: string;
  location: string;
  accountId: number | null;
}

// ---- Project-wise resource allocation (admin reporting) ----

export interface ProjectResourceAllocationDto {
  projectId: number;
  projectCode: string;
  projectName: string;
  resourceCount: number;
}
export interface AllocatedEmployeeDto {
  employeeId: number;
  employeeCode: string;
  fullName: string;
  departmentName: string;
}

/** One row in a bulk project-allocation request — the admin picks the
 * project AND, mandatorily, its Classification + BillingCategory together
 * (see BillingClassificationRules on the backend). The employee no longer
 * picks these per timesheet line — TimesheetService derives them from
 * whichever allocation matches the line's project. */
export interface EmployeeProjectAllocationInput {
  projectId: number;
  classification: TimeEntryClassification;
  billingCategory: TimeEntryBillingCategory | null;
}

/** One of an employee's current project allocations, with the admin-set
 * Classification/BillingCategory and enough project detail to display it
 * without a second round trip. */
export interface EmployeeProjectAllocationDto {
  projectId: number;
  projectCode: string;
  projectName: string;
  classification: TimeEntryClassification;
  billingCategory: TimeEntryBillingCategory | null;
}

export interface SetEmployeeProjectAllocationsRequest {
  allocations: EmployeeProjectAllocationInput[];
}

export interface EmployeeDto {
  id: number;
  employeeCode: string;
  fullName: string;
  initials: string;
  departmentId: number;
  locationId: number;
  designation: string;
  grade: string | null;
  managerEmployeeId: number | null;
  managerName: string | null;
  isActive: boolean;
  primaryAccountId: number | null;
  email: string | null;
  /** CLIENT LOCATION (Dec 2026): works at a client location - no timesheet,
   * left out of Reports, Team Compliance, Effective Hours and reminders. */
  isAtClientLocation?: boolean;
  /** WELCOME EMAIL (Dec 2026): only on the create response - Sent, NoEmail,
   * NotConfigured, NotInTestGroup or Failed. */
  welcomeEmail?: string;
  /** TEAM AND SKILLS (Dec 2026): optional tech team, e.g. ".NET". */
  team?: string | null;
  /** TEAM AND SKILLS (Dec 2026): optional, comma-separated, e.g. ".NET, React, SQL". */
  skills?: string | null;
}

/** Admin edit of an existing employee (Resources tab › Edit). All fields are
 * sent every time. Employee code and Internal/External can't be changed. */
export interface UpdateEmployeeRequest {
  fullName: string;
  email: string;
  designation: string;
  departmentId: number;
  managerEmployeeCode: string;
  /** CLIENT LOCATION (Dec 2026) */
  isAtClientLocation: boolean;
  /** TEAM AND SKILLS (Dec 2026): "" clears. Skills = comma-separated. */
  team?: string;
  skills?: string;
}

/** Monday..Sunday, matching the backend's HoursByDay array order. */
export type WeekHours = [number, number, number, number, number, number, number];

export type TimeEntryClassification = 'Billable' | 'NonBillable' | 'PartialBillable';
/** HOURLY / SHADOW (Dec 2026): 'Hourly' (Billable, Partial billable) and 'Shadow' (Non-billable,
 * shown as "Shadow Resource" - the column holds 10 characters). */
export type TimeEntryBillingCategory = 'AMS' | 'T&M' | 'FB' | 'OH' | 'Hourly' | 'Shadow';

export interface TimeEntryDto {
  id: number;
  employeeCode: string;
  weekStartDate: string; // ISO date, e.g. "2026-07-27"
  projectId: number;
  moduleId: number;
  taskId: number;
  classification: TimeEntryClassification;
  billingCategory: TimeEntryBillingCategory | null;
  note: string | null;
  hoursByDay: WeekHours;
  /** Set when this line is a task under a user story - `note` is then the task name. */
  userStoryId: number | null;
  userStoryName: string | null;
  /** The story's dates (YYYY-MM-DD) - days outside them are locked for this line. */
  userStoryStartDate: string | null;
  userStoryEndDate: string | null;
}

export interface CreateTimeEntryRequest {
  projectId: number;
  moduleId: number;
  taskId: number;
  classification: TimeEntryClassification;
  billingCategory: string | null;
  note: string | null;
  hoursByDay: WeekHours;
}

export interface UpdateTimeEntryRequest {
  projectId?: number;
  moduleId?: number;
  taskId?: number;
  classification?: TimeEntryClassification | null;
  billingCategory?: string | null;
  note?: string | null;
  hoursByDay?: WeekHours;
  /** Moves a story task to another of the employee's user stories. */
  userStoryId?: number;
}

export interface UserStoryDto {
  id: number;
  name: string;
  projectId: number;
  projectName: string;
  /** First and last day the story runs (YYYY-MM-DD). */
  startDate: string;
  endDate: string;
  isActive: boolean;
  createdAt: string;
  /** Tasks logged under the story in any week. The story can be deleted only when this is 0. */
  taskCount: number;
}

/** REMOVE FROM WEEK (Dec 2026): what the delete button did - deleted, or only taken off the
 * selected week (startDate / endDate = the story's new dates). */
export interface DeleteUserStoryResultDto {
  deleted: boolean;
  startDate: string | null;
  endDate: string | null;
}

export interface CreateUserStoryRequest {
  name: string;
  /** null = no project (only for employees with no allocated projects) - the
   * story then goes to their department's "Internal Work" project. */
  projectId: number | null;
  startDate: string;
  endDate: string;
  /** Set when the name was picked from the manager's project story names. */
  projectStoryNameId?: number | null;
}

/** A user story name a manager (or admin) added for a project, so the team
 * on that project can pick it instead of typing their own. */
export interface ProjectStoryNameDto {
  id: number;
  projectId: number;
  name: string;
  isActive: boolean;
  createdByName: string | null;
  /** How many employees have made a story from this name. */
  usedByEmployees: number;
}

/** A project the signed-in manager/admin can add story names for. */
export interface ManagedProjectDto {
  projectId: number;
  projectName: string;
  clientName: string;
  startDate: string | null;
  endDate: string | null;
  storyNames: ProjectStoryNameDto[];
}

export interface CreateProjectStoryNameRequest {
  projectId: number;
  name: string;
}

/** Left out = unchanged. */
export interface UpdateProjectStoryNameRequest {
  name?: string;
  isActive?: boolean;
}

/** Edit a story's name and dates - the project can't change. */
export interface UpdateUserStoryRequest {
  name: string;
  startDate: string;
  endDate: string;
}

export interface CreateStoryTaskRequest {
  userStoryId: number;
  taskName: string;
  hoursByDay: WeekHours;
}

export type ApiDayType = 'W' | 'WFH' | 'L' | 'LH' | 'H' | 'O' | 'OD';

export interface DayTypeDto {
  date: string;
  dayType: ApiDayType;
  capacityHours: number;
  /** Only set when dayType is 'LH' - which half-day leave request drove it. */
  requestType?: DayTypeRequestType | null;
  /** Day status (Nov 2026): true when the employee can switch this day between Working / Leave / WFH. */
  canChange?: boolean;
}

export type WeekStatusDto = 'Draft' | 'PendingL1' | 'PendingL2' | 'Approved' | 'Rejected';

export interface ApprovalEventDto {
  text: string;
  meta: string | null;
  status: 'Ok' | 'Pending' | 'Rejected' | null;
  timestamp: string;
}

export interface WeekRecordDto {
  employeeCode: string;
  weekStartDate: string;
  status: WeekStatusDto;
  submittedAt: string | null;
  rejectedByName: string | null;
  rejectionReason: string | null;
  trail: ApprovalEventDto[];
}

export type DayTypeRequestType = 'WFH' | 'LeaveFirstHalf' | 'LeaveSecondHalf' | 'LeaveFull' | 'OnDuty' | 'CompOffFirstHalf' | 'CompOffSecondHalf' | 'CompOffFull' | 'UnpaidFirstHalf' | 'UnpaidSecondHalf' | 'UnpaidFull';
export type DayTypeRequestStatus = 'Pending' | 'Approved' | 'Rejected';

export interface DayTypeRequestDto {
  id: number;
  employeeCode: string;
  employeeName: string;
  requestDate: string;
  requestType: DayTypeRequestType;
  status: DayTypeRequestStatus;
  note: string | null;
  submittedAt: string;
  approverName: string | null;
  decidedAt: string | null;
  decisionComment: string | null;
}

export interface CreateDayTypeRequestRequest {
  date: string;
  requestType: DayTypeRequestType;
  note: string | null;
}

export interface DecideDayTypeRequestRequest {
  comment: string | null;
}

export interface WeekSummaryDto {
  week: WeekRecordDto;
  entries: TimeEntryDto[];
  dayTypes: DayTypeDto[];
  totalHours: number;
  billableHours: number;
  partialBillableHours: number;
  capacityHours: number;
  dayTypeRequests: DayTypeRequestDto[];
}

export interface WeekHistoryItemDto {
  weekStartDate: string;
  status: WeekStatusDto;
  totalHours: number;
  billableHours: number;
  partialBillableHours: number;
  submittedAt: string | null;
  /** ALL TIMESHEETS (Dec 2026): Non-billable hours and leave days that week. */
  nonBillableHours?: number;
  leaveDays?: number;
}

export interface NotificationDto {
  id: number;
  title: string;
  message: string;
  kind: 'Warning' | 'Info' | 'Risk';
  createdAt: string;
  readAt: string | null;
  isBroadcast: boolean;
}

export interface TeamComplianceRowDto {
  employeeCode: string;
  fullName: string;
  designation: string;
  departmentName: string;
  status: string; // NotStarted, Draft, PendingL1, PendingL2, Approved, Rejected
  totalHours: number;
  hasLogged: boolean;
  dailyHours: WeekHours;
  dailyDayTypes: ApiDayType[];
  dailyLeaveHalf: (DayTypeRequestType | null)[]; // "LeaveFirstHalf"/"LeaveSecondHalf" where dailyDayTypes is 'LH', else null
  capacityHours: number;
  billableHours: number;
  partialBillableHours: number;
  nonBillableHours: number;
  /** NEVER NOTIFY (Dec 2026): never offered in the Notify box. */
  excludedFromNotify?: boolean;
  /** REPORTING MANAGER (Dec 2026): the employee's direct manager. */
  managerName?: string | null;
  /** TEAM AND SKILLS (Dec 2026): shown under the name and matched by the search. */
  team?: string | null;
  skills?: string | null;
}

/** One logged line, with every level of the hierarchy resolved to a display
 * name — backs the Approval Queue's expandable row detail. */
export interface ApprovalQueueLineDto {
  departmentCode: string;
  accountName: string;
  accountType: string;
  projectName: string;
  projectCode: string;
  moduleName: string;
  taskName: string;
  classification: TimeEntryClassification;
  billingCategory: TimeEntryBillingCategory | null;
  hoursByDay: WeekHours;
  note: string | null;
}

/** One week in an approver's queue — flags, billable split, and full line
 * detail all in one object (no separate per-row fetches needed). */
export interface ApprovalQueueItemDto {
  employeeCode: string;
  fullName: string;
  designation: string;
  departmentName: string;
  weekStartDate: string;
  submittedAt: string | null;
  status: string;
  totalHours: number;
  billableHours: number;
  nonBillableHours: number;
  partialBillableHours: number;
  projectCount: number;
  lineCount: number;
  flags: string[];
  lines: ApprovalQueueLineDto[];
  dayTypes: DayTypeDto[];
  /** Only set in the "Returned by Level 2" list: who returned the week and why. */
  returnedByName?: string | null;
  returnReason?: string | null;
  /** Admin's Level 2 queue only: whose Level 2 approval this week is. */
  level2ApproverName?: string | null;
}

/** One row in any of the Reports screen's five rollup tabs. */
export interface ReportRollupRowDto {
  key: string;
  subLabel: string;
  totalHours: number;
  billableHours: number;
  partialBillableHours: number;
  nonBillableHours: number;
  resourceCount: number;
  /** The employees behind this row (Department / Customer / Project tabs). */
  resources?: ReportRollupRowDto[] | null;
  /** REPORT NOT STARTED (Dec 2026): employee row - nothing logged (shown with 0 h). */
  notStarted?: boolean;
  /** REPORT NOT STARTED (Dec 2026): group row - how many of its people are Not Started. */
  notStartedCount?: number;
  /** On employee rows: the person's code (the backend already sends it). */
  employeeCode?: string | null;
  /** RESOURCE-WISE TAB (Dec 2026): a person's available hours between the dates (null = doesn't fill a timesheet). */
  availableHours?: number | null;
  /** REPORT LEAVES ON SCREEN (Dec 2026): leave days - the person's own, or the sum of a group's people. */
  leaveDays?: number | null;
  /** REPORT CLIENT LOCATION (Dec 2026): employee row - at a client location (hours shown as Billable). */
  clientLocation?: boolean;
  /** TEAM AND SKILLS (Dec 2026): employee row - shown under the name and matched by the search. */
  team?: string | null;
  skills?: string | null;
}

export type ReportApprovalStatus = 'all' | 'sub' | 'ok';

export interface ReportsSummaryDto {
  actualHours: number;
  billableHours: number;
  totalPartialBillableHours: number;
  nonBillableHours: number;
  resourcesReporting: number;
  /** RESOURCES CARD (Dec 2026): everyone expected to log in this period. */
  totalResources?: number;
  /** HOURS LOGGED CARD (Dec 2026): available hours of the people who fill a timesheet, between the report's dates. */
  totalAvailableHours?: number;
  /** RESOURCE-WISE TAB (Dec 2026): one row per person, A-Z, with their projects in `resources`. */
  resourceProjectWise?: ReportRollupRowDto[] | null;
  projectsInScope: number;
  taskLineCount: number;
  departmentWise: ReportRollupRowDto[];
  accountWise: ReportRollupRowDto[];
  projectWise: ReportRollupRowDto[];
  resourceWise: ReportRollupRowDto[];
  taskWise: ReportRollupRowDto[];
}

export interface ProjectHoursReportRowDto {
  projectId: number;
  projectCode: string;
  projectName: string;
  accountName: string;
  billableHours: number;
  partialBillableHours: number;
  nonBillableHours: number;
  totalHours: number;
  employeeCount: number;
}

export interface WeekValidationResult {
  errors: string[];
  warnings: string[];
  canSubmit: boolean;
}

/** What this employee is allowed to see (RBAC), computed server-side from
 * their real position in the org hierarchy — not a fixed role. */
export interface AccessProfileDto {
  employeeCode: string;
  isAdmin: boolean;
  requiresTimesheet: boolean;
  isLevel1ApproverForSomeone: boolean;
  isLevel2ApproverForSomeone: boolean;
  navKeys: string[];
}

// ---- Week Offs (Nov 2026): Master Data -> Week Offs ----

/** Short day names used for week offs, Monday first. */
export const WEEK_DAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

/** An employee assigned to a client's week offs. */
export interface EmployeeWeekOffDto {
  id: number;
  employeeCode: string;
  employeeName: string;
  accountId: number;
  effectiveFrom: string;
  /** null = no end date */
  effectiveTo: string | null;
  createdByName: string | null;
}

/** One row of the Week Offs list: a client's week-off days for a period,
 * with the employees assigned to that client during it. */
export interface ClientWeekOffDto {
  id: number;
  accountId: number;
  clientName: string;
  /** e.g. ['Fri', 'Sat'] */
  weekOffDays: string[];
  effectiveFrom: string;
  effectiveTo: string | null;
  employees: EmployeeWeekOffDto[];
}

export interface SaveClientWeekOffRequest {
  accountId: number;
  weekOffDays: string[];
  effectiveFrom: string;
  effectiveTo: string | null;
}

export interface AssignEmployeesRequest {
  accountId: number;
  employeeCodes: string[];
  effectiveFrom: string;
  effectiveTo: string | null;
}

export interface UpdateEmployeeWeekOffRequest {
  effectiveFrom: string;
  effectiveTo: string | null;
}

export interface WeekOffOptionDto {
  value: string;
  label: string;
}

export interface WeekOffOptionsDto {
  employees: WeekOffOptionDto[];
  clients: WeekOffOptionDto[];
}

/** Excel upload result - nothing was saved when errors is not empty. */
export interface WeekOffImportResultDto {
  imported: number;
  errors: string[];
}
