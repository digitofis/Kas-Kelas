import { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Printer,
  TrendingUp,
  TrendingDown,
  Minus,
  Info,
} from 'lucide-react';
import { RekapBulanan, Siswa } from '../types';
import {
  buildCsvContent,
  downloadTextFile,
  formatBulanTahun,
  formatRupiah,
  formatWeekRangeShort,
  getCurrentMonthString,
  shiftMonth,
} from '../utils/dateAndFormat';
import { paginateItems, PaginationBar } from './PaginationBar';

interface RekapBulananTabProps {
  selectedMonth: string;
  onChangeMonth: (month: string) => void;
  rekap: RekapBulanan;
  namaKelas: string;
  namaBendahara: string;
  onEditCell: (siswa: Siswa, mingguMulai: string) => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export function RekapBulananTab({
  selectedMonth,
  onChangeMonth,
  rekap,
  namaKelas,
  namaBendahara,
  onEditCell,
  onNotify,
}: RekapBulananTabProps) {
  const [page, setPage] = useState(1);
  const currentMonth = getCurrentMonthString();
  const isCurrentMonth = selectedMonth === currentMonth;

  const { pageItems: pagedMatriksSiswa, safePage } = useMemo(
    () => paginateItems(rekap.matriksSiswa, page),
    [rekap.matriksSiswa, page]
  );

  const maxChartVal = Math.max(
    1,
    ...rekap.mingguList.map((m) => Math.max(m.totalTarget, m.totalTerkumpul))
  );

  const handleExportCsv = () => {
    const weekHeaders = rekap.mingguList.map(
      (m) => `Minggu ${m.mingguKe} (${formatWeekRangeShort(m.mingguMulai)})`
    );
    const headers = ['No Absen', 'Nama Siswa', 'Kelas', ...weekHeaders, 'Total Dibayar', 'Total Tunggakan'];

    const rows = rekap.matriksSiswa.map((row) => [
      row.siswa.no_absen || '-',
      row.siswa.nama,
      row.siswa.kelas || '-',
      ...row.selMinggu.map((sel) => {
        if (!sel.aktifDiMingguIni) return 'Nonaktif';
        if (sel.lintasBulanKeLain) return `Dibayar bulan lain (${sel.jumlahBayarAsli})`;
        if (sel.jumlahMasukBulanIni > 0) return sel.jumlahMasukBulanIni;
        if (sel.kreditTerpakai > 0) return `Kredit ${sel.kreditTerpakai}`;
        return 0;
      }),
      row.totalDibayarBulanIni,
      row.totalTunggakanSiswa,
    ]);

    const footerRow = [
      '',
      'TOTAL PER MINGGU',
      '',
      ...rekap.mingguList.map((m) => m.totalTerkumpul),
      rekap.totalTerkumpul,
      rekap.totalTunggakan,
    ];

    const metaRows = [
      [],
      ['Rekap Bulanan', formatBulanTahun(rekap.tahunBulan)],
      ['Kelas', namaKelas],
      ['Total Target', rekap.totalTarget],
      ['Total Terkumpul', rekap.totalTerkumpul],
      ['Total Tunggakan', rekap.totalTunggakan],
    ];

    downloadTextFile(
      `rekap-bulanan-${rekap.tahunBulan}.csv`,
      buildCsvContent([headers, ...rows, footerRow, ...metaRows]),
      'text/csv;charset=utf-8;'
    );
    onNotify('success', `Rekap ${formatBulanTahun(rekap.tahunBulan)} berhasil diekspor ke CSV.`);
  };

  const handlePrint = () => {
    window.print();
  };

  const comp = rekap.perbandinganBulanLalu;

  return (
    <div className="space-y-5">
      {/* Header khusus saat dicetak (Print / PDF) */}
      <div className="hidden print-only mb-4 pb-3 border-b border-slate-300">
        <h1 className="text-xl font-bold text-slate-900">
          Laporan Rekap Bulanan Iuran Sekolah — {namaKelas}
        </h1>
        <p className="text-sm text-slate-600 mt-0.5">
          Periode: {formatBulanTahun(rekap.tahunBulan)} · Bendahara: {namaBendahara}
        </p>
      </div>

      {/* Pemilih Bulan + Ekspor & Cetak */}
      <div className="no-print bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center justify-between sm:justify-start gap-2 sm:gap-3">
          <button
            type="button"
            onClick={() => onChangeMonth(shiftMonth(selectedMonth, -1))}
            aria-label="Bulan sebelumnya"
            className="min-h-[44px] min-w-[44px] rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-center transition-colors shrink-0"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>

          <div className="text-center sm:text-left px-1">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Rekap Bulanan · {rekap.mingguList.length} minggu dalam bulan ini
            </p>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">
              {formatBulanTahun(selectedMonth)}
            </h2>
          </div>

          <button
            type="button"
            onClick={() => onChangeMonth(shiftMonth(selectedMonth, 1))}
            aria-label="Bulan berikutnya"
            className="min-h-[44px] min-w-[44px] rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-center transition-colors shrink-0"
          >
            <ChevronRight className="w-5 h-5" />
          </button>

          {!isCurrentMonth && (
            <button
              type="button"
              onClick={() => onChangeMonth(currentMonth)}
              className="hidden sm:inline-flex min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-teal-700 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/40 transition-colors whitespace-nowrap"
            >
              Bulan Ini
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!isCurrentMonth && (
            <button
              type="button"
              onClick={() => onChangeMonth(currentMonth)}
              className="sm:hidden min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-teal-700 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/40 transition-colors whitespace-nowrap"
            >
              Bulan Ini
            </button>
          )}
          <button
            type="button"
            onClick={handleExportCsv}
            className="flex-1 sm:flex-none min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            <span>Ekspor CSV</span>
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="flex-1 sm:flex-none min-h-[44px] px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <Printer className="w-4 h-4" />
            <span>Cetak / Simpan PDF</span>
          </button>
        </div>
      </div>

      {/* Ringkasan 4 Metrik Bulanan + Perbandingan Bulan Lalu */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden print-break-inside-avoid">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200/80 dark:divide-slate-800">
          <div className="p-4 sm:p-5">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Total Terkumpul
            </p>
            <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
              {formatRupiah(rekap.totalTerkumpul)}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {rekap.persentaseTerkumpul}% dari target bulan ini
            </p>
          </div>

          <div className="p-4 sm:p-5">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Total Target Bulanan
            </p>
            <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {formatRupiah(rekap.totalTarget)}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {rekap.mingguList.length} minggu (Senin–Minggu)
            </p>
          </div>

          <div className="p-4 sm:p-5">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Total Tunggakan
            </p>
            <p
              className={`mt-1 text-2xl font-bold font-mono tabular-nums ${
                rekap.totalTunggakan > 0
                  ? 'text-rose-700 dark:text-rose-400'
                  : 'text-emerald-700 dark:text-emerald-400'
              }`}
            >
              {formatRupiah(rekap.totalTunggakan)}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {rekap.jumlahSiswaMenunggak > 0
                ? `${rekap.jumlahSiswaMenunggak} siswa masih menunggak`
                : 'Tidak ada tunggakan bulan ini'}
            </p>
          </div>

          <div className="p-4 sm:p-5">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Vs {comp.bulanLaluLabel}
            </p>
            <div className="mt-1 flex items-center gap-1.5">
              {comp.arah === 'naik' ? (
                <TrendingUp className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              ) : comp.arah === 'turun' ? (
                <TrendingDown className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0" />
              ) : (
                <Minus className="w-5 h-5 text-slate-400 shrink-0" />
              )}
              <span
                className={`text-lg font-bold font-mono tabular-nums ${
                  comp.arah === 'naik'
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : comp.arah === 'turun'
                      ? 'text-rose-700 dark:text-rose-400'
                      : 'text-slate-700 dark:text-slate-300'
                }`}
              >
                {comp.selisih > 0 ? '+' : ''}
                {formatRupiah(comp.selisih)}
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {comp.persenPerubahan !== null
                ? `${comp.arah === 'naik' ? 'Naik' : comp.arah === 'turun' ? 'Turun' : 'Sama'} ${Math.abs(comp.persenPerubahan)}% (bulan lalu ${formatRupiah(comp.totalBulanLalu)})`
                : `Bulan lalu: ${formatRupiah(comp.totalBulanLalu)}`}
            </p>
          </div>
        </div>

        {/* Penjelasan Aturan Minggu Lintas Dua Bulan */}
        <div className="px-4 sm:px-5 py-3 border-t border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-400">
          <Info className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            <strong className="text-slate-800 dark:text-slate-200">Aturan lintas bulan:</strong>{' '}
            Minggu yang melewati batas dua bulan dihitung ke bulan tempat{' '}
            <strong className="text-slate-800 dark:text-slate-200">tanggal pembayaran</strong>{' '}
            jatuh.
            {rekap.pemasukanLintasBulanSebelumnya > 0 && (
              <span className="tabular-nums">
                {' '}
                Termasuk pemasukan lintas bulan sebelumnya sebesar{' '}
                <strong className="font-mono text-slate-900 dark:text-slate-100">
                  {formatRupiah(rekap.pemasukanLintasBulanSebelumnya)}
                </strong>
                .
              </span>
            )}
          </p>
        </div>
      </div>

      {/* Baris 2 Kolom: Grafik Batang Pemasukan Per Minggu + Ringkasan Tunggakan Terbanyak */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 print-break-inside-avoid">
        {/* Grafik Batang Sederhana */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Pemasukan Per Minggu
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Perbandingan kas terkumpul terhadap target tiap minggu
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs text-slate-600 dark:text-slate-400">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-teal-600 dark:bg-teal-500 inline-block" />
                Terkumpul
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-slate-200 dark:bg-slate-700 inline-block" />
                Target
              </span>
            </div>
          </div>

          <div className="flex-1 flex items-end justify-around gap-3 sm:gap-5 pt-4 pb-2 min-h-[210px]">
            {rekap.mingguList.map((m) => {
              const targetPct = Math.round((m.totalTarget / maxChartVal) * 100);
              const collectedPct = Math.min(
                100,
                Math.round((m.totalTerkumpul / maxChartVal) * 100)
              );

              return (
                <div
                  key={m.mingguMulai}
                  className="flex-1 flex flex-col items-center h-full justify-end min-w-[54px]"
                >
                  <span className="text-[11px] font-mono font-semibold text-slate-700 dark:text-slate-300 tabular-nums mb-1.5 text-center">
                    {formatRupiah(m.totalTerkumpul)}
                  </span>

                  <div className="w-full max-w-[56px] h-36 flex items-end justify-center gap-1.5">
                    {/* Batang Target */}
                    <div
                      title={`Target Minggu ke-${m.mingguKe}: ${formatRupiah(m.totalTarget)}`}
                      className="w-4 sm:w-5 rounded-t-md bg-slate-200 dark:bg-slate-700/80 transition-all duration-300"
                      style={{ height: `${Math.max(4, targetPct)}%` }}
                    />
                    {/* Batang Terkumpul */}
                    <div
                      title={`Terkumpul Minggu ke-${m.mingguKe}: ${formatRupiah(m.totalTerkumpul)}`}
                      className="w-4 sm:w-5 rounded-t-md bg-teal-600 dark:bg-teal-500 transition-all duration-300"
                      style={{ height: `${Math.max(m.totalTerkumpul > 0 ? 6 : 2, collectedPct)}%` }}
                    />
                  </div>

                  <div className="mt-2.5 text-center">
                    <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                      M{m.mingguKe}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {formatWeekRangeShort(m.mingguMulai)}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Ringkasan Siswa dengan Tunggakan Terbanyak */}
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden flex flex-col">
          <div className="px-4 sm:px-5 py-4 border-b border-slate-200/80 dark:border-slate-800">
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Tunggakan Terbanyak Bulan Ini
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Prioritas tindak lanjut bendahara kelas
            </p>
          </div>

          {rekap.topTunggakan.length === 0 ? (
            <div className="flex-1 px-5 py-10 flex flex-col items-center justify-center text-center">
              <p className="text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                Nihil tunggakan!
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Semua siswa aktif telah melunasi kewajiban bulan {formatBulanTahun(selectedMonth)}.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-200/80 dark:divide-slate-800 flex-1">
              {rekap.topTunggakan.map((item, idx) => (
                <div
                  key={item.siswa.id}
                  className="px-4 sm:px-5 py-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex items-center gap-3">
                    <span className="w-6 h-6 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-mono font-semibold text-slate-600 dark:text-slate-400 flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {item.siswa.nama}
                        {item.siswa.kelas && (
                          <span className="ml-2 font-mono text-xs font-normal text-slate-500 dark:text-slate-400">
                            {item.siswa.kelas}
                          </span>
                        )}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {item.jumlahMingguMenunggak} minggu belum lunas
                      </p>
                    </div>
                  </div>
                  <span className="font-mono text-sm font-bold text-rose-700 dark:text-rose-400 tabular-nums shrink-0">
                    {formatRupiah(item.totalTunggakan)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Tabel Matriks Bulanan (Siswa x Minggu ke-1 s.d. ke-4/5) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
        <div className="px-4 sm:px-5 py-4 border-b border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Matriks Iuran Per Siswa
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 no-print">
              Ketuk sel minggu mana saja untuk langsung mengedit pembayaran siswa tersebut.
            </p>
          </div>
          <div className="flex items-center gap-3 text-xs">
            <span className="font-semibold text-emerald-700 dark:text-emerald-400">Lunas</span>
            <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
            <span className="font-semibold text-amber-700 dark:text-amber-400">Sebagian</span>
            <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
            <span className="font-semibold text-rose-700 dark:text-rose-400">Belum</span>
          </div>
        </div>

        {rekap.matriksSiswa.length === 0 ? (
          <div className="px-5 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
            Belum ada data siswa untuk bulan {formatBulanTahun(selectedMonth)}.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[680px]">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 text-xs font-semibold text-slate-600 dark:text-slate-400">
                  <th className="py-3 px-4 sticky left-0 z-10 bg-slate-50 dark:bg-slate-950 min-w-[175px]">
                    Siswa
                  </th>
                  {rekap.mingguList.map((m) => (
                    <th key={m.mingguMulai} className="py-3 px-3 text-center whitespace-nowrap">
                      <div>Minggu {m.mingguKe}</div>
                      <div className="text-[11px] font-normal text-slate-500 dark:text-slate-400">
                        {formatWeekRangeShort(m.mingguMulai)}
                        {m.lintasBulan ? ' *' : ''}
                      </div>
                    </th>
                  ))}
                  <th className="py-3 px-4 text-right whitespace-nowrap">Total Siswa</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800 text-xs sm:text-sm">
                {pagedMatriksSiswa.map((row) => (
                  <tr
                    key={row.siswa.id}
                    className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
                  >
                    <td className="py-3 px-4 sticky left-0 z-10 bg-white dark:bg-slate-900 border-r border-slate-100 dark:border-slate-800/80">
                      <div className="font-semibold text-slate-900 dark:text-slate-100 truncate max-w-[190px]">
                        {row.siswa.no_absen ? `${row.siswa.no_absen}. ` : ''}
                        {row.siswa.nama}
                        {row.siswa.kelas && (
                          <span className="ml-1.5 font-mono text-[11px] font-normal text-slate-500 dark:text-slate-400">
                            {row.siswa.kelas}
                          </span>
                        )}
                      </div>
                      {row.totalTunggakanSiswa > 0 ? (
                        <div className="text-[11px] text-rose-700 dark:text-rose-400 tabular-nums">
                          Tunggakan {formatRupiah(row.totalTunggakanSiswa)}
                        </div>
                      ) : row.saldoKreditSaatIni > 0 ? (
                        <div className="text-[11px] text-teal-700 dark:text-teal-400 tabular-nums">
                          Saldo kredit {formatRupiah(row.saldoKreditSaatIni)}
                        </div>
                      ) : (
                        <div className="text-[11px] text-emerald-700 dark:text-emerald-400">
                          Lunas bulan ini
                        </div>
                      )}
                    </td>

                    {row.selMinggu.map((sel) => {
                      if (!sel.aktifDiMingguIni) {
                        return (
                          <td
                            key={sel.mingguMulai}
                            className="py-2.5 px-2 text-center text-xs text-slate-400 dark:text-slate-600"
                          >
                            Nonaktif
                          </td>
                        );
                      }

                      const cellTone =
                        sel.statusEfektif === 'lunas'
                          ? 'text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40'
                          : sel.statusEfektif === 'sebagian'
                            ? 'text-amber-700 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/40'
                            : 'text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40';

                      return (
                        <td key={sel.mingguMulai} className="p-1.5 text-center">
                          <button
                            type="button"
                            onClick={() => onEditCell(row.siswa, sel.mingguMulai)}
                            title={
                              sel.lintasBulanKeLain
                                ? `Dibayar tgl ${sel.tanggalBayar} (masuk rekap bulan lain)`
                                : `Klik untuk edit iuran ${row.siswa.nama}`
                            }
                            className={`w-full min-h-[44px] px-2 py-1.5 rounded-xl flex flex-col items-center justify-center transition-colors ${cellTone}`}
                          >
                            <span className="font-mono text-xs font-semibold tabular-nums whitespace-nowrap">
                              {sel.lintasBulanKeLain
                                ? 'Bln Lain'
                                : sel.jumlahMasukBulanIni > 0
                                  ? formatRupiah(sel.jumlahMasukBulanIni)
                                  : sel.kreditTerpakai > 0
                                    ? 'Kredit'
                                    : 'Rp 0'}
                            </span>
                            <span className="text-[10px] font-medium opacity-90">
                              {sel.statusEfektif === 'lunas'
                                ? 'Lunas'
                                : sel.statusEfektif === 'sebagian'
                                  ? 'Sebagian'
                                  : 'Belum'}
                            </span>
                          </button>
                        </td>
                      );
                    })}

                    <td className="py-3 px-4 text-right font-mono font-bold text-slate-900 dark:text-slate-100 tabular-nums whitespace-nowrap">
                      {formatRupiah(row.totalDibayarBulanIni)}
                    </td>
                  </tr>
                ))}
              </tbody>

              <tfoot>
                <tr className="border-t-2 border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/70 font-bold text-xs sm:text-sm">
                  <td className="py-3.5 px-4 sticky left-0 z-10 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
                    Total Per Minggu
                  </td>
                  {rekap.mingguList.map((m) => (
                    <td
                      key={m.mingguMulai}
                      className="py-3.5 px-3 text-center font-mono tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap"
                    >
                      {formatRupiah(m.totalTerkumpul)}
                    </td>
                  ))}
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums text-teal-700 dark:text-teal-400 whitespace-nowrap">
                    {formatRupiah(rekap.totalTerkumpul)}
                  </td>
                </tr>
              </tfoot>
            </table>
            <PaginationBar
              currentPage={safePage}
              totalItems={rekap.matriksSiswa.length}
              onPageChange={setPage}
              itemLabel="siswa"
            />
          </div>
        )}
      </div>
    </div>
  );
}
