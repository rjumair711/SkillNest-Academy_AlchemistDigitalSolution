import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { AlertTriangle, CalendarDays, Check, Clock, Download, Layers, Megaphone, Plus, Save, UserX, Users } from 'lucide-react';
import { useMe, useStore } from '@/store/AppStore';
import { assignmentStats, attendanceStats, batchAttendance, batchLearningRate, batchProgress, batchStudents, courseProgress, monthlySeries, personName } from '@/lib/selectors';
import { cn, downloadText, fmtDate, pct, timeAgo, toCSV, todayISO } from '@/lib/utils';
import type { AttendanceMark, Batch, BatchStatus, Student } from '@/types';
import { Avatar, AvatarStack, Badge, Button, Card, CardHeader, EmptyState, PageHeader, ProgressBar, Stat, StatusBadge } from '@/components/ui/primitives';
import { FilterSelect, Input, SearchInput, Select, Textarea } from '@/components/ui/form';
import { ConfirmDialog, Drawer, Modal, Tabs, useToast } from '@/components/ui/overlay';
import { DataTable, NotFoundCard } from '@/components/ui/data';
import { ColumnChart, TrendChart } from '@/components/charts/charts';
import { SessionList, upcomingSessions } from './AdminDashboard';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function BatchesPage() {
  const { data } = useStore();
  const me = useMe();
  const admin = me.role === 'admin';
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [course, setCourse] = useState('');
  const [edit, setEdit] = useState<Batch | 'new' | null>(admin && params.get('new') ? 'new' : null);
  const list = data.batches.filter((b) => (admin || b.instructorId === me.id) && b.name.toLowerCase().includes(q.toLowerCase()) && (!status || b.status === status) && (!course || b.courseId === course));
  return (
    <>
      <PageHeader title={admin ? 'Batches' : 'My batches'} subtitle="Cohorts, schedules and how far along they are." actions={admin && <Button icon={Plus} onClick={() => setEdit('new')}>Create batch</Button>} />
      <div className="mb-5 flex flex-wrap gap-2"><SearchInput value={q} onChange={setQ} placeholder="Search batches" className="w-full sm:w-72" /><FilterSelect label="All statuses" value={status} onChange={setStatus} options={['active', 'upcoming', 'completed'].map((v) => ({ value: v, label: v[0]!.toUpperCase() + v.slice(1) }))} />{admin && <FilterSelect label="All courses" value={course} onChange={setCourse} options={data.courses.map((c) => ({ value: c.id, label: c.title }))} />}</div>
      {!list.length && <Card><EmptyState icon={Layers} title="No batches found" description="Try a different search or filter." /></Card>}
      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">{list.map((b) => {
        const roster = batchStudents(data, b.id); const p = batchProgress(data, b.id);
        return (
          <Card key={b.id} className="flex flex-col p-5 transition-shadow hover:shadow-pop">
            <div className="flex items-center justify-between"><StatusBadge status={b.status} />{admin && <Button size="sm" variant="ghost" onClick={() => setEdit(b)} aria-label={`Edit ${b.name}`}>Edit</Button>}</div>
            <Link to={`/${me.role}/batches/${b.id}`} className="mt-2 font-display text-base font-bold hover:text-primary">{b.name}</Link><p className="text-[13px] text-muted">{data.courses.find((c) => c.id === b.courseId)?.title}</p>
            <ul className="my-4 space-y-2 text-[13px]"><li className="flex items-center gap-2"><Users size={15} className="text-muted" />{personName(data, b.instructorId)}</li><li className="flex items-center gap-2"><CalendarDays size={15} className="text-muted" />{fmtDate(b.startDate)} to {fmtDate(b.endDate)}</li><li className="flex items-center gap-2"><Clock size={15} className="text-muted" />{b.days.join(', ')}, {b.time}</li></ul>
            <div className="mb-4"><div className="mb-1.5 flex justify-between text-xs"><span className="text-muted">Completion</span><span className="font-semibold">{p}%</span></div><ProgressBar value={p} size="sm" label={`${b.name} completion`} /></div>
            <div className="mt-auto flex items-center justify-between border-t border-line pt-4"><AvatarStack people={roster} /><span className="text-[13px] text-muted">{roster.length} of {b.capacity} students</span></div>
          </Card>
        );
      })}</div>
      {edit && <BatchModal batch={edit === 'new' ? undefined : edit} onClose={() => { setEdit(null); setParams({}, { replace: true }); }} />}
    </>
  );
}

const to24 = (t?: string) => { const m = t?.trim().match(/(\d+):(\d+) (AM|PM)/); return m ? `${String((Number(m[1]) % 12) + (m[3] === 'PM' ? 12 : 0)).padStart(2, '0')}:${m[2]}` : ''; };
const to12 = (t: string) => { const [h, m] = t.split(':').map(Number) as [number, number]; return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };

function BatchModal({ batch, onClose }: { batch?: Batch; onClose: () => void }) {
  const { data, actions } = useStore();
  const toast = useToast();
  const times = batch?.time.split('–') ?? [];
  const [f, setF] = useState({ name: batch?.name ?? '', courseId: batch?.courseId ?? '', instructorId: batch?.instructorId ?? '', startDate: batch?.startDate ?? '', endDate: batch?.endDate ?? '', days: batch?.days ?? ([] as string[]), from: to24(times[0]) || '18:00', to: to24(times[1]) || '20:00', capacity: String(batch?.capacity ?? 25), description: batch?.description ?? '', status: batch?.status ?? ('upcoming' as BatchStatus), room: batch?.room ?? '' });
  const [err, setErr] = useState<Record<string, string>>({});
  const set = (p: Partial<typeof f>) => setF({ ...f, ...p });
  const enrolled = batch ? batchStudents(data, batch.id).length : 0;
  const save = () => {
    const x: Record<string, string> = {};
    if (!f.name.trim()) x.name = 'Name this batch.';
    if (!f.courseId) x.courseId = 'Choose a course.';
    if (!f.instructorId) x.instructorId = 'Choose an instructor.';
    if (!f.startDate) x.startDate = 'Choose a start date.';
    if (!f.endDate || f.endDate <= f.startDate) x.endDate = 'Choose a date after the start.';
    if (!f.days.length) x.days = 'Choose at least one day.';
    if (!f.from || !f.to || f.to <= f.from) x.to = 'End time must be after the start.';
    if (!(Number(f.capacity) >= Math.max(1, enrolled))) x.capacity = enrolled ? `${enrolled} students are already enrolled.` : 'Enter at least 1.';
    setErr(x);
    if (Object.keys(x).length) return;
    const { from, to, ...rest } = f;
    const out = { ...rest, name: f.name.trim(), capacity: Number(f.capacity), time: `${to12(from)} – ${to12(to)}`, days: DAYS.filter((d) => f.days.includes(d)), room: f.room || 'Online' };
    if (batch) actions.updateBatch(batch.id, out); else actions.addBatch(out);
    toast.success(batch ? 'Batch updated' : 'Batch created'); onClose();
  };
  return (
    <Modal open onClose={onClose} size="lg" title={batch ? 'Edit batch' : 'Create batch'} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={save}>{batch ? 'Save changes' : 'Create batch'}</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Input data-autofocus label="Batch name" placeholder="Web Development — Batch 05" value={f.name} error={err.name} onChange={(e) => set({ name: e.target.value })} fieldClassName="sm:col-span-2" />
        <Select label="Course" disabled={enrolled > 0} hint={enrolled ? 'Locked because students are enrolled.' : undefined} placeholder="Choose a course" value={f.courseId} error={err.courseId} onChange={(e) => set({ courseId: e.target.value, instructorId: data.courses.find((c) => c.id === e.target.value)?.instructorId ?? f.instructorId })} options={data.courses.filter((c) => c.status !== 'archived' || c.id === f.courseId).map((c) => ({ value: c.id, label: c.title }))} />
        <Select label="Instructor" placeholder="Choose an instructor" value={f.instructorId} error={err.instructorId} onChange={(e) => set({ instructorId: e.target.value })} options={data.instructors.map((i) => ({ value: i.id, label: i.name }))} />
        <Input label="Start date" type="date" value={f.startDate} error={err.startDate} onChange={(e) => set({ startDate: e.target.value })} /><Input label="End date" type="date" value={f.endDate} error={err.endDate} onChange={(e) => set({ endDate: e.target.value })} />
        <div className="sm:col-span-2"><p className="label">Class days</p><div className="flex flex-wrap gap-2">{DAYS.map((d) => <button key={d} type="button" aria-pressed={f.days.includes(d)} onClick={() => set({ days: f.days.includes(d) ? f.days.filter((x) => x !== d) : [...f.days, d] })} className={cn('chip', f.days.includes(d) && 'chip-active')}>{d}</button>)}</div>{err.days && <p role="alert" className="mt-1.5 text-xs font-medium text-danger">{err.days}</p>}</div>
        <Input label="Starts at" type="time" value={f.from} onChange={(e) => set({ from: e.target.value })} /><Input label="Ends at" type="time" value={f.to} error={err.to} onChange={(e) => set({ to: e.target.value })} />
        <Input label="Maximum students" type="number" min={1} value={f.capacity} error={err.capacity} onChange={(e) => set({ capacity: e.target.value })} /><Input label="Room" placeholder="Online" value={f.room} onChange={(e) => set({ room: e.target.value })} />
        <Select label="Status" value={f.status} onChange={(e) => set({ status: e.target.value as BatchStatus })} options={[{ value: 'upcoming', label: 'Upcoming' }, { value: 'active', label: 'Active' }, { value: 'completed', label: 'Completed' }]} />
        <Textarea label="Description" rows={3} value={f.description} onChange={(e) => set({ description: e.target.value })} fieldClassName="sm:col-span-2" />
      </div>
    </Modal>
  );
}

type Tab = 'overview' | 'students' | 'attendance' | 'announcements' | 'schedule' | 'performance';
export function BatchDetailPage() {
  const { id } = useParams();
  const { data } = useStore();
  const me = useMe();
  const nav = useNavigate();
  const [tab, setTab] = useState<Tab>('overview');
  const [edit, setEdit] = useState(false);
  const admin = me.role === 'admin';
  const b = data.batches.find((x) => x.id === id && (admin || x.instructorId === me.id));
  if (!b) return <NotFoundCard title="Batch not found" back={`/${me.role}/batches`} />;
  const roster = batchStudents(data, b.id);
  const att = batchAttendance(data, b.id);
  const news = data.announcements.filter((a) => a.batchId === b.id);
  const work = data.assignments.filter((a) => a.batchId === b.id);
  const ids = new Set(roster.map((s) => s.id));
  const acts = data.activity.filter((a) => ids.has(a.actorId)).slice(0, 5);
  const points = att.sessions.slice(-12).map((s) => ({ label: fmtDate(s.date, { month: 'short', day: 'numeric' }), value: s.rate }));
  const bands = [[0, 24], [25, 49], [50, 74], [75, 100]].map(([a, z]) => ({ label: `${a}–${z}%`, value: roster.filter((s) => { const p = courseProgress(data, s.id, b.courseId).percent; return p >= a! && p <= z!; }).length }));
  const attChart = points.length ? <div className="px-4 pb-4"><TrendChart data={points} name="attended" domain={[0, 100]} format={(n) => `${n}%`} /></div> : <EmptyState compact icon={CalendarDays} title="No classes recorded yet" />;
  return (
    <>
      <PageHeader breadcrumbs={[{ label: 'Batches', to: `/${me.role}/batches` }, { label: b.name }]} title={<span className="flex flex-wrap items-center gap-3">{b.name}<StatusBadge status={b.status} /></span>} subtitle={data.courses.find((c) => c.id === b.courseId)?.title} actions={admin ? <><Button variant="secondary" onClick={() => setEdit(true)}>Edit batch</Button><Button to={`/admin/attendance?batch=${b.id}`}>Take attendance</Button></> : <Button icon={Megaphone} to="/instructor/announcements">Post an update</Button>} />
      <Card className="mb-5 grid grid-cols-2 gap-5 p-5 lg:grid-cols-4"><Stat label="Students" value={`${roster.length} of ${b.capacity}`} /><Stat label="Schedule completed" value={`${batchProgress(data, b.id)}%`} /><Stat label="Average lesson progress" value={`${batchLearningRate(data, b.id)}%`} /><Stat label="Attendance" value={att.sessions.length ? `${att.rate}%` : 'No classes yet'} /></Card>
      <Tabs<Tab> className="mb-5" value={tab} onChange={setTab} tabs={[{ value: 'overview', label: 'Overview' }, { value: 'students', label: 'Students', count: roster.length }, { value: 'attendance', label: 'Attendance' }, { value: 'announcements', label: 'Announcements', count: news.length }, { value: 'schedule', label: 'Schedule' }, { value: 'performance', label: 'Performance' }]} />
      {tab === 'overview' && <div className="grid items-start gap-5 lg:grid-cols-2"><Card className="p-5"><h3 className="section-title">About this batch</h3><p className="mt-2 text-muted">{b.description || 'No description added.'}</p><div className="mt-5 grid grid-cols-2 gap-5"><Stat label="Instructor" value={personName(data, b.instructorId)} /><Stat label="Room" value={b.room} /><Stat label="Starts" value={fmtDate(b.startDate)} /><Stat label="Ends" value={fmtDate(b.endDate)} /></div></Card><Card><CardHeader title="Recent activity" />{acts.length ? <ul className="divide-y divide-line">{acts.map((a) => <li key={a.id} className="flex justify-between gap-3 px-5 py-3 text-[13px]"><span><b>{personName(data, a.actorId)}</b> {a.verb} {a.target}</span><span className="shrink-0 text-xs text-muted">{timeAgo(a.at)}</span></li>)}</ul> : <p className="px-5 pb-5 text-muted">Nothing recent.</p>}</Card><Card className="lg:col-span-2"><CardHeader title="Attendance trend" subtitle="Last 12 classes" />{attChart}</Card></div>}
      {tab === 'students' && <Card className="overflow-hidden"><DataTable rows={roster} rowKey={(s) => s.id} onRowClick={(s) => nav(`/${me.role}/students/${s.id}`)} empty={<EmptyState icon={Users} title="No students enrolled yet" />} columns={[
        { key: 'n', header: 'Student', sort: (s) => s.name, render: (s) => <span className="flex items-center gap-3"><Avatar id={s.id} name={s.name} src={s.avatar} size={32} /><span className="whitespace-nowrap font-semibold">{s.name}</span></span> },
        { key: 'p', header: 'Progress', sort: (s) => courseProgress(data, s.id, b.courseId).percent, render: (s) => { const p = courseProgress(data, s.id, b.courseId).percent; return <span className="flex w-32 items-center gap-2"><ProgressBar value={p} size="sm" /><span className="text-xs font-semibold">{p}%</span></span>; } },
        { key: 'a', header: 'Attendance', sort: (s) => attendanceStats(data, s.id, b.id).rate, render: (s) => { const a = attendanceStats(data, s.id, b.id); return a.total ? `${a.rate}%` : '—'; } }, { key: 's', header: 'Status', render: (s) => <StatusBadge status={s.status} /> }, { key: 'l', header: 'Last active', sort: (s) => s.lastActiveAt, render: (s) => <span className="whitespace-nowrap text-muted">{timeAgo(s.lastActiveAt)}</span> },
      ]} /></Card>}
      {tab === 'attendance' && <Card className="overflow-hidden"><CardHeader title="Class attendance" subtitle={`${att.sessions.length} classes recorded`} />{attChart}<DataTable rows={[...att.sessions].reverse()} rowKey={(s) => s.date} empty={<span />} columns={[{ key: 'd', header: 'Date', sort: (s) => s.date, render: (s) => fmtDate(s.date) }, { key: 'p', header: 'Present', render: (s) => s.present }, { key: 'l', header: 'Late', render: (s) => s.late }, { key: 'a', header: 'Absent', render: (s) => s.absent }, { key: 'r', header: 'Rate', sort: (s) => s.rate, render: (s) => `${s.rate}%` }]} /></Card>}
      {tab === 'announcements' && <Card>{news.length ? <ul className="divide-y divide-line">{news.map((a) => <li key={a.id} className="flex items-center justify-between gap-3 p-5"><div><p className="font-semibold">{a.title}</p><p className="text-xs text-muted">{personName(data, a.authorId)} · {fmtDate(a.createdAt)}</p></div><StatusBadge status={a.status} /></li>)}</ul> : <EmptyState icon={Megaphone} title="No announcements for this batch" action={<Button to={`/${me.role}/announcements`}>Write one</Button>} />}</Card>}
      {tab === 'schedule' && <Card className="overflow-hidden"><CardHeader title="Next classes" subtitle={`${b.days.join(', ')}, ${b.time}`} /><SessionList sessions={upcomingSessions(data, [b.id], 8)} /></Card>}
      {tab === 'performance' && <div className="grid items-start gap-5 lg:grid-cols-2"><Card><CardHeader title="Progress distribution" subtitle="Students by lessons completed" /><div className="px-4 pb-4"><ColumnChart data={bands} name="students" /></div></Card><Card><CardHeader title="Assignments" /><ul className="divide-y divide-line">{work.map((a) => { const s = assignmentStats(data, a.id); return <li key={a.id} className="px-5 py-3.5"><p className="font-medium">{a.title}</p><p className="mt-0.5 text-xs text-muted">{s.total} of {s.expected} submitted · {s.graded ? `average ${pct(s.avg, a.maxMarks)}%` : 'none graded yet'}</p></li>; })}{!work.length && <li className="px-5 pb-5 text-muted">No assignments yet.</li>}</ul></Card></div>}
      {edit && <BatchModal batch={b} onClose={() => setEdit(false)} />}
    </>
  );
}

const MARKS: [AttendanceMark, string, string][] = [['present', 'Present', 'bg-success text-white'], ['late', 'Late', 'bg-warning text-ink'], ['absent', 'Absent', 'bg-danger text-white']];
export function AttendancePage() {
  const { data, actions } = useStore();
  const toast = useToast();
  const [params] = useSearchParams();
  const initial = data.batches.find((b) => b.id === params.get('batch')) ?? data.batches.find((b) => b.status === 'active');
  const [course, setCourse] = useState(initial?.courseId ?? '');
  const [batchId, setBatchId] = useState(initial?.id ?? '');
  const [date, setDate] = useState(todayISO());
  const [marks, setMarks] = useState<Record<string, AttendanceMark>>({});
  const [dirty, setDirty] = useState(false);
  const [pending, setPending] = useState<(() => void) | null>(null);
  const [view, setView] = useState<Student | null>(null);
  const [q, setQ] = useState('');
  const batch = data.batches.find((b) => b.id === batchId);
  const saved = data.attendance[`${batchId}|${date}`];
  useEffect(() => { setMarks(saved ?? {}); setDirty(false); }, [batchId, date, saved]);
  const roster = batchStudents(data, batchId).filter((s) => s.status !== 'inactive' || saved?.[s.id]);
  const shown = roster.filter((s) => s.name.toLowerCase().includes(q.toLowerCase()));
  const count = (m: AttendanceMark) => roster.filter((s) => marks[s.id] === m).length;
  const marked = roster.filter((s) => marks[s.id]).length;
  const guard = (fn: () => void) => { if (dirty) setPending(() => fn); else fn(); };
  const att = batchAttendance(data, batchId);
  const monthly = monthlySeries(3).map((m) => { const s = att.sessions.filter((x) => x.date.startsWith(m.key)); return { label: m.label, value: s.length ? Math.round(s.reduce((a, x) => a + x.rate, 0) / s.length) : 0 }; });
  const low = roster.map((s) => ({ s, a: attendanceStats(data, s.id, batchId) })).filter((x) => x.a.total && x.a.rate < 75).sort((a, b) => a.a.rate - b.a.rate);
  const day = new Date(`${date}T12:00`).toLocaleDateString('en-US', { weekday: 'short' });
  const save = () => {
    if (marked < roster.length) { toast.warning(`${roster.length - marked} students aren't marked yet`, 'Mark everyone before saving.'); return; }
    actions.saveAttendance(batchId, date, marks); setDirty(false); toast.success('Attendance saved', `${batch?.name}, ${fmtDate(date)}`);
  };
  const exportCsv = () => downloadText('skillnest-attendance.csv', toCSV(roster.map((s) => { const a = attendanceStats(data, s.id, batchId); return { ID: s.code, Student: s.name, [date]: saved?.[s.id] ?? '', Present: a.present, Late: a.late, Absent: a.absent, 'Rate %': a.rate }; })), 'text/csv');
  const viewStats = view && attendanceStats(data, view.id, batchId);
  return (
    <>
      <PageHeader title="Attendance" subtitle="Pick a batch and date, mark the class, then save." actions={<Button variant="secondary" icon={Download} disabled={!roster.length} onClick={exportCsv}>Export</Button>} />
      <Card className="mb-5 grid gap-4 p-5 sm:grid-cols-3">
        <Select label="Course" value={course} onChange={(e) => { const v = e.target.value; guard(() => { setCourse(v); setBatchId(data.batches.find((b) => b.courseId === v)?.id ?? ''); }); }} options={data.courses.filter((c) => data.batches.some((b) => b.courseId === c.id)).map((c) => ({ value: c.id, label: c.title }))} />
        <Select label="Batch" value={batchId} onChange={(e) => { const v = e.target.value; guard(() => setBatchId(v)); }} options={data.batches.filter((b) => b.courseId === course).map((b) => ({ value: b.id, label: b.name }))} />
        <Input label="Date" type="date" max={todayISO()} value={date} onChange={(e) => { const v = e.target.value; if (v) guard(() => setDate(v)); }} hint={batch && !batch.days.includes(day) ? `${day} isn't a regular class day for this batch.` : undefined} />
      </Card>
      <div className="grid items-start gap-5 xl:grid-cols-[1fr_340px]">
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center gap-2 border-b border-line p-4"><SearchInput value={q} onChange={setQ} placeholder="Find a student" className="w-full sm:w-56" /><span className="text-[13px] text-muted sm:ml-auto">Mark all</span>{MARKS.map(([m, l]) => <button key={m} className="chip" onClick={() => { setMarks(Object.fromEntries(roster.map((s) => [s.id, m]))); setDirty(true); }}>{l}</button>)}</div>
          {!shown.length ? <EmptyState icon={Users} title={roster.length ? 'No students match' : 'No students in this batch yet'} /> : <ul className="divide-y divide-line">{shown.map((s) => {
            const a = attendanceStats(data, s.id, batchId);
            return (
              <li key={s.id} className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center">
                <button onClick={() => setView(s)} className="flex min-w-0 flex-1 items-center gap-3 text-left"><Avatar id={s.id} name={s.name} src={s.avatar} /><span className="min-w-0"><span className="block truncate font-semibold hover:text-primary">{s.name}</span><span className={cn('text-xs', a.total && a.rate < 75 ? 'font-medium text-danger' : 'text-muted')}>{a.total ? `${a.rate}% attendance` : 'No classes yet'}</span></span></button>
                <div role="radiogroup" aria-label={`Attendance for ${s.name}`} className="grid grid-cols-3 gap-1 rounded-lg bg-canvas p-1">{MARKS.map(([m, l, on]) => <button key={m} role="radio" aria-checked={marks[s.id] === m} onClick={() => { setMarks({ ...marks, [s.id]: m }); setDirty(true); }} className={cn('h-9 rounded-md px-3.5 text-[13px] font-medium transition-colors', marks[s.id] === m ? on : 'text-muted hover:bg-white hover:text-ink')}>{l}</button>)}</div>
              </li>
            );
          })}</ul>}
          {roster.length > 0 && <div className="sticky bottom-0 flex items-center justify-between gap-3 border-t border-line bg-white p-4"><span className="text-[13px] text-muted">{marked} of {roster.length} marked{dirty ? ' · not saved' : saved ? ' · saved' : ''}</span><Button icon={Save} onClick={save} disabled={!dirty}>Save attendance</Button></div>}
        </Card>
        <div className="space-y-5">
          <Card><CardHeader title="Daily summary" subtitle={fmtDate(date)} /><div className="grid grid-cols-3 gap-2 px-5 pb-5 text-center">{([['present', Check, 'text-success'], ['late', Clock, 'text-warning-ink'], ['absent', UserX, 'text-danger']] as const).map(([m, I, c]) => <div key={m} className="rounded-lg bg-canvas py-3"><I size={16} className={cn('mx-auto', c)} /><p className="mt-1 font-display text-xl font-bold">{count(m)}</p><p className="text-xs capitalize text-muted">{m}</p></div>)}</div><div className="px-5 pb-5"><ProgressBar value={pct(count('present') + count('late'), roster.length)} tone="success" /><p className="mt-2 text-xs text-muted">{pct(count('present') + count('late'), roster.length)}% attending</p></div></Card>
          <Card><CardHeader title="Monthly attendance" /><div className="px-3 pb-3"><ColumnChart height={180} data={monthly} name="attended" domain={[0, 100]} format={(n) => `${n}%`} /></div></Card>
          <Card><CardHeader title="Low attendance" subtitle="Below 75% in this batch" />{low.length ? <ul className="divide-y divide-line">{low.map(({ s, a }) => <li key={s.id} className="flex items-center gap-3 px-5 py-3"><AlertTriangle size={16} className="text-danger" /><span className="flex-1 text-[13px] font-medium">{s.name}</span><Badge tone="danger">{a.rate}%</Badge><Link to={`/admin/messages?to=${s.id}`} className="text-[13px] font-medium text-primary">Message</Link></li>)}</ul> : <p className="px-5 pb-5 text-[13px] text-muted">Everyone is above 75%.</p>}</Card>
        </div>
      </div>
      <Drawer open={!!view} onClose={() => setView(null)} title={view?.name ?? ''}>{viewStats && <><div className="mb-5 grid grid-cols-4 gap-2"><Stat label="Rate" value={viewStats.total ? `${viewStats.rate}%` : '—'} /><Stat label="Present" value={viewStats.present} /><Stat label="Late" value={viewStats.late} /><Stat label="Absent" value={viewStats.absent} /></div>{viewStats.history.length ? <ul className="divide-y divide-line">{viewStats.history.map((h) => <li key={h.date} className="flex justify-between py-3 text-[13px]"><span>{fmtDate(h.date)}</span><StatusBadge status={h.mark} label={h.mark === 'late' ? 'Late' : undefined} /></li>)}</ul> : <p className="text-muted">No classes recorded yet.</p>}</>}</Drawer>
      <ConfirmDialog open={!!pending} onClose={() => setPending(null)} title="Discard unsaved attendance?" description="The marks you made for this class haven't been saved." confirmLabel="Discard" onConfirm={() => { pending?.(); setPending(null); }} />
    </>
  );
}
