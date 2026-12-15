import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Loader2, TrendingDown, TrendingUp, type LucideIcon } from 'lucide-react';
import { cn, initials } from '@/lib/utils';
import { useStore } from '@/store/AppStore';

// ---------------- Button ----------------
type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'soft' | 'dark';
type Size = 'sm' | 'md' | 'lg' | 'icon' | 'icon-sm';
const variants: Record<Variant, string> = {
  primary: 'bg-primary text-white hover:bg-primary-dark shadow-[0_1px_2px_rgba(67,53,201,.3)]',
  secondary: 'bg-white text-ink border border-line hover:bg-canvas hover:border-[#DCDFE8]',
  ghost: 'text-ink hover:bg-canvas',
  danger: 'bg-danger text-white hover:bg-[#D44343]',
  soft: 'bg-primary-50 text-primary hover:bg-primary-100',
  dark: 'bg-navy text-white hover:bg-navy-800',
};
const sizes: Record<Size, string> = {
  sm: 'h-8 px-3 text-[13px] gap-1.5 rounded-lg',
  md: 'h-10 px-4 text-sm gap-2 rounded-lg',
  lg: 'h-11 px-5 text-sm gap-2 rounded-xl',
  icon: 'h-10 w-10 rounded-lg',
  'icon-sm': 'h-8 w-8 rounded-lg',
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  icon?: LucideIcon;
  iconRight?: LucideIcon;
  to?: string;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', size = 'md', loading, icon: Icon, iconRight: IconRight, className, children, disabled, to, type = 'button', ...rest },
  ref,
) {
  const cls = cn(
    'inline-flex items-center justify-center font-medium whitespace-nowrap transition-all duration-150 select-none',
    'disabled:opacity-55 disabled:pointer-events-none active:scale-[.98]',
    variants[variant], sizes[size], className,
  );
  const iconSize = size === 'sm' || size === 'icon-sm' ? 15 : 17;
  const content = (
    <>
      {loading ? <Loader2 size={iconSize} className="animate-spin" /> : Icon ? <Icon size={iconSize} strokeWidth={2} /> : null}
      {children}
      {IconRight && !loading ? <IconRight size={iconSize} strokeWidth={2} /> : null}
    </>
  );
  if (to) return <Link to={to} className={cls}>{content}</Link>;
  return (
    <button ref={ref} type={type} className={cls} disabled={disabled || loading} {...rest}>
      {content}
    </button>
  );
});

// ---------------- Badge ----------------
export type Tone = 'neutral' | 'primary' | 'success' | 'warning' | 'danger' | 'info';
const tones: Record<Tone, string> = {
  neutral: 'bg-[#F1F2F6] text-[#4D556B]',
  primary: 'bg-primary-50 text-primary',
  success: 'bg-success-soft text-success',
  warning: 'bg-warning-soft text-warning-ink',
  danger: 'bg-danger-soft text-danger',
  info: 'bg-info-soft text-info',
};
const dots: Record<Tone, string> = {
  neutral: 'bg-[#9AA1B4]', primary: 'bg-primary', success: 'bg-success', warning: 'bg-warning', danger: 'bg-danger', info: 'bg-info',
};
export function Badge({ tone = 'neutral', dot, children, className }: { tone?: Tone; dot?: boolean; children: ReactNode; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs font-medium whitespace-nowrap', tones[tone], className)}>
      {dot && <span className={cn('h-1.5 w-1.5 rounded-full', dots[tone])} />}
      {children}
    </span>
  );
}

const STATUS: Record<string, [string, Tone]> = {
  active: ['Active', 'success'], inactive: ['Inactive', 'neutral'], graduated: ['Graduated', 'primary'],
  published: ['Published', 'success'], draft: ['Draft', 'neutral'], archived: ['Archived', 'warning'], scheduled: ['Scheduled', 'info'],
  upcoming: ['Upcoming', 'info'], completed: ['Completed', 'primary'], closed: ['Closed', 'neutral'],
  paid: ['Full Paid', 'success'], installment: ['Installment Plan', 'info'], pending: ['Pending Dues', 'danger'],
  submitted: ['Submitted', 'info'], under_review: ['Under Review', 'warning'], graded: ['Graded', 'success'], late: ['Late Submission', 'danger'],
  overdue: ['Overdue', 'danger'], not_submitted: ['Pending', 'warning'],
  present: ['Present', 'success'], absent: ['Absent', 'danger'],
  excellent: ['Excellent', 'success'], on_track: ['On Track', 'info'], at_risk: ['At Risk', 'danger'],
  on_leave: ['On Leave', 'warning'], verified: ['Verified', 'success'],
};
export function StatusBadge({ status, label }: { status: string; label?: string }) {
  const [text, tone] = STATUS[status] ?? [status, 'neutral' as Tone];
  return <Badge tone={tone} dot>{label ?? text}</Badge>;
}

// ---------------- Avatar ----------------
const AVATAR_BG = ['#5546E8', '#16A36A', '#E2683C', '#3995DB', '#C2418B', '#0F9A9A', '#8B5CF6', '#D99A1E'];
export function Avatar({ name, id, src, size = 36, className, ring }: { name: string; id?: string; src?: string; size?: number; className?: string; ring?: boolean }) {
  const { avatars } = useStore();
  const url = src ?? (id ? avatars[id] : undefined);
  const key = (id ?? name).split('').reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
  const bg = AVATAR_BG[key % AVATAR_BG.length];
  return (
    <span
      className={cn('relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full font-semibold text-white', ring && 'ring-2 ring-white', className)}
      style={{ width: size, height: size, fontSize: Math.max(10, size * 0.36), background: url ? undefined : bg }}
      aria-hidden={!url}
    >
      {url ? <img src={url} alt={name} className="h-full w-full object-cover" /> : initials(name)}
    </span>
  );
}

export function AvatarStack({ people, max = 4, size = 28 }: { people: { id: string; name: string }[]; max?: number; size?: number }) {
  const shown = people.slice(0, max);
  return (
    <div className="flex items-center -space-x-2">
      {shown.map((p) => <Avatar key={p.id} id={p.id} name={p.name} size={size} ring />)}
      {people.length > max && (
        <span className="inline-flex items-center justify-center rounded-full bg-canvas text-[11px] font-semibold text-muted ring-2 ring-white" style={{ width: size, height: size }}>
          +{people.length - max}
        </span>
      )}
    </div>
  );
}

// ---------------- Card ----------------
export function Card({ children, className, ...rest }: { children: ReactNode; className?: string } & React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('card', className)} {...rest}>{children}</div>;
}
export function CardHeader({ title, subtitle, action, className }: { title: ReactNode; subtitle?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn('flex items-start justify-between gap-3 px-5 pt-5 pb-3', className)}>
      <div className="min-w-0">
        <h3 className="section-title">{title}</h3>
        {subtitle && <p className="subtle mt-0.5">{subtitle}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
export function CardLink({ to, children = 'View all' }: { to: string; children?: ReactNode }) {
  return <Link to={to} className="text-[13px] font-medium text-primary hover:text-primary-dark">{children}</Link>;
}

// ---------------- Page header ----------------
export function PageHeader({ title, subtitle, actions, breadcrumbs }: {
  title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; breadcrumbs?: { label: string; to?: string }[];
}) {
  return (
    <div className="mb-6">
      {breadcrumbs && (
        <nav aria-label="Breadcrumb" className="mb-2 flex flex-wrap items-center gap-1.5 text-[13px] text-muted">
          {breadcrumbs.map((b, i) => (
            <span key={i} className="flex items-center gap-1.5">
              {i > 0 && <span className="text-[#C5C9D6]">/</span>}
              {b.to ? <Link to={b.to} className="hover:text-ink">{b.label}</Link> : <span className="text-ink font-medium">{b.label}</span>}
            </span>
          ))}
        </nav>
      )}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-[22px] font-bold leading-tight sm:text-2xl">{title}</h1>
          {subtitle && <p className="mt-1 text-[14px] text-muted">{subtitle}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </div>
  );
}

// ---------------- KPI ----------------
export function KpiCard({ icon: Icon, label, value, delta, deltaLabel = 'vs last month', tone = 'primary', to, footer }: {
  icon: LucideIcon; label: string; value: ReactNode; delta?: number; deltaLabel?: string; tone?: Tone; to?: string; footer?: ReactNode;
}) {
  const iconTone: Record<Tone, string> = {
    primary: 'bg-primary-50 text-primary', success: 'bg-success-soft text-success', warning: 'bg-warning-soft text-warning-ink',
    danger: 'bg-danger-soft text-danger', info: 'bg-info-soft text-info', neutral: 'bg-canvas text-ink',
  };
  const up = (delta ?? 0) >= 0;
  const body = (
    <div className="card card-pad group h-full transition-all hover:border-[#DCDFE8] hover:shadow-pop">
      <div className="flex items-start justify-between">
        <span className={cn('inline-flex h-10 w-10 items-center justify-center rounded-xl', iconTone[tone])}><Icon size={19} /></span>
        {delta !== undefined && (
          <span className={cn('inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-semibold', up ? 'bg-success-soft text-success' : 'bg-danger-soft text-danger')}>
            {up ? <TrendingUp size={13} /> : <TrendingDown size={13} />}{Math.abs(delta)}%
          </span>
        )}
      </div>
      <p className="mt-4 text-[13px] font-medium text-muted">{label}</p>
      <p className="mt-1 font-display text-[26px] font-bold leading-none tracking-tight text-ink">{value}</p>
      {footer ?? (delta !== undefined && <p className="mt-2 text-xs text-muted">{deltaLabel}</p>)}
    </div>
  );
  return to ? <Link to={to} className="block rounded-xl">{body}</Link> : body;
}

// ---------------- Progress ----------------
export function ProgressBar({ value, tone = 'primary', size = 'md', className, label }: { value: number; tone?: Tone; size?: 'sm' | 'md' | 'lg'; className?: string; label?: string }) {
  const bar: Record<Tone, string> = { primary: 'bg-primary', success: 'bg-success', warning: 'bg-warning', danger: 'bg-danger', info: 'bg-info', neutral: 'bg-muted' };
  const h = size === 'sm' ? 'h-1.5' : size === 'lg' ? 'h-2.5' : 'h-2';
  const v = Math.max(0, Math.min(100, value));
  return (
    <div className={cn('w-full overflow-hidden rounded-full bg-[#EEF0F5]', h, className)} role="progressbar" aria-valuenow={v} aria-valuemin={0} aria-valuemax={100} aria-label={label ?? 'Progress'}>
      <div className={cn('h-full rounded-full transition-[width] duration-500 ease-out', bar[tone])} style={{ width: `${v}%` }} />
    </div>
  );
}

export function ProgressRing({ value, size = 64, stroke = 6, tone = '#5546E8', children, track = '#EEF0F5' }: { value: number; size?: number; stroke?: number; tone?: string; children?: ReactNode; track?: string }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(100, value));
  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }} role="progressbar" aria-valuenow={v} aria-valuemin={0} aria-valuemax={100}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} stroke={track} strokeWidth={stroke} fill="none" />
        <circle cx={size / 2} cy={size / 2} r={r} stroke={tone} strokeWidth={stroke} fill="none" strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c - (v / 100) * c} style={{ transition: 'stroke-dashoffset .6s ease' }} />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center">{children ?? <span className="text-xs font-bold">{v}%</span>}</span>
    </div>
  );
}

export const progressTone = (v: number): Tone => (v >= 75 ? 'success' : v >= 45 ? 'primary' : v >= 25 ? 'warning' : 'danger');

// ---------------- Feedback ----------------
export function Spinner({ size = 18, className }: { size?: number; className?: string }) {
  return <Loader2 size={size} className={cn('animate-spin text-primary', className)} aria-label="Loading" />;
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('relative overflow-hidden rounded-md bg-[#EEF0F5] before:absolute before:inset-0 before:-translate-x-full before:animate-shimmer before:bg-gradient-to-r before:from-transparent before:via-white/60 before:to-transparent', className)} />;
}

export function EmptyState({ icon: Icon, title, description, action, className, compact }: { icon: LucideIcon; title: string; description?: string; action?: ReactNode; className?: string; compact?: boolean }) {
  return (
    <div className={cn('flex flex-col items-center justify-center text-center', compact ? 'py-8 px-4' : 'py-14 px-6', className)}>
      <span className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-primary-50 text-primary"><Icon size={22} /></span>
      <h3 className="text-[15px] font-semibold">{title}</h3>
      {description && <p className="mt-1 max-w-sm text-[13px] text-muted">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Divider({ className }: { className?: string }) {
  return <div className={cn('h-px bg-line', className)} />;
}

export function SectionLabel({ children }: { children: ReactNode }) {
  return <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">{children}</p>;
}

export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: ReactNode }) {
  return (
    <div>
      <p className="text-xs font-medium text-muted">{label}</p>
      <p className="mt-1 text-[15px] font-semibold text-ink">{value}</p>
      {hint && <p className="text-xs text-muted">{hint}</p>}
    </div>
  );
}
