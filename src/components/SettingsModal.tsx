import React, { useRef, useState } from 'react';
import {
  X,
  Download,
  Upload,
  Lock,
  Unlock,
  RotateCcw,
  Trash2,
  Sun,
  Moon,
  History,
  Settings,
  Database,
  ShieldCheck,
} from 'lucide-react';
import { AppData } from '../types';
import {
  addWeeks,
  downloadTextFile,
  formatRupiah,
  formatTanggalSingkat,
  formatWaktuLog,
  getMondayOfDate,
  getTodayString,
} from '../utils/dateAndFormat';
import { getNominalForWeek } from '../utils/calculations';
import { normalizeAppData } from '../data/seedData';

interface SettingsModalProps {
  open: boolean;
  data: AppData;
  onClose: () => void;
  onUpdateProfil: (namaKelas: string, namaBendahara: string) => void;
  onUpdateNominal: (newNominal: number, berlakuMulai: string) => void;
  onToggleTheme: () => void;
  onSetPin: (newPin: string | null) => Promise<void>;
  onLockNow: () => void;
  onRestoreBackup: (restored: AppData) => void;
  onRequestResetSeed: () => void;
  onRequestClearAll: () => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

type SettingsTab = 'umum' | 'riwayat' | 'keamanan' | 'data';

export function SettingsModal({
  open,
  data,
  onClose,
  onUpdateProfil,
  onUpdateNominal,
  onToggleTheme,
  onSetPin,
  onLockNow,
  onRestoreBackup,
  onRequestResetSeed,
  onRequestClearAll,
  onNotify,
}: SettingsModalProps) {
  const [activeTab, setActiveTab] = useState<SettingsTab>('umum');

  const today = getTodayString();
  const currentMonday = getMondayOfDate(today);
  const nextMonday = addWeeks(currentMonday, 1);
  const currentNominal = getNominalForWeek(currentMonday, data.pengaturan);

  const [namaKelas, setNamaKelas] = useState(data.profil.nama_kelas);
  const [namaBendahara, setNamaBendahara] = useState(data.profil.nama_bendahara);
  const [nominalInput, setNominalInput] = useState(String(currentNominal));
  const [berlakuMulai, setBerlakuMulai] = useState(nextMonday);

  // PIN states
  const [pinInput, setPinInput] = useState('');
  const [pinConfirm, setPinConfirm] = useState('');
  const [pinError, setPinError] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!open) return null;

  const handleSaveProfil = (e: React.FormEvent) => {
    e.preventDefault();
    if (!namaKelas.trim()) {
      onNotify('error', 'Nama kelas tidak boleh kosong.');
      return;
    }
    onUpdateProfil(namaKelas.trim(), namaBendahara.trim() || 'Bendahara Kelas');
  };

  const handleSaveNominal = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number(nominalInput);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      onNotify('error', 'Nominal iuran harus berupa angka lebih dari Rp 0.');
      return;
    }
    const effectiveMonday = getMondayOfDate(berlakuMulai || nextMonday);
    onUpdateNominal(Math.round(parsed), effectiveMonday);
  };

  const handleSavePin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{4,6}$/.test(pinInput)) {
      setPinError('PIN harus terdiri dari 4 hingga 6 angka.');
      return;
    }
    if (pinInput !== pinConfirm) {
      setPinError('Konfirmasi PIN tidak cocok.');
      return;
    }
    setPinError('');
    void onSetPin(pinInput).then(() => {
      setPinInput('');
      setPinConfirm('');
    }).catch((error: unknown) => {
      setPinError(error instanceof Error ? error.message : 'PIN gagal disimpan.');
    });
  };

  const handleExportJson = () => {
    const filename = `cadangan-kaskelas-${getTodayString()}.json`;
    downloadTextFile(filename, JSON.stringify(data, null, 2), 'application/json');
    onNotify('success', 'Cadangan data JSON berhasil diunduh.');
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as Partial<AppData>;
        const normalized = normalizeAppData(parsed);
        if (!normalized) {
          onNotify('error', 'Format file cadangan tidak valid.');
          return;
        }
        onRestoreBackup(normalized);
        onClose();
      } catch {
        onNotify('error', 'Gagal membaca file JSON. Pastikan file tidak rusak.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const sortedPengaturan = [...data.pengaturan].sort((a, b) =>
    b.berlaku_mulai.localeCompare(a.berlaku_mulai)
  );

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
    >
      <div className="w-full sm:max-w-2xl max-h-[92vh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl overflow-hidden">
        {/* Header */}
        <div className="px-5 sm:px-6 pt-3 sm:pt-5 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mb-3 sm:hidden" />
          <div className="flex items-center justify-between gap-3">
            <h2
              id="settings-modal-title"
              className="text-lg font-bold text-slate-900 dark:text-slate-100"
            >
              Pengaturan & Riwayat
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup pengaturan"
              className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="mt-4 grid grid-cols-4 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80">
            {(
              [
                { id: 'umum', label: 'Umum', icon: Settings },
                { id: 'riwayat', label: 'Riwayat', icon: History },
                { id: 'keamanan', label: 'PIN', icon: ShieldCheck },
                { id: 'data', label: 'Cadangan', icon: Database },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`min-h-[40px] px-2 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                    activeTab === tab.id
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Content */}
        <div className="p-5 sm:p-6 overflow-y-auto flex-1 space-y-6">
          {activeTab === 'umum' && (
            <>
              {/* Identitas Kelas */}
              <form onSubmit={handleSaveProfil} className="space-y-3.5">
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Identitas Kelas & Tampilan
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="cfg-kelas"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                    >
                      Nama Kelas
                    </label>
                    <input
                      id="cfg-kelas"
                      type="text"
                      value={namaKelas}
                      onChange={(e) => setNamaKelas(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="cfg-bendahara"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                    >
                      Nama Bendahara / Wali Kelas
                    </label>
                    <input
                      id="cfg-bendahara"
                      type="text"
                      value={namaBendahara}
                      onChange={(e) => setNamaBendahara(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <button
                    type="button"
                    onClick={onToggleTheme}
                    className="min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-2 transition-colors"
                  >
                    {data.profil.theme === 'dark' ? (
                      <>
                        <Sun className="w-4 h-4" />
                        <span>Ganti ke Mode Terang</span>
                      </>
                    ) : (
                      <>
                        <Moon className="w-4 h-4" />
                        <span>Ganti ke Mode Gelap</span>
                      </>
                    )}
                  </button>
                  <button
                    type="submit"
                    className="min-h-[42px] px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold transition-colors"
                  >
                    Simpan Identitas
                  </button>
                </div>
              </form>

              <hr className="border-slate-200 dark:border-slate-800" />

              {/* Nominal Iuran Mingguan */}
              <form onSubmit={handleSaveNominal} className="space-y-3.5">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    Nominal Iuran Per Minggu
                  </h3>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    Perubahan nominal hanya berlaku mulai minggu tanggal berlaku ke depan (default: Senin minggu depan). Data minggu sebelumnya tetap memakai nominal lama.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="cfg-nominal"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                    >
                      Nominal Baru (Rp)
                    </label>
                    <input
                      id="cfg-nominal"
                      type="number"
                      min={500}
                      step={500}
                      value={nominalInput}
                      onChange={(e) => setNominalInput(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-mono text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="cfg-berlaku"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                    >
                      Berlaku Mulai Minggu
                    </label>
                    <input
                      id="cfg-berlaku"
                      type="date"
                      value={berlakuMulai}
                      onChange={(e) => setBerlakuMulai(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-slate-200 text-xs font-semibold transition-colors"
                >
                  Simpan Perubahan Nominal
                </button>

                {/* Riwayat Tarif */}
                <div className="pt-2">
                  <p className="text-xs font-semibold text-slate-600 dark:text-slate-400 mb-2">
                    Riwayat Nominal Berlaku
                  </p>
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-200/80 dark:divide-slate-800 text-xs">
                    {sortedPengaturan.map((cfg) => (
                      <div
                        key={cfg.id}
                        className="px-3.5 py-2.5 flex items-center justify-between"
                      >
                        <span className="text-slate-600 dark:text-slate-400">
                          {cfg.berlaku_mulai <= '2020-01-01'
                            ? 'Nominal awal'
                            : `Mulai Senin, ${formatTanggalSingkat(cfg.berlaku_mulai)}`}
                        </span>
                        <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                          {formatRupiah(cfg.nominal_iuran)} / minggu
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </form>
            </>
          )}

          {activeTab === 'riwayat' && (
            <div className="space-y-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Riwayat Perubahan Data
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Catatan otomatis setiap penambahan, perubahan, atau penghapusan data demi transparansi kas kelas.
                </p>
              </div>

              {data.riwayat.length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                  Belum ada riwayat perubahan.
                </p>
              ) : (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-200/80 dark:divide-slate-800">
                  {data.riwayat.slice(0, 60).map((log) => (
                    <div key={log.id} className="px-4 py-3">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          {log.aksi}
                        </span>
                        <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                          {formatWaktuLog(log.waktu)}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                        {log.detail}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-400 dark:text-slate-500">
                        Oleh: {log.pelaku}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'keamanan' && (
            <div className="space-y-5">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Kunci PIN Bendahara (Opsional)
                </h3>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  PIN disimpan sebagai hash PBKDF2, tetapi hanya mengunci tampilan pada perangkat ini; karena tersimpan di browser, ini bukan autentikasi kuat dan tidak melindungi data dari pengguna teknis/perangkat yang sudah dibuka. Jangan gunakan sebagai perlindungan untuk data siswa sensitif.
                </p>
              </div>

              {data.profil.pin ? (
                <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/60 dark:bg-emerald-950/30 p-4 space-y-3">
                  <div className="flex items-center gap-2 text-sm font-semibold text-emerald-800 dark:text-emerald-300">
                    <Lock className="w-4 h-4" />
                    <span>Kunci PIN sedang aktif</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onLockNow();
                      }}
                      className="min-h-[42px] px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                    >
                      <Lock className="w-3.5 h-3.5" />
                      <span>Kunci Aplikasi Sekarang</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => { void onSetPin(null); }}
                      className="min-h-[42px] px-4 py-2 rounded-xl border border-rose-200 dark:border-rose-900/60 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                    >
                      <Unlock className="w-3.5 h-3.5" />
                      <span>Matikan Kunci PIN</span>
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSavePin} className="space-y-3.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="pin-new"
                        className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                      >
                        Buat PIN Baru (4–6 angka)
                      </label>
                      <input
                        id="pin-new"
                        type="password"
                        inputMode="numeric"
                        maxLength={6}
                        value={pinInput}
                        onChange={(e) => {
                          setPinInput(e.target.value.replace(/\D/g, ''));
                          if (pinError) setPinError('');
                        }}
                        placeholder="Contoh: 1234"
                        className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-mono tracking-widest"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="pin-confirm"
                        className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                      >
                        Ulangi PIN
                      </label>
                      <input
                        id="pin-confirm"
                        type="password"
                        inputMode="numeric"
                        maxLength={6}
                        value={pinConfirm}
                        onChange={(e) => {
                          setPinConfirm(e.target.value.replace(/\D/g, ''));
                          if (pinError) setPinError('');
                        }}
                        placeholder="Ulangi PIN"
                        className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-mono tracking-widest"
                      />
                    </div>
                  </div>
                  {pinError && (
                    <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
                      {pinError}
                    </p>
                  )}
                  <button
                    type="submit"
                    className="min-h-[44px] px-5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold transition-colors"
                  >
                    Aktifkan Kunci PIN
                  </button>
                </form>
              )}
            </div>
          )}

          {activeTab === 'data' && (
            <div className="space-y-5">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Cadangan & Pemulihan Data (JSON)
                </h3>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  Seluruh data tersimpan otomatis di perangkat ini. Unduh cadangan berkala agar aman bila ganti HP atau browser.
                </p>
                <div className="mt-3 flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={handleExportJson}
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-2 transition-colors"
                  >
                    <Download className="w-4 h-4" />
                    <span>Unduh Cadangan JSON</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold inline-flex items-center gap-2 transition-colors"
                  >
                    <Upload className="w-4 h-4" />
                    <span>Pulihkan dari JSON</span>
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="application/json,.json"
                    onChange={handleImportJson}
                    className="hidden"
                  />
                </div>
              </div>

              <hr className="border-slate-200 dark:border-slate-800" />

              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Pengelolaan Data Awal
                </h3>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Muat ulang data simulasi anonim untuk latihan, atau kosongkan data lokal untuk mulai mencatat kelas Anda sendiri. Reset tidak menghapus Google Sheets, cadangan JSON, atau salinan browser lain.
                </p>
                <div className="mt-3 flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={onRequestResetSeed}
                    className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold inline-flex items-center gap-2 transition-colors"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>Muat Data Contoh</span>
                  </button>
                  <button
                    type="button"
                    onClick={onRequestClearAll}
                    className="min-h-[44px] px-4 py-2 rounded-xl border border-rose-200 dark:border-rose-900/60 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-semibold inline-flex items-center gap-2 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>Kosongkan Semua Data</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
