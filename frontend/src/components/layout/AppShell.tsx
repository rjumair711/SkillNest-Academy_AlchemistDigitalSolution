import { Suspense, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Bell, ChevronDown, CloudOff, CircleHelp, LogOut, Menu, PanelLeftClose, PanelLeftOpen, Search, Settings, X } from 'lucide-react';
import { NAVIGATION } from '@/config/navigation';
import { useMe, useStore } from '@/store/AppStore';
import { instructorScope, studentAssignments, unreadMessages } from '@/lib/selectors';
import { cn, timeAgo } from '@/lib/utils';
import type { AppData, AuthUser, Role } from '@/types';
import { Avatar, Button, EmptyState, Skeleton, Spinner } from '@/components/ui/primitives';
import { Dropdown, Modal } from '@/components/ui/overlay';

export function Logo({ dark, compact }: { dark?: boolean; compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <img src="/favicon.svg" alt="" className="h-8 w-8" />
      <span className={cn('font-display text-lg font-extrabold tracking-tight', dark ? 'text-white' : 'text-ink', compact && 'sr-only')}>SkillNest</span>
    </span>
  );
}

/** Full-page state while the session and the user's data load. */
export function SessionGate({ children }: { children: ReactNode }) {
  const { status, loadError, load, signOut } = useStore();
  if (status === 'loading') return <div className="flex min-h-screen flex-col items-center justify-center gap-4" role="status"><Logo /><Spinner size={22} /><span className="sr-only">Loading your academy</span></div>;
  if (status === 'error') return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <EmptyState icon={CloudOff} title="We couldn't load your data" description={loadError ?? 'Please try again.'}
        action={<div className="flex gap-2"><Button onClick={() => void load().catch(() => {})}>Try again</Button><Button variant="secondary" onClick={() => void signOut()}>Sign out</Button></div>} />
    </div>
  );
  return <>{children}</>;
}

export function RequireRole({ role }: { role: Role }) {
  const { user, status } = useStore();
  const loc = useLocation();
  if (status === 'loading' || status === 'error') return <SessionGate>{null}</SessionGate>;
  if (!user) return <Navigate to="/login" replace state={{ from: loc.pathname }} />;
  if (user.role !== role) return <Navigate to="/unauthorized" replace />;
  return <AppShell />;
}

// ---------------- Global search ----------------
interface Hit { label: string; sub: string; to: string; group: string }

/** Search is limited to what the signed-in role can open. */
function buildIndex(d: AppData, u: AuthUser): Hit[] {
  const course = (id: string) => d.courses.find((c) => c.id === id)?.title ?? '';
  if (u.role === 'admin') return [
    ...d.students.map((s) => ({ group: 'Students', label: s.name, sub: `${s.code} · ${s.email}`, to: `/admin/students/${s.id}` })),
    ...d.courses.map((c) => ({ group: 'Courses', label: c.title, sub: c.category, to: `/admin/courses/${c.id}` })),
    ...d.batches.map((b) => ({ group: 'Batches', label: b.name, sub: course(b.courseId), to: `/admin/batches/${b.id}` })),
    ...d.instructors.map((i) => ({ group: 'Instructors', label: i.name, sub: i.specialization, to: '/admin/instructors' })),
    ...d.assignments.map((a) => ({ group: 'Assignments', label: a.title, sub: course(a.courseId), to: `/admin/batches/${a.batchId}` })),
    ...d.announcements.map((a) => ({ group: 'Announcements', label: a.title, sub: 'Announcement', to: '/admin/announcements' })),
  ];
  if (u.role === 'instructor') {
    const s = instructorScope(d, u.id);
    return [
      ...s.students.map((x) => ({ group: 'Students', label: x.name, sub: x.code, to: `/instructor/students/${x.id}` })),
      ...s.courses.map((c) => ({ group: 'Courses', label: c.title, sub: c.category, to: `/instructor/courses/${c.id}` })),
      ...s.batches.map((b) => ({ group: 'Batches', label: b.name, sub: course(b.courseId), to: `/instructor/batches/${b.id}` })),
      ...s.assignments.map((a) => ({ group: 'Assignments', label: a.title, sub: course(a.courseId), to: `/instructor/assignments/${a.id}` })),
      ...d.announcements.filter((a) => a.authorId === u.id).map((a) => ({ group: 'Announcements', label: a.title, sub: 'Announcement', to: '/instructor/announcements' })),
    ];
  }
  const me = d.students.find((s) => s.id === u.id);
  if (!me) return [];
  return [
    ...me.enrollments.map((e) => ({ group: 'Courses', label: course(e.courseId), sub: d.batches.find((b) => b.id === e.batchId)?.name ?? '', to: `/student/learn/${e.courseId}` })),
    ...studentAssignments(d, me).map((a) => ({ group: 'Assignments', label: a.title, sub: course(a.courseId), to: `/student/assignments/${a.id}` })),
  ];
}

function GlobalSearch({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { data } = useStore();
  const me = useMe();
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const [active, setActive] = useState(0);
  const index = useMemo(() => (open ? buildIndex(data, me) : []), [open, data, me]);
  useEffect(() => { if (open) { setQ(''); setActive(0); } }, [open]);
  const term = q.trim().toLowerCase();
  const counts: Record<string, number> = {};
  const hits = index.filter((h) => {
    if (term && !`${h.label} ${h.sub}`.toLowerCase().includes(term)) return false;
    counts[h.group] = (counts[h.group] ?? 0) + 1;
    return counts[h.group]! <= (term ? 5 : 2);
  });
  const go = (h?: Hit) => { if (h) { onClose(); nav(h.to); } };
  return (
    <Modal open={open} onClose={onClose} title="Search SkillNest">
      <input data-autofocus className="input" aria-label="Search" placeholder="Search by name, code or topic…" value={q}
        onChange={(e) => { setQ(e.target.value); setActive(0); }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(a + 1, hits.length - 1)); }
          if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
          if (e.key === 'Enter') go(hits[active]);
        }} />
      <div className="mt-3 max-h-[50vh] overflow-y-auto">
        {!hits.length && <EmptyState compact icon={Search} title="No matches" description="Try a different name or keyword." />}
        {hits.map((h, i) => (
          <div key={`${h.group}-${h.to}-${h.label}`}>
            {hits[i - 1]?.group !== h.group && <p className="px-2 pb-1 pt-3 text-xs font-semibold text-muted">{h.group}</p>}
            <button onMouseEnter={() => setActive(i)} onClick={() => go(h)} className={cn('w-full rounded-lg px-3 py-2 text-left', i === active && 'bg-primary-50')}>
              <span className="block truncate text-sm font-medium">{h.label}</span><span className="block truncate text-xs text-muted">{h.sub}</span>
            </button>
          </div>
        ))}
      </div>
    </Modal>
  );
}

// ---------------- Sidebar ----------------
function NavList({ collapsed, onNavigate }: { collapsed?: boolean; onNavigate?: () => void }) {
  const { data } = useStore();
  const me = useMe();
  const [closed, setClosed] = useState<string[]>([]);
  const counts = { messages: unreadMessages(data, me.id), notifications: data.notifications.filter((n) => n.userId === me.id && !n.read).length };
  return (
    <nav aria-label="Main" className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
      {NAVIGATION[me.role].map((g) => {
        const hide = !collapsed && closed.includes(g.label);
        return (
          <div key={g.label}>
            {!collapsed && (
              <button aria-expanded={!hide} onClick={() => setClosed((c) => (hide ? c.filter((x) => x !== g.label) : [...c, g.label]))} className="mb-1 flex w-full items-center justify-between px-3 text-xs font-medium text-[#8E97B5] hover:text-white">
                {g.label}<ChevronDown size={13} className={cn('transition-transform', hide && '-rotate-90')} />
              </button>
            )}
            {!hide && (
              <ul className="space-y-0.5">
                {g.items.map((it) => {
                  const n = it.badge ? counts[it.badge] : 0;
                  return (
                    <li key={it.to}>
                      <NavLink to={it.to} end={it.to === `/${me.role}`} onClick={onNavigate} title={collapsed ? it.label : undefined} aria-label={it.label}
                        className={({ isActive }) => cn('relative flex h-10 items-center gap-3 rounded-lg px-3 text-[13px] font-medium transition-colors', collapsed && 'justify-center', isActive ? 'bg-primary text-white' : 'text-[#B9C0D6] hover:bg-navy-800 hover:text-white')}>
                        <it.icon size={18} strokeWidth={1.9} className="shrink-0" />
                        {!collapsed && <span className="flex-1 truncate">{it.label}</span>}
                        {n > 0 && (collapsed ? <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-danger" /> : <span className="rounded-full bg-white/15 px-1.5 text-[11px] font-semibold text-white">{n}</span>)}
                      </NavLink>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        );
      })}
    </nav>
  );
}

// ---------------- Notifications ----------------
function NotificationMenu() {
  const { data, actions } = useStore();
  const me = useMe();
  const nav = useNavigate();
  const mine = data.notifications.filter((n) => n.userId === me.id);
  const unread = mine.filter((n) => !n.read).length;
  return (
    <Dropdown width="w-[min(360px,calc(100vw-24px))]" label="Notifications" trigger={({ toggle, open, ref }) => (
      <button ref={ref} onClick={toggle} aria-expanded={open} aria-label={`Notifications, ${unread} unread`} className="relative rounded-lg p-2.5 text-muted hover:bg-canvas hover:text-ink">
        <Bell size={19} />
        {unread > 0 && <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-bold text-white">{unread}</span>}
      </button>
    )}>
      {(close) => (
        <div>
          <div className="flex items-center justify-between px-3 py-2">
            <p className="font-semibold">Notifications</p>
            {unread > 0 && <button onClick={() => actions.markAllNotificationsRead(me.id)} className="text-xs font-medium text-primary">Mark all as read</button>}
          </div>
          {!mine.length && <EmptyState compact icon={Bell} title="You're all caught up" />}
          {mine.slice(0, 5).map((n) => (
            <button key={n.id} role="menuitem" onClick={() => { actions.markNotificationRead(n.id); close(); if (n.link) nav(n.link); }} className="flex w-full gap-2.5 rounded-lg px-3 py-2.5 text-left hover:bg-canvas">
              <span className={cn('mt-1.5 h-2 w-2 shrink-0 rounded-full', n.read ? 'bg-transparent' : 'bg-primary')} />
              <span className="min-w-0">
                <span className="block text-[13px] font-medium">{n.title}</span>
                <span className="line-clamp-2 text-xs text-muted">{n.body}</span>
                <span className="mt-0.5 block text-xs capitalize text-muted">{n.category} · {timeAgo(n.at)}</span>
              </span>
            </button>
          ))}
          <button onClick={() => { close(); nav(`/${me.role}/notifications`); }} className="mt-1 w-full border-t border-line px-3 py-2.5 text-center text-[13px] font-medium text-primary">View all notifications</button>
        </div>
      )}
    </Dropdown>
  );
}

// ---------------- Shell ----------------
function AppShell() {
  const { signOut, data, saving } = useStore();
  const me = useMe();
  const nav = useNavigate();
  const loc = useLocation();
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('skillnest:sidebar') === '1');
  const [drawer, setDrawer] = useState(false);
  const [search, setSearch] = useState(false);
  const [help, setHelp] = useState(false);
  useEffect(() => { localStorage.setItem('skillnest:sidebar', collapsed ? '1' : '0'); }, [collapsed]);
  useEffect(() => { setDrawer(false); window.scrollTo(0, 0); }, [loc.pathname]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setSearch(true); }
      if (e.key === 'Escape') setDrawer(false);
    };
    document.addEventListener('keydown', k);
    return () => document.removeEventListener('keydown', k);
  }, []);
  const items = NAVIGATION[me.role].flatMap((g) => g.items);
  const here = [...items].sort((a, b) => b.to.length - a.to.length).find((i) => loc.pathname === i.to || (i.to !== `/${me.role}` && loc.pathname.startsWith(`${i.to}/`)));
  const title = here?.label ?? (loc.pathname.endsWith('notifications') ? 'Notifications' : 'Course');
  const unread = unreadMessages(data, me.id);
  const logout = () => { void signOut().then(() => nav('/login')); };
  return (
    <div className="min-h-screen">
      <a href="#main" className="sr-only z-[90] rounded-lg bg-white px-4 py-2 focus:not-sr-only focus:fixed focus:left-3 focus:top-3">Skip to content</a>
      <aside className={cn('fixed inset-y-0 left-0 z-40 hidden flex-col bg-navy transition-[width] duration-200 lg:flex', collapsed ? 'w-[72px]' : 'w-60')}>
        <div className={cn('flex h-16 items-center px-5', collapsed && 'justify-center px-0')}><Link to={`/${me.role}`} aria-label="SkillNest home"><Logo dark compact={collapsed} /></Link></div>
        <NavList collapsed={collapsed} />
        <button onClick={() => setCollapsed(!collapsed)} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} className={cn('m-3 flex h-10 items-center gap-3 rounded-lg px-3 text-[13px] text-[#B9C0D6] hover:bg-navy-800 hover:text-white', collapsed && 'justify-center')}>
          {collapsed ? <PanelLeftOpen size={18} /> : <><PanelLeftClose size={18} />Collapse</>}
        </button>
      </aside>

      {drawer && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation">
          <div className="absolute inset-0 bg-navy/50" onClick={() => setDrawer(false)} />
          <div className="absolute inset-y-0 left-0 flex w-[272px] flex-col bg-navy animate-slide-in">
            <div className="flex h-16 items-center justify-between px-5">
              <Logo dark />
              <button autoFocus onClick={() => setDrawer(false)} aria-label="Close navigation" className="rounded-lg p-2 text-white"><X size={19} /></button>
            </div>
            <NavList onNavigate={() => setDrawer(false)} />
          </div>
        </div>
      )}

      <div className={cn('transition-[padding] duration-200', collapsed ? 'lg:pl-[72px]' : 'lg:pl-60')}>
        <header className="no-print sticky top-0 z-30 flex h-16 items-center gap-2 border-b border-line bg-white px-4 sm:px-6">
          <button onClick={() => setDrawer(true)} aria-label="Open navigation" className="-ml-2 rounded-lg p-2.5 hover:bg-canvas lg:hidden"><Menu size={20} /></button>
          <p className="truncate font-display text-[15px] font-bold">{title}</p>
          <span role="status" aria-live="polite" className={cn('hidden items-center gap-1.5 text-xs text-muted transition-opacity sm:inline-flex', saving ? 'opacity-100' : 'opacity-0')}>{saving && <><Spinner size={12} />Saving…</>}</span>
          <div className="ml-auto flex items-center gap-1">
            <button onClick={() => setSearch(true)} className="mr-2 hidden h-10 w-64 items-center gap-2 rounded-lg border border-line bg-canvas px-3 text-[13px] text-muted hover:border-[#D6D9E4] md:flex">
              <Search size={16} />Search<kbd className="ml-auto rounded border border-line bg-white px-1.5 text-[11px]">Ctrl K</kbd>
            </button>
            <button onClick={() => setSearch(true)} aria-label="Search" className="rounded-lg p-2.5 text-muted hover:bg-canvas md:hidden"><Search size={19} /></button>
            <button onClick={() => setHelp(true)} aria-label="Help and support" className="hidden rounded-lg p-2.5 text-muted hover:bg-canvas hover:text-ink sm:block"><CircleHelp size={19} /></button>
            <NotificationMenu />
            <Dropdown label="Account" items={[
              { label: 'Profile & settings', icon: Settings, onClick: () => nav(`/${me.role}/settings`) },
              { label: 'Help & support', icon: CircleHelp, onClick: () => setHelp(true) },
              { label: 'Log out', icon: LogOut, onClick: logout, danger: true, divider: true },
            ]} trigger={({ toggle, open, ref }) => (
              <button ref={ref} onClick={toggle} aria-expanded={open} aria-label="Account menu" className="ml-1 flex items-center gap-2.5 rounded-lg p-1 hover:bg-canvas sm:pr-2">
                <Avatar id={me.id} name={me.name} size={34} />
                <span className="hidden text-left sm:block"><span className="block max-w-[130px] truncate text-[13px] font-semibold leading-tight">{me.name}</span><span className="block text-xs capitalize text-muted">{me.role}</span></span>
                <ChevronDown size={15} className="hidden text-muted sm:block" />
              </button>
            )} />
          </div>
        </header>
        <main id="main" tabIndex={-1} className={cn('mx-auto w-full max-w-[1440px] px-4 py-6 outline-none sm:px-6 lg:px-8 focus-visible:shadow-none', me.role === 'student' && 'pb-24 lg:pb-8')}>
          <Suspense fallback={<div className="space-y-4"><Skeleton className="h-8 w-60" /><Skeleton className="h-72" /></div>}><Outlet /></Suspense>
        </main>
      </div>

      {me.role === 'student' && (
        <nav aria-label="Quick navigation" className="no-print fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-line bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
          {items.filter((i) => i.bottom).map((i) => (
            <NavLink key={i.to} to={i.to} end={i.to === '/student'} className={({ isActive }) => cn('relative flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-medium', isActive ? 'text-primary' : 'text-muted')}>
              <i.icon size={20} />{i.label.replace('My ', '')}
              {i.badge && unread > 0 && <span className="absolute right-[28%] top-2.5 h-2 w-2 rounded-full bg-danger" />}
            </NavLink>
          ))}
          <button onClick={() => setDrawer(true)} className="flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-medium text-muted"><Menu size={20} />More</button>
        </nav>
      )}

      <GlobalSearch open={search} onClose={() => setSearch(false)} />
      <Modal open={help} onClose={() => setHelp(false)} title="Help & support" footer={<Button onClick={() => { setHelp(false); nav(`/${me.role}/messages`); }}>Open messages</Button>}>
        <ul className="space-y-4 text-sm">
          <li><p className="font-semibold">Find anything quickly</p><p className="text-muted">Press Ctrl K (or ⌘ K) to search from any page.</p></li>
          <li><p className="font-semibold">Talk to the academy</p><p className="text-muted">Use Messages to reach {me.role === 'student' ? 'your instructors or an administrator' : me.role === 'instructor' ? 'your students or an administrator' : 'any student or instructor'}.</p></li>
          <li><p className="font-semibold">Start the demo over</p><p className="text-muted">Settings → Account restores the original sample data.</p></li>
        </ul>
      </Modal>
    </div>
  );
}
