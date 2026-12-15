import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, CheckCircle2, Info, X, XCircle, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from './primitives';

// ---------------- focus trap helper ----------------
function useFocusTrap(open: boolean, ref: React.RefObject<HTMLElement>, onClose: () => void) {
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const el = ref.current;
    const focusables = () => Array.from(el?.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input:not([disabled]),select,textarea,[tabindex]:not([tabindex="-1"]),[contenteditable="true"]') ?? []);
    const first = focusables().find((f) => f.dataset.autofocus !== undefined) ?? focusables()[0];
    setTimeout(() => first?.focus(), 10);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); onClose(); }
      if (e.key === 'Tab') {
        const list = focusables();
        if (!list.length) return;
        const f = list[0]!, l = list[list.length - 1]!;
        if (e.shiftKey && document.activeElement === f) { e.preventDefault(); l.focus(); }
        else if (!e.shiftKey && document.activeElement === l) { e.preventDefault(); f.focus(); }
      }
    };
    document.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = overflow; prev?.focus?.(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
}

// ---------------- Modal ----------------
export function Modal({ open, onClose, title, description, children, footer, size = 'md', className }: {
  open: boolean; onClose: () => void; title: ReactNode; description?: ReactNode; children: ReactNode; footer?: ReactNode; size?: 'sm' | 'md' | 'lg' | 'xl'; className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  useFocusTrap(open, ref, onClose);
  if (!open) return null;
  const w = { sm: 'max-w-md', md: 'max-w-lg', lg: 'max-w-2xl', xl: 'max-w-4xl' }[size];
  return createPortal(
    <div className="print-host fixed inset-0 z-[60] flex items-end justify-center sm:items-center sm:p-4">
      <div className="no-print absolute inset-0 bg-navy/40 animate-fade-in" onClick={onClose} />
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby={titleId}
        className={cn('relative flex max-h-[92vh] w-full flex-col rounded-t-2xl bg-white shadow-pop animate-pop-in sm:rounded-2xl', w, className)}>
        <div className="no-print flex items-start justify-between gap-4 border-b border-line px-6 py-4">
          <div>
            <h2 id={titleId} className="text-[17px] font-bold">{title}</h2>
            {description && <p className="mt-0.5 text-[13px] text-muted">{description}</p>}
          </div>
          <button onClick={onClose} aria-label="Close dialog" className="-mr-2 rounded-lg p-2 text-muted hover:bg-canvas hover:text-ink"><X size={18} /></button>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>
        {footer && <div className="no-print flex flex-wrap justify-end gap-2 border-t border-line bg-canvas/50 px-6 py-3.5 rounded-b-2xl">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

export function ConfirmDialog({ open, onClose, onConfirm, title, description, confirmLabel = 'Confirm', tone = 'danger', loading }: {
  open: boolean; onClose: () => void; onConfirm: () => void; title: string; description: ReactNode; confirmLabel?: string; tone?: 'danger' | 'primary'; loading?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useFocusTrap(open, ref, onClose);
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
      <div className="no-print absolute inset-0 bg-navy/40 animate-fade-in" onClick={onClose} />
      <div ref={ref} role="alertdialog" aria-modal="true" aria-label={title} className="relative w-full max-w-sm rounded-2xl bg-white p-6 shadow-pop animate-pop-in">
        <span className={cn('mb-4 inline-flex h-11 w-11 items-center justify-center rounded-xl', tone === 'danger' ? 'bg-danger-soft text-danger' : 'bg-primary-50 text-primary')}>
          {tone === 'danger' ? <AlertTriangle size={20} /> : <Info size={20} />}
        </span>
        <h2 className="text-[17px] font-bold">{title}</h2>
        <div className="mt-1.5 text-[13px] leading-relaxed text-muted">{description}</div>
        <div className="mt-6 flex gap-2">
          <Button variant="secondary" className="flex-1" onClick={onClose}>Cancel</Button>
          <Button variant={tone === 'danger' ? 'danger' : 'primary'} className="flex-1" onClick={onConfirm} loading={loading}>{confirmLabel}</Button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** Right-hand slide-over panel (details, filters). */
export function Drawer({ open, onClose, title, children, footer, width = 'max-w-md' }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; footer?: ReactNode; width?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useFocusTrap(open, ref, onClose);
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-[60]">
      <div className="absolute inset-0 bg-navy/40 animate-fade-in" onClick={onClose} />
      <div ref={ref} role="dialog" aria-modal="true" aria-label={typeof title === 'string' ? title : 'Panel'} className={cn('absolute right-0 top-0 flex h-full w-full flex-col bg-white shadow-pop animate-pop-in', width)}>
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <h2 className="text-[16px] font-bold">{title}</h2>
          <button onClick={onClose} aria-label="Close panel" className="rounded-lg p-2 text-muted hover:bg-canvas"><X size={18} /></button>
        </div>
        <div className="flex-1 overflow-y-auto p-5">{children}</div>
        {footer && <div className="border-t border-line px-5 py-3.5">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

// ---------------- Toasts ----------------
type ToastKind = 'success' | 'error' | 'info' | 'warning';
interface ToastItem { id: number; kind: ToastKind; title: string; description?: string }
const ToastCtx = createContext<(kind: ToastKind, title: string, description?: string) => void>(() => {});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const push = useCallback((kind: ToastKind, title: string, description?: string) => {
    const id = Date.now() + Math.random();
    setItems((s) => [...s.slice(-3), { id, kind, title, description }]);
    setTimeout(() => setItems((s) => s.filter((t) => t.id !== id)), 4200);
  }, []);
  const icons: Record<ToastKind, [LucideIcon, string]> = {
    success: [CheckCircle2, 'text-success'], error: [XCircle, 'text-danger'], info: [Info, 'text-info'], warning: [AlertTriangle, 'text-warning'],
  };
  return (
    <ToastCtx.Provider value={push}>
      {children}
      {createPortal(
        <div aria-live="polite" className="no-print pointer-events-none fixed bottom-20 right-4 z-[80] flex w-[calc(100%-2rem)] max-w-sm flex-col gap-2 sm:bottom-6">
          {items.map((t) => {
            const [Icon, color] = icons[t.kind];
            return (
              <div key={t.id} role="status" className="pointer-events-auto flex items-start gap-3 rounded-xl border border-line bg-white p-3.5 shadow-pop animate-toast-in">
                <Icon size={19} className={cn('mt-0.5 shrink-0', color)} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold">{t.title}</p>
                  {t.description && <p className="mt-0.5 text-[13px] text-muted">{t.description}</p>}
                </div>
                <button onClick={() => setItems((s) => s.filter((x) => x.id !== t.id))} aria-label="Dismiss notification" className="rounded p-1 text-muted hover:bg-canvas"><X size={14} /></button>
              </div>
            );
          })}
        </div>,
        document.body,
      )}
    </ToastCtx.Provider>
  );
}

export function useToast() {
  const push = useContext(ToastCtx);
  return {
    success: (t: string, d?: string) => push('success', t, d),
    error: (t: string, d?: string) => push('error', t, d),
    info: (t: string, d?: string) => push('info', t, d),
    warning: (t: string, d?: string) => push('warning', t, d),
  };
}

// ---------------- Dropdown menu ----------------
export interface MenuItem { label: string; icon?: LucideIcon; onClick: () => void; danger?: boolean; disabled?: boolean; divider?: boolean }

export function Dropdown({ trigger, items, align = 'right', width = 'w-52', label = 'Open menu', children }: {
  trigger: (props: { open: boolean; toggle: () => void; ref: React.RefObject<HTMLButtonElement> }) => ReactNode;
  items?: MenuItem[]; align?: 'left' | 'right'; width?: string; label?: string; children?: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left?: number; right?: number; up: boolean }>({ top: 0, up: false });
  const wrap = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const place = () => {
      const r = wrap.current?.getBoundingClientRect();
      if (!r) return;
      const up = r.bottom + 280 > window.innerHeight && r.top > 280;
      setPos({ top: up ? r.top - 6 : r.bottom + 6, up, ...(align === 'right' ? { right: window.innerWidth - r.right } : { left: r.left }) });
    };
    place();
    const onDoc = (e: MouseEvent) => { if (!wrap.current?.contains(e.target as Node) && !menu.current?.contains(e.target as Node)) setOpen(false); };
    const onScroll = (e: Event) => { if (!menu.current?.contains(e.target as Node)) place(); };
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', close);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setOpen(false); btn.current?.focus(); }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const list = Array.from(menu.current?.querySelectorAll<HTMLElement>('[role="menuitem"]:not([disabled])') ?? []);
        const i = list.indexOf(document.activeElement as HTMLElement);
        const next = e.key === 'ArrowDown' ? list[(i + 1) % list.length] : list[(i - 1 + list.length) % list.length];
        next?.focus();
      }
    };
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDoc); document.removeEventListener('keydown', onKey); window.removeEventListener('scroll', onScroll, true); window.removeEventListener('resize', close); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  function close() { setOpen(false); }
  return (
    <div ref={wrap} className="relative inline-block">
      {trigger({ open, toggle: () => setOpen((o) => !o), ref: btn })}
      {open && createPortal(
        <div ref={menu} role="menu" aria-label={label}
          style={{ position: 'fixed', top: pos.top, left: pos.left, right: pos.right, transform: pos.up ? 'translateY(-100%)' : undefined }}
          className={cn('z-[75] max-h-[70vh] overflow-y-auto rounded-xl border border-line bg-white p-1 shadow-pop animate-fade-in', width)}>
          {children ? children(close) : items?.map((it, i) => (
            <div key={i}>
              {it.divider && <div className="my-1 h-px bg-line" />}
              <button role="menuitem" disabled={it.disabled} onClick={() => { close(); it.onClick(); }}
                className={cn('flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] font-medium transition-colors disabled:opacity-50',
                  it.danger ? 'text-danger hover:bg-danger-soft' : 'text-ink hover:bg-canvas')}>
                {it.icon && <it.icon size={15} className={it.danger ? '' : 'text-muted'} />}{it.label}
              </button>
            </div>
          ))}
        </div>,
        document.body,
      )}
    </div>
  );
}

// ---------------- Tabs ----------------
export function Tabs<T extends string>({ tabs, value, onChange, className, variant = 'line' }: {
  tabs: { value: T; label: string; count?: number; icon?: LucideIcon }[]; value: T; onChange: (v: T) => void; className?: string; variant?: 'line' | 'pill';
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const onKey = (e: React.KeyboardEvent, i: number) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    const n = e.key === 'ArrowRight' ? (i + 1) % tabs.length : (i - 1 + tabs.length) % tabs.length;
    refs.current[n]?.focus();
    onChange(tabs[n]!.value);
  };
  return (
    <div role="tablist" className={cn('no-scrollbar flex overflow-x-auto', variant === 'line' ? 'gap-6 border-b border-line' : 'gap-1 rounded-xl bg-[#EFF0F5] p-1 w-fit max-w-full', className)}>
      {tabs.map((t, i) => {
        const active = t.value === value;
        return (
          <button key={t.value} ref={(el) => { refs.current[i] = el; }} role="tab" aria-selected={active} tabIndex={active ? 0 : -1}
            onClick={() => onChange(t.value)} onKeyDown={(e) => onKey(e, i)}
            className={cn('inline-flex shrink-0 items-center gap-2 whitespace-nowrap text-[13px] font-medium transition-colors',
              variant === 'line'
                ? cn('-mb-px border-b-2 pb-3 pt-1', active ? 'border-primary text-primary' : 'border-transparent text-muted hover:text-ink')
                : cn('rounded-lg px-3 py-1.5', active ? 'bg-white text-ink shadow-card' : 'text-muted hover:text-ink'))}>
            {t.icon && <t.icon size={15} />}
            {t.label}
            {t.count !== undefined && (
              <span className={cn('rounded-full px-1.5 py-px text-[11px] font-semibold', active ? 'bg-primary-50 text-primary' : 'bg-[#EEF0F5] text-muted')}>{t.count}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}
