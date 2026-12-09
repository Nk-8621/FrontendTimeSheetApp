import { getAuthHeaders } from './authBridge';
import { ApiError, http } from './httpClient';

/** EFFECTIVE HOURS (Dec 2026): Master Data > Effective Hours. */
export interface EffectiveHoursDayDto {
  date: string;
  timesheetHours: number;
  /** W, WFH, OD, L (leave), LH (half-day leave), H (holiday), O (week-off). */
  dayType?: string;
  /** Hours the timesheet needs that day (8, 4 for half-day leave, 0 for leave / holiday / week-off). */
  capacityHours?: number;
}
export interface EffectiveHoursRowDto {
  employeeCode: string;
  fullName: string;
  designation: string;
  departmentName: string;
  /** WEEKLY (Dec 2026): the week's Keka total from HR's file; null = not uploaded for this person. */
  effectiveHours: number | null;
  /** Every day of the week, in date order. */
  days: EffectiveHoursDayDto[];
}
export interface EffectiveHoursUploadInfoDto { fileName: string; fromDate: string; toDate: string; rowCount: number; uploadedBy: string; uploadedAt: string }
export interface EffectiveHoursReportDto { from: string; to: string; uploads: EffectiveHoursUploadInfoDto[]; rows: EffectiveHoursRowDto[] }
export interface EffectiveHoursImportResultDto { rowsImported: number; fromDate: string | null; toDate: string | null; errors: string[] }

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? '';

export const effectiveHoursApi = {
  get: (from: string, to: string, departmentId: number | undefined) =>
    http.get<EffectiveHoursReportDto>(`/api/effective-hours?from=${from}&to=${to}${departmentId ? `&departmentId=${departmentId}` : ''}`),

  /** The last 5 uploads (upload history). */
  getUploads: () => http.get<EffectiveHoursUploadInfoDto[]>('/api/effective-hours/uploads'),

  /** Weekly upload (multipart, same pattern as timesheetImport.ts): rows
   * dated outside the selected week are skipped by the backend. */
  async upload(file: File, weekStart: string): Promise<EffectiveHoursImportResultDto> {
    const formData = new FormData();
    formData.append('file', file);
    const authHeaders = await getAuthHeaders();
    const response = await fetch(`${API_BASE_URL}/api/effective-hours/upload?weekStart=${weekStart}`, { method: 'POST', headers: { ...authHeaders }, body: formData });
    if (!response.ok) {
      const errorBody = await response.json().catch(() => null);
      throw new ApiError(response.status, errorBody?.title ?? 'Could not upload the Keka file.');
    }
    return response.json();
  },

  /** The blank Excel template, built by the backend and saved as a file
   * (no page change). */
  async downloadTemplate(): Promise<Blob> {
    const authHeaders = await getAuthHeaders();
    const response = await fetch(`${API_BASE_URL}/api/effective-hours/template`, { method: 'GET', headers: { ...authHeaders } });
    if (!response.ok) {
      const errorBody = await response.json().catch(() => null);
      throw new ApiError(response.status, errorBody?.title ?? 'Could not download the template.');
    }
    return response.blob();
  },
};
