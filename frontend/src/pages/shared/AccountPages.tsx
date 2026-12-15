import { useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Award, Bell, BookOpen, Clock, CreditCard, LogOut, Megaphone, MessageSquare, Settings2, X, type LucideIcon } from 'lucide-react';
import { useMe, useStore } from '@/store/AppStore';
import { defaultPrefs } from '@/data/demo';
import { api, errorMessage } from '@/services/api';
import { authService } from '@/services/authService';
import { cn, isEmail, timeAgo } from '@/lib/utils';
import type { NotificationCategory } from '@/types';
import { Avatar, Badge, Button, Card, CardHeader, EmptyState, PageHeader } from '@/components/ui/primitives';
import { Input, Switch, Textarea } from '@/components/ui/form';
import { Tabs, useToast } from '@/components/ui/overlay';
import { PasswordRules, passwordRules } from '@/pages/auth/AuthPages';

const CATEGORY: Record<NotificationCategory, [string, LucideIcon, string]> = {
  course: ['Course updates', BookOpen, 'bg-primary-50 text-primary'], announcement: ['Announcements', Megaphone, 'bg-info-soft text-info'],
  deadline: ['Assignment deadlines', Clock, 'bg-warning-soft text-warning-ink'], message: ['Messages', MessageSquare, 'bg-primary-50 text-primary'],
  fee: ['Fees', CreditCard, 'bg-danger-soft text-danger'], achievement: ['Achievements', Award, 'bg-success-soft text-success'], system: ['System', Settings2, 'bg-canvas text-ink'],
};

export function NotificationsPage() {
  const { data, actions } = useStore();
  const me = useMe();
  const nav = useNavigate();
  const [cat, setCat] = useState<'all' | 'unread' | NotificationCategory>('all');
  const mine = data.notifications.filter((n) => n.userId === me.id);
  const unread = mine.filter((n) => !n.read).length;
  const cats = (Object.keys(CATEGORY) as NotificationCategory[]).filter((c) => mine.some((n) => n.category === c));
  const shown = mine.filter((n) => cat === 'all' || (cat === 'unread' ? !n.read : n.category === cat));
  return (
    <>
      <PageHeader title="Notifications" subtitle={unread ? `${unread} unread` : "You're all caught up."} actions={<Button variant="secondary" disabled={!unread} onClick={() => actions.markAllNotificationsRead(me.id)}>Mark all as read</Button>} />
      <div className="no-scrollbar mb-4 flex gap-2 overflow-x-auto p-1">
        {(['all', 'unread', ...cats] as const).map((c) => <button key={c} aria-pressed={cat === c} onClick={() => setCat(c)} className={cn('chip shrink-0', cat === c && 'chip-active')}>{c === 'all' ? 'All' : c === 'unread' ? 'Unread' : CATEGORY[c][0]}</button>)}
      </div>
      <Card>
        {!shown.length && <EmptyState icon={Bell} title="Nothing here" description="New notifications will appear here." />}
        <ul className="divide-y divide-line">
          {shown.map((n) => {
            const [label, Icon, tone] = CATEGORY[n.category];
            return (
              <li key={n.id} className={cn('flex gap-3 p-4 sm:px-5', !n.read && 'bg-primary-50/40')}>
                <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl', tone)}><Icon size={18} /></span>
                <button className="min-w-0 flex-1 text-left" onClick={() => { actions.markNotificationRead(n.id); if (n.link) nav(n.link); }}>
                  <span className="flex flex-wrap items-center gap-2"><span className="font-semibold">{n.title}</span>{!n.read && <Badge tone="primary">New</Badge>}</span>
                  <span className="mt-0.5 block text-[13px] text-muted">{n.body}</span><span className="mt-1 block text-xs text-muted">{label} · {timeAgo(n.at)}</span>
                </button>
                <div className="flex shrink-0 items-start">
                  <Button variant="ghost" size="sm" className="hidden sm:inline-flex" onClick={() => actions.markNotificationRead(n.id, !n.read)}>{n.read ? 'Mark unread' : 'Mark read'}</Button>
                  <Button variant="ghost" size="icon-sm" icon={X} aria-label={`Delete notification: ${n.title}`} onClick={() => actions.deleteNotification(n.id)} />
                </div>
              </li>
            );
          })}
        </ul>
      </Card>
    </>
  );
}

type Tab = 'profile' | 'password' | 'notifications' | 'account';
export function SettingsPage() {
  const { data, actions, avatars, signOut } = useStore();
  const me = useMe();
  const nav = useNavigate();
  const toast = useToast();
  const [tab, setTab] = useState<Tab>('profile');
  const [uploading, setUploading] = useState(false);
  const [pwBusy, setPwBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const record = data.admins.find((x) => x.id === me.id) ?? data.instructors.find((x) => x.id === me.id) ?? data.students.find((x) => x.id === me.id);
  const instructor = data.instructors.find((x) => x.id === me.id);
  const [form, setForm] = useState({ name: me.name, email: me.email, phone: record?.phone ?? '', bio: instructor?.bio ?? '' });
  const [errors, setErrors] = useState<{ name?: string; email?: string }>({});
  const [pw, setPw] = useState({ current: '', next: '', confirm: '' });
  const [pwErr, setPwErr] = useState<{ current?: string; next?: string; confirm?: string }>({});
  const prefs = data.prefs[me.id] ?? defaultPrefs();

  const save = (e: FormEvent) => {
    e.preventDefault();
    const x: typeof errors = {};
    if (!form.name.trim()) x.name = 'Enter your name.';
    if (!isEmail(form.email)) x.email = 'Enter a valid email address.';
    setErrors(x);
    if (Object.keys(x).length) return;
    void actions.updateProfile(me.id, { ...form, email: form.email.trim().toLowerCase(), bio: instructor ? form.bio : undefined }).then((ok) => { if (ok) toast.success('Profile saved'); });
  };
  const savePw = (e: FormEvent) => {
    e.preventDefault();
    const x: typeof pwErr = {};
    if (!pw.current) x.current = 'Enter your current password.';
    if (!passwordRules(pw.next).every((r) => r.ok)) x.next = 'Your password needs to meet every rule below.';
    if (pw.next !== pw.confirm) x.confirm = "Passwords don't match.";
    setPwErr(x);
    if (Object.keys(x).length) return;
    setPwBusy(true);
    void authService.changePassword(me.email, pw.current, pw.next).then((r) => {
      setPwBusy(false);
      if (!r.ok) { setPwErr({ current: r.error }); return; }
      setPw({ current: '', next: '', confirm: '' });
      toast.success('Password changed', 'Use your new password next time you sign in.');
    });
  };
  return (
    <>
      <PageHeader title="Settings" subtitle="Manage your profile, password and notifications." />
      <Tabs<Tab> value={tab} onChange={setTab} className="mb-6" tabs={[{ value: 'profile', label: 'Profile' }, { value: 'password', label: 'Password' }, { value: 'notifications', label: 'Notifications' }, { value: 'account', label: 'Account' }]} />
      <div className="max-w-2xl">
        {tab === 'profile' && (
          <Card className="p-6">
            <div className="mb-6 flex items-center gap-4">
              <Avatar id={me.id} name={me.name} size={72} />
              <div>
                <input ref={fileRef} type="file" accept="image/*" className="hidden" aria-label="Profile picture" onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (!f) return;
                  if (!/^image\/(png|jpe?g|webp|gif)$/.test(f.type)) { toast.error('Choose a PNG, JPG or WebP image'); return; }
                  if (f.size > 5 * 1048576) { toast.error('Image is larger than 5 MB'); return; }
                  setUploading(true);
                  api.upload(f, { kind: 'avatars', owner: me.id })
                    .then((r) => actions.updateProfile(me.id, { avatar: r.publicUrl }))
                    .then((ok) => { if (ok) toast.success('Picture updated'); })
                    .catch((err) => toast.error("Couldn't upload the picture", errorMessage(err)))
                    .finally(() => setUploading(false));
                }} />
                <div className="flex gap-2"><Button size="sm" variant="secondary" loading={uploading} onClick={() => fileRef.current?.click()}>Upload picture</Button>{avatars[me.id] && <Button size="sm" variant="ghost" onClick={() => void actions.updateProfile(me.id, { avatar: null })}>Remove</Button>}</div>
                <p className="mt-2 text-xs text-muted">JPG or PNG, square works best.</p>
              </div>
            </div>
            <form noValidate onSubmit={save} className="grid gap-4 sm:grid-cols-2">
              <Input label="Full name" value={form.name} error={errors.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              <Input label="Phone" type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              <Input label="Email" type="email" value={form.email} error={errors.email} onChange={(e) => setForm({ ...form, email: e.target.value })} fieldClassName="sm:col-span-2" hint="You'll sign in with this address." />
              {instructor && <Textarea label="Bio" value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} fieldClassName="sm:col-span-2" />}
              <div className="sm:col-span-2"><Button type="submit">Save profile</Button></div>
            </form>
          </Card>
        )}
        {tab === 'password' && (
          <Card className="p-6">
            <form noValidate onSubmit={savePw} className="space-y-4">
              <Input label="Current password" type="password" autoComplete="current-password" value={pw.current} error={pwErr.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} />
              <Input label="New password" type="password" autoComplete="new-password" value={pw.next} error={pwErr.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} />
              <PasswordRules value={pw.next} />
              <Input label="Confirm new password" type="password" autoComplete="new-password" value={pw.confirm} error={pwErr.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} />
              <Button type="submit" loading={pwBusy}>Change password</Button>
            </form>
          </Card>
        )}
        {tab === 'notifications' && (
          <Card>
            <CardHeader title="Delivery" subtitle="Changes save automatically." />
            <div className="space-y-5 px-5 pb-6">
              <Switch label="Email notifications" description="Account emails such as password links are always sent." checked={prefs.emailNotifications} onChange={(v) => actions.updatePrefs(me.id, { ...prefs, emailNotifications: v })} />
              <Switch label="Push notifications" description="Show in-app alerts and unread badges." checked={prefs.pushNotifications} onChange={(v) => actions.updatePrefs(me.id, { ...prefs, pushNotifications: v })} />
              <Switch label="Weekly digest" description="A Monday summary of the past week." checked={prefs.weeklyDigest} onChange={(v) => actions.updatePrefs(me.id, { ...prefs, weeklyDigest: v })} />
            </div>
            <div className="border-t border-line"><CardHeader title="What you're notified about" /><div className="space-y-5 px-5 pb-6">{(Object.keys(CATEGORY) as NotificationCategory[]).map((c) => <Switch key={c} label={CATEGORY[c][0]} checked={prefs.categories[c]} onChange={(v) => actions.updatePrefs(me.id, { ...prefs, categories: { ...prefs.categories, [c]: v } })} />)}</div></div>
          </Card>
        )}
        {tab === 'account' && (
          <Card className="divide-y divide-line">
            <div className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between"><div><p className="font-semibold">Log out</p><p className="text-[13px] text-muted">Signed in as {me.email}</p></div><Button variant="secondary" icon={LogOut} onClick={() => void signOut().then(() => nav('/login'))}>Log out</Button></div>
            <div className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between"><div><p className="font-semibold">Forgot your password?</p><p className="text-[13px] text-muted">We'll email a link to {me.email} to choose a new one.</p></div><Button variant="secondary" onClick={() => void authService.requestPasswordReset(me.email).then((r) => (r.ok ? toast.success('Reset link sent', 'Check your inbox.') : toast.error("Couldn't send the link", r.error)))}>Email me a link</Button></div>
          </Card>
        )}
      </div>
    </>
  );
}
