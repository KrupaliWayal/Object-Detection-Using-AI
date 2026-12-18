import { AlertCircle, CheckCircle2, X } from "lucide-react";

export default function Toast({ toast, onClose }) {
  if (!toast) {
    return null;
  }

  const isError = toast.type === "error";

  return (
    <div className="fixed bottom-5 right-5 z-50 flex max-w-sm items-center gap-3 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 shadow-[var(--shadow-md)]">
      {isError ? (
        <AlertCircle size={18} className="shrink-0 text-[var(--danger)]" />
      ) : (
        <CheckCircle2 size={18} className="shrink-0 text-[var(--success)]" />
      )}
      <span className="text-[14px] text-[var(--text-primary)]">{toast.message}</span>
      <button
        type="button"
        onClick={onClose}
        aria-label="Dismiss notification"
        className="ml-1 rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
      >
        <X size={15} />
      </button>
    </div>
  );
}
