import {
  AkunBendahara,
  AppData,
  GoogleSheetLink,
  KATEGORI_PENGELUARAN_LIST,
  KategoriPengeluaran,
  Pembayaran,
  PengaturanIuran,
  Pengeluaran,
  RekapBulanan,
  RekapMingguan,
  RiwayatLog,
  Siswa,
  StatusPembayaran,
} from '../types';
import {
  formatBulanTahun,
  formatRupiah,
  formatStatusPembayaran,
  formatWeekRange,
  formatWeekRangeShort,
  getMondayOfDate,
  getTodayString,
} from '../utils/dateAndFormat';
import { calculateCashflowTotals, sortSiswa } from '../utils/calculations';

const SHEETS_API_BASE = 'https://sheets.googleapis.com/v4/spreadsheets';

export const SHEET_TABS = {
  SISWA: 'Siswa',
  PEMBAYARAN: 'Pembayaran',
  REKAP_MINGGUAN: 'Rekap Mingguan',
  REKAP_BULANAN: 'Rekap Bulanan',
  CASHFLOW: 'Cashflow',
  BENDAHARA: 'Bendahara',
  PENGATURAN: 'Pengaturan',
  RIWAYAT: 'Riwayat',
} as const;

export class SheetsAuthExpiredError extends Error {
  constructor() {
    super('Sesi Google Sheets telah berakhir. Silakan masuk kembali dengan Google.');
    this.name = 'SheetsAuthExpiredError';
  }
}

/** Mengekstrak Spreadsheet ID dari URL Google Sheets lengkap atau ID langsung */
export function parseSpreadsheetId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const match = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (match && match[1]) return match[1];
  if (/^[a-zA-Z0-9-_]{20,}$/.test(trimmed)) return trimmed;
  return null;
}

async function sheetsFetch<T>(
  url: string,
  accessToken: string,
  options: RequestInit = {}
): Promise<T> {
  const res = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });

  if (res.status === 401 || res.status === 403) {
    throw new SheetsAuthExpiredError();
  }

  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg =
      body?.error?.message || `Permintaan ke Google Sheets gagal (${res.status}).`;
    throw new Error(msg);
  }
  return body as T;
}

interface SpreadsheetMetadata {
  spreadsheetId: string;
  spreadsheetUrl: string;
  properties: { title: string };
  sheets: { properties: { sheetId: number; title: string } }[];
}

/** Mengambil metadata spreadsheet dan daftar tab aktualnya */
export async function getSpreadsheetMetadata(
  accessToken: string,
  spreadsheetId: string
): Promise<SpreadsheetMetadata> {
  return sheetsFetch<SpreadsheetMetadata>(
    `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}?fields=spreadsheetId,spreadsheetUrl,properties.title,sheets.properties(sheetId,title)`,
    accessToken
  );
}

/** Memastikan 4 tab database (Siswa, Pembayaran, Rekap Mingguan, Rekap Bulanan) tersedia */
export async function ensureDatabaseTabs(
  accessToken: string,
  spreadsheetId: string
): Promise<SpreadsheetMetadata> {
  const meta = await getSpreadsheetMetadata(accessToken, spreadsheetId);
  const existingTitles = new Set(meta.sheets.map((s) => s.properties.title));
  const requiredTabs = Object.values(SHEET_TABS);
  const missingTabs = requiredTabs.filter((t) => !existingTitles.has(t));

  if (missingTabs.length > 0) {
    await sheetsFetch(
      `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
      accessToken,
      {
        method: 'POST',
        body: JSON.stringify({
          requests: missingTabs.map((title) => ({
            addSheet: {
              properties: { title },
            },
          })),
        }),
      }
    );
    return getSpreadsheetMetadata(accessToken, spreadsheetId);
  }

  return meta;
}

/** Membuat spreadsheet database baru lengkap dengan 4 sheet terstruktur */
export async function createDatabaseSpreadsheet(
  accessToken: string,
  namaKelas: string
): Promise<GoogleSheetLink> {
  const title = `Database Iuran Sekolah — ${namaKelas}`;
  const created = await sheetsFetch<SpreadsheetMetadata>(
    SHEETS_API_BASE,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        properties: {
          title,
          locale: 'id_ID',
        },
        sheets: [
          { properties: { title: SHEET_TABS.SISWA, gridProperties: { frozenRowCount: 1 } } },
          { properties: { title: SHEET_TABS.PEMBAYARAN, gridProperties: { frozenRowCount: 1 } } },
          { properties: { title: SHEET_TABS.REKAP_MINGGUAN, gridProperties: { frozenRowCount: 1 } } },
          { properties: { title: SHEET_TABS.REKAP_BULANAN, gridProperties: { frozenRowCount: 1 } } },
          { properties: { title: SHEET_TABS.CASHFLOW, gridProperties: { frozenRowCount: 1 } } },
          { properties: { title: SHEET_TABS.BENDAHARA, gridProperties: { frozenRowCount: 1 } } },
          { properties: { title: SHEET_TABS.PENGATURAN, gridProperties: { frozenRowCount: 1 } } },
          { properties: { title: SHEET_TABS.RIWAYAT, gridProperties: { frozenRowCount: 1 } } },
        ],
      }),
    }
  );

  return {
    spreadsheetId: created.spreadsheetId,
    spreadsheetTitle: created.properties.title,
    spreadsheetUrl:
      created.spreadsheetUrl ||
      `https://docs.google.com/spreadsheets/d/${created.spreadsheetId}/edit`,
    lastSyncedAt: null,
  };
}

function buildSiswaRows(siswaList: Siswa[]): (string | number)[][] {
  const header = [
    'ID Siswa',
    'No Absen',
    'Nama Lengkap',
    'Kelas',
    'Status Aktif',
    'Tanggal Nonaktif',
    'Catatan',
    'Dibuat Pada',
  ];
  const sorted = sortSiswa(siswaList);
  const rows = sorted.map((s) => [
    s.id,
    s.no_absen || '',
    s.nama,
    s.kelas || '',
    s.aktif ? 'Aktif' : 'Nonaktif',
    s.tanggal_nonaktif || '',
    s.catatan || '',
    s.dibuat_pada,
  ]);
  return [header, ...rows];
}

function buildPembayaranRows(
  pembayaranList: Pembayaran[],
  siswaList: Siswa[]
): (string | number)[][] {
  const siswaMap = new Map(siswaList.map((s) => [s.id, s]));
  const header = [
    'ID Pembayaran',
    'ID Siswa',
    'Nama Siswa',
    'Kelas',
    'Minggu Mulai (Senin)',
    'Tanggal Bayar',
    'Jumlah (Rp)',
    'Status',
    'Catatan',
    'Dibuat Pada',
    'Diubah Pada',
  ];

  const sorted = [...pembayaranList].sort((a, b) => {
    const weekCmp = b.minggu_mulai.localeCompare(a.minggu_mulai);
    if (weekCmp !== 0) return weekCmp;
    return b.tanggal_bayar.localeCompare(a.tanggal_bayar);
  });

  const rows = sorted.map((p) => {
    const siswa = siswaMap.get(p.siswa_id);
    return [
      p.id,
      p.siswa_id,
      siswa?.nama || '(Siswa Terhapus)',
      siswa?.kelas || '',
      p.minggu_mulai,
      p.tanggal_bayar,
      p.jumlah,
      formatStatusPembayaran(p.status),
      p.catatan || '',
      p.dibuat_pada,
      p.diubah_pada,
    ];
  });

  return [header, ...rows];
}

function buildRekapMingguanRows(
  rekap: RekapMingguan,
  namaKelas: string
): (string | number)[][] {
  const rows: (string | number)[][] = [
    ['REKAP MINGGUAN IURAN SEKOLAH', namaKelas],
    ['Periode Minggu', formatWeekRange(rekap.mingguMulai)],
    ['Nominal Iuran / Minggu', rekap.nominalIuran],
    ['Jumlah Siswa Aktif', rekap.jumlahSiswaAktif],
    ['Total Target (Rp)', rekap.totalTarget],
    ['Total Terkumpul (Rp)', rekap.totalTerkumpul],
    ['Total Tunggakan (Rp)', rekap.totalTunggakan],
    ['Persentase Pembayaran', `${rekap.persentaseTerkumpul}%`],
    ['Ringkasan Status', `Lunas: ${rekap.jumlahLunas} | Sebagian: ${rekap.jumlahSebagian} | Belum: ${rekap.jumlahBelum}`],
    [],
    [
      'No Absen',
      'Nama Siswa',
      'Kelas',
      'Status',
      'Nominal Wajib (Rp)',
      'Dibayar (Rp)',
      'Kredit Terpakai (Rp)',
      'Sisa Tunggakan (Rp)',
      'Tanggal Bayar',
      'Catatan',
    ],
  ];

  for (const r of rekap.rincian) {
    rows.push([
      r.siswa.no_absen || '-',
      r.siswa.nama,
      r.siswa.kelas || '-',
      formatStatusPembayaran(r.statusEfektif),
      r.nominalWajib,
      r.jumlahBayarLangsung,
      r.kreditTerpakai,
      r.sisaTunggakan,
      r.pembayaran?.tanggal_bayar || '-',
      r.pembayaran?.catatan || '',
    ]);
  }

  return rows;
}

function buildRekapBulananRows(
  rekap: RekapBulanan,
  namaKelas: string
): (string | number)[][] {
  const weekHeaders = rekap.mingguList.map(
    (m) => `Minggu ${m.mingguKe} (${formatWeekRangeShort(m.mingguMulai)})`
  );

  const rows: (string | number)[][] = [
    ['REKAP BULANAN IURAN SEKOLAH', namaKelas],
    ['Bulan', formatBulanTahun(rekap.tahunBulan)],
    ['Total Target (Rp)', rekap.totalTarget],
    ['Total Terkumpul (Rp)', rekap.totalTerkumpul],
    ['Total Tunggakan (Rp)', rekap.totalTunggakan],
    ['Persentase Tercapai', `${rekap.persentaseTerkumpul}%`],
    [
      'Perbandingan Bulan Lalu',
      `${rekap.perbandinganBulanLalu.bulanLaluLabel}: ${formatRupiah(rekap.perbandinganBulanLalu.totalBulanLalu)} (Selisih ${formatRupiah(rekap.perbandinganBulanLalu.selisih)})`,
    ],
    [],
    ['No Absen', 'Nama Siswa', 'Kelas', ...weekHeaders, 'Total Dibayar (Rp)', 'Total Tunggakan (Rp)'],
  ];

  for (const row of rekap.matriksSiswa) {
    rows.push([
      row.siswa.no_absen || '-',
      row.siswa.nama,
      row.siswa.kelas || '-',
      ...row.selMinggu.map((sel) => {
        if (!sel.aktifDiMingguIni) return 'Nonaktif';
        if (sel.lintasBulanKeLain) return `Bulan Lain (${sel.jumlahBayarAsli})`;
        if (sel.jumlahMasukBulanIni > 0) return sel.jumlahMasukBulanIni;
        if (sel.kreditTerpakai > 0) return `Kredit ${sel.kreditTerpakai}`;
        return 0;
      }),
      row.totalDibayarBulanIni,
      row.totalTunggakanSiswa,
    ]);
  }

  rows.push([
    '',
    'TOTAL PER MINGGU',
    '',
    ...rekap.mingguList.map((m) => m.totalTerkumpul),
    rekap.totalTerkumpul,
    rekap.totalTunggakan,
  ]);

  return rows;
}

function buildCashflowRows(
  pembayaranList: Pembayaran[],
  pengeluaranList: Pengeluaran[],
  namaKelas: string
): (string | number)[][] {
  const { totalPemasukan, totalPengeluaran, balance } = calculateCashflowTotals(
    pembayaranList,
    pengeluaranList
  );

  const sorted = [...pengeluaranList].sort((a, b) => {
    const cmp = b.tanggal.localeCompare(a.tanggal);
    if (cmp !== 0) return cmp;
    return b.dibuat_pada.localeCompare(a.dibuat_pada);
  });

  const rows: (string | number)[][] = [
    ['CASHFLOW & BALANCE KAS KELAS', namaKelas],
    ['Total Pemasukan Iuran (Rp)', totalPemasukan],
    ['Total Pengeluaran Kas (Rp)', totalPengeluaran],
    ['Balance / Saldo Kas (Rp)', balance],
    [],
    [
      'ID Pengeluaran',
      'Kelas',
      'Tanggal',
      'Keterangan',
      'Kategori',
      'Jumlah (Rp)',
      'Penanggung Jawab',
      'Catatan',
      'Dibuat Pada',
      'Diubah Pada',
    ],
  ];

  for (const item of sorted) {
    rows.push([
      item.id,
      item.kelas || namaKelas || '',
      item.tanggal,
      item.keterangan,
      item.kategori,
      item.jumlah,
      item.penanggung_jawab || '',
      item.catatan || '',
      item.dibuat_pada,
      item.diubah_pada,
    ]);
  }

  return rows;
}

function buildBendaharaRows(bendaharaList: AkunBendahara[]): (string | number)[][] {
  // Catatan keamanan: PIN / hash PIN TIDAK pernah ditulis ke Google Sheets.
  // Hanya metadata kelas, nama bendahara, status aktif, dan status ketersediaan PIN yang disinkronkan.
  const header = [
    'ID Bendahara',
    'Nama Kelas',
    'Nama Bendahara',
    'Status Aktif',
    'Status PIN',
    'Dibuat Pada',
    'Diubah Pada',
  ];

  const sorted = [...bendaharaList].sort((a, b) => {
    const kelasCmp = a.nama_kelas.localeCompare(b.nama_kelas, 'id');
    if (kelasCmp !== 0) return kelasCmp;
    return a.nama_bendahara.localeCompare(b.nama_bendahara, 'id');
  });

  const rows = sorted.map((b) => [
    b.id,
    b.nama_kelas,
    b.nama_bendahara,
    b.aktif ? 'Aktif' : 'Nonaktif',
    b.pin_hash ? 'Aktif (Lokal)' : 'Belum Diatur',
    b.dibuat_pada,
    b.diubah_pada,
  ]);

  return [header, ...rows];
}

function buildPengaturanRows(data: AppData): (string | number)[][] {
  const sortedCfg = [...data.pengaturan].sort((a, b) =>
    a.berlaku_mulai.localeCompare(b.berlaku_mulai)
  );

  const rows: (string | number)[][] = [
    ['PENGATURAN & PROFIL KASKELAS', 'Nilai'],
    ['Nama Kelas Utama', data.profil.nama_kelas],
    ['Nama Penanggung Jawab / Admin', data.profil.nama_bendahara],
    ['Jumlah Bendahara Terdaftar', data.bendahara.length],
    ['Versi Skema Data', data.version],
    [],
    ['ID Pengaturan', 'Berlaku Mulai (Senin)', 'Nominal Iuran (Rp)'],
  ];

  for (const cfg of sortedCfg) {
    rows.push([cfg.id, cfg.berlaku_mulai, cfg.nominal_iuran]);
  }

  return rows;
}

function buildRiwayatRows(riwayatList: RiwayatLog[]): (string | number)[][] {
  const header = ['ID Log', 'Waktu (ISO)', 'Aksi', 'Detail', 'Pelaku / Role'];
  const rows = riwayatList.slice(0, 150).map((log) => [
    log.id,
    log.waktu,
    log.aksi,
    log.detail,
    log.pelaku,
  ]);
  return [header, ...rows];
}

/**
 * Menulis seluruh database (Siswa, Pembayaran, Rekap Mingguan, Rekap Bulanan, Cashflow,
 * Bendahara, Pengaturan, dan Riwayat) ke Google Sheets secara bersih.
 */
export async function syncDatabaseToSheets(
  accessToken: string,
  spreadsheetId: string,
  data: AppData,
  rekapMingguan: RekapMingguan,
  rekapBulanan: RekapBulanan
): Promise<{ spreadsheetTitle: string; syncedAt: string }> {
  const meta = await ensureDatabaseTabs(accessToken, spreadsheetId);

  const rangesToClear = [
    `'${SHEET_TABS.SISWA}'!A:Z`,
    `'${SHEET_TABS.PEMBAYARAN}'!A:Z`,
    `'${SHEET_TABS.REKAP_MINGGUAN}'!A:Z`,
    `'${SHEET_TABS.REKAP_BULANAN}'!A:Z`,
    `'${SHEET_TABS.CASHFLOW}'!A:Z`,
    `'${SHEET_TABS.BENDAHARA}'!A:Z`,
    `'${SHEET_TABS.PENGATURAN}'!A:Z`,
    `'${SHEET_TABS.RIWAYAT}'!A:Z`,
  ];

  await sheetsFetch(
    `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}/values:batchClear`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({ ranges: rangesToClear }),
    }
  );

  await sheetsFetch(
    `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}/values:batchUpdate`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        valueInputOption: 'RAW',
        data: [
          {
            range: `'${SHEET_TABS.SISWA}'!A1`,
            values: buildSiswaRows(data.siswa),
          },
          {
            range: `'${SHEET_TABS.PEMBAYARAN}'!A1`,
            values: buildPembayaranRows(data.pembayaran, data.siswa),
          },
          {
            range: `'${SHEET_TABS.REKAP_MINGGUAN}'!A1`,
            values: buildRekapMingguanRows(rekapMingguan, data.profil.nama_kelas),
          },
          {
            range: `'${SHEET_TABS.REKAP_BULANAN}'!A1`,
            values: buildRekapBulananRows(rekapBulanan, data.profil.nama_kelas),
          },
          {
            range: `'${SHEET_TABS.CASHFLOW}'!A1`,
            values: buildCashflowRows(
              data.pembayaran,
              data.pengeluaran,
              data.profil.nama_kelas
            ),
          },
          {
            range: `'${SHEET_TABS.BENDAHARA}'!A1`,
            values: buildBendaharaRows(data.bendahara),
          },
          {
            range: `'${SHEET_TABS.PENGATURAN}'!A1`,
            values: buildPengaturanRows(data),
          },
          {
            range: `'${SHEET_TABS.RIWAYAT}'!A1`,
            values: buildRiwayatRows(data.riwayat),
          },
        ],
      }),
    }
  );

  return {
    spreadsheetTitle: meta.properties.title,
    syncedAt: new Date().toISOString(),
  };
}

/**
 * Membaca data dari tab Siswa, Pembayaran, Cashflow, Bendahara, Pengaturan, dan Riwayat
 * di Google Sheets agar perubahan dari spreadsheet dapat langsung dimuat ulang ke aplikasi.
 */
export async function loadDatabaseFromSheets(
  accessToken: string,
  spreadsheetId: string
): Promise<{
  spreadsheetTitle: string;
  siswa: Siswa[];
  pembayaran: Pembayaran[];
  pengeluaran: Pengeluaran[];
  bendahara: AkunBendahara[] | null;
  pengaturan: PengaturanIuran[] | null;
  profilPatch: { nama_kelas?: string; nama_bendahara?: string } | null;
  riwayat: RiwayatLog[] | null;
}> {
  const meta = await ensureDatabaseTabs(accessToken, spreadsheetId);
  const rangesParam = [
    `'${SHEET_TABS.SISWA}'!A1:H`,
    `'${SHEET_TABS.PEMBAYARAN}'!A1:K`,
    `'${SHEET_TABS.CASHFLOW}'!A1:J`,
    `'${SHEET_TABS.BENDAHARA}'!A1:G`,
    `'${SHEET_TABS.PENGATURAN}'!A1:C`,
    `'${SHEET_TABS.RIWAYAT}'!A1:E`,
  ]
    .map((r) => `ranges=${encodeURIComponent(r)}`)
    .join('&');

  const res = await sheetsFetch<{
    valueRanges?: { values?: string[][] }[];
  }>(
    `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}/values:batchGet?${rangesParam}`,
    accessToken
  );

  const siswaSheet = res.valueRanges?.[0]?.values || [];
  const pembayaranSheet = res.valueRanges?.[1]?.values || [];
  const cashflowSheet = res.valueRanges?.[2]?.values || [];
  const bendaharaSheet = res.valueRanges?.[3]?.values || [];
  const pengaturanSheet = res.valueRanges?.[4]?.values || [];
  const riwayatSheet = res.valueRanges?.[5]?.values || [];

  const siswaHeader = siswaSheet[0] || [];
  const siswaRaw = siswaSheet.slice(1);
  const pembayaranHeader = pembayaranSheet[0] || [];
  const pembayaranRaw = pembayaranSheet.slice(1);

  const siswaHasKelasCol = (siswaHeader[3] || '').toLowerCase().includes('kelas');
  const payHasKelasCol = (pembayaranHeader[3] || '').toLowerCase().includes('kelas');

  const nowIso = new Date().toISOString();

  const siswa: Siswa[] = [];
  const siswaNameToId = new Map<string, string>();

  for (let i = 0; i < siswaRaw.length; i++) {
    const row = siswaRaw[i];
    const nama = (row[2] || '').trim();
    if (!nama) continue;
    const id = (row[0] || '').trim() || `sis_sheet_${i + 1}`;
    const kelas = siswaHasKelasCol ? (row[3] || '').trim() : '';
    const offset = siswaHasKelasCol ? 1 : 0;
    const statusRaw = (row[3 + offset] || 'Aktif').trim().toLowerCase();
    const aktif = statusRaw !== 'nonaktif' && statusRaw !== 'false';
    const tglNonaktif = (row[4 + offset] || '').trim() || null;

    siswa.push({
      id,
      no_absen: (row[1] || '').trim(),
      nama,
      kelas,
      aktif,
      tanggal_nonaktif: aktif ? null : tglNonaktif || getTodayString(),
      catatan: (row[5 + offset] || '').trim(),
      dibuat_pada: (row[6 + offset] || '').trim() || nowIso,
    });
    siswaNameToId.set(nama.toLowerCase(), id);
  }

  const pembayaran: Pembayaran[] = [];
  const pOff = payHasKelasCol ? 1 : 0;
  for (let i = 0; i < pembayaranRaw.length; i++) {
    const row = pembayaranRaw[i];
    const rawSiswaId = (row[1] || '').trim();
    const rawSiswaNama = (row[2] || '').trim();
    const resolvedSiswaId =
      rawSiswaId || siswaNameToId.get(rawSiswaNama.toLowerCase()) || '';
    if (!resolvedSiswaId) continue;

    const rawTglBayar = (row[4 + pOff] || '').trim() || getTodayString();
    const rawMingguMulai = (row[3 + pOff] || '').trim();
    const mingguMulai = /^\d{4}-\d{2}-\d{2}$/.test(rawMingguMulai)
      ? getMondayOfDate(rawMingguMulai)
      : getMondayOfDate(rawTglBayar);

    const jumlahNum = Number(String(row[5 + pOff] || '0').replace(/[^0-9.-]/g, ''));
    const jumlah = Number.isFinite(jumlahNum) ? Math.max(0, Math.round(jumlahNum)) : 0;

    const statusStr = (row[6 + pOff] || '').trim().toLowerCase();
    const status: StatusPembayaran =
      statusStr === 'lunas'
        ? 'lunas'
        : statusStr === 'sebagian'
          ? 'sebagian'
          : jumlah > 0
            ? 'sebagian'
            : 'belum';

    pembayaran.push({
      id: (row[0] || '').trim() || `pay_sheet_${i + 1}`,
      siswa_id: resolvedSiswaId,
      minggu_mulai: mingguMulai,
      tanggal_bayar: /^\d{4}-\d{2}-\d{2}$/.test(rawTglBayar)
        ? rawTglBayar
        : getTodayString(),
      jumlah,
      status,
      catatan: (row[7 + pOff] || '').trim(),
      dibuat_pada: (row[8 + pOff] || '').trim() || nowIso,
      diubah_pada: (row[9 + pOff] || '').trim() || nowIso,
    });
  }

  const validKategori = new Set<string>(KATEGORI_PENGELUARAN_LIST);

  const cashflowHeaderKelas = (cashflowSheet[0]?.[1] || '').trim();
  const pengeluaran: Pengeluaran[] = [];
  const expHeaderIdx = cashflowSheet.findIndex((row) =>
    (row[0] || '').toLowerCase().includes('id pengeluaran')
  );
  if (expHeaderIdx >= 0) {
    const expHeader = cashflowSheet[expHeaderIdx] || [];
    const expHasKelasCol = (expHeader[1] || '').toLowerCase().includes('kelas');
    const eOff = expHasKelasCol ? 1 : 0;
    const expRows = cashflowSheet.slice(expHeaderIdx + 1);
    for (let i = 0; i < expRows.length; i++) {
      const row = expRows[i];
      const keterangan = (row[2 + eOff] || '').trim();
      if (!keterangan) continue;
      const kelas = expHasKelasCol
        ? (row[1] || '').trim() || cashflowHeaderKelas
        : cashflowHeaderKelas;
      const rawTgl = (row[1 + eOff] || '').trim();
      const tanggal = /^\d{4}-\d{2}-\d{2}$/.test(rawTgl) ? rawTgl : getTodayString();
      const rawKat = (row[3 + eOff] || '').trim();
      const kategori: KategoriPengeluaran = validKategori.has(rawKat)
        ? (rawKat as KategoriPengeluaran)
        : 'Lainnya';
      const jumlahNum = Number(String(row[4 + eOff] || '0').replace(/[^0-9.-]/g, ''));
      const jumlah = Number.isFinite(jumlahNum) ? Math.max(0, Math.round(jumlahNum)) : 0;
      if (jumlah <= 0) continue;

      pengeluaran.push({
        id: (row[0] || '').trim() || `exp_sheet_${i + 1}`,
        kelas,
        tanggal,
        keterangan,
        kategori,
        jumlah,
        penanggung_jawab: (row[5 + eOff] || '').trim(),
        catatan: (row[6 + eOff] || '').trim(),
        dibuat_pada: (row[7 + eOff] || '').trim() || nowIso,
        diubah_pada: (row[8 + eOff] || '').trim() || nowIso,
      });
    }
  }

  // Tab Bendahara (opsional pada spreadsheet lama -> null jika belum memiliki header)
  let bendahara: AkunBendahara[] | null = null;
  if (bendaharaSheet.length > 0 && (bendaharaSheet[0]?.[0] || '').toLowerCase().includes('id bendahara')) {
    bendahara = [];
    const bndRows = bendaharaSheet.slice(1);
    for (let i = 0; i < bndRows.length; i++) {
      const row = bndRows[i];
      const namaKelas = (row[1] || '').trim();
      const namaBendahara = (row[2] || '').trim();
      if (!namaKelas || !namaBendahara) continue;
      const statusRaw = (row[3] || 'Aktif').trim().toLowerCase();
      bendahara.push({
        id: (row[0] || '').trim() || `bnd_sheet_${i + 1}`,
        nama_kelas: namaKelas,
        nama_bendahara: namaBendahara,
        pin_hash: '', // PIN selalu dipertahankan/diatur lokal di perangkat
        aktif: statusRaw !== 'nonaktif' && statusRaw !== 'false',
        dibuat_pada: (row[5] || '').trim() || nowIso,
        diubah_pada: (row[6] || '').trim() || nowIso,
      });
    }
  }

  // Tab Pengaturan (Profil kelas & tarif nominal iuran)
  let pengaturan: PengaturanIuran[] | null = null;
  let profilPatch: { nama_kelas?: string; nama_bendahara?: string } | null = null;
  if (pengaturanSheet.length > 0) {
    const patch: { nama_kelas?: string; nama_bendahara?: string } = {};
    for (const row of pengaturanSheet) {
      const key = (row[0] || '').trim().toLowerCase();
      const val = (row[1] || '').trim();
      if (key === 'nama kelas utama' && val) patch.nama_kelas = val;
      if (key === 'nama penanggung jawab / admin' && val) patch.nama_bendahara = val;
    }
    if (patch.nama_kelas || patch.nama_bendahara) {
      profilPatch = patch;
    }

    const cfgHeaderIdx = pengaturanSheet.findIndex((row) =>
      (row[0] || '').toLowerCase().includes('id pengaturan')
    );
    if (cfgHeaderIdx >= 0) {
      const parsedCfg: PengaturanIuran[] = [];
      const cfgRows = pengaturanSheet.slice(cfgHeaderIdx + 1);
      for (let i = 0; i < cfgRows.length; i++) {
        const row = cfgRows[i];
        const rawDate = (row[1] || '').trim();
        const nominalNum = Number(String(row[2] || '0').replace(/[^0-9.-]/g, ''));
        if (!/^\d{4}-\d{2}-\d{2}$/.test(rawDate) || !Number.isFinite(nominalNum) || nominalNum <= 0) {
          continue;
        }
        parsedCfg.push({
          id: (row[0] || '').trim() || `cfg_sheet_${i + 1}`,
          berlaku_mulai: rawDate,
          nominal_iuran: Math.round(nominalNum),
        });
      }
      if (parsedCfg.length > 0) {
        pengaturan = parsedCfg;
      }
    }
  }

  // Tab Riwayat
  let riwayat: RiwayatLog[] | null = null;
  if (riwayatSheet.length > 0 && (riwayatSheet[0]?.[0] || '').toLowerCase().includes('id log')) {
    const parsedLogs: RiwayatLog[] = [];
    for (let i = 1; i < riwayatSheet.length; i++) {
      const row = riwayatSheet[i];
      const aksi = (row[2] || '').trim();
      if (!aksi) continue;
      parsedLogs.push({
        id: (row[0] || '').trim() || `log_sheet_${i}`,
        waktu: (row[1] || '').trim() || nowIso,
        aksi,
        detail: (row[3] || '').trim(),
        pelaku: (row[4] || '').trim() || 'Bendahara',
      });
    }
    riwayat = parsedLogs.slice(0, 150);
  }

  return {
    spreadsheetTitle: meta.properties.title,
    siswa,
    pembayaran,
    pengeluaran,
    bendahara,
    pengaturan,
    profilPatch,
    riwayat,
  };
}
