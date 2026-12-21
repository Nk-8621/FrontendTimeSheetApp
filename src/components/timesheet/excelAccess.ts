/** Excel import / template download are for admins and the testers below only
 * for now: everyone else sees the button faded, and clicking it explains that
 * it's under development. */

/** TESTERS (Dec 2026): employee codes that get Excel import / template download
 * besides admins. Codes only - no names. Remove them when it opens to everyone. */
export const EXCEL_TEST_USERS = ['CBT1274', 'CBT1267'];

/** True when this person may use Excel import / template download. */
export function canUseExcel(employeeCode: string, isAdmin: boolean): boolean {
  return isAdmin || EXCEL_TEST_USERS.includes(employeeCode.trim().toUpperCase());
}

export const EXCEL_UNDER_DEVELOPMENT = {
  title: 'Under development',
  message: "Excel import and template download aren't available yet. They will be enabled once the feature is ready.",
  confirmLabel: 'OK',
  hideCancel: true,
};
