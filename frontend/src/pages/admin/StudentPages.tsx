import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Activity, ClipboardList, Download, MessageSquare, Plus, SearchX } from 'lucide-react';
import { useStore, useMe } from '@/store/AppStore';
import { attendanceStats, courseProgress, studentAssignmentState, studentAssignments, studentFee, studentOverallProgress } from '@/lib/selectors';
import { downloadText, fmtDate, isEmail, money, timeAgo, toCSV, toDay, todayISO } from '@/lib/utils';
import type { Payment, PaymentMethod, Student } from '@/types';
import { Avatar, Badge, Button, Card, CardHeader, EmptyState, PageHeader, ProgressBar, Stat, StatusBadge } from '@/components/ui/primitives';
import { FilterSelect, Input, RadioGroup, SearchInput, Select } from '@/components/ui/form';
import { ConfirmDialog, Modal, Tabs, useToast } from '@/components/ui/overlay';
import { errorMessage } from '@/services/api';
import { ActionMenu, DataTable, FileUpload, FilterBar, NotFoundCard, useInitialLoad, type UploadedFile } from '@/components/ui/data';
import { CourseThumb } from '@/components/learning/learning';
import { ReceiptModal } from '@/components/documents';
import { FeePanel } from './FeePages';

export function StudentsPage() {
  const { data, actions } = useStore();
  const nav = useNavigate();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const loading = useInitialLoad();
  const [q, setQ] = useState('');
  const [f, setF] = useState({ batch: params.get('batch') ?? '', course: params.get('course') ?? '', fee: '', status: '', since: '' });
  const [assign, setAssign] = useState<Student | null>(null);
  const [deactivate, setDeactivate] = useState<Student | null>(null);
  const [receipt, setReceipt] = useState<Payment | null>(null);
  const term = q.trim().toLowerCase();
  const cutoff = f.since ? new Date(Date.now() - Number(f.since) * 86400000).toISOString() : '';
  const rows = data.students.map((s) => ({ s, fee: studentFee(data, s), progress: studentOverallProgress(data, s), e: s.enrollments.find((e) => (f.batch && e.batchId === f.batch) || (f.course && e.courseId === f.course)) ?? s.enrollments[0] }))
    .filter(({ s, fee }) => (!term || `${s.name} ${s.code} ${s.email} ${s.phone}`.toLowerCase().includes(term)) && (!f.batch || s.enrollments.some((e) => e.batchId === f.batch)) && (!f.course || s.enrollments.some((e) => e.courseId === f.course)) && (!f.fee || fee.status === f.fee) && (!f.status || s.status === f.status) && (!cutoff || s.enrollments.some((e) => e.enrolledAt >= cutoff)));
  const set = (k: keyof typeof f) => (v: string) => setF({ ...f, [k]: v });
  const course = (id?: string) => data.courses.find((c) => c.id === id)?.title ?? '—';
  const batch = (id?: string) => data.batches.find((b) => b.id === id)?.name ?? 'Unassigned';
  const clear = () => { setQ(''); setF({ batch: '', course: '', fee: '', status: '', since: '' }); setParams({}); };
  const filtered = !!term || Object.values(f).some(Boolean);
  const menu = (s: Student, last?: Payment) => [
    { label: 'View details', onClick: () => nav(`/admin/students/${s.id}`) }, { label: 'Edit student', onClick: () => nav(`/admin/students/${s.id}/edit`) }, { label: 'Assign batch', onClick: () => setAssign(s) },
    { label: 'View fee history', onClick: () => nav(`/admin/students/${s.id}?tab=fees`) }, { label: 'Latest receipt', disabled: !last, onClick: () => setReceipt(last!) },
    s.status === 'inactive' ? { label: 'Reactivate account', divider: true, onClick: () => { actions.setStudentStatus(s.id, 'active'); toast.success(`${s.name} reactivated`); } } : { label: 'Deactivate account', danger: true, divider: true, onClick: () => setDeactivate(s) },
  ];
  return (
    <>
      <PageHeader title="Students" subtitle={`${data.students.length} students, ${data.students.filter((s) => s.status === 'active').length} active`} actions={<><Button variant="secondary" icon={Download} onClick={() => { downloadText('skillnest-students.csv', toCSV(rows.map(({ s, fee, progress, e }) => ({ ID: s.code, Name: s.name, Email: s.email, Phone: s.phone, Course: course(e?.courseId), Batch: batch(e?.batchId), Enrolled: e ? toDay(new Date(e.enrolledAt)) : '', Fee: fee.status, Progress: progress, Status: s.status }))), 'text/csv'); toast.success(`${rows.length} students exported`); }}>Export</Button><Button icon={Plus} to="/admin/students/new">Add student</Button></>} />
      <Card className="overflow-hidden">
        <FilterBar>
          <SearchInput value={q} onChange={setQ} placeholder="Name, ID, email or phone" />
          <FilterSelect label="All courses" value={f.course} onChange={set('course')} options={data.courses.map((c) => ({ value: c.id, label: c.title }))} />
          <FilterSelect label="All batches" value={f.batch} onChange={set('batch')} options={data.batches.map((b) => ({ value: b.id, label: b.name }))} />
          <FilterSelect label="Any fee status" value={f.fee} onChange={set('fee')} options={[{ value: 'paid', label: 'Full Paid' }, { value: 'installment', label: 'Installment Plan' }, { value: 'pending', label: 'Pending Dues' }]} />
          <FilterSelect label="Any status" value={f.status} onChange={set('status')} options={[{ value: 'active', label: 'Active' }, { value: 'inactive', label: 'Inactive' }, { value: 'graduated', label: 'Graduated' }]} />
          <FilterSelect label="Enrolled any time" value={f.since} onChange={set('since')} options={[{ value: '30', label: 'Last 30 days' }, { value: '90', label: 'Last 90 days' }, { value: '365', label: 'Last year' }]} />
          {filtered && <Button variant="ghost" onClick={clear}>Clear</Button>}
        </FilterBar>
        <DataTable loading={loading} rows={rows} rowKey={(r) => r.s.id} onRowClick={(r) => nav(`/admin/students/${r.s.id}`)} empty={<EmptyState icon={SearchX} title="No students match" description="Try a different search or clear the filters." action={<Button variant="secondary" onClick={clear}>Clear filters</Button>} />}
          card={({ s, fee, progress, e }) => <div><div className="flex items-center gap-3"><Avatar id={s.id} name={s.name} src={s.avatar} /><button className="min-w-0 flex-1 text-left" onClick={() => nav(`/admin/students/${s.id}`)}><span className="block truncate font-semibold">{s.name}</span><span className="block truncate text-xs text-muted">{s.code} · {batch(e?.batchId)}</span></button><ActionMenu label={`Actions for ${s.name}`} items={menu(s, fee.payments[0])} /></div><div className="mt-3 flex items-center gap-2"><StatusBadge status={s.status} /><StatusBadge status={fee.status} /><ProgressBar value={progress} size="sm" className="flex-1" /><span className="text-xs font-semibold">{progress}%</span></div></div>}
          columns={[
            { key: 'name', header: 'Student', sort: (r) => r.s.name, render: ({ s }) => <span className="flex items-center gap-3"><Avatar id={s.id} name={s.name} src={s.avatar} /><span className="whitespace-nowrap"><span className="block font-semibold">{s.name}</span><span className="text-xs text-muted">{s.code}</span></span></span> },
            { key: 'contact', header: 'Contact', render: ({ s }) => <span className="whitespace-nowrap"><span className="block">{s.email}</span><span className="text-xs text-muted">{s.phone}</span></span> },
            { key: 'course', header: 'Course and batch', sort: (r) => course(r.e?.courseId), render: ({ e }) => <span className="block min-w-[160px]"><span className="block">{course(e?.courseId)}</span><span className="text-xs text-muted">{batch(e?.batchId)}</span></span> },
            { key: 'date', header: 'Enrolled', sort: (r) => r.e?.enrolledAt ?? '', render: ({ e }) => <span className="whitespace-nowrap">{fmtDate(e?.enrolledAt)}</span> },
            { key: 'fee', header: 'Fees', sort: (r) => r.fee.status, render: (r) => <StatusBadge status={r.fee.status} /> },
            { key: 'prog', header: 'Progress', sort: (r) => r.progress, render: (r) => <span className="flex w-24 items-center gap-2"><ProgressBar value={r.progress} size="sm" /><span className="text-xs font-semibold tabular-nums">{r.progress}%</span></span> },
            { key: 'status', header: 'Status', sort: (r) => r.s.status, render: (r) => <StatusBadge status={r.s.status} /> },
            { key: 'act', header: '', render: (r) => <ActionMenu label={`Actions for ${r.s.name}`} items={menu(r.s, r.fee.payments[0])} /> },
          ]} />
      </Card>
      {assign && <AssignBatchModal student={assign} onClose={() => setAssign(null)} />}
      <ReceiptModal payment={receipt} onClose={() => setReceipt(null)} />
      <ConfirmDialog open={!!deactivate} onClose={() => setDeactivate(null)} title="Deactivate account?" description={`${deactivate?.name} won't be able to sign in. Their records are kept, and you can reactivate them at any time.`} confirmLabel="Deactivate" onConfirm={() => { actions.setStudentStatus(deactivate!.id, 'inactive'); toast.success(`${deactivate!.name} deactivated`); setDeactivate(null); }} />
    </>
  );
}

function AssignBatchModal({ student, onClose }: { student: Student; onClose: () => void }) {
  const { data, actions } = useStore();
  const toast = useToast();
  const [id, setId] = useState(student.enrollments[0]?.batchId ?? '');
  // only batches of enrolled courses: adding a course also changes fees, so that belongs in Edit student
  const options = data.batches.filter((b) => b.status !== 'completed' && student.enrollments.some((e) => e.courseId === b.courseId));
  const b = data.batches.find((x) => x.id === id);
  const size = data.students.filter((s) => s.id !== student.id && s.enrollments.some((e) => e.batchId === id)).length;
  const full = !!b && size >= b.capacity;
  return (
    <Modal open onClose={onClose} size="sm" title="Assign batch" description={student.name} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button disabled={!options.some((o) => o.id === id) || full} onClick={() => { actions.assignBatch(student.id, id); toast.success(`Assigned to ${b!.name}`); onClose(); }}>Assign batch</Button></>}>
      {options.length ? <Select data-autofocus label="Batch" placeholder="Choose a batch" value={id} onChange={(e) => setId(e.target.value)} error={full ? 'This batch is full.' : undefined} hint={b ? `${size} of ${b.capacity} places taken` : undefined} options={options.map((o) => ({ value: o.id, label: o.name }))} /> : <p className="text-muted">There are no open batches for this student's courses. Create one under Batches first.</p>}
    </Modal>
  );
}

export function StudentFormPage() {
  const { id } = useParams();
  const { data, actions } = useStore();
  const nav = useNavigate();
  const toast = useToast();
  const s = data.students.find((x) => x.id === id);
  const paid = s ? studentFee(data, s).paid : 0;
  const [f, setF] = useState({
    name: s?.name ?? '', email: s?.email ?? '', phone: s?.phone ?? '', address: s?.address ?? '', registeredAt: s ? toDay(new Date(s.registeredAt)) : todayISO(),
    courseId: s?.enrollments[0]?.courseId ?? '', batchId: s?.enrollments[0]?.batchId ?? '', status: s?.status ?? ('active' as Student['status']), instructorId: s?.instructorId ?? '',
    totalFee: s ? String(s.totalFee) : '', feePlan: s?.feePlan ?? ('installment' as Student['feePlan']), initialPayment: '', method: 'Card' as PaymentMethod, count: '3',
  });
  const [photo, setPhoto] = useState<UploadedFile[]>([]);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<Record<string, string>>({});
  const set = (p: Partial<typeof f>) => setF({ ...f, ...p });
  if (id && !s) return <NotFoundCard title="Student not found" back="/admin/students" />;
  const batches = data.batches.filter((b) => b.courseId === f.courseId && (b.status !== 'completed' || b.id === s?.enrollments[0]?.batchId));
  const initial = f.feePlan === 'full' && !s ? Number(f.totalFee) || 0 : Number(f.initialPayment) || 0;
  const payStatus = Number(f.totalFee) > 0 && (s ? paid : initial) >= Number(f.totalFee) ? 'Full paid' : (s ? paid : initial) > 0 ? 'Partially paid' : 'Unpaid';
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const x: Record<string, string> = {};
    if (!f.name.trim()) x.name = "Enter the student's full name.";
    if (!isEmail(f.email)) x.email = 'Enter a valid email address.';
    else if ([...data.students, ...data.instructors, ...data.admins].some((o) => o.id !== id && o.email.toLowerCase() === f.email.trim().toLowerCase())) x.email = 'Another account already uses this email.';
    if (f.phone.replace(/\D/g, '').length < 7) x.phone = 'Enter a valid phone number.';
    if (!f.courseId) x.courseId = 'Choose a course.';
    if (!f.batchId) x.batchId = 'Choose a batch.';
    const b = data.batches.find((o) => o.id === f.batchId);
    if (b && data.students.filter((o) => o.id !== id && o.enrollments.some((en) => en.batchId === b.id)).length >= b.capacity) x.batchId = 'This batch is full.';
    if (s && f.courseId !== s.enrollments[0]?.courseId && s.enrollments.slice(1).some((en) => en.courseId === f.courseId)) x.courseId = 'This student is already enrolled in that course.';
    if (!(Number(f.totalFee) > 0)) x.totalFee = 'Enter the course fee.';
    if (s && Number(f.totalFee) < paid) x.totalFee = `${money(paid)} has already been paid.`;
    if (!s && initial > Number(f.totalFee)) x.initialPayment = "This can't exceed the course fee.";
    if (!f.registeredAt) x.registeredAt = 'Choose a date.';
    if (!s && password && password.length < 8) x.password = 'Use at least 8 characters, or leave empty to email a setup link.';
    setErr(x);
    if (Object.keys(x).length) { toast.error('Check the highlighted fields'); return; }
    const avatar = photo[0]?.url;
    if (s) {
      const diff = Number(f.totalFee) - s.totalFee;
      const installments = s.installments.map((i) => ({ ...i }));
      // a fee change lands on the latest installments, never below zero
      let left = diff;
      for (let i = installments.length - 1; i >= 0 && left !== 0; i--) { const next = Math.max(0, installments[i]!.amount + left); left -= next - installments[i]!.amount; installments[i]!.amount = next; }
      const first = s.enrollments[0];
      actions.updateStudent(s.id, {
        name: f.name.trim(), email: f.email.trim(), phone: f.phone, address: f.address, status: f.status, instructorId: f.instructorId, registeredAt: new Date(`${f.registeredAt}T12:00`).toISOString(), totalFee: Number(f.totalFee), installments: installments.filter((i) => i.amount > 0),
        enrollments: [{ courseId: f.courseId, batchId: f.batchId, enrolledAt: first?.courseId === f.courseId ? first.enrolledAt : new Date().toISOString() }, ...s.enrollments.slice(1)], ...(avatar ? { avatar } : {}),
      });
      toast.success('Student updated'); nav(`/admin/students/${s.id}`);
    } else {
      setBusy(true);
      actions.addStudent({ name: f.name.trim(), email: f.email.trim().toLowerCase(), phone: f.phone, address: f.address, registeredAt: f.registeredAt, avatar, courseId: f.courseId, batchId: f.batchId, status: f.status, instructorId: f.instructorId, totalFee: Number(f.totalFee), feePlan: f.feePlan, initialPayment: initial, method: f.method, installmentsCount: Number(f.count), password: password || undefined })
        .then((r) => {
          toast.success('Student added', `${f.name.trim()} (${r.code}) is enrolled. ${password ? 'They can sign in with the password you set.' : r.invited ? 'We emailed them a link to set their password.' : 'Ask them to use “Forgot password” to set one.'}`);
          nav(`/admin/students/${r.id}`);
        })
        .catch((e) => { setBusy(false); toast.error("Couldn't add the student", errorMessage(e)); if (/email/i.test(errorMessage(e))) setErr({ email: errorMessage(e) }); });
    }
  };
  return (
    <>
      <PageHeader breadcrumbs={[{ label: 'Students', to: '/admin/students' }, { label: s?.name ?? 'Add student' }]} title={s ? 'Edit student' : 'Add student'} />
      <form noValidate onSubmit={submit} className="max-w-4xl space-y-5">
        <Card><CardHeader title="Student information" /><div className="grid gap-4 p-5 pt-1 sm:grid-cols-2">
          <Input label="Full name" required value={f.name} error={err.name} onChange={(e) => set({ name: e.target.value })} /><Input label="Email" type="email" required value={f.email} error={err.email} onChange={(e) => set({ email: e.target.value })} />
          <Input label="Phone number" type="tel" required value={f.phone} error={err.phone} onChange={(e) => set({ phone: e.target.value })} /><Input label="Registration date" type="date" required value={f.registeredAt} error={err.registeredAt} onChange={(e) => set({ registeredAt: e.target.value })} />
          <Input label="Address" value={f.address} onChange={(e) => set({ address: e.target.value })} fieldClassName="sm:col-span-2" />
          {!s && <Input label="Initial password (optional)" type="text" autoComplete="off" value={password} error={err.password} hint="Leave empty to email the student a link to set their own password." onChange={(e) => setPassword(e.target.value)} fieldClassName="sm:col-span-2" />}
          <div className="sm:col-span-2"><p className="label">Profile picture</p><FileUpload compact multiple={false} accept={['.jpg', '.jpeg', '.png', '.webp']} maxMB={5} value={photo} onChange={setPhoto} target={{ kind: 'avatars', owner: s?.id ?? 'new' }} /></div>
        </div></Card>
        <Card><CardHeader title="Academic information" /><div className="grid gap-4 p-5 pt-1 sm:grid-cols-2">
          <Select label="Course" required placeholder="Choose a course" value={f.courseId} error={err.courseId} options={data.courses.filter((c) => c.status === 'published' || c.id === f.courseId).map((c) => ({ value: c.id, label: c.title }))} onChange={(e) => { const c = data.courses.find((x) => x.id === e.target.value); set({ courseId: e.target.value, batchId: '', instructorId: c?.instructorId ?? '', ...(s ? {} : { totalFee: c ? String(c.fee) : '' }) }); }} />
          <Select label="Batch" required disabled={!f.courseId} placeholder={f.courseId && !batches.length ? 'No open batches for this course' : 'Choose a batch'} value={f.batchId} error={err.batchId} options={batches.map((b) => ({ value: b.id, label: b.name }))} onChange={(e) => set({ batchId: e.target.value, instructorId: data.batches.find((b) => b.id === e.target.value)?.instructorId ?? f.instructorId })} />
          <Select label="Instructor" placeholder="Choose an instructor" value={f.instructorId} options={data.instructors.map((i) => ({ value: i.id, label: i.name }))} onChange={(e) => set({ instructorId: e.target.value })} />
          <Select label="Enrollment status" value={f.status} options={[{ value: 'active', label: 'Active' }, { value: 'inactive', label: 'Inactive' }, { value: 'graduated', label: 'Graduated' }]} onChange={(e) => set({ status: e.target.value as Student['status'] })} />
        </div></Card>
        <Card><CardHeader title="Financial information" subtitle={s ? 'Payments are recorded from the Fees tab.' : undefined} /><div className="grid gap-4 p-5 pt-1 sm:grid-cols-2">
          <Input label="Course fee (USD)" type="number" min={0} required value={f.totalFee} error={err.totalFee} onChange={(e) => set({ totalFee: e.target.value })} />
          {!s && <Select label="Payment method" value={f.method} onChange={(e) => set({ method: e.target.value as PaymentMethod })} options={['Card', 'Bank Transfer', 'Cash', 'PayPal'].map((m) => ({ value: m, label: m }))} />}
          {!s && <RadioGroup name="plan" className="sm:col-span-2 sm:grid-cols-2" value={f.feePlan} onChange={(feePlan) => set({ feePlan })} options={[{ value: 'full', label: 'Full payment', description: 'The whole fee is paid today' }, { value: 'installment', label: 'Installment plan', description: 'Monthly payments after the first' }]} />}
          {!s && f.feePlan === 'installment' && <><Input label="Initial payment (USD)" type="number" min={0} value={f.initialPayment} error={err.initialPayment} onChange={(e) => set({ initialPayment: e.target.value })} /><Select label="Number of installments" value={f.count} onChange={(e) => set({ count: e.target.value })} options={['2', '3', '4', '6'].map((v) => ({ value: v, label: v }))} /></>}
          <div className="flex gap-10 rounded-lg bg-canvas p-4 sm:col-span-2"><Stat label="Payment status" value={payStatus} /><Stat label="Remaining balance" value={money(Math.max(0, Number(f.totalFee) - (s ? paid : initial)))} /></div>
        </div></Card>
        <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => nav(-1)}>Cancel</Button><Button type="submit" loading={busy}>{s ? 'Save changes' : 'Add student'}</Button></div>
      </form>
    </>
  );
}

type Tab = 'overview' | 'courses' | 'attendance' | 'fees' | 'assignments' | 'messages' | 'activity';
/** Full profile for admins; instructors get the same page without finances, admin edits or others' messages. */
export function StudentDetailPage() {
  const { id } = useParams();
  const { data } = useStore();
  const me = useMe();
  const [params, setParams] = useSearchParams();
  const admin = me.role === 'admin';
  const s = data.students.find((x) => x.id === id);
  const back = `/${me.role}/students`;
  const mine = s?.enrollments.filter((e) => admin || data.batches.find((b) => b.id === e.batchId)?.instructorId === me.id) ?? [];
  const tab = (params.get('tab') as Tab) ?? 'overview';
  useEffect(() => { if (!admin && (tab === 'fees' || tab === 'messages' || tab === 'activity')) setParams({}, { replace: true }); }, [admin, tab, setParams]);
  if (!s || !mine.length && !admin) return <NotFoundCard title="Student not found" back={back} />;
  const batchIds = mine.map((e) => e.batchId);
  const history = attendanceStats(data, s.id).history.filter((h) => batchIds.includes(h.batchId));
  const attended = history.filter((h) => h.mark !== 'absent').length;
  const rate = history.length ? Math.round((attended / history.length) * 100) : null;
  const assigns = studentAssignments(data, s).filter((a) => batchIds.includes(a.batchId)).map((a) => ({ a, ...studentAssignmentState(data, s.id, a.id) }));
  const graded = assigns.filter((x) => x.submission?.status === 'graded');
  const avg = graded.length ? Math.round(graded.reduce((t, x) => t + (x.submission!.marks! / x.a.maxMarks) * 100, 0) / graded.length) : null;
  const convs = data.conversations.filter((c) => c.participants.includes(s.id) && c.participants.includes(me.id));
  const acts = data.activity.filter((a) => a.actorId === s.id);
  const prog = mine.map((e) => ({ e, p: courseProgress(data, s.id, e.courseId), c: data.courses.find((c) => c.id === e.courseId)!, b: data.batches.find((b) => b.id === e.batchId) }));
  const overall = Math.round((prog.reduce((t, x) => t + x.p.done, 0) / Math.max(1, prog.reduce((t, x) => t + x.p.total, 0))) * 100);
  const tabs: { value: Tab; label: string; count?: number }[] = [{ value: 'overview', label: 'Overview' }, { value: 'courses', label: 'Courses', count: mine.length }, { value: 'attendance', label: 'Attendance' }, { value: 'assignments', label: 'Assignments', count: assigns.length }, ...(admin ? ([{ value: 'fees', label: 'Fees & payments' }, { value: 'messages', label: 'Messages' }, { value: 'activity', label: 'Activity' }] as const) : [])];
  const courseList = <div className="grid gap-4 md:grid-cols-2">{prog.map(({ e, p, c, b }) => <Card key={e.courseId} className="flex gap-4 p-4"><CourseThumb course={c} className="h-20 w-24 shrink-0 rounded-lg" iconSize={24} /><div className="min-w-0 flex-1"><p className="font-semibold">{c.title}</p><p className="text-xs text-muted">{b?.name}</p><div className="mt-3 flex items-center gap-2"><ProgressBar value={p.percent} size="sm" /><span className="text-xs font-semibold">{p.percent}%</span></div><p className="mt-1 text-xs text-muted">{p.done} of {p.total} lessons, {p.modulesDone} of {p.modulesTotal} modules</p></div></Card>)}</div>;
  return (
    <>
      <PageHeader breadcrumbs={[{ label: admin ? 'Students' : 'Student progress', to: back }, { label: s.name }]} title={<span className="flex items-center gap-3"><Avatar id={s.id} name={s.name} src={s.avatar} size={48} /><span>{s.name}<span className="mt-1 flex items-center gap-2 font-sans text-[13px] font-normal text-muted">{s.code}<StatusBadge status={s.status} /></span></span></span>} actions={<><Button variant="secondary" icon={MessageSquare} to={`/${me.role}/messages?to=${s.id}`}>Message</Button>{admin && <Button to={`/admin/students/${s.id}/edit`}>Edit student</Button>}</>} />
      <Tabs<Tab> className="mb-5" value={tab} onChange={(t) => setParams(t === 'overview' ? {} : { tab: t }, { replace: true })} tabs={tabs} />
      {tab === 'overview' && <div className="space-y-5">
        <Card className="grid grid-cols-2 gap-5 p-5 lg:grid-cols-4"><Stat label="Learning progress" value={`${overall}%`} hint={<ProgressBar value={overall} size="sm" className="mt-2" />} /><Stat label="Attendance" value={rate === null ? 'No classes yet' : `${rate}%`} hint={`${history.length} classes`} /><Stat label="Average score" value={avg === null ? 'Not graded yet' : `${avg}%`} hint={`${graded.length} graded`} /><Stat label="Last active" value={timeAgo(s.lastActiveAt)} /></Card>
        {courseList}
        <Card className="p-5"><h3 className="section-title mb-4">Contact</h3><div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4"><Stat label="Email" value={<span className="break-all">{s.email}</span>} /><Stat label="Phone" value={s.phone} />{admin && <Stat label="Address" value={s.address || '—'} />}<Stat label="Registered" value={fmtDate(s.registeredAt)} /></div></Card>
      </div>}
      {tab === 'courses' && courseList}
      {tab === 'attendance' && <Card className="overflow-hidden"><CardHeader title="Attendance history" subtitle={rate === null ? undefined : `${rate}% overall`} /><DataTable rows={history} rowKey={(h) => h.batchId + h.date} columns={[{ key: 'd', header: 'Date', sort: (h) => h.date, render: (h) => fmtDate(h.date) }, { key: 'b', header: 'Batch', render: (h) => data.batches.find((b) => b.id === h.batchId)?.name }, { key: 'm', header: 'Status', sort: (h) => h.mark, render: (h) => <StatusBadge status={h.mark} label={h.mark === 'late' ? 'Late' : undefined} /> }]} empty={<EmptyState icon={Activity} title="No classes recorded yet" />} /></Card>}
      {tab === 'assignments' && <Card className="overflow-hidden"><DataTable rows={assigns} rowKey={(x) => x.a.id} empty={<EmptyState icon={ClipboardList} title="No assignments yet" />} columns={[{ key: 't', header: 'Assignment', sort: (x) => x.a.title, render: (x) => <span className="font-medium">{x.a.title}</span> }, { key: 'd', header: 'Deadline', sort: (x) => x.a.deadline, render: (x) => <span className="whitespace-nowrap">{fmtDate(x.a.deadline)}</span> }, { key: 's', header: 'Status', render: (x) => <StatusBadge status={x.state === 'pending' ? 'not_submitted' : x.state} /> }, { key: 'm', header: 'Marks', render: (x) => x.submission?.marks !== undefined ? `${x.submission.marks}/${x.a.maxMarks}` : '—' }]} /></Card>}
      {tab === 'fees' && admin && <FeePanel student={s} />}
      {tab === 'messages' && admin && <Card>{convs.length ? <ul className="divide-y divide-line">{convs.flatMap((c) => c.messages).slice(-8).reverse().map((m) => <li key={m.id} className="px-5 py-3.5"><p className="text-[13px] font-semibold">{m.senderId === s.id ? s.name : 'You'} <span className="font-normal text-muted">· {timeAgo(m.at)}</span></p><p className="mt-0.5">{m.text || m.attachment?.name}</p></li>)}</ul> : <EmptyState icon={MessageSquare} title="No messages yet" action={<Button to={`/admin/messages?to=${s.id}`}>Send a message</Button>} />}</Card>}
      {tab === 'activity' && admin && <Card>{acts.length ? <ul className="divide-y divide-line">{acts.map((a) => <li key={a.id} className="flex items-center justify-between gap-3 px-5 py-3.5 text-[13px]"><span><span className="capitalize">{a.verb}</span> <span className="font-medium">{a.target}</span></span><span className="shrink-0 text-xs text-muted">{timeAgo(a.at)}</span></li>)}</ul> : <EmptyState icon={Activity} title="No recent activity" description={`Last active ${timeAgo(s.lastActiveAt)}.`} />}</Card>}
      {!admin && s.status === 'inactive' && <Badge tone="warning">This account is inactive</Badge>}
    </>
  );
}
