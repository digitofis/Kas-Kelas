import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActiveSession,
  AkunBendahara,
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
  mergeBendaharaWithLocalPins,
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
  isSameClass,
  normalizeClassName,
} from './utils/dateAndFormat';
import { hashPin } from './utils/security';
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
import { ConfirmDialog } from './components/ConfirmDialog';
import { PinLockScreen } from './components/PinLockScreen';
import { MobileMenuBar, Sidebar } from './components/Sidebar';
import { Toast, ToastMessage } from './components/Toast';

const SettingsModal = lazy(() =>
  import('./components/SettingsModal').then((m) => ({ default: m.SettingsModal }))
);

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

  // Active role session disimpan hanya di memori React (bukan localStorage/sessionStorage).
  // Jika PIN Admin atau akun Bendahara sudah ada, mulai di layar login role;
  // jika belum ada sama sekali (pemakaian pertama), masuk sebagai Admin agar pengaturan awal langsung dapat dilakukan.
  const [activeSession, setActiveSession] = useState<ActiveSession | null>(() => {
    const requiresLogin =
      Boolean(data.profil.pin) || data.bendahara.some((b) => b.aktif && Boolean(b.pin_hash));
    if (requiresLogin) return null;
    return {
      role: 'admin',
      bendaharaId: null,
      nama_kelas: data.profil.nama_kelas,
      nama_bendahara: data.profil.nama_bendahara,
    };
  });

  const [adminClassFilter, setAdminClassFilter] = useState<string>('semua');
  const hasHydratedRef = useRef(false);

  const isAdmin = activeSession?.role === 'admin';
  const lockedKelas =
    !isAdmin && activeSession?.nama_kelas?.trim()
      ? activeSession.nama_kelas.trim()
      : null;

  // Daftar kelas unik dari bendahara terdaftar, data siswa, pengeluaran, dan profil utama
  const availableClasses = useMemo(() => {
    const map = new Map<string, string>();
    const addClass = (raw?: string | null) => {
      const trimmed = (raw || '').trim();
      const key = normalizeClassName(trimmed);
      if (key && !map.has(key)) {
        map.set(key, trimmed);
      }
    };
    for (const b of data.bendahara) addClass(b.nama_kelas);
    for (const s of data.siswa) addClass(s.kelas);
    for (const e of data.pengeluaran) addClass(e.kelas);
    addClass(data.profil.nama_kelas);
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b, 'id'));
  }, [data.bendahara, data.siswa, data.pengeluaran, data.profil.nama_kelas]);

  const effectiveAdminClassFilter = useMemo(() => {
    if (!isAdmin || adminClassFilter === 'semua') return 'semua';
    const matched = availableClasses.find((cls) => isSameClass(cls, adminClassFilter));
    return matched ?? 'semua';
  }, [isAdmin, adminClassFilter, availableClasses]);

  const effectiveClassScope =
    lockedKelas ??
    (effectiveAdminClassFilter !== 'semua' ? effectiveAdminClassFilter : null);

  const activeNamaKelas =
    lockedKelas ??
    (effectiveAdminClassFilter !== 'semua'
      ? effectiveAdminClassFilter
      : availableClasses.length > 1
        ? 'Semua Kelas'
        : data.profil.nama_kelas);

  const defaultInputKelas =
    lockedKelas ??
    (effectiveAdminClassFilter !== 'semua'
      ? effectiveAdminClassFilter
      : data.profil.nama_kelas);

  const activeNamaBendahara =
    activeSession?.role === 'admin'
      ? 'Administration'
      : activeSession?.nama_bendahara || data.profil.nama_bendahara;

  const canAccessClass = useCallback(
    (kelas: string | null | undefined) =>
      !lockedKelas || isSameClass(kelas, lockedKelas),
    [lockedKelas]
  );

  // Data yang ditampilkan & dikelola (terisolasi ketat sesuai kelas bendahara saat role user)
  const scopedSiswa = useMemo(
    () =>
      effectiveClassScope
        ? data.siswa.filter((s) => isSameClass(s.kelas, effectiveClassScope))
        : data.siswa,
    [data.siswa, effectiveClassScope]
  );

  const scopedSiswaIdSet = useMemo(
    () => new Set(scopedSiswa.map((s) => s.id)),
    [scopedSiswa]
  );

  const scopedPembayaran = useMemo(
    () =>
      effectiveClassScope
        ? data.pembayaran.filter((p) => scopedSiswaIdSet.has(p.siswa_id))
        : data.pembayaran,
    [data.pembayaran, effectiveClassScope, scopedSiswaIdSet]
  );

  const scopedPengeluaran = useMemo(
    () =>
      effectiveClassScope
        ? data.pengeluaran.filter((e) => isSameClass(e.kelas, effectiveClassScope))
        : data.pengeluaran,
    [data.pengeluaran, effectiveClassScope]
  );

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

  // Persist to localStorage on data changes (lewati tulis ulang tak perlu saat mount awal)
  useEffect(() => {
    if (!hasHydratedRef.current) {
      hasHydratedRef.current = true;
      return;
    }
    saveAppData(data);
  }, [data]);

  // Sync Tailwind v4 dark mode class on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', data.profil.theme === 'dark');
  }, [data.profil.theme]);

  const appendLog = useCallback(
    (prev: AppData, aksi: string, detail: string): RiwayatLog[] => {
      const pelaku = activeSession
        ? activeSession.role === 'admin'
          ? `Admin (${activeSession.nama_bendahara || prev.profil.nama_bendahara})`
          : `${activeSession.nama_bendahara} (${activeSession.nama_kelas})`
        : prev.profil.nama_bendahara || 'Bendahara';
      const entry: RiwayatLog = {
        id: createId('log'),
        aksi,
        detail,
        pelaku,
        waktu: new Date().toISOString(),
      };
      return [entry, ...prev.riwayat].slice(0, 150);
    },
    [activeSession]
  );

  // Real-time computed recaps (dihitung hanya dari data kelas aktif & hemat hitung ulang)
  const currentMonday = useMemo(() => getMondayOfDate(getTodayString()), []);

  const rekapMingguBerjalan = useMemo(
    () =>
      calculateWeeklyRecap(
        currentMonday,
        scopedSiswa,
        scopedPembayaran,
        data.pengaturan
      ),
    // recalcTick ikut memastikan "Hitung Ulang Rekap" menyegarkan seluruh memo
    [currentMonday, scopedSiswa, scopedPembayaran, data.pengaturan, recalcTick]
  );

  const rekapMingguanTerpilih = useMemo(() => {
    if (selectedMonday === currentMonday) {
      return rekapMingguBerjalan;
    }
    return calculateWeeklyRecap(
      selectedMonday,
      scopedSiswa,
      scopedPembayaran,
      data.pengaturan
    );
  }, [
    selectedMonday,
    currentMonday,
    rekapMingguBerjalan,
    scopedSiswa,
    scopedPembayaran,
    data.pengaturan,
    recalcTick,
  ]);

  const rekapBulananTerpilih = useMemo(
    () =>
      calculateMonthlyRecap(
        selectedMonth,
        scopedSiswa,
        scopedPembayaran,
        data.pengaturan
      ),
    [selectedMonth, scopedSiswa, scopedPembayaran, data.pengaturan, recalcTick]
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
    const targetKelas = lockedKelas || payload.kelas.trim() || defaultInputKelas;
    if (!targetKelas) {
      return 'Nama kelas siswa wajib diisi.';
    }
    const duplicate = data.siswa.some(
      (s) =>
        isSameClass(s.kelas, targetKelas) &&
        s.nama.trim().toLowerCase() === payload.nama.toLowerCase()
    );
    if (duplicate) {
      return `Nama "${payload.nama}" sudah terdaftar di kelas ${targetKelas}. Gunakan nama berbeda atau tambahkan inisial.`;
    }

    const newSiswa: Siswa = {
      id: createId('sis'),
      nama: payload.nama,
      kelas: targetKelas,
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
    notify('success', `Siswa "${newSiswa.nama}" (${newSiswa.kelas}) berhasil ditambahkan.`);
    return null;
  };

  const handleUpdateSiswa = (
    id: string,
    payload: { nama: string; kelas: string; no_absen: string; catatan: string }
  ): string | null => {
    const existing = data.siswa.find((s) => s.id === id);
    if (!existing || !canAccessClass(existing.kelas)) {
      return 'Anda hanya dapat mengubah data siswa di kelas Anda sendiri.';
    }
    if (!payload.nama) {
      return 'Nama lengkap siswa wajib diisi.';
    }
    const targetKelas = lockedKelas || payload.kelas.trim() || existing.kelas;
    const duplicate = data.siswa.some(
      (s) =>
        s.id !== id &&
        isSameClass(s.kelas, targetKelas) &&
        s.nama.trim().toLowerCase() === payload.nama.toLowerCase()
    );
    if (duplicate) {
      return `Nama "${payload.nama}" sudah digunakan oleh siswa lain di kelas ${targetKelas}.`;
    }

    setData((prev) => ({
      ...prev,
      siswa: prev.siswa.map((s) =>
        s.id === id
          ? {
              ...s,
              nama: payload.nama,
              kelas: targetKelas,
              no_absen: payload.no_absen,
              catatan: payload.catatan,
            }
          : s
      ),
      riwayat: appendLog(
        prev,
        'Edit Data Siswa',
        `Memperbarui data siswa "${payload.nama}" (${targetKelas}).`
      ),
    }));
    notify('success', `Data siswa "${payload.nama}" berhasil diperbarui.`);
    return null;
  };

  const handleDeactivateSiswa = (id: string, tanggalNonaktif: string) => {
    const target = data.siswa.find((s) => s.id === id);
    if (!target || !canAccessClass(target.kelas)) {
      notify('error', 'Anda hanya dapat mengelola siswa di kelas Anda sendiri.');
      return;
    }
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
        `"${target.nama}" (${target.kelas}) ditandai nonaktif mulai ${tanggalNonaktif}. Riwayat pembayaran tetap disimpan.`
      ),
    }));
    notify(
      'info',
      `"${target.nama}" dinonaktifkan mulai ${tanggalNonaktif}. Riwayat lama tetap aman.`
    );
  };

  const handleReactivateSiswa = (id: string) => {
    const target = data.siswa.find((s) => s.id === id);
    if (!target || !canAccessClass(target.kelas)) {
      notify('error', 'Anda hanya dapat mengelola siswa di kelas Anda sendiri.');
      return;
    }
    setData((prev) => ({
      ...prev,
      siswa: prev.siswa.map((s) =>
        s.id === id ? { ...s, aktif: true, tanggal_nonaktif: null } : s
      ),
      riwayat: appendLog(
        prev,
        'Aktifkan Siswa',
        `"${target.nama}" (${target.kelas}) diaktifkan kembali sebagai peserta iuran.`
      ),
    }));
    notify('success', `"${target.nama}" berhasil diaktifkan kembali.`);
  };

  const handleDeleteSiswaRequest = (siswa: Siswa) => {
    if (!canAccessClass(siswa.kelas)) {
      notify('error', 'Anda hanya dapat menghapus siswa di kelas Anda sendiri.');
      return;
    }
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
            `Menghapus siswa "${siswa.nama}" (${siswa.kelas}) beserta catatan pembayarannya.`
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
    if (!siswa || !canAccessClass(siswa.kelas)) {
      notify('error', 'Anda hanya dapat mencatat iuran siswa di kelas Anda sendiri.');
      return;
    }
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
        logDetail = `Mengubah iuran ${siswa.nama} (${siswa.kelas}) minggu ${formatWeekRangeShort(payload.mingguMulai)} menjadi Belum Bayar.`;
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
          ? `Koreksi iuran ${siswa.nama} (${siswa.kelas}, ${formatWeekRangeShort(payload.mingguMulai)}): ${formatRupiah(existing.jumlah)} → ${formatRupiah(payload.jumlah)} (${payload.status}).`
          : `Mencatat iuran ${siswa.nama} (${siswa.kelas}, ${formatWeekRangeShort(payload.mingguMulai)}): ${formatRupiah(payload.jumlah)} (${payload.status}).`;
      }

      return {
        ...prev,
        pembayaran: nextPembayaran,
        riwayat: appendLog(prev, 'Catat / Koreksi Iuran', logDetail),
      };
    });

    notify(
      'success',
      `Pembayaran ${siswa.nama} berhasil disimpan dan rekap diperbarui.`
    );
  };

  const handleQuickMarkPaid = (item: RincianSiswaMingguan) => {
    if (!canAccessClass(item.siswa.kelas)) {
      notify('error', 'Anda hanya dapat mencatat iuran siswa di kelas Anda sendiri.');
      return;
    }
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
    const unpaid = rekapMingguanTerpilih.daftarBelumBayar.filter((item) =>
      canAccessClass(item.siswa.kelas)
    );
    if (unpaid.length === 0) return;

    setConfirmState({
      open: true,
      title: `Tandai ${unpaid.length} siswa lunas?`,
      description: `Seluruh siswa aktif${effectiveClassScope ? ` kelas ${effectiveClassScope}` : ''} yang belum lunas pada minggu ${formatWeekRangeShort(selectedMonday)} akan dicatat lunas dengan tanggal bayar hari ini.`,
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
              `Melunasi ${unpaid.length} siswa${effectiveClassScope ? ` (${effectiveClassScope})` : ''} pada minggu ${formatWeekRangeShort(selectedMonday)}.`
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
    const targetPay = data.pembayaran.find((p) => p.id === pembayaranId);
    const ownerSiswa = targetPay
      ? data.siswa.find((s) => s.id === targetPay.siswa_id)
      : null;
    if (!targetPay || (ownerSiswa && !canAccessClass(ownerSiswa.kelas))) {
      notify('error', 'Anda hanya dapat menghapus catatan pembayaran kelas Anda sendiri.');
      return;
    }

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
    if (!siswa || !canAccessClass(siswa.kelas)) {
      notify('error', 'Anda hanya dapat mencatat pembayaran siswa di kelas Anda sendiri.');
      return;
    }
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
          `${siswa.nama} (${siswa.kelas}) membayar di muka ${payload.weekCount} minggu mulai ${formatWeekRangeShort(payload.startMonday)} (total ${formatRupiah(totalBayar)}).`
        ),
      };
    });

    notify(
      'success',
      `Pembayaran di muka ${payload.weekCount} minggu untuk ${siswa.nama} berhasil dicatat.`
    );
  };

  const handleSettleArrears = (payload: {
    siswaId: string;
    weeks: { mingguMulai: string; nominalWajib: number }[];
    tanggalBayar: string;
    catatan: string;
  }) => {
    const siswa = data.siswa.find((s) => s.id === payload.siswaId);
    if (!siswa || !canAccessClass(siswa.kelas)) {
      notify('error', 'Anda hanya dapat melunasi tunggakan siswa di kelas Anda sendiri.');
      return;
    }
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
          `Melunasi ${payload.weeks.length} minggu tunggakan atas nama ${siswa.nama} (${siswa.kelas}).`
        ),
      };
    });

    notify(
      'success',
      `${payload.weeks.length} minggu tunggakan ${siswa.nama} berhasil dilunasi.`
    );
  };

  // ---------------- CASHFLOW / EXPENSE HANDLERS ----------------

  const handleAddPengeluaran = (payload: {
    kelas: string;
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
    const targetKelas = lockedKelas || payload.kelas.trim() || defaultInputKelas;
    if (!targetKelas) {
      return 'Nama kelas pengeluaran wajib diisi.';
    }

    const nowIso = new Date().toISOString();
    const newItem: Pengeluaran = {
      id: createId('exp'),
      kelas: targetKelas,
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
        `${newItem.keterangan} (${newItem.kelas} · ${newItem.kategori}) sebesar ${formatRupiah(newItem.jumlah)}.`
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
      kelas: string;
      tanggal: string;
      keterangan: string;
      kategori: KategoriPengeluaran;
      jumlah: number;
      penanggung_jawab: string;
      catatan: string;
    }
  ): string | null => {
    const existing = data.pengeluaran.find((item) => item.id === id);
    if (!existing || !canAccessClass(existing.kelas)) {
      return 'Anda hanya dapat mengubah catatan pengeluaran kelas Anda sendiri.';
    }
    if (!payload.keterangan) {
      return 'Keterangan / keperluan pengeluaran wajib diisi.';
    }
    if (!Number.isFinite(payload.jumlah) || payload.jumlah <= 0) {
      return 'Jumlah pengeluaran harus lebih dari Rp 0.';
    }
    const targetKelas = lockedKelas || payload.kelas.trim() || existing.kelas;

    const nowIso = new Date().toISOString();
    setData((prev) => ({
      ...prev,
      pengeluaran: prev.pengeluaran.map((item) =>
        item.id === id
          ? {
              ...item,
              kelas: targetKelas,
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
        `Memperbarui pengeluaran "${payload.keterangan}" (${targetKelas}) menjadi ${formatRupiah(payload.jumlah)}.`
      ),
    }));
    notify('success', `Pengeluaran "${payload.keterangan}" berhasil diperbarui.`);
    return null;
  };

  const handleDeletePengeluaranRequest = (item: Pengeluaran) => {
    if (!canAccessClass(item.kelas)) {
      notify('error', 'Anda hanya dapat menghapus pengeluaran kelas Anda sendiri.');
      return;
    }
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
            `Menghapus pengeluaran "${item.keterangan}" (${item.kelas}) sebesar ${formatRupiah(item.jumlah)}.`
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
    if (!isAdmin) {
      notify('error', 'Hanya Admin yang dapat mengubah identitas kelas.');
      return;
    }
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
    setActiveSession((prev) =>
      prev && prev.role === 'admin'
        ? { ...prev, nama_kelas: namaKelas, nama_bendahara: namaBendahara }
        : prev
    );
    notify('success', 'Identitas kelas berhasil disimpan.');
  };

  const handleUpdateNominal = (newNominal: number, berlakuMulai: string) => {
    if (!isAdmin) {
      notify('error', 'Hanya Admin yang dapat mengubah nominal iuran.');
      return;
    }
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
    if (!isAdmin) {
      notify('error', 'Hanya Admin yang dapat mengatur PIN Admin.');
      return;
    }
    const storedPin = newPin ? await hashPin(newPin) : null;
    setData((prev) => ({
      ...prev,
      profil: { ...prev.profil, pin: storedPin },
      riwayat: appendLog(
        prev,
        storedPin ? 'Aktifkan PIN Admin' : 'Hapus PIN Admin',
        storedPin
          ? 'PIN akses Admin diaktifkan.'
          : 'PIN akses Admin dihapus.'
      ),
    }));
    notify(
      'success',
      storedPin
        ? 'PIN Admin berhasil disimpan.'
        : 'PIN Admin telah dihapus.'
    );
  };

  const handleClaimAdminPinFromLogin = async (newAdminPin: string) => {
    if (data.profil.pin) {
      throw new Error('PIN Admin sudah ditetapkan. Silakan masuk menggunakan PIN Admin.');
    }
    const storedPin = await hashPin(newAdminPin);
    setData((prev) => {
      if (prev.profil.pin) return prev;
      return {
        ...prev,
        profil: { ...prev.profil, pin: storedPin },
        riwayat: [
          {
            id: createId('log'),
            aksi: 'Aktifkan PIN Admin',
            detail: 'PIN akses Admin pertama kali ditetapkan.',
            pelaku: `Admin (${prev.profil.nama_bendahara})`,
            waktu: new Date().toISOString(),
          },
          ...prev.riwayat,
        ].slice(0, 150),
      };
    });
    notify('success', 'PIN Admin berhasil dibuat. Anda masuk sebagai Admin.');
  };

  const handleAddBendahara = async (payload: {
    nama_kelas: string;
    nama_bendahara: string;
    pin: string;
  }) => {
    if (!isAdmin) {
      notify('error', 'Hanya Admin yang dapat menambahkan bendahara.');
      return;
    }
    const pinHash = await hashPin(payload.pin);
    const now = new Date().toISOString();
    const newAkun: AkunBendahara = {
      id: createId('bnd'),
      nama_kelas: payload.nama_kelas.trim(),
      nama_bendahara: payload.nama_bendahara.trim(),
      pin_hash: pinHash,
      aktif: true,
      dibuat_pada: now,
      diubah_pada: now,
    };
    setData((prev) => ({
      ...prev,
      bendahara: [...prev.bendahara, newAkun],
      riwayat: appendLog(
        prev,
        'Tambah Bendahara',
        `Menambahkan bendahara "${newAkun.nama_bendahara}" untuk kelas "${newAkun.nama_kelas}".`
      ),
    }));
    notify(
      'success',
      `Bendahara ${newAkun.nama_bendahara} (${newAkun.nama_kelas}) berhasil ditambahkan.`
    );
  };

  const handleUpdateBendahara = async (
    id: string,
    payload: {
      nama_kelas: string;
      nama_bendahara: string;
      pin?: string;
      aktif: boolean;
    }
  ) => {
    if (!isAdmin) {
      notify('error', 'Hanya Admin yang dapat mengubah data bendahara.');
      return;
    }
    const nextPinHash = payload.pin ? await hashPin(payload.pin) : undefined;
    const now = new Date().toISOString();
    const nextKelas = payload.nama_kelas.trim();
    const nextNama = payload.nama_bendahara.trim();
    setData((prev) => {
      const oldAkun = prev.bendahara.find((b) => b.id === id);
      const classChanged = Boolean(oldAkun && !isSameClass(oldAkun.nama_kelas, nextKelas));
      const anotherUsesOldClass = Boolean(
        oldAkun &&
          prev.bendahara.some(
            (b) => b.id !== id && isSameClass(b.nama_kelas, oldAkun.nama_kelas)
          )
      );
      const shouldMigrateClass = classChanged && !anotherUsesOldClass && Boolean(oldAkun);

      return {
        ...prev,
        bendahara: prev.bendahara.map((b) =>
          b.id === id
            ? {
                ...b,
                nama_kelas: nextKelas,
                nama_bendahara: nextNama,
                pin_hash: nextPinHash ?? b.pin_hash,
                aktif: payload.aktif,
                diubah_pada: now,
              }
            : b
        ),
        siswa: shouldMigrateClass
          ? prev.siswa.map((s) =>
              isSameClass(s.kelas, oldAkun!.nama_kelas) ? { ...s, kelas: nextKelas } : s
            )
          : prev.siswa,
        pengeluaran: shouldMigrateClass
          ? prev.pengeluaran.map((e) =>
              isSameClass(e.kelas, oldAkun!.nama_kelas) ? { ...e, kelas: nextKelas } : e
            )
          : prev.pengeluaran,
        riwayat: appendLog(
          prev,
          'Edit Bendahara',
          `Memperbarui bendahara "${nextNama}" (${nextKelas})${nextPinHash ? ' termasuk reset PIN' : ''}.`
        ),
      };
    });
    notify('success', `Data bendahara ${nextNama} berhasil diperbarui.`);
  };

  const handleDeleteBendaharaRequest = (akun: AkunBendahara) => {
    if (!isAdmin) {
      notify('error', 'Hanya Admin yang dapat menghapus bendahara.');
      return;
    }
    setConfirmState({
      open: true,
      title: `Hapus Bendahara "${akun.nama_bendahara}"?`,
      description: `Akun operator ${akun.nama_bendahara} (${akun.nama_kelas}) tidak akan bisa masuk lagi ke aplikasi. Data siswa, pembayaran, dan cashflow tidak ikut terhapus.`,
      confirmLabel: 'Ya, Hapus Bendahara',
      variant: 'danger',
      onConfirm: () => {
        setData((prev) => ({
          ...prev,
          bendahara: prev.bendahara.filter((b) => b.id !== akun.id),
          riwayat: appendLog(
            prev,
            'Hapus Bendahara',
            `Menghapus akun bendahara "${akun.nama_bendahara}" (${akun.nama_kelas}).`
          ),
        }));
        setConfirmState(null);
        notify('info', `Akun bendahara ${akun.nama_bendahara} dihapus.`);
      },
    });
  };

  const handleRestoreBackup = (restored: AppData) => {
    if (!isAdmin) {
      notify('error', 'Hanya Admin yang dapat memulihkan cadangan data.');
      return;
    }
    const normalized = normalizeAppData(restored) ?? restored;
    setData((prev) => ({
      ...normalized,
      // Pertahankan PIN Admin & PIN lokal Bendahara yang cocok jika file cadangan tidak membawa PIN
      profil: {
        ...normalized.profil,
        pin: normalized.profil.pin || prev.profil.pin,
      },
      bendahara: mergeBendaharaWithLocalPins(normalized.bendahara, prev.bendahara),
      riwayat: [
        {
          id: createId('log'),
          aksi: 'Pulihkan Cadangan',
          detail: `Memulihkan ${normalized.siswa.length} siswa, ${normalized.pembayaran.length} pembayaran, ${normalized.pengeluaran.length} pengeluaran, dan ${normalized.bendahara.length} bendahara dari JSON.`,
          pelaku: `Admin (${normalized.profil.nama_bendahara || 'Bendahara'})`,
          waktu: new Date().toISOString(),
        },
        ...normalized.riwayat,
      ].slice(0, 150),
    }));
    notify('success', 'Data cadangan JSON berhasil dipulihkan.');
  };

  const handleRequestResetSeed = () => {
    if (!isAdmin) {
      notify('error', 'Hanya Admin yang dapat memuat ulang data contoh.');
      return;
    }
    setConfirmState({
      open: true,
      title: 'Muat ulang data contoh?',
      description:
        'Data saat ini akan diganti dengan contoh 12 siswa dan 8 minggu transaksi agar fitur rekap bisa langsung dicoba.',
      confirmLabel: 'Muat Data Contoh',
      variant: 'primary',
      onConfirm: () => {
        const seed = createSeedData();
        seed.profil.theme = data.profil.theme;
        seed.profil.pin = data.profil.pin;
        seed.bendahara = data.bendahara;
        setData(seed);
        setSelectedMonday(getMondayOfDate(getTodayString()));
        setSelectedMonth(getCurrentMonthString());
        setConfirmState(null);
        setSettingsOpen(false);
        notify('success', 'Data contoh 12 siswa berhasil dimuat.');
      },
    });
  };

  const handleRequestClearAll = () => {
    if (!isAdmin) {
      notify('error', 'Hanya Admin yang dapat mengosongkan seluruh data.');
      return;
    }
    setConfirmState({
      open: true,
      title: 'Kosongkan seluruh data?',
      description:
        'Semua daftar siswa, catatan pembayaran, dan pengeluaran kas akan dihapus agar Anda bisa memulai dari awal. Pastikan sudah mengunduh cadangan JSON bila diperlukan.',
      confirmLabel: 'Ya, Kosongkan Data',
      variant: 'danger',
      onConfirm: () => {
        setData((prev) => ({
          ...prev,
          siswa: [],
          pembayaran: [],
          pengeluaran: [],
          riwayat: appendLog(
            prev,
            'Kosongkan Data',
            'Seluruh data siswa, pembayaran, dan pengeluaran dikosongkan untuk memulai kelas baru.'
          ),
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
            `Menyimpan ${snapshot.siswa.length} siswa, ${snapshot.pembayaran.length} pembayaran, ${snapshot.pengeluaran.length} pengeluaran, ${snapshot.bendahara.length} bendahara, pengaturan, dan rekap ke "${result.spreadsheetTitle}".`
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
    if (!isAdmin) {
      notify('error', 'Hanya Admin yang dapat membuat tautan Google Sheets baru.');
      return;
    }
    const token = getAccessToken();
    if (!token) {
      setIsGoogleAuthed(false);
      notify('error', 'Silakan masuk dengan Google terlebih dahulu.');
      return;
    }

    setConfirmState({
      open: true,
      title: 'Buat Database Google Sheets Baru?',
      description: `Aplikasi akan membuat file spreadsheet baru "Database Iuran Sekolah — ${data.profil.nama_kelas}" di akun Google Anda berisi 8 tab: Siswa (${data.siswa.length}), Pembayaran (${data.pembayaran.length}), Rekap Mingguan, Rekap Bulanan, Cashflow (${data.pengeluaran.length}), Bendahara (${data.bendahara.length}), Pengaturan, dan Riwayat. PIN tidak ditulis ke Google Sheets.`,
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
    if (!isAdmin) {
      notify('error', 'Hanya Admin yang dapat menautkan Google Sheets.');
      return;
    }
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
        'Aplikasi akan memeriksa spreadsheet tersebut, menambahkan 8 tab database (Siswa, Pembayaran, Rekap Mingguan, Rekap Bulanan, Cashflow, Bendahara, Pengaturan, dan Riwayat) jika belum ada, lalu menuliskan data aplikasi saat ini ke tab tersebut. PIN tetap disimpan lokal.',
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
    const description = isAdmin
      ? `Seluruh 8 tab database — Siswa (${data.siswa.length}), Pembayaran (${data.pembayaran.length}), Rekap Mingguan, Rekap Bulanan, Cashflow (${data.pengeluaran.length}), Bendahara (${data.bendahara.length}), Pengaturan, dan Riwayat — di "${sheet.spreadsheetTitle}" akan diperbarui sesuai data aplikasi saat ini.`
      : `Perubahan data kelas ${lockedKelas} — Siswa (${scopedSiswa.length}), Pembayaran (${scopedPembayaran.length}), dan Cashflow (${scopedPengeluaran.length}) — akan disinkronkan ke Google Sheets "${sheet.spreadsheetTitle}" tanpa menghapus data kelas lain.`;

    setConfirmState({
      open: true,
      title: 'Sinkronkan Data ke Google Sheets?',
      description,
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
    const description = isAdmin
      ? `Daftar siswa, pembayaran, pengeluaran kas, daftar bendahara, pengaturan tarif iuran, dan riwayat di aplikasi akan diperbarui mengikuti isi "${sheet.spreadsheetTitle}". PIN Admin & PIN lokal bendahara yang cocok tetap dipertahankan.`
      : `Hanya data siswa, pembayaran, dan pengeluaran kas untuk kelas ${lockedKelas} yang akan dimuat ulang dari "${sheet.spreadsheetTitle}". Data kelas lain dan pengaturan tetap terjaga.`;

    setConfirmState({
      open: true,
      title: 'Ambil Data dari Google Sheets?',
      description,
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

          if (!isAdmin && lockedKelas) {
            // Operator bendahara hanya memperbarui data miliknya (kelas lockedKelas)
            const incomingClassSiswa = loaded.siswa.filter((s) =>
              isSameClass(s.kelas, lockedKelas)
            );
            const incomingClassSiswaIds = new Set(incomingClassSiswa.map((s) => s.id));
            const incomingClassPayments = loaded.pembayaran.filter((p) =>
              incomingClassSiswaIds.has(p.siswa_id)
            );
            const incomingClassExpenses = loaded.pengeluaran.filter((e) =>
              isSameClass(e.kelas, lockedKelas)
            );

            setData((prev) => {
              const otherClassSiswa = prev.siswa.filter(
                (s) => !isSameClass(s.kelas, lockedKelas)
              );
              const otherClassSiswaIds = new Set(otherClassSiswa.map((s) => s.id));
              const otherClassPayments = prev.pembayaran.filter((p) =>
                otherClassSiswaIds.has(p.siswa_id)
              );
              const otherClassExpenses = prev.pengeluaran.filter(
                (e) => !isSameClass(e.kelas, lockedKelas)
              );

              return {
                ...prev,
                siswa: [...otherClassSiswa, ...incomingClassSiswa],
                pembayaran: [...otherClassPayments, ...incomingClassPayments],
                pengeluaran: [...otherClassExpenses, ...incomingClassExpenses],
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
                  `Memuat ${incomingClassSiswa.length} siswa, ${incomingClassPayments.length} pembayaran, dan ${incomingClassExpenses.length} pengeluaran untuk kelas ${lockedKelas}.`
                ),
              };
            });

            notify(
              'success',
              `Berhasil memuat ${incomingClassSiswa.length} siswa, ${incomingClassPayments.length} pembayaran, dan ${incomingClassExpenses.length} pengeluaran kelas ${lockedKelas}.`
            );
            return;
          }

          setData((prev) => {
            const nextBendahara = loaded.bendahara
              ? mergeBendaharaWithLocalPins(loaded.bendahara, prev.bendahara)
              : prev.bendahara;
            const nextPengaturan =
              loaded.pengaturan && loaded.pengaturan.length > 0
                ? loaded.pengaturan
                : prev.pengaturan;
            const baseRiwayat = loaded.riwayat ?? prev.riwayat;
            const nextPrevForLog: AppData = { ...prev, riwayat: baseRiwayat };
            return {
              ...prev,
              siswa: loaded.siswa,
              pembayaran: loaded.pembayaran,
              pengeluaran: loaded.pengeluaran,
              bendahara: nextBendahara,
              pengaturan: nextPengaturan,
              profil: {
                ...prev.profil,
                nama_kelas: loaded.profilPatch?.nama_kelas || prev.profil.nama_kelas,
                nama_bendahara:
                  loaded.profilPatch?.nama_bendahara || prev.profil.nama_bendahara,
                googleSheet: prev.profil.googleSheet
                  ? {
                      ...prev.profil.googleSheet,
                      spreadsheetTitle: loaded.spreadsheetTitle,
                      lastSyncedAt: new Date().toISOString(),
                    }
                  : null,
              },
              riwayat: appendLog(
                nextPrevForLog,
                'Muat dari Google Sheets',
                `Memuat ${loaded.siswa.length} siswa, ${loaded.pembayaran.length} pembayaran, ${loaded.pengeluaran.length} pengeluaran${loaded.bendahara ? `, dan ${loaded.bendahara.length} bendahara` : ''} dari "${loaded.spreadsheetTitle}".`
              ),
            };
          });
          notify(
            'success',
            `Berhasil memuat ${loaded.siswa.length} siswa, ${loaded.pembayaran.length} pembayaran, ${loaded.pengeluaran.length} pengeluaran${loaded.bendahara ? ` & ${loaded.bendahara.length} bendahara` : ''} dari Google Sheets.`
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
    if (!isAdmin) {
      notify('error', 'Hanya Admin yang dapat melepas atau mengganti tautan Google Sheets.');
      return;
    }
    setData((prev) => ({
      ...prev,
      profil: { ...prev.profil, googleSheet: null },
      riwayat: appendLog(
        prev,
        'Lepas Google Sheets',
        'Menghapus tautan spreadsheet database dari aplikasi.'
      ),
    }));
    notify('info', 'Tautan Google Sheets dilepas dari aplikasi.');
  };

  if (!activeSession) {
    return (
      <PinLockScreen
        namaKelasDefault={data.profil.nama_kelas}
        namaBendaharaDefault={data.profil.nama_bendahara}
        adminPinHash={data.profil.pin}
        bendaharaList={data.bendahara}
        onClaimAdminPin={handleClaimAdminPinFromLogin}
        onLoginSuccess={async (session, upgradedPin) => {
          if (upgradedPin) {
            const hashed = await hashPin(upgradedPin.plainPin);
            if (upgradedPin.target === 'admin') {
              setData((prev) => ({
                ...prev,
                profil: { ...prev.profil, pin: hashed },
              }));
            } else if (upgradedPin.bendaharaId) {
              setData((prev) => ({
                ...prev,
                bendahara: prev.bendahara.map((b) =>
                  b.id === upgradedPin.bendaharaId
                    ? { ...b, pin_hash: hashed }
                    : b
                ),
              }));
            }
          }
          setSettingsOpen(false);
          setPaymentModalTarget(null);
          setAdminClassFilter('semua');
          setActiveSession(session);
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
        onOpenSettings={() => {
          if (isAdmin) setSettingsOpen(true);
        }}
        userRole={activeSession.role}
        theme={data.profil.theme}
        onToggleTheme={handleToggleTheme}
        onSwitchAccount={() => {
          setSettingsOpen(false);
          setPaymentModalTarget(null);
          setAdminClassFilter('semua');
          setActiveSession(null);
        }}
        namaKelas={activeNamaKelas}
        namaBendahara={activeNamaBendahara}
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
          {/* Pemilih Filter Kelas Khusus Admin (ketika terdapat lebih dari 1 kelas) */}
          {isAdmin && availableClasses.length > 1 && (
            <div className="no-print bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-slate-600 dark:text-slate-400">
                Cakupan Data Admin:{' '}
                <strong className="text-slate-900 dark:text-slate-100">
                  {effectiveAdminClassFilter === 'semua'
                    ? `Semua Kelas (${availableClasses.length} kelas)`
                    : `Kelas ${effectiveAdminClassFilter}`}
                </strong>
              </div>
              <div className="flex items-center gap-2">
                <label
                  htmlFor="admin-class-scope"
                  className="text-xs font-medium text-slate-600 dark:text-slate-400"
                >
                  Filter Kelas:
                </label>
                <select
                  id="admin-class-scope"
                  value={effectiveAdminClassFilter}
                  onChange={(e) => setAdminClassFilter(e.target.value)}
                  className="min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-purple-600/30 focus:border-purple-600"
                >
                  <option value="semua">Semua Kelas</option>
                  {availableClasses.map((cls) => (
                    <option key={cls} value={cls}>
                      Kelas {cls}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {/* Active View */}
          {activeTab === 'ringkasan' && (
            <RingkasanTab
              selectedMonth={selectedMonth}
              onChangeMonth={setSelectedMonth}
              namaKelas={activeNamaKelas}
              namaBendahara={activeNamaBendahara}
              siswaList={scopedSiswa}
              pengaturanList={data.pengaturan}
              rekapBulanTerpilih={rekapBulananTerpilih}
              rekapMingguIni={rekapMingguBerjalan}
              pembayaranList={scopedPembayaran}
              pengeluaranList={scopedPengeluaran}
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
              isAdmin={isAdmin}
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
              siswaList={scopedSiswa}
              lockedKelas={lockedKelas}
              defaultKelas={defaultInputKelas}
              availableClasses={availableClasses}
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
              namaKelas={activeNamaKelas}
              namaBendahara={activeNamaBendahara}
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
              namaKelas={activeNamaKelas}
              namaBendahara={activeNamaBendahara}
              onEditCell={(siswa, mingguMulai) =>
                setPaymentModalTarget({ siswa, mingguMulai })
              }
              onNotify={notify}
            />
          )}

          {activeTab === 'cashflow' && (
            <CashflowTab
              pembayaranList={scopedPembayaran}
              pengeluaranList={scopedPengeluaran}
              siswaList={scopedSiswa}
              namaKelas={activeNamaKelas}
              namaBendahara={activeNamaBendahara}
              lockedKelas={lockedKelas}
              defaultKelas={defaultInputKelas}
              availableClasses={availableClasses}
              onAddPengeluaran={handleAddPengeluaran}
              onUpdatePengeluaran={handleUpdatePengeluaran}
              onDeletePengeluaran={handleDeletePengeluaranRequest}
              onNotify={notify}
            />
          )}
        </main>
      </div>

      {/* Payment Modal (Single Week, Advance Multi-Week, Past Arrears — hanya mount saat dibuka) */}
      {paymentModalTarget && (
        <PaymentModal
          key={`${paymentModalTarget.siswa.id}_${paymentModalTarget.mingguMulai}`}
          open={true}
          siswa={paymentModalTarget.siswa}
          mingguMulai={paymentModalTarget.mingguMulai}
          allPembayaran={scopedPembayaran}
          pengaturan={data.pengaturan}
          onClose={() => setPaymentModalTarget(null)}
          onSaveSingle={upsertSinglePayment}
          onDeletePayment={handleDeletePayment}
          onSaveAdvance={handleSaveAdvancePayment}
          onSettleArrears={handleSettleArrears}
        />
      )}

      {/* Settings & History Modal (Khusus Role Admin — lazy loaded saat dibuka) */}
      {isAdmin && settingsOpen && (
        <Suspense fallback={null}>
          <SettingsModal
            key="settings-open"
            open={true}
            data={data}
            onClose={() => setSettingsOpen(false)}
            onUpdateProfil={handleUpdateProfil}
            onUpdateNominal={handleUpdateNominal}
            onToggleTheme={handleToggleTheme}
            onSetPin={handleSetPin}
            onLockNow={() => {
              setSettingsOpen(false);
              setPaymentModalTarget(null);
              setAdminClassFilter('semua');
              setActiveSession(null);
            }}
            onRestoreBackup={handleRestoreBackup}
            onRequestResetSeed={handleRequestResetSeed}
            onRequestClearAll={handleRequestClearAll}
            onAddBendahara={handleAddBendahara}
            onUpdateBendahara={handleUpdateBendahara}
            onDeleteBendahara={handleDeleteBendaharaRequest}
            onNotify={notify}
          />
        </Suspense>
      )}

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
