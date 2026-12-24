import { ApiError } from './httpClient';
import { getAuthHeaders } from './authBridge';

// HOLIDAY UPLOAD (Dec 2026): Master Data -> Holiday Calendar - the Excel
// template and the bulk upload (Admin only). Nothing is saved if any row has a problem.

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? '';

export interface HolidayImportResultDto {
  imported: number;
  /** Rows to fix - when there are any, nothing was saved. */
  errors: string[];
}

export const holidayImportApi = {
  /** The blank Excel template, as a Blob. */
  async downloadTemplate(): Promise<Blob> {
    const authHeaders = await getAuthHeaders();
    const response = await fetch(`${API_BASE_URL}/api/masterdata/holidays/template`, { method: 'GET', headers: { ...authHeaders } });
    if (!response.ok) {
      const errorBody = await response.json().catch(() => null);
      throw new ApiError(response.status, errorBody?.title ?? 'Could not download the template.');
    }
    return response.blob();
  },

  /** Bulk holiday upload. Uses fetch directly - a file needs a multipart body. */
  async importFile(file: File): Promise<HolidayImportResultDto> {
    const formData = new FormData();
    formData.append('file', file);
    const authHeaders = await getAuthHeaders();
    const response = await fetch(`${API_BASE_URL}/api/masterdata/holidays/import`, {
      method: 'POST',
      headers: { ...authHeaders }, // no Content-Type - the browser sets it for FormData
      body: formData,
    });
    if (!response.ok) {
      const errorBody = await response.json().catch(() => null);
      throw new ApiError(response.status, errorBody?.title ?? 'Could not upload the file.');
    }
    return response.json();
  },
};
