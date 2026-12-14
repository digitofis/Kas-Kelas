import { AkunBendahara, AppData, GoogleSheetLink, Pembayaran, PengaturanIuran, Pengeluaran, RiwayatLog, Siswa } from '../types';
import { addDays, addWeeks, getMondayOfDate, getTodayString } from '../utils/dateAndFormat';
import { isValidSpreadsheetId, sanitizeGoogleSheetUrl } from '../utils/security';

export const STORAGE_KEY = 'kaskelas_iuran_sekolah_v1';
const DEMO_FLAG_KEY = 'kaskelas_demo_data_v1';

/**
 * Menghasilkan data contoh (±12 siswa, 8 minggu mencakup bulan ini & bulan lalu)
 * agar bendahara bisa langsung mencoba fitur pencatatan, rekap mingguan,
 * rekap bulanan, kredit lebih bayar, dan perbandingan bulan lalu.
 */
export function createSeedData(): AppData {
  const today = getTodayString();
  const thisMonday = getMondayOfDate(today);
  const wMinus1 = addWeeks(thisMonday, -1);
  const wMinus2 = addWeeks(thisMonday, -2);
  const wMinus3 = addWeeks(thisMonday, -3);
  const wMinus4 = addWeeks(thisMonday, -4);
  const wMinus5 = addWeeks(thisMonday, -5);
  const wMinus6 = addWeeks(thisMonday, -6);
  const wMinus7 = addWeeks(thisMonday, -7);
  const wPlus1 = addWeeks(thisMonday, 1);

  const createdAt = `${wMinus7}T08:00:00.000Z`;
  const useDemoData = import.meta.env.DEV || import.meta.env.VITE_ENABLE_DEMO_DATA === 'true';

  const siswa: Siswa[] = [
    {
      id: 'sis_01',
      nama: 'Contoh Siswa 01',
      kelas: 'Kelas Contoh',
      no_absen: '01',
      aktif: true,
      tanggal_nonaktif: null,
      catatan: '',
      dibuat_pada: createdAt,
    },
    {
      id: 'sis_02',
      nama: 'Contoh Siswa 02',
      kelas: 'Kelas Contoh',
      no_absen: '02',
      aktif: true,
      tanggal_nonaktif: null,
      catatan: '',
      dibuat_pada: createdAt,
    },
    {
      id: 'sis_03',
      nama: 'Contoh Siswa 03',
      kelas: 'Kelas Contoh',
      no_absen: '03',
      aktif: true,
      tanggal_nonaktif: null,
      catatan: '',
      dibuat_pada: createdAt,
    },
    {
      id: 'sis_04',
      nama: 'Contoh Siswa 04',
      kelas: 'Kelas Contoh',
      no_absen: '04',
      aktif: true,
      tanggal_nonaktif: null,
      catatan: '',
      dibuat_pada: createdAt,
    },
    {
      id: 'sis_05',
      nama: 'Contoh Siswa 05',
      kelas: 'Kelas Contoh',
      no_absen: '05',
      aktif: true,
      tanggal_nonaktif: null,
      catatan: '',
      dibuat_pada: createdAt,
    },
    {
      id: 'sis_06',
      nama: 'Contoh Siswa 06',
      kelas: 'Kelas Contoh',
      no_absen: '06',
      aktif: true,
      tanggal_nonaktif: null,
      catatan: '',
      dibuat_pada: createdAt,
    },
    {
      id: 'sis_07',
      nama: 'Contoh Siswa 07',
      kelas: 'Kelas Contoh',
      no_absen: '07',
      aktif: true,
      tanggal_nonaktif: null,
      catatan: '',
      dibuat_pada: createdAt,
    },
    {
      id: 'sis_08',
      nama: 'Contoh Siswa 08',
      kelas: 'Kelas Contoh',
      no_absen: '08',
      aktif: true,
      tanggal_nonaktif: null,
      catatan: '',
      dibuat_pada: createdAt,
    },
    {
      id: 'sis_09',
      nama: 'Contoh Siswa 09',
      kelas: 'Kelas Contoh',
      no_absen: '09',
      aktif: true,
      tanggal_nonaktif: null,
      catatan: '',
      dibuat_pada: createdAt,
    },
    {
      id: 'sis_10',
      nama: 'Contoh Siswa 10',
      kelas: 'Kelas Contoh',
      no_absen: '10',
      aktif: true,
      tanggal_nonaktif: null,
      catatan: '',
      dibuat_pada: createdAt,
    },
    {
      id: 'sis_11',
      nama: 'Contoh Siswa 11',
      kelas: 'Kelas Contoh',
      no_absen: '11',
      aktif: true,
      tanggal_nonaktif: null,
      catatan: '',
      dibuat_pada: createdAt,
    },
    {
      id: 'sis_12',
      nama: 'Contoh Siswa 12',
      kelas: 'Kelas Contoh',
      no_absen: '12',
      aktif: false,
      tanggal_nonaktif: wMinus1,
      catatan: '',
      dibuat_pada: createdAt,
    },
  ];

  const pengaturan: PengaturanIuran[] = [
    {
      id: 'cfg_initial',
      nominal_iuran: 5000,
      berlaku_mulai: '2020-01-01',
    },
  ];

  const pembayaran: Pembayaran[] = [];
  let seq = 1;
  const addPay = (
    siswaId: string,
    mingguMulai: string,
    jumlah: number,
    status: 'lunas' | 'sebagian',
    offsetDays = 1,
    catatan = ''
  ) => {
    const tgl = addDays(mingguMulai, offsetDays);
    const iso = `${tgl}T09:15:00.000Z`;
    pembayaran.push({
      id: `pay_${seq++}`,
      siswa_id: siswaId,
      minggu_mulai: mingguMulai,
      jumlah,
      status,
      tanggal_bayar: tgl,
      catatan,
      dibuat_pada: iso,
      diubah_pada: iso,
    });
  };

  // Bulan lalu (4 minggu: wMinus7 .. wMinus4) — mayoritas lunas untuk perbandingan bulan lalu
  const prevWeeks = [wMinus7, wMinus6, wMinus5, wMinus4];
  for (const w of prevWeeks) {
    for (const s of siswa) {
      if (s.id === 'sis_05' && w === wMinus4) {
        addPay(s.id, w, 3000, 'sebagian', 3, 'Baru bawa Rp 3.000');
      } else if (s.id === 'sis_09' && w === wMinus5) {
        // Belum bayar pada minggu tersebut
      } else {
        addPay(s.id, w, 5000, 'lunas', 1);
      }
    }
  }

  // 3 minggu terakhir + minggu berjalan (wMinus3, wMinus2, wMinus1, thisMonday)
  // Contoh Siswa 01: lunas semua + bayar di muka sampai minggu depan
  [wMinus3, wMinus2, wMinus1, thisMonday, wPlus1].forEach((w, i) =>
    addPay('sis_01', w, 5000, 'lunas', 0, i >= 3 ? 'Bayar di muka (2 minggu)' : '')
  );

  // Aisyah, Citra, Gita, Indah: lunas semua 4 minggu
  for (const sid of ['sis_02', 'sis_04', 'sis_08', 'sis_10']) {
    for (const w of [wMinus3, wMinus2, wMinus1, thisMonday]) {
      addPay(sid, w, 5000, 'lunas', 1);
    }
  }

  // Bagas Pratama: lunas w-3 & w-2, sebagian di w-1 (Rp 3.000), sebagian di minggu ini (Rp 2.000)
  addPay('sis_03', wMinus3, 5000, 'lunas', 2);
  addPay('sis_03', wMinus2, 5000, 'lunas', 2);
  addPay('sis_03', wMinus1, 3000, 'sebagian', 4, 'Cicilan pertama');
  addPay('sis_03', thisMonday, 2000, 'sebagian', 1, 'Sisa menyusul hari Jumat');

  // Dimas Aditya: lunas w-3, belum bayar w-2, w-1, minggu ini (top tunggakan)
  addPay('sis_05', wMinus3, 5000, 'lunas', 2);

  // Eka Sari: lunas w-3, w-2, w-1; belum bayar minggu ini
  addPay('sis_06', wMinus3, 5000, 'lunas', 1);
  addPay('sis_06', wMinus2, 5000, 'lunas', 1);
  addPay('sis_06', wMinus1, 5000, 'lunas', 2);

  // Farhan Ramadhan: lunas w-3, bayar Rp 10.000 di w-2 (lebih Rp 5.000 jadi kredit untuk w-1!), bayar Rp 3.000 di minggu ini
  addPay('sis_07', wMinus3, 5000, 'lunas', 1);
  addPay('sis_07', wMinus2, 10000, 'lunas', 1, 'Bayar Rp 10.000 (kelebihan Rp 5.000 untuk minggu berikutnya)');
  addPay('sis_07', thisMonday, 3000, 'sebagian', 2, 'Kurang Rp 2.000');

  // Hendra Wijaya: lunas w-3 & w-2, sebagian w-1 (Rp 2.500), belum minggu ini
  addPay('sis_09', wMinus3, 5000, 'lunas', 2);
  addPay('sis_09', wMinus2, 5000, 'lunas', 2);
  addPay('sis_09', wMinus1, 2500, 'sebagian', 3, 'Baru setengah');

  // Kevin Mahendra: lunas w-3, w-2, w-1; belum minggu ini
  addPay('sis_11', wMinus3, 5000, 'lunas', 1);
  addPay('sis_11', wMinus2, 5000, 'lunas', 2);
  addPay('sis_11', wMinus1, 5000, 'lunas', 1);

  // Luthfi Hakim (nonaktif sejak wMinus1): tetap punya riwayat lunas di w-3 & w-2
  addPay('sis_12', wMinus3, 5000, 'lunas', 1);
  addPay('sis_12', wMinus2, 5000, 'lunas', 1);

  const pengeluaran: Pengeluaran[] = [
    {
      id: 'exp_1',
      kelas: 'Kelas Contoh',
      tanggal: addDays(wMinus4, 2),
      keterangan: 'Pembelian spidol papan tulis (3 pcs) & penghapus',
      kategori: 'Perlengkapan Kelas',
      jumlah: 28000,
      penanggung_jawab: 'Bendahara Contoh',
      catatan: 'Nota toko ATK sekolah',
      dibuat_pada: `${addDays(wMinus4, 2)}T10:30:00.000Z`,
      diubah_pada: `${addDays(wMinus4, 2)}T10:30:00.000Z`,
    },
    {
      id: 'exp_2',
      kelas: 'Kelas Contoh',
      tanggal: addDays(wMinus2, 3),
      keterangan: 'Pembelian sapu ijuk, kemoceng & cairan pel kelas',
      kategori: 'Kebersihan',
      jumlah: 42000,
      penanggung_jawab: 'Sekretaris Kelas',
      catatan: 'Persiapan lomba kebersihan kelas',
      dibuat_pada: `${addDays(wMinus2, 3)}T11:00:00.000Z`,
      diubah_pada: `${addDays(wMinus2, 3)}T11:00:00.000Z`,
    },
    {
      id: 'exp_3',
      kelas: 'Kelas Contoh',
      tanggal: addDays(wMinus1, 1),
      keterangan: 'Fotokopi lembar latihan soal Matematika',
      kategori: 'Fotokopi & ATK',
      jumlah: 24000,
      penanggung_jawab: 'Bendahara Contoh',
      catatan: '12 siswa × 4 lembar',
      dibuat_pada: `${addDays(wMinus1, 1)}T09:45:00.000Z`,
      diubah_pada: `${addDays(wMinus1, 1)}T09:45:00.000Z`,
    },
    {
      id: 'exp_4',
      kelas: 'Kelas Contoh',
      tanggal: addDays(thisMonday, 1),
      keterangan: 'Contoh pengeluaran kegiatan kelas',
      kategori: 'Sosial & Jenguk',
      jumlah: 50000,
      penanggung_jawab: 'Wali Kelas & Perwakilan Siswa',
      catatan: 'Data simulasi; bukan transaksi nyata',
      dibuat_pada: `${addDays(thisMonday, 1)}T13:15:00.000Z`,
      diubah_pada: `${addDays(thisMonday, 1)}T13:15:00.000Z`,
    },
  ];

  const riwayat: RiwayatLog[] = [
    {
      id: 'log_1',
      aksi: 'Inisialisasi Data',
      detail: 'Data simulasi anonim dimuat untuk latihan. Seluruh nama dan transaksi adalah contoh fiktif.',
      pelaku: 'Bendahara Kelas',
      waktu: new Date().toISOString(),
    },
  ];

  return {
    version: 2,
    profil: {
      nama_kelas: 'Kelas Contoh',
      nama_bendahara: 'Bendahara Contoh',
      pin: null,
      theme: 'light',
    },
    bendahara: [],
    siswa: useDemoData ? siswa : [],
    pembayaran: useDemoData ? pembayaran : [],
    pengeluaran: useDemoData ? pengeluaran : [],
    pengaturan,
    riwayat: useDemoData ? riwayat : [],
  };
}

/** Memvalidasi dan menormalisasi objek AppData (untuk localStorage & pemulihan cadangan JSON) */
export function normalizeAppData(
  parsed: Partial<AppData> | null | undefined
): AppData | null {
  if (
    !parsed ||
    !Array.isArray(parsed.siswa) ||
    !Array.isArray(parsed.pembayaran) ||
    !Array.isArray(parsed.pengaturan)
  ) {
    return null;
  }

  let safeGoogleSheet: GoogleSheetLink | null = null;
  const rawSheet = parsed.profil?.googleSheet;
  if (rawSheet && typeof rawSheet === 'object' && isValidSpreadsheetId(rawSheet.spreadsheetId)) {
    const safeUrl = sanitizeGoogleSheetUrl(rawSheet.spreadsheetUrl, rawSheet.spreadsheetId);
    if (safeUrl) {
      safeGoogleSheet = {
        spreadsheetId: rawSheet.spreadsheetId.trim(),
        spreadsheetTitle:
          typeof rawSheet.spreadsheetTitle === 'string' && rawSheet.spreadsheetTitle.trim()
            ? rawSheet.spreadsheetTitle.trim()
            : 'Database Iuran Sekolah',
        spreadsheetUrl: safeUrl,
        lastSyncedAt: typeof rawSheet.lastSyncedAt === 'string' ? rawSheet.lastSyncedAt : null,
      };
    }
  }

  const rawPin = typeof parsed.profil?.pin === 'string' && parsed.profil.pin.trim()
    ? parsed.profil.pin.trim()
    : null;

  const nowIso = new Date().toISOString();
  const seenBendaharaIds = new Set<string>();
  const normalizedBendahara: AkunBendahara[] = Array.isArray(parsed.bendahara)
    ? parsed.bendahara
        .filter(
          (item): item is AkunBendahara =>
            Boolean(item && typeof item === 'object') &&
            typeof item.nama_kelas === 'string' &&
            item.nama_kelas.trim().length > 0 &&
            typeof item.nama_bendahara === 'string' &&
            item.nama_bendahara.trim().length > 0
        )
        .reduce<AkunBendahara[]>((acc, item, idx) => {
          const id =
            typeof item.id === 'string' && item.id.trim()
              ? item.id.trim()
              : `bnd_restored_${idx + 1}`;
          if (seenBendaharaIds.has(id)) return acc;
          seenBendaharaIds.add(id);
          acc.push({
            id,
            nama_kelas: item.nama_kelas.trim(),
            nama_bendahara: item.nama_bendahara.trim(),
            pin_hash: typeof item.pin_hash === 'string' ? item.pin_hash.trim() : '',
            aktif: item.aktif !== false,
            dibuat_pada:
              typeof item.dibuat_pada === 'string' && item.dibuat_pada.trim()
                ? item.dibuat_pada
                : nowIso,
            diubah_pada:
              typeof item.diubah_pada === 'string' && item.diubah_pada.trim()
                ? item.diubah_pada
                : nowIso,
          });
          return acc;
        }, [])
    : [];

  const defaultKelas = (parsed.profil?.nama_kelas || 'Kelas Contoh').trim();

  return {
    version: Math.max(2, Number(parsed.version) || 2),
    profil: {
      nama_kelas: defaultKelas,
      nama_bendahara: parsed.profil?.nama_bendahara || 'Bendahara Kelas',
      pin: rawPin,
      theme: parsed.profil?.theme === 'dark' ? 'dark' : 'light',
      googleSheet: safeGoogleSheet,
    },
    bendahara: normalizedBendahara,
    siswa: parsed.siswa.map((s) => ({
      ...s,
      kelas: typeof s.kelas === 'string' && s.kelas.trim() ? s.kelas.trim() : defaultKelas,
    })),
    pembayaran: parsed.pembayaran,
    pengeluaran: Array.isArray(parsed.pengeluaran)
      ? parsed.pengeluaran.map((e) => ({
          ...e,
          kelas:
            typeof e.kelas === 'string' && e.kelas.trim() ? e.kelas.trim() : defaultKelas,
        }))
      : [],
    pengaturan:
      parsed.pengaturan.length > 0
        ? parsed.pengaturan
        : [{ id: 'cfg_default', nominal_iuran: 5000, berlaku_mulai: '2020-01-01' }],
    riwayat: Array.isArray(parsed.riwayat) ? parsed.riwayat : [],
  };
}

/**
 * Menggabungkan daftar bendahara dari Google Sheets / cadangan JSON (yang sengaja tidak membawa PIN)
 * dengan hash PIN lokal yang sudah tersimpan di perangkat agar operator tetap bisa login tanpa reset massal.
 */
export function mergeBendaharaWithLocalPins(
  incoming: AkunBendahara[],
  existingLocal: AkunBendahara[]
): AkunBendahara[] {
  const byId = new Map<string, AkunBendahara>();
  const byCompositeKey = new Map<string, AkunBendahara>();
  for (const local of existingLocal) {
    byId.set(local.id, local);
    byCompositeKey.set(
      `${local.nama_kelas.trim().toLowerCase()}::${local.nama_bendahara.trim().toLowerCase()}`,
      local
    );
  }

  return incoming.map((item) => {
    if (item.pin_hash) return item;
    const matched =
      byId.get(item.id) ??
      byCompositeKey.get(
        `${item.nama_kelas.trim().toLowerCase()}::${item.nama_bendahara.trim().toLowerCase()}`
      );
    return {
      ...item,
      pin_hash: matched?.pin_hash || '',
    };
  });
}

export function loadAppData(): AppData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seed = createSeedData();
      if (import.meta.env.DEV || import.meta.env.VITE_ENABLE_DEMO_DATA === 'true') {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
        localStorage.setItem(DEMO_FLAG_KEY, 'true');
        return seed;
      }
      const blank = { ...seed, siswa: [], pembayaran: [], pengeluaran: [], riwayat: [] };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(blank));
      localStorage.removeItem(DEMO_FLAG_KEY);
      return blank;
    }
    const normalized = normalizeAppData(JSON.parse(raw) as Partial<AppData>);
    if (!normalized) {
      const seed = createSeedData();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
      return seed;
    }
    // Old releases may have populated identifiable-looking demo records. Reset once
    // on production upgrade only when the app itself marked them as demo data.
    if (!import.meta.env.DEV && localStorage.getItem(DEMO_FLAG_KEY) === 'true') {
      const blank = { ...normalized, siswa: [], pembayaran: [], pengeluaran: [], riwayat: [] };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(blank));
      localStorage.removeItem(DEMO_FLAG_KEY);
      return blank;
    }
    return normalized;
  } catch {
    return createSeedData();
  }
}

export function saveAppData(data: AppData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Abaikan jika kuota penyimpanan penuh
  }
}
