import React, { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  Pencil,
  Trash2,
  Download,
  X,
  Wallet,
  ArrowDownLeft,
  ArrowUpRight,
} from 'lucide-react';
import {
  KATEGORI_PENGELUARAN_LIST,
  KategoriPengeluaran,
  Pembayaran,
  Pengeluaran,
  Siswa,
} from '../types';
import {
  buildCsvContent,
  downloadTextFile,
  formatBulanTahun,
  formatRupiah,
  formatTanggalSingkat,
  formatWeekRangeShort,
  getCurrentMonthString,
  getTodayString,
} from '../utils/dateAndFormat';
import {
  calculateCashflowTotals,
  calculateMonthlyCashflowSummary,
} from '../utils/calculations';
import { paginateItems, PaginationBar } from './PaginationBar';

interface CashflowTabProps {
  pembayaranList: Pembayaran[];
  pengeluaranList: Pengeluaran[];
  siswaList: Siswa[];
  namaKelas: string;
  namaBendahara: string;
  lockedKelas: string | null;
  defaultKelas: string;
  availableClasses: string[];
  onAddPengeluaran: (payload: {
    kelas: string;
    tanggal: string;
    keterangan: string;
    kategori: KategoriPengeluaran;
    jumlah: number;
    penanggung_jawab: string;
    catatan: string;
  }) => string | null;
  onUpdatePengeluaran: (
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
  ) => string | null;
  onDeletePengeluaran: (item: Pengeluaran) => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

interface MutasiRow {
  id: string;
  tanggal: string;
  jenis: 'masuk' | 'keluar';
  judul: string;
  detail: string;
  jumlah: number;
  saldoSetelah: number;
  sortKey: string;
}

export function CashflowTab({
  pembayaranList,
  pengeluaranList,
  siswaList,
  namaKelas,
  namaBendahara,
  lockedKelas,
  defaultKelas,
  availableClasses,
  onAddPengeluaran,
  onUpdatePengeluaran,
  onDeletePengeluaran,
  onNotify,
}: CashflowTabProps) {
  const [subView, setSubView] = useState<'pengeluaran' | 'mutasi'>('pengeluaran');
  const [selectedMonth, setSelectedMonth] = useState<string>('semua');
  const [kategoriFilter, setKategoriFilter] = useState<'semua' | KategoriPengeluaran>('semua');
  const [mutasiFilter, setMutasiFilter] = useState<'semua' | 'masuk' | 'keluar'>('semua');
  const [search, setSearch] = useState('');
  const [pengeluaranPage, setPengeluaranPage] = useState(1);
  const [mutasiPage, setMutasiPage] = useState(1);

  // Modal Tambah / Edit Pengeluaran
  const [formOpen, setFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<Pengeluaran | null>(null);
  const [kelasInput, setKelasInput] = useState(lockedKelas || defaultKelas);
  const [tanggal, setTanggal] = useState(getTodayString());
  const [keterangan, setKeterangan] = useState('');
  const [kategori, setKategori] = useState<KategoriPengeluaran>('Perlengkapan Kelas');
  const [jumlahInput, setJumlahInput] = useState('');
  const [penanggungJawab, setPenanggungJawab] = useState(namaBendahara);
  const [catatan, setCatatan] = useState('');
  const [formError, setFormError] = useState('');

  const currentMonth = getCurrentMonthString();

  const siswaMap = useMemo(
    () => new Map(siswaList.map((s) => [s.id, s])),
    [siswaList]
  );

  // Perhitungan balance keseluruhan (real-time)
  const totals = useMemo(() => {
    const { totalPemasukan, totalPengeluaran, balance } = calculateCashflowTotals(
      pembayaranList,
      pengeluaranList
    );
    const bulanIni = calculateMonthlyCashflowSummary(
      currentMonth,
      pembayaranList,
      pengeluaranList
    );

    const rasioTerpakai =
      totalPemasukan > 0
        ? Math.min(100, Math.round((totalPengeluaran / totalPemasukan) * 100))
        : totalPengeluaran > 0
          ? 100
          : 0;

    return {
      totalPemasukan,
      totalPengeluaran,
      balance,
      pemasukanBulanIni: bulanIni.pemasukanBulan,
      pengeluaranBulanIni: bulanIni.pengeluaranBulan,
      rasioTerpakai,
    };
  }, [pembayaranList, pengeluaranList, currentMonth]);

  // Daftar bulan tersedia dari seluruh pemasukan & pengeluaran
  const availableMonths = useMemo(() => {
    const set = new Set<string>([currentMonth]);
    for (const p of pembayaranList) {
      if (p.tanggal_bayar && p.tanggal_bayar.length >= 7) {
        set.add(p.tanggal_bayar.slice(0, 7));
      }
    }
    for (const e of pengeluaranList) {
      if (e.tanggal && e.tanggal.length >= 7) {
        set.add(e.tanggal.slice(0, 7));
      }
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [pembayaranList, pengeluaranList, currentMonth]);

  // Daftar pengeluaran terurut & terfilter
  const filteredPengeluaran = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...pengeluaranList]
      .filter((item) => {
        if (selectedMonth !== 'semua' && !item.tanggal.startsWith(selectedMonth)) {
          return false;
        }
        if (kategoriFilter !== 'semua' && item.kategori !== kategoriFilter) {
          return false;
        }
        if (!q) return true;
        return (
          item.keterangan.toLowerCase().includes(q) ||
          (item.kelas || '').toLowerCase().includes(q) ||
          item.kategori.toLowerCase().includes(q) ||
          item.penanggung_jawab.toLowerCase().includes(q) ||
          item.catatan.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const cmp = b.tanggal.localeCompare(a.tanggal);
        if (cmp !== 0) return cmp;
        return b.dibuat_pada.localeCompare(a.dibuat_pada);
      });
  }, [pengeluaranList, selectedMonth, kategoriFilter, search]);

  const totalPengeluaranTerfilter = useMemo(
    () => filteredPengeluaran.reduce((sum, item) => sum + item.jumlah, 0),
    [filteredPengeluaran]
  );

  // Ringkasan pengeluaran per kategori (berdasarkan bulan terpilih)
  const { ringkasanKategori, totalKategoriPeriode } = useMemo(() => {
    const summary = calculateMonthlyCashflowSummary(
      selectedMonth,
      pembayaranList,
      pengeluaranList
    );
    return {
      ringkasanKategori: summary.pengeluaranPerKategori,
      totalKategoriPeriode: summary.pengeluaranBulan,
    };
  }, [pembayaranList, pengeluaranList, selectedMonth]);

  // Mutasi kas kronologis (running balance dihitung dari transaksi paling awal ke terbaru)
  const mutasiKas = useMemo(() => {
    const raw: Omit<MutasiRow, 'saldoSetelah'>[] = [];

    for (const p of pembayaranList) {
      if (p.jumlah <= 0) continue;
      const siswa = siswaMap.get(p.siswa_id);
      const nama = siswa ? siswa.nama : 'Siswa';
      const kelas = siswa?.kelas ? ` (${siswa.kelas})` : '';
      raw.push({
        id: `in_${p.id}`,
        tanggal: p.tanggal_bayar || p.minggu_mulai,
        jenis: 'masuk',
        judul: `Iuran ${nama}${kelas}`,
        detail: `Minggu ${formatWeekRangeShort(p.minggu_mulai)}${p.catatan ? ` · ${p.catatan}` : ''}`,
        jumlah: p.jumlah,
        sortKey: `${p.tanggal_bayar || p.minggu_mulai}_0_${p.dibuat_pada}`,
      });
    }

    for (const e of pengeluaranList) {
      const kelasTag = !lockedKelas && e.kelas ? ` (${e.kelas})` : '';
      raw.push({
        id: `out_${e.id}`,
        tanggal: e.tanggal,
        jenis: 'keluar',
        judul: `${e.keterangan}${kelasTag}`,
        detail: `${e.kategori}${e.penanggung_jawab ? ` · PJ: ${e.penanggung_jawab}` : ''}${e.catatan ? ` · ${e.catatan}` : ''}`,
        jumlah: e.jumlah,
        sortKey: `${e.tanggal}_1_${e.dibuat_pada}`,
      });
    }

    // Urutkan kronologis tertua -> terbaru untuk menghitung saldo berjalan
    raw.sort((a, b) => a.sortKey.localeCompare(b.sortKey));

    let running = 0;
    const withBalance: MutasiRow[] = raw.map((row) => {
      running = row.jenis === 'masuk' ? running + row.jumlah : running - row.jumlah;
      return { ...row, saldoSetelah: running };
    });

    // Tampilkan terbaru di atas, lalu terapkan filter bulan, jenis, dan pencarian
    const q = search.trim().toLowerCase();
    return withBalance
      .reverse()
      .filter((row) => {
        if (selectedMonth !== 'semua' && !row.tanggal.startsWith(selectedMonth)) {
          return false;
        }
        if (mutasiFilter !== 'semua' && row.jenis !== mutasiFilter) {
          return false;
        }
        if (!q) return true;
        return (
          row.judul.toLowerCase().includes(q) ||
          row.detail.toLowerCase().includes(q)
        );
      });
  }, [pembayaranList, pengeluaranList, siswaMap, lockedKelas, selectedMonth, mutasiFilter, search]);

  const { pageItems: pagedPengeluaran, safePage: safePengeluaranPage } = useMemo(
    () => paginateItems(filteredPengeluaran, pengeluaranPage),
    [filteredPengeluaran, pengeluaranPage]
  );

  const { pageItems: pagedMutasi, safePage: safeMutasiPage } = useMemo(
    () => paginateItems(mutasiKas, mutasiPage),
    [mutasiKas, mutasiPage]
  );

  const openAddModal = () => {
    setEditingItem(null);
    setKelasInput(lockedKelas || defaultKelas);
    setTanggal(getTodayString());
    setKeterangan('');
    setKategori('Perlengkapan Kelas');
    setJumlahInput('');
    setPenanggungJawab(namaBendahara || 'Bendahara Kelas');
    setCatatan('');
    setFormError('');
    setFormOpen(true);
  };

  const openEditModal = (item: Pengeluaran) => {
    setEditingItem(item);
    setKelasInput(lockedKelas || item.kelas || defaultKelas);
    setTanggal(item.tanggal);
    setKeterangan(item.keterangan);
    setKategori(item.kategori);
    setJumlahInput(String(item.jumlah));
    setPenanggungJawab(item.penanggung_jawab);
    setCatatan(item.catatan);
    setFormError('');
    setFormOpen(true);
  };

  const parsedJumlahInput = useMemo(() => {
    const num = Number(jumlahInput);
    return Number.isFinite(num) && num > 0 ? Math.round(num) : 0;
  }, [jumlahInput]);

  const estimatedBalanceAfter = useMemo(() => {
    const previousAmount = editingItem ? editingItem.jumlah : 0;
    return totals.balance + previousAmount - parsedJumlahInput;
  }, [totals.balance, editingItem, parsedJumlahInput]);

  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      kelas: lockedKelas || kelasInput.trim() || defaultKelas,
      tanggal: tanggal || getTodayString(),
      keterangan: keterangan.trim(),
      kategori,
      jumlah: parsedJumlahInput,
      penanggung_jawab: penanggungJawab.trim(),
      catatan: catatan.trim(),
    };

    const err = editingItem
      ? onUpdatePengeluaran(editingItem.id, payload)
      : onAddPengeluaran(payload);

    if (err) {
      setFormError(err);
      return;
    }
    setFormOpen(false);
  };

  const handleExportCsv = () => {
    const rows: (string | number)[][] = [
      ['CASHFLOW KAS KELAS', namaKelas],
      ['Total Pemasukan Iuran (Rp)', totals.totalPemasukan],
      ['Total Pengeluaran (Rp)', totals.totalPengeluaran],
      ['Balance / Saldo Kas (Rp)', totals.balance],
      [],
      ['Tanggal', 'Kelas', 'Keterangan', 'Kategori', 'Jumlah (Rp)', 'Penanggung Jawab', 'Catatan'],
      ...filteredPengeluaran.map((item) => [
        item.tanggal,
        item.kelas || namaKelas,
        item.keterangan,
        item.kategori,
        item.jumlah,
        item.penanggung_jawab,
        item.catatan,
      ]),
    ];

    const suffix = selectedMonth === 'semua' ? getTodayString() : selectedMonth;
    downloadTextFile(
      `cashflow-kas-${suffix}.csv`,
      buildCsvContent(rows),
      'text/csv;charset=utf-8;'
    );
    onNotify('success', 'Laporan Cashflow CSV berhasil diunduh.');
  };

  return (
    <div className="space-y-5">
      {/* Kartu Utama Balance & Arus Kas */}
      <section
        aria-label="Ringkasan Balance Kas dan Pengeluaran"
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden"
      >
        <div className="px-4 sm:px-6 py-4 border-b border-slate-200/80 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              Cashflow & Balance Kas
            </h2>
            <p className="mt-0.5 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              Balance kas dihitung otomatis dari seluruh pemasukan iuran dikurangi total pengeluaran kelas.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExportCsv}
              className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              <span>Ekspor CSV</span>
            </button>
            <button
              type="button"
              onClick={openAddModal}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Catat Pengeluaran</span>
            </button>
          </div>
        </div>

        {/* 3 Metrik Utama: Balance Kas · Total Pemasukan Iuran · Total Pengeluaran */}
        <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-200/80 dark:divide-slate-800">
          <div className="px-4 sm:px-6 py-4">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Balance Kas Saat Ini
            </p>
            <p
              className={`mt-1 text-2xl sm:text-3xl font-bold font-mono tabular-nums tracking-tight ${
                totals.balance >= 0
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-rose-700 dark:text-rose-400'
              }`}
            >
              {formatRupiah(totals.balance)}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {totals.balance >= 0
                ? 'Saldo kas tersedia untuk keperluan kelas'
                : 'Defisit kas — pengeluaran melebihi pemasukan'}
            </p>
          </div>

          <div className="px-4 sm:px-6 py-4">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Total Pemasukan Iuran
            </p>
            <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-slate-100 font-mono tabular-nums tracking-tight">
              {formatRupiah(totals.totalPemasukan)}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {pembayaranList.filter((p) => p.jumlah > 0).length} transaksi · Bulan ini{' '}
              {formatRupiah(totals.pemasukanBulanIni)}
            </p>
          </div>

          <div className="px-4 sm:px-6 py-4">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Total Pengeluaran Kas
            </p>
            <p className="mt-1 text-2xl font-bold text-rose-700 dark:text-rose-400 font-mono tabular-nums tracking-tight">
              {formatRupiah(totals.totalPengeluaran)}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {pengeluaranList.length} catatan · Bulan ini{' '}
              {formatRupiah(totals.pengeluaranBulanIni)}
            </p>
          </div>
        </div>

        {/* Rasio Pemakaian Dana */}
        <div className="px-4 sm:px-6 py-3.5 bg-slate-50/70 dark:bg-slate-950/40 border-t border-slate-200/80 dark:border-slate-800">
          <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 mb-1.5 tabular-nums">
            <span>Rasio pengeluaran terhadap pemasukan iuran</span>
            <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
              {totals.rasioTerpakai}% terpakai · {Math.max(0, 100 - totals.rasioTerpakai)}% tersisa
            </span>
          </div>
          <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                totals.balance < 0
                  ? 'bg-rose-600 dark:bg-rose-500'
                  : totals.rasioTerpakai >= 80
                    ? 'bg-amber-500 dark:bg-amber-400'
                    : 'bg-teal-600 dark:bg-teal-500'
              }`}
              style={{ width: `${totals.rasioTerpakai}%` }}
            />
          </div>
        </div>
      </section>

      {/* Ringkasan Kategori Pengeluaran (jika ada pengeluaran) */}
      {ringkasanKategori.length > 0 && (
        <section
          aria-label="Ringkasan pengeluaran per kategori"
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl px-4 sm:px-6 py-4"
        >
          <div className="flex items-center justify-between gap-2 mb-3">
            <h3 className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              Distribusi Pengeluaran{' '}
              {selectedMonth === 'semua'
                ? '(Seluruh Periode)'
                : `(${formatBulanTahun(selectedMonth)})`}
            </h3>
            <span className="text-xs font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
              {formatRupiah(totalKategoriPeriode)}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-2.5">
            {ringkasanKategori.map((row) => (
              <div key={row.kategori} className="space-y-1">
                <div className="flex items-baseline justify-between gap-2 text-xs">
                  <span className="text-slate-700 dark:text-slate-300 font-medium truncate">
                    {row.kategori}
                  </span>
                  <span className="font-mono text-slate-900 dark:text-slate-100 tabular-nums shrink-0">
                    {formatRupiah(row.jumlah)}{' '}
                    <span className="text-slate-400 dark:text-slate-500">({row.persen}%)</span>
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-slate-700 dark:bg-slate-300"
                    style={{ width: `${row.persen}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Segmented Switcher + Filter Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setSubView('pengeluaran')}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap tabular-nums ${
                subView === 'pengeluaran'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Pengeluaran ({pengeluaranList.length})
            </button>
            <button
              type="button"
              onClick={() => setSubView('mutasi')}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap tabular-nums ${
                subView === 'mutasi'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Mutasi Kas
            </button>
          </div>

          <select
            aria-label="Filter bulan"
            value={selectedMonth}
            onChange={(e) => {
              setSelectedMonth(e.target.value);
              setPengeluaranPage(1);
              setMutasiPage(1);
            }}
            className="min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600"
          >
            <option value="semua">Semua Bulan</option>
            {availableMonths.map((m) => (
              <option key={m} value={m}>
                {formatBulanTahun(m)}
              </option>
            ))}
          </select>

          {subView === 'pengeluaran' ? (
            <select
              aria-label="Filter kategori pengeluaran"
              value={kategoriFilter}
              onChange={(e) => {
                setKategoriFilter(e.target.value as 'semua' | KategoriPengeluaran);
                setPengeluaranPage(1);
              }}
              className="min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600"
            >
              <option value="semua">Semua Kategori</option>
              {KATEGORI_PENGELUARAN_LIST.map((kat) => (
                <option key={kat} value={kat}>
                  {kat}
                </option>
              ))}
            </select>
          ) : (
            <select
              aria-label="Filter jenis mutasi"
              value={mutasiFilter}
              onChange={(e) => {
                setMutasiFilter(e.target.value as 'semua' | 'masuk' | 'keluar');
                setMutasiPage(1);
              }}
              className="min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600"
            >
              <option value="semua">Masuk & Keluar</option>
              <option value="masuk">Pemasukan Iuran</option>
              <option value="keluar">Pengeluaran Kas</option>
            </select>
          )}
        </div>

        <div className="relative lg:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPengeluaranPage(1);
              setMutasiPage(1);
            }}
            placeholder={
              subView === 'pengeluaran'
                ? 'Cari keterangan, kategori, PJ...'
                : 'Cari nama siswa atau pengeluaran...'
            }
            className="w-full min-h-[44px] pl-10 pr-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600"
          />
        </div>
      </div>

      {/* Sub-View 1: Daftar Pengeluaran */}
      {subView === 'pengeluaran' && (
        <>
          {pengeluaranList.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl px-6 py-12 text-center">
              <Wallet className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto mb-3" />
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Belum ada pengeluaran tercatat
              </h3>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                Catat setiap penggunaan kas kelas (spidol, fotokopi, kebersihan, atau kegiatan) agar saldo balance selalu akurat dan transparan.
              </p>
              <button
                type="button"
                onClick={openAddModal}
                className="mt-5 min-h-[44px] px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold transition-colors"
              >
                Catat Pengeluaran Pertama
              </button>
            </div>
          ) : filteredPengeluaran.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl px-6 py-10 text-center">
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Tidak ada pengeluaran yang cocok dengan filter saat ini.
              </p>
            </div>
          ) : (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
              <div className="divide-y divide-slate-200/80 dark:divide-slate-800">
                {pagedPengeluaran.map((item) => (
                  <div
                    key={item.id}
                    className="px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                        <p className="text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100">
                          {item.keterangan}
                        </p>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                          {formatTanggalSingkat(item.tanggal)}
                        </span>
                        {!lockedKelas && item.kelas && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono font-medium text-teal-700 dark:text-teal-400">
                              {item.kelas}
                            </span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span className="font-medium text-slate-700 dark:text-slate-300">
                          {item.kategori}
                        </span>
                        {item.penanggung_jawab && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>PJ: {item.penanggung_jawab}</span>
                          </>
                        )}
                        {item.catatan && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{item.catatan}</span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                      <span className="text-sm sm:text-base font-bold font-mono tabular-nums text-rose-700 dark:text-rose-400 whitespace-nowrap">
                        -{formatRupiah(item.jumlah)}
                      </span>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(item)}
                          className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeletePengeluaran(item)}
                          aria-label={`Hapus pengeluaran ${item.keterangan}`}
                          className="min-h-[40px] min-w-[40px] rounded-xl border border-slate-200 dark:border-slate-700 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center justify-center transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <PaginationBar
                currentPage={safePengeluaranPage}
                totalItems={filteredPengeluaran.length}
                onPageChange={setPengeluaranPage}
                itemLabel="pengeluaran"
              />

              {/* Footer subtotal */}
              <div className="px-4 sm:px-5 py-3 bg-slate-50 dark:bg-slate-950/50 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-xs sm:text-sm">
                <span className="text-slate-600 dark:text-slate-400 tabular-nums">
                  Total {filteredPengeluaran.length} catatan pengeluaran
                </span>
                <span className="font-mono font-bold text-rose-700 dark:text-rose-400 tabular-nums">
                  Total: -{formatRupiah(totalPengeluaranTerfilter)}
                </span>
              </div>
            </div>
          )}
        </>
      )}

      {/* Sub-View 2: Buku Mutasi Kas (Pemasukan Iuran + Pengeluaran + Saldo Berjalan) */}
      {subView === 'mutasi' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
          {mutasiKas.length === 0 ? (
            <div className="px-6 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
              Belum ada mutasi kas untuk filter yang dipilih.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/50 text-xs font-semibold text-slate-500 dark:text-slate-400">
                    <th className="py-3 px-4 whitespace-nowrap">Tanggal</th>
                    <th className="py-3 px-4">Transaksi</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">Nominal</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800 text-sm">
                  {pagedMutasi.map((row) => (
                    <tr
                      key={row.id}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-3 px-4 font-mono text-xs text-slate-600 dark:text-slate-400 tabular-nums whitespace-nowrap align-top">
                        {formatTanggalSingkat(row.tanggal)}
                      </td>
                      <td className="py-3 px-4 align-top">
                        <div className="flex items-center gap-1.5">
                          {row.jenis === 'masuk' ? (
                            <ArrowDownLeft
                              className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0"
                              aria-hidden="true"
                            />
                          ) : (
                            <ArrowUpRight
                              className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0"
                              aria-hidden="true"
                            />
                          )}
                          <span className="font-semibold text-slate-900 dark:text-slate-100">
                            {row.judul}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                          {row.jenis === 'masuk' ? 'Masuk' : 'Keluar'} · {row.detail}
                        </p>
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-mono font-semibold tabular-nums whitespace-nowrap align-top ${
                          row.jenis === 'masuk'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-rose-700 dark:text-rose-400'
                        }`}
                      >
                        {row.jenis === 'masuk' ? '+' : '-'}
                        {formatRupiah(row.jumlah)}
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-mono font-semibold tabular-nums whitespace-nowrap align-top ${
                          row.saldoSetelah >= 0
                            ? 'text-slate-900 dark:text-slate-100'
                            : 'text-rose-700 dark:text-rose-400'
                        }`}
                      >
                        {formatRupiah(row.saldoSetelah)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <PaginationBar
                currentPage={safeMutasiPage}
                totalItems={mutasiKas.length}
                onPageChange={setMutasiPage}
                itemLabel="mutasi kas"
              />
            </div>
          )}
        </div>
      )}

      {/* Modal Tambah / Edit Pengeluaran */}
      {formOpen && (
        <div
          className="no-print fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-xs p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pengeluaran-form-title"
        >
          <div className="w-full sm:max-w-lg max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xl">
            <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mb-4 sm:hidden" />
            <div className="flex items-center justify-between">
              <h3
                id="pengeluaran-form-title"
                className="text-lg font-bold text-slate-900 dark:text-slate-100"
              >
                {editingItem ? 'Edit Pengeluaran Kas' : 'Catat Pengeluaran Kas'}
              </h3>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                aria-label="Tutup form pengeluaran"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitForm} className="mt-5 space-y-4">
              <div>
                <label
                  htmlFor="exp-keterangan"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Keterangan / Keperluan <span className="text-rose-600">*</span>
                </label>
                <input
                  id="exp-keterangan"
                  type="text"
                  autoFocus
                  value={keterangan}
                  onChange={(e) => {
                    setKeterangan(e.target.value);
                    if (formError) setFormError('');
                  }}
                  placeholder="Contoh: Beli spidol papan tulis & penghapus"
                  className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="exp-jumlah"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    Jumlah Pengeluaran (Rp) <span className="text-rose-600">*</span>
                  </label>
                  <input
                    id="exp-jumlah"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    step={500}
                    value={jumlahInput}
                    onChange={(e) => {
                      setJumlahInput(e.target.value);
                      if (formError) setFormError('');
                    }}
                    placeholder="Contoh: 25000"
                    className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-mono text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600"
                  />
                </div>

                <div>
                  <label
                    htmlFor="exp-tanggal"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    Tanggal Pengeluaran
                  </label>
                  <input
                    id="exp-tanggal"
                    type="date"
                    required
                    value={tanggal}
                    onChange={(e) => setTanggal(e.target.value)}
                    className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600"
                  />
                </div>
              </div>

              {/* Tombol nominal cepat */}
              <div className="flex flex-wrap items-center gap-1.5">
                {[10000, 20000, 50000, 100000].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setJumlahInput(String(preset));
                      if (formError) setFormError('');
                    }}
                    className="min-h-[34px] px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-mono font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors tabular-nums"
                  >
                    {formatRupiah(preset)}
                  </button>
                ))}
              </div>

              {/* Estimasi saldo setelah pengeluaran */}
              <div className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-2 text-xs">
                <span className="text-slate-600 dark:text-slate-400">
                  Estimasi balance setelah dicatat
                </span>
                <span
                  className={`font-mono font-bold tabular-nums ${
                    estimatedBalanceAfter >= 0
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-rose-700 dark:text-rose-400'
                  }`}
                >
                  {formatRupiah(estimatedBalanceAfter)}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label
                    htmlFor="exp-kelas"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    Kelas {lockedKelas ? '(Terkunci)' : ''}
                  </label>
                  <input
                    id="exp-kelas"
                    type="text"
                    list={!lockedKelas ? 'exp-kelas-options' : undefined}
                    readOnly={Boolean(lockedKelas)}
                    value={lockedKelas || kelasInput}
                    onChange={(e) => {
                      if (!lockedKelas) setKelasInput(e.target.value);
                    }}
                    placeholder="Contoh: 8E"
                    className={`w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 font-mono text-sm focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600 ${
                      lockedKelas
                        ? 'bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 cursor-not-allowed'
                        : 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100'
                    }`}
                  />
                  {!lockedKelas && availableClasses.length > 0 && (
                    <datalist id="exp-kelas-options">
                      {availableClasses.map((cls) => (
                        <option key={cls} value={cls} />
                      ))}
                    </datalist>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="exp-kategori"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    Kategori
                  </label>
                  <select
                    id="exp-kategori"
                    value={kategori}
                    onChange={(e) => setKategori(e.target.value as KategoriPengeluaran)}
                    className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600"
                  >
                    {KATEGORI_PENGELUARAN_LIST.map((kat) => (
                      <option key={kat} value={kat}>
                        {kat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="exp-pj"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    Penanggung Jawab
                  </label>
                  <input
                    id="exp-pj"
                    type="text"
                    value={penanggungJawab}
                    onChange={(e) => setPenanggungJawab(e.target.value)}
                    placeholder="Nama penanggung jawab"
                    className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="exp-catatan"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Catatan / No. Nota (Opsional)
                </label>
                <input
                  id="exp-catatan"
                  type="text"
                  value={catatan}
                  onChange={(e) => setCatatan(e.target.value)}
                  placeholder="Contoh: Nota toko ATK / disetujui wali kelas"
                  className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600"
                />
              </div>

              {formError && (
                <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
                  {formError}
                </p>
              )}

              <div className="pt-2 flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] px-5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold transition-colors"
                >
                  {editingItem ? 'Simpan Perubahan' : 'Simpan Pengeluaran'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
