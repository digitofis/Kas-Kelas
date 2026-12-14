export type StatusPembayaran = 'lunas' | 'sebagian' | 'belum';

export type TabId =
  | 'ringkasan'
  | 'catat'
  | 'siswa'
  | 'mingguan'
  | 'bulanan'
  | 'cashflow';

export const KATEGORI_PENGELUARAN_LIST = [
  'Perlengkapan Kelas',
  'Kebersihan',
  'Fotokopi & ATK',
  'Kegiatan & Acara',
  'Sosial & Jenguk',
  'Lainnya',
] as const;

export type KategoriPengeluaran = (typeof KATEGORI_PENGELUARAN_LIST)[number];

export interface Pengeluaran {
  id: string;
  /** Nama kelas pemilik catatan pengeluaran (untuk isolasi data per bendahara) */
  kelas: string;
  /** Tanggal pengeluaran (YYYY-MM-DD) */
  tanggal: string;
  keterangan: string;
  kategori: KategoriPengeluaran;
  jumlah: number;
  penanggung_jawab: string;
  catatan: string;
  dibuat_pada: string;
  diubah_pada: string;
}

export interface Siswa {
  id: string;
  nama: string;
  kelas: string;
  no_absen: string;
  aktif: boolean;
  /** Tanggal mulai nonaktif (YYYY-MM-DD). Siswa tidak dihitung dalam target mulai minggu tanggal ini ke depan. */
  tanggal_nonaktif: string | null;
  catatan: string;
  dibuat_pada: string;
}

export interface Pembayaran {
  id: string;
  siswa_id: string;
  /** Tanggal hari Senin (YYYY-MM-DD) sebagai penanda minggu iuran (Senin–Minggu) */
  minggu_mulai: string;
  jumlah: number;
  status: StatusPembayaran;
  /** Tanggal uang benar-benar dibayarkan (YYYY-MM-DD) */
  tanggal_bayar: string;
  catatan: string;
  dibuat_pada: string;
  diubah_pada: string;
}

export interface PengaturanIuran {
  id: string;
  nominal_iuran: number;
  /** Tanggal mulai berlaku (YYYY-MM-DD). Hanya berlaku untuk minggu dengan minggu_mulai >= berlaku_mulai. */
  berlaku_mulai: string;
}

export interface RiwayatLog {
  id: string;
  aksi: string;
  detail: string;
  pelaku: string;
  waktu: string;
}

export interface GoogleSheetLink {
  spreadsheetId: string;
  spreadsheetTitle: string;
  spreadsheetUrl: string;
  lastSyncedAt: string | null;
}

export type UserRole = 'admin' | 'user';

export interface AkunBendahara {
  id: string;
  nama_kelas: string;
  nama_bendahara: string;
  /** Hash PBKDF2-SHA-256 PIN bendahara yang di-assign oleh Admin */
  pin_hash: string;
  aktif: boolean;
  dibuat_pada: string;
  diubah_pada: string;
}

export interface ActiveSession {
  role: UserRole;
  bendaharaId: string | null;
  nama_kelas: string;
  nama_bendahara: string;
}

export interface ProfilKelas {
  nama_kelas: string;
  nama_bendahara: string;
  /** Hash PBKDF2-SHA-256 PIN Admin */
  pin: string | null;
  theme: 'light' | 'dark';
  googleSheet?: GoogleSheetLink | null;
}

export interface AppData {
  version: number;
  profil: ProfilKelas;
  /** Daftar akun operator bendahara (Role User) yang ditambahkan dan di-assign oleh Admin */
  bendahara: AkunBendahara[];
  siswa: Siswa[];
  pembayaran: Pembayaran[];
  pengeluaran: Pengeluaran[];
  pengaturan: PengaturanIuran[];
  riwayat: RiwayatLog[];
}

export interface RincianSiswaMingguan {
  siswa: Siswa;
  pembayaran: Pembayaran | null;
  nominalWajib: number;
  /** Jumlah tunai yang dibayarkan langsung pada minggu ini */
  jumlahBayarLangsung: number;
  /** Saldo kredit yang terbawa dari kelebihan bayar minggu-minggu sebelumnya */
  kreditTerpakai: number;
  /** Total efektif untuk menutup kewajiban minggu ini (bayar langsung + kredit terpakai) */
  totalEfektif: number;
  /** Kelebihan bayar pada minggu ini yang akan diteruskan sebagai kredit ke minggu berikutnya */
  kelebihanBaru: number;
  /** Sisa tunggakan minggu ini (minimal 0) */
  sisaTunggakan: number;
  /** Status efektif setelah memperhitungkan bayar langsung + kredit */
  statusEfektif: StatusPembayaran;
  /** Apakah siswa aktif di minggu ini */
  aktifDiMingguIni: boolean;
}

export interface RekapMingguan {
  mingguMulai: string;
  mingguSelesai: string;
  nominalIuran: number;
  jumlahSiswaAktif: number;
  totalTarget: number;
  /** Total uang kas yang dibayarkan untuk minggu ini */
  totalTerkumpul: number;
  /** Total sisa tunggakan siswa aktif di minggu ini */
  totalTunggakan: number;
  jumlahLunas: number;
  jumlahSebagian: number;
  jumlahBelum: number;
  persentaseLunas: number;
  persentaseTerkumpul: number;
  rincian: RincianSiswaMingguan[];
  daftarBelumBayar: RincianSiswaMingguan[];
}

export interface SelMatriksBulanan {
  mingguMulai: string;
  aktifDiMingguIni: boolean;
  nominalWajib: number;
  /** Jumlah yang dihitung masuk ke bulan yang dipilih (mematuhi aturan tanggal bayar untuk minggu lintas bulan) */
  jumlahMasukBulanIni: number;
  /** Jumlah bayar penuh minggu tersebut (termasuk jika tanggal bayar jatuh di bulan sebelah) */
  jumlahBayarAsli: number;
  kreditTerpakai: number;
  sisaTunggakan: number;
  statusEfektif: StatusPembayaran;
  lintasBulanKeLain: boolean;
  tanggalBayar: string | null;
}

export interface BarisMatriksSiswa {
  siswa: Siswa;
  selMinggu: SelMatriksBulanan[];
  totalDibayarBulanIni: number;
  totalTargetSiswa: number;
  totalTunggakanSiswa: number;
  saldoKreditSaatIni: number;
}

export interface RingkasanMingguBulanan {
  mingguKe: number;
  mingguMulai: string;
  mingguSelesai: string;
  lintasBulan: boolean;
  nominalIuran: number;
  totalTarget: number;
  totalTerkumpul: number;
  totalTunggakan: number;
}

export interface RekapBulanan {
  tahunBulan: string; // YYYY-MM
  mingguList: RingkasanMingguBulanan[];
  matriksSiswa: BarisMatriksSiswa[];
  /** Pemasukan tambahan dari minggu lintas bulan sebelumnya yang tanggal bayarnya jatuh di bulan ini */
  pemasukanLintasBulanSebelumnya: number;
  totalTarget: number;
  totalTerkumpul: number;
  totalTunggakan: number;
  persentaseTerkumpul: number;
  jumlahSiswaMenunggak: number;
  topTunggakan: {
    siswa: Siswa;
    totalTunggakan: number;
    jumlahMingguMenunggak: number;
  }[];
  perbandinganBulanLalu: {
    bulanLaluLabel: string;
    totalBulanLalu: number;
    selisih: number;
    persenPerubahan: number | null;
    arah: 'naik' | 'turun' | 'sama';
  };
}

export interface TunggakanMingguLaluItem {
  mingguMulai: string;
  nominalWajib: number;
  sudahDibayar: number;
  sisaTunggakan: number;
  pembayaranId: string | null;
}
