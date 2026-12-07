import { getAuthHeaders } from './authBridge';
import { ApiError, http } from './httpClient';

/** EFFECTIVE HOURS (Dec 2026): Master Data > Effective Hours. */
export interface EffectiveHoursDayDto {
  date: string;
  /** null = no Keka row for this person on this day. */
  effectiveHours: number | null;
  timesheetHours: number;
}
export interface EffectiveHoursRowDto {
  employeeCode: string;
  fullName: string;
  designation: string;
  departmentName: string;
  /** Every day of the chosen range, in date order. */
  days: EffectiveHoursDayDto[];
}
export interface EffectiveHoursUploadInfoDto { fileName: string; fromDate: string; toDate: string; rowCount: number; uploadedBy: string; uploadedAt: string }
export interface EffectiveHoursReportDto { from: string; to: string; uploads: EffectiveHoursUploadInfoDto[]; rows: EffectiveHoursRowDto[] }
export interface EffectiveHoursImportResultDto { rowsImported: number; fromDate: string | null; toDate: string | null; errors: string[] }

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? '';

export const effectiveHoursApi = {
  get: (from: string, to: string, departmentId: number | undefined) =>
    http.get<EffectiveHoursReportDto>(`/api/effective-hours?from=${from}&to=${to}${departmentId ? `&departmentId=${departmentId}` : ''}`),

  /** Multipart upload - same pattern as timesheetImport.ts. */
  async upload(file: File): Promise<EffectiveHoursImportResultDto> {
    const formData = new FormData();
    formData.append('file', file);
    const authHeaders = await getAuthHeaders();
    const response = await fetch(`${API_BASE_URL}/api/effective-hours/upload`, { method: 'POST', headers: { ...authHeaders }, body: formData });
    if (!response.ok) {
      const errorBody = await response.json().catch(() => null);
      throw new ApiError(response.status, errorBody?.title ?? 'Could not upload the Keka file.');
    }
    return response.json();
  },
};
