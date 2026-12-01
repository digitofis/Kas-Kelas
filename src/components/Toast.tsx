import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

export interface ToastMessage {
  id: number;
  type: 'success' | 'error' | 'info';
  text: string;
}

interface ToastProps {
  toast: ToastMessage | null;
  onClose: () => void;
}

export function Toast({ toast, onClose }: ToastProps) {
  if (!toast) return null;

  const iconMap = {
    success: <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />,
    error: <AlertCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0" />,
    info: <Info className="w-5 h-5 text-teal-600 dark:text-teal-400 shrink-0" />,
  };

  return (
    <div
      role="status"
      aria-live="polite"
      className="no-print fixed top-16 md:top-5 right-4 left-4 sm:left-auto sm:w-96 z-50 pointer-events-auto"
    >
      <div className="flex items-start gap-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-lg shadow-slate-900/10 px-4 py-3.5 text-sm text-slate-800 dark:text-slate-100">
        {iconMap[toast.type]}
        <p className="flex-1 leading-snug">{toast.text}</p>
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup pesan"
          className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 p-0.5 rounded-md transition-colors shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
