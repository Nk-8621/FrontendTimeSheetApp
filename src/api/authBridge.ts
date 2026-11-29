// The API client (httpClient.ts) is plain fetch code, not a React hook, so
// it can't read Context directly. This module is the deliberately small
// bridge: whichever component owns "who is currently logged in" calls
// setAccessTokenGetter(...) once, and httpClient reads it at request time.

const AUTH_STORAGE_KEY = 'meridian_auth';

export interface StoredAuth {
  token: string;
  expiresAtUtc: string; // ISO string
  employeeCode: string;
  fullName: string;
}

/** Reads the stored session, if any — and transparently clears + returns
 * null if the token has already expired, so callers never have to check
 * expiry themselves. */
export function getStoredAuth(): StoredAuth | null {
  const raw = localStorage.getItem(AUTH_STORAGE_KEY);
  if (!raw) return null;

  try {
    const parsed: StoredAuth = JSON.parse(raw);
    if (new Date(parsed.expiresAtUtc).getTime() <= Date.now()) {
      localStorage.removeItem(AUTH_STORAGE_KEY);
      return null;
    }
    return parsed;
  } catch {
    localStorage.removeItem(AUTH_STORAGE_KEY);
    return null;
  }
}

export function storeAuth(auth: StoredAuth) {
  localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(auth));
}

export function clearStoredAuth() {
  localStorage.removeItem(AUTH_STORAGE_KEY);
}

let accessTokenGetter: (() => Promise<string | null>) | null = null;

export function setAccessTokenGetter(getter: (() => Promise<string | null>) | null) {
  accessTokenGetter = getter;
}

// ---- ACT AS (testing, Nov 2026) ----
// An admin can use the app as another employee in one browser tab (kept in
// sessionStorage, so two tabs can be two people). Every request then carries
// X-Act-As-Employee; the backend honours it only for an ADMIN and only while
// the server setting Testing:ActAsEnabled is on, and logs the real person.
const ACT_AS_KEY = 'meridian_act_as';
export const ACT_AS_HEADER = 'X-Act-As-Employee';

export function getActAs(): string | null {
  try { return sessionStorage.getItem(ACT_AS_KEY); } catch { return null; }
}

export function setActAs(employeeCode: string | null) {
  try {
    if (employeeCode) sessionStorage.setItem(ACT_AS_KEY, employeeCode);
    else sessionStorage.removeItem(ACT_AS_KEY);
  } catch { /* storage unavailable - acting simply stays off */ }
}

/** Builds the Authorization header for the next request (plus the Act as
 * header while acting, unless `asSelf` asks for the signed-in person). */
export async function getAuthHeaders(asSelf = false): Promise<Record<string, string>> {
  const headers: Record<string, string> = {};
  if (accessTokenGetter) {
    const token = await accessTokenGetter();
    if (token) headers.Authorization = `Bearer ${token}`;
  }
  const actAs = asSelf ? null : getActAs();
  if (actAs && headers.Authorization) headers[ACT_AS_HEADER] = actAs;
  return headers;
}