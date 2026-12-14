export { hashPin, isHashedPin, needsPinUpgrade, verifyPin } from './pinSecurity';

const GOOGLE_SHEET_ID_PATTERN = /^[a-zA-Z0-9-_]{10,}$/;

/**
 * Memvalidasi URL Google Sheets agar hanya mengizinkan tautan HTTPS ke docs.google.com/spreadsheets.
 * Mencegah injeksi tautan berbahaya (misalnya javascript: atau domain luar) dari cadangan JSON / localStorage.
 */
export function sanitizeGoogleSheetUrl(
  url: unknown,
  spreadsheetId?: unknown
): string | null {
  if (typeof url === 'string' && url.trim()) {
    try {
      const parsed = new URL(url.trim());
      if (
        parsed.protocol === 'https:' &&
        parsed.hostname === 'docs.google.com' &&
        parsed.pathname.startsWith('/spreadsheets/')
      ) {
        return parsed.toString();
      }
    } catch {
      // Jatuh ke pembuatan URL kanonis dari spreadsheetId yang valid
    }
  }

  if (typeof spreadsheetId === 'string' && GOOGLE_SHEET_ID_PATTERN.test(spreadsheetId.trim())) {
    return `https://docs.google.com/spreadsheets/d/${encodeURIComponent(spreadsheetId.trim())}/edit`;
  }

  return null;
}

export function isValidSpreadsheetId(id: unknown): id is string {
  return typeof id === 'string' && GOOGLE_SHEET_ID_PATTERN.test(id.trim());
}
