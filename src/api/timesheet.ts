import { http, ApiError } from './httpClient';
import { getAuthHeaders } from './authBridge';
import type { CreateStoryTaskRequest, CreateTimeEntryRequest, DayTypeDto, TimeEntryDto, UpdateTimeEntryRequest, WeekHistoryItemDto, WeekSummaryDto } from './types';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? '';

export const timesheetApi = {
  getWeek: (employeeCode: string, weekStart: string) =>
    http.get<WeekSummaryDto>(`/api/timesheet/${employeeCode}/${weekStart}`),

  getHistory: (employeeCode: string) =>
    http.get<WeekHistoryItemDto[]>(`/api/timesheet/${employeeCode}/history`),

  addEntry: (employeeCode: string, weekStart: string, body: CreateTimeEntryRequest) =>
    http.post<TimeEntryDto>(`/api/timesheet/${employeeCode}/${weekStart}/entries`, body),

  addStoryTask: (employeeCode: string, weekStart: string, body: CreateStoryTaskRequest) =>
    http.post<TimeEntryDto>(`/api/timesheet/${employeeCode}/${weekStart}/story-tasks`, body),

  updateEntry: (timeEntryId: number, body: UpdateTimeEntryRequest) =>
    http.put<TimeEntryDto>(`/api/timesheet/entries/${timeEntryId}`, body),

  removeEntry: (timeEntryId: number) => http.delete<void>(`/api/timesheet/entries/${timeEntryId}`),

  setDayType: (employeeCode: string, date: string, dayType: string) =>
    http.put<DayTypeDto>(`/api/timesheet/${employeeCode}/day-type/${date}`, { dayType }),

  copyLastWeek: (employeeCode: string, weekStart: string) =>
    http.post<{ linesAdded: number }>(`/api/timesheet/${employeeCode}/${weekStart}/copy-last-week`),

  /** MY TIMESHEET DOWNLOAD (Dec 2026): the week as an Excel file (Blob).
   * Uses fetch directly because the shared `http` helper only reads JSON. */
  async downloadWeekExcel(employeeCode: string, weekStart: string): Promise<Blob> {
    const authHeaders = await getAuthHeaders();
    const response = await fetch(`${API_BASE_URL}/api/timesheet/${employeeCode}/${weekStart}/export`, {
      method: 'GET',
      headers: { ...authHeaders },
    });
    if (!response.ok) {
      const errorBody = await response.json().catch(() => null);
      throw new ApiError(response.status, errorBody?.title ?? 'Could not download the timesheet.');
    }
    return response.blob();
  },
};