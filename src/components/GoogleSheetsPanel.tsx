import React, { useState } from 'react';
import {
  FileSpreadsheet,
  ExternalLink,
  UploadCloud,
  DownloadCloud,
  Plus,
  Link2,
  LogOut,
  Unlink,
  Loader2,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { GoogleSheetLink } from '../types';
import { formatWaktuLog } from '../utils/dateAndFormat';
import { sanitizeGoogleSheetUrl } from '../utils/security';
import { GoogleSignInButton } from './GoogleSignInButton';

interface GoogleSheetsPanelProps {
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

export function GoogleSheetsPanel({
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
}: GoogleSheetsPanelProps) {
  const [expanded, setExpanded] = useState(!googleSheet);
  const [sheetInput, setSheetInput] = useState('');
  const safeSheetUrl = googleSheet
    ? sanitizeGoogleSheetUrl(googleSheet.spreadsheetUrl, googleSheet.spreadsheetId)
    : null;

  const handleLinkSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!sheetInput.trim()) return;
    onLinkExistingSpreadsheet(sheetInput.trim());
    setSheetInput('');
  };

  return (
    <section
      aria-label="Database Google Sheets"
      className="no-print bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden"
    >
      {/* Header bar selalu ringkas */}
      <div className="px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <FileSpreadsheet className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Database Google Sheets
              </h2>
              <span
                className={`text-xs font-semibold ${
                  isAuthenticated && googleSheet
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : isAuthenticated
                      ? 'text-teal-700 dark:text-teal-400'
                      : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {isAuthenticated && googleSheet
                  ? 'Terhubung'
                  : isAuthenticated
                    ? 'Akun aktif · Pilih/buat sheet'
                    : googleSheet
                      ? 'Perlu masuk Google'
                      : 'Belum terhubung'}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              {googleSheet ? (
                <>
                  {googleSheet.spreadsheetTitle}
                  {googleSheet.lastSyncedAt && (
                    <> · Sinkron {formatWaktuLog(googleSheet.lastSyncedAt)}</>
                  )}
                </>
              ) : (
                'Simpan data Siswa, Pembayaran, Rekap, Cashflow, Bendahara, Pengaturan & Riwayat ke Google Sheets'
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {!isAuthenticated ? (
            <GoogleSignInButton onClick={onSignIn} loading={isLoggingIn} />
          ) : googleSheet ? (
            <>
              <button
                type="button"
                onClick={onSyncToSheet}
                disabled={isSyncing}
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                {isSyncing ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <UploadCloud className="w-3.5 h-3.5" />
                )}
                <span>Sinkron ke Sheet</span>
              </button>
              {isAdmin && safeSheetUrl && (
                <a
                  href={safeSheetUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Buka Sheet</span>
                </a>
              )}
            </>
          ) : null}

          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-label={expanded ? 'Sembunyikan panel Google Sheets' : 'Tampilkan opsi Google Sheets'}
            className="min-h-[40px] min-w-[40px] rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-center transition-colors"
          >
            {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Detail & Aksi Google Sheets */}
      {expanded && (
        <div className="px-4 sm:px-6 py-4 border-t border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 space-y-4">
          {!isAuthenticated ? (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed max-w-2xl">
                Masuk dengan akun Google Anda untuk menyinkronkan database berisi 8 lembar kerja:{' '}
                <strong className="text-slate-800 dark:text-slate-200">
                  Siswa, Pembayaran, Rekap Mingguan, Rekap Bulanan, Cashflow, Bendahara, Pengaturan, dan Riwayat
                </strong>
                . PIN Admin dan Bendahara tetap tersimpan aman secara lokal di perangkat (tidak pernah ditulis ke Google Sheets).
              </div>
              {googleSheet && isAdmin && (
                <button
                  type="button"
                  onClick={onDisconnectSheet}
                  className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-white dark:hover:bg-slate-800 whitespace-nowrap self-start sm:self-center"
                >
                  Hapus Tautan Sheet
                </button>
              )}
            </div>
          ) : !googleSheet ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
                <span>
                  Masuk sebagai{' '}
                  <strong className="text-slate-900 dark:text-slate-100">{userEmail}</strong>
                </span>
                <button
                  type="button"
                  onClick={onSignOut}
                  className="text-rose-600 dark:text-rose-400 hover:underline inline-flex items-center gap-1 font-medium"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Keluar Google</span>
                </button>
              </div>

              {!isAdmin ? (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Belum ada spreadsheet yang ditautkan. Pengaturan pembuatan atau penautan Google Sheets dikelola oleh <strong className="text-slate-900 dark:text-slate-100">Admin</strong>.
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        Buat Database Google Sheet Baru
                      </h3>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                        Otomatis membuat file Google Sheets baru di akun Anda lengkap dengan tab{' '}
                        <strong>Siswa</strong>, <strong>Pembayaran</strong>,{' '}
                        <strong>Rekap Mingguan</strong>, <strong>Rekap Bulanan</strong>,{' '}
                        <strong>Cashflow</strong>, <strong>Bendahara</strong>,{' '}
                        <strong>Pengaturan</strong>, dan <strong>Riwayat</strong>.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={onCreateSpreadsheet}
                      disabled={isSyncing}
                      className="min-h-[44px] px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors w-full sm:w-fit"
                    >
                      {isSyncing ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Plus className="w-4 h-4" />
                      )}
                      <span>Buat Database Google Sheet</span>
                    </button>
                  </div>

                  <form
                    onSubmit={handleLinkSubmit}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col justify-between gap-3"
                  >
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        Hubungkan Spreadsheet yang Sudah Ada
                      </h3>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        Tempel tautan Google Sheets yang memang ingin diakses aplikasi. Saat menghubungkan, data aplikasi akan ditulis ke tab database dengan nama yang sama; gunakan sheet kosong/khusus dan buat cadangan dahulu.
                      </p>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={sheetInput}
                        onChange={(e) => setSheetInput(e.target.value)}
                        placeholder="https://docs.google.com/spreadsheets/d/..."
                        className="flex-1 min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600"
                      />
                      <button
                        type="submit"
                        disabled={isSyncing || !sheetInput.trim()}
                        className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-slate-200 disabled:opacity-50 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                      >
                        <Link2 className="w-4 h-4" />
                        <span>Hubungkan</span>
                      </button>
                    </div>
                  </form>
                </div>
              )}
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs text-slate-600 dark:text-slate-400 space-y-1">
                <p>
                  Akun Google:{' '}
                  <strong className="text-slate-900 dark:text-slate-100">{userEmail}</strong>
                </p>
                <p>
                  Tab database: <strong className="text-slate-800 dark:text-slate-200">Siswa</strong> ·{' '}
                  <strong className="text-slate-800 dark:text-slate-200">Pembayaran</strong> ·{' '}
                  <strong className="text-slate-800 dark:text-slate-200">Rekap Mingguan</strong> ·{' '}
                  <strong className="text-slate-800 dark:text-slate-200">Rekap Bulanan</strong> ·{' '}
                  <strong className="text-slate-800 dark:text-slate-200">Cashflow</strong> ·{' '}
                  <strong className="text-slate-800 dark:text-slate-200">Bendahara</strong> ·{' '}
                  <strong className="text-slate-800 dark:text-slate-200">Pengaturan</strong> ·{' '}
                  <strong className="text-slate-800 dark:text-slate-200">Riwayat</strong>
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {isAdmin
                    ? 'PIN Admin & Bendahara tetap tersimpan aman secara lokal dan tidak pernah dikirim ke Google Sheets.'
                    : 'Sinkronisasi dan pengambilan data operator hanya mengelola data sesuai kelas Anda; PIN tetap tersimpan lokal.'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={onPullFromSheet}
                  disabled={isSyncing}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <DownloadCloud className="w-3.5 h-3.5" />
                  <span>Ambil Data dari Sheet</span>
                </button>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={onDisconnectSheet}
                    disabled={isSyncing}
                    className="min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-white dark:hover:bg-slate-800 text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                  >
                    <Unlink className="w-3.5 h-3.5" />
                    <span>Ganti Sheet</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onSignOut}
                  className="min-h-[40px] px-3 py-2 rounded-xl border border-rose-200 dark:border-rose-900/60 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Keluar</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
