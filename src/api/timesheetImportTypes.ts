export interface ExcelImportResult {
  linesImported: number;
  errors: string[];
  /** RE-UPLOAD (Dec 2026): task lines already in the week whose hours were replaced. */
  linesUpdated?: number;
}
