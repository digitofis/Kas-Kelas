import React, { useState } from 'react';
import { Lock, ArrowRight } from 'lucide-react';
import { verifyPin } from '../utils/pinSecurity';

interface PinLockScreenProps {
  namaKelas: string;
  expectedPin: string;
  onUnlock: (enteredPin: string) => void;
}

export function PinLockScreen({ namaKelas, expectedPin, onUnlock }: PinLockScreenProps) {
  const [input, setInput] = useState('');
  const [error, setError] = useState('');

  const [isChecking, setIsChecking] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsChecking(true);
    const valid = await verifyPin(input.trim(), expectedPin);
    setIsChecking(false);
    if (valid) {
      setError('');
      onUnlock(input.trim());
    } else {
      setError('PIN yang dimasukkan tidak sesuai. Silakan coba lagi.');
      setInput('');
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 px-4 py-8">
      <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-8 shadow-sm">
        <div className="w-12 h-12 rounded-xl bg-teal-50 dark:bg-teal-950/60 flex items-center justify-center text-teal-700 dark:text-teal-400 mb-5">
          <Lock className="w-6 h-6" />
        </div>
        <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
          KasKelas Terkunci
        </h1>
        <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
          Masukkan PIN bendahara untuk membuka catatan iuran {namaKelas}.
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label
              htmlFor="pin-unlock-input"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            >
              PIN Bendahara
            </label>
            <input
              id="pin-unlock-input"
              type="password"
              inputMode="numeric"
              autoFocus
              maxLength={6}
              value={input}
              onChange={(e) => {
                setInput(e.target.value.replace(/\D/g, ''));
                if (error) setError('');
              }}
              placeholder="Masukkan 4–6 digit PIN"
              className="w-full min-h-[48px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-mono text-lg tracking-widest focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600"
            />
            {error && (
              <p className="mt-2 text-xs font-medium text-rose-600 dark:text-rose-400">
                {error}
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={input.length < 4 || isChecking}
            className="w-full min-h-[48px] px-4 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
          >
            <span>{isChecking ? 'Memeriksa…' : 'Buka Aplikasi'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
