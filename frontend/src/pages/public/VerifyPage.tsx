import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { BadgeCheck, SearchX } from 'lucide-react';
import { certificateService, type VerificationResult } from '@/services/certificateService';
import { fmtDate, fmtDateTime } from '@/lib/utils';
import { Button, Card, Skeleton } from '@/components/ui/primitives';
import { Input } from '@/components/ui/form';
import { Logo } from '@/components/layout/AppShell';

export default function VerifyPage() {
  const { certificateId } = useParams();
  const nav = useNavigate();
  const [id, setId] = useState(certificateId ?? '');
  const [error, setError] = useState('');
  const [state, setState] = useState<{ status: 'idle' | 'loading' | 'invalid' } | { status: 'valid'; result: VerificationResult }>({ status: 'idle' });

  useEffect(() => {
    setId(certificateId ?? '');
    if (!certificateId) { setState({ status: 'idle' }); return; }
    let live = true;
    setState({ status: 'loading' });
    certificateService.verify(certificateId)
      .then((result) => { if (live) setState(result ? { status: 'valid', result } : { status: 'invalid' }); })
      .catch(() => { if (live) { setState({ status: 'idle' }); setError("We couldn't reach the verification service. Try again in a moment."); } });
    return () => { live = false; };
  }, [certificateId]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!id.trim()) { setError('Enter a certificate ID.'); return; }
    setError('');
    nav(`/verify/${encodeURIComponent(id.trim().toUpperCase())}`);
  };
  return (
    <div className="min-h-screen">
      <header className="border-b border-line bg-white"><div className="mx-auto flex h-16 max-w-3xl items-center justify-between px-4"><Link to="/verify" aria-label="SkillNest certificate verification"><Logo /></Link><Link to="/login" className="text-[13px] font-medium text-primary">Sign in</Link></div></header>
      <main className="mx-auto max-w-xl px-4 py-12">
        <h1 className="text-[26px] font-bold">Verify a certificate</h1>
        <p className="mt-2 text-muted">Enter the ID printed at the bottom of a SkillNest certificate to confirm it's genuine.</p>
        <form onSubmit={submit} className="mt-6 flex items-start gap-2">
          <Input fieldClassName="flex-1" aria-label="Certificate ID" placeholder="SN-CERT-PY01-7K4Q" value={id} error={error} onChange={(e) => setId(e.target.value)} />
          <Button type="submit" loading={state.status === 'loading'}>Verify</Button>
        </form>
        <div className="mt-6" aria-live="polite">
          {state.status === 'loading' && <Card className="space-y-4 p-6"><Skeleton className="h-10 w-48" /><Skeleton className="h-28" /></Card>}
          {state.status === 'invalid' && (
            <Card className="p-7 text-center">
              <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-danger-soft text-danger"><SearchX size={22} /></span>
              <h2 className="mt-4 text-lg font-bold">Certificate not found</h2>
              <p className="mt-1.5 text-muted"><span className="font-medium text-ink">{certificateId}</span> isn't a valid SkillNest certificate ID. Check for typos and try again.</p>
              <Button variant="secondary" className="mt-5" onClick={() => nav('/verify')}>Try again</Button>
            </Card>
          )}
          {state.status === 'valid' && (
            <Card className="overflow-hidden">
              <div className="flex items-center gap-3 bg-success-soft px-6 py-4 text-success"><BadgeCheck size={26} /><div><p className="font-display text-base font-bold">Verified certificate</p><p className="text-[13px]">This certificate is authentic and was issued by SkillNest.</p></div></div>
              <dl className="divide-y divide-line px-6">
                {([['Student', state.result.studentName], ['Course', state.result.courseTitle], ['Academy', state.result.academy], ['Completed', fmtDate(state.result.issuedAt)], ['Certificate ID', state.result.id], ['Verified on', fmtDateTime(state.result.verifiedAt)]] as const).map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-4 py-3.5"><dt className="text-muted">{k}</dt><dd className="text-right font-medium">{v}</dd></div>
                ))}
              </dl>
            </Card>
          )}
        </div>
      </main>
    </div>
  );
}
