import { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Wallet,
} from 'lucide-react';
import {
  GoogleSheetLink,
  Pembayaran,
  PengaturanIuran,
  Pengeluaran,
  RekapBulanan,
  RekapMingguan,
  Siswa,
} from '../types';
import {
  calculateAllMonthsKasRecap,
  calculateCashflowTotals,
  calculateCashflowTrend,
  calculateMonthlyCashflowSummary,
} from '../utils/calculations';
import {
  formatBulanTahun,
  formatRupiah,
  formatRupiahRingkas,
  formatWeekRangeShort,
  getCurrentMonthString,
  shiftMonth,
} from '../utils/dateAndFormat';
import { DashboardSummary } from './DashboardSummary';
import { GoogleSheetsPanel } from './GoogleSheetsPanel';

const DONUT_COLORS = [
  '#7e22ce', // purple-700
  '#0d9488', // teal-600
  '#d97706', // amber-600
  '#e11d48', // rose-600
  '#2563eb', // blue-600
  '#64748b', // slate-500
];

interface DonutSegment {
  label: string;
  value: number;
  percent: number;
  color: string;
}

function DonutChart({
  segments,
  centerLabel,
  centerValue,
  emptyText,
}: {
  segments: DonutSegment[];
  centerLabel: string;
  centerValue: string;
  emptyText: string;
}) {
  const total = segments.reduce((sum, s) => sum + s.value, 0);
  const radius = 56;
  const strokeWidth = 18;
  const circumference = 2 * Math.PI * radius;

  let cumulativePercent = 0;

  return (
    <div className="flex flex-col sm:flex-row items-center gap-6">
      <div className="relative w-40 h-40 shrink-0 flex items-center justify-center">
        <svg
          viewBox="0 0 148 148"
          className="w-full h-full -rotate-90"
          role="img"
          aria-label={centerLabel}
        >
          <circle
            cx="74"
            cy="74"
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth={strokeWidth}
            className="text-slate-100 dark:text-slate-800"
          />
          {total > 0 &&
            segments.map((seg) => {
              const fraction = seg.value / total;
              const dashLength = fraction * circumference;
              const dashOffset = -cumulativePercent * circumference;
              cumulativePercent += fraction;
              return (
                <circle
                  key={seg.label}
                  cx="74"
                  cy="74"
                  r={radius}
                  fill="none"
                  stroke={seg.color}
                  strokeWidth={strokeWidth}
                  strokeDasharray={`${dashLength} ${circumference - dashLength}`}
                  strokeDashoffset={dashOffset}
                  strokeLinecap="butt"
                />
              );
            })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-3">
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 leading-tight">
            {centerLabel}
          </span>
          <span className="mt-0.5 text-sm font-bold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
            {centerValue}
          </span>
        </div>
      </div>

      <div className="flex-1 w-full min-w-0 space-y-2.5">
        {segments.length === 0 || total === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">{emptyText}</p>
        ) : (
          segments.map((seg) => (
            <div
              key={seg.label}
              className="flex items-center justify-between gap-3 text-xs sm:text-sm"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="w-2.5 h-2.5 rounded-sm shrink-0"
                  style={{ backgroundColor: seg.color }}
                  aria-hidden="true"
                />
                <span className="text-slate-700 dark:text-slate-300 truncate">
                  {seg.label}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0 font-mono tabular-nums">
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  {formatRupiah(seg.value)}
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400 w-9 text-right">
                  {seg.percent}%
                </span>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

interface RingkasanTabProps {
  selectedMonth: string;
  onChangeMonth: (month: string) => void;
  namaKelas: string;
  namaBendahara: string;
  siswaList: Siswa[];
  pengaturanList: PengaturanIuran[];
  rekapBulanTerpilih: RekapBulanan;
  rekapMingguIni: RekapMingguan;
  pembayaranList: Pembayaran[];
  pengeluaranList: Pengeluaran[];
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onRecalculate: () => void;
  onJumpToUnpaid: () => void;
  onJumpToCashflow: () => void;
  onJumpToBulanan: () => void;
  // Google Sheets props
  isAdmin: boolean;
  userEmail: string | null;
  isAuthenticated: boolean;
  isLoggingIn: boolean;
  isSyncing: boolean;
  googleSheet: GoogleSheetLink | null;
  onSignIn: () => void;
  onSignOut: () => void;
  onCreateSpreadsheet: () => void;
  onLinkExistingSpreadsheet: (urlOrId: string) => void;
  onSyncToSheet: () => void;
  onPullFromSheet: () => void;
  onDisconnectSheet: () => void;
}

export function RingkasanTab({
  selectedMonth,
  onChangeMonth,
  namaKelas,
  namaBendahara,
  siswaList,
  pengaturanList,
  rekapBulanTerpilih,
  rekapMingguIni,
  pembayaranList,
  pengeluaranList,
  theme,
  onToggleTheme,
  onRecalculate,
  onJumpToUnpaid,
  onJumpToCashflow,
  onJumpToBulanan,
  isAdmin,
  userEmail,
  isAuthenticated,
  isLoggingIn,
  isSyncing,
  googleSheet,
  onSignIn,
  onSignOut,
  onCreateSpreadsheet,
  onLinkExistingSpreadsheet,
  onSyncToSheet,
  onPullFromSheet,
  onDisconnectSheet,
}: RingkasanTabProps) {
  const [isAllMonths, setIsAllMonths] = useState(false);
  const [donutMode, setDonutMode] = useState<'arus' | 'kategori'>('arus');
  const [hoveredTrendMonth, setHoveredTrendMonth] = useState<string | null>(null);

  const currentMonth = getCurrentMonthString();
  const activePeriodKey = isAllMonths ? 'semua' : selectedMonth;
  const periodeLabel = isAllMonths
    ? 'Semua Bulan'
    : formatBulanTahun(selectedMonth);

  const handleSelectSpecificMonth = (month: string) => {
    setIsAllMonths(false);
    onChangeMonth(month);
  };

  const overallCashflow = useMemo(
    () => calculateCashflowTotals(pembayaranList, pengeluaranList),
    [pembayaranList, pengeluaranList]
  );

  const allMonthsKas = useMemo(
    () =>
      isAllMonths
        ? calculateAllMonthsKasRecap(
            currentMonth,
            siswaList,
            pembayaranList,
            pengeluaranList,
            pengaturanList
          )
        : null,
    [isAllMonths, currentMonth, siswaList, pembayaranList, pengeluaranList, pengaturanList]
  );

  const activeKasRecap =
    isAllMonths && allMonthsKas ? allMonthsKas.rekapGabungan : rekapBulanTerpilih;

  const periodCashflow = useMemo(
    () =>
      calculateMonthlyCashflowSummary(
        activePeriodKey,
        pembayaranList,
        pengeluaranList
      ),
    [activePeriodKey, pembayaranList, pengeluaranList]
  );

  const trendData = useMemo(
    () =>
      calculateCashflowTrend(
        activePeriodKey,
        pembayaranList,
        pengeluaranList,
        6,
        currentMonth
      ),
    [activePeriodKey, pembayaranList, pengeluaranList, currentMonth]
  );

  const maxTrendValue = useMemo(() => {
    const peak = Math.max(
      ...trendData.flatMap((d) => [d.pemasukan, d.pengeluaran]),
      0
    );
    return peak > 0 ? peak : 10000;
  }, [trendData]);

  const activeTrendPoint = useMemo(() => {
    const targetMonth = hoveredTrendMonth ?? (isAllMonths ? null : selectedMonth);
    if (targetMonth) {
      const found = trendData.find((p) => p.tahunBulan === targetMonth);
      if (found) return found;
    }
    return trendData[trendData.length - 1];
  }, [trendData, hoveredTrendMonth, isAllMonths, selectedMonth]);

  const maxWeeklyValue = useMemo(() => {
    const peak = Math.max(
      ...rekapBulanTerpilih.mingguList.flatMap((m) => [
        m.totalTarget,
        m.totalTerkumpul,
      ]),
      0
    );
    return peak > 0 ? peak : 10000;
  }, [rekapBulanTerpilih.mingguList]);

  const maxAllMonthsValue = useMemo(() => {
    if (!allMonthsKas) return 10000;
    const peak = Math.max(
      ...allMonthsKas.perBulan.flatMap((m) => [m.totalTarget, m.totalTerkumpul]),
      0
    );
    return peak > 0 ? peak : 10000;
  }, [allMonthsKas]);

  const donutSegments = useMemo<DonutSegment[]>(() => {
    if (donutMode === 'kategori') {
      return periodCashflow.pengeluaranPerKategori.map((item, idx) => ({
        label: item.kategori,
        value: item.jumlah,
        percent: item.persen,
        color: DONUT_COLORS[idx % DONUT_COLORS.length],
      }));
    }

    const totalArus = periodCashflow.pemasukanBulan + periodCashflow.pengeluaranBulan;
    if (totalArus === 0) return [];
    const masukPct = Math.round((periodCashflow.pemasukanBulan / totalArus) * 100);
    const keluarPct = 100 - masukPct;
    const list: DonutSegment[] = [];
    if (periodCashflow.pemasukanBulan > 0) {
      list.push({
        label: 'Pemasukan Iuran',
        value: periodCashflow.pemasukanBulan,
        percent: masukPct,
        color: '#10b981',
      });
    }
    if (periodCashflow.pengeluaranBulan > 0) {
      list.push({
        label: 'Pengeluaran Kas',
        value: periodCashflow.pengeluaranBulan,
        percent: keluarPct,
        color: '#f43f5e',
      });
    }
    return list;
  }, [donutMode, periodCashflow]);

  return (
    <div className="space-y-6">
      {/* Header & Filter Pilihan Per Bulan / Semua Bulan */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
            Ringkasan
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Pantau ringkasan kas, cashflow, diagram statistik, dan sinkronisasi database per bulan atau semua bulan.
          </p>
        </div>

        {/* Filter Periode: Semua Bulan + Pilih Bulan */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setIsAllMonths(true)}
            aria-pressed={isAllMonths}
            className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap ${
              isAllMonths
                ? 'bg-purple-700 dark:bg-purple-600 border-purple-700 dark:border-purple-600 text-white'
                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            Semua Bulan
          </button>

          <div
            className={`inline-flex items-center rounded-xl border p-1 transition-colors ${
              !isAllMonths
                ? 'border-purple-300 dark:border-purple-700 bg-purple-50/50 dark:bg-purple-950/30'
                : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70'
            }`}
          >
            <button
              type="button"
              onClick={() => handleSelectSpecificMonth(shiftMonth(selectedMonth, -1))}
              aria-label="Bulan sebelumnya"
              className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <label className="relative px-2.5 flex items-center gap-1.5 text-sm font-semibold text-slate-800 dark:text-slate-100 cursor-pointer whitespace-nowrap">
              <Calendar className="w-4 h-4 text-purple-700 dark:text-purple-400 shrink-0" />
              <span>{formatBulanTahun(selectedMonth)}</span>
              <input
                type="month"
                value={selectedMonth}
                onChange={(e) => {
                  if (e.target.value) handleSelectSpecificMonth(e.target.value);
                }}
                aria-label="Pilih bulan ringkasan kas dan cashflow"
                className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
              />
            </label>

            <button
              type="button"
              onClick={() => handleSelectSpecificMonth(shiftMonth(selectedMonth, 1))}
              aria-label="Bulan berikutnya"
              className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {(isAllMonths || selectedMonth !== currentMonth) && (
            <button
              type="button"
              onClick={() => handleSelectSpecificMonth(currentMonth)}
              className="min-h-[44px] px-3 py-2 rounded-xl border border-purple-200 dark:border-purple-800 bg-purple-50 dark:bg-purple-950/50 text-purple-700 dark:text-purple-300 text-xs font-semibold hover:bg-purple-100 dark:hover:bg-purple-900/60 transition-colors whitespace-nowrap"
            >
              Bulan Ini
            </button>
          )}
        </div>
      </section>

      {/* Bagian 1: Ringkasan Kas (sesuai filter bulan / semua bulan) */}
      <DashboardSummary
        isAdmin={isAdmin}
        namaKelas={namaKelas}
        namaBendahara={namaBendahara}
        rekapBulanIni={activeKasRecap}
        rekapMingguIni={rekapMingguIni}
        balanceKas={overallCashflow.balance}
        theme={theme}
        onToggleTheme={onToggleTheme}
        onRecalculate={onRecalculate}
        onJumpToUnpaid={onJumpToUnpaid}
        onJumpToCashflow={onJumpToCashflow}
      />

      {/* Bagian 2: Ringkasan Cashflow (sesuai filter bulan / semua bulan + saldo total) */}
      <section
        aria-label={`Ringkasan Cashflow ${periodeLabel}`}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden"
      >
        <div className="px-4 sm:px-6 py-4 border-b border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Wallet className="w-5 h-5 text-purple-700 dark:text-purple-400 shrink-0" />
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 tracking-tight">
                Ringkasan Cashflow {periodeLabel}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isAllMonths
                  ? 'Total keseluruhan pemasukan iuran & pengeluaran kas di semua bulan'
                  : 'Pemasukan berdasarkan tanggal bayar & pengeluaran kas pada bulan terpilih'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onJumpToCashflow}
            className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-purple-700 dark:text-purple-300 hover:bg-purple-50 dark:hover:bg-purple-950/40 flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <span>Kelola Cashflow</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200/80 dark:divide-slate-800">
          <div className="px-4 sm:px-6 py-4">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <ArrowDownLeft className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>Pemasukan ({periodeLabel})</span>
            </p>
            <p className="mt-1 text-xl sm:text-2xl font-bold text-emerald-700 dark:text-emerald-400 font-mono tabular-nums tracking-tight">
              {formatRupiah(periodCashflow.pemasukanBulan)}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {periodCashflow.jumlahTransaksiMasuk} transaksi iuran masuk
            </p>
          </div>

          <div className="px-4 sm:px-6 py-4">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <ArrowUpRight className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
              <span>Pengeluaran ({periodeLabel})</span>
            </p>
            <p className="mt-1 text-xl sm:text-2xl font-bold text-rose-700 dark:text-rose-400 font-mono tabular-nums tracking-tight">
              {formatRupiah(periodCashflow.pengeluaranBulan)}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {periodCashflow.jumlahTransaksiKeluar} catatan pengeluaran
            </p>
          </div>

          <div className="px-4 sm:px-6 py-4">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Arus Kas Bersih ({periodeLabel})
            </p>
            <p
              className={`mt-1 text-xl sm:text-2xl font-bold font-mono tabular-nums tracking-tight ${
                periodCashflow.arusKasBersih >= 0
                  ? 'text-slate-900 dark:text-slate-100'
                  : 'text-rose-700 dark:text-rose-400'
              }`}
            >
              {periodCashflow.arusKasBersih > 0 ? '+' : ''}
              {formatRupiah(periodCashflow.arusKasBersih)}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {periodCashflow.arusKasBersih > 0
                ? isAllMonths
                  ? 'Surplus akumulatif'
                  : 'Surplus bulan ini'
                : periodCashflow.arusKasBersih < 0
                ? isAllMonths
                  ? 'Defisit akumulatif'
                  : 'Defisit bulan ini'
                : 'Seimbang'}
            </p>
          </div>

          <div className="px-4 sm:px-6 py-4 bg-slate-50/70 dark:bg-slate-800/30">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Saldo / Balance Kas Total
            </p>
            <p
              className={`mt-1 text-xl sm:text-2xl font-bold font-mono tabular-nums tracking-tight ${
                overallCashflow.balance >= 0
                  ? 'text-teal-700 dark:text-teal-400'
                  : 'text-rose-700 dark:text-rose-400'
              }`}
            >
              {formatRupiah(overallCashflow.balance)}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              Akumulasi seluruh periode
            </p>
          </div>
        </div>
      </section>

      {/* Bagian 3: Diagram Chart (Tren Cashflow + Komposisi Donut) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Chart 1: Tren Cashflow */}
        <section className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-6 flex flex-col justify-between gap-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Diagram Tren Cashflow ({trendData.length} Bulan)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Klik batang bulan untuk membuka rincian bulan tersebut
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs text-slate-600 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" />
                Pemasukan
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-rose-500" />
                Pengeluaran
              </span>
            </div>
          </div>

          {/* Readout Detail Bulan Aktif / Disorot (tinggi tetap agar tidak pernah memicu layout shift / flicker saat hover) */}
          {activeTrendPoint && (
            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70 px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5 text-xs">
              <span className="font-semibold text-slate-800 dark:text-slate-200 truncate shrink-0">
                {activeTrendPoint.labelLengkap}
              </span>
              <div className="grid grid-cols-3 sm:flex sm:items-center gap-2 sm:gap-4 font-mono tabular-nums shrink-0">
                <span className="text-emerald-700 dark:text-emerald-400 font-semibold whitespace-nowrap">
                  Masuk: {formatRupiah(activeTrendPoint.pemasukan)}
                </span>
                <span className="text-rose-700 dark:text-rose-400 font-semibold whitespace-nowrap">
                  Keluar: {formatRupiah(activeTrendPoint.pengeluaran)}
                </span>
                <span className="text-slate-700 dark:text-slate-300 font-semibold whitespace-nowrap">
                  Bersih: {activeTrendPoint.bersih > 0 ? '+' : ''}
                  {formatRupiah(activeTrendPoint.bersih)}
                </span>
              </div>
            </div>
          )}

          {/* Batang Vertikal */}
          <div className="pt-2 overflow-x-auto">
            <div className="flex items-stretch gap-3 min-w-[320px]">
              {/* Sumbu Y */}
              <div className="hidden sm:flex flex-col justify-between text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500 pb-7 pr-1 text-right shrink-0 w-16">
                <span>{formatRupiahRingkas(maxTrendValue)}</span>
                <span>{formatRupiahRingkas(maxTrendValue / 2)}</span>
                <span>Rp 0</span>
              </div>

              {/* Area Grafik */}
              <div className="flex-1 min-w-0 relative">
                {/* Garis bantu horizontal */}
                <div
                  className="absolute inset-x-0 top-0 bottom-7 flex flex-col justify-between pointer-events-none"
                  aria-hidden="true"
                >
                  <div className="border-t border-dashed border-slate-200 dark:border-slate-800" />
                  <div className="border-t border-dashed border-slate-200 dark:border-slate-800" />
                  <div className="border-t border-slate-200 dark:border-slate-700" />
                </div>

                <div
                  className="relative grid gap-2 sm:gap-3"
                  style={{
                    gridTemplateColumns: `repeat(${trendData.length}, minmax(44px, 1fr))`,
                  }}
                  onMouseLeave={() => setHoveredTrendMonth(null)}
                >
                  {trendData.map((point) => {
                    const isSelected = !isAllMonths && point.tahunBulan === selectedMonth;
                    const isHovered = hoveredTrendMonth === point.tahunBulan;
                    const inHeight =
                      point.pemasukan > 0
                        ? Math.max(6, Math.round((point.pemasukan / maxTrendValue) * 100))
                        : 0;
                    const outHeight =
                      point.pengeluaran > 0
                        ? Math.max(6, Math.round((point.pengeluaran / maxTrendValue) * 100))
                        : 0;

                    return (
                      <button
                        key={point.tahunBulan}
                        type="button"
                        onClick={() => handleSelectSpecificMonth(point.tahunBulan)}
                        onMouseEnter={() => {
                          if (hoveredTrendMonth !== point.tahunBulan) {
                            setHoveredTrendMonth(point.tahunBulan);
                          }
                        }}
                        onFocus={() => setHoveredTrendMonth(point.tahunBulan)}
                        onBlur={() => setHoveredTrendMonth(null)}
                        className={`group flex flex-col items-center rounded-xl px-1 pt-1 pb-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-500 ${
                          isSelected
                            ? 'bg-purple-50/90 dark:bg-purple-950/40'
                            : isHovered
                              ? 'bg-slate-50 dark:bg-slate-800/50'
                              : ''
                        }`}
                      >
                        <div className="w-full h-40 flex items-end justify-center gap-1 sm:gap-1.5 px-0.5 pointer-events-none">
                          <div className="w-1/2 max-w-[18px] h-full flex items-end">
                            <div
                              style={{ height: `${inHeight}%` }}
                              className={`w-full rounded-t-md transition-colors ${
                                isSelected
                                  ? 'bg-emerald-600 dark:bg-emerald-400'
                                  : 'bg-emerald-500/80 dark:bg-emerald-500/75 group-hover:bg-emerald-600'
                              }`}
                            />
                          </div>
                          <div className="w-1/2 max-w-[18px] h-full flex items-end">
                            <div
                              style={{ height: `${outHeight}%` }}
                              className={`w-full rounded-t-md transition-colors ${
                                isSelected
                                  ? 'bg-rose-600 dark:bg-rose-400'
                                  : 'bg-rose-500/80 dark:bg-rose-500/75 group-hover:bg-rose-600'
                              }`}
                            />
                          </div>
                        </div>
                        <span
                          className={`mt-2 text-[11px] whitespace-nowrap pointer-events-none ${
                            isSelected
                              ? 'font-bold text-purple-700 dark:text-purple-300'
                              : 'font-medium text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {point.labelSingkat}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Chart 2: Diagram Donut Komposisi */}
        <section className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-6 flex flex-col justify-between gap-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Diagram Komposisi ({periodeLabel})
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {isAllMonths
                  ? 'Proporsi cashflow keseluruhan di semua bulan'
                  : 'Proporsi cashflow pada bulan terpilih'}
              </p>
            </div>

            <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-50 dark:bg-slate-800/70 text-xs">
              <button
                type="button"
                onClick={() => setDonutMode('arus')}
                className={`px-2.5 py-1.5 rounded-lg font-medium transition-colors whitespace-nowrap ${
                  donutMode === 'arus'
                    ? 'bg-white dark:bg-slate-900 text-purple-700 dark:text-purple-300 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                Masuk vs Keluar
              </button>
              <button
                type="button"
                onClick={() => setDonutMode('kategori')}
                className={`px-2.5 py-1.5 rounded-lg font-medium transition-colors whitespace-nowrap ${
                  donutMode === 'kategori'
                    ? 'bg-white dark:bg-slate-900 text-purple-700 dark:text-purple-300 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                Kategori Keluar
              </button>
            </div>
          </div>

          <div className="my-auto py-1">
            <DonutChart
              segments={donutSegments}
              centerLabel={donutMode === 'arus' ? 'Total Arus' : 'Total Keluar'}
              centerValue={
                donutMode === 'arus'
                  ? formatRupiahRingkas(
                      periodCashflow.pemasukanBulan + periodCashflow.pengeluaranBulan
                    )
                  : formatRupiahRingkas(periodCashflow.pengeluaranBulan)
              }
              emptyText={
                isAllMonths
                  ? 'Belum ada data transaksi tercatat.'
                  : 'Belum ada data transaksi pada bulan ini.'
              }
            />
          </div>
        </section>
      </div>

      {/* Chart 3: Diagram Iuran Mingguan (Per Bulan) ATAU Diagram Iuran per Bulan (Semua Bulan) */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              {isAllMonths
                ? 'Diagram Iuran per Bulan — Semua Bulan'
                : `Diagram Iuran Mingguan — ${periodeLabel}`}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {isAllMonths
                ? 'Perbandingan target dan realisasi iuran kas di setiap bulan (klik kartu untuk buka bulan)'
                : 'Perbandingan target iuran mingguan terhadap realisasi kas terkumpul'}
            </p>
          </div>
          <div className="flex items-center gap-4">
            <div className="hidden sm:flex items-center gap-3 text-xs text-slate-600 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-purple-600 dark:bg-purple-400" />
                Terkumpul
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-slate-200 dark:bg-slate-700" />
                Target
              </span>
            </div>
            <button
              type="button"
              onClick={onJumpToBulanan}
              className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <span>Detail Matriks</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {isAllMonths && allMonthsKas ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {allMonthsKas.perBulan.map((m) => {
              const pct =
                m.totalTarget > 0
                  ? Math.min(100, Math.round((m.totalTerkumpul / m.totalTarget) * 100))
                  : 0;
              const barWidth = Math.round((m.totalTerkumpul / maxAllMonthsValue) * 100);
              const targetWidth = Math.round((m.totalTarget / maxAllMonthsValue) * 100);

              return (
                <button
                  key={m.tahunBulan}
                  type="button"
                  onClick={() => handleSelectSpecificMonth(m.tahunBulan)}
                  className="text-left rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30 hover:border-purple-300 dark:hover:border-purple-700 hover:bg-purple-50/40 dark:hover:bg-purple-950/30 p-3.5 space-y-2 transition-colors"
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                      {m.labelLengkap}
                    </span>
                    <span className="text-[11px] font-mono tabular-nums font-semibold text-purple-700 dark:text-purple-300">
                      {pct}%
                    </span>
                  </div>

                  <div className="space-y-1.5 pt-1">
                    <div className="h-2.5 w-full rounded-full bg-slate-200/70 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-purple-600 dark:bg-purple-400 transition-all"
                        style={{ width: `${barWidth}%` }}
                      />
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800/70 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-slate-300 dark:bg-slate-600 transition-all"
                        style={{ width: `${targetWidth}%` }}
                      />
                    </div>
                  </div>

                  <div className="pt-1 text-xs font-mono tabular-nums">
                    <p className="font-semibold text-slate-900 dark:text-slate-100">
                      {formatRupiah(m.totalTerkumpul)}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Target {formatRupiah(m.totalTarget)}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {rekapBulanTerpilih.mingguList.map((m) => {
              const pct =
                m.totalTarget > 0
                  ? Math.min(100, Math.round((m.totalTerkumpul / m.totalTarget) * 100))
                  : 0;
              const barWidth = Math.round((m.totalTerkumpul / maxWeeklyValue) * 100);
              const targetWidth = Math.round((m.totalTarget / maxWeeklyValue) * 100);

              return (
                <div
                  key={m.mingguMulai}
                  className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30 p-3.5 space-y-2"
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                      Minggu {m.mingguKe}
                    </span>
                    <span className="text-[11px] font-mono tabular-nums font-semibold text-purple-700 dark:text-purple-300">
                      {pct}%
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {formatWeekRangeShort(m.mingguMulai)}
                  </p>

                  <div className="space-y-1.5 pt-1">
                    <div className="h-2.5 w-full rounded-full bg-slate-200/70 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-purple-600 dark:bg-purple-400 transition-all"
                        style={{ width: `${barWidth}%` }}
                      />
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800/70 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-slate-300 dark:bg-slate-600 transition-all"
                        style={{ width: `${targetWidth}%` }}
                      />
                    </div>
                  </div>

                  <div className="pt-1 text-xs font-mono tabular-nums">
                    <p className="font-semibold text-slate-900 dark:text-slate-100">
                      {formatRupiah(m.totalTerkumpul)}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Target {formatRupiah(m.totalTarget)}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Bagian 4: Panel Database Google Sheets */}
      <GoogleSheetsPanel
        isAdmin={isAdmin}
        userEmail={userEmail}
        isAuthenticated={isAuthenticated}
        isLoggingIn={isLoggingIn}
        isSyncing={isSyncing}
        googleSheet={googleSheet}
        onSignIn={onSignIn}
        onSignOut={onSignOut}
        onCreateSpreadsheet={onCreateSpreadsheet}
        onLinkExistingSpreadsheet={onLinkExistingSpreadsheet}
        onSyncToSheet={onSyncToSheet}
        onPullFromSheet={onPullFromSheet}
        onDisconnectSheet={onDisconnectSheet}
      />
    </div>
  );
}
