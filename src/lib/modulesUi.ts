/** PROJECT STAGE (Dec 2026): Modules & Task Types are no longer used in the
 * UI - hidden, not deleted. Their tables, data and APIs stay as they are
 * (every time entry still points to a module/task behind the scenes, and
 * story entries use the automatic "General" one).
 *
 * Hidden while this is false: the Modules & Task Types tab, the Modules
 * column and Sync modules button on Project List, the module/task template
 * counts and Templates button on Project Templates, and the Modules & Task
 * Types step of New project. Set it to true to show them again. */
export const MODULES_UI_ENABLED: boolean = false;
