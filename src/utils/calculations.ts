import {
  BarisMatriksSiswa,
  KATEGORI_PENGELUARAN_LIST,
  KategoriPengeluaran,
  Pembayaran,
  PengaturanIuran,
  Pengeluaran,
  RekapBulanan,
  RekapMingguan,
  RincianSiswaMingguan,
  RingkasanMingguBulanan,
  SelMatriksBulanan,
  Siswa,
  StatusPembayaran,
  TunggakanMingguLaluItem,
} from '../types';
import {
  addWeeks,
  createId,
  formatBulanSingkat,
  formatBulanTahun,
  formatRupiah,
  formatWeekRange,
  getCurrentMonthString,
  getMondaysInMonth,
  getMondayOfDate,
  getSundayOfMonday,
  isCrossMonthWeek,
  shiftMonth,
} from './dateAndFormat';

/**
 * Mengurutkan siswa: berdasarkan no_absen numerik terlebih dahulu, lalu abjad nama.
 */
export function sortSiswa(list: Siswa[]): Siswa[] {
  return [...list].sort((a, b) => {
    const numA = parseInt(a.no_absen, 10);
    const numB = parseInt(b.no_absen, 10);
    const hasA = !Number.isNaN(numA);
    const hasB = !Number.isNaN(numB);
    if (hasA && hasB && numA !== numB) return numA - numB;
    if (hasA && !hasB) return -1;
    if (!hasA && hasB) return 1;
    return a.nama.localeCompare(b.nama, 'id');
  });
}

function sortPengaturan(pengaturanList: PengaturanIuran[]): PengaturanIuran[] {
  return [...pengaturanList].sort((a, b) =>
    a.berlaku_mulai.localeCompare(b.berlaku_mulai)
  );
}

function getNominalFromSorted(
  mingguMulai: string,
  sortedPengaturan: PengaturanIuran[]
): number {
  if (!sortedPengaturan.length) return 5000;
  let activeNominal = sortedPengaturan[0].nominal_iuran;
  for (const item of sortedPengaturan) {
    if (mingguMulai >= item.berlaku_mulai) {
      activeNominal = item.nominal_iuran;
    } else {
      break;
    }
  }
  return activeNominal;
}

function groupPaymentsByStudent(
  pembayaranList: Pembayaran[]
): Map<string, Pembayaran[]> {
  const map = new Map<string, Pembayaran[]>();
  for (const p of pembayaranList) {
    const existing = map.get(p.siswa_id);
    if (existing) {
      existing.push(p);
    } else {
      map.set(p.siswa_id, [p]);
    }
  }
  return map;
}

/**
 * Mencari nominal iuran yang berlaku untuk suatu minggu (mingguMulai = Senin YYYY-MM-DD).
 * Aturan bisnis: Perubahan nominal hanya berlaku untuk minggu pada/setelah berlaku_mulai;
 * data minggu lama tetap menggunakan nominal historisnya.
 */
export function getNominalForWeek(
  mingguMulai: string,
  pengaturanList: PengaturanIuran[]
): number {
  return getNominalFromSorted(mingguMulai, sortPengaturan(pengaturanList));
}

/**
 * Mengecek apakah siswa aktif (wajib iuran) pada minggu tertentu.
 * Aturan bisnis: Siswa nonaktif tidak dihitung dalam target mulai minggu tanggal_nonaktif ke depan,
 * sementara riwayat minggu sebelumnya tetap dipertahankan.
 */
export function isStudentActiveForWeek(siswa: Siswa, mingguMulai: string): boolean {
  if (siswa.aktif) return true;
  if (!siswa.tanggal_nonaktif) return false;
  const mondayNonaktif = getMondayOfDate(siswa.tanggal_nonaktif);
  return mingguMulai < mondayNonaktif;
}

/**
 * Menghitung garis waktu saldo kredit (kelebihan bayar) seorang siswa secara kronologis.
 * Aturan bisnis:
 * - Jika pada minggu T siswa membayar lebih dari nominal wajib, selisih lebihnya menjadi kredit
 *   untuk menutup kewajiban minggu-minggu aktif berikutnya (T+1, T+2, ...).
 * - Tunggakan = max(0, nominal_wajib - (bayar_langsung + kredit_terpakai)).
 */
export interface EvaluasiMingguSiswa {
  mingguMulai: string;
  aktifDiMingguIni: boolean;
  nominalWajib: number;
  pembayaran: Pembayaran | null;
  jumlahBayarLangsung: number;
  kreditTerpakai: number;
  totalEfektif: number;
  kelebihanBaru: number;
  sisaTunggakan: number;
  statusEfektif: StatusPembayaran;
  saldoKreditAkhir: number;
}

function evaluateStudentWeeksInternal(
  siswa: Siswa,
  studentPayments: Pembayaran[],
  sortedPengaturan: PengaturanIuran[],
  targetWeeks: string[]
): Map<string, EvaluasiMingguSiswa> {
  const paymentByWeek = new Map<string, Pembayaran>();
  for (const p of studentPayments) {
    paymentByWeek.set(p.minggu_mulai, p);
  }

  // Kumpulkan seluruh rentang minggu kronologis dari minggu pembayaran paling awal
  // hingga minggu terjauh yang diminta agar kredit selalu mengalir secara akurat.
  const allCandidateWeeks = new Set<string>(targetWeeks);
  for (const p of studentPayments) {
    allCandidateWeeks.add(p.minggu_mulai);
  }

  const sortedPoints = Array.from(allCandidateWeeks).sort();
  const result = new Map<string, EvaluasiMingguSiswa>();
  if (sortedPoints.length === 0) return result;

  // Bangun urutan minggu kontinu dari minggu paling awal sampai minggu paling akhir
  // (dibatasi maksimal 156 minggu untuk menjaga performa bila ada input tanggal ekstrem).
  const firstWeek = sortedPoints[0];
  const lastWeek = sortedPoints[sortedPoints.length - 1];
  const timelineSet = new Set<string>(sortedPoints);
  let cursor = firstWeek;
  let guard = 0;
  while (cursor <= lastWeek && guard < 156) {
    timelineSet.add(cursor);
    cursor = addWeeks(cursor, 1);
    guard++;
  }
  const timeline = Array.from(timelineSet).sort();

  let runningCredit = 0;

  for (const week of timeline) {
    const aktif = isStudentActiveForWeek(siswa, week);
    const nominalWajib = aktif ? getNominalFromSorted(week, sortedPengaturan) : 0;
    const pembayaran = paymentByWeek.get(week) ?? null;
    const jumlahBayarLangsung = pembayaran ? Math.max(0, pembayaran.jumlah) : 0;

    // Jika siswa tidak aktif dan tidak ada pembayaran, kredit tetap disimpan tanpa terpakai.
    let kreditTerpakai = 0;
    let kelebihanBaru = 0;
    let totalEfektif = 0;
    let sisaTunggakan = 0;
    let statusEfektif: StatusPembayaran = 'belum';

    if (aktif) {
      // Gunakan pembayaran langsung dulu, lalu tambahkan kredit berjalan jika masih kurang
      const kurangSetelahBayar = Math.max(0, nominalWajib - jumlahBayarLangsung);
      kreditTerpakai = Math.min(runningCredit, kurangSetelahBayar);
      runningCredit -= kreditTerpakai;

      // Jika pembayaran langsung melebihi nominal wajib, kelebihannya menjadi kredit baru
      kelebihanBaru = Math.max(0, jumlahBayarLangsung - nominalWajib);
      runningCredit += kelebihanBaru;

      totalEfektif = Math.min(nominalWajib, jumlahBayarLangsung + kreditTerpakai);
      sisaTunggakan = Math.max(0, nominalWajib - totalEfektif);

      if (sisaTunggakan === 0 && nominalWajib > 0) {
        statusEfektif = 'lunas';
      } else if (totalEfektif > 0) {
        statusEfektif = 'sebagian';
      } else {
        statusEfektif = 'belum';
      }
    } else {
      // Siswa sudah nonaktif pada minggu ini (misal ada catatan historis/kredit)
      totalEfektif = jumlahBayarLangsung;
      sisaTunggakan = 0;
      statusEfektif = jumlahBayarLangsung > 0 ? 'lunas' : 'belum';
    }

    result.set(week, {
      mingguMulai: week,
      aktifDiMingguIni: aktif,
      nominalWajib,
      pembayaran,
      jumlahBayarLangsung,
      kreditTerpakai,
      totalEfektif,
      kelebihanBaru,
      sisaTunggakan,
      statusEfektif,
      saldoKreditAkhir: runningCredit,
    });
  }

  return result;
}

export function evaluateStudentWeeks(
  siswa: Siswa,
  allPembayaran: Pembayaran[],
  pengaturan: PengaturanIuran[],
  targetWeeks: string[]
): Map<string, EvaluasiMingguSiswa> {
  const studentPayments = allPembayaran.filter((p) => p.siswa_id === siswa.id);
  return evaluateStudentWeeksInternal(
    siswa,
    studentPayments,
    sortPengaturan(pengaturan),
    targetWeeks
  );
}

/**
 * Menghitung Rekap Mingguan untuk satu minggu (Senin–Minggu).
 */
export function calculateWeeklyRecap(
  mingguMulai: string,
  siswaList: Siswa[],
  pembayaranList: Pembayaran[],
  pengaturanList: PengaturanIuran[]
): RekapMingguan {
  const sortedSiswa = sortSiswa(siswaList);
  const sortedPengaturan = sortPengaturan(pengaturanList);
  const paymentsByStudent = groupPaymentsByStudent(pembayaranList);
  const nominalIuran = getNominalFromSorted(mingguMulai, sortedPengaturan);
  const rincian: RincianSiswaMingguan[] = [];

  for (const siswa of sortedSiswa) {
    const evalMap = evaluateStudentWeeksInternal(
      siswa,
      paymentsByStudent.get(siswa.id) ?? [],
      sortedPengaturan,
      [mingguMulai]
    );
    const ev = evalMap.get(mingguMulai);
    if (!ev) continue;

    // Tampilkan siswa yang aktif di minggu ini ATAU memiliki catatan bayar di minggu ini
    if (ev.aktifDiMingguIni || ev.pembayaran) {
      rincian.push({
        siswa,
        pembayaran: ev.pembayaran,
        nominalWajib: ev.nominalWajib,
        jumlahBayarLangsung: ev.jumlahBayarLangsung,
        kreditTerpakai: ev.kreditTerpakai,
        totalEfektif: ev.totalEfektif,
        kelebihanBaru: ev.kelebihanBaru,
        sisaTunggakan: ev.sisaTunggakan,
        statusEfektif: ev.statusEfektif,
        aktifDiMingguIni: ev.aktifDiMingguIni,
      });
    }
  }

  const rincianAktif = rincian.filter((r) => r.aktifDiMingguIni);
  const jumlahSiswaAktif = rincianAktif.length;
  const totalTarget = jumlahSiswaAktif * nominalIuran;
  const totalTerkumpul = rincian.reduce((sum, r) => sum + r.jumlahBayarLangsung, 0);
  const totalTunggakan = rincianAktif.reduce((sum, r) => sum + r.sisaTunggakan, 0);

  const jumlahLunas = rincianAktif.filter((r) => r.statusEfektif === 'lunas').length;
  const jumlahSebagian = rincianAktif.filter((r) => r.statusEfektif === 'sebagian').length;
  const jumlahBelum = rincianAktif.filter((r) => r.statusEfektif === 'belum').length;

  const persentaseLunas =
    jumlahSiswaAktif > 0 ? Math.round((jumlahLunas / jumlahSiswaAktif) * 100) : 0;
  const totalEfektifAktif = rincianAktif.reduce((sum, r) => sum + r.totalEfektif, 0);
  const persentaseTerkumpul =
    totalTarget > 0 ? Math.min(100, Math.round((totalEfektifAktif / totalTarget) * 100)) : 0;

  const daftarBelumBayar = rincianAktif.filter((r) => r.statusEfektif !== 'lunas');

  return {
    mingguMulai,
    mingguSelesai: getSundayOfMonday(mingguMulai),
    nominalIuran,
    jumlahSiswaAktif,
    totalTarget,
    totalTerkumpul,
    totalTunggakan,
    jumlahLunas,
    jumlahSebagian,
    jumlahBelum,
    persentaseLunas,
    persentaseTerkumpul,
    rincian,
    daftarBelumBayar,
  };
}

/**
 * Helper internal: menghitung total pemasukan suatu bulan berdasarkan aturan tanggal bayar
 * untuk minggu lintas dua bulan.
 */
function calculateMonthCollectedTotal(
  tahunBulan: string,
  pembayaranList: Pembayaran[]
): number {
  let total = 0;
  for (const p of pembayaranList) {
    if (p.jumlah <= 0) continue;
    if (isCrossMonthWeek(p.minggu_mulai)) {
      // Aturan bisnis: minggu lintas dua bulan dihitung ke bulan tempat tanggal_bayar jatuh
      if (p.tanggal_bayar.slice(0, 7) === tahunBulan) {
        total += p.jumlah;
      }
    } else {
      // Minggu penuh dalam satu bulan mengikuti bulan minggu_mulai
      if (p.minggu_mulai.slice(0, 7) === tahunBulan) {
        total += p.jumlah;
      }
    }
  }
  return total;
}

function calculateMonthlyRecapInternal(
  tahunBulan: string,
  sortedSiswa: Siswa[],
  pembayaranList: Pembayaran[],
  paymentsByStudent: Map<string, Pembayaran[]>,
  sortedPengaturan: PengaturanIuran[],
  includePrevComparison: boolean,
  precomputedEvalPerSiswa?: Map<string, Map<string, EvaluasiMingguSiswa>>
): RekapBulanan {
  const mondays = getMondaysInMonth(tahunBulan);

  // Gunakan hasil evaluasi pra-hitung jika tersedia agar tidak membangun ulang garis waktu tiap bulan
  const evalPerSiswa =
    precomputedEvalPerSiswa ?? new Map<string, Map<string, EvaluasiMingguSiswa>>();
  if (!precomputedEvalPerSiswa) {
    for (const siswa of sortedSiswa) {
      evalPerSiswa.set(
        siswa.id,
        evaluateStudentWeeksInternal(
          siswa,
          paymentsByStudent.get(siswa.id) ?? [],
          sortedPengaturan,
          mondays
        )
      );
    }
  }

  // Hitung ringkasan per minggu (kolom M1..M4/M5)
  const mingguList: RingkasanMingguBulanan[] = mondays.map((monday, idx) => {
    const lintasBulan = isCrossMonthWeek(monday);
    const nominalIuran = getNominalFromSorted(monday, sortedPengaturan);
    let totalTarget = 0;
    let totalTerkumpul = 0;
    let totalTunggakan = 0;

    for (const siswa of sortedSiswa) {
      const ev = evalPerSiswa.get(siswa.id)?.get(monday);
      if (!ev) continue;
      if (ev.aktifDiMingguIni) {
        totalTarget += ev.nominalWajib;
        totalTunggakan += ev.sisaTunggakan;
      }
      if (ev.pembayaran && ev.pembayaran.jumlah > 0) {
        // Jika minggu lintas bulan, hanya hitung uang yang tanggal_bayar-nya jatuh di tahunBulan ini
        const masukBulanIni = lintasBulan
          ? ev.pembayaran.tanggal_bayar.slice(0, 7) === tahunBulan
          : true;
        if (masukBulanIni) {
          totalTerkumpul += ev.pembayaran.jumlah;
        }
      }
    }

    return {
      mingguKe: idx + 1,
      mingguMulai: monday,
      mingguSelesai: getSundayOfMonday(monday),
      lintasBulan,
      nominalIuran,
      totalTarget,
      totalTerkumpul,
      totalTunggakan,
    };
  });

  // Cek apakah ada pembayaran dari minggu lintas bulan sebelumnya (yang Senin-nya di bulan lalu,
  // namun tanggal_bayar jatuh di awal bulan ini).
  let pemasukanLintasBulanSebelumnya = 0;
  for (const p of pembayaranList) {
    if (
      p.jumlah > 0 &&
      isCrossMonthWeek(p.minggu_mulai) &&
      p.minggu_mulai.slice(0, 7) !== tahunBulan &&
      p.tanggal_bayar.slice(0, 7) === tahunBulan
    ) {
      pemasukanLintasBulanSebelumnya += p.jumlah;
    }
  }

  // Bangun baris matriks per siswa
  const matriksSiswa: BarisMatriksSiswa[] = [];
  for (const siswa of sortedSiswa) {
    const evMap = evalPerSiswa.get(siswa.id)!;
    const selMinggu: SelMatriksBulanan[] = mondays.map((monday) => {
      const ev = evMap.get(monday)!;
      const lintasBulan = isCrossMonthWeek(monday);
      const tglBayar = ev.pembayaran?.tanggal_bayar ?? null;
      const lintasBulanKeLain =
        lintasBulan &&
        !!tglBayar &&
        ev.jumlahBayarLangsung > 0 &&
        tglBayar.slice(0, 7) !== tahunBulan;

      const jumlahMasukBulanIni = lintasBulanKeLain ? 0 : ev.jumlahBayarLangsung;

      return {
        mingguMulai: monday,
        aktifDiMingguIni: ev.aktifDiMingguIni,
        nominalWajib: ev.nominalWajib,
        jumlahMasukBulanIni,
        jumlahBayarAsli: ev.jumlahBayarLangsung,
        kreditTerpakai: ev.kreditTerpakai,
        sisaTunggakan: ev.sisaTunggakan,
        statusEfektif: ev.statusEfektif,
        lintasBulanKeLain,
        tanggalBayar: tglBayar,
      };
    });

    // Tampilkan siswa jika pernah aktif di salah satu minggu bulan ini atau punya pembayaran
    const relevan = selMinggu.some((s) => s.aktifDiMingguIni || s.jumlahBayarAsli > 0);
    if (!relevan) continue;

    const totalDibayarBulanIni = selMinggu.reduce((s, c) => s + c.jumlahMasukBulanIni, 0);
    const totalTargetSiswa = selMinggu.reduce(
      (s, c) => s + (c.aktifDiMingguIni ? c.nominalWajib : 0),
      0
    );
    const totalTunggakanSiswa = selMinggu.reduce(
      (s, c) => s + (c.aktifDiMingguIni ? c.sisaTunggakan : 0),
      0
    );
    const lastMonday = mondays[mondays.length - 1];
    const saldoKreditSaatIni = lastMonday ? (evMap.get(lastMonday)?.saldoKreditAkhir ?? 0) : 0;

    matriksSiswa.push({
      siswa,
      selMinggu,
      totalDibayarBulanIni,
      totalTargetSiswa,
      totalTunggakanSiswa,
      saldoKreditSaatIni,
    });
  }

  const totalTarget = mingguList.reduce((s, m) => s + m.totalTarget, 0);
  const totalTerkumpul =
    mingguList.reduce((s, m) => s + m.totalTerkumpul, 0) + pemasukanLintasBulanSebelumnya;
  const totalTunggakan = mingguList.reduce((s, m) => s + m.totalTunggakan, 0);
  const persentaseTerkumpul =
    totalTarget > 0 ? Math.min(100, Math.round((totalTerkumpul / totalTarget) * 100)) : 0;

  // Ringkasan siswa dengan tunggakan terbanyak bulan ini
  const siswaMenunggak = matriksSiswa
    .filter((row) => row.totalTunggakanSiswa > 0)
    .map((row) => ({
      siswa: row.siswa,
      totalTunggakan: row.totalTunggakanSiswa,
      jumlahMingguMenunggak: row.selMinggu.filter(
        (c) => c.aktifDiMingguIni && c.sisaTunggakan > 0
      ).length,
    }))
    .sort((a, b) => b.totalTunggakan - a.totalTunggakan);

  const jumlahSiswaMenunggak = siswaMenunggak.length;
  const topTunggakan = siswaMenunggak.slice(0, 5);

  let perbandinganBulanLalu: RekapBulanan['perbandinganBulanLalu'] = {
    bulanLaluLabel: '-',
    totalBulanLalu: 0,
    selisih: 0,
    persenPerubahan: null,
    arah: 'sama',
  };

  if (includePrevComparison) {
    const prevMonth = shiftMonth(tahunBulan, -1);
    const totalBulanLalu = calculateMonthCollectedTotal(prevMonth, pembayaranList);
    const selisih = totalTerkumpul - totalBulanLalu;
    const persenPerubahan =
      totalBulanLalu > 0 ? Math.round((selisih / totalBulanLalu) * 100) : null;
    const arah: 'naik' | 'turun' | 'sama' =
      selisih > 0 ? 'naik' : selisih < 0 ? 'turun' : 'sama';
    perbandinganBulanLalu = {
      bulanLaluLabel: formatBulanTahun(prevMonth),
      totalBulanLalu,
      selisih,
      persenPerubahan,
      arah,
    };
  }

  return {
    tahunBulan,
    mingguList,
    matriksSiswa,
    pemasukanLintasBulanSebelumnya,
    totalTarget,
    totalTerkumpul,
    totalTunggakan,
    persentaseTerkumpul,
    jumlahSiswaMenunggak,
    topTunggakan,
    perbandinganBulanLalu,
  };
}

/**
 * Menghitung Rekap Bulanan lengkap untuk bulan YYYY-MM:
 * - Matriks siswa x Minggu ke-1 s.d. ke-4/5
 * - Pemasukan per minggu (untuk grafik batang)
 * - Aturan minggu lintas batas dua bulan: dihitung ke bulan tempat tanggal_bayar jatuh
 * - Ringkasan siswa dengan tunggakan terbanyak
 * - Perbandingan dengan bulan sebelumnya
 */
export function calculateMonthlyRecap(
  tahunBulan: string,
  siswaList: Siswa[],
  pembayaranList: Pembayaran[],
  pengaturanList: PengaturanIuran[]
): RekapBulanan {
  return calculateMonthlyRecapInternal(
    tahunBulan,
    sortSiswa(siswaList),
    pembayaranList,
    groupPaymentsByStudent(pembayaranList),
    sortPengaturan(pengaturanList),
    true
  );
}

/**
 * Mencari daftar tunggakan minggu-minggu sebelumnya (hingga 8 minggu ke belakang)
 * untuk seorang siswa agar bendahara bisa melunasi tunggakan lama dengan cepat.
 */
export function getPastArrearsForStudent(
  siswa: Siswa,
  referenceMonday: string,
  pembayaranList: Pembayaran[],
  pengaturanList: PengaturanIuran[],
  lookbackWeeks = 8
): TunggakanMingguLaluItem[] {
  const weeksToCheck: string[] = [];
  for (let i = lookbackWeeks; i >= 1; i--) {
    weeksToCheck.push(addWeeks(referenceMonday, -i));
  }
  const evalMap = evaluateStudentWeeks(siswa, pembayaranList, pengaturanList, weeksToCheck);
  const items: TunggakanMingguLaluItem[] = [];

  for (const w of weeksToCheck) {
    const ev = evalMap.get(w);
    if (ev && ev.aktifDiMingguIni && ev.sisaTunggakan > 0) {
      items.push({
        mingguMulai: w,
        nominalWajib: ev.nominalWajib,
        sudahDibayar: ev.totalEfektif,
        sisaTunggakan: ev.sisaTunggakan,
        pembayaranId: ev.pembayaran?.id ?? null,
      });
    }
  }
  return items;
}

/**
 * Menyusun template pesan pengingat WhatsApp yang sopan & siap salin
 * untuk dibagikan ke grup orang tua / grup kelas.
 */
export function buildWhatsAppReminderText(
  rekap: RekapMingguan,
  namaKelas: string,
  namaBendahara: string
): string {
  const rangeLabel = formatWeekRange(rekap.mingguMulai);

  if (rekap.daftarBelumBayar.length === 0) {
    return [
      `Halo Bapak/Ibu & teman-teman ${namaKelas},`,
      '',
      `Alhamdulillah, iuran kas minggu ${rangeLabel} (${formatRupiah(rekap.nominalIuran)}) sudah LUNAS 100% (${rekap.jumlahSiswaAktif} siswa).`,
      `Total terkumpul: ${formatRupiah(rekap.totalTerkumpul)}.`,
      '',
      `Terima kasih atas kerja samanya.`,
      `— ${namaBendahara}`,
    ].join('\n');
  }

  const lines = rekap.daftarBelumBayar.map((item, idx) => {
    const absen = item.siswa.no_absen ? `[${item.siswa.no_absen}] ` : '';
    const kelas = item.siswa.kelas ? ` (${item.siswa.kelas})` : '';
    const statusText =
      item.statusEfektif === 'sebagian'
        ? `sisa ${formatRupiah(item.sisaTunggakan)} (sudah bayar ${formatRupiah(item.totalEfektif)})`
        : formatRupiah(item.sisaTunggakan);
    return `${idx + 1}. ${absen}${item.siswa.nama}${kelas} — ${statusText}`;
  });

  return [
    `Assalamu'alaikum / Selamat pagi Bapak/Ibu & teman-teman ${namaKelas},`,
    '',
    `Berikut pengingat iuran kas mingguan periode ${rangeLabel} (nominal ${formatRupiah(rekap.nominalIuran)}/minggu).`,
    `Status saat ini: ${rekap.jumlahLunas}/${rekap.jumlahSiswaAktif} siswa lunas.`,
    '',
    `Daftar yang belum lunas (${rekap.daftarBelumBayar.length} siswa):`,
    ...lines,
    '',
    `Total sisa tunggakan minggu ini: ${formatRupiah(rekap.totalTunggakan)}.`,
    `Mohon bantuannya untuk melunasi kepada bendahara kelas. Jika sudah membayar namun belum tercatat, silakan konfirmasi ya. Terima kasih!`,
    `— ${namaBendahara}`,
  ].join('\n');
}

/**
 * Menghitung ringkasan saldo/balance cashflow keseluruhan dari seluruh pemasukan iuran dan pengeluaran.
 */
export function calculateCashflowTotals(
  pembayaranList: Pembayaran[],
  pengeluaranList: Pengeluaran[]
): {
  totalPemasukan: number;
  totalPengeluaran: number;
  balance: number;
} {
  const totalPemasukan = pembayaranList.reduce(
    (sum, p) => sum + Math.max(0, p.jumlah),
    0
  );
  const totalPengeluaran = pengeluaranList.reduce(
    (sum, e) => sum + Math.max(0, e.jumlah),
    0
  );
  return {
    totalPemasukan,
    totalPengeluaran,
    balance: totalPemasukan - totalPengeluaran,
  };
}

export interface MonthlyCashflowCategoryItem {
  kategori: KategoriPengeluaran;
  jumlah: number;
  persen: number;
}

export interface MonthlyCashflowSummary {
  tahunBulan: string;
  pemasukanBulan: number;
  jumlahTransaksiMasuk: number;
  pengeluaranBulan: number;
  jumlahTransaksiKeluar: number;
  arusKasBersih: number;
  pengeluaranPerKategori: MonthlyCashflowCategoryItem[];
}

/**
 * Menghitung ringkasan cashflow untuk bulan tertentu (YYYY-MM) atau semua bulan ('semua'),
 * termasuk total pemasukan iuran, pengeluaran, arus kas bersih, dan komposisi kategori pengeluaran.
 */
export function calculateMonthlyCashflowSummary(
  tahunBulan: string,
  pembayaranList: Pembayaran[],
  pengeluaranList: Pengeluaran[]
): MonthlyCashflowSummary {
  const isAll = tahunBulan === 'semua';
  let pemasukanBulan = 0;
  let jumlahTransaksiMasuk = 0;
  for (const p of pembayaranList) {
    const tgl = p.tanggal_bayar || p.minggu_mulai || '';
    if (p.jumlah > 0 && (isAll || tgl.startsWith(tahunBulan))) {
      pemasukanBulan += p.jumlah;
      jumlahTransaksiMasuk++;
    }
  }

  let pengeluaranBulan = 0;
  let jumlahTransaksiKeluar = 0;
  const kategoriTotals = new Map<KategoriPengeluaran, number>();
  for (const e of pengeluaranList) {
    if (e.jumlah > 0 && (isAll || (e.tanggal || '').startsWith(tahunBulan))) {
      pengeluaranBulan += e.jumlah;
      jumlahTransaksiKeluar++;
      kategoriTotals.set(
        e.kategori,
        (kategoriTotals.get(e.kategori) ?? 0) + e.jumlah
      );
    }
  }

  const pengeluaranPerKategori: MonthlyCashflowCategoryItem[] =
    KATEGORI_PENGELUARAN_LIST.map((kategori) => {
      const jumlah = kategoriTotals.get(kategori) ?? 0;
      const persen =
        pengeluaranBulan > 0 ? Math.round((jumlah / pengeluaranBulan) * 100) : 0;
      return { kategori, jumlah, persen };
    })
      .filter((item) => item.jumlah > 0)
      .sort((a, b) => b.jumlah - a.jumlah);

  return {
    tahunBulan,
    pemasukanBulan,
    jumlahTransaksiMasuk,
    pengeluaranBulan,
    jumlahTransaksiKeluar,
    arusKasBersih: pemasukanBulan - pengeluaranBulan,
    pengeluaranPerKategori,
  };
}

export interface CashflowTrendPoint {
  tahunBulan: string;
  labelSingkat: string;
  labelLengkap: string;
  pemasukan: number;
  pengeluaran: number;
  bersih: number;
}

/**
 * Mengumpulkan daftar bulan (YYYY-MM) terurut kronologis dari seluruh data pembayaran & pengeluaran
 * ditambah bulan acuan agar rentang bulan selalu kontinu.
 */
function collectActiveMonthsRange(
  referenceMonth: string,
  pembayaranList: Pembayaran[],
  pengeluaranList: Pengeluaran[],
  maxMonths = 12
): string[] {
  const monthSet = new Set<string>([referenceMonth]);
  for (const p of pembayaranList) {
    if (p.jumlah > 0) {
      if (p.minggu_mulai && p.minggu_mulai.length >= 7) {
        monthSet.add(p.minggu_mulai.slice(0, 7));
      }
      if (p.tanggal_bayar && p.tanggal_bayar.length >= 7) {
        monthSet.add(p.tanggal_bayar.slice(0, 7));
      }
    }
  }
  for (const e of pengeluaranList) {
    if (e.jumlah > 0 && e.tanggal && e.tanggal.length >= 7) {
      monthSet.add(e.tanggal.slice(0, 7));
    }
  }

  const sorted = Array.from(monthSet).sort();
  if (sorted.length === 0) return [referenceMonth];

  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  const fullRange: string[] = [];
  let cursor = first;
  let guard = 0;
  while (cursor <= last && guard < 36) {
    fullRange.push(cursor);
    cursor = shiftMonth(cursor, 1);
    guard++;
  }

  return fullRange.length > maxMonths
    ? fullRange.slice(fullRange.length - maxMonths)
    : fullRange;
}

/**
 * Menghitung tren pemasukan vs pengeluaran selama N bulan terakhir atau seluruh bulan aktif.
 * Jika bulan terpilih sudah berada di dalam rentang aktif grafik, jendela bulan dipertahankan
 * agar batang bulan lain tidak bergeser atau hilang saat diklik.
 */
export function calculateCashflowTrend(
  selectedPeriod: string,
  pembayaranList: Pembayaran[],
  pengeluaranList: Pengeluaran[],
  monthsCount = 6,
  referenceMonth?: string
): CashflowTrendPoint[] {
  const ref = referenceMonth ?? getCurrentMonthString();
  const activeRange = collectActiveMonthsRange(ref, pembayaranList, pengeluaranList, 12);
  const latestAnchor = activeRange[activeRange.length - 1] ?? ref;

  const baseMonths: string[] =
    activeRange.length >= monthsCount
      ? activeRange
      : Array.from({ length: monthsCount }, (_, idx) =>
          shiftMonth(latestAnchor, -(monthsCount - 1 - idx))
        );

  const baseStart = baseMonths[0];
  const baseEnd = baseMonths[baseMonths.length - 1];

  let months: string[];
  if (selectedPeriod === 'semua') {
    months = baseMonths;
  } else if (selectedPeriod >= baseStart && selectedPeriod <= baseEnd) {
    months = baseMonths;
  } else if (selectedPeriod > baseEnd) {
    months = Array.from({ length: monthsCount }, (_, idx) =>
      shiftMonth(selectedPeriod, -(monthsCount - 1 - idx))
    );
  } else {
    months = Array.from({ length: monthsCount }, (_, idx) =>
      shiftMonth(selectedPeriod, idx)
    );
  }

  const pemasukanByMonth = new Map<string, number>();
  for (const p of pembayaranList) {
    const tgl = p.tanggal_bayar || p.minggu_mulai || '';
    if (p.jumlah <= 0 || tgl.length < 7) continue;
    const key = tgl.slice(0, 7);
    pemasukanByMonth.set(key, (pemasukanByMonth.get(key) ?? 0) + p.jumlah);
  }

  const pengeluaranByMonth = new Map<string, number>();
  for (const e of pengeluaranList) {
    if (e.jumlah <= 0 || !e.tanggal || e.tanggal.length < 7) continue;
    const key = e.tanggal.slice(0, 7);
    pengeluaranByMonth.set(key, (pengeluaranByMonth.get(key) ?? 0) + e.jumlah);
  }

  return months.map((m) => {
    const pemasukan = pemasukanByMonth.get(m) ?? 0;
    const pengeluaran = pengeluaranByMonth.get(m) ?? 0;
    return {
      tahunBulan: m,
      labelSingkat: formatBulanSingkat(m),
      labelLengkap: formatBulanTahun(m),
      pemasukan,
      pengeluaran,
      bersih: pemasukan - pengeluaran,
    };
  });
}

export interface RingkasanKasPerBulanItem {
  tahunBulan: string;
  labelSingkat: string;
  labelLengkap: string;
  totalTarget: number;
  totalTerkumpul: number;
  totalTunggakan: number;
}

export interface RekapSemuaBulanResult {
  rekapGabungan: RekapBulanan;
  perBulan: RingkasanKasPerBulanItem[];
}

/**
 * Menghitung rekap kas gabungan untuk seluruh bulan aktif (All Months)
 * dengan pra-pengurutan sekali untuk efisiensi.
 */
export function calculateAllMonthsKasRecap(
  referenceMonth: string,
  siswaList: Siswa[],
  pembayaranList: Pembayaran[],
  pengeluaranList: Pengeluaran[],
  pengaturanList: PengaturanIuran[]
): RekapSemuaBulanResult {
  const months = collectActiveMonthsRange(
    referenceMonth,
    pembayaranList,
    pengeluaranList,
    24
  );

  const sortedSiswa = sortSiswa(siswaList);
  const sortedPengaturan = sortPengaturan(pengaturanList);
  const paymentsByStudent = groupPaymentsByStudent(pembayaranList);

  // Evaluasi garis waktu kredit/iuran setiap siswa cukup SEKALI untuk seluruh bulan aktif
  const allTargetMondays: string[] = [];
  for (const m of months) {
    for (const monday of getMondaysInMonth(m)) {
      allTargetMondays.push(monday);
    }
  }
  const sharedEvalPerSiswa = new Map<string, Map<string, EvaluasiMingguSiswa>>();
  for (const siswa of sortedSiswa) {
    sharedEvalPerSiswa.set(
      siswa.id,
      evaluateStudentWeeksInternal(
        siswa,
        paymentsByStudent.get(siswa.id) ?? [],
        sortedPengaturan,
        allTargetMondays
      )
    );
  }

  let totalTarget = 0;
  let totalTerkumpul = 0;
  let totalTunggakan = 0;
  const tunggakanPerSiswa = new Map<
    string,
    { siswa: Siswa; totalTunggakan: number; jumlahMingguMenunggak: number }
  >();

  const perBulan: RingkasanKasPerBulanItem[] = months.map((m) => {
    const r = calculateMonthlyRecapInternal(
      m,
      sortedSiswa,
      pembayaranList,
      paymentsByStudent,
      sortedPengaturan,
      false,
      sharedEvalPerSiswa
    );
    totalTarget += r.totalTarget;
    totalTerkumpul += r.totalTerkumpul;
    totalTunggakan += r.totalTunggakan;

    for (const row of r.matriksSiswa) {
      if (row.totalTunggakanSiswa > 0) {
        const existing = tunggakanPerSiswa.get(row.siswa.id);
        const mingguMenunggak = row.selMinggu.filter(
          (c) => c.aktifDiMingguIni && c.sisaTunggakan > 0
        ).length;
        if (existing) {
          existing.totalTunggakan += row.totalTunggakanSiswa;
          existing.jumlahMingguMenunggak += mingguMenunggak;
        } else {
          tunggakanPerSiswa.set(row.siswa.id, {
            siswa: row.siswa,
            totalTunggakan: row.totalTunggakanSiswa,
            jumlahMingguMenunggak: mingguMenunggak,
          });
        }
      }
    }

    return {
      tahunBulan: m,
      labelSingkat: formatBulanSingkat(m),
      labelLengkap: formatBulanTahun(m),
      totalTarget: r.totalTarget,
      totalTerkumpul: r.totalTerkumpul,
      totalTunggakan: r.totalTunggakan,
    };
  });

  const persentaseTerkumpul =
    totalTarget > 0 ? Math.min(100, Math.round((totalTerkumpul / totalTarget) * 100)) : 0;

  const semuaMenunggak = Array.from(tunggakanPerSiswa.values()).sort(
    (a, b) => b.totalTunggakan - a.totalTunggakan
  );

  return {
    rekapGabungan: {
      tahunBulan: 'semua',
      mingguList: [],
      matriksSiswa: [],
      pemasukanLintasBulanSebelumnya: 0,
      totalTarget,
      totalTerkumpul,
      totalTunggakan,
      persentaseTerkumpul,
      jumlahSiswaMenunggak: semuaMenunggak.length,
      topTunggakan: semuaMenunggak.slice(0, 5),
      perbandinganBulanLalu: {
        bulanLaluLabel: '-',
        totalBulanLalu: 0,
        selisih: 0,
        persenPerubahan: null,
        arah: 'sama',
      },
    },
    perBulan,
  };
}

/**
 * Helper immutabel untuk memperbarui atau menambahkan satu catatan pembayaran berdasarkan (siswa_id, minggu_mulai).
 */
export function upsertPaymentInList(
  list: Pembayaran[],
  entry: {
    siswa_id: string;
    minggu_mulai: string;
    jumlah: number;
    status: StatusPembayaran;
    tanggal_bayar: string;
    catatan?: string;
    preserveHigherAmount?: boolean;
  },
  nowIso: string
): Pembayaran[] {
  const idx = list.findIndex(
    (p) => p.siswa_id === entry.siswa_id && p.minggu_mulai === entry.minggu_mulai
  );

  if (idx >= 0) {
    const old = list[idx];
    const nextList = [...list];
    nextList[idx] = {
      ...old,
      jumlah: entry.preserveHigherAmount
        ? Math.max(old.jumlah, entry.jumlah)
        : entry.jumlah,
      status: entry.status,
      tanggal_bayar: entry.tanggal_bayar,
      catatan: entry.catatan !== undefined ? entry.catatan : old.catatan,
      diubah_pada: nowIso,
    };
    return nextList;
  }

  return [
    ...list,
    {
      id: createId('pay'),
      siswa_id: entry.siswa_id,
      minggu_mulai: entry.minggu_mulai,
      jumlah: entry.jumlah,
      status: entry.status,
      tanggal_bayar: entry.tanggal_bayar,
      catatan: entry.catatan ?? '',
      dibuat_pada: nowIso,
      diubah_pada: nowIso,
    },
  ];
}
