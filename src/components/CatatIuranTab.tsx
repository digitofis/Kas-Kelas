import { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Check,
  CheckCheck,
  Search,
  PencilLine,
  Users,
} from 'lucide-react';
import { RekapMingguan, RincianSiswaMingguan, StatusPembayaran } from '../types';
import {
  addWeeks,
  formatRupiah,
  formatStatusPembayaran,
  formatTanggalSingkat,
  formatWeekRange,
  getMondayOfDate,
  getStatusTextClass,
  getTodayString,
} from '../utils/dateAndFormat';
import { paginateItems, PaginationBar } from './PaginationBar';

interface CatatIuranTabProps {
  selectedMonday: string;
  onChangeMonday: (monday: string) => void;
  rekap: RekapMingguan;
  statusFilter: 'semua' | StatusPembayaran;
  onChangeStatusFilter: (filter: 'semua' | StatusPembayaran) => void;
  onQuickMarkPaid: (item: RincianSiswaMingguan) => void;
  onMarkAllPaid: () => void;
  onOpenDetailModal: (item: RincianSiswaMingguan) => void;
  onGoToSiswaTab: () => void;
}

export function CatatIuranTab({
  selectedMonday,
  onChangeMonday,
  rekap,
  statusFilter,
  onChangeStatusFilter,
  onQuickMarkPaid,
  onMarkAllPaid,
  onOpenDetailModal,
  onGoToSiswaTab,
}: CatatIuranTabProps) {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const currentMonday = getMondayOfDate(getTodayString());
  const isCurrentWeek = selectedMonday === currentMonday;

  const filteredList = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rekap.rincian.filter((item) => {
      if (statusFilter !== 'semua' && item.statusEfektif !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.siswa.nama.toLowerCase().includes(q) ||
        (item.siswa.kelas || '').toLowerCase().includes(q) ||
        item.siswa.no_absen.toLowerCase().includes(q)
      );
    });
  }, [rekap.rincian, search, statusFilter]);

  const { pageItems: pagedList, safePage } = useMemo(
    () => paginateItems(filteredList, page),
    [filteredList, page]
  );

  const unpaidActiveCount = rekap.daftarBelumBayar.length;

  return (
    <div className="space-y-5">
      {/* Pemilih Minggu (Senin–Minggu) + Aksi Cepat */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center justify-between sm:justify-start gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => onChangeMonday(addWeeks(selectedMonday, -1))}
              aria-label="Minggu sebelumnya"
              className="min-h-[44px] min-w-[44px] rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-center transition-colors shrink-0"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>

            <div className="text-center sm:text-left min-w-0 px-1">
              <div className="flex items-center justify-center sm:justify-start gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span>Periode Senin – Minggu</span>
                {isCurrentWeek && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-teal-700 dark:text-teal-400">
                      Minggu Berjalan
                    </span>
                  </>
                )}
              </div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 truncate">
                {formatWeekRange(selectedMonday)}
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

          <div className="flex flex-wrap items-center gap-2.5">
            {!isCurrentWeek && (
              <button
                type="button"
                onClick={() => onChangeMonday(currentMonday)}
                className="sm:hidden min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-teal-700 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/40 transition-colors whitespace-nowrap"
              >
                Ke Minggu Ini
              </button>
            )}
            <button
              type="button"
              onClick={onMarkAllPaid}
              disabled={unpaidActiveCount === 0}
              className="flex-1 sm:flex-none min-h-[44px] px-4 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-45 disabled:cursor-not-allowed text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
            >
              <CheckCheck className="w-4 h-4 shrink-0" />
              <span>Tandai Semua Lunas</span>
            </button>
          </div>
        </div>

        {/* Ringkasan singkat progress minggu terpilih */}
        <div className="mt-4 pt-4 border-t border-slate-200/80 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-400 tabular-nums">
            <span>
              Nominal:{' '}
              <strong className="font-mono text-slate-900 dark:text-slate-100">
                {formatRupiah(rekap.nominalIuran)}
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Terkumpul:{' '}
              <strong className="font-mono text-slate-900 dark:text-slate-100">
                {formatRupiah(rekap.totalTerkumpul)}
              </strong>{' '}
              / {formatRupiah(rekap.totalTarget)}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Tunggakan:{' '}
              <strong
                className={`font-mono ${
                  rekap.totalTunggakan > 0
                    ? 'text-rose-700 dark:text-rose-400'
                    : 'text-emerald-700 dark:text-emerald-400'
                }`}
              >
                {formatRupiah(rekap.totalTunggakan)}
              </strong>
            </span>
          </div>

          <div className="flex items-center gap-2.5 sm:w-52">
            <div className="flex-1 h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-emerald-600 dark:bg-emerald-500 transition-all duration-200"
                style={{ width: `${rekap.persentaseTerkumpul}%` }}
              />
            </div>
            <span className="text-xs font-mono font-semibold text-slate-700 dark:text-slate-300 tabular-nums w-9 text-right">
              {rekap.persentaseTerkumpul}%
            </span>
          </div>
        </div>
      </div>

      {/* Filter & Cari Siswa */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
          {(
            [
              { id: 'semua', label: `Semua (${rekap.rincian.length})` },
              { id: 'belum', label: `Belum (${rekap.jumlahBelum})` },
              { id: 'sebagian', label: `Sebagian (${rekap.jumlahSebagian})` },
              { id: 'lunas', label: `Lunas (${rekap.jumlahLunas})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                onChangeStatusFilter(tab.id);
                setPage(1);
              }}
              className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                statusFilter === tab.id
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative sm:w-64">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Cari nama, kelas, atau absen..."
            className="w-full min-h-[44px] pl-10 pr-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600"
          />
        </div>
      </div>

      {/* Daftar Siswa untuk Pencatatan */}
      {rekap.rincian.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl px-6 py-12 text-center">
          <Users className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto mb-3" />
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Belum ada siswa aktif untuk minggu ini
          </h3>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            Tambahkan data siswa terlebih dahulu agar bendahara bisa mencatat iuran mingguan.
          </p>
          <button
            type="button"
            onClick={onGoToSiswaTab}
            className="mt-5 min-h-[44px] px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold transition-colors"
          >
            Tambah Siswa Pertama
          </button>
        </div>
      ) : filteredList.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl px-6 py-10 text-center">
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Tidak ada siswa yang sesuai dengan filter atau pencarian.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearch('');
              onChangeStatusFilter('semua');
            }}
            className="mt-3 text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline"
          >
            Tampilkan semua siswa
          </button>
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
          <div className="divide-y divide-slate-200/80 dark:divide-slate-800">
            {pagedList.map((item) => {
            return (
              <div
                key={item.siswa.id}
                className="px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
              >
                {/* Kiri: Nomor Absen + Nama + Metadata Status Tanpa Pill */}
                <div className="min-w-0 flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-mono text-xs font-semibold flex items-center justify-center shrink-0 tabular-nums mt-0.5">
                    {item.siswa.no_absen || '—'}
                  </div>

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                      <p className="text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {item.siswa.nama}
                      </p>
                      {item.siswa.kelas && (
                        <>
                          <span className="text-xs font-mono font-medium text-slate-600 dark:text-slate-300">
                            {item.siswa.kelas}
                          </span>
                          <span aria-hidden="true" className="text-xs text-slate-300 dark:text-slate-600">
                            ·
                          </span>
                        </>
                      )}
                      <span className={`text-xs font-semibold ${getStatusTextClass(item.statusEfektif)}`}>
                        {formatStatusPembayaran(item.statusEfektif)}
                      </span>
                    </div>

                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {item.jumlahBayarLangsung > 0 ? (
                        <span>
                          Dibayar{' '}
                          <strong className="font-mono text-slate-700 dark:text-slate-300">
                            {formatRupiah(item.jumlahBayarLangsung)}
                          </strong>
                        </span>
                      ) : item.kreditTerpakai > 0 ? (
                        <span>
                          Terbayar dari saldo kredit{' '}
                          <strong className="font-mono text-teal-700 dark:text-teal-400">
                            {formatRupiah(item.kreditTerpakai)}
                          </strong>
                        </span>
                      ) : (
                        <span>Belum ada pembayaran</span>
                      )}

                      {item.sisaTunggakan > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-rose-700 dark:text-rose-400 font-medium">
                            Sisa {formatRupiah(item.sisaTunggakan)}
                          </span>
                        </>
                      )}

                      {item.kelebihanBaru > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-teal-700 dark:text-teal-400 font-medium">
                            Kredit +{formatRupiah(item.kelebihanBaru)}
                          </span>
                        </>
                      )}

                      {item.pembayaran?.tanggal_bayar && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>Tgl {formatTanggalSingkat(item.pembayaran.tanggal_bayar)}</span>
                        </>
                      )}
                    </div>

                    {item.pembayaran?.catatan && (
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
                        Catatan: {item.pembayaran.catatan}
                      </p>
                    )}
                  </div>
                </div>

                {/* Kanan: Tombol Cepat Tandai Lunas & Edit Detail */}
                <div className="flex items-center gap-2 sm:shrink-0 pl-12 sm:pl-0">
                  {item.statusEfektif !== 'lunas' ? (
                    <button
                      type="button"
                      onClick={() => onQuickMarkPaid(item)}
                      className="flex-1 sm:flex-none min-h-[44px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                    >
                      <Check className="w-4 h-4 shrink-0" />
                      <span>Tandai Lunas</span>
                    </button>
                  ) : (
                    <span className="flex-1 sm:flex-none min-h-[44px] px-3.5 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap">
                      <Check className="w-4 h-4 shrink-0" />
                      <span>Sudah Lunas</span>
                    </span>
                  )}

                  <button
                    type="button"
                    onClick={() => onOpenDetailModal(item)}
                    className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                  >
                    <PencilLine className="w-4 h-4 shrink-0" />
                    <span>{item.pembayaran ? 'Edit' : 'Detail'}</span>
                  </button>
                </div>
              </div>
            );
          })}
          </div>
          <PaginationBar
            currentPage={safePage}
            totalItems={filteredList.length}
            onPageChange={setPage}
            itemLabel="siswa"
          />
        </div>
      )}
    </div>
  );
}
