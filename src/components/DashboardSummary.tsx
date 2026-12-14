import { Moon, Sun, RefreshCw, ArrowRight } from 'lucide-react';
import { RekapBulanan, RekapMingguan } from '../types';
import { formatBulanTahun, formatRupiah, formatWeekRangeShort } from '../utils/dateAndFormat';

interface DashboardSummaryProps {
  isAdmin?: boolean;
  namaKelas: string;
  namaBendahara: string;
  rekapBulanIni: RekapBulanan;
  rekapMingguIni: RekapMingguan;
  balanceKas: number;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onRecalculate: () => void;
  onJumpToUnpaid: () => void;
  onJumpToCashflow: () => void;
}

export function DashboardSummary({
  isAdmin = false,
  namaKelas,
  namaBendahara,
  rekapBulanIni,
  rekapMingguIni,
  balanceKas,
  theme,
  onToggleTheme,
  onRecalculate,
  onJumpToUnpaid,
  onJumpToCashflow,
}: DashboardSummaryProps) {
  const jumlahBelumMingguIni = rekapMingguIni.daftarBelumBayar.length;
  const isAllMonths = rekapBulanIni.tahunBulan === 'semua';
  const bulanLabel = isAllMonths
    ? 'Semua Bulan'
    : formatBulanTahun(rekapBulanIni.tahunBulan);

  return (
    <section
      aria-label={`Ringkasan Kas ${bulanLabel}`}
      className="no-print bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden"
    >
      {/* Header strip ringkas */}
      <div className="px-4 sm:px-6 py-4 border-b border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-medium text-slate-700 dark:text-slate-300">{namaKelas}</span>
            <span aria-hidden="true">·</span>
            <span>{isAdmin ? 'Administration' : namaBendahara}</span>
            <span aria-hidden="true">·</span>
            <span>Iuran {formatRupiah(rekapMingguIni.nominalIuran)}/minggu</span>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={onJumpToCashflow}
              className={`font-mono font-semibold tabular-nums hover:underline ${
                balanceKas >= 0
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-rose-700 dark:text-rose-400'
              }`}
            >
              Balance {formatRupiah(balanceKas)}
            </button>
          </div>
          <h2 className="mt-0.5 text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
            Ringkasan Kas {bulanLabel}
          </h2>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onRecalculate}
            title="Hitung ulang seluruh rekap"
            className="min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Hitung Ulang Rekap</span>
            <span className="sm:hidden">Segarkan</span>
          </button>
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
            title={theme === 'dark' ? 'Mode Terang' : 'Mode Gelap'}
            className="min-h-[40px] min-w-[40px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            <span className="hidden md:inline">{theme === 'dark' ? 'Terang' : 'Gelap'}</span>
          </button>
        </div>
      </div>

      {/* 3 Metrik utama: Terkumpul · Tunggakan · Belum Bayar Minggu Ini */}
      <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-200/80 dark:divide-slate-800">
        <div className="px-4 sm:px-6 py-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Terkumpul ({bulanLabel})
          </p>
          <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-slate-100 font-mono tabular-nums tracking-tight">
            {formatRupiah(rekapBulanIni.totalTerkumpul)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            Target {formatRupiah(rekapBulanIni.totalTarget)} · {rekapBulanIni.persentaseTerkumpul}% tercapai
          </p>
        </div>

        <div className="px-4 sm:px-6 py-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Total Tunggakan ({bulanLabel})
          </p>
          <p
            className={`mt-1 text-2xl font-bold font-mono tabular-nums tracking-tight ${
              rekapBulanIni.totalTunggakan > 0
                ? 'text-rose-700 dark:text-rose-400'
                : 'text-emerald-700 dark:text-emerald-400'
            }`}
          >
            {formatRupiah(rekapBulanIni.totalTunggakan)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {rekapBulanIni.totalTunggakan === 0
              ? isAllMonths
                ? 'Semua kewajiban kas sudah lunas'
                : 'Semua kewajiban bulan ini lunas'
              : `${rekapBulanIni.jumlahSiswaMenunggak} siswa masih memiliki sisa iuran`}
          </p>
        </div>

        <div className="px-4 sm:px-6 py-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Belum Lunas Minggu Ini ({formatWeekRangeShort(rekapMingguIni.mingguMulai)})
            </p>
            <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-slate-100 font-mono tabular-nums tracking-tight">
              {jumlahBelumMingguIni}{' '}
              <span className="text-sm font-sans font-normal text-slate-500 dark:text-slate-400">
                dari {rekapMingguIni.jumlahSiswaAktif} siswa
              </span>
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {rekapMingguIni.jumlahLunas} lunas · {rekapMingguIni.jumlahSebagian} sebagian ·{' '}
              {rekapMingguIni.jumlahBelum} belum
            </p>
          </div>

          {jumlahBelumMingguIni > 0 && (
            <button
              type="button"
              onClick={onJumpToUnpaid}
              aria-label="Lihat siswa belum bayar minggu ini"
              className="min-h-[44px] min-w-[44px] rounded-xl border border-slate-200 dark:border-slate-700 text-teal-700 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/50 flex items-center justify-center transition-colors shrink-0"
            >
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
