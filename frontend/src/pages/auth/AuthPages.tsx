import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, Check, CheckCircle2, Clock, Eye, EyeOff, Lock, Mail, MailCheck, ShieldX } from 'lucide-react';
import { authService, homeFor } from '@/services/authService';
import { DEMO_ACCOUNTS, DEMO_PASSWORD, SHOW_DEMO_ACCOUNTS } from '@/data/demo';
import { supabase } from '@/lib/supabase';
import { SessionGate } from '@/components/layout/AppShell';
import { useStore } from '@/store/AppStore';
import { cn, isEmail } from '@/lib/utils';
import { Button } from '@/components/ui/primitives';
import { Checkbox, Input } from '@/components/ui/form';
import { useToast } from '@/components/ui/overlay';
import { Logo } from '@/components/layout/AppShell';

/** Abstract "nest": arcs of lessons building toward a finished course. */
function NestIllustration() {
  const arcs = [[60, 6, 6], [96, 8, 6], [132, 10, 7], [168, 12, 5]] as const;
  return (
    <svg viewBox="0 0 400 210" className="w-full max-w-[460px]" role="img" aria-label="Course progress shown as nested arcs of lessons">
      {arcs.map(([r, n, done]) => Array.from({ length: n }, (_, i) => {
        const gap = 0.06;
        const a0 = Math.PI + (i * Math.PI) / n + gap / 2, a1 = Math.PI + ((i + 1) * Math.PI) / n - gap / 2;
        const p = (a: number) => `${200 + r * Math.cos(a)} ${195 + r * Math.sin(a)}`;
        return <path key={`${r}-${i}`} d={`M ${p(a0)} A ${r} ${r} 0 0 1 ${p(a1)}`} stroke={i < done ? '#8B7FF0' : '#2A3254'} strokeWidth="18" fill="none" strokeLinecap="butt" />;
      }))}
      <circle cx="200" cy="182" r="20" fill="#fff" /><path d="M191 182l6 6 12-12" stroke="#5546E8" strokeWidth="3.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function PasswordInput({ label, value, onChange, error, autoComplete = 'current-password' }: { label: string; value: string; onChange: (v: string) => void; error?: string; autoComplete?: string }) {
  const [show, setShow] = useState(false);
  return (
    <Input label={label} type={show ? 'text' : 'password'} value={value} error={error} autoComplete={autoComplete} onChange={(e) => onChange(e.target.value)} leading={<Lock size={16} />}
      trailing={<button type="button" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'} className="rounded p-1.5 text-muted hover:text-ink">{show ? <EyeOff size={16} /> : <Eye size={16} />}</button>} />
  );
}

export function LoginPage() {
  const { user, status, load } = useStore();
  const nav = useNavigate();
  const loc = useLocation();
  const toast = useToast();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(true);
  const [errors, setErrors] = useState<{ email?: string; password?: string; form?: string }>({});
  const [busy, setBusy] = useState(false);
  if (status === 'loading') return <SessionGate>{null}</SessionGate>;
  if (user) return <Navigate to={homeFor(user.role)} replace />;

  const signIn = async (mail: string, pass: string) => {
    const e: typeof errors = {};
    if (!isEmail(mail)) e.email = 'Enter a valid email address.';
    if (!pass) e.password = 'Enter your password.';
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    const r = await authService.signIn(mail, pass, remember);
    if (!r.ok) { setBusy(false); setErrors({ [r.field ?? 'form']: r.error }); return; }
    try {
      const me = await load();
      const from = (loc.state as { from?: string } | null)?.from;
      if (me) nav(from?.startsWith(homeFor(me.role)) ? from : homeFor(me.role), { replace: true });
    } catch (e) {
      await supabase.auth.signOut();
      setBusy(false);
      setErrors({ form: e instanceof Error ? e.message : 'Sign-in failed.' });
    }
  };
  return (
    <div className="grid min-h-screen bg-white lg:grid-cols-[1.05fr_1fr]">
      <section className="hidden flex-col justify-between bg-navy p-12 lg:flex">
        <Logo dark />
        <div>
          <NestIllustration />
          <h1 className="mt-10 max-w-md text-[32px] font-bold leading-tight text-white">Run your academy. Teach your batches. Finish the course.</h1>
          <p className="mt-4 max-w-md text-[15px] leading-relaxed text-[#B9C0D6]">Admissions, attendance, lessons, grading and fees in one place, for admins, instructors and students.</p>
        </div>
        <p className="text-[13px] text-[#8E97B5]">Checking a certificate? <Link to="/verify" className="font-medium text-white underline underline-offset-4">Verify it here</Link></p>
      </section>
      <section className="flex items-center justify-center px-5 py-10">
        <div className="w-full max-w-[400px]">
          <div className="mb-8 lg:hidden"><Logo /></div>
          <h2 className="text-2xl font-bold">Welcome back</h2>
          <p className="mt-1.5 text-muted">Sign in to continue to SkillNest.</p>
          <form noValidate className="mt-7 space-y-4" onSubmit={(e) => { e.preventDefault(); void signIn(email, password); }}>
            {errors.form && <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2.5 text-[13px] font-medium text-danger">{errors.form}</p>}
            <Input label="Email" type="email" autoComplete="email" placeholder="you@example.com" value={email} error={errors.email} onChange={(e) => setEmail(e.target.value)} leading={<Mail size={16} />} />
            <PasswordInput label="Password" value={password} onChange={setPassword} error={errors.password} />
            <div className="flex items-center justify-between">
              <Checkbox checked={remember} onChange={setRemember} label="Remember me" />
              <Link to="/forgot-password" className="text-[13px] font-medium text-primary hover:text-primary-dark">Forgot password?</Link>
            </div>
            <Button type="submit" size="lg" className="w-full" loading={busy}>Sign in</Button>
          </form>
          <div className="my-5 flex items-center gap-3 text-xs text-muted"><span className="h-px flex-1 bg-line" />or<span className="h-px flex-1 bg-line" /></div>
          <div className="grid grid-cols-2 gap-2">
            {['Google', 'Microsoft'].map((p) => <Button key={p} variant="secondary" onClick={() => toast.info(`${p} sign-in isn't connected yet`, 'Use a demo account below.')}>{p}</Button>)}
          </div>
          {SHOW_DEMO_ACCOUNTS && <div className="mt-7 rounded-xl border border-line bg-canvas p-4">
            <p className="text-[13px] font-semibold">Explore a demo account</p>
            <p className="mt-0.5 text-xs text-muted">Or sign in manually with password <code className="font-semibold text-ink">{DEMO_PASSWORD}</code></p>
            <div className="mt-3 grid grid-cols-3 gap-2">
              {DEMO_ACCOUNTS.map((a) => <Button key={a.role} size="sm" variant="secondary" disabled={busy} onClick={() => { setEmail(a.email); setPassword(DEMO_PASSWORD); void signIn(a.email, DEMO_PASSWORD); }}>{a.label}</Button>)}
            </div>
          </div>}
        </div>
      </section>
    </div>
  );
}

function AuthCard({ children, back = true }: { children: ReactNode; back?: boolean }) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-4 py-10">
      <Link to="/login" aria-label="SkillNest sign in"><Logo /></Link>
      <div className="card mt-7 w-full max-w-[420px] p-7">{children}</div>
      {back && <Link to="/login" className="mt-5 inline-flex items-center gap-1.5 text-[13px] font-medium text-muted hover:text-ink"><ArrowLeft size={14} />Back to sign in</Link>}
    </main>
  );
}
function AuthIcon({ icon: Icon, tone = 'primary' }: { icon: typeof Mail; tone?: 'primary' | 'success' | 'danger' | 'warning' }) {
  const t = { primary: 'bg-primary-50 text-primary', success: 'bg-success-soft text-success', danger: 'bg-danger-soft text-danger', warning: 'bg-warning-soft text-warning-ink' };
  return <span className={cn('mb-5 flex h-12 w-12 items-center justify-center rounded-xl', t[tone])}><Icon size={22} /></span>;
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!isEmail(email)) { setError('Enter a valid email address.'); return; }
    setError(''); setBusy(true);
    const r = await authService.requestPasswordReset(email);
    setBusy(false);
    if (!r.ok) { setError(r.error); return; }
    setSent(true);
  };
  if (sent) return (
    <AuthCard>
      <AuthIcon icon={MailCheck} tone="success" />
      <h1 className="text-xl font-bold">Check your email</h1>
      <p className="mt-2 text-muted">If <span className="font-medium text-ink">{email}</span> has an account, a reset link is on its way. Open it on this device to choose a new password.</p>
      <Button to="/login" className="mt-6 w-full">Back to sign in</Button>
      <Button variant="ghost" className="mt-2 w-full" onClick={() => setSent(false)}>Use a different email</Button>
    </AuthCard>
  );
  return (
    <AuthCard>
      <AuthIcon icon={Lock} />
      <h1 className="text-xl font-bold">Forgot your password?</h1>
      <p className="mt-2 text-muted">Enter your email and we'll send you a reset link.</p>
      <form noValidate onSubmit={submit} className="mt-6 space-y-4">
        <Input label="Email" type="email" value={email} error={error} onChange={(e) => setEmail(e.target.value)} />
        <Button type="submit" className="w-full" loading={busy}>Send reset link</Button>
      </form>
    </AuthCard>
  );
}

export const passwordRules = (p: string) => [
  { label: 'At least 8 characters', ok: p.length >= 8 }, { label: 'One uppercase letter', ok: /[A-Z]/.test(p) }, { label: 'One number', ok: /\d/.test(p) },
];
export function PasswordRules({ value }: { value: string }) {
  return <ul className="space-y-1.5">{passwordRules(value).map((r) => <li key={r.label} className={cn('flex items-center gap-2 text-xs', r.ok ? 'text-success' : 'text-muted')}><Check size={13} className={r.ok ? '' : 'opacity-30'} />{r.label}</li>)}</ul>;
}

/** Used by the password-reset and account-activation emails: Supabase opens this page with a recovery session. */
function SetPassword({ title, text, done, cta }: { title: string; text: string; done: string; cta: string }) {
  const { load } = useStore();
  const nav = useNavigate();
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [ok, setOk] = useState(false);
  const [error, setError] = useState('');
  const [session, setSession] = useState<'checking' | 'yes' | 'no'>('checking');
  const valid = passwordRules(a).every((r) => r.ok);
  useEffect(() => {
    let live = true;
    const linkError = new URLSearchParams(window.location.hash.slice(1)).get('error_description');
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => { if (live && s && (event === 'PASSWORD_RECOVERY' || event === 'SIGNED_IN')) setSession('yes'); });
    // the recovery token in the URL is exchanged asynchronously; give it a moment before declaring the link invalid
    const t = window.setTimeout(() => void authService.hasSession().then((has) => { if (live) setSession(has ? 'yes' : 'no'); }), linkError ? 0 : 1500);
    void authService.hasSession().then((has) => { if (live && has) setSession('yes'); });
    return () => { live = false; window.clearTimeout(t); sub.subscription.unsubscribe(); };
  }, []);
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setTried(true); setError('');
    if (!valid || a !== b) return;
    setBusy(true);
    const r = await authService.setPassword(a);
    setBusy(false);
    if (!r.ok) { setError(r.error); return; }
    setOk(true);
  };
  if (ok) return (
    <AuthCard back={false}>
      <AuthIcon icon={CheckCircle2} tone="success" />
      <h1 className="text-xl font-bold">{done}</h1>
      <p className="mt-2 text-muted">You're signed in with your new password.</p>
      <Button className="mt-6 w-full" onClick={() => void load().then((me) => nav(me ? homeFor(me.role) : '/login')).catch(() => nav('/login'))}>Go to my dashboard</Button>
    </AuthCard>
  );
  if (session === 'no') return (
    <AuthCard>
      <AuthIcon icon={Clock} tone="warning" />
      <h1 className="text-xl font-bold">This link has expired</h1>
      <p className="mt-2 text-muted">Password links work once and expire after an hour. Request a new one to continue.</p>
      <Button to="/forgot-password" className="mt-6 w-full">Send a new link</Button>
    </AuthCard>
  );
  return (
    <AuthCard>
      <AuthIcon icon={Lock} />
      <h1 className="text-xl font-bold">{title}</h1><p className="mt-2 text-muted">{text}</p>
      <form noValidate onSubmit={submit} className="mt-6 space-y-4">
        {error && <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2.5 text-[13px] font-medium text-danger">{error}</p>}
        <PasswordInput label="New password" autoComplete="new-password" value={a} onChange={setA} error={tried && !valid ? 'Your password needs to meet every rule below.' : undefined} />
        <PasswordRules value={a} />
        <PasswordInput label="Confirm password" autoComplete="new-password" value={b} onChange={setB} error={tried && a !== b ? "Passwords don't match." : undefined} />
        <Button type="submit" className="w-full" loading={busy || session === 'checking'}>{cta}</Button>
      </form>
    </AuthCard>
  );
}
export const ResetPasswordPage = () => <SetPassword title="Set a new password" text="Choose a password you haven't used before." done="Password updated" cta="Update password" />;
export const ActivateAccountPage = () => <SetPassword title="Activate your account" text="Your academy created an account for you. Set a password to get started." done="Your account is active" cta="Activate account" />;

export function VerifyEmailPage() {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [ok, setOk] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!isEmail(email)) { setError('Enter your email address.'); return; }
    if (code.length !== 6) { setError('Enter the 6-digit code.'); return; }
    setBusy(true);
    const r = await authService.verifyEmail(email, code);
    setBusy(false);
    if (r.ok) setOk(true); else setError(r.error);
  };
  if (ok) return <AuthCard back={false}><AuthIcon icon={CheckCircle2} tone="success" /><h1 className="text-xl font-bold">Email verified</h1><p className="mt-2 text-muted">You can now sign in to SkillNest.</p><Button to="/login" className="mt-6 w-full">Go to sign in</Button></AuthCard>;
  return (
    <AuthCard>
      <AuthIcon icon={Mail} />
      <h1 className="text-xl font-bold">Verify your email</h1>
      <p className="mt-2 text-muted">Enter the 6-digit code from the email we sent you.</p>
      <form noValidate onSubmit={submit} className="mt-6 space-y-4">
        <Input label="Email" type="email" autoComplete="email" value={email} onChange={(e) => { setEmail(e.target.value); setError(''); }} />
        <Input label="Verification code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} error={error} onChange={(e) => { setCode(e.target.value.replace(/\D/g, '')); setError(''); }} className="h-12 text-center text-lg font-semibold tracking-[.4em]" />
        <Button type="submit" className="w-full" loading={busy}>Verify email</Button>
      </form>
    </AuthCard>
  );
}

export function UnauthorizedPage() {
  const { user, signOut } = useStore();
  const nav = useNavigate();
  return (
    <AuthCard back={!user}>
      <AuthIcon icon={ShieldX} tone="danger" />
      <h1 className="text-xl font-bold">You don't have access to this page</h1>
      <p className="mt-2 text-muted">{user ? `You're signed in as ${user.name} (${user.role}). Go back to your dashboard, or switch accounts.` : 'Sign in with an account that has access.'}</p>
      <Button to={user ? homeFor(user.role) : '/login'} className="mt-6 w-full">{user ? 'Go to my dashboard' : 'Sign in'}</Button>
      {user && <Button variant="ghost" className="mt-2 w-full" onClick={() => void signOut().then(() => nav('/login'))}>Switch account</Button>}
    </AuthCard>
  );
}

export function SessionExpiredPage() {
  const { user, signOut } = useStore();
  const nav = useNavigate();
  return (
    <AuthCard back={false}>
      <AuthIcon icon={Clock} tone="warning" />
      <h1 className="text-xl font-bold">Your session has expired</h1>
      <p className="mt-2 text-muted">For your security we signed you out. Your saved work is safe.</p>
      <Button className="mt-6 w-full" onClick={() => void (user ? signOut() : Promise.resolve()).then(() => nav('/login'))}>Sign in again</Button>
    </AuthCard>
  );
}
