import { Capacitor } from '@capacitor/core';

/** A table cell: text, or a number that spreadsheets should treat as a figure. */
export type Cell = string | number;
export type Rows = readonly (readonly Cell[])[];

/** Text starting with these characters can run as a formula in a spreadsheet, so it is neutralised. */
const FORMULA_START = /^[-=+@\t\r]/;

function escapeCsvCell(value: Cell): string {
  let text = String(value);
  if (typeof value === 'string' && FORMULA_START.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/**
 * CSV text. A byte-order mark is added first so Excel reads Arabic correctly; lines end with CRLF.
 */
export function toCsv(rows: Rows): string {
  const body = rows.map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
  return `\uFEFF${body}\r\n`;
}

export interface WorkbookSheet {
  name: string;
  rows: Rows;
}

/**
 * An .xlsx file with one sheet per entry. The spreadsheet library is loaded only when a workbook is
 * built, so it stays out of the main bundle.
 */
export async function buildWorkbook(sheets: readonly WorkbookSheet[]): Promise<Uint8Array> {
  const XLSX = await import('xlsx');
  const workbook = XLSX.utils.book_new();
  for (const sheet of sheets) {
    const rows = sheet.rows.map((row) => [...row]);
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(rows), sheet.name);
  }
  const output: unknown = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
  return new Uint8Array(output as ArrayBuffer);
}

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export interface ReportSection {
  heading: string;
  headers: readonly string[];
  rows: Rows;
}

export interface ReportDocument {
  title: string;
  subtitle: string;
  lang: string;
  dir: 'rtl' | 'ltr';
  sections: readonly ReportSection[];
}

const PRINT_STYLE = `
@page { size: A4; margin: 14mm; }
body { font-family: Tahoma, Arial, sans-serif; color: #111; font-size: 11px; }
h1 { font-size: 20px; margin: 0 0 4px; }
.sub { color: #555; margin: 0 0 12px; }
h2 { font-size: 14px; margin: 16px 0 6px; }
table { width: 100%; border-collapse: collapse; }
th, td { border: 1px solid #ccc; padding: 4px 6px; text-align: start; vertical-align: top; }
th { background: #f1f5f9; }
tr { break-inside: avoid; }
`;

/** A standalone HTML page for printing or saving as PDF. Every piece of text is escaped. */
export function buildReportHtml(doc: ReportDocument): string {
  const table = (section: ReportSection) =>
    `<section><h2>${escapeHtml(section.heading)}</h2><table><thead><tr>${section.headers
      .map((h) => `<th>${escapeHtml(h)}</th>`)
      .join('')}</tr></thead><tbody>${section.rows
      .map((row) => `<tr>${row.map((cell) => `<td>${escapeHtml(String(cell))}</td>`).join('')}</tr>`)
      .join('')}</tbody></table></section>`;

  return `<!DOCTYPE html><html lang="${escapeHtml(doc.lang)}" dir="${doc.dir}"><head><meta charset="utf-8">` +
    `<title>${escapeHtml(doc.title)}</title><style>${PRINT_STYLE}</style></head><body>` +
    `<h1>${escapeHtml(doc.title)}</h1><p class="sub">${escapeHtml(doc.subtitle)}</p>` +
    `${doc.sections.map(table).join('')}</body></html>`;
}

/** Opens the page in a new window and starts printing. Returns false when pop-ups are blocked. */
export function printHtml(html: string): boolean {
  const win = window.open('', '_blank');
  if (!win) return false;
  win.document.open();
  win.document.write(html);
  win.document.close();
  window.setTimeout(() => win.print(), 300);
  return true;
}

/** Saves bytes or text as a file through a temporary link. */
export function downloadFile(filename: string, data: BlobPart, type: string): void {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** True inside the Android app. There, blob downloads and window.open printing do not work. */
export function isNativeApp(): boolean {
  return Capacitor.isNativePlatform();
}

function bytesToBase64(bytes: Uint8Array): string {
  const chunk = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

/**
 * Saves a file where the platform allows it. On the web it downloads. In the Android app it writes the
 * file to the app's cache folder and opens the share sheet, so the user can save it or send it on.
 */
export async function saveFile(filename: string, data: string | Uint8Array, type: string): Promise<void> {
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data;
  if (!isNativeApp()) {
    downloadFile(filename, bytes, type);
    return;
  }
  const { Filesystem, Directory } = await import('@capacitor/filesystem');
  const { Share } = await import('@capacitor/share');
  const written = await Filesystem.writeFile({
    path: filename,
    data: bytesToBase64(bytes),
    directory: Directory.Cache,
    recursive: true,
  });
  await Share.share({ title: filename, files: [written.uri] });
}
