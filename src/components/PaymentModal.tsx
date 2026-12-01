import React, { useMemo, useState } from 'react';
import { X, Trash2, CheckCircle2, CalendarRange, History } from 'lucide-react';
import {
  Pembayaran,
  PengaturanIuran,
  Siswa,
  StatusPembayaran,
} from '../types';
import {
  addWeeks,
  formatRupiah,
  formatWeekRange,
  formatWeekRangeShort,
  getTodayString,
} from '../utils/dateAndFormat';
import {
  evaluateStudentWeeks,
  getNominalForWeek,
  getPastArrearsForStudent,
} from '../utils/calculations';

interface PaymentModalProps {
  open: boolean;
  siswa: Siswa | null;
  mingguMulai: string;
  allPembayaran: Pembayaran[];
  pengaturan: PengaturanIuran[];
  onClose: () => void;
  onSaveSingle: (payload: {
    siswaId: string;
    mingguMulai: string;
    jumlah: number;
    status: StatusPembayaran;
    tanggalBayar: string;
    catatan: string;
  }) => void;
  onDeletePayment: (pembayaranId: string, siswaNama: string, mingguMulai: string) => void;
  onSaveAdvance: (payload: {
    siswaId: string;
    startMonday: string;
    weekCount: number;
    tanggalBayar: string;
    catatan: string;
  }) => void;
  onSettleArrears: (payload: {
    siswaId: string;
    weeks: { mingguMulai: string; nominalWajib: number }[];
    tanggalBayar: string;
    catatan: string;
  }) => void;
}

type ModalMode = 'minggu_ini' | 'bayar_dimuka' | 'tunggakan';

export function PaymentModal({
  open,
  siswa,
  mingguMulai,
  allPembayaran,
  pengaturan,
  onClose,
  onSaveSingle,
  onDeletePayment,
  onSaveAdvance,
  onSettleArrears,
}: PaymentModalProps) {
  const evalInfo = useMemo(() => {
    if (!siswa) return null;
    const map = evaluateStudentWeeks(siswa, allPembayaran, pengaturan, [mingguMulai]);
    return map.get(mingguMulai) ?? null;
  }, [siswa, allPembayaran, pengaturan, mingguMulai]);

  const existing = evalInfo?.pembayaran ?? null;
  const nominalWajib = evalInfo?.nominalWajib || getNominalForWeek(mingguMulai, pengaturan);
  const kreditMasuk = evalInfo?.kreditTerpakai ?? 0;

  const [mode, setMode] = useState<ModalMode>('minggu_ini');
  const [status, setStatus] = useState<StatusPembayaran>(
    existing?.status ?? 'lunas'
  );
  const [jumlahStr, setJumlahStr] = useState<string>(
    existing ? String(existing.jumlah) : String(Math.max(0, nominalWajib - kreditMasuk))
  );
  const [tanggalBayar, setTanggalBayar] = useState<string>(
    existing?.tanggal_bayar || getTodayString()
  );
  const [catatan, setCatatan] = useState<string>(existing?.catatan || '');
  const [error, setError] = useState<string>('');

  // Mode Bayar di Muka
  const [weekCount, setWeekCount] = useState<number>(2);
  const [advanceTanggal, setAdvanceTanggal] = useState<string>(getTodayString());
  const [advanceCatatan, setAdvanceCatatan] = useState<string>('');

  // Mode Pelunasan Tunggakan
  const [arrearsTanggal, setArrearsTanggal] = useState<string>(getTodayString());

  const pastArrears = useMemo(() => {
    if (!siswa) return [];
    return getPastArrearsForStudent(siswa, mingguMulai, allPembayaran, pengaturan, 8);
  }, [siswa, mingguMulai, allPembayaran, pengaturan]);

  const advancePreview = useMemo(() => {
    const weeks: { mingguMulai: string; nominal: number }[] = [];
    for (let i = 0; i < weekCount; i++) {
      const m = addWeeks(mingguMulai, i);
      weeks.push({ mingguMulai: m, nominal: getNominalForWeek(m, pengaturan) });
    }
    const total = weeks.reduce((s, w) => s + w.nominal, 0);
    return { weeks, total };
  }, [mingguMulai, weekCount, pengaturan]);

  if (!open || !siswa) return null;

  const rawNumeric = jumlahStr.trim() === '' ? 0 : Number(jumlahStr);
  const safeJumlah =
    Number.isFinite(rawNumeric) && rawNumeric >= 0 ? Math.round(rawNumeric) : 0;
  const effectiveAfterInput = safeJumlah + kreditMasuk;
  const previewTunggakan = Math.max(0, nominalWajib - effectiveAfterInput);
  const previewKelebihan = Math.max(0, safeJumlah - Math.max(0, nominalWajib - kreditMasuk));

  const handleStatusChange = (nextStatus: StatusPembayaran) => {
    setStatus(nextStatus);
    setError('');
    if (nextStatus === 'lunas') {
      const sisaYangDibutuhkan = Math.max(0, nominalWajib - kreditMasuk);
      setJumlahStr(String(sisaYangDibutuhkan));
    } else if (nextStatus === 'belum') {
      setJumlahStr('0');
    } else if (nextStatus === 'sebagian') {
      if (safeJumlah === 0 || safeJumlah >= nominalWajib) {
        setJumlahStr(String(Math.floor(nominalWajib / 2)));
      }
    }
  };

  const handleSubmitSingle = (e: React.FormEvent) => {
    e.preventDefault();
    if (!tanggalBayar) {
      setError('Tanggal bayar wajib diisi.');
      return;
    }
    if (!Number.isFinite(rawNumeric) || rawNumeric < 0) {
      setError('Nominal pembayaran tidak valid.');
      return;
    }
    if (status === 'sebagian' && safeJumlah <= 0) {
      setError('Untuk status Sebagian, masukkan jumlah yang dibayarkan lebih dari Rp 0.');
      return;
    }

    // Jika status Belum Bayar & jumlah 0, simpan sebagai 0 / hapus catatan
    const finalJumlah = status === 'belum' ? 0 : safeJumlah;
    let finalStatus: StatusPembayaran = status;
    if (finalJumlah + kreditMasuk >= nominalWajib && nominalWajib > 0) {
      finalStatus = 'lunas';
    } else if (finalJumlah > 0) {
      finalStatus = 'sebagian';
    } else {
      finalStatus = 'belum';
    }

    onSaveSingle({
      siswaId: siswa.id,
      mingguMulai,
      jumlah: finalJumlah,
      status: finalStatus,
      tanggalBayar,
      catatan: catatan.trim(),
    });
    onClose();
  };

  const handleSubmitAdvance = (e: React.FormEvent) => {
    e.preventDefault();
    if (weekCount < 2 || weekCount > 12) {
      setError('Jumlah minggu pembayaran di muka antara 2 hingga 12 minggu.');
      return;
    }
    onSaveAdvance({
      siswaId: siswa.id,
      startMonday: mingguMulai,
      weekCount,
      tanggalBayar: advanceTanggal || getTodayString(),
      catatan: advanceCatatan.trim() || `Bayar di muka (${weekCount} minggu)`,
    });
    onClose();
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="payment-modal-title"
    >
      <div className="w-full sm:max-w-lg max-h-[92vh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl overflow-hidden">
        {/* Header */}
        <div className="px-5 sm:px-6 pt-3 sm:pt-5 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mb-3 sm:hidden" />
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {siswa.no_absen ? `No. Absen ${siswa.no_absen} · ` : ''}
                {siswa.kelas ? `Kelas ${siswa.kelas} · ` : ''}
                Minggu {formatWeekRange(mingguMulai)}
              </p>
              <h2
                id="payment-modal-title"
                className="mt-0.5 text-lg font-bold text-slate-900 dark:text-slate-100"
              >
                {siswa.nama}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup jendela pencatatan"
              className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Segmented Mode Tabs */}
          <div className="mt-4 grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80">
            <button
              type="button"
              onClick={() => {
                setMode('minggu_ini');
                setError('');
              }}
              className={`min-h-[40px] px-2 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                mode === 'minggu_ini'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Minggu Ini
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('bayar_dimuka');
                setError('');
              }}
              className={`min-h-[40px] px-2 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                mode === 'bayar_dimuka'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Bayar di Muka
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('tunggakan');
                setError('');
              }}
              className={`min-h-[40px] px-2 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                mode === 'tunggakan'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Tunggakan ({pastArrears.length})
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="p-5 sm:p-6 overflow-y-auto flex-1">
          {mode === 'minggu_ini' && (
            <form id="single-payment-form" onSubmit={handleSubmitSingle} className="space-y-4">
              {kreditMasuk > 0 && (
                <div className="rounded-xl bg-teal-50/70 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800/60 px-4 py-3 text-xs text-teal-900 dark:text-teal-200">
                  Siswa memiliki saldo kredit{' '}
                  <strong className="font-mono tabular-nums">{formatRupiah(kreditMasuk)}</strong>{' '}
                  dari kelebihan bayar minggu sebelumnya yang otomatis memotong kewajiban minggu ini.
                </div>
              )}

              <div>
                <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                  Status Pembayaran
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      {
                        key: 'lunas',
                        label: 'Lunas',
                        activeClass:
                          'bg-emerald-600 text-white border-emerald-600',
                      },
                      {
                        key: 'sebagian',
                        label: 'Sebagian',
                        activeClass:
                          'bg-amber-600 text-white border-amber-600',
                      },
                      {
                        key: 'belum',
                        label: 'Belum Bayar',
                        activeClass:
                          'bg-rose-600 text-white border-rose-600',
                      },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => handleStatusChange(opt.key)}
                      className={`min-h-[44px] px-3 py-2 rounded-xl border text-sm font-semibold transition-colors whitespace-nowrap ${
                        status === opt.key
                          ? opt.activeClass
                          : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="pay-amount"
                    className="text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Jumlah Dibayar (Rp)
                  </label>
                  <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    Nominal wajib: {formatRupiah(nominalWajib)}
                  </span>
                </div>
                <input
                  id="pay-amount"
                  type="number"
                  min={0}
                  step={500}
                  inputMode="numeric"
                  disabled={status === 'belum'}
                  value={jumlahStr}
                  onChange={(e) => {
                    const val = e.target.value;
                    setJumlahStr(val);
                    setError('');
                    const num = Number(val);
                    if (!Number.isNaN(num)) {
                      if (num === 0) setStatus('belum');
                      else if (num + kreditMasuk >= nominalWajib) setStatus('lunas');
                      else setStatus('sebagian');
                    }
                  }}
                  className="w-full min-h-[48px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-mono text-base tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600 disabled:opacity-50"
                />

                {/* Pratinjau sisa tunggakan / kelebihan kredit */}
                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs tabular-nums">
                  {previewTunggakan > 0 ? (
                    <span className="text-rose-700 dark:text-rose-400 font-medium">
                      Sisa tunggakan minggu ini: {formatRupiah(previewTunggakan)}
                    </span>
                  ) : (
                    <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                      Kewajiban minggu ini terpenuhi (Lunas)
                    </span>
                  )}
                  {previewKelebihan > 0 && (
                    <span className="text-teal-700 dark:text-teal-400 font-medium">
                      Kelebihan {formatRupiah(previewKelebihan)} disimpan sebagai saldo/kredit minggu berikutnya
                    </span>
                  )}
                </div>
              </div>

              <div>
                <label
                  htmlFor="pay-date"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Tanggal Bayar
                </label>
                <input
                  id="pay-date"
                  type="date"
                  value={tanggalBayar}
                  onChange={(e) => setTanggalBayar(e.target.value)}
                  className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600"
                />
              </div>

              <div>
                <label
                  htmlFor="pay-note"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Catatan (Opsional)
                </label>
                <input
                  id="pay-note"
                  type="text"
                  value={catatan}
                  onChange={(e) => setCatatan(e.target.value)}
                  placeholder="Contoh: Transfer wali murid / cicilan pertama"
                  className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600"
                />
              </div>

              {error && (
                <p className="text-xs font-medium text-rose-600 dark:text-rose-400">{error}</p>
              )}
            </form>
          )}

          {mode === 'bayar_dimuka' && (
            <form id="advance-payment-form" onSubmit={handleSubmitAdvance} className="space-y-4">
              <div className="flex items-start gap-3 text-xs text-slate-600 dark:text-slate-400">
                <CalendarRange className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
                <p>
                  Catat pelunasan beberapa minggu sekaligus mulai dari minggu{' '}
                  <strong className="text-slate-900 dark:text-slate-100">
                    {formatWeekRangeShort(mingguMulai)}
                  </strong>
                  . Setiap minggu akan ditandai Lunas otomatis.
                </p>
              </div>

              <div>
                <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                  Jumlah Minggu
                </span>
                <div className="grid grid-cols-5 gap-2">
                  {[2, 3, 4, 6, 8].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setWeekCount(n)}
                      className={`min-h-[44px] rounded-xl border text-sm font-semibold tabular-nums transition-colors ${
                        weekCount === n
                          ? 'bg-teal-700 text-white border-teal-700'
                          : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      {n} mg
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-200/80 dark:divide-slate-800">
                {advancePreview.weeks.map((w, i) => (
                  <div
                    key={w.mingguMulai}
                    className="px-3.5 py-2.5 flex items-center justify-between text-xs"
                  >
                    <span className="text-slate-700 dark:text-slate-300">
                      Minggu +{i} · {formatWeekRange(w.mingguMulai)}
                    </span>
                    <span className="font-mono font-medium text-slate-900 dark:text-slate-100 tabular-nums">
                      {formatRupiah(w.nominal)}
                    </span>
                  </div>
                ))}
                <div className="px-3.5 py-3 flex items-center justify-between text-sm font-bold bg-slate-50 dark:bg-slate-800/50">
                  <span className="text-slate-900 dark:text-slate-100">Total Bayar di Muka</span>
                  <span className="font-mono text-teal-700 dark:text-teal-400 tabular-nums">
                    {formatRupiah(advancePreview.total)}
                  </span>
                </div>
              </div>

              <div>
                <label
                  htmlFor="adv-date"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Tanggal Bayar
                </label>
                <input
                  id="adv-date"
                  type="date"
                  value={advanceTanggal}
                  onChange={(e) => setAdvanceTanggal(e.target.value)}
                  className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600"
                />
              </div>

              <div>
                <label
                  htmlFor="adv-note"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Catatan (Opsional)
                </label>
                <input
                  id="adv-note"
                  type="text"
                  value={advanceCatatan}
                  onChange={(e) => setAdvanceCatatan(e.target.value)}
                  placeholder={`Bayar di muka (${weekCount} minggu)`}
                  className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600"
                />
              </div>
            </form>
          )}

          {mode === 'tunggakan' && (
            <div className="space-y-4">
              {pastArrears.length === 0 ? (
                <div className="py-8 text-center">
                  <CheckCircle2 className="w-9 h-9 text-emerald-600 dark:text-emerald-400 mx-auto mb-2.5" />
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Tidak ada tunggakan minggu sebelumnya
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Seluruh iuran 8 minggu terakhir sudah lunas.
                  </p>
                </div>
              ) : (
                <>
                  <div className="flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-400">
                    <History className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                    <p>
                      Ditemukan{' '}
                      <strong className="text-slate-900 dark:text-slate-100">
                        {pastArrears.length} minggu
                      </strong>{' '}
                      yang masih memiliki sisa tunggakan. Lunasi satu per satu atau sekaligus.
                    </p>
                  </div>

                  <div>
                    <label
                      htmlFor="arrears-date"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                    >
                      Tanggal Pelunasan
                    </label>
                    <input
                      id="arrears-date"
                      type="date"
                      value={arrearsTanggal}
                      onChange={(e) => setArrearsTanggal(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                    />
                  </div>

                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-200/80 dark:divide-slate-800">
                    {pastArrears.map((item) => (
                      <div
                        key={item.mingguMulai}
                        className="px-3.5 py-3 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                            {formatWeekRange(item.mingguMulai)}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                            Sudah bayar {formatRupiah(item.sudahDibayar)} · Sisa{' '}
                            <span className="font-semibold text-rose-700 dark:text-rose-400">
                              {formatRupiah(item.sisaTunggakan)}
                            </span>
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            onSettleArrears({
                              siswaId: siswa.id,
                              weeks: [
                                {
                                  mingguMulai: item.mingguMulai,
                                  nominalWajib: item.nominalWajib,
                                },
                              ],
                              tanggalBayar: arrearsTanggal || getTodayString(),
                              catatan: 'Pelunasan tunggakan minggu sebelumnya',
                            });
                            onClose();
                          }}
                          className="min-h-[40px] px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold whitespace-nowrap transition-colors shrink-0"
                        >
                          Lunasi
                        </button>
                      </div>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      onSettleArrears({
                        siswaId: siswa.id,
                        weeks: pastArrears.map((item) => ({
                          mingguMulai: item.mingguMulai,
                          nominalWajib: item.nominalWajib,
                        })),
                        tanggalBayar: arrearsTanggal || getTodayString(),
                        catatan: `Pelunasan sekaligus (${pastArrears.length} minggu tunggakan)`,
                      });
                      onClose();
                    }}
                    className="w-full min-h-[48px] px-4 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold transition-colors tabular-nums"
                  >
                    Lunasi Semua Tunggakan (
                    {formatRupiah(pastArrears.reduce((s, x) => s + x.sisaTunggakan, 0))})
                  </button>
                </>
              )}
            </div>
          )}
        </div>

        {/* Sticky Footer Actions */}
        {mode !== 'tunggakan' && (
          <div className="px-5 sm:px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 flex items-center justify-between gap-3">
            {mode === 'minggu_ini' && existing ? (
              <button
                type="button"
                onClick={() => {
                  onDeletePayment(existing.id, siswa.nama, mingguMulai);
                  onClose();
                }}
                className="min-h-[44px] px-3.5 py-2 rounded-xl border border-rose-200 dark:border-rose-900/60 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <Trash2 className="w-4 h-4" />
                <span>Hapus Catatan</span>
              </button>
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
              >
                Batal
              </button>
              <button
                type="submit"
                form={mode === 'minggu_ini' ? 'single-payment-form' : 'advance-payment-form'}
                className="min-h-[44px] px-5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold transition-colors whitespace-nowrap"
              >
                {mode === 'minggu_ini' ? 'Simpan Pembayaran' : 'Simpan Bayar di Muka'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
