import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AppData,
  KategoriPengeluaran,
  Pembayaran,
  Pengeluaran,
  RiwayatLog,
  RincianSiswaMingguan,
  Siswa,
  StatusPembayaran,
  TabId,
} from './types';
import {
  createSeedData,
  loadAppData,
  normalizeAppData,
  saveAppData,
} from './data/seedData';
import {
  addWeeks,
  createId,
  formatRupiah,
  formatWeekRangeShort,
  getCurrentMonthString,
  getMondayOfDate,
  getTodayString,
} from './utils/dateAndFormat';
import {
  calculateMonthlyRecap,
  calculateWeeklyRecap,
  getNominalForWeek,
  upsertPaymentInList,
} from './utils/calculations';
import {
  clearAccessToken,
  getAccessToken,
  googleSignIn,
  initAuth,
  logoutGoogle,
} from './services/googleAuth';
import {
  createDatabaseSpreadsheet,
  ensureDatabaseTabs,
  loadDatabaseFromSheets,
  parseSpreadsheetId,
  SheetsAuthExpiredError,
  syncDatabaseToSheets,
} from './services/googleSheets';
import { RingkasanTab } from './components/RingkasanTab';
import { CatatIuranTab } from './components/CatatIuranTab';
import { SiswaTab } from './components/SiswaTab';
import { RekapMingguanTab } from './components/RekapMingguanTab';
import { RekapBulananTab } from './components/RekapBulananTab';
import { CashflowTab } from './components/CashflowTab';
import { PaymentModal } from './components/PaymentModal';
import { SettingsModal } from './components/SettingsModal';
import { ConfirmDialog } from './components/ConfirmDialog';
import { PinLockScreen } from './components/PinLockScreen';
import { hashPin, isHashedPin } from './utils/pinSecurity';
import { MobileMenuBar, Sidebar } from './components/Sidebar';
import { Toast, ToastMessage } from './components/Toast';

export default function App() {
  const [data, setData] = useState<AppData>(() => loadAppData());
  const [activeTab, setActiveTab] = useState<TabId>('ringkasan');
  const [selectedMonday, setSelectedMonday] = useState<string>(() =>
    getMondayOfDate(getTodayString())
  );
  const [selectedMonth, setSelectedMonth] = useState<string>(() =>
    getCurrentMonthString()
  );
  const [catatStatusFilter, setCatatStatusFilter] = useState<
    'semua' | StatusPembayaran
  >('semua');
  const [recalcTick, setRecalcTick] = useState(0);

  // PIN lock state (if PIN exists, start locked)
  const [isLocked, setIsLocked] = useState<boolean>(() => Boolean(data.profil.pin));

  // Modals
  const [paymentModalTarget, setPaymentModalTarget] = useState<{
    siswa: Siswa;
    mingguMulai: string;
  } | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  // Confirmation Dialog
  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    description: string;
    confirmLabel: string;
    variant: 'danger' | 'primary';
    onConfirm: () => void;
  } | null>(null);

  // Toast
  const [toast, setToast] = useState<ToastMessage | null>(null);

  // Google Sheets Auth & Sync state (access token disimpan HANYA di memori googleAuth.ts)
  const [googleUserEmail, setGoogleUserEmail] = useState<string | null>(null);
  const [isGoogleAuthed, setIsGoogleAuthed] = useState(false);
  const [isLoggingInGoogle, setIsLoggingInGoogle] = useState(false);
  const [isSyncingSheets, setIsSyncingSheets] = useState(false);

  const notify = useCallback((type: 'success' | 'error' | 'info', text: string) => {
    const id = Date.now();
    setToast({ id, type, text });
  }, []);

  useEffect(() => {
    const unsubscribe = initAuth(
      (user) => {
        setGoogleUserEmail(user.email || user.displayName || 'Akun Google');
        setIsGoogleAuthed(true);
      },
      () => {
        setGoogleUserEmail(null);
        setIsGoogleAuthed(false);
      }
    );
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3600);
    return () => clearTimeout(timer);
  }, [toast]);

  // Persist to localStorage on every data change
  useEffect(() => {
    saveAppData(data);
  }, [data]);

  // Sync Tailwind v4 dark mode class on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', data.profil.theme === 'dark');
  }, [data.profil.theme]);

  const appendLog = useCallback(
    (prev: AppData, aksi: string, detail: string): RiwayatLog[] => {
      const entry: RiwayatLog = {
        id: createId('log'),
        aksi,
        detail,
        pelaku: prev.profil.nama_bendahara || 'Bendahara',
        waktu: new Date().toISOString(),
      };
      return [entry, ...prev.riwayat].slice(0, 150);
    },
    []
  );

  // Real-time computed recaps
  const currentMonday = getMondayOfDate(getTodayString());

  const rekapMingguBerjalan = useMemo(
    () =>
      calculateWeeklyRecap(
        currentMonday,
        data.siswa,
        data.pembayaran,
        data.pengaturan
      ),
    // recalcTick ikut memastikan "Hitung Ulang Rekap" menyegarkan seluruh memo
    [currentMonday, data.siswa, data.pembayaran, data.pengaturan, recalcTick]
  );

  const rekapMingguanTerpilih = useMemo(
    () =>
      calculateWeeklyRecap(
        selectedMonday,
        data.siswa,
        data.pembayaran,
        data.pengaturan
      ),
    [selectedMonday, data.siswa, data.pembayaran, data.pengaturan, recalcTick]
  );

  const rekapBulananTerpilih = useMemo(
    () =>
      calculateMonthlyRecap(
        selectedMonth,
        data.siswa,
        data.pembayaran,
        data.pengaturan
      ),
    [selectedMonth, data.siswa, data.pembayaran, data.pengaturan, recalcTick]
  );

  // ---------------- STUDENT HANDLERS ----------------

  const handleAddSiswa = (payload: {
    nama: string;
    kelas: string;
    no_absen: string;
    catatan: string;
  }): string | null => {
    if (!payload.nama) {
      return 'Nama lengkap siswa wajib diisi.';
    }
    const duplicate = data.siswa.some(
      (s) => s.nama.trim().toLowerCase() === payload.nama.toLowerCase()
    );
    if (duplicate) {
      return `Nama "${payload.nama}" sudah terdaftar. Gunakan nama berbeda atau tambahkan inisial.`;
    }

    const newSiswa: Siswa = {
      id: createId('sis'),
      nama: payload.nama,
      kelas: payload.kelas,
      no_absen: payload.no_absen,
      aktif: true,
      tanggal_nonaktif: null,
      catatan: payload.catatan,
      dibuat_pada: new Date().toISOString(),
    };

    setData((prev) => ({
      ...prev,
      siswa: [...prev.siswa, newSiswa],
      riwayat: appendLog(
        prev,
        'Tambah Siswa',
        `Menambahkan siswa "${newSiswa.nama}"${newSiswa.kelas ? ` (${newSiswa.kelas})` : ''}${newSiswa.no_absen ? ` · Absen ${newSiswa.no_absen}` : ''}.`
      ),
    }));
    notify('success', `Siswa "${newSiswa.nama}" berhasil ditambahkan.`);
    return null;
  };

  const handleUpdateSiswa = (
    id: string,
    payload: { nama: string; kelas: string; no_absen: string; catatan: string }
  ): string | null => {
    if (!payload.nama) {
      return 'Nama lengkap siswa wajib diisi.';
    }
    const duplicate = data.siswa.some(
      (s) =>
        s.id !== id &&
        s.nama.trim().toLowerCase() === payload.nama.toLowerCase()
    );
    if (duplicate) {
      return `Nama "${payload.nama}" sudah digunakan oleh siswa lain.`;
    }

    setData((prev) => ({
      ...prev,
      siswa: prev.siswa.map((s) =>
        s.id === id
          ? {
              ...s,
              nama: payload.nama,
              kelas: payload.kelas,
              no_absen: payload.no_absen,
              catatan: payload.catatan,
            }
          : s
      ),
      riwayat: appendLog(
        prev,
        'Edit Data Siswa',
        `Memperbarui data siswa "${payload.nama}"${payload.kelas ? ` (${payload.kelas})` : ''}.`
      ),
    }));
    notify('success', `Data siswa "${payload.nama}" berhasil diperbarui.`);
    return null;
  };

  const handleDeactivateSiswa = (id: string, tanggalNonaktif: string) => {
    const target = data.siswa.find((s) => s.id === id);
    if (!target) return;
    setData((prev) => ({
      ...prev,
      siswa: prev.siswa.map((s) =>
        s.id === id
          ? { ...s, aktif: false, tanggal_nonaktif: tanggalNonaktif }
          : s
      ),
      riwayat: appendLog(
        prev,
        'Nonaktifkan Siswa',
        `"${target.nama}" ditandai nonaktif mulai ${tanggalNonaktif}. Riwayat pembayaran tetap disimpan.`
      ),
    }));
    notify(
      'info',
      `"${target.nama}" dinonaktifkan mulai ${tanggalNonaktif}. Riwayat lama tetap aman.`
    );
  };

  const handleReactivateSiswa = (id: string) => {
    const target = data.siswa.find((s) => s.id === id);
    if (!target) return;
    setData((prev) => ({
      ...prev,
      siswa: prev.siswa.map((s) =>
        s.id === id ? { ...s, aktif: true, tanggal_nonaktif: null } : s
      ),
      riwayat: appendLog(
        prev,
        'Aktifkan Siswa',
        `"${target.nama}" diaktifkan kembali sebagai peserta iuran.`
      ),
    }));
    notify('success', `"${target.nama}" berhasil diaktifkan kembali.`);
  };

  const handleDeleteSiswaRequest = (siswa: Siswa) => {
    setConfirmState({
      open: true,
      title: `Hapus "${siswa.nama}"?`,
      description:
        'Menghapus siswa akan menghapus data siswa beserta seluruh riwayat pembayarannya secara permanen. Jika ingin mempertahankan riwayat lama, gunakan tombol Nonaktifkan.',
      confirmLabel: 'Ya, Hapus Permanen',
      variant: 'danger',
      onConfirm: () => {
        setData((prev) => ({
          ...prev,
          siswa: prev.siswa.filter((s) => s.id !== siswa.id),
          pembayaran: prev.pembayaran.filter((p) => p.siswa_id !== siswa.id),
          riwayat: appendLog(
            prev,
            'Hapus Siswa',
            `Menghapus siswa "${siswa.nama}" beserta catatan pembayarannya.`
          ),
        }));
        setConfirmState(null);
        notify('info', `Siswa "${siswa.nama}" telah dihapus.`);
      },
    });
  };

  // ---------------- PAYMENT HANDLERS ----------------

  const upsertSinglePayment = (payload: {
    siswaId: string;
    mingguMulai: string;
    jumlah: number;
    status: StatusPembayaran;
    tanggalBayar: string;
    catatan: string;
  }) => {
    const siswa = data.siswa.find((s) => s.id === payload.siswaId);
    const nowIso = new Date().toISOString();

    setData((prev) => {
      const existing = prev.pembayaran.find(
        (p) =>
          p.siswa_id === payload.siswaId &&
          p.minggu_mulai === payload.mingguMulai
      );

      let nextPembayaran: Pembayaran[];
      let logDetail = '';

      if (payload.status === 'belum' && payload.jumlah <= 0) {
        if (!existing) return prev;
        nextPembayaran = prev.pembayaran.filter((p) => p.id !== existing.id);
        logDetail = `Mengubah iuran ${siswa?.nama ?? 'Siswa'} minggu ${formatWeekRangeShort(payload.mingguMulai)} menjadi Belum Bayar.`;
      } else {
        nextPembayaran = upsertPaymentInList(
          prev.pembayaran,
          {
            siswa_id: payload.siswaId,
            minggu_mulai: payload.mingguMulai,
            jumlah: payload.jumlah,
            status: payload.status,
            tanggal_bayar: payload.tanggalBayar,
            catatan: payload.catatan,
          },
          nowIso
        );
        logDetail = existing
          ? `Koreksi iuran ${siswa?.nama ?? 'Siswa'} (${formatWeekRangeShort(payload.mingguMulai)}): ${formatRupiah(existing.jumlah)} → ${formatRupiah(payload.jumlah)} (${payload.status}).`
          : `Mencatat iuran ${siswa?.nama ?? 'Siswa'} (${formatWeekRangeShort(payload.mingguMulai)}): ${formatRupiah(payload.jumlah)} (${payload.status}).`;
      }

      return {
        ...prev,
        pembayaran: nextPembayaran,
        riwayat: appendLog(prev, 'Catat / Koreksi Iuran', logDetail),
      };
    });

    notify(
      'success',
      `Pembayaran ${siswa?.nama ?? 'siswa'} berhasil disimpan dan rekap diperbarui.`
    );
  };

  const handleQuickMarkPaid = (item: RincianSiswaMingguan) => {
    const sisaYangHarusDibayar = Math.max(0, item.nominalWajib - item.kreditTerpakai);
    upsertSinglePayment({
      siswaId: item.siswa.id,
      mingguMulai: selectedMonday,
      jumlah: sisaYangHarusDibayar,
      status: 'lunas',
      tanggalBayar: getTodayString(),
      catatan: item.pembayaran?.catatan || '',
    });
  };

  const handleMarkAllPaidRequest = () => {
    const unpaid = rekapMingguanTerpilih.daftarBelumBayar;
    if (unpaid.length === 0) return;

    setConfirmState({
      open: true,
      title: `Tandai ${unpaid.length} siswa lunas?`,
      description: `Seluruh siswa aktif yang belum lunas pada minggu ${formatWeekRangeShort(selectedMonday)} akan dicatat lunas dengan tanggal bayar hari ini.`,
      confirmLabel: 'Tandai Semua Lunas',
      variant: 'primary',
      onConfirm: () => {
        const today = getTodayString();
        const nowIso = new Date().toISOString();

        setData((prev) => {
          let nextPembayaran = prev.pembayaran;
          for (const item of unpaid) {
            const needed = Math.max(0, item.nominalWajib - item.kreditTerpakai);
            nextPembayaran = upsertPaymentInList(
              nextPembayaran,
              {
                siswa_id: item.siswa.id,
                minggu_mulai: selectedMonday,
                jumlah: needed,
                status: 'lunas',
                tanggal_bayar: today,
              },
              nowIso
            );
          }

          return {
            ...prev,
            pembayaran: nextPembayaran,
            riwayat: appendLog(
              prev,
              'Tandai Semua Lunas',
              `Melunasi ${unpaid.length} siswa pada minggu ${formatWeekRangeShort(selectedMonday)}.`
            ),
          };
        });

        setConfirmState(null);
        notify(
          'success',
          `${unpaid.length} siswa berhasil ditandai lunas untuk minggu ini.`
        );
      },
    });
  };

  const handleDeletePayment = (
    pembayaranId: string,
    siswaNama: string,
    mingguMulai: string
  ) => {
    setConfirmState({
      open: true,
      title: `Hapus catatan pembayaran ${siswaNama}?`,
      description: `Catatan pembayaran minggu ${formatWeekRangeShort(mingguMulai)} akan dihapus dan status kembali menjadi Belum Bayar.`,
      confirmLabel: 'Hapus Catatan',
      variant: 'danger',
      onConfirm: () => {
        setData((prev) => ({
          ...prev,
          pembayaran: prev.pembayaran.filter((p) => p.id !== pembayaranId),
          riwayat: appendLog(
            prev,
            'Hapus Pembayaran',
            `Menghapus catatan pembayaran ${siswaNama} untuk minggu ${formatWeekRangeShort(mingguMulai)}.`
          ),
        }));
        setConfirmState(null);
        notify('info', `Catatan pembayaran ${siswaNama} telah dihapus.`);
      },
    });
  };

  const handleSaveAdvancePayment = (payload: {
    siswaId: string;
    startMonday: string;
    weekCount: number;
    tanggalBayar: string;
    catatan: string;
  }) => {
    const siswa = data.siswa.find((s) => s.id === payload.siswaId);
    const nowIso = new Date().toISOString();

    setData((prev) => {
      let nextPembayaran = prev.pembayaran;
      let totalBayar = 0;

      for (let i = 0; i < payload.weekCount; i++) {
        const m = addWeeks(payload.startMonday, i);
        const nominal = getNominalForWeek(m, prev.pengaturan);
        totalBayar += nominal;
        nextPembayaran = upsertPaymentInList(
          nextPembayaran,
          {
            siswa_id: payload.siswaId,
            minggu_mulai: m,
            jumlah: nominal,
            status: 'lunas',
            tanggal_bayar: payload.tanggalBayar,
            catatan: payload.catatan,
          },
          nowIso
        );
      }

      return {
        ...prev,
        pembayaran: nextPembayaran,
        riwayat: appendLog(
          prev,
          'Pembayaran di Muka',
          `${siswa?.nama ?? 'Siswa'} membayar di muka ${payload.weekCount} minggu mulai ${formatWeekRangeShort(payload.startMonday)} (total ${formatRupiah(totalBayar)}).`
        ),
      };
    });

    notify(
      'success',
      `Pembayaran di muka ${payload.weekCount} minggu untuk ${siswa?.nama ?? 'siswa'} berhasil dicatat.`
    );
  };

  const handleSettleArrears = (payload: {
    siswaId: string;
    weeks: { mingguMulai: string; nominalWajib: number }[];
    tanggalBayar: string;
    catatan: string;
  }) => {
    const siswa = data.siswa.find((s) => s.id === payload.siswaId);
    const nowIso = new Date().toISOString();

    setData((prev) => {
      let nextPembayaran = prev.pembayaran;
      for (const w of payload.weeks) {
        nextPembayaran = upsertPaymentInList(
          nextPembayaran,
          {
            siswa_id: payload.siswaId,
            minggu_mulai: w.mingguMulai,
            jumlah: w.nominalWajib,
            status: 'lunas',
            tanggal_bayar: payload.tanggalBayar,
            catatan: payload.catatan,
            preserveHigherAmount: true,
          },
          nowIso
        );
      }

      return {
        ...prev,
        pembayaran: nextPembayaran,
        riwayat: appendLog(
          prev,
          'Pelunasan Tunggakan',
          `Melunasi ${payload.weeks.length} minggu tunggakan atas nama ${siswa?.nama ?? 'Siswa'}.`
        ),
      };
    });

    notify(
      'success',
      `${payload.weeks.length} minggu tunggakan ${siswa?.nama ?? 'siswa'} berhasil dilunasi.`
    );
  };

  // ---------------- CASHFLOW / EXPENSE HANDLERS ----------------

  const handleAddPengeluaran = (payload: {
    tanggal: string;
    keterangan: string;
    kategori: KategoriPengeluaran;
    jumlah: number;
    penanggung_jawab: string;
    catatan: string;
  }): string | null => {
    if (!payload.keterangan) {
      return 'Keterangan / keperluan pengeluaran wajib diisi.';
    }
    if (!Number.isFinite(payload.jumlah) || payload.jumlah <= 0) {
      return 'Jumlah pengeluaran harus lebih dari Rp 0.';
    }

    const nowIso = new Date().toISOString();
    const newItem: Pengeluaran = {
      id: createId('exp'),
      tanggal: payload.tanggal || getTodayString(),
      keterangan: payload.keterangan,
      kategori: payload.kategori,
      jumlah: Math.round(payload.jumlah),
      penanggung_jawab: payload.penanggung_jawab,
      catatan: payload.catatan,
      dibuat_pada: nowIso,
      diubah_pada: nowIso,
    };

    setData((prev) => ({
      ...prev,
      pengeluaran: [newItem, ...prev.pengeluaran],
      riwayat: appendLog(
        prev,
        'Catat Pengeluaran',
        `${newItem.keterangan} (${newItem.kategori}) sebesar ${formatRupiah(newItem.jumlah)}.`
      ),
    }));
    notify(
      'success',
      `Pengeluaran "${newItem.keterangan}" (${formatRupiah(newItem.jumlah)}) berhasil dicatat.`
    );
    return null;
  };

  const handleUpdatePengeluaran = (
    id: string,
    payload: {
      tanggal: string;
      keterangan: string;
      kategori: KategoriPengeluaran;
      jumlah: number;
      penanggung_jawab: string;
      catatan: string;
    }
  ): string | null => {
    if (!payload.keterangan) {
      return 'Keterangan / keperluan pengeluaran wajib diisi.';
    }
    if (!Number.isFinite(payload.jumlah) || payload.jumlah <= 0) {
      return 'Jumlah pengeluaran harus lebih dari Rp 0.';
    }

    const nowIso = new Date().toISOString();
    setData((prev) => ({
      ...prev,
      pengeluaran: prev.pengeluaran.map((item) =>
        item.id === id
          ? {
              ...item,
              tanggal: payload.tanggal || item.tanggal,
              keterangan: payload.keterangan,
              kategori: payload.kategori,
              jumlah: Math.round(payload.jumlah),
              penanggung_jawab: payload.penanggung_jawab,
              catatan: payload.catatan,
              diubah_pada: nowIso,
            }
          : item
      ),
      riwayat: appendLog(
        prev,
        'Edit Pengeluaran',
        `Memperbarui pengeluaran "${payload.keterangan}" menjadi ${formatRupiah(payload.jumlah)}.`
      ),
    }));
    notify('success', `Pengeluaran "${payload.keterangan}" berhasil diperbarui.`);
    return null;
  };

  const handleDeletePengeluaranRequest = (item: Pengeluaran) => {
    setConfirmState({
      open: true,
      title: `Hapus pengeluaran "${item.keterangan}"?`,
      description: `Catatan pengeluaran sebesar ${formatRupiah(item.jumlah)} pada tanggal ${item.tanggal} akan dihapus dan saldo balance kas otomatis diperbarui.`,
      confirmLabel: 'Ya, Hapus Pengeluaran',
      variant: 'danger',
      onConfirm: () => {
        setData((prev) => ({
          ...prev,
          pengeluaran: prev.pengeluaran.filter((e) => e.id !== item.id),
          riwayat: appendLog(
            prev,
            'Hapus Pengeluaran',
            `Menghapus pengeluaran "${item.keterangan}" sebesar ${formatRupiah(item.jumlah)}.`
          ),
        }));
        setConfirmState(null);
        notify('info', `Pengeluaran "${item.keterangan}" telah dihapus.`);
      },
    });
  };

  // ---------------- SETTINGS & SYSTEM HANDLERS ----------------

  const handleToggleTheme = () => {
    setData((prev) => ({
      ...prev,
      profil: {
        ...prev.profil,
        theme: prev.profil.theme === 'dark' ? 'light' : 'dark',
      },
    }));
  };

  const handleRecalculate = () => {
    setRecalcTick((t) => t + 1);
    notify('success', 'Seluruh rekap mingguan dan bulanan berhasil dihitung ulang.');
  };

  const handleUpdateProfil = (namaKelas: string, namaBendahara: string) => {
    setData((prev) => ({
      ...prev,
      profil: {
        ...prev.profil,
        nama_kelas: namaKelas,
        nama_bendahara: namaBendahara,
      },
      riwayat: appendLog(
        prev,
        'Ubah Identitas Kelas',
        `Kelas: ${namaKelas}, Bendahara: ${namaBendahara}.`
      ),
    }));
    notify('success', 'Identitas kelas berhasil disimpan.');
  };

  const handleUpdateNominal = (newNominal: number, berlakuMulai: string) => {
    setData((prev) => {
      const filtered = prev.pengaturan.filter(
        (p) => p.berlaku_mulai !== berlakuMulai
      );
      const nextPengaturan = [
        ...filtered,
        {
          id: createId('cfg'),
          nominal_iuran: newNominal,
          berlaku_mulai: berlakuMulai,
        },
      ];
      return {
        ...prev,
        pengaturan: nextPengaturan,
        riwayat: appendLog(
          prev,
          'Ubah Nominal Iuran',
          `Nominal iuran diubah menjadi ${formatRupiah(newNominal)}/minggu berlaku mulai Senin ${berlakuMulai}.`
        ),
      };
    });
    notify(
      'success',
      `Nominal ${formatRupiah(newNominal)}/minggu berlaku mulai ${berlakuMulai}. Data lama tetap terjaga.`
    );
  };

  const handleSetPin = async (newPin: string | null) => {
    const storedPin = newPin ? await hashPin(newPin) : null;
    setData((prev) => ({
      ...prev,
      profil: { ...prev.profil, pin: storedPin },
      riwayat: appendLog(
        prev,
        newPin ? 'Aktifkan PIN' : 'Nonaktifkan PIN',
        newPin
          ? 'Kunci PIN bendahara diaktifkan.'
          : 'Kunci PIN bendahara dimatikan.'
      ),
    }));
    notify(
      'success',
      newPin
        ? 'Kunci PIN bendahara berhasil diaktifkan.'
        : 'Kunci PIN telah dimatikan.'
    );
  };

  const handleRestoreBackup = (restored: AppData) => {
    const normalized = normalizeAppData(restored) ?? restored;
    setData({
      ...normalized,
      riwayat: [
        {
          id: createId('log'),
          aksi: 'Pulihkan Cadangan',
          detail: `Memulihkan ${normalized.siswa.length} siswa, ${normalized.pembayaran.length} pembayaran, dan ${normalized.pengeluaran.length} pengeluaran dari JSON.`,
          pelaku: normalized.profil.nama_bendahara || 'Bendahara',
          waktu: new Date().toISOString(),
        },
        ...normalized.riwayat,
      ],
    });
    notify('success', 'Data cadangan JSON berhasil dipulihkan.');
  };

  const handleRequestResetSeed = () => {
    setConfirmState({
      open: true,
      title: 'Muat ulang data contoh?',
      description:
        'Data lokal aplikasi akan diganti dengan 12 siswa dan transaksi simulasi anonim. Ini tidak menghapus salinan di Google Sheets, file cadangan, atau data browser lain.',
      confirmLabel: 'Muat Data Contoh',
      variant: 'primary',
      onConfirm: () => {
        const seed = createSeedData();
        seed.profil.theme = data.profil.theme;
        setData(seed);
        setSelectedMonday(getMondayOfDate(getTodayString()));
        setSelectedMonth(getCurrentMonthString());
        setConfirmState(null);
        setSettingsOpen(false);
        notify('success', 'Data simulasi anonim berhasil dimuat.');
      },
    });
  };

  const handleRequestClearAll = () => {
    setConfirmState({
      open: true,
      title: 'Kosongkan seluruh data?',
      description:
        'Daftar siswa, catatan pembayaran, pengeluaran, dan riwayat lokal akan dihapus agar Anda bisa memulai dari awal. Ini tidak menghapus Google Sheets tertaut, file cadangan, atau data browser lain. Pastikan cadangan aman sebelum melanjutkan.',
      confirmLabel: 'Ya, Kosongkan Data',
      variant: 'danger',
      onConfirm: () => {
        setData((prev) => ({
          ...prev,
          siswa: [],
          pembayaran: [],
          pengeluaran: [],
          riwayat: [],
        }));
        setConfirmState(null);
        setSettingsOpen(false);
        setActiveTab('siswa');
        notify('info', 'Semua data telah dikosongkan. Silakan tambahkan siswa pertama.');
      },
    });
  };

  // ---------------- GOOGLE SHEETS DATABASE HANDLERS ----------------

  const handleGoogleSheetsError = useCallback(
    (err: unknown) => {
      if (err instanceof SheetsAuthExpiredError) {
        clearAccessToken();
        setIsGoogleAuthed(false);
        setGoogleUserEmail(null);
        notify('error', err.message);
        return;
      }
      const msg =
        err instanceof Error
          ? err.message
          : 'Terjadi kesalahan saat berkomunikasi dengan Google Sheets.';
      notify('error', msg);
    },
    [notify]
  );

  const handleGoogleSignIn = async () => {
    setIsLoggingInGoogle(true);
    try {
      const res = await googleSignIn();
      setGoogleUserEmail(res.user.email || res.user.displayName || 'Akun Google');
      setIsGoogleAuthed(true);
      notify('success', `Berhasil masuk dengan akun Google (${res.user.email || 'aktif'}).`);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal masuk dengan Google.';
      notify('error', msg);
    } finally {
      setIsLoggingInGoogle(false);
    }
  };

  const handleGoogleSignOut = async () => {
    await logoutGoogle();
    setGoogleUserEmail(null);
    setIsGoogleAuthed(false);
    notify('info', 'Berhasil keluar dari akun Google.');
  };

  const executeSyncToSheets = useCallback(
    async (
      snapshot: AppData,
      spreadsheetId: string,
      mondayRef: string,
      monthRef: string
    ) => {
      const token = getAccessToken();
      if (!token) {
        setIsGoogleAuthed(false);
        notify('error', 'Silakan masuk dengan Google terlebih dahulu.');
        return false;
      }
      setIsSyncingSheets(true);
      try {
        const weekly = calculateWeeklyRecap(
          mondayRef,
          snapshot.siswa,
          snapshot.pembayaran,
          snapshot.pengaturan
        );
        const monthly = calculateMonthlyRecap(
          monthRef,
          snapshot.siswa,
          snapshot.pembayaran,
          snapshot.pengaturan
        );
        const result = await syncDatabaseToSheets(
          token,
          spreadsheetId,
          snapshot,
          weekly,
          monthly
        );
        setData((prev) => ({
          ...prev,
          profil: {
            ...prev.profil,
            googleSheet: prev.profil.googleSheet
              ? {
                  ...prev.profil.googleSheet,
                  spreadsheetTitle: result.spreadsheetTitle,
                  lastSyncedAt: result.syncedAt,
                }
              : {
                  spreadsheetId,
                  spreadsheetTitle: result.spreadsheetTitle,
                  spreadsheetUrl: `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`,
                  lastSyncedAt: result.syncedAt,
                },
          },
          riwayat: appendLog(
            prev,
            'Sinkron Google Sheets',
            `Menyimpan ${snapshot.siswa.length} siswa, ${snapshot.pembayaran.length} pembayaran, ${snapshot.pengeluaran.length} pengeluaran, dan rekap ke "${result.spreadsheetTitle}".`
          ),
        }));
        return true;
      } catch (err) {
        handleGoogleSheetsError(err);
        return false;
      } finally {
        setIsSyncingSheets(false);
      }
    },
    [appendLog, handleGoogleSheetsError, notify]
  );

  const handleCreateSpreadsheetRequest = () => {
    const token = getAccessToken();
    if (!token) {
      setIsGoogleAuthed(false);
      notify('error', 'Silakan masuk dengan Google terlebih dahulu.');
      return;
    }

    setConfirmState({
      open: true,
      title: 'Buat Database Google Sheets Baru?',
      description: `Aplikasi akan membuat file spreadsheet baru "Database Iuran Sekolah — ${data.profil.nama_kelas}" di akun Google Anda berisi tab Siswa (${data.siswa.length} siswa), Pembayaran (${data.pembayaran.length} catatan), Rekap Mingguan, Rekap Bulanan, dan Cashflow (${data.pengeluaran.length} pengeluaran).`,
      confirmLabel: 'Ya, Buat Spreadsheet',
      variant: 'primary',
      onConfirm: async () => {
        setConfirmState(null);
        const activeToken = getAccessToken();
        if (!activeToken) {
          setIsGoogleAuthed(false);
          notify('error', 'Sesi Google tidak ditemukan. Silakan masuk kembali.');
          return;
        }
        setIsSyncingSheets(true);
        try {
          const created = await createDatabaseSpreadsheet(
            activeToken,
            data.profil.nama_kelas
          );
          const nextSnapshot: AppData = {
            ...data,
            profil: {
              ...data.profil,
              googleSheet: created,
            },
          };
          setData(nextSnapshot);
          const ok = await executeSyncToSheets(
            nextSnapshot,
            created.spreadsheetId,
            selectedMonday,
            selectedMonth
          );
          if (ok) {
            notify(
              'success',
              `Database "${created.spreadsheetTitle}" berhasil dibuat dan diisi data!`
            );
          }
        } catch (err) {
          handleGoogleSheetsError(err);
        } finally {
          setIsSyncingSheets(false);
        }
      },
    });
  };

  const handleLinkExistingSpreadsheetRequest = (urlOrId: string) => {
    const spreadsheetId = parseSpreadsheetId(urlOrId);
    if (!spreadsheetId) {
      notify(
        'error',
        'Tautan atau ID Google Sheets tidak valid. Tempel URL lengkap dari browser.'
      );
      return;
    }

    setConfirmState({
      open: true,
      title: 'Hubungkan & Siapkan Tab Database?',
      description:
        'Aplikasi akan menambahkan tab yang belum ada dan mengosongkan seluruh data pada tab bernama Siswa, Pembayaran, Rekap Mingguan, Rekap Bulanan, dan Cashflow, lalu menulis data lokal. Gunakan hanya spreadsheet khusus KasKelas; buat salinan cadangan dan periksa izin berbagi sebelum melanjutkan.',
      confirmLabel: 'Hubungkan & Sinkronkan',
      variant: 'primary',
      onConfirm: async () => {
        setConfirmState(null);
        const token = getAccessToken();
        if (!token) {
          setIsGoogleAuthed(false);
          notify('error', 'Silakan masuk dengan Google terlebih dahulu.');
          return;
        }
        setIsSyncingSheets(true);
        try {
          const meta = await ensureDatabaseTabs(token, spreadsheetId);
          const link = {
            spreadsheetId: meta.spreadsheetId,
            spreadsheetTitle: meta.properties.title,
            spreadsheetUrl:
              meta.spreadsheetUrl ||
              `https://docs.google.com/spreadsheets/d/${meta.spreadsheetId}/edit`,
            lastSyncedAt: null,
          };
          const nextSnapshot: AppData = {
            ...data,
            profil: {
              ...data.profil,
              googleSheet: link,
            },
          };
          setData(nextSnapshot);
          const ok = await executeSyncToSheets(
            nextSnapshot,
            meta.spreadsheetId,
            selectedMonday,
            selectedMonth
          );
          if (ok) {
            notify(
              'success',
              `Berhasil terhubung dan sinkron ke "${meta.properties.title}".`
            );
          }
        } catch (err) {
          handleGoogleSheetsError(err);
        } finally {
          setIsSyncingSheets(false);
        }
      },
    });
  };

  const handleManualSyncToSheetRequest = () => {
    const sheet = data.profil.googleSheet;
    if (!sheet) return;
    setConfirmState({
      open: true,
      title: 'Ganti data di Google Sheets?',
      description: `PERINGATAN: seluruh isi kolom yang digunakan pada tab Siswa, Pembayaran, Rekap Mingguan, Rekap Bulanan, dan Cashflow di "${sheet.spreadsheetTitle}" akan dihapus lalu diganti dengan data lokal (${data.siswa.length} siswa, ${data.pembayaran.length} pembayaran, ${data.pengeluaran.length} pengeluaran). Buat salinan spreadsheet sebelum melanjutkan. Gunakan hanya spreadsheet khusus KasKelas.`,
      confirmLabel: 'Ya, Perbarui Google Sheets',
      variant: 'primary',
      onConfirm: async () => {
        setConfirmState(null);
        const ok = await executeSyncToSheets(
          data,
          sheet.spreadsheetId,
          selectedMonday,
          selectedMonth
        );
        if (ok) {
          notify('success', `Google Sheets "${sheet.spreadsheetTitle}" berhasil diperbarui.`);
        }
      },
    });
  };

  const handlePullFromSheetRequest = () => {
    const sheet = data.profil.googleSheet;
    if (!sheet) return;
    setConfirmState({
      open: true,
      title: 'Ambil Data dari Google Sheets?',
      description: `Daftar siswa, catatan pembayaran, dan pengeluaran kas di aplikasi akan diganti mengikuti isi tab Siswa, Pembayaran, dan Cashflow pada "${sheet.spreadsheetTitle}".`,
      confirmLabel: 'Ya, Muat dari Sheet',
      variant: 'danger',
      onConfirm: async () => {
        setConfirmState(null);
        const token = getAccessToken();
        if (!token) {
          setIsGoogleAuthed(false);
          notify('error', 'Silakan masuk dengan Google terlebih dahulu.');
          return;
        }
        setIsSyncingSheets(true);
        try {
          const loaded = await loadDatabaseFromSheets(token, sheet.spreadsheetId);
          setData((prev) => ({
            ...prev,
            siswa: loaded.siswa,
            pembayaran: loaded.pembayaran,
            pengeluaran: loaded.pengeluaran,
            profil: {
              ...prev.profil,
              googleSheet: prev.profil.googleSheet
                ? {
                    ...prev.profil.googleSheet,
                    spreadsheetTitle: loaded.spreadsheetTitle,
                    lastSyncedAt: new Date().toISOString(),
                  }
                : null,
            },
            riwayat: appendLog(
              prev,
              'Muat dari Google Sheets',
              `Memuat ${loaded.siswa.length} siswa, ${loaded.pembayaran.length} pembayaran, dan ${loaded.pengeluaran.length} pengeluaran dari "${loaded.spreadsheetTitle}".`
            ),
          }));
          notify(
            'success',
            `Berhasil memuat ${loaded.siswa.length} siswa, ${loaded.pembayaran.length} pembayaran & ${loaded.pengeluaran.length} pengeluaran dari Google Sheets.`
          );
        } catch (err) {
          handleGoogleSheetsError(err);
        } finally {
          setIsSyncingSheets(false);
        }
      },
    });
  };

  const handleDisconnectSheet = () => {
    setData((prev) => ({
      ...prev,
      profil: { ...prev.profil, googleSheet: null },
    }));
    notify('info', 'Tautan Google Sheets dilepas dari aplikasi.');
  };

  if (isLocked && data.profil.pin) {
    return (
      <PinLockScreen
        namaKelas={data.profil.nama_kelas}
        expectedPin={data.profil.pin}
        onUnlock={(enteredPin) => {
          setIsLocked(false);
          if (data.profil.pin && !isHashedPin(data.profil.pin)) {
            void handleSetPin(enteredPin).catch(() =>
              notify('error', 'PIN lama terbuka, tetapi peningkatan hash gagal. Perbarui PIN di Pengaturan.')
            );
          }
        }}
      />
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex">
      {/* Sidebar Navigation (Desktop persistent + Mobile slide-over drawer) */}
      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onOpenSettings={() => setSettingsOpen(true)}
        namaKelas={data.profil.nama_kelas}
        namaBendahara={data.profil.nama_bendahara}
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
      />

      {/* Right Content Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Compact Mobile Menu Bar */}
        <MobileMenuBar
          activeTab={activeTab}
          onOpenMenu={() => setMobileSidebarOpen(true)}
          onGoHome={() => setActiveTab('ringkasan')}
        />

        {/* Main Content Container */}
        <main className="w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-5 sm:pt-6 pb-12 space-y-6">
          {/* Active View */}
          {activeTab === 'ringkasan' && (
            <RingkasanTab
              selectedMonth={selectedMonth}
              onChangeMonth={setSelectedMonth}
              namaKelas={data.profil.nama_kelas}
              namaBendahara={data.profil.nama_bendahara}
              siswaList={data.siswa}
              pengaturanList={data.pengaturan}
              rekapBulanTerpilih={rekapBulananTerpilih}
              rekapMingguIni={rekapMingguBerjalan}
              pembayaranList={data.pembayaran}
              pengeluaranList={data.pengeluaran}
              theme={data.profil.theme}
              onToggleTheme={handleToggleTheme}
              onRecalculate={handleRecalculate}
              onJumpToUnpaid={() => {
                setSelectedMonday(currentMonday);
                setCatatStatusFilter('belum');
                setActiveTab('catat');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onJumpToCashflow={() => {
                setActiveTab('cashflow');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onJumpToBulanan={() => {
                setActiveTab('bulanan');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              userEmail={googleUserEmail}
              isAuthenticated={isGoogleAuthed}
              isLoggingIn={isLoggingInGoogle}
              isSyncing={isSyncingSheets}
              googleSheet={data.profil.googleSheet ?? null}
              onSignIn={handleGoogleSignIn}
              onSignOut={handleGoogleSignOut}
              onCreateSpreadsheet={handleCreateSpreadsheetRequest}
              onLinkExistingSpreadsheet={handleLinkExistingSpreadsheetRequest}
              onSyncToSheet={handleManualSyncToSheetRequest}
              onPullFromSheet={handlePullFromSheetRequest}
              onDisconnectSheet={handleDisconnectSheet}
            />
          )}

          {activeTab === 'catat' && (
            <CatatIuranTab
              selectedMonday={selectedMonday}
              onChangeMonday={setSelectedMonday}
              rekap={rekapMingguanTerpilih}
              statusFilter={catatStatusFilter}
              onChangeStatusFilter={setCatatStatusFilter}
              onQuickMarkPaid={handleQuickMarkPaid}
              onMarkAllPaid={handleMarkAllPaidRequest}
              onOpenDetailModal={(item) =>
                setPaymentModalTarget({
                  siswa: item.siswa,
                  mingguMulai: selectedMonday,
                })
              }
              onGoToSiswaTab={() => setActiveTab('siswa')}
            />
          )}

          {activeTab === 'siswa' && (
            <SiswaTab
              siswaList={data.siswa}
              onAddSiswa={handleAddSiswa}
              onUpdateSiswa={handleUpdateSiswa}
              onDeactivateSiswa={handleDeactivateSiswa}
              onReactivateSiswa={handleReactivateSiswa}
              onDeleteSiswa={handleDeleteSiswaRequest}
            />
          )}

          {activeTab === 'mingguan' && (
            <RekapMingguanTab
              selectedMonday={selectedMonday}
              onChangeMonday={setSelectedMonday}
              rekap={rekapMingguanTerpilih}
              namaKelas={data.profil.nama_kelas}
              namaBendahara={data.profil.nama_bendahara}
              onEditStudentWeek={(item) =>
                setPaymentModalTarget({
                  siswa: item.siswa,
                  mingguMulai: selectedMonday,
                })
              }
              onNotify={notify}
            />
          )}

          {activeTab === 'bulanan' && (
            <RekapBulananTab
              selectedMonth={selectedMonth}
              onChangeMonth={setSelectedMonth}
              rekap={rekapBulananTerpilih}
              namaKelas={data.profil.nama_kelas}
              namaBendahara={data.profil.nama_bendahara}
              onEditCell={(siswa, mingguMulai) =>
                setPaymentModalTarget({ siswa, mingguMulai })
              }
              onNotify={notify}
            />
          )}

          {activeTab === 'cashflow' && (
            <CashflowTab
              pembayaranList={data.pembayaran}
              pengeluaranList={data.pengeluaran}
              siswaList={data.siswa}
              namaKelas={data.profil.nama_kelas}
              namaBendahara={data.profil.nama_bendahara}
              onAddPengeluaran={handleAddPengeluaran}
              onUpdatePengeluaran={handleUpdatePengeluaran}
              onDeletePengeluaran={handleDeletePengeluaranRequest}
              onNotify={notify}
            />
          )}
        </main>
      </div>

      {/* Payment Modal (Single Week, Advance Multi-Week, Past Arrears) */}
      <PaymentModal
        key={
          paymentModalTarget
            ? `${paymentModalTarget.siswa.id}_${paymentModalTarget.mingguMulai}`
            : 'closed'
        }
        open={Boolean(paymentModalTarget)}
        siswa={paymentModalTarget?.siswa ?? null}
        mingguMulai={paymentModalTarget?.mingguMulai ?? selectedMonday}
        allPembayaran={data.pembayaran}
        pengaturan={data.pengaturan}
        onClose={() => setPaymentModalTarget(null)}
        onSaveSingle={upsertSinglePayment}
        onDeletePayment={handleDeletePayment}
        onSaveAdvance={handleSaveAdvancePayment}
        onSettleArrears={handleSettleArrears}
      />

      {/* Settings & History Modal */}
      <SettingsModal
        key={settingsOpen ? 'settings-open' : 'settings-closed'}
        open={settingsOpen}
        data={data}
        onClose={() => setSettingsOpen(false)}
        onUpdateProfil={handleUpdateProfil}
        onUpdateNominal={handleUpdateNominal}
        onToggleTheme={handleToggleTheme}
        onSetPin={handleSetPin}
        onLockNow={() => setIsLocked(true)}
        onRestoreBackup={handleRestoreBackup}
        onRequestResetSeed={handleRequestResetSeed}
        onRequestClearAll={handleRequestClearAll}
        onNotify={notify}
      />

      {/* Confirmation Dialog */}
      <ConfirmDialog
        open={Boolean(confirmState?.open)}
        title={confirmState?.title ?? ''}
        description={confirmState?.description ?? ''}
        confirmLabel={confirmState?.confirmLabel}
        variant={confirmState?.variant}
        onConfirm={() => confirmState?.onConfirm()}
        onCancel={() => setConfirmState(null)}
      />

      {/* Toast Feedback */}
      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
}
