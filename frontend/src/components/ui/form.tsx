import { forwardRef, useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { AlertCircle, Check, ChevronDown, Search, X } from 'lucide-react';
import { cn } from '@/lib/utils';

export function Field({ label, error, hint, children, required, htmlFor, className }: {
  label?: ReactNode; error?: string; hint?: ReactNode; children: ReactNode; required?: boolean; htmlFor?: string; className?: string;
}) {
  return (
    <div className={className}>
      {label && (
        <label htmlFor={htmlFor} className="label">
          {label}{required && <span className="ml-0.5 text-danger">*</span>}
        </label>
      )}
      {children}
      {error ? (
        <p className="mt-1.5 flex items-center gap-1 text-xs font-medium text-danger" role="alert"><AlertCircle size={13} />{error}</p>
      ) : hint ? <p className="mt-1.5 text-xs text-muted">{hint}</p> : null}
    </div>
  );
}

type InputProps = InputHTMLAttributes<HTMLInputElement> & { label?: ReactNode; error?: string; hint?: ReactNode; leading?: ReactNode; trailing?: ReactNode; fieldClassName?: string };
export const Input = forwardRef<HTMLInputElement, InputProps>(function Input({ label, error, hint, leading, trailing, className, fieldClassName, id, required, ...rest }, ref) {
  const auto = useId();
  const inputId = id ?? auto;
  return (
    <Field label={label} error={error} hint={hint} required={required} htmlFor={inputId} className={fieldClassName}>
      <div className="relative">
        {leading && <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted">{leading}</span>}
        <input
          ref={ref} id={inputId} required={required} aria-invalid={!!error} aria-describedby={error ? `${inputId}-err` : undefined}
          className={cn('input', error && 'input-error', leading ? 'pl-9' : '', trailing ? 'pr-10' : '', className)} {...rest}
        />
        {trailing && <span className="absolute right-2 top-1/2 -translate-y-1/2">{trailing}</span>}
      </div>
    </Field>
  );
});

type SelectProps = SelectHTMLAttributes<HTMLSelectElement> & { label?: ReactNode; error?: string; hint?: ReactNode; options: { value: string; label: string }[]; placeholder?: string; fieldClassName?: string };
export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select({ label, error, hint, options, placeholder, className, fieldClassName, id, required, ...rest }, ref) {
  const auto = useId();
  const selId = id ?? auto;
  return (
    <Field label={label} error={error} hint={hint} required={required} htmlFor={selId} className={fieldClassName}>
      <div className="relative">
        <select ref={ref} id={selId} required={required} aria-invalid={!!error} className={cn('input appearance-none pr-9 cursor-pointer', error && 'input-error', className)} {...rest}>
          {placeholder !== undefined && <option value="">{placeholder}</option>}
          {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
        <ChevronDown size={16} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted" />
      </div>
    </Field>
  );
});

type TextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement> & { label?: ReactNode; error?: string; hint?: ReactNode; fieldClassName?: string };
export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea({ label, error, hint, className, fieldClassName, id, required, rows = 4, ...rest }, ref) {
  const auto = useId();
  const tId = id ?? auto;
  return (
    <Field label={label} error={error} hint={hint} required={required} htmlFor={tId} className={fieldClassName}>
      <textarea ref={ref} id={tId} rows={rows} required={required} aria-invalid={!!error} className={cn('input resize-y', error && 'input-error', className)} {...rest} />
    </Field>
  );
});

export function Checkbox({ checked, onChange, label, description, id, disabled, indeterminate }: {
  checked: boolean; onChange: (v: boolean) => void; label?: ReactNode; description?: ReactNode; id?: string; disabled?: boolean; indeterminate?: boolean;
}) {
  const auto = useId();
  const cid = id ?? auto;
  return (
    <label htmlFor={cid} className={cn('inline-flex cursor-pointer items-start gap-2.5', disabled && 'cursor-not-allowed opacity-60')}>
      <span className="relative mt-[1px] inline-flex">
        <input id={cid} type="checkbox" className="peer sr-only" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} aria-checked={indeterminate ? 'mixed' : checked} />
        <span className={cn('flex h-[18px] w-[18px] items-center justify-center rounded-[5px] border transition-colors peer-focus-visible:shadow-focus',
          checked || indeterminate ? 'border-primary bg-primary text-white' : 'border-[#CDD1DD] bg-white')}>
          {indeterminate ? <span className="h-0.5 w-2 rounded bg-white" /> : checked && <Check size={13} strokeWidth={3} />}
        </span>
      </span>
      {(label || description) && (
        <span>
          {label && <span className="block text-sm font-medium text-ink">{label}</span>}
          {description && <span className="block text-xs text-muted">{description}</span>}
        </span>
      )}
    </label>
  );
}

export function RadioGroup<T extends string>({ value, onChange, options, name, className }: {
  value: T; onChange: (v: T) => void; options: { value: T; label: string; description?: string }[]; name: string; className?: string;
}) {
  return (
    <div role="radiogroup" className={cn('grid gap-2', className)}>
      {options.map((o) => (
        <label key={o.value} className={cn('flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors',
          value === o.value ? 'border-primary bg-primary-50/60' : 'border-line hover:bg-canvas')}>
          <input type="radio" name={name} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} className="peer sr-only" />
          <span className={cn('mt-0.5 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border peer-focus-visible:shadow-focus', value === o.value ? 'border-primary' : 'border-[#CDD1DD]')}>
            {value === o.value && <span className="h-2 w-2 rounded-full bg-primary" />}
          </span>
          <span>
            <span className="block text-sm font-medium">{o.label}</span>
            {o.description && <span className="block text-xs text-muted">{o.description}</span>}
          </span>
        </label>
      ))}
    </div>
  );
}

export function Switch({ checked, onChange, label, description, id }: { checked: boolean; onChange: (v: boolean) => void; label?: ReactNode; description?: ReactNode; id?: string }) {
  const auto = useId();
  const sid = id ?? auto;
  return (
    <div className="flex items-start justify-between gap-4">
      {(label || description) && (
        <label htmlFor={sid} className="cursor-pointer">
          {label && <span className="block text-sm font-medium">{label}</span>}
          {description && <span className="block text-xs text-muted">{description}</span>}
        </label>
      )}
      <button id={sid} type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)}
        className={cn('relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors', checked ? 'bg-primary' : 'bg-[#D5D9E3]')}>
        <span className={cn('inline-block h-5 w-5 rounded-full bg-white shadow transition-transform', checked ? 'translate-x-[22px]' : 'translate-x-0.5')} />
      </button>
    </div>
  );
}

export function SearchInput({ value, onChange, placeholder = 'Search…', className, autoFocus }: { value: string; onChange: (v: string) => void; placeholder?: string; className?: string; autoFocus?: boolean }) {
  return (
    <div className={cn('relative', className)}>
      <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
      <input type="search" value={value} autoFocus={autoFocus} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder}
        className="input pl-9 pr-8 [&::-webkit-search-cancel-button]:hidden" />
      {value && (
        <button type="button" onClick={() => onChange('')} aria-label="Clear search" className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted hover:bg-canvas hover:text-ink">
          <X size={14} />
        </button>
      )}
    </div>
  );
}

/** Compact select used in filter bars. */
export function FilterSelect({ value, onChange, options, label, className }: { value: string; onChange: (v: string) => void; options: { value: string; label: string }[]; label: string; className?: string }) {
  return (
    <div className={cn('relative', className)}>
      <select value={value} onChange={(e) => onChange(e.target.value)} aria-label={label}
        className={cn('h-10 w-full appearance-none rounded-lg border bg-white pl-3 pr-8 text-[13px] font-medium transition-colors focus:border-primary focus:shadow-focus focus:outline-none cursor-pointer',
          value ? 'border-primary/40 text-primary bg-primary-50/40' : 'border-line text-ink hover:border-[#D6D9E4]')}>
        <option value="">{label}</option>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      <ChevronDown size={15} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-muted" />
    </div>
  );
}

/** Simple tag list editor (objectives, requirements, file types). */
export function ListEditor({ items, onChange, placeholder, label }: { items: string[]; onChange: (v: string[]) => void; placeholder: string; label: string }) {
  return (
    <div>
      <p className="label">{label}</p>
      <div className="space-y-2">
        {items.map((it, i) => (
          <div key={i} className="flex items-center gap-2">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-primary-50 text-xs font-semibold text-primary">{i + 1}</span>
            <input className="input h-9" value={it} aria-label={`${label} ${i + 1}`} onChange={(e) => onChange(items.map((x, j) => (j === i ? e.target.value : x)))} />
            <button type="button" aria-label={`Remove ${label} ${i + 1}`} onClick={() => onChange(items.filter((_, j) => j !== i))} className="rounded-md p-2 text-muted hover:bg-danger-soft hover:text-danger"><X size={15} /></button>
          </div>
        ))}
        <button type="button" onClick={() => onChange([...items, ''])} className="text-[13px] font-medium text-primary hover:text-primary-dark">+ {placeholder}</button>
      </div>
    </div>
  );
}
