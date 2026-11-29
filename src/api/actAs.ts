import { http } from './httpClient';

/** ACT AS (testing, Nov 2026) - see Meridian.Api ActAsController. */
export interface ActAsStatusDto {
  /** Server setting Testing:ActAsEnabled. */
  enabled: boolean;
  /** The signed-in person may act as others (setting on + ADMIN). */
  canActAs: boolean;
  realEmployeeCode: string;
  /** Who this tab is acting as, or null (not acting, or refused). */
  actingAs: string | null;
}

export const actAsApi = {
  status: () => http.get<ActAsStatusDto>('/api/act-as'),
};
