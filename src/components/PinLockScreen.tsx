import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, ShieldCheck, UserCheck } from 'lucide-react';
import { ActiveSession, AkunBendahara, UserRole } from '../types';
import { needsPinUpgrade, verifyPin } from '../utils/pinSecurity';

interface PinLockScreenProps {
  namaKelasDefault: string;
  namaBendaharaDefault: string;
  adminPinHash: string | null;
  bendaharaList: AkunBendahara[];
  onLoginSuccess: (
    session: ActiveSession,
    upgradedPin?: { target: 'admin' | 'bendahara'; bendaharaId?: string; plainPin: string }
  ) => void;
  onClaimAdminPin: (newAdminPin: string) => Promise<void>;
}

export function PinLockScreen({
  namaKelasDefault,
  namaBendaharaDefault,
  adminPinHash,
  bendaharaList,
  onLoginSuccess,
  onClaimAdminPin,
}: PinLockScreenProps) {
  const activeBendahara = useMemo(
    () => bendaharaList.filter((b) => b.aktif && Boolean(b.pin_hash)),
    [bendaharaList]
  );

  const [roleTab, setRoleTab] = useState<UserRole>(() =>
    activeBendahara.length > 0 ? 'user' : 'admin'
  );
  const [selectedBendaharaId, setSelectedBendaharaId] = useState<string>(
    () => activeBendahara[0]?.id ?? ''
  );

  // Login PIN state
  const [pinInput, setPinInput] = useState('');
  // First-run Admin PIN claim state (ketika PIN Admin belum pernah diatur)
  const [newAdminPin, setNewAdminPin] = useState('');
  const [confirmAdminPin, setConfirmAdminPin] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (
      activeBendahara.length > 0 &&
      !activeBendahara.some((b) => b.id === selectedBendaharaId)
    ) {
      setSelectedBendaharaId(activeBendahara[0].id);
    }
  }, [activeBendahara, selectedBendaharaId]);

  const selectedBendahara = useMemo(
    () => activeBendahara.find((b) => b.id === selectedBendaharaId) ?? null,
    [activeBendahara, selectedBendaharaId]
  );

  const handleSwitchRoleTab = (nextRole: UserRole) => {
    setRoleTab(nextRole);
    setPinInput('');
    setNewAdminPin('');
    setConfirmAdminPin('');
    setError('');
  };

  const handleOperatorLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (!selectedBendahara) {
      setError('Pilih akun bendahara terlebih dahulu.');
      return;
    }
    if (!/^\d{4,6}$/.test(pinInput)) {
      setError('Masukkan PIN 4 hingga 6 angka yang diberikan Admin.');
      return;
    }

    setSubmitting(true);
    try {
      const valid = await verifyPin(pinInput, selectedBendahara.pin_hash);
      if (!valid) {
        setError('PIN bendahara tidak sesuai. Silakan periksa kembali.');
        setPinInput('');
        return;
      }

      setError('');
      onLoginSuccess(
        {
          role: 'user',
          bendaharaId: selectedBendahara.id,
          nama_kelas: selectedBendahara.nama_kelas,
          nama_bendahara: selectedBendahara.nama_bendahara,
        },
        needsPinUpgrade(selectedBendahara.pin_hash)
          ? {
              target: 'bendahara',
              bendaharaId: selectedBendahara.id,
              plainPin: pinInput.trim(),
            }
          : undefined
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    // Alur pengaturan PIN Admin pertama kali (tanpa PIN bawaan hardcoded)
    if (!adminPinHash) {
      if (!/^\d{4,6}$/.test(newAdminPin)) {
        setError('PIN Admin harus terdiri dari 4 hingga 6 angka.');
        return;
      }
      if (newAdminPin !== confirmAdminPin) {
        setError('Konfirmasi PIN Admin tidak cocok.');
        return;
      }
      setSubmitting(true);
      try {
        setError('');
        await onClaimAdminPin(newAdminPin);
        onLoginSuccess({
          role: 'admin',
          bendaharaId: null,
          nama_kelas: namaKelasDefault,
          nama_bendahara: namaBendaharaDefault,
        });
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Gagal menyimpan PIN Admin.'
        );
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (!/^\d{4,6}$/.test(pinInput)) {
      setError('Masukkan PIN Admin 4 hingga 6 angka.');
      return;
    }

    setSubmitting(true);
    try {
      const valid = await verifyPin(pinInput, adminPinHash);
      if (!valid) {
        setError('PIN Admin tidak sesuai. Silakan coba lagi.');
        setPinInput('');
        return;
      }

      setError('');
      onLoginSuccess(
        {
          role: 'admin',
          bendaharaId: null,
          nama_kelas: namaKelasDefault,
          nama_bendahara: namaBendaharaDefault,
        },
        needsPinUpgrade(adminPinHash)
          ? { target: 'admin', plainPin: pinInput.trim() }
          : undefined
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 px-4 py-8">
      <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
        {/* Brand Header */}
        <div className="px-6 py-5 bg-purple-950 text-white border-b border-purple-800/80">
          <p className="text-xs font-semibold uppercase tracking-wider text-amber-300">
            KasKelas · Akses Peran
          </p>
          <h1 className="mt-1 text-xl font-bold tracking-tight text-white">
            Masuk ke Platform KasKelas
          </h1>
          <p className="mt-1 text-xs text-purple-200/90 leading-relaxed">
            Pilih peran Operator (Bendahara) untuk mencatat iuran harian, atau Admin untuk mengelola pengaturan dan akun bendahara.
          </p>
        </div>

        <div className="p-6 space-y-5">
          {/* Role Switcher */}
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/90">
            <button
              type="button"
              onClick={() => handleSwitchRoleTab('user')}
              className={`min-h-[42px] px-3 py-2 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                roleTab === 'user'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <UserCheck className="w-4 h-4 shrink-0" />
              <span>Operator (Bendahara)</span>
            </button>
            <button
              type="button"
              onClick={() => handleSwitchRoleTab('admin')}
              className={`min-h-[42px] px-3 py-2 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                roleTab === 'admin'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>Admin</span>
            </button>
          </div>

          {roleTab === 'user' ? (
            activeBendahara.length === 0 ? (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-4 space-y-3">
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Belum ada akun bendahara aktif
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Admin perlu menambahkan data bendahara (nama kelas, nama bendahara, dan PIN) melalui menu Pengaturan sebelum operator dapat masuk.
                </p>
                <button
                  type="button"
                  onClick={() => handleSwitchRoleTab('admin')}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>Masuk sebagai Admin</span>
                </button>
              </div>
            ) : (
              <form onSubmit={handleOperatorLogin} className="space-y-4">
                <div>
                  <label
                    htmlFor="operator-bendahara-select"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    Pilih Kelas &amp; Bendahara
                  </label>
                  <select
                    id="operator-bendahara-select"
                    value={selectedBendaharaId}
                    onChange={(e) => {
                      setSelectedBendaharaId(e.target.value);
                      if (error) setError('');
                    }}
                    className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-purple-600/30 focus:border-purple-600"
                  >
                    {activeBendahara.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.nama_kelas} — {b.nama_bendahara}
                      </option>
                    ))}
                  </select>
                </div>

                {selectedBendahara && (
                  <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 px-3.5 py-2.5 text-xs">
                    <div className="min-w-0">
                      <span className="block text-slate-500 dark:text-slate-400">
                        Nama Kelas
                      </span>
                      <span className="mt-0.5 block font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {selectedBendahara.nama_kelas}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <span className="block text-slate-500 dark:text-slate-400">
                        Nama Bendahara
                      </span>
                      <span className="mt-0.5 block font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {selectedBendahara.nama_bendahara}
                      </span>
                    </div>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="operator-pin-input"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    PIN Bendahara (dari Admin)
                  </label>
                  <input
                    id="operator-pin-input"
                    type="password"
                    inputMode="numeric"
                    autoFocus
                    maxLength={6}
                    value={pinInput}
                    onChange={(e) => {
                      setPinInput(e.target.value.replace(/\D/g, ''));
                      if (error) setError('');
                    }}
                    placeholder="Masukkan 4–6 digit PIN"
                    className="w-full min-h-[48px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-mono text-lg tracking-widest focus:outline-none focus:ring-2 focus:ring-purple-600/30 focus:border-purple-600"
                  />
                  {error && (
                    <p className="mt-2 text-xs font-medium text-rose-600 dark:text-rose-400">
                      {error}
                    </p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={submitting || pinInput.length < 4}
                  className="w-full min-h-[48px] px-4 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
                >
                  <span>{submitting ? 'Memeriksa PIN...' : 'Masuk sebagai Operator'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            )
          ) : (
            <form onSubmit={handleAdminLogin} className="space-y-4">
              {!adminPinHash ? (
                <>
                  <div className="rounded-xl border border-purple-200 dark:border-purple-900/60 bg-purple-50/70 dark:bg-purple-950/30 px-3.5 py-2.5 text-xs text-purple-900 dark:text-purple-200 leading-relaxed">
                    PIN Admin belum diatur. Buat PIN Admin (4–6 angka) sekarang untuk mengamankan akses Pengaturan dan manajemen Bendahara.
                  </div>

                  <div>
                    <label
                      htmlFor="admin-claim-pin"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                    >
                      Buat PIN Admin Baru (4–6 angka)
                    </label>
                    <input
                      id="admin-claim-pin"
                      type="password"
                      inputMode="numeric"
                      autoFocus
                      maxLength={6}
                      value={newAdminPin}
                      onChange={(e) => {
                        setNewAdminPin(e.target.value.replace(/\D/g, ''));
                        if (error) setError('');
                      }}
                      placeholder="Contoh: 123456"
                      className="w-full min-h-[46px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-mono text-base tracking-widest focus:outline-none focus:ring-2 focus:ring-purple-600/30 focus:border-purple-600"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="admin-claim-confirm"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                    >
                      Ulangi PIN Admin
                    </label>
                    <input
                      id="admin-claim-confirm"
                      type="password"
                      inputMode="numeric"
                      maxLength={6}
                      value={confirmAdminPin}
                      onChange={(e) => {
                        setConfirmAdminPin(e.target.value.replace(/\D/g, ''));
                        if (error) setError('');
                      }}
                      placeholder="Ulangi PIN Admin"
                      className="w-full min-h-[46px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-mono text-base tracking-widest focus:outline-none focus:ring-2 focus:ring-purple-600/30 focus:border-purple-600"
                    />
                  </div>
                </>
              ) : (
                <div>
                  <label
                    htmlFor="admin-pin-input"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    PIN Admin
                  </label>
                  <input
                    id="admin-pin-input"
                    type="password"
                    inputMode="numeric"
                    autoFocus
                    maxLength={6}
                    value={pinInput}
                    onChange={(e) => {
                      setPinInput(e.target.value.replace(/\D/g, ''));
                      if (error) setError('');
                    }}
                    placeholder="Masukkan 4–6 digit PIN Admin"
                    className="w-full min-h-[48px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-mono text-lg tracking-widest focus:outline-none focus:ring-2 focus:ring-purple-600/30 focus:border-purple-600"
                  />
                </div>
              )}

              {error && (
                <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={
                  submitting ||
                  (!adminPinHash
                    ? newAdminPin.length < 4 || confirmAdminPin.length < 4
                    : pinInput.length < 4)
                }
                className="w-full min-h-[48px] px-4 py-2.5 rounded-xl bg-purple-700 hover:bg-purple-800 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
              >
                <span>
                  {submitting
                    ? 'Memproses...'
                    : !adminPinHash
                      ? 'Simpan PIN & Masuk sebagai Admin'
                      : 'Masuk sebagai Admin'}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
