import React, { useMemo, useState } from 'react';
import {
  UserPlus,
  Search,
  Pencil,
  Trash2,
  UserX,
  UserCheck,
  X,
  Users,
} from 'lucide-react';
import { Siswa } from '../types';
import {
  formatTanggalSingkat,
  getMondayOfDate,
  getTodayString,
} from '../utils/dateAndFormat';
import { sortSiswa } from '../utils/calculations';
import { paginateItems, PaginationBar } from './PaginationBar';

interface SiswaTabProps {
  siswaList: Siswa[];
  lockedKelas: string | null;
  defaultKelas: string;
  availableClasses: string[];
  onAddSiswa: (payload: {
    nama: string;
    kelas: string;
    no_absen: string;
    catatan: string;
  }) => string | null;
  onUpdateSiswa: (
    id: string,
    payload: { nama: string; kelas: string; no_absen: string; catatan: string }
  ) => string | null;
  onDeactivateSiswa: (id: string, tanggalNonaktif: string) => void;
  onReactivateSiswa: (id: string) => void;
  onDeleteSiswa: (siswa: Siswa) => void;
}

export function SiswaTab({
  siswaList,
  lockedKelas,
  defaultKelas,
  availableClasses,
  onAddSiswa,
  onUpdateSiswa,
  onDeactivateSiswa,
  onReactivateSiswa,
  onDeleteSiswa,
}: SiswaTabProps) {
  const [search, setSearch] = useState('');
  const [filterAktif, setFilterAktif] = useState<'semua' | 'aktif' | 'nonaktif'>('semua');
  const [page, setPage] = useState(1);

  // Form Modal (Tambah / Edit)
  const [formOpen, setFormOpen] = useState(false);
  const [editingSiswa, setEditingSiswa] = useState<Siswa | null>(null);
  const [nama, setNama] = useState('');
  const [kelas, setKelas] = useState('');
  const [noAbsen, setNoAbsen] = useState('');
  const [catatan, setCatatan] = useState('');
  const [formError, setFormError] = useState('');

  // Modal Nonaktifkan
  const [deactivatingSiswa, setDeactivatingSiswa] = useState<Siswa | null>(null);
  const [tanggalNonaktif, setTanggalNonaktif] = useState(getMondayOfDate(getTodayString()));

  const sortedList = useMemo(() => sortSiswa(siswaList), [siswaList]);
  const totalAktif = useMemo(() => siswaList.filter((s) => s.aktif).length, [siswaList]);
  const totalNonaktif = siswaList.length - totalAktif;

  const filteredList = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sortedList.filter((s) => {
      if (filterAktif === 'aktif' && !s.aktif) return false;
      if (filterAktif === 'nonaktif' && s.aktif) return false;
      if (!q) return true;
      return (
        s.nama.toLowerCase().includes(q) ||
        (s.kelas || '').toLowerCase().includes(q) ||
        s.no_absen.toLowerCase().includes(q) ||
        s.catatan.toLowerCase().includes(q)
      );
    });
  }, [sortedList, search, filterAktif]);

  const { pageItems: pagedSiswa, safePage } = useMemo(
    () => paginateItems(filteredList, page),
    [filteredList, page]
  );

  const openAddModal = () => {
    setEditingSiswa(null);
    setNama('');
    const initialKelas =
      lockedKelas ||
      defaultKelas ||
      siswaList.find((s) => s.kelas?.trim())?.kelas ||
      '';
    setKelas(initialKelas);
    const nextAbsenNum =
      siswaList.reduce((max, s) => {
        const n = parseInt(s.no_absen, 10);
        return !Number.isNaN(n) && n > max ? n : max;
      }, 0) + 1;
    setNoAbsen(String(nextAbsenNum).padStart(2, '0'));
    setCatatan('');
    setFormError('');
    setFormOpen(true);
  };

  const openEditModal = (s: Siswa) => {
    setEditingSiswa(s);
    setNama(s.nama);
    setKelas(lockedKelas || s.kelas || defaultKelas);
    setNoAbsen(s.no_absen);
    setCatatan(s.catatan);
    setFormError('');
    setFormOpen(true);
  };

  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    const resolvedKelas = lockedKelas || kelas.trim() || defaultKelas;
    const err = editingSiswa
      ? onUpdateSiswa(editingSiswa.id, {
          nama: nama.trim(),
          kelas: resolvedKelas,
          no_absen: noAbsen.trim(),
          catatan: catatan.trim(),
        })
      : onAddSiswa({
          nama: nama.trim(),
          kelas: resolvedKelas,
          no_absen: noAbsen.trim(),
          catatan: catatan.trim(),
        });

    if (err) {
      setFormError(err);
      return;
    }
    setFormOpen(false);
  };

  const handleConfirmDeactivate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!deactivatingSiswa) return;
    onDeactivateSiswa(deactivatingSiswa.id, tanggalNonaktif || getTodayString());
    setDeactivatingSiswa(null);
  };

  return (
    <div className="space-y-5">
      {/* Header Data Siswa */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
            {lockedKelas ? `Data Siswa Kelas ${lockedKelas}` : 'Data Siswa Kelas'}
          </h2>
          <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400 tabular-nums">
            Total siswa aktif:{' '}
            <strong className="font-mono text-slate-900 dark:text-slate-100">{totalAktif}</strong>
            {totalNonaktif > 0 && (
              <span>
                {' '}
                · {totalNonaktif} nonaktif (riwayat pembayaran tetap tersimpan)
              </span>
            )}
          </p>
        </div>

        <button
          type="button"
          onClick={openAddModal}
          className="min-h-[44px] px-4 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0"
        >
          <UserPlus className="w-4 h-4" />
          <span>Tambah Siswa</span>
        </button>
      </div>

      {/* Filter & Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 w-fit">
          {(
            [
              { id: 'semua', label: `Semua (${siswaList.length})` },
              { id: 'aktif', label: `Aktif (${totalAktif})` },
              { id: 'nonaktif', label: `Nonaktif (${totalNonaktif})` },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => {
                setFilterAktif(f.id);
                setPage(1);
              }}
              className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap tabular-nums ${
                filterAktif === f.id
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="relative sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Cari nama, kelas (mis. 8E), absen..."
            className="w-full min-h-[44px] pl-10 pr-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600"
          />
        </div>
      </div>

      {/* Daftar Siswa */}
      {siswaList.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl px-6 py-12 text-center">
          <Users className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto mb-3" />
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Belum ada siswa, tambahkan siswa pertama
          </h3>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            Mulai dengan memasukkan daftar siswa kelas Anda agar pencatatan iuran mingguan dapat berjalan otomatis.
          </p>
          <button
            type="button"
            onClick={openAddModal}
            className="mt-5 min-h-[44px] px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold transition-colors"
          >
            Tambah Siswa Pertama
          </button>
        </div>
      ) : filteredList.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl px-6 py-10 text-center">
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Tidak ditemukan siswa dengan kata kunci tersebut.
          </p>
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
          <div className="divide-y divide-slate-200/80 dark:divide-slate-800">
            {pagedSiswa.map((s) => (
            <div
              key={s.id}
              className="px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
            >
              <div className="min-w-0 flex items-start gap-3">
                <div
                  className={`w-9 h-9 rounded-xl font-mono text-xs font-semibold flex items-center justify-center shrink-0 tabular-nums mt-0.5 ${
                    s.aktif
                      ? 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                      : 'bg-slate-100/60 dark:bg-slate-800/50 text-slate-400 dark:text-slate-500'
                  }`}
                >
                  {s.no_absen || '—'}
                </div>

                <div className="min-w-0">
                  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                    <p
                      className={`text-sm sm:text-base font-semibold truncate ${
                        s.aktif
                          ? 'text-slate-900 dark:text-slate-100'
                          : 'text-slate-500 dark:text-slate-400 line-through'
                      }`}
                    >
                      {s.nama}
                    </p>
                    {s.kelas && (
                      <>
                        <span className="text-xs font-mono font-medium text-slate-600 dark:text-slate-300">
                          {s.kelas}
                        </span>
                        <span aria-hidden="true" className="text-xs text-slate-300 dark:text-slate-600">
                          ·
                        </span>
                      </>
                    )}
                    <span
                      className={`text-xs font-semibold ${
                        s.aktif
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {s.aktif
                        ? 'Aktif'
                        : `Nonaktif sejak ${formatTanggalSingkat(s.tanggal_nonaktif || '')}`}
                    </span>
                  </div>
                  {s.catatan && (
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {s.catatan}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 pl-12 sm:pl-0 shrink-0">
                <button
                  type="button"
                  onClick={() => openEditModal(s)}
                  className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>Edit</span>
                </button>

                {s.aktif ? (
                  <button
                    type="button"
                    onClick={() => {
                      setDeactivatingSiswa(s);
                      setTanggalNonaktif(getMondayOfDate(getTodayString()));
                    }}
                    className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-amber-700 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/40 flex items-center gap-1.5 transition-colors whitespace-nowrap"
                  >
                    <UserX className="w-3.5 h-3.5" />
                    <span>Nonaktifkan</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onReactivateSiswa(s.id)}
                    className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 flex items-center gap-1.5 transition-colors whitespace-nowrap"
                  >
                    <UserCheck className="w-3.5 h-3.5" />
                    <span>Aktifkan</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => onDeleteSiswa(s)}
                  aria-label={`Hapus ${s.nama}`}
                  className="min-h-[42px] min-w-[42px] rounded-xl border border-slate-200 dark:border-slate-700 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center justify-center transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
          </div>
          <PaginationBar
            currentPage={safePage}
            totalItems={filteredList.length}
            onPageChange={setPage}
            itemLabel="siswa"
          />
        </div>
      )}

      {/* Modal Tambah / Edit Siswa */}
      {formOpen && (
        <div
          className="no-print fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-xs p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="siswa-form-title"
        >
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xl">
            <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mb-4 sm:hidden" />
            <div className="flex items-center justify-between">
              <h3
                id="siswa-form-title"
                className="text-lg font-bold text-slate-900 dark:text-slate-100"
              >
                {editingSiswa ? 'Edit Data Siswa' : 'Tambah Siswa Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                aria-label="Tutup form siswa"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitForm} className="mt-5 space-y-4">
              <div>
                <label
                  htmlFor="siswa-nama"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Nama Lengkap <span className="text-rose-600">*</span>
                </label>
                <input
                  id="siswa-nama"
                  type="text"
                  autoFocus
                  value={nama}
                  onChange={(e) => {
                    setNama(e.target.value);
                    if (formError) setFormError('');
                  }}
                  placeholder="Contoh: Nadia Kusuma Putri"
                  className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="siswa-kelas"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    Kelas {lockedKelas ? '(Terkunci)' : ''}
                  </label>
                  <input
                    id="siswa-kelas"
                    type="text"
                    list={!lockedKelas ? 'siswa-kelas-options' : undefined}
                    readOnly={Boolean(lockedKelas)}
                    value={lockedKelas || kelas}
                    onChange={(e) => {
                      if (!lockedKelas) setKelas(e.target.value);
                    }}
                    placeholder="Contoh: 8E"
                    className={`w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 font-mono text-sm focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600 ${
                      lockedKelas
                        ? 'bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 cursor-not-allowed'
                        : 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100'
                    }`}
                  />
                  {!lockedKelas && availableClasses.length > 0 && (
                    <datalist id="siswa-kelas-options">
                      {availableClasses.map((cls) => (
                        <option key={cls} value={cls} />
                      ))}
                    </datalist>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="siswa-absen"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    No. Absen (Opsional)
                  </label>
                  <input
                    id="siswa-absen"
                    type="text"
                    value={noAbsen}
                    onChange={(e) => setNoAbsen(e.target.value)}
                    placeholder="Contoh: 13"
                    className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-mono text-sm focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="siswa-catatan"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Catatan (Opsional)
                </label>
                <input
                  id="siswa-catatan"
                  type="text"
                  value={catatan}
                  onChange={(e) => setCatatan(e.target.value)}
                  placeholder="Contoh: No. WA wali murid / keterangan khusus"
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
                  {editingSiswa ? 'Simpan Perubahan' : 'Tambahkan Siswa'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Nonaktifkan Siswa */}
      {deactivatingSiswa && (
        <div
          className="no-print fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-xs p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xl">
            <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mb-4 sm:hidden" />
            <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              Nonaktifkan {deactivatingSiswa.nama}
            </h3>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Siswa tidak akan dihitung dalam target iuran mulai minggu tanggal nonaktif ke depan. Seluruh riwayat pembayaran sebelumnya tetap tersimpan aman.
            </p>

            <form onSubmit={handleConfirmDeactivate} className="mt-5 space-y-4">
              <div>
                <label
                  htmlFor="tgl-nonaktif"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Mulai Nonaktif Pada Tanggal
                </label>
                <input
                  id="tgl-nonaktif"
                  type="date"
                  required
                  value={tanggalNonaktif}
                  onChange={(e) => setTanggalNonaktif(e.target.value)}
                  className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600"
                />
              </div>

              <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setDeactivatingSiswa(null)}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] px-5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-sm font-semibold transition-colors"
                >
                  Simpan Status Nonaktif
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
