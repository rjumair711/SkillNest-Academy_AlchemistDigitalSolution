import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { BookOpen, CalendarClock, ClipboardCheck, ClipboardList, ExternalLink, GraduationCap, Layers, Plus, SearchX } from 'lucide-react';
import { useMe, useStore } from '@/store/AppStore';
import { assignmentStats, attendanceStats, batchLearningRate, batchStudents, conversationUnread, courseProgress, findPerson, instructorScope, performanceLabel, personName } from '@/lib/selectors';
import { cn, fmtBytes, fmtDate, fmtDateTime, pct, timeAgo, toDay, uid } from '@/lib/utils';
import type { Submission } from '@/types';
import { Avatar, Badge, Button, Card, CardHeader, CardLink, EmptyState, KpiCard, PageHeader, ProgressBar, SectionLabel, Stat, StatusBadge } from '@/components/ui/primitives';
import { FilterSelect, Input, SearchInput, Select, Textarea } from '@/components/ui/form';
import { Tabs, useToast } from '@/components/ui/overlay';
import { DataTable, FileUpload, FilterBar, NotFoundCard, useInitialLoad, type UploadedFile } from '@/components/ui/data';
import { ColumnChart, DonutChart } from '@/components/charts/charts';
import { CourseThumb, ResourceCard, resourceType } from '@/components/learning/learning';
import { SessionList, upcomingSessions } from '@/pages/admin/AdminDashboard';

export function InstructorDashboard() {
  const { data } = useStore();
  const me = useMe();
  const sc = instructorScope(data, me.id);
  const active = sc.batches.filter((b) => b.status === 'active');
  const students = sc.students.filter((s) => s.status === 'active');
  const ids = new Set(sc.assignments.map((a) => a.id));
  const subs = data.submissions.filter((s) => ids.has(s.assignmentId)).sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
  const queue = subs.filter((s) => s.status !== 'graded');
  const sessions = upcomingSessions(data, sc.batchIds, 4);
  const by = (s: Submission['status']) => subs.filter((x) => x.status === s).length;
  const deadlines = sc.assignments.filter((a) => a.status === 'active' && new Date(a.deadline) > new Date()).sort((a, b) => a.deadline.localeCompare(b.deadline));
  const bands = [[0, 24], [25, 49], [50, 74], [75, 100]].map(([a, z]) => ({ label: `${a}–${z}%`, value: active.flatMap((b) => batchStudents(data, b.id).map((s) => courseProgress(data, s.id, b.courseId).percent)).filter((p) => p >= a! && p <= z!).length }));
  const convs = data.conversations.filter((c) => c.participants.includes(me.id) && c.messages.length).map((c) => ({ c, other: findPerson(data, c.participants.find((p) => p !== me.id)!), last: c.messages[c.messages.length - 1]! })).sort((a, b) => b.last.at.localeCompare(a.last.at)).slice(0, 3);
  const news = data.announcements.filter((a) => a.status === 'published' && (a.authorId === me.id || a.audience !== 'students')).slice(0, 3);
  return (
    <>
      <PageHeader title={`Welcome back, ${me.name.split(' ')[0]}!`} subtitle={queue.length ? `${queue.length} submissions are waiting for your review.` : 'Your review queue is clear.'} actions={<><Button variant="secondary" to="/instructor/announcements">Post update</Button><Button icon={Plus} to="/instructor/assignments/new">Create assignment</Button></>} />
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-5">
        <KpiCard icon={GraduationCap} label="Assigned students" value={students.length} to="/instructor/students" /><KpiCard icon={BookOpen} label="Active courses" value={sc.courses.filter((c) => c.status === 'published').length} tone="info" to="/instructor/courses" />
        <KpiCard icon={Layers} label="Active batches" value={active.length} to="/instructor/batches" /><KpiCard icon={ClipboardCheck} label="To review" value={queue.length} tone="warning" to="/instructor/assignments" /><KpiCard icon={CalendarClock} label="Upcoming classes" value={sessions.length} tone="success" footer={<p className="mt-2 text-xs text-muted">{sessions[0] ? `Next: ${fmtDate(sessions[0].date.toISOString(), { weekday: 'short', month: 'short', day: 'numeric' })}` : 'None scheduled'}</p>} />
      </div>
      <div className="mt-5 grid items-start gap-5 xl:grid-cols-3">
        <Card className="overflow-hidden xl:col-span-2"><CardHeader title="Recent submissions" action={<CardLink to="/instructor/assignments" />} />{queue.length ? <ul className="divide-y divide-line">{queue.slice(0, 5).map((s) => <li key={s.id} className="flex flex-wrap items-center gap-3 px-5 py-3"><Avatar id={s.studentId} name={personName(data, s.studentId)} /><span className="min-w-0 flex-1"><span className="block truncate text-[13px] font-semibold">{personName(data, s.studentId)}</span><span className="block truncate text-xs text-muted">{data.assignments.find((a) => a.id === s.assignmentId)?.title} · {timeAgo(s.submittedAt)}</span></span><StatusBadge status={s.status} /><Button size="sm" variant="soft" to={`/instructor/assignments/${s.assignmentId}?s=${s.id}`}>Review</Button></li>)}</ul> : <EmptyState compact icon={ClipboardCheck} title="All caught up" />}</Card>
        <Card className="overflow-hidden"><CardHeader title="Upcoming classes" /><SessionList sessions={sessions} /></Card>
        <Card className="xl:col-span-2"><CardHeader title="Student progress" subtitle="Students in active batches, by lessons completed" /><div className="px-4 pb-4"><ColumnChart data={bands} name="students" height={210} /></div></Card>
        <Card><CardHeader title="Assignment status" /><div className="p-5 pt-2 [&>div]:!flex-col"><DonutChart centerLabel="submissions" colors={['#16A36A', '#3995DB', '#E08A1E', '#E65353']} data={[{ label: 'Graded', value: by('graded') }, { label: 'Submitted', value: by('submitted') }, { label: 'Under review', value: by('under_review') }, { label: 'Late', value: by('late') }]} /></div></Card>
        <Card className="overflow-hidden"><CardHeader title="My courses" action={<CardLink to="/instructor/courses" />} /><ul className="divide-y divide-line">{sc.courses.map((c) => <li key={c.id}><Link to={`/instructor/courses/${c.id}`} className="flex items-center gap-3 px-5 py-3 hover:bg-canvas"><CourseThumb course={c} className="h-11 w-14 rounded-lg" iconSize={18} /><span className="min-w-0 flex-1"><span className="block truncate text-[13px] font-semibold">{c.title}</span><span className="text-xs text-muted">{c.modules.length} modules</span></span><StatusBadge status={c.status} /></Link></li>)}</ul></Card>
        <Card><CardHeader title="My batches" action={<CardLink to="/instructor/batches" />} /><ul className="space-y-4 px-5 pb-5">{sc.batches.map((b) => { const r = batchLearningRate(data, b.id); return <li key={b.id}><div className="mb-1.5 flex justify-between gap-2 text-[13px]"><Link to={`/instructor/batches/${b.id}`} className="truncate font-medium hover:text-primary">{b.name}</Link><span className="font-semibold">{r}%</span></div><ProgressBar value={r} size="sm" /></li>; })}{!sc.batches.length && <li className="text-muted">No batches assigned yet.</li>}</ul></Card>
        <Card><CardHeader title="Upcoming deadlines" /><ul className="divide-y divide-line">{deadlines.map((a) => { const s = assignmentStats(data, a.id); return <li key={a.id}><Link to={`/instructor/assignments/${a.id}`} className="block px-5 py-3 hover:bg-canvas"><span className="block text-[13px] font-semibold">{a.title}</span><span className="text-xs text-muted">{fmtDate(a.deadline)} · {s.total} of {s.expected} submitted</span></Link></li>; })}{!deadlines.length && <li className="px-5 pb-5 text-muted">No open deadlines.</li>}</ul></Card>
        <Card className="overflow-hidden xl:col-span-2"><CardHeader title="Recent messages" action={<CardLink to="/instructor/messages" />} /><ul className="divide-y divide-line">{convs.map(({ c, other, last }) => <li key={c.id}><Link to={`/instructor/messages?c=${c.id}`} className="flex items-center gap-3 px-5 py-3 hover:bg-canvas"><Avatar id={other?.id} name={other?.name ?? '?'} /><span className="min-w-0 flex-1"><span className="block text-[13px] font-semibold">{other?.name}</span><span className="block truncate text-xs text-muted">{last.text || last.attachment?.name}</span></span>{conversationUnread(c, me.id) > 0 && <Badge tone="primary">New</Badge>}</Link></li>)}{!convs.length && <li className="px-5 pb-5 text-muted">No messages yet.</li>}</ul></Card>
        <Card><CardHeader title="Announcements" action={<CardLink to="/instructor/announcements" />} /><ul className="divide-y divide-line">{news.map((a) => <li key={a.id} className="px-5 py-3"><p className="text-[13px] font-semibold">{a.title}</p><p className="text-xs text-muted">{personName(data, a.authorId)} · {timeAgo(a.createdAt)}</p></li>)}</ul></Card>
      </div>
    </>
  );
}

export function InstructorAssignments() {
  const { data } = useStore();
  const me = useMe();
  const nav = useNavigate();
  const loading = useInitialLoad();
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [batch, setBatch] = useState('');
  const sc = instructorScope(data, me.id);
  const rows = sc.assignments.filter((a) => a.title.toLowerCase().includes(q.toLowerCase()) && (!status || a.status === status) && (!batch || a.batchId === batch)).map((a) => ({ a, st: assignmentStats(data, a.id), c: data.courses.find((c) => c.id === a.courseId) }));
  return (
    <>
      <PageHeader title="Assignments" subtitle="Set work, track submissions and grade." actions={<Button icon={Plus} to="/instructor/assignments/new">Create assignment</Button>} />
      <Card className="overflow-hidden">
        <FilterBar><SearchInput value={q} onChange={setQ} placeholder="Search assignments" /><FilterSelect label="All statuses" value={status} onChange={setStatus} options={['active', 'closed', 'draft'].map((v) => ({ value: v, label: v[0]!.toUpperCase() + v.slice(1) }))} /><FilterSelect label="All batches" value={batch} onChange={setBatch} options={sc.batches.map((b) => ({ value: b.id, label: b.name }))} /></FilterBar>
        <DataTable loading={loading} rows={rows} rowKey={(r) => r.a.id} onRowClick={(r) => nav(`/instructor/assignments/${r.a.id}`)} empty={<EmptyState icon={ClipboardList} title="No assignments found" action={<Button to="/instructor/assignments/new">Create assignment</Button>} />}
          card={({ a, st }) => <Link to={`/instructor/assignments/${a.id}`} className="block"><span className="flex items-start justify-between gap-2"><span className="font-semibold">{a.title}</span><StatusBadge status={a.status} /></span><span className="mt-1 block text-[13px] text-muted">Due {fmtDate(a.deadline)}</span><span className="mt-2 block text-[13px]">{st.total} of {st.expected} submitted, <b>{st.pending} to review</b></span></Link>}
          columns={[
            { key: 't', header: 'Assignment', sort: (r) => r.a.title, render: (r) => <span className="block min-w-[220px]"><Link to={`/instructor/assignments/${r.a.id}`} className="block font-semibold hover:text-primary">{r.a.title}</Link><span className="text-xs text-muted">{r.c?.title} · {r.c?.modules.find((m) => m.id === r.a.moduleId)?.title}</span></span> },
            { key: 'b', header: 'Batch', render: (r) => <span className="block min-w-[150px]">{data.batches.find((b) => b.id === r.a.batchId)?.name}</span> }, { key: 'd', header: 'Deadline', sort: (r) => r.a.deadline, render: (r) => <span className="whitespace-nowrap">{fmtDate(r.a.deadline)}</span> },
            { key: 's', header: 'Submitted', sort: (r) => r.st.total, render: (r) => `${r.st.total}/${r.st.expected}` }, { key: 'p', header: 'To review', sort: (r) => r.st.pending, render: (r) => r.st.pending ? <Badge tone="warning">{r.st.pending}</Badge> : '0' }, { key: 'g', header: 'Graded', sort: (r) => r.st.graded, render: (r) => r.st.graded }, { key: 'x', header: 'Status', render: (r) => <StatusBadge status={r.a.status} /> },
          ]} />
      </Card>
    </>
  );
}

const TYPES = ['.zip', '.pdf', '.docx', '.png', '.fig', '.py', '.md'];
export function AssignmentForm() {
  const { data, actions } = useStore();
  const me = useMe();
  const nav = useNavigate();
  const toast = useToast();
  const { id } = useParams();
  const a = data.assignments.find((x) => x.id === id);
  const sc = instructorScope(data, me.id);
  const [f, setF] = useState({ title: a?.title ?? '', description: a?.description ?? '', instructions: a?.instructions ?? '', courseId: a?.courseId ?? '', moduleId: a?.moduleId ?? '', batchId: a?.batchId ?? '', date: a ? toDay(new Date(a.deadline)) : '', time: a ? new Date(a.deadline).toTimeString().slice(0, 5) : '23:59', maxMarks: String(a?.maxMarks ?? 100), fileTypes: a?.fileTypes ?? ['.zip', '.pdf'] });
  const [files, setFiles] = useState<UploadedFile[]>(a?.resources.map(({ name, size, path }) => ({ name, size, path })) ?? []);
  const [newId] = useState(() => uid('a'));
  const assignmentId = a?.id ?? newId;
  const [err, setErr] = useState<Record<string, string>>({});
  const set = (p: Partial<typeof f>) => setF({ ...f, ...p });
  if (id && (!a || !sc.assignments.includes(a))) return <NotFoundCard title="Assignment not found" back="/instructor/assignments" />;
  const save = (draft: boolean) => {
    const x: Record<string, string> = {};
    const deadline = new Date(`${f.date}T${f.time || '23:59'}`);
    if (!f.title.trim()) x.title = 'Add a title.';
    if (!f.courseId) x.courseId = 'Choose a course.';
    if (!f.batchId) x.batchId = 'Choose a batch.';
    if (!f.date) x.date = 'Choose a deadline.';
    else if (!a && !draft && deadline <= new Date()) x.date = 'The deadline must be in the future.';
    if (!(Number(f.maxMarks) > 0)) x.maxMarks = 'Enter a number above zero.';
    const top = Math.max(0, ...data.submissions.filter((s) => s.assignmentId === a?.id).map((s) => s.marks ?? 0));
    if (Number(f.maxMarks) < top) x.maxMarks = `A submission already scored ${top}.`;
    if (!draft) { if (!f.description.trim()) x.description = 'Describe the assignment.'; if (!f.instructions.trim()) x.instructions = 'Add instructions.'; if (!f.moduleId) x.moduleId = 'Choose a module.'; if (!f.fileTypes.length) x.fileTypes = 'Allow at least one file type.'; }
    setErr(x);
    if (Object.keys(x).length) { toast.error('Check the highlighted fields'); return; }
    const out = { title: f.title.trim(), description: f.description, instructions: f.instructions, courseId: f.courseId, moduleId: f.moduleId, batchId: f.batchId, deadline: deadline.toISOString(), maxMarks: Number(f.maxMarks), fileTypes: f.fileTypes, resources: files.map((r) => ({ id: uid('r'), name: r.name, size: r.size, type: resourceType(r.name), path: r.path })), createdBy: a?.createdBy ?? me.id, status: draft ? ('draft' as const) : ('active' as const) };
    if (a) actions.updateAssignment(a.id, out);
    const target = a?.id ?? actions.createAssignment(out, assignmentId);
    toast.success(draft ? 'Draft saved' : a ? 'Assignment updated' : 'Assignment published'); nav(`/instructor/assignments/${target}`);
  };
  const locked = !!a && assignmentStats(data, a.id).total > 0;
  return (
    <>
      <PageHeader breadcrumbs={[{ label: 'Assignments', to: '/instructor/assignments' }, { label: a?.title ?? 'Create assignment' }]} title={a ? 'Edit assignment' : 'Create assignment'} />
      <form noValidate onSubmit={(e) => { e.preventDefault(); save(false); }} className="grid max-w-6xl items-start gap-5 lg:grid-cols-[1fr_340px]">
        <Card className="space-y-4 p-6"><Input label="Title" value={f.title} error={err.title} onChange={(e) => set({ title: e.target.value })} /><Textarea label="Description" rows={3} value={f.description} error={err.description} onChange={(e) => set({ description: e.target.value })} /><Textarea label="Instructions" rows={7} hint="Put each requirement on its own line. Students see them as a checklist." value={f.instructions} error={err.instructions} onChange={(e) => set({ instructions: e.target.value })} /><div><p className="label">Resources</p><FileUpload compact value={files} onChange={setFiles} maxMB={25} target={{ kind: 'assignments', owner: assignmentId }} /></div></Card>
        <Card className="space-y-4 p-6">
          <Select label="Course" disabled={locked} placeholder="Choose a course" value={f.courseId} error={err.courseId} onChange={(e) => set({ courseId: e.target.value, moduleId: '', batchId: '' })} options={sc.courses.map((c) => ({ value: c.id, label: c.title }))} />
          <Select label="Module" disabled={!f.courseId} placeholder="Choose a module" value={f.moduleId} error={err.moduleId} onChange={(e) => set({ moduleId: e.target.value })} options={data.courses.find((c) => c.id === f.courseId)?.modules.map((m) => ({ value: m.id, label: m.title })) ?? []} />
          <Select label="Batch" disabled={!f.courseId || locked} placeholder="Choose a batch" value={f.batchId} error={err.batchId} onChange={(e) => set({ batchId: e.target.value })} options={sc.batches.filter((b) => b.courseId === f.courseId).map((b) => ({ value: b.id, label: b.name }))} />
          <div className="grid grid-cols-2 gap-3"><Input label="Due date" type="date" value={f.date} error={err.date} onChange={(e) => set({ date: e.target.value })} /><Input label="Time" type="time" value={f.time} onChange={(e) => set({ time: e.target.value })} /></div>
          <Input label="Maximum marks" type="number" min={1} value={f.maxMarks} error={err.maxMarks} onChange={(e) => set({ maxMarks: e.target.value })} />
          <div><p className="label">Allowed file types</p><div className="flex flex-wrap gap-2">{TYPES.map((t) => <button key={t} type="button" aria-pressed={f.fileTypes.includes(t)} onClick={() => set({ fileTypes: f.fileTypes.includes(t) ? f.fileTypes.filter((x) => x !== t) : [...f.fileTypes, t] })} className={cn('chip', f.fileTypes.includes(t) && 'chip-active')}>{t}</button>)}</div>{err.fileTypes && <p role="alert" className="mt-1.5 text-xs font-medium text-danger">{err.fileTypes}</p>}</div>
          <div className="space-y-2 border-t border-line pt-4"><Button type="submit" className="w-full">{a && a.status !== 'draft' ? 'Save changes' : 'Publish assignment'}</Button>{!locked && <Button variant="secondary" className="w-full" onClick={() => save(true)}>Save as draft</Button>}</div>
        </Card>
      </form>
    </>
  );
}

type Filter = 'all' | 'review' | 'graded';
export function GradingWorkspace() {
  const { id } = useParams();
  const { data, actions } = useStore();
  const me = useMe();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const [filter, setFilter] = useState<Filter>('all');
  const a = data.assignments.find((x) => x.id === id);
  if (!a || !instructorScope(data, me.id).assignments.includes(a)) return <NotFoundCard title="Assignment not found" back="/instructor/assignments" />;
  const all = data.submissions.filter((s) => s.assignmentId === a.id).sort((x, y) => Number(x.status === 'graded') - Number(y.status === 'graded') || x.submittedAt.localeCompare(y.submittedAt));
  const list = all.filter((s) => filter === 'all' || (filter === 'graded') === (s.status === 'graded'));
  const current = all.find((s) => s.id === params.get('s')) ?? list[0] ?? all[0];
  const missing = batchStudents(data, a.batchId).filter((s) => s.status !== 'inactive' && !all.some((x) => x.studentId === s.id));
  const st = assignmentStats(data, a.id);
  const goNext = (from: string) => { const n = all.find((s) => s.id !== from && s.status !== 'graded'); if (n) setParams({ s: n.id }); };
  return (
    <>
      <PageHeader breadcrumbs={[{ label: 'Assignments', to: '/instructor/assignments' }, { label: a.title }]} title={<span className="flex flex-wrap items-center gap-3">{a.title}<StatusBadge status={a.status} /></span>} subtitle={`${data.batches.find((b) => b.id === a.batchId)?.name} · due ${fmtDateTime(a.deadline)}`} actions={<>{a.status !== 'draft' && <Button variant="secondary" onClick={() => { const status = a.status === 'active' ? 'closed' : 'active'; actions.updateAssignment(a.id, { status }); toast.success(status === 'closed' ? 'Assignment closed' : 'Assignment reopened'); }}>{a.status === 'active' ? 'Close' : 'Reopen'}</Button>}<Button variant="secondary" to={`/instructor/assignments/${a.id}/edit`}>Edit</Button></>} />
      <Card className="mb-5 grid grid-cols-2 gap-5 p-5 lg:grid-cols-4"><Stat label="Submitted" value={`${st.total} of ${st.expected}`} /><Stat label="To review" value={st.pending} /><Stat label="Graded" value={st.graded} /><Stat label="Average" value={st.graded ? `${st.avg}/${a.maxMarks}` : '—'} /></Card>
      <div className="grid items-start gap-5 lg:grid-cols-[280px_1fr]">
        <Card className="overflow-hidden lg:sticky lg:top-20"><div className="border-b border-line p-3"><Tabs<Filter> variant="pill" value={filter} onChange={setFilter} tabs={[{ value: 'all', label: 'All' }, { value: 'review', label: 'To review' }, { value: 'graded', label: 'Graded' }]} /></div>
          <ul className="max-h-[260px] divide-y divide-line overflow-y-auto lg:max-h-[calc(100vh-200px)]">{list.map((s) => <li key={s.id}><button onClick={() => setParams({ s: s.id })} aria-current={s.id === current?.id ? 'true' : undefined} className={cn('flex w-full items-center gap-3 px-4 py-3 text-left', s.id === current?.id ? 'bg-primary-50' : 'hover:bg-canvas')}><Avatar id={s.studentId} name={personName(data, s.studentId)} size={32} /><span className="min-w-0"><span className="block truncate text-[13px] font-semibold">{personName(data, s.studentId)}</span><span className="mt-1 block"><StatusBadge status={s.status} label={s.status === 'graded' ? `${s.marks}/${a.maxMarks}` : undefined} /></span></span></button></li>)}{!list.length && <li className="p-6 text-center text-[13px] text-muted">Nothing here.</li>}</ul>
          {missing.length > 0 && <div className="border-t border-line p-4"><p className="text-xs font-semibold text-muted">Not submitted ({missing.length})</p><p className="mt-1 text-[13px]">{missing.map((s) => s.name).join(', ')}</p></div>}
        </Card>
        {current ? <GradePanel key={current.id} sub={current} max={a.maxMarks} onNext={() => goNext(current.id)} hasNext={all.some((s) => s.id !== current.id && s.status !== 'graded')} /> : <Card><EmptyState icon={ClipboardList} title="No submissions yet" description="Work appears here as soon as students submit it." /></Card>}
      </div>
    </>
  );
}

function GradePanel({ sub, max, onNext, hasNext }: { sub: Submission; max: number; onNext: () => void; hasNext: boolean }) {
  const { data, actions } = useStore();
  const toast = useToast();
  const [marks, setMarks] = useState(sub.marks !== undefined ? String(sub.marks) : '');
  const [feedback, setFeedback] = useState(sub.feedback ?? '');
  const [err, setErr] = useState<{ marks?: string; feedback?: string }>({});
  const student = data.students.find((s) => s.id === sub.studentId);
  const save = (next: boolean) => {
    const n = Number(marks);
    const x: typeof err = {};
    if (marks === '' || !(n >= 0 && n <= max)) x.marks = `Enter a mark from 0 to ${max}.`;
    if (!feedback.trim()) x.feedback = 'Add feedback for the student.';
    setErr(x);
    if (Object.keys(x).length) return;
    actions.gradeSubmission(sub.id, n, feedback.trim());
    toast.success('Grade saved', `${student?.name}: ${n}/${max}`);
    if (next) onNext();
  };
  const link = (label: string, url?: string) => url && <a href={url} target="_blank" rel="noopener noreferrer" className="flex items-center justify-between gap-2 rounded-lg border border-line p-3 text-[13px] font-medium hover:border-primary-300 hover:text-primary"><span className="min-w-0"><span className="block">{label}</span><span className="block truncate text-xs font-normal text-muted">{url.replace('https://', '')}</span></span><ExternalLink size={15} className="shrink-0" /></a>;
  return (
    <div className="grid min-w-0 items-start gap-5 xl:grid-cols-[280px_1fr]">
      <Card className="space-y-5 p-5">
        <div className="flex items-center gap-3"><Avatar id={sub.studentId} name={student?.name ?? '?'} size={44} /><div className="min-w-0"><Link to={`/instructor/students/${sub.studentId}`} className="block truncate font-semibold hover:text-primary">{student?.name}</Link><p className="text-xs text-muted">{student?.code}</p></div></div>
        <Stat label="Submitted" value={fmtDateTime(sub.submittedAt)} hint={sub.late ? <span className="font-medium text-danger">After the deadline</span> : 'On time'} />
        <div className="space-y-2"><SectionLabel>Files and links</SectionLabel>{sub.files.map((x) => <ResourceCard key={x.name} resource={x} />)}{link('GitHub repository', sub.githubUrl)}{link('Live project', sub.projectUrl)}</div>
        <Button variant="secondary" size="sm" className="w-full" to={`/instructor/messages?to=${sub.studentId}`}>Message student</Button>
      </Card>
      <Card className="overflow-hidden">
        <div className="border-b border-line p-5"><div className="mb-3 flex items-center justify-between"><h2 className="section-title">Submission preview</h2><StatusBadge status={sub.status} /></div>
          <div className="rounded-lg bg-canvas p-5"><p className="text-xs text-muted">Student's note</p><p className="mt-1 leading-relaxed">{sub.comments || 'No note was included.'}</p>{sub.files.length > 0 && <ul className="mt-4 border-t border-line pt-3 text-[13px]">{sub.files.map((x) => <li key={x.name} className="flex justify-between gap-2 py-1"><span className="truncate font-medium">{x.name}</span><span className="text-muted">{fmtBytes(x.size)}</span></li>)}</ul>}</div>
        </div>
        <form noValidate onSubmit={(e) => { e.preventDefault(); save(false); }} className="space-y-5 p-5">
          <div className="flex items-end gap-4"><Input label="Marks" type="number" min={0} max={max} value={marks} onChange={(e) => setMarks(e.target.value)} className="w-28 text-lg font-semibold" aria-invalid={!!err.marks} /><p className="pb-2.5 text-muted">out of {max}{marks !== '' && Number(marks) <= max && <span className="ml-2 font-semibold text-ink">{pct(Number(marks), max)}%</span>}</p></div>
          {err.marks && <p role="alert" className="!mt-1.5 text-xs font-medium text-danger">{err.marks}</p>}
          <Textarea label="Feedback" rows={6} value={feedback} error={err.feedback} onChange={(e) => setFeedback(e.target.value)} placeholder="What worked well, and what should they improve?" />
          <div className="flex flex-wrap gap-2"><Button type="submit">{sub.status === 'graded' ? 'Update grade' : 'Save grade'}</Button>{hasNext && <Button variant="secondary" onClick={() => save(true)}>Save and review next</Button>}{(sub.status === 'submitted' || sub.status === 'late') && <Button variant="ghost" onClick={() => { actions.setSubmissionStatus(sub.id, 'under_review'); toast.info('Marked as under review'); }}>Mark under review</Button>}</div>
          {sub.gradedAt && <p className="text-xs text-muted">Graded {fmtDateTime(sub.gradedAt)}</p>}
        </form>
      </Card>
    </div>
  );
}

export function StudentProgressPage() {
  const { data } = useStore();
  const me = useMe();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const sc = instructorScope(data, me.id);
  const [q, setQ] = useState('');
  const [batch, setBatch] = useState('');
  const [course, setCourse] = useState(params.get('course') ?? '');
  const [perf, setPerf] = useState('');
  const rows = sc.students.flatMap((s) => s.enrollments.filter((e) => sc.batchIds.includes(e.batchId)).map((e) => {
    const p = courseProgress(data, s.id, e.courseId); const att = attendanceStats(data, s.id, e.batchId);
    const graded = data.submissions.filter((x) => x.studentId === s.id && x.status === 'graded').flatMap((x) => { const a = data.assignments.find((y) => y.id === x.assignmentId); return a?.batchId === e.batchId ? [(x.marks! / a.maxMarks) * 100] : []; });
    const score = graded.length ? Math.round(graded.reduce((x, y) => x + y, 0) / graded.length) : null;
    const b = data.batches.find((x) => x.id === e.batchId)!;
    return { s, e, p, att, score, b, label: b.status === 'upcoming' ? 'upcoming' : b.status === 'completed' ? 'completed' : performanceLabel(p.percent, att.rate, score) };
  })).filter((r) => r.s.name.toLowerCase().includes(q.toLowerCase()) && (!batch || r.e.batchId === batch) && (!course || r.e.courseId === course) && (!perf || r.label === perf));
  return (
    <>
      <PageHeader title="Student progress" subtitle="Progress, attendance and scores combined, so you can see who needs help." />
      <Card className="overflow-hidden">
        <FilterBar><SearchInput value={q} onChange={setQ} placeholder="Search students" /><FilterSelect label="All courses" value={course} onChange={setCourse} options={sc.courses.map((c) => ({ value: c.id, label: c.title }))} /><FilterSelect label="All batches" value={batch} onChange={setBatch} options={sc.batches.map((b) => ({ value: b.id, label: b.name }))} /><FilterSelect label="Any performance" value={perf} onChange={setPerf} options={[{ value: 'excellent', label: 'Excellent' }, { value: 'on_track', label: 'On Track' }, { value: 'at_risk', label: 'At Risk' }, { value: 'completed', label: 'Completed' }]} /></FilterBar>
        <DataTable rows={rows} rowKey={(r) => r.s.id + r.e.batchId} onRowClick={(r) => nav(`/instructor/students/${r.s.id}`)} empty={<EmptyState icon={SearchX} title="No students match" />}
          card={(r) => <Link to={`/instructor/students/${r.s.id}`} className="block"><span className="flex items-center gap-3"><Avatar id={r.s.id} name={r.s.name} /><span className="min-w-0 flex-1"><span className="block truncate font-semibold">{r.s.name}</span><span className="block truncate text-xs text-muted">{r.b.name}</span></span><StatusBadge status={r.label} /></span><span className="mt-3 flex items-center gap-2"><ProgressBar value={r.p.percent} size="sm" /><span className="text-xs font-semibold">{r.p.percent}%</span></span></Link>}
          columns={[
            { key: 'n', header: 'Student', sort: (r) => r.s.name, render: (r) => <span className="flex items-center gap-3"><Avatar id={r.s.id} name={r.s.name} size={34} /><span className="whitespace-nowrap"><span className="block font-semibold">{r.s.name}</span><span className="text-xs text-muted">{r.b.name}</span></span></span> },
            { key: 'p', header: 'Completion', sort: (r) => r.p.percent, render: (r) => <span className="flex w-32 items-center gap-2"><ProgressBar value={r.p.percent} size="sm" /><span className="text-xs font-semibold">{r.p.percent}%</span></span> }, { key: 'l', header: 'Lessons', sort: (r) => r.p.done, render: (r) => `${r.p.done}/${r.p.total}` },
            { key: 'sc', header: 'Avg. score', sort: (r) => r.score ?? -1, render: (r) => r.score === null ? '—' : `${r.score}%` }, { key: 'a', header: 'Attendance', sort: (r) => r.att.total ? r.att.rate : -1, render: (r) => r.att.total ? <span className={r.att.rate < 75 ? 'font-semibold text-danger' : ''}>{r.att.rate}%</span> : '—' },
            { key: 'la', header: 'Last active', sort: (r) => r.s.lastActiveAt, render: (r) => <span className="whitespace-nowrap text-muted">{timeAgo(r.s.lastActiveAt)}</span> }, { key: 'x', header: 'Performance', sort: (r) => r.label, render: (r) => <StatusBadge status={r.label} /> },
          ]} />
      </Card>
    </>
  );
}
