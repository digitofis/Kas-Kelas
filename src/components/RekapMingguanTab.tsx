import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  Check,
  Download,
  PencilLine,
  MessageSquareText,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { RekapMingguan, RincianSiswaMingguan } from '../types';
import {
  addWeeks,
  buildCsvContent,
  downloadTextFile,
  formatRupiah,
  formatStatusPembayaran,
  formatTanggalSingkat,
  formatWeekRange,
  getMondayOfDate,
  getStatusTextClass,
  getTodayString,
} from '../utils/dateAndFormat';
import { buildWhatsAppReminderText } from '../utils/calculations';
import { paginateItems, PaginationBar } from './PaginationBar';

interface RekapMingguanTabProps {
  selectedMonday: string;
  onChangeMonday: (monday: string) => void;
  rekap: RekapMingguan;
  namaKelas: string;
  namaBendahara: string;
  onEditStudentWeek: (item: RincianSiswaMingguan) => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export function RekapMingguanTab({
  selectedMonday,
  onChangeMonday,
  rekap,
  namaKelas,
  namaBendahara,
  onEditStudentWeek,
  onNotify,
}: RekapMingguanTabProps) {
  const [copied, setCopied] = useState(false);
  const [showPreviewWa, setShowPreviewWa] = useState(false);
  const [unpaidPage, setUnpaidPage] = useState(1);
  const [rincianPage, setRincianPage] = useState(1);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const currentMonday = getMondayOfDate(getTodayString());
  const isCurrentWeek = selectedMonday === currentMonday;
  const waText = useMemo(
    () => buildWhatsAppReminderText(rekap, namaKelas, namaBendahara),
    [rekap, namaKelas, namaBendahara]
  );

  const { pageItems: pagedBelumBayar, safePage: safeUnpaidPage } = useMemo(
    () => paginateItems(rekap.daftarBelumBayar, unpaidPage),
    [rekap.daftarBelumBayar, unpaidPage]
  );

  const { pageItems: pagedRincian, safePage: safeRincianPage } = useMemo(
    () => paginateItems(rekap.rincian, rincianPage),
    [rekap.rincian, rincianPage]
  );

  const handleCopyWhatsApp = async () => {
    try {
      await navigator.clipboard.writeText(waText);
      setCopied(true);
      onNotify('success', 'Pesan pengingat WhatsApp berhasil disalin.');
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setShowPreviewWa(true);
      onNotify('info', 'Silakan salin teks pengingat secara manual dari kotak pratinjau.');
    }
  };

  const handleExportCsv = () => {
    const headers = [
      'No Absen',
      'Nama Siswa',
      'Kelas',
      'Status',
      'Nominal Wajib',
      'Dibayar Langsung',
      'Kredit Terpakai',
      'Sisa Tunggakan',
      'Tanggal Bayar',
      'Catatan',
    ];

    const rows = rekap.rincian.map((item) => [
      item.siswa.no_absen || '-',
      item.siswa.nama,
      item.siswa.kelas || '-',
      formatStatusPembayaran(item.statusEfektif),
      item.nominalWajib,
      item.jumlahBayarLangsung,
      item.kreditTerpakai,
      item.sisaTunggakan,
      item.pembayaran?.tanggal_bayar || '-',
      item.pembayaran?.catatan || '',
    ]);

    const summaryRows = [
      [],
      ['Ringkasan Mingguan', formatWeekRange(rekap.mingguMulai)],
      ['Total Target', rekap.totalTarget],
      ['Total Terkumpul', rekap.totalTerkumpul],
      ['Total Tunggakan', rekap.totalTunggakan],
      ['Siswa Lunas', rekap.jumlahLunas],
      ['Siswa Sebagian', rekap.jumlahSebagian],
      ['Siswa Belum Bayar', rekap.jumlahBelum],
    ];

    downloadTextFile(
      `rekap-mingguan-${rekap.mingguMulai}.csv`,
      buildCsvContent([headers, ...rows, ...summaryRows]),
      'text/csv;charset=utf-8;'
    );
    onNotify('success', 'Rekap mingguan berhasil diekspor ke CSV.');
  };

  return (
    <div className="space-y-5">
      {/* Navigasi Minggu & Ekspor */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center justify-between sm:justify-start gap-2 sm:gap-3">
          <button
            type="button"
            onClick={() => onChangeMonday(addWeeks(selectedMonday, -1))}
            aria-label="Minggu sebelumnya"
            className="min-h-[44px] min-w-[44px] rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-center transition-colors shrink-0"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>

          <div className="text-center sm:text-left px-1">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Rekap Mingguan · {rekap.jumlahSiswaAktif} siswa aktif × {formatRupiah(rekap.nominalIuran)}
            </p>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">
              {formatWeekRange(rekap.mingguMulai)}
            </h2>
          </div>

          <button
            type="button"
            onClick={() => onChangeMonday(addWeeks(selectedMonday, 1))}
            aria-label="Minggu berikutnya"
            className="min-h-[44px] min-w-[44px] rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-center transition-colors shrink-0"
          >
            <ChevronRight className="w-5 h-5" />
          </button>

          {!isCurrentWeek && (
            <button
              type="button"
              onClick={() => onChangeMonday(currentMonday)}
              className="hidden sm:inline-flex min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-teal-700 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/40 transition-colors whitespace-nowrap"
            >
              Minggu Ini
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!isCurrentWeek && (
            <button
              type="button"
              onClick={() => onChangeMonday(currentMonday)}
              className="sm:hidden min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-teal-700 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/40 transition-colors whitespace-nowrap"
            >
              Minggu Ini
            </button>
          )}
          <button
            type="button"
            onClick={handleCopyWhatsApp}
            className="flex-1 sm:flex-none min-h-[44px] px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
          >
            {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            <span>{copied ? 'Tersalin!' : 'Salin Pengingat WA'}</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            <span>Ekspor CSV</span>
          </button>
        </div>
      </div>

      {/* Ringkasan Angka Mingguan + Progress Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200/80 dark:divide-slate-800">
          <div className="p-4 sm:p-5">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Total Terkumpul
            </p>
            <p className="mt-1 text-xl sm:text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
              {formatRupiah(rekap.totalTerkumpul)}
            </p>
          </div>
          <div className="p-4 sm:p-5">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Target Minggu Ini
            </p>
            <p className="mt-1 text-xl sm:text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {formatRupiah(rekap.totalTarget)}
            </p>
          </div>
          <div className="p-4 sm:p-5">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Total Tunggakan
            </p>
            <p
              className={`mt-1 text-xl sm:text-2xl font-bold font-mono tabular-nums ${
                rekap.totalTunggakan > 0
                  ? 'text-rose-700 dark:text-rose-400'
                  : 'text-emerald-700 dark:text-emerald-400'
              }`}
            >
              {formatRupiah(rekap.totalTunggakan)}
            </p>
          </div>
          <div className="p-4 sm:p-5">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Status Siswa Aktif
            </p>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold tabular-nums">
              <span className="text-emerald-700 dark:text-emerald-400">
                {rekap.jumlahLunas} Lunas
              </span>
              <span className="text-amber-700 dark:text-amber-400">
                {rekap.jumlahSebagian} Sebagian
              </span>
              <span className="text-rose-700 dark:text-rose-400">
                {rekap.jumlahBelum} Belum
              </span>
            </div>
          </div>
        </div>

        <div className="px-4 sm:px-5 py-4 border-t border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/50">
          <div className="flex items-center justify-between text-xs mb-2">
            <span className="font-medium text-slate-700 dark:text-slate-300">
              Persentase Pembayaran Minggu Ini
            </span>
            <span className="font-mono font-bold text-slate-900 dark:text-slate-100 tabular-nums">
              {rekap.persentaseTerkumpul}% ({rekap.jumlahLunas}/{rekap.jumlahSiswaAktif} siswa lunas)
            </span>
          </div>
          <div className="h-2.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-teal-600 dark:bg-teal-500 transition-all duration-300"
              style={{ width: `${rekap.persentaseTerkumpul}%` }}
            />
          </div>
        </div>
      </div>

      {/* Daftar Siswa Belum Bayar + Template Pengingat WhatsApp */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
        <div className="px-4 sm:px-5 py-4 border-b border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Daftar Siswa Belum Lunas ({rekap.daftarBelumBayar.length})
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Siap disalin dan dibagikan ke grup WhatsApp kelas atau orang tua.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowPreviewWa((v) => !v)}
            className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <MessageSquareText className="w-4 h-4" />
            <span>Pratinjau Pesan WA</span>
            {showPreviewWa ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
          </button>
        </div>

        {showPreviewWa && (
          <div className="px-4 sm:px-5 py-4 border-b border-slate-200/80 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60">
            <pre className="whitespace-pre-wrap font-sans text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
              {waText}
            </pre>
            <div className="mt-3">
              <button
                type="button"
                onClick={handleCopyWhatsApp}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
              >
                {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                <span>{copied ? 'Pesan Tersalin' : 'Salin Teks Pengingat'}</span>
              </button>
            </div>
          </div>
        )}

        {rekap.daftarBelumBayar.length === 0 ? (
          <div className="px-5 py-8 text-center">
            <p className="text-sm font-semibold text-emerald-700 dark:text-emerald-400">
              Semua siswa aktif minggu ini sudah lunas!
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Tidak ada sisa tunggakan untuk periode {formatWeekRange(rekap.mingguMulai)}.
            </p>
          </div>
        ) : (
          <>
            <div className="divide-y divide-slate-200/80 dark:divide-slate-800">
              {pagedBelumBayar.map((item) => (
              <div
                key={item.siswa.id}
                className="px-4 sm:px-5 py-3 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {item.siswa.no_absen ? `${item.siswa.no_absen}. ` : ''}
                    {item.siswa.nama}
                    {item.siswa.kelas && (
                      <span className="ml-2 font-mono text-xs font-medium text-slate-500 dark:text-slate-400">
                        {item.siswa.kelas}
                      </span>
                    )}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    <span
                      className={
                        item.statusEfektif === 'sebagian'
                          ? 'font-semibold text-amber-700 dark:text-amber-400'
                          : 'font-semibold text-rose-700 dark:text-rose-400'
                      }
                    >
                      {item.statusEfektif === 'sebagian' ? 'Sebagian' : 'Belum Bayar'}
                    </span>
                    <span aria-hidden="true"> · </span>
                    <span>Sisa {formatRupiah(item.sisaTunggakan)}</span>
                    {item.totalEfektif > 0 && (
                      <span> (sudah masuk {formatRupiah(item.totalEfektif)})</span>
                    )}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => onEditStudentWeek(item)}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-teal-700 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/40 transition-colors whitespace-nowrap shrink-0"
                >
                  Catat Bayar
                </button>
              </div>
            ))}
            </div>
            <PaginationBar
              currentPage={safeUnpaidPage}
              totalItems={rekap.daftarBelumBayar.length}
              onPageChange={setUnpaidPage}
              itemLabel="siswa belum lunas"
            />
          </>
        )}
      </div>

      {/* Tabel Rincian Per Siswa */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
        <div className="px-4 sm:px-5 py-4 border-b border-slate-200/80 dark:border-slate-800">
          <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
            Rincian Per Siswa
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Klik tombol Edit untuk mengoreksi atau menghapus pembayaran; rekap langsung diperbarui.
          </p>
        </div>

        {rekap.rincian.length === 0 ? (
          <div className="px-5 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
            Belum ada data siswa pada minggu ini.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 text-xs font-semibold text-slate-600 dark:text-slate-400">
                  <th className="py-3 px-4">Siswa</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3 text-right">Dibayar</th>
                  <th className="py-3 px-3 text-right">Sisa</th>
                  <th className="py-3 px-3 hidden md:table-cell">Tgl Bayar</th>
                  <th className="py-3 px-4 text-right">Koreksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800 text-sm">
                {pagedRincian.map((item) => {
                  return (
                    <tr
                      key={item.siswa.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900 dark:text-slate-100">
                          {item.siswa.no_absen ? `${item.siswa.no_absen}. ` : ''}
                          {item.siswa.nama}
                          {item.siswa.kelas && (
                            <span className="ml-2 font-mono text-xs font-normal text-slate-500 dark:text-slate-400">
                              {item.siswa.kelas}
                            </span>
                          )}
                        </div>
                        {item.kreditTerpakai > 0 && (
                          <div className="text-xs text-teal-700 dark:text-teal-400 tabular-nums">
                            Termasuk kredit {formatRupiah(item.kreditTerpakai)}
                          </div>
                        )}
                      </td>
                      <td
                        className={`py-3 px-3 text-xs font-semibold whitespace-nowrap ${getStatusTextClass(item.statusEfektif)}`}
                      >
                        {formatStatusPembayaran(item.statusEfektif)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-xs sm:text-sm tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {formatRupiah(item.jumlahBayarLangsung)}
                      </td>
                      <td
                        className={`py-3 px-3 text-right font-mono text-xs sm:text-sm tabular-nums whitespace-nowrap ${
                          item.sisaTunggakan > 0
                            ? 'text-rose-700 dark:text-rose-400 font-semibold'
                            : 'text-slate-400 dark:text-slate-500'
                        }`}
                      >
                        {formatRupiah(item.sisaTunggakan)}
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-500 dark:text-slate-400 hidden md:table-cell whitespace-nowrap">
                        {item.pembayaran?.tanggal_bayar
                          ? formatTanggalSingkat(item.pembayaran.tanggal_bayar)
                          : '—'}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => onEditStudentWeek(item)}
                          className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1 transition-colors whitespace-nowrap"
                        >
                          <PencilLine className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <PaginationBar
              currentPage={safeRincianPage}
              totalItems={rekap.rincian.length}
              onPageChange={setRincianPage}
              itemLabel="siswa"
            />
          </div>
        )}
      </div>
    </div>
  );
}
