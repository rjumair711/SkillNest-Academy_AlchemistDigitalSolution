import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { BookOpen, LayoutGrid, List, Mail, Plus, Star, Table2, Users } from 'lucide-react';
import { useMe, useStore } from '@/store/AppStore';
import { batchLearningRate, courseLessons, courseProgress, courseStudents, instructorScope } from '@/lib/selectors';
import { cn, fmtDate, isEmail, money } from '@/lib/utils';
import type { Course, Instructor } from '@/types';
import { Avatar, Button, Card, CardHeader, EmptyState, PageHeader, ProgressBar, Skeleton, Stat, StatusBadge } from '@/components/ui/primitives';
import { FilterSelect, Input, ListEditor, SearchInput, Select, Textarea } from '@/components/ui/form';
import { Modal, useToast } from '@/components/ui/overlay';
import { errorMessage } from '@/services/api';
import { ActionMenu, DataTable, FileUpload, NotFoundCard, useInitialLoad, type UploadedFile } from '@/components/ui/data';
import { CourseThumb, THEME_KEYS } from '@/components/learning/learning';

const CATEGORIES = ['Web Development', 'Programming', 'Design', 'Marketing', 'Data', 'Cloud'];

/** Course library for admins (all courses) and instructors (their own). */
export function CoursesPage() {
  const { data, actions } = useStore();
  const me = useMe();
  const nav = useNavigate();
  const toast = useToast();
  const loading = useInitialLoad();
  const admin = me.role === 'admin';
  const base = `/${me.role}/courses`;
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [cat, setCat] = useState('');
  const [view, setView] = useState<'grid' | 'table'>('grid');
  const courses = data.courses.filter((c) => (admin || c.instructorId === me.id) && `${c.title} ${c.description}`.toLowerCase().includes(q.toLowerCase()) && (!status || c.status === status) && (!cat || c.category === cat));
  const teacher = (c: Course) => data.instructors.find((i) => i.id === c.instructorId)?.name ?? 'Unassigned';
  const rate = (c: Course) => { const st = courseStudents(data, c.id); return st.length ? Math.round(st.reduce((a, s) => a + courseProgress(data, s.id, c.id).percent, 0) / st.length) : 0; };
  const setPub = (c: Course) => {
    if (c.status !== 'published' && !courseLessons(c).some((l) => l.status === 'published')) { toast.error("This course can't be published yet", 'Publish at least one lesson first.'); return; }
    const next = c.status === 'published' ? 'draft' : 'published';
    actions.updateCourse(c.id, { status: next, visibility: next === 'published' ? 'public' : c.visibility });
    toast.success(next === 'published' ? 'Course published' : 'Course unpublished');
  };
  const menu = (c: Course) => [
    { label: 'View course', onClick: () => nav(`${base}/${c.id}`) }, { label: 'Edit details', onClick: () => nav(`${base}/${c.id}/edit`) }, { label: 'Manage curriculum', onClick: () => nav(`${base}/${c.id}/curriculum`) },
    { label: 'Preview as student', onClick: () => nav(`${base}/${c.id}/preview`) }, { label: 'View students', onClick: () => nav(`/${me.role}/students?course=${c.id}`) },
    ...(admin ? [{ label: c.status === 'published' ? 'Unpublish' : 'Publish', divider: true, onClick: () => setPub(c) }, ...(c.status !== 'archived' ? [{ label: 'Archive', onClick: () => { actions.updateCourse(c.id, { status: 'archived' }); toast.success('Course archived'); } }] : [])] : []),
  ];
  return (
    <>
      <PageHeader title={admin ? 'Courses' : 'My courses'} subtitle={admin ? `${data.courses.length} courses in your catalog` : 'Courses assigned to you.'} actions={admin && <Button icon={Plus} to="/admin/courses/new">Create course</Button>} />
      <div className="mb-5 flex flex-wrap gap-2">
        <SearchInput value={q} onChange={setQ} placeholder="Search courses" className="w-full sm:w-72" />
        <FilterSelect label="All statuses" value={status} onChange={setStatus} options={[{ value: 'published', label: 'Published' }, { value: 'draft', label: 'Draft' }, { value: 'archived', label: 'Archived' }]} />
        <FilterSelect label="All categories" value={cat} onChange={setCat} options={CATEGORIES.map((c) => ({ value: c, label: c }))} />
        <div className="ml-auto flex gap-1"><Button variant={view === 'grid' ? 'soft' : 'ghost'} size="icon" icon={LayoutGrid} aria-label="Card view" aria-pressed={view === 'grid'} onClick={() => setView('grid')} /><Button variant={view === 'table' ? 'soft' : 'ghost'} size="icon" icon={Table2} aria-label="Table view" aria-pressed={view === 'table'} onClick={() => setView('table')} /></div>
      </div>
      {loading ? <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-80" />)}</div> : !courses.length ? <Card><EmptyState icon={BookOpen} title="No courses found" description="Try a different search or filter." /></Card> : view === 'grid' ? (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {courses.map((c) => (
            <Card key={c.id} className="flex flex-col overflow-hidden transition-shadow hover:shadow-pop">
              <Link to={`${base}/${c.id}`} tabIndex={-1} aria-hidden><CourseThumb course={c} className="h-36 w-full" iconSize={40} /></Link>
              <div className="flex flex-1 flex-col p-5">
                <div className="flex items-center justify-between"><StatusBadge status={c.status} /><ActionMenu label={`Actions for ${c.title}`} items={menu(c)} /></div>
                <Link to={`${base}/${c.id}`} className="mt-2 font-display text-base font-bold hover:text-primary">{c.title}</Link>
                <p className="mt-1.5 line-clamp-2 text-[13px] text-muted">{c.description}</p>
                <div className="mt-4 grid grid-cols-3 gap-2"><Stat label="Modules" value={c.modules.length} /><Stat label="Lessons" value={courseLessons(c).length} /><Stat label="Students" value={courseStudents(data, c.id).length} /></div>
                {!admin && <div className="mt-4"><div className="mb-1.5 flex justify-between text-xs"><span className="text-muted">Average completion</span><span className="font-semibold">{rate(c)}%</span></div><ProgressBar value={rate(c)} size="sm" /></div>}
                <div className="mt-auto pt-4"><div className="flex items-center justify-between border-t border-line pt-4 text-[13px]">{admin ? <><span className="text-muted">{teacher(c)} · {c.durationWeeks} weeks</span><span className="font-bold">{money(c.fee)}</span></> : <Button size="sm" variant="soft" to={`${base}/${c.id}/curriculum`} icon={List}>Manage curriculum</Button>}</div></div>
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <Card className="overflow-hidden"><DataTable rows={courses} rowKey={(c) => c.id} onRowClick={(c) => nav(`${base}/${c.id}`)} card={(c) => <div className="flex items-center gap-3"><CourseThumb course={c} className="h-11 w-14 rounded-lg" iconSize={18} /><Link to={`${base}/${c.id}`} className="min-w-0 flex-1"><span className="block truncate font-semibold">{c.title}</span><span className="text-xs text-muted">{courseLessons(c).length} lessons · {money(c.fee)}</span></Link><ActionMenu items={menu(c)} /></div>}
          columns={[
            { key: 't', header: 'Course', sort: (c) => c.title, render: (c) => <span className="flex items-center gap-3"><CourseThumb course={c} className="h-10 w-14 rounded-lg" iconSize={18} /><span className="min-w-[180px]"><span className="block font-semibold">{c.title}</span><span className="text-xs text-muted">{c.category}</span></span></span> },
            { key: 'i', header: 'Instructor', sort: teacher, render: teacher }, { key: 'l', header: 'Lessons', sort: (c) => courseLessons(c).length, render: (c) => courseLessons(c).length }, { key: 's', header: 'Students', sort: (c) => courseStudents(data, c.id).length, render: (c) => courseStudents(data, c.id).length },
            { key: 'f', header: 'Fee', sort: (c) => c.fee, render: (c) => money(c.fee) }, { key: 'st', header: 'Status', sort: (c) => c.status, render: (c) => <StatusBadge status={c.status} /> }, { key: 'a', header: '', render: (c) => <ActionMenu label={`Actions for ${c.title}`} items={menu(c)} /> },
          ]} /></Card>
      )}
    </>
  );
}

export function CourseFormPage() {
  const { id } = useParams();
  const { data, actions } = useStore();
  const me = useMe();
  const nav = useNavigate();
  const toast = useToast();
  const admin = me.role === 'admin';
  const c = data.courses.find((x) => x.id === id && (admin || x.instructorId === me.id));
  const [f, setF] = useState({ title: c?.title ?? '', description: c?.description ?? '', category: c?.category ?? '', theme: c?.theme ?? ('indigo' as Course['theme']), durationWeeks: c ? String(c.durationWeeks) : '', fee: c ? String(c.fee) : '', instructorId: c?.instructorId ?? '', visibility: c?.visibility ?? ('private' as Course['visibility']), level: c?.level ?? ('Beginner' as Course['level']), objectives: c?.objectives ?? [''], requirements: c?.requirements ?? [''] });
  const [thumb, setThumb] = useState<UploadedFile[]>([]);
  const [err, setErr] = useState<Record<string, string>>({});
  const set = (p: Partial<typeof f>) => setF({ ...f, ...p });
  if (id && !c) return <NotFoundCard title="Course not found" back={`/${me.role}/courses`} />;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const x: Record<string, string> = {};
    if (!f.title.trim()) x.title = 'Add a course title.';
    if (f.description.trim().length < 20) x.description = 'Write at least 20 characters.';
    if (!f.category) x.category = 'Choose a category.';
    if (!f.instructorId) x.instructorId = 'Choose an instructor.';
    if (!(Number(f.durationWeeks) > 0)) x.durationWeeks = 'Enter the number of weeks.';
    if (f.fee === '' || Number(f.fee) < 0) x.fee = 'Enter the course fee.';
    setErr(x);
    if (Object.keys(x).length) { toast.error('Check the highlighted fields'); return; }
    const clean = (a: string[]) => a.map((v) => v.trim()).filter(Boolean);
    const out = { ...f, title: f.title.trim(), durationWeeks: Number(f.durationWeeks), fee: Number(f.fee), objectives: clean(f.objectives), requirements: clean(f.requirements), thumbnail: thumb[0]?.url ?? c?.thumbnail };
    if (c) { actions.updateCourse(c.id, out); toast.success('Course updated'); nav(`/${me.role}/courses/${c.id}`); }
    else { const n = actions.addCourse({ ...out, status: 'draft' }); toast.success('Course created', 'Now add your modules and lessons.'); nav(`/admin/courses/${n}/curriculum`); }
  };
  return (
    <>
      <PageHeader breadcrumbs={[{ label: 'Courses', to: `/${me.role}/courses` }, { label: c?.title ?? 'Create course' }]} title={c ? 'Edit course' : 'Create course'} subtitle={c ? undefined : 'New courses start as drafts. You can publish once the curriculum is ready.'} />
      <form noValidate onSubmit={submit} className="max-w-4xl space-y-5">
        <Card><CardHeader title="Course basics" /><div className="grid gap-4 p-5 pt-1 sm:grid-cols-2">
          <Input label="Course title" required value={f.title} error={err.title} onChange={(e) => set({ title: e.target.value })} fieldClassName="sm:col-span-2" />
          <Textarea label="Description" required value={f.description} error={err.description} onChange={(e) => set({ description: e.target.value })} fieldClassName="sm:col-span-2" />
          <Select label="Category" required placeholder="Choose a category" value={f.category} error={err.category} onChange={(e) => set({ category: e.target.value })} options={CATEGORIES.map((v) => ({ value: v, label: v }))} />
          <Select label="Level" value={f.level} onChange={(e) => set({ level: e.target.value as Course['level'] })} options={['Beginner', 'Intermediate', 'Advanced'].map((v) => ({ value: v, label: v }))} />
        </div></Card>
        <Card><CardHeader title="Thumbnail" subtitle="Pick a cover style, or upload your own image." /><div className="grid gap-5 p-5 pt-1 sm:grid-cols-[220px_1fr]"><CourseThumb course={{ theme: f.theme, thumbnail: thumb[0]?.url ?? c?.thumbnail }} className="h-32 w-full rounded-xl" iconSize={36} /><div className="space-y-3"><div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Cover style">{THEME_KEYS.map((t) => <button type="button" key={t} role="radio" aria-checked={f.theme === t} aria-label={t} onClick={() => set({ theme: t })} className={cn('overflow-hidden rounded-lg ring-2 ring-offset-2', f.theme === t ? 'ring-primary' : 'ring-transparent')}><CourseThumb course={{ theme: t }} className="h-10 w-12" iconSize={16} /></button>)}</div><FileUpload compact multiple={false} accept={['.jpg', '.jpeg', '.png', '.webp']} maxMB={5} value={thumb} onChange={setThumb} target={{ kind: 'thumbnails', owner: c?.id ?? 'new' }} /></div></div></Card>
        <Card><CardHeader title="Delivery and pricing" /><div className="grid gap-4 p-5 pt-1 sm:grid-cols-2">
          <Select label="Instructor" required disabled={!admin} placeholder="Choose an instructor" value={f.instructorId} error={err.instructorId} onChange={(e) => set({ instructorId: e.target.value })} options={data.instructors.map((i) => ({ value: i.id, label: i.name }))} hint={admin ? undefined : 'Only administrators can change this.'} />
          <Select label="Visibility" value={f.visibility} onChange={(e) => set({ visibility: e.target.value as Course['visibility'] })} options={[{ value: 'public', label: 'Public: listed in the catalog' }, { value: 'private', label: 'Private: enrolled students only' }]} />
          <Input label="Duration (weeks)" type="number" min={1} required value={f.durationWeeks} error={err.durationWeeks} onChange={(e) => set({ durationWeeks: e.target.value })} />
          <Input label="Course fee (USD)" type="number" min={0} required disabled={!admin} value={f.fee} error={err.fee} onChange={(e) => set({ fee: e.target.value })} hint={admin ? undefined : 'Only administrators can change this.'} />
        </div></Card>
        <Card className="grid gap-6 p-5 sm:grid-cols-2"><ListEditor label="Learning objectives" placeholder="Add objective" items={f.objectives} onChange={(objectives) => set({ objectives })} /><ListEditor label="Requirements" placeholder="Add requirement" items={f.requirements} onChange={(requirements) => set({ requirements })} /></Card>
        <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => nav(-1)}>Cancel</Button><Button type="submit">{c ? 'Save changes' : 'Create course'}</Button></div>
      </form>
    </>
  );
}

const blankInstructor = { name: '', email: '', phone: '', specialization: '', bio: '', status: 'active' as Instructor['status'] };
export function InstructorsPage() {
  const { data, actions } = useStore();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState<Instructor | 'new' | null>(params.get('new') ? 'new' : null);
  const [f, setF] = useState(blankInstructor);
  const [err, setErr] = useState<Record<string, string>>({});
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const open = (i: Instructor | 'new') => { setErr({}); setPassword(''); setF(i === 'new' ? blankInstructor : { name: i.name, email: i.email, phone: i.phone, specialization: i.specialization, bio: i.bio, status: i.status }); setEdit(i); };
  const close = () => { setEdit(null); setParams({}, { replace: true }); };
  const save = () => {
    const x: Record<string, string> = {};
    if (!f.name.trim()) x.name = 'Enter a name.';
    if (!isEmail(f.email)) x.email = 'Enter a valid email address.';
    else if ([...data.students, ...data.instructors, ...data.admins].some((o) => o.email.toLowerCase() === f.email.trim().toLowerCase() && (edit === 'new' || o.id !== edit?.id))) x.email = 'Another account already uses this email.';
    if (!f.specialization.trim()) x.specialization = 'Enter a specialization.';
    if (edit === 'new' && password && password.length < 8) x.password = 'Use at least 8 characters, or leave empty to email a setup link.';
    setErr(x);
    if (Object.keys(x).length) return;
    if (edit !== 'new') { actions.updateInstructor(edit!.id, f); toast.success('Instructor updated'); close(); return; }
    setBusy(true);
    actions.addInstructor({ ...f, email: f.email.trim().toLowerCase(), password: password || undefined })
      .then((r) => { toast.success('Instructor added', password ? 'They can sign in with the password you set.' : r.invited ? 'We emailed them a link to set their password.' : 'Send them a password reset link from the sign-in page.'); close(); })
      .catch((e) => toast.error("Couldn't add the instructor", errorMessage(e)))
      .finally(() => setBusy(false));
  };
  const list = data.instructors.filter((i) => `${i.name} ${i.specialization}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <>
      <PageHeader title="Instructors" subtitle={`${data.instructors.length} people on your teaching team`} actions={<Button icon={Plus} onClick={() => open('new')}>Add instructor</Button>} />
      <SearchInput value={q} onChange={setQ} placeholder="Search instructors" className="mb-5 sm:w-72" />
      {!list.length && <Card><EmptyState icon={Users} title="No instructors found" /></Card>}
      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">{list.map((i) => {
        const sc = instructorScope(data, i.id);
        const act = sc.batches.filter((b) => b.status === 'active');
        const avg = act.length ? Math.round(act.reduce((a, b) => a + batchLearningRate(data, b.id), 0) / act.length) : 0;
        return (
          <Card key={i.id} className="flex flex-col p-5">
            <div className="flex items-start gap-3"><Avatar id={i.id} name={i.name} size={48} /><div className="min-w-0 flex-1"><p className="truncate font-display text-base font-bold">{i.name}</p><p className="text-[13px] text-muted">{i.specialization}</p></div><StatusBadge status={i.status} /></div>
            <p className="mt-4 line-clamp-2 text-[13px] text-muted">{i.bio || 'No bio added yet.'}</p>
            <div className="my-4 grid grid-cols-3 gap-2 border-y border-line py-4"><Stat label="Courses" value={sc.courses.length} /><Stat label="Students" value={sc.students.length} /><Stat label="Rating" value={<span className="inline-flex items-center gap-1"><Star size={14} className="text-warning" fill="currentColor" />{i.rating.toFixed(1)}</span>} /></div>
            <div className="mb-4"><div className="mb-1.5 flex justify-between text-xs"><span className="text-muted">Student progress, active batches</span><span className="font-semibold">{avg}%</span></div><ProgressBar value={avg} size="sm" /></div>
            <div className="mt-auto flex items-center gap-2"><Button size="sm" variant="secondary" icon={Mail} to={`/admin/messages?to=${i.id}`}>Message</Button><Button size="sm" variant="ghost" onClick={() => open(i)}>Edit</Button><span className="ml-auto text-xs text-muted">Since {fmtDate(i.joinedAt, { month: 'short', year: 'numeric' })}</span></div>
          </Card>
        );
      })}</div>
      <Modal open={!!edit} onClose={close} title={edit === 'new' ? 'Add instructor' : 'Edit instructor'} footer={<><Button variant="secondary" onClick={close}>Cancel</Button><Button onClick={save} loading={busy}>{edit === 'new' ? 'Add instructor' : 'Save changes'}</Button></>}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input data-autofocus label="Full name" value={f.name} error={err.name} onChange={(e) => setF({ ...f, name: e.target.value })} /><Input label="Email" type="email" value={f.email} error={err.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
          <Input label="Phone" type="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /><Input label="Specialization" value={f.specialization} error={err.specialization} onChange={(e) => setF({ ...f, specialization: e.target.value })} />
          <Select label="Status" value={f.status} onChange={(e) => setF({ ...f, status: e.target.value as Instructor['status'] })} options={[{ value: 'active', label: 'Active' }, { value: 'on_leave', label: 'On leave' }]} /><Textarea label="Bio" rows={3} value={f.bio} onChange={(e) => setF({ ...f, bio: e.target.value })} fieldClassName="sm:col-span-2" />
          {edit === 'new' && <Input label="Initial password (optional)" type="text" autoComplete="off" value={password} error={err.password} hint="Leave empty to email them a link to set their own password." onChange={(e) => setPassword(e.target.value)} fieldClassName="sm:col-span-2" />}
        </div>
      </Modal>
    </>
  );
}
