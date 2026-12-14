import { StatusPembayaran } from '../types';

const BULAN_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

const BULAN_SINGKAT_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

/** Format angka ke format Rupiah Indonesia: Rp 10.000 */
export function formatRupiah(nominal: number): string {
  const rounded = Math.round(nominal);
  const absFormatted = Math.abs(rounded)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return rounded < 0 ? `-Rp ${absFormatted}` : `Rp ${absFormatted}`;
}

/** Format ringkas Rupiah untuk sumbu diagram: Rp 50rb, Rp 1,2jt */
export function formatRupiahRingkas(nominal: number): string {
  const abs = Math.abs(Math.round(nominal));
  const prefix = nominal < 0 ? '-' : '';
  if (abs >= 1_000_000) {
    const jt = (abs / 1_000_000).toFixed(abs % 1_000_000 === 0 ? 0 : 1).replace('.', ',');
    return `${prefix}Rp ${jt}jt`;
  }
  if (abs >= 1_000) {
    const rb = Math.round(abs / 1_000);
    return `${prefix}Rp ${rb}rb`;
  }
  return `${prefix}Rp ${abs}`;
}

/** Label status pembayaran dalam Bahasa Indonesia */
export function formatStatusPembayaran(status: StatusPembayaran): string {
  if (status === 'lunas') return 'Lunas';
  if (status === 'sebagian') return 'Sebagian';
  return 'Belum Bayar';
}

/** Kelas warna teks status pembayaran (light & dark mode) */
export function getStatusTextClass(status: StatusPembayaran): string {
  if (status === 'lunas') return 'text-emerald-700 dark:text-emerald-400';
  if (status === 'sebagian') return 'text-amber-700 dark:text-amber-400';
  return 'text-rose-700 dark:text-rose-400';
}

/** Parse string YYYY-MM-DD menjadi Date lokal (jam 12:00 agar bebas geser DST/UTC) */
export function parseLocalDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0, 0);
}

/** Konversi Date lokal menjadi string YYYY-MM-DD */
export function toDateString(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Tanggal hari ini (YYYY-MM-DD) dalam waktu lokal */
export function getTodayString(): string {
  return toDateString(new Date());
}

/** Tahun-Bulan saat ini (YYYY-MM) */
export function getCurrentMonthString(): string {
  return getTodayString().slice(0, 7);
}

/**
 * Mengembalikan tanggal hari Senin (YYYY-MM-DD) untuk tanggal apa pun.
 * Aturan aplikasi: 1 minggu = Senin–Minggu.
 */
export function getMondayOfDate(input: string | Date): string {
  const d = typeof input === 'string' ? parseLocalDate(input) : new Date(input.getFullYear(), input.getMonth(), input.getDate(), 12);
  const day = d.getDay(); // 0 = Minggu, 1 = Senin, ..., 6 = Sabtu
  const diffToMonday = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diffToMonday);
  return toDateString(d);
}

const sundayCache = new Map<string, string>();
const mondaysInMonthCache = new Map<string, string[]>();
const crossMonthCache = new Map<string, boolean>();

/** Mengembalikan tanggal hari Minggu (YYYY-MM-DD) dari tanggal Senin */
export function getSundayOfMonday(mondayStr: string): string {
  const cached = sundayCache.get(mondayStr);
  if (cached) return cached;
  const d = parseLocalDate(mondayStr);
  d.setDate(d.getDate() + 6);
  const res = toDateString(d);
  if (sundayCache.size < 400) sundayCache.set(mondayStr, res);
  return res;
}

/** Menggeser tanggal sebanyak N hari */
export function addDays(dateStr: string, days: number): string {
  const d = parseLocalDate(dateStr);
  d.setDate(d.getDate() + days);
  return toDateString(d);
}

/** Menggeser tanggal Senin sebanyak N minggu */
export function addWeeks(mondayStr: string, weeks: number): string {
  return addDays(mondayStr, weeks * 7);
}

/**
 * Mengembalikan daftar semua tanggal Senin (YYYY-MM-DD) yang jatuh dalam bulan YYYY-MM.
 * Setiap bulan kalender memiliki 4 atau 5 hari Senin (Minggu ke-1 s.d. ke-4/ke-5).
 */
export function getMondaysInMonth(tahunBulan: string): string[] {
  const cached = mondaysInMonthCache.get(tahunBulan);
  if (cached) return cached;
  const [year, month] = tahunBulan.split('-').map(Number);
  const daysInMonth = new Date(year, month, 0).getDate();
  const mondays: string[] = [];

  for (let day = 1; day <= daysInMonth; day++) {
    const d = new Date(year, month - 1, day, 12);
    if (d.getDay() === 1) {
      mondays.push(toDateString(d));
    }
  }
  if (mondaysInMonthCache.size < 120) mondaysInMonthCache.set(tahunBulan, mondays);
  return mondays;
}

/** Mengecek apakah sebuah minggu (Senin–Minggu) melewati batas dua bulan berbeda */
export function isCrossMonthWeek(mondayStr: string): boolean {
  const cached = crossMonthCache.get(mondayStr);
  if (cached !== undefined) return cached;
  const sundayStr = getSundayOfMonday(mondayStr);
  const res = mondayStr.slice(0, 7) !== sundayStr.slice(0, 7);
  if (crossMonthCache.size < 400) crossMonthCache.set(mondayStr, res);
  return res;
}

/** Mengembalikan YYYY-MM bulan sebelumnya atau sesudahnya */
export function shiftMonth(tahunBulan: string, deltaMonths: number): string {
  const [year, month] = tahunBulan.split('-').map(Number);
  const d = new Date(year, month - 1 + deltaMonths, 1, 12);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/** Format label rentang minggu lengkap: 23 Nov – 29 Nov 2026 */
export function formatWeekRange(mondayStr: string): string {
  const mon = parseLocalDate(mondayStr);
  const sun = parseLocalDate(getSundayOfMonday(mondayStr));
  const sameMonth = mon.getMonth() === sun.getMonth() && mon.getFullYear() === sun.getFullYear();
  const sameYear = mon.getFullYear() === sun.getFullYear();

  if (sameMonth) {
    return `${mon.getDate()} – ${sun.getDate()} ${BULAN_SINGKAT_ID[sun.getMonth()]} ${sun.getFullYear()}`;
  }
  if (sameYear) {
    return `${mon.getDate()} ${BULAN_SINGKAT_ID[mon.getMonth()]} – ${sun.getDate()} ${BULAN_SINGKAT_ID[sun.getMonth()]} ${sun.getFullYear()}`;
  }
  return `${mon.getDate()} ${BULAN_SINGKAT_ID[mon.getMonth()]} ${mon.getFullYear()} – ${sun.getDate()} ${BULAN_SINGKAT_ID[sun.getMonth()]} ${sun.getFullYear()}`;
}

/** Format rentang minggu ringkas untuk header tabel: 23–29 Nov */
export function formatWeekRangeShort(mondayStr: string): string {
  const mon = parseLocalDate(mondayStr);
  const sun = parseLocalDate(getSundayOfMonday(mondayStr));
  if (mon.getMonth() === sun.getMonth()) {
    return `${mon.getDate()}–${sun.getDate()} ${BULAN_SINGKAT_ID[mon.getMonth()]}`;
  }
  return `${mon.getDate()} ${BULAN_SINGKAT_ID[mon.getMonth()]}–${sun.getDate()} ${BULAN_SINGKAT_ID[sun.getMonth()]}`;
}

/** Format tanggal tunggal Indonesia: 26 Nov 2026 */
export function formatTanggalSingkat(dateStr: string): string {
  if (!dateStr) return '-';
  const d = parseLocalDate(dateStr);
  return `${d.getDate()} ${BULAN_SINGKAT_ID[d.getMonth()]} ${d.getFullYear()}`;
}

/** Format YYYY-MM menjadi "November 2026" */
export function formatBulanTahun(tahunBulan: string): string {
  const [year, month] = tahunBulan.split('-').map(Number);
  return `${BULAN_ID[(month || 1) - 1]} ${year}`;
}

/** Format YYYY-MM menjadi label singkat "Nov 26" */
export function formatBulanSingkat(tahunBulan: string): string {
  const [year, month] = tahunBulan.split('-').map(Number);
  const shortYear = String(year || '').slice(-2);
  return `${BULAN_SINGKAT_ID[(month || 1) - 1]} ${shortYear}`;
}

/** Format timestamp ISO untuk riwayat log: 26 Nov, 10:25 */
export function formatWaktuLog(isoStr: string): string {
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return isoStr;
  const tgl = `${d.getDate()} ${BULAN_SINGKAT_ID[d.getMonth()]}`;
  const jam = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  return `${tgl}, ${jam}`;
}

/** Memicu unduhan file teks/CSV/JSON di browser */
export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/** Escape satu sel CSV agar aman dibuka di Excel dan bebas injeksi formula */
function escapeCsvCell(value: string | number): string {
  let str = String(value);
  if (
    typeof value === 'string' &&
    /^[=+\-@\t\r]/.test(str) &&
    !/^-(?:Rp\s)?\d[\d.,]*$/.test(str)
  ) {
    str = `'${str}`;
  }
  if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/** Menyusun isi file CSV lengkap dengan BOM UTF-8 agar rapi di Excel */
export function buildCsvContent(rows: (string | number)[][]): string {
  return (
    '\uFEFF' +
    rows.map((r) => r.map((cell) => escapeCsvCell(cell)).join(',')).join('\n')
  );
}

/** Membuat ID unik sederhana */
export function createId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

/** Menormalisasi nama kelas untuk perbandingan yang konsisten (case-insensitive & trim spasi) */
export function normalizeClassName(kelas: string | null | undefined): string {
  return (kelas || '').trim().replace(/\s+/g, ' ').toLowerCase();
}

/** Mengecek apakah dua nama kelas merujuk pada kelas yang sama */
export function isSameClass(
  a: string | null | undefined,
  b: string | null | undefined
): boolean {
  const na = normalizeClassName(a);
  const nb = normalizeClassName(b);
  return na.length > 0 && na === nb;
}
