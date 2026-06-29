import { CheckCircle2, AlertCircle, X } from 'lucide-react';

export default function Modal({ open, kind = 'success', title, message, onClose }) {
  if (!open) return null;

  const isError = kind === 'error';
  const Icon = isError ? AlertCircle : CheckCircle2;
  const iconColor = isError ? 'text-red-400' : 'text-emerald-400';
  const borderColor = isError ? 'border-red-500/40' : 'border-emerald-500/40';
  const glow = isError
    ? 'shadow-[0_0_40px_-10px_rgba(239,68,68,0.4)]'
    : 'shadow-[0_0_40px_-10px_rgba(52,211,153,0.4)]';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      onClick={onClose}
    >
      <div
        className={`w-full max-w-md rounded-2xl border ${borderColor} ${glow} bg-slate-900 p-6`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start gap-4">
          <Icon className={`mt-0.5 h-7 w-7 shrink-0 ${iconColor}`} />
          <div className="flex-1">
            <h3 className="text-lg font-semibold text-white">{title}</h3>
            <p className="mt-1 text-sm text-slate-300">{message}</p>
          </div>
          <button
            onClick={onClose}
            className="rounded-md p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <button
          onClick={onClose}
          className="mt-5 w-full rounded-xl bg-emerald-500 px-4 py-2.5 font-semibold text-slate-950 transition hover:bg-emerald-400"
        >
          Got it
        </button>
      </div>
    </div>
  );
}
