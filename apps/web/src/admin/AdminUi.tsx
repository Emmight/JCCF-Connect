import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { AlertTriangle, Check, ChevronLeft, ChevronRight, X } from "lucide-react";

export const inputClass =
  "w-full rounded-xl border border-[#e5eae6] bg-white px-4 py-3 text-sm text-[#17251d] outline-none transition placeholder:text-gray-400 focus:border-[#087443] focus:ring-2 focus:ring-[#087443]/15 disabled:bg-gray-50";

/* -------------------------------------------------------------------------- */
/*  Field                                                                      */
/* -------------------------------------------------------------------------- */

export function Field({
  label,
  error,
  hint,
  className = "",
  children,
}: {
  label: string;
  error?: string;
  hint?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={className}>
      <label className="block">
        <span className="mb-2 block text-sm font-medium text-gray-700">{label}</span>
        {children}
      </label>
      {error ? (
        <p role="alert" className="mt-1.5 text-xs text-red-600">
          {error}
        </p>
      ) : hint ? (
        <p className="mt-1.5 text-xs text-gray-400">{hint}</p>
      ) : null}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Toast                                                                      */
/* -------------------------------------------------------------------------- */

type ToastState = { kind: "success" | "error"; text: string } | null;

export function useToast() {
  const [toast, setToast] = useState<ToastState>(null);
  const notify = useCallback((kind: "success" | "error", text: string) => setToast({ kind, text }), []);
  const dismiss = useCallback(() => setToast(null), []);
  return { toast, notify, dismiss };
}

export function Toast({ toast, onClose }: { toast: ToastState; onClose: () => void }) {
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(onClose, toast.kind === "error" ? 6000 : 3500);
    return () => window.clearTimeout(timer);
  }, [toast, onClose]);

  if (!toast) return null;

  return (
    <div
      role={toast.kind === "error" ? "alert" : "status"}
      className={`fixed bottom-5 right-5 z-[200] flex max-w-sm items-start gap-3 rounded-xl px-4 py-3 text-sm text-white shadow-lg ${
        toast.kind === "error" ? "bg-red-600" : "bg-[#063d29]"
      }`}
    >
      {toast.kind === "error" ? (
        <AlertTriangle size={18} className="mt-0.5 shrink-0" />
      ) : (
        <Check size={18} className="mt-0.5 shrink-0 text-[#F7D94A]" />
      )}
      <span>{toast.text}</span>
      <button type="button" onClick={onClose} aria-label="Dismiss" className="ml-1 opacity-70 hover:opacity-100">
        <X size={15} />
      </button>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Confirm dialog                                                             */
/* -------------------------------------------------------------------------- */

export function ConfirmDialog({
  title,
  message,
  confirmLabel,
  danger = false,
  busy = false,
  onConfirm,
  onCancel,
}: {
  title: string;
  message: string;
  confirmLabel: string;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCancel();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onCancel]);

  return (
    <div
      className="fixed inset-0 z-[150] flex items-center justify-center bg-black/50 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onCancel();
      }}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-label={title}
        className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl"
      >
        <h3 className="font-semibold text-[#17251d]">{title}</h3>
        <p className="mt-2 text-sm leading-6 text-gray-500">{message}</p>
        <div className="mt-6 flex justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-xl border border-[#e5eae6] px-4 py-2.5 text-sm font-semibold text-gray-600 hover:bg-gray-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className={`rounded-xl px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60 ${
              danger ? "bg-red-600 hover:bg-red-700" : "bg-[#087443] hover:bg-[#063d29]"
            }`}
          >
            {busy ? "Working…" : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Modal shell (Esc, backdrop click, scroll lock, focus on open)              */
/* -------------------------------------------------------------------------- */

export function Modal({
  title,
  subtitle,
  onRequestClose,
  paused = false,
  children,
}: {
  title: string;
  subtitle?: string;
  /** Called for Esc, the backdrop and the X button. The parent decides whether to confirm first. */
  onRequestClose: () => void;
  /** Set while a confirm dialog sits on top so Esc only closes that. */
  paused?: boolean;
  children: ReactNode;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onRequestClose);
  closeRef.current = onRequestClose;

  useEffect(() => {
    const trigger = document.activeElement as HTMLElement | null;
    panelRef.current
      ?.querySelector<HTMLElement>("input:not([type=file]):not([type=hidden]), select, textarea")
      ?.focus();
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
      trigger?.focus?.();
    };
  }, []);

  useEffect(() => {
    if (paused) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeRef.current();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [paused]);

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-black/50 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onRequestClose();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="my-auto w-full max-w-2xl rounded-2xl bg-white shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-[#edf0ed] px-5 py-5 sm:px-7">
          <div>
            <h2 className="font-semibold text-[#17251d]">{title}</h2>
            {subtitle && <p className="mt-1 text-xs text-gray-400">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onRequestClose}
            className="rounded-lg p-2 text-gray-400 hover:bg-gray-100"
            aria-label="Close"
          >
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  List helpers                                                               */
/* -------------------------------------------------------------------------- */

export function FilterChips({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: string; label: string; count: number }[];
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="group" aria-label={label}>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={selected}
            onClick={() => onChange(option.value)}
            className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-medium capitalize transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087443] ${
              selected
                ? "border-[#087443] bg-[#eaf5ee] text-[#087443]"
                : "border-[#e5eae6] bg-white text-gray-500 hover:border-[#b8d6c2]"
            }`}
          >
            {option.label}
            <span className="ml-1.5 text-gray-400">{option.count}</span>
          </button>
        );
      })}
    </div>
  );
}

export function Pagination({
  page,
  pageSize,
  total,
  onPage,
}: {
  page: number;
  pageSize: number;
  total: number;
  onPage: (page: number) => void;
}) {
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);

  return (
    <div className="flex items-center justify-between border-t border-[#edf0ed] px-5 py-3.5 text-xs text-gray-400">
      <span>
        {total === 0 ? "No records" : `Showing ${from}–${to} of ${total}`}
      </span>
      {pageCount > 1 && (
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onPage(page - 1)}
            disabled={page <= 1}
            aria-label="Previous page"
            className="rounded-lg border border-[#e5eae6] p-1.5 text-gray-500 hover:border-[#087443] hover:text-[#087443] disabled:opacity-40"
          >
            <ChevronLeft size={15} />
          </button>
          <span className="px-2">
            Page {page} of {pageCount}
          </span>
          <button
            type="button"
            onClick={() => onPage(page + 1)}
            disabled={page >= pageCount}
            aria-label="Next page"
            className="rounded-lg border border-[#e5eae6] p-1.5 text-gray-500 hover:border-[#087443] hover:text-[#087443] disabled:opacity-40"
          >
            <ChevronRight size={15} />
          </button>
        </div>
      )}
    </div>
  );
}

export function BulkBar({
  count,
  onClear,
  children,
}: {
  count: number;
  onClear: () => void;
  children: ReactNode;
}) {
  if (count === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-3 border-b border-[#d9eadf] bg-[#eaf5ee] px-5 py-3 text-sm">
      <span className="font-semibold text-[#063d29]">{count} selected</span>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
      <button type="button" onClick={onClear} className="ml-auto text-xs font-semibold text-gray-500 hover:text-[#063d29]">
        Clear selection
      </button>
    </div>
  );
}

export function downloadCsv(filename: string, rows: string[][]) {
  const escape = (value: string) => `"${value.replace(/"/g, '""')}"`;
  const blob = new Blob([rows.map((row) => row.map(escape).join(",")).join("\r\n")], {
    type: "text/csv;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}