import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { X, Loader2, Inbox, AlertTriangle, CheckCircle2, ChevronLeft, ChevronRight } from 'lucide-react';

export const cx = (...a) => a.filter(Boolean).join(' ');

const BADGE = {
  PENDING: 'bg-amber-100 text-amber-800', APPROVED: 'bg-green-100 text-green-800', REJECTED: 'bg-red-100 text-red-800',
  AVAILABLE: 'bg-emerald-50 text-emerald-700', OCCUPIED: 'bg-blue-100 text-blue-800', INACTIVE: 'bg-slate-200 text-slate-600',
  ISSUED: 'bg-blue-100 text-blue-800', REDEEMED: 'bg-green-100 text-green-800', CANCELLED: 'bg-slate-200 text-red-700',
  OPEN: 'bg-green-100 text-green-800', DRAFT: 'bg-slate-200 text-slate-700', CLOSED: 'bg-amber-100 text-amber-800', COMPLETED: 'bg-indigo-100 text-indigo-800',
  SELECTED: 'bg-green-100 text-green-800', NOT_SELECTED: 'bg-slate-200 text-slate-700', ACCEPTED: 'bg-green-100 text-green-800', MATCHED: 'bg-green-100 text-green-800',
};
export const Badge = ({ s, children }) => <span className={cx('badge', BADGE[s] || 'bg-slate-100 text-slate-700')}>{children || String(s).replace('_', ' ')}</span>;

export const Spinner = ({ className }) => <Loader2 className={cx('h-5 w-5 animate-spin text-brand-600', className)} aria-label="Loading" />;
export const Skeleton = ({ className }) => <div className={cx('animate-pulse rounded-lg bg-slate-200', className)} />;
export const SkeletonRows = ({ n = 4 }) => <div className="space-y-2">{Array.from({ length: n }, (_, i) => <Skeleton key={i} className="h-10" />)}</div>;

export const Empty = ({ title = 'Nothing here yet', hint, children }) => (
  <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
    <Inbox className="h-8 w-8 text-slate-400" />
    <p className="font-semibold">{title}</p>
    {hint && <p className="max-w-sm text-sm text-slate-500">{hint}</p>}
    {children}
  </div>
);

export const ErrorBox = ({ message, onRetry }) => (
  <div role="alert" className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
    <div className="flex-1">{message}</div>
    {onRetry && <button className="btn-ghost btn-sm" onClick={onRetry}>Try again</button>}
  </div>
);

/** Render fetch state once: skeleton while loading, error box, or the children. */
export const Async = ({ state, rows = 4, children }) =>
  state.loading && !state.data ? <SkeletonRows n={rows} /> : state.error ? <ErrorBox message={state.error} onRetry={state.reload} /> : children;

export const Field = ({ label, error, hint, children, className }) => (
  <label className={cx('block', className)}>
    {label && <span className="mb-1 block text-sm font-medium text-slate-700">{label}</span>}
    {children}
    {hint && !error && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}
    {error && <span role="alert" className="mt-1 block text-xs font-medium text-red-600">{error}</span>}
  </label>
);

export const Button = ({ loading, children, className = 'btn-primary', ...p }) => (
  <button {...p} disabled={loading || p.disabled} className={className}>
    {loading && <Loader2 className="h-4 w-4 animate-spin" />}{children}
  </button>
);

export function Modal({ open, onClose, title, children, wide }) {
  useEffect(() => {
    if (!open) return;
    const h = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={title} className={cx('max-h-[92vh] w-full overflow-y-auto rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl', wide ? 'sm:max-w-3xl' : 'sm:max-w-lg')}>
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-lg font-bold">{title}</h2>
          <button onClick={onClose} className="rounded-lg p-1 hover:bg-slate-100" aria-label="Close"><X className="h-5 w-5" /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function ConfirmDialog({ open, title, message, confirmLabel = 'Confirm', danger, onConfirm, onClose, children }) {
  const [busy, setBusy] = useState(false);
  return (
    <Modal open={open} onClose={onClose} title={title}>
      <p className="text-sm text-slate-600">{message}</p>
      {children}
      <div className="mt-5 flex justify-end gap-2">
        <button className="btn-ghost" onClick={onClose}>Cancel</button>
        <Button className={danger ? 'btn-danger' : 'btn-primary'} loading={busy} onClick={async () => { setBusy(true); try { await onConfirm(); } finally { setBusy(false); } }}>{confirmLabel}</Button>
      </div>
    </Modal>
  );
}

export const StatCard = ({ label, value, icon: Icon, tone = 'text-brand-600' }) => (
  <div className="card flex items-center gap-4">
    {Icon && <div className={cx('rounded-xl bg-slate-100 p-3', tone)}><Icon className="h-5 w-5" /></div>}
    <div><div className="text-2xl font-extrabold">{value ?? '-'}</div><div className="text-xs text-slate-500">{label}</div></div>
  </div>
);

export function Table({ cols, rows, empty, rowKey = 'id' }) {
  if (!rows?.length) return empty || <Empty />;
  return (
    <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
      <table className="min-w-full divide-y divide-slate-200">
        <thead className="bg-slate-50"><tr>{cols.map((c) => <th key={c.h} className="th">{c.h}</th>)}</tr></thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((r, i) => <tr key={r[rowKey] ?? i} className="hover:bg-slate-50">{cols.map((c) => <td key={c.h} className="td">{c.r(r)}</td>)}</tr>)}
        </tbody>
      </table>
    </div>
  );
}

export const Pagination = ({ meta, onPage }) =>
  meta && meta.totalPages > 1 ? (
    <div className="mt-3 flex items-center justify-between text-sm text-slate-600">
      <span>Page {meta.page} of {meta.totalPages} ({meta.total} total)</span>
      <div className="flex gap-2">
        <button className="btn-ghost btn-sm" disabled={meta.page <= 1} onClick={() => onPage(meta.page - 1)}><ChevronLeft className="h-4 w-4" />Prev</button>
        <button className="btn-ghost btn-sm" disabled={meta.page >= meta.totalPages} onClick={() => onPage(meta.page + 1)}>Next<ChevronRight className="h-4 w-4" /></button>
      </div>
    </div>
  ) : null;

const ToastCtx = createContext(null);
export const useToast = () => useContext(ToastCtx);
export function ToastProvider({ children }) {
  const [items, setItems] = useState([]);
  const push = useCallback((kind, message) => {
    const id = Math.random();
    setItems((s) => [...s, { id, kind, message }]);
    setTimeout(() => setItems((s) => s.filter((x) => x.id !== id)), 4500);
  }, []);
  const api = { success: (m) => push('ok', m), error: (m) => push('err', m) };
  return (
    <ToastCtx.Provider value={api}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 top-4 z-[60] flex flex-col items-center gap-2 px-4" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} className={cx('pointer-events-auto flex max-w-md items-center gap-2 rounded-xl px-4 py-3 text-sm font-medium text-white shadow-lg', t.kind === 'ok' ? 'bg-emerald-600' : 'bg-red-600')}>
            {t.kind === 'ok' ? <CheckCircle2 className="h-4 w-4" /> : <AlertTriangle className="h-4 w-4" />}{t.message}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

/** Run an async action with loading state + toast feedback. */
export function useAction() {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const run = async (fn, successMsg) => {
    setBusy(true);
    try { const r = await fn(); if (successMsg) toast.success(successMsg); return r; }
    catch (e) { toast.error(e.userMessage || 'Something went wrong'); return null; }
    finally { setBusy(false); }
  };
  return [run, busy];
}

export const EventSelect = ({ events, value, onChange }) => (
  <select className="input max-w-xs" value={value || ''} onChange={(e) => onChange(Number(e.target.value))} aria-label="Select event">
    {!events?.length && <option value="">No events</option>}
    {events?.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
  </select>
);
