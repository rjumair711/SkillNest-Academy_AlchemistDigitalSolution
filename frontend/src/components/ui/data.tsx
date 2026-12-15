import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  AlertCircle, ArrowDown, ArrowUp, Bold, CheckCircle2, ChevronLeft, ChevronRight, ChevronsUpDown, File as FileIcon, Italic, Link2, List, ListOrdered, MoreHorizontal, SearchX, UploadCloud, X,
} from 'lucide-react';
import { cn, fmtBytes, sanitizeHtml, uid } from '@/lib/utils';
import { Button, Card, EmptyState, ProgressBar, Skeleton } from './primitives';
import { Dropdown, type MenuItem } from './overlay';
import { api, errorMessage, type UploadTarget } from '@/services/api';

/** Simulates the first fetch of a screen so loading states are visible; replace with real query state. */
export function useInitialLoad(ms = 350) {
  const [loading, setLoading] = useState(true);
  useEffect(() => { const t = setTimeout(() => setLoading(false), ms); return () => clearTimeout(t); }, [ms]);
  return loading;
}

// ---------------- Table ----------------
export interface Column<T> {
  key: string;
  header: string;
  render: (row: T) => ReactNode;
  sort?: (row: T) => string | number;
  className?: string;
}

export function Pagination({ page, pages, total, pageSize, onChange }: { page: number; pages: number; total: number; pageSize: number; onChange: (p: number) => void }) {
  if (total === 0) return null;
  return (
    <div className="flex items-center justify-between gap-3 border-t border-line px-4 py-3 text-[13px] text-muted">
      <span>{(page - 1) * pageSize + 1}–{Math.min(total, page * pageSize)} of {total}</span>
      <div className="flex items-center gap-1">
        <Button variant="secondary" size="icon-sm" icon={ChevronLeft} aria-label="Previous page" disabled={page <= 1} onClick={() => onChange(page - 1)} />
        <span className="px-2 font-medium text-ink">Page {page} of {pages}</span>
        <Button variant="secondary" size="icon-sm" icon={ChevronRight} aria-label="Next page" disabled={page >= pages} onClick={() => onChange(page + 1)} />
      </div>
    </div>
  );
}

export function DataTable<T>({ rows, columns, rowKey, onRowClick, pageSize = 10, loading, empty, card, initialSort }: {
  rows: T[]; columns: Column<T>[]; rowKey: (r: T) => string; onRowClick?: (r: T) => void; pageSize?: number; loading?: boolean;
  empty?: ReactNode; card?: (r: T) => ReactNode; initialSort?: { key: string; dir: 1 | -1 };
}) {
  const [sort, setSort] = useState(initialSort);
  const [page, setPage] = useState(1);
  const sorted = useMemo(() => {
    const col = columns.find((c) => c.key === sort?.key);
    if (!col?.sort || !sort) return rows;
    return [...rows].sort((a, b) => {
      const x = col.sort!(a), y = col.sort!(b);
      return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y))) * sort.dir;
    });
  }, [rows, sort, columns]);
  const pages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const current = Math.min(page, pages);
  const visible = sorted.slice((current - 1) * pageSize, current * pageSize);

  if (loading) return <div className="space-y-3 p-5" aria-busy="true">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-11" />)}</div>;
  if (!rows.length) return <>{empty ?? <EmptyState icon={SearchX} title="No results" description="Try adjusting your search or filters." />}</>;
  return (
    <div>
      {card && <ul className="divide-y divide-line md:hidden">{visible.map((r) => <li key={rowKey(r)} className="p-4">{card(r)}</li>)}</ul>}
      <div className={cn('relative overflow-x-auto', card && 'hidden md:block')}>
        <table className="w-full text-sm">
          <thead className="border-b border-line bg-canvas/60">
            <tr>
              {columns.map((c) => {
                const on = sort?.key === c.key;
                return (
                  <th key={c.key} scope="col" className={cn('th', !c.header && 'sticky right-0 bg-canvas', c.className)} aria-sort={on ? (sort.dir === 1 ? 'ascending' : 'descending') : undefined}>
                    {c.sort ? (
                      <button className="inline-flex items-center gap-1 uppercase tracking-wide hover:text-ink" onClick={() => { setSort(on ? { key: c.key, dir: sort.dir === 1 ? -1 : 1 } : { key: c.key, dir: 1 }); setPage(1); }}>
                        {c.header}{on ? (sort.dir === 1 ? <ArrowUp size={12} /> : <ArrowDown size={12} />) : <ChevronsUpDown size={12} className="opacity-50" />}
                      </button>
                    ) : c.header || <span className="sr-only">Actions</span>}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {visible.map((r) => (
              <tr key={rowKey(r)} className={cn('transition-colors hover:bg-canvas/70', onRowClick && 'cursor-pointer')}
                onClick={(e) => { if (onRowClick && !(e.target as HTMLElement).closest('button,a,input,select,label')) onRowClick(r); }}>
                {columns.map((c) => <td key={c.key} className={cn('td', !c.header && 'sticky right-0 bg-white', c.className)}>{c.render(r)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pagination page={current} pages={pages} total={sorted.length} pageSize={pageSize} onChange={setPage} />
    </div>
  );
}

export function ActionMenu({ items, label = 'Row actions' }: { items: MenuItem[]; label?: string }) {
  return <Dropdown items={items} label={label} trigger={({ toggle, open, ref }) => <Button ref={ref} variant="ghost" size="icon-sm" icon={MoreHorizontal} aria-label={label} aria-haspopup="menu" aria-expanded={open} onClick={toggle} />} />;
}

export function FilterBar({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-2 gap-2 border-b border-line p-4 sm:flex sm:flex-wrap [&>*:first-child]:col-span-2 sm:[&>*:first-child]:w-64">{children}</div>;
}

// ---------------- File upload ----------------
export interface UploadedFile {
  name: string;
  size: number;
  /** Storage path of the uploaded file (private bucket). */
  path?: string;
  /** Public URL (public bucket: thumbnails, avatars). */
  url?: string;
  /** Local object URL for previews in this session (e.g. probing a video's length). */
  previewUrl?: string;
}
interface Pending { id: string; file: File; progress: number; error?: string }

/** Drag-and-drop uploader. Files go straight to Supabase Storage (`target` folder) with real progress. */
export function FileUpload({ value, onChange, accept, multiple = true, maxMB = 50, hint, compact, target }: {
  value: UploadedFile[]; onChange: (f: UploadedFile[]) => void; accept?: string[]; multiple?: boolean; maxMB?: number; hint?: string; compact?: boolean; target: UploadTarget;
}) {
  const [drag, setDrag] = useState(false);
  const [pending, setPending] = useState<Pending[]>([]);
  const input = useRef<HTMLInputElement>(null);
  const latest = useRef({ value, onChange });
  latest.current = { value, onChange };
  const uploads = useRef(new Map<string, AbortController>());
  useEffect(() => { const t = uploads.current; return () => t.forEach((x) => x.abort()); }, []);

  const cancel = (id: string) => {
    uploads.current.get(id)?.abort();
    uploads.current.delete(id);
    setPending((p) => p.filter((x) => x.id !== id));
  };
  const start = (file: File) => {
    const id = uid('up');
    const badType = accept?.length && !accept.some((a) => (a.endsWith('/*') ? file.type.startsWith(a.slice(0, -1)) : file.name.toLowerCase().endsWith(a.toLowerCase())));
    const error = badType ? `Unsupported type. Allowed: ${accept!.join(', ')}` : file.size > maxMB * 1048576 ? `File is larger than ${maxMB} MB` : undefined;
    setPending((p) => [...p, { id, file, progress: 0, error }]);
    if (error) return;
    const ctrl = new AbortController();
    uploads.current.set(id, ctrl);
    api.upload(file, target, (progress) => setPending((p) => p.map((x) => (x.id === id ? { ...x, progress } : x))), ctrl.signal)
      .then((r) => {
        uploads.current.delete(id);
        setPending((p) => p.filter((x) => x.id !== id));
        const done: UploadedFile = { name: file.name, size: file.size, path: r.path, url: r.publicUrl, previewUrl: URL.createObjectURL(file) };
        const next = multiple ? [...latest.current.value, done] : [done];
        latest.current.value = next;
        latest.current.onChange(next);
      })
      .catch((e) => {
        if (ctrl.signal.aborted) return;
        uploads.current.delete(id);
        setPending((p) => p.map((x) => (x.id === id ? { ...x, error: errorMessage(e) } : x)));
      });
  };
  const add = (list: FileList | null) => { if (list) (multiple ? [...list] : [...list].slice(0, 1)).forEach(start); };

  return (
    <div className="space-y-2">
      <button type="button" onClick={() => input.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)} onDrop={(e) => { e.preventDefault(); setDrag(false); add(e.dataTransfer.files); }}
        className={cn('flex w-full flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 text-center transition-colors', compact ? 'py-4' : 'py-8', drag ? 'border-primary bg-primary-50' : 'border-line bg-canvas/50 hover:border-primary-300')}>
        <UploadCloud size={compact ? 20 : 26} className="mb-2 text-primary" />
        <span className="text-[13px] font-medium"><span className="text-primary">Choose {multiple ? 'files' : 'a file'}</span> or drag and drop</span>
        <span className="mt-1 text-xs text-muted">{hint ?? `${accept?.join(', ') ?? 'Any file type'} up to ${maxMB} MB`}</span>
      </button>
      <input ref={input} type="file" className="hidden" multiple={multiple} accept={accept?.join(',')} onChange={(e) => { add(e.target.files); e.target.value = ''; }} aria-label="Upload files" />
      {pending.map((p) => (
        <div key={p.id} className={cn('rounded-lg border p-3', p.error ? 'border-danger/30 bg-danger-soft' : 'border-line')}>
          <div className="flex items-center gap-2 text-[13px]">
            {p.error ? <AlertCircle size={16} className="shrink-0 text-danger" /> : <FileIcon size={16} className="shrink-0 text-muted" />}
            <span className="min-w-0 flex-1 truncate font-medium">{p.file.name}</span>
            {!p.error && <span className="text-xs text-muted">{p.progress}%</span>}
            <button type="button" onClick={() => cancel(p.id)} aria-label={`Remove ${p.file.name}`} className="rounded p-1 text-muted hover:text-danger"><X size={14} /></button>
          </div>
          {p.error ? <p className="mt-1 text-xs text-danger" role="alert">{p.error}</p> : <ProgressBar value={p.progress} size="sm" className="mt-2" label={`Uploading ${p.file.name}`} />}
        </div>
      ))}
      {value.map((f, i) => (
        <div key={`${f.name}-${i}`} className="flex items-center gap-2 rounded-lg border border-line p-3 text-[13px]">
          <CheckCircle2 size={16} className="shrink-0 text-success" />
          <span className="min-w-0 flex-1 truncate font-medium">{f.name}</span>
          <span className="text-xs text-muted">{fmtBytes(f.size)}</span>
          <button type="button" onClick={() => onChange(value.filter((_, j) => j !== i))} aria-label={`Remove ${f.name}`} className="rounded p-1 text-muted hover:text-danger"><X size={14} /></button>
        </div>
      ))}
    </div>
  );
}

// ---------------- Rich text ----------------
export function RichText({ value, onChange, placeholder, label, error }: { value: string; onChange: (html: string) => void; placeholder?: string; label: string; error?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [linking, setLinking] = useState(false);
  const [url, setUrl] = useState('');
  const range = useRef<Range | null>(null);
  useEffect(() => { if (ref.current && ref.current.innerHTML !== value) ref.current.innerHTML = sanitizeHtml(value); }, [value]);
  const emit = () => { const el = ref.current; if (el) onChange(el.textContent?.trim() ? el.innerHTML : ''); };
  const exec = (cmd: string, arg?: string) => { ref.current?.focus(); document.execCommand(cmd, false, arg); emit(); };
  const tools = [
    { cmd: 'bold', icon: Bold, name: 'Bold' }, { cmd: 'italic', icon: Italic, name: 'Italic' },
    { cmd: 'insertUnorderedList', icon: List, name: 'Bulleted list' }, { cmd: 'insertOrderedList', icon: ListOrdered, name: 'Numbered list' },
  ];
  const addLink = () => {
    if (!/^https?:\/\//i.test(url)) return;
    ref.current?.focus();
    const sel = window.getSelection();
    if (range.current) { sel?.removeAllRanges(); sel?.addRange(range.current); }
    if (sel?.isCollapsed) document.execCommand('insertText', false, url);
    else document.execCommand('createLink', false, url);
    emit(); setLinking(false); setUrl('');
  };
  return (
    <div>
      <p className="label">{label}</p>
      <div className={cn('overflow-hidden rounded-lg border bg-white focus-within:border-primary focus-within:shadow-focus', error ? 'border-danger' : 'border-line')}>
        <div className="flex items-center gap-0.5 border-b border-line bg-canvas/60 p-1" role="toolbar" aria-label="Formatting">
          {tools.map((t) => <button key={t.cmd} type="button" aria-label={t.name} title={t.name} onMouseDown={(e) => e.preventDefault()} onClick={() => exec(t.cmd)} className="rounded-md p-2 text-muted hover:bg-white hover:text-ink"><t.icon size={15} /></button>)}
          <button type="button" aria-label="Add link" title="Add link" onMouseDown={(e) => e.preventDefault()} onClick={() => {
            const sel = window.getSelection();
            range.current = sel?.rangeCount && ref.current?.contains(sel.anchorNode) ? sel.getRangeAt(0).cloneRange() : null;
            setLinking(!linking);
          }} className="rounded-md p-2 text-muted hover:bg-white hover:text-ink"><Link2 size={15} /></button>
        </div>
        {linking && (
          <div className="flex gap-2 border-b border-line p-2">
            <input className="input h-8" aria-label="Link URL" placeholder="https://…" value={url} onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addLink(); } }} />
            <Button size="sm" onClick={addLink}>Add</Button>
          </div>
        )}
        <div ref={ref} contentEditable suppressContentEditableWarning role="textbox" aria-multiline="true" aria-label={label} data-placeholder={placeholder} onInput={emit}
          onPaste={(e) => { e.preventDefault(); document.execCommand('insertText', false, e.clipboardData.getData('text/plain')); }}
          className="prose-sn min-h-[130px] px-3 py-2.5 text-sm leading-relaxed outline-none focus-visible:shadow-none" />
      </div>
      {error && <p className="mt-1.5 text-xs font-medium text-danger" role="alert">{error}</p>}
    </div>
  );
}

export function HtmlContent({ html, className }: { html: string; className?: string }) {
  return <div className={cn('prose-sn text-sm leading-relaxed text-ink', className)} dangerouslySetInnerHTML={{ __html: sanitizeHtml(html) }} />;
}

export function NotFoundCard({ title, back }: { title: string; back: string }) {
  return <Card><EmptyState icon={SearchX} title={title} description="It may have been removed, or you may not have access to it." action={<Button to={back} variant="secondary">Go back</Button>} /></Card>;
}
