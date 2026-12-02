import { getAuthHeaders } from './authBridge';
import { ApiError } from './httpClient';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? '';

/** PROFILE PHOTOS (Dec 2026). Photos are stored by the backend in a folder
 * outside the app, so they survive every deployment and branch switch.
 * Uses fetch directly: images and multipart uploads aren't JSON. */
export const profilePhotosApi = {
  /** The uploaded photo, or null when the person has none. */
  async get(employeeCode: string): Promise<Blob | null> {
    const response = await fetch(`${API_BASE_URL}/api/profile-photos/${encodeURIComponent(employeeCode)}`, {
      headers: { ...(await getAuthHeaders()) },
    });
    if (response.status === 404) return null;
    if (!response.ok) throw new ApiError(response.status, 'Could not load the photo.');
    return response.blob();
  },

  async upload(employeeCode: string, photo: Blob): Promise<void> {
    const form = new FormData();
    form.append('file', photo, 'photo.jpg');
    const response = await fetch(`${API_BASE_URL}/api/profile-photos/${encodeURIComponent(employeeCode)}`, {
      method: 'PUT',
      headers: { ...(await getAuthHeaders()) }, // no Content-Type: the browser sets the multipart boundary
      body: form,
    });
    if (!response.ok) {
      const body = await response.json().catch(() => null);
      throw new ApiError(response.status, body?.title ?? 'Could not save the photo.');
    }
  },

  async remove(employeeCode: string): Promise<void> {
    const response = await fetch(`${API_BASE_URL}/api/profile-photos/${encodeURIComponent(employeeCode)}`, {
      method: 'DELETE',
      headers: { ...(await getAuthHeaders()) },
    });
    if (!response.ok) {
      const body = await response.json().catch(() => null);
      throw new ApiError(response.status, body?.title ?? 'Could not remove the photo.');
    }
  },
};
