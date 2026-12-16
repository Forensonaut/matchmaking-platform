// Spreadsheet formula injection protection and date-only follow-up helpers.
export function csvCell(value: unknown): string {
  const text = String(value ?? "");
  const safe = /^[\s\uFEFF]*[=+\-@]|^[\t\r\n]/.test(text) ? "'" + text : text;
  return '"' + safe.replace(/"/g, '""') + '"';
}
export function localDate(date = new Date()): string {
  return date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0") + "-" + String(date.getDate()).padStart(2, "0");
}
export function isFollowUpDue(date: string | undefined, stage: string, today: string): boolean {
  return Boolean(date && /^\d{4}-\d{2}-\d{2}$/.test(date) && date <= today && stage !== "Confirmed");
}
