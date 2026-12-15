import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Award, BookOpen, Check, CheckCircle2, ChevronLeft, ChevronRight, CircleCheckBig, ClipboardList, Clock, ExternalLink, FileVideo, ListVideo, MessageCircle, Play, Target, Upload } from 'lucide-react';
import { useMe, useStore } from '@/store/AppStore';
import { CERT_PASS_PERCENT, certificateRequirements, courseProgress, findPerson, personName, publishedLessons, studentAssignments, studentAssignmentState, studentOverallProgress } from '@/lib/selectors';
import { cn, daysUntil, fmtDate, fmtDateTime, fmtDuration, isUrl, pct, timeAgo } from '@/lib/utils';
import type { Announcement, Assignment, Certificate, Student } from '@/types';
import { Avatar, Badge, Button, Card, CardHeader, CardLink, EmptyState, KpiCard, PageHeader, ProgressBar, ProgressRing, Skeleton, Stat, StatusBadge } from '@/components/ui/primitives';
import { FilterSelect, Input, SearchInput, Textarea } from '@/components/ui/form';
import { Tabs, useToast } from '@/components/ui/overlay';
import { FileUpload, NotFoundCard, useInitialLoad, type UploadedFile } from '@/components/ui/data';
import { CourseThumb, ModuleAccordion, ResourceCard } from '@/components/learning/learning';
import { VideoPlayer } from '@/components/learning/VideoPlayer';
import { CertificateArt, CertificateModal } from '@/components/documents';
import { FeePanel } from '@/pages/admin/FeePages';
import { AnnouncementDetail } from '@/pages/shared/AnnouncementsPage';
import { SessionList, upcomingSessions } from '@/pages/admin/AdminDashboard';

function useStudent(): Student {
  const { data } = useStore();
  const me = useMe();
  return data.students.find((s) => s.id === me.id)!;
}
function useMyCourses() {
  const { data } = useStore();
  const s = useStudent();
  return s.enrollments.flatMap((e) => {
    const c = data.courses.find((x) => x.id === e.courseId);
    if (!c) return [];
    const r = data.learning.resume[s.id]?.[c.id];
    return [{ c, p: courseProgress(data, s.id, c.id), r, teacher: personName(data, c.instructorId), lesson: publishedLessons(c).find((l) => l.id === r?.lessonId) }];
  }).sort((a, b) => Number(a.p.percent === 100) - Number(b.p.percent === 100) || (b.r?.at ?? '').localeCompare(a.r?.at ?? ''));
}
function useMyAnnouncements(): Announcement[] {
  const { data } = useStore();
  const s = useStudent();
  return data.announcements.filter((a) => a.status === 'published' && a.audience !== 'instructors' && (!a.courseId || s.enrollments.some((e) => e.courseId === a.courseId)) && (!a.batchId || s.enrollments.some((e) => e.batchId === a.batchId)));
}
const dueLabel = (iso: string) => { const d = daysUntil(iso); return d < 0 ? `${-d} days ago` : d <= 1 ? 'within a day' : `in ${d} days`; };

export function StudentDashboard() {
  const { data, actions } = useStore();
  const me = useMe();
  const s = useStudent();
  const courses = useMyCourses();
  const news = useMyAnnouncements();
  const [view, setView] = useState<Announcement | null>(null);
  const next = courses.find((x) => x.p.percent < 100 && x.p.total > 0);
  const todo = studentAssignments(data, s).map((a) => ({ a, ...studentAssignmentState(data, s.id, a.id) })).filter((x) => !x.submission && x.a.status === 'active').sort((a, b) => a.a.deadline.localeCompare(b.a.deadline));
  const certs = data.certificates.filter((c) => c.studentId === s.id);
  const msgs = data.conversations.filter((c) => c.participants.includes(me.id) && c.messages.length).map((c) => ({ c, other: findPerson(data, c.participants.find((p) => p !== me.id)!), last: c.messages[c.messages.length - 1]! })).sort((a, b) => b.last.at.localeCompare(a.last.at)).slice(0, 3);
  const acts = data.activity.filter((a) => a.actorId === s.id).slice(0, 4);
  return (
    <>
      <PageHeader title={`Welcome back, ${me.name.split(' ')[0]}!`} subtitle="Keep learning, keep growing. Your next achievement is closer than you think." />
      {next && (
        <Card className="mb-5 overflow-hidden">
          <div className="grid md:grid-cols-[300px_1fr]">
            <CourseThumb course={next.c} className="h-40 w-full md:h-full md:min-h-[220px]" iconSize={56} />
            <div className="flex flex-col justify-center p-6 lg:p-8">
              <p className="text-[13px] font-medium text-primary">Continue learning</p>
              <h2 className="mt-1 text-xl font-bold lg:text-2xl">{next.c.title}</h2>
              <p className="mt-1 text-muted">with {next.teacher}{next.lesson && <> · Up next: <span className="font-medium text-ink">{next.lesson.title}</span></>}</p>
              <div className="mt-5 max-w-xl"><div className="mb-2 flex justify-between text-[13px]"><span className="text-muted">{next.p.done} of {next.p.total} lessons</span><span className="font-semibold">{next.p.percent}%</span></div><ProgressBar value={next.p.percent} size="lg" label="Course progress" /></div>
              <div className="mt-6"><Button size="lg" icon={Play} to={`/student/learn/${next.c.id}`}>{next.p.done ? 'Continue learning' : 'Start course'}</Button></div>
            </div>
          </div>
        </Card>
      )}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <KpiCard icon={BookOpen} label="Enrolled courses" value={courses.length} to="/student/learning" /><KpiCard icon={CircleCheckBig} label="Completed lessons" value={courses.reduce((a, x) => a + x.p.done, 0)} tone="success" />
        <KpiCard icon={ClipboardList} label="Pending assignments" value={todo.length} tone="warning" to="/student/assignments" /><KpiCard icon={Target} label="Overall progress" value={`${studentOverallProgress(data, s)}%`} tone="info" footer={<ProgressBar value={studentOverallProgress(data, s)} size="sm" className="mt-3" />} />
      </div>
      <div className="mt-5 grid items-start gap-5 xl:grid-cols-3">
        <Card className="overflow-hidden xl:col-span-2"><CardHeader title="My courses" action={<CardLink to="/student/learning" />} />{courses.length ? <ul className="divide-y divide-line">{courses.map((x) => <li key={x.c.id}><Link to={`/student/learn/${x.c.id}`} className="flex items-center gap-4 px-5 py-4 hover:bg-canvas"><CourseThumb course={x.c} className="h-14 w-20 rounded-lg" iconSize={22} /><span className="min-w-0 flex-1"><span className="block truncate font-semibold">{x.c.title}</span><span className="block text-xs text-muted">{x.teacher}</span></span><ProgressRing value={x.p.percent} size={48} stroke={4} tone={x.p.percent === 100 ? '#16A36A' : '#5546E8'}>{x.p.percent === 100 ? <Check size={17} className="text-success" /> : undefined}</ProgressRing></Link></li>)}</ul> : <EmptyState icon={BookOpen} title="You aren't enrolled yet" description="The academy office will add you to a course." />}</Card>
        <Card className="overflow-hidden"><CardHeader title="Due soon" action={<CardLink to="/student/assignments" />} />{todo.length ? <ul className="divide-y divide-line">{todo.slice(0, 4).map(({ a, state }) => <li key={a.id}><Link to={`/student/assignments/${a.id}`} className="block px-5 py-3 hover:bg-canvas"><span className="block text-[13px] font-semibold">{a.title}</span><span className={cn('text-xs', state === 'overdue' || daysUntil(a.deadline) <= 2 ? 'font-medium text-danger' : 'text-muted')}>Due {dueLabel(a.deadline)}</span></Link></li>)}</ul> : <EmptyState compact icon={CheckCircle2} title="Nothing due" />}</Card>
        <Card className="overflow-hidden"><CardHeader title="Upcoming classes" /><SessionList sessions={upcomingSessions(data, s.enrollments.map((e) => e.batchId), 4)} /></Card>
        <Card className="overflow-hidden"><CardHeader title="Announcements" /><ul className="divide-y divide-line">{news.slice(0, 4).map((a) => <li key={a.id}><button onClick={() => { setView(a); actions.markAnnouncementRead(a.id, me.id); }} className="w-full px-5 py-3 text-left hover:bg-canvas"><span className="flex items-center gap-2 text-[13px] font-semibold">{!a.readBy.includes(me.id) && <span className="h-2 w-2 shrink-0 rounded-full bg-primary"><span className="sr-only">Unread</span></span>}{a.title}</span><span className="text-xs text-muted">{personName(data, a.authorId)} · {timeAgo(a.createdAt)}</span></button></li>)}{!news.length && <li className="px-5 pb-5 text-muted">No announcements yet.</li>}</ul></Card>
        <Card className="overflow-hidden"><CardHeader title="Messages" action={<CardLink to="/student/messages" />} /><ul className="divide-y divide-line">{msgs.map(({ c, other, last }) => <li key={c.id}><Link to={`/student/messages?c=${c.id}`} className="flex gap-3 px-5 py-3 hover:bg-canvas"><Avatar id={other?.id} name={other?.name ?? '?'} /><span className="min-w-0"><span className="block text-[13px] font-semibold">{other?.name}</span><span className="block truncate text-xs text-muted">{last.text || last.attachment?.name}</span></span></Link></li>)}{!msgs.length && <li className="px-5 pb-5 text-muted">No messages yet.</li>}</ul></Card>
        <Card className="xl:col-span-2"><CardHeader title="Learning activity" />{acts.length ? <ul className="divide-y divide-line">{acts.map((a) => <li key={a.id} className="flex items-center gap-3 px-5 py-3 text-[13px]"><CheckCircle2 size={17} className="shrink-0 text-success" /><span className="min-w-0 flex-1">You {a.verb} <b>{a.target}</b></span><span className="shrink-0 text-xs text-muted">{timeAgo(a.at)}</span></li>)}</ul> : <p className="px-5 pb-5 text-muted">Complete a lesson to see it here.</p>}</Card>
        <Card><CardHeader title="Certificates" action={<CardLink to="/student/certificates" />} />{certs.length ? <ul className="space-y-3 px-5 pb-5">{certs.slice(0, 2).map((c) => <li key={c.id} className="flex items-center gap-3"><span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-success-soft text-success"><Award size={20} /></span><span className="min-w-0"><span className="block truncate text-[13px] font-semibold">{data.courses.find((x) => x.id === c.courseId)?.title}</span><span className="text-xs text-muted">{c.grade} · {fmtDate(c.issuedAt)}</span></span></li>)}</ul> : <p className="px-5 pb-5 text-[13px] text-muted">Finish every lesson in a course to earn one.</p>}</Card>
      </div>
      <AnnouncementDetail item={view} onClose={() => setView(null)} />
    </>
  );
}

type LTab = 'all' | 'progress' | 'completed';
export function MyLearning() {
  const loading = useInitialLoad();
  const courses = useMyCourses();
  const [tab, setTab] = useState<LTab>('all');
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const done = courses.filter((x) => x.p.percent === 100);
  const list = courses.filter((x) => (tab === 'all' || (tab === 'completed') === (x.p.percent === 100)) && `${x.c.title} ${x.teacher}`.toLowerCase().includes(q.toLowerCase()) && (!cat || x.c.category === cat));
  return (
    <>
      <PageHeader title="My learning" subtitle="Pick up where you left off." />
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center"><Tabs<LTab> variant="pill" value={tab} onChange={setTab} tabs={[{ value: 'all', label: 'All', count: courses.length }, { value: 'progress', label: 'In progress', count: courses.length - done.length }, { value: 'completed', label: 'Completed', count: done.length }]} /><SearchInput value={q} onChange={setQ} placeholder="Search your courses" className="sm:ml-auto sm:w-64" /><FilterSelect label="All categories" value={cat} onChange={setCat} options={[...new Set(courses.map((x) => x.c.category))].map((v) => ({ value: v, label: v }))} /></div>
      {loading ? <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-80" />)}</div> : !list.length ? <Card><EmptyState icon={BookOpen} title="No courses here" description={q || cat ? 'Try a different search or filter.' : 'Courses will show up as you progress.'} /></Card> : (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{list.map((x) => (
          <Card key={x.c.id} className="flex flex-col overflow-hidden transition-shadow hover:shadow-pop"><CourseThumb course={x.c} className="h-40 w-full" iconSize={44} /><div className="flex flex-1 flex-col p-5"><p className="text-xs text-muted">{x.c.category}</p><h2 className="mt-1 text-base font-bold">{x.c.title}</h2><p className="text-[13px] text-muted">{x.teacher}</p><div className="mt-5"><div className="mb-1.5 flex justify-between text-[13px]"><span className="text-muted">{x.p.done} of {x.p.total} lessons</span><span className="font-semibold">{x.p.percent}%</span></div><ProgressBar value={x.p.percent} tone={x.p.percent === 100 ? 'success' : 'primary'} /></div><div className="mt-auto flex items-center justify-between gap-2 pt-5"><span className="text-xs text-muted">{x.r ? `Opened ${timeAgo(x.r.at)}` : 'Not started'}</span><Button size="sm" variant={x.p.percent === 100 ? 'secondary' : 'primary'} to={`/student/learn/${x.c.id}`}>{x.p.percent === 100 ? 'Review course' : x.p.done ? 'Continue learning' : 'Start course'}</Button></div></div></Card>
        ))}</div>
      )}
    </>
  );
}

type PTab = 'overview' | 'resources' | 'notes' | 'discussion';
export function CoursePlayer() {
  const { courseId = '', lessonId } = useParams();
  const { data, actions } = useStore();
  const s = useStudent();
  const nav = useNavigate();
  const toast = useToast();
  const [tab, setTab] = useState<PTab>('overview');
  const enrolled = s.enrollments.some((e) => e.courseId === courseId);
  const course = enrolled ? data.courses.find((c) => c.id === courseId) : undefined;
  const lessons = useMemo(() => (course ? publishedLessons(course) : []), [course]);
  const saved = data.learning.resume[s.id]?.[courseId];
  const lesson = lessons.find((l) => l.id === (lessonId ?? saved?.lessonId)) ?? lessons[0];
  const currentId = lesson?.id;
  useEffect(() => { if (currentId && saved?.lessonId !== currentId) actions.setResume(s.id, courseId, currentId, 0); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [currentId, courseId]);
  if (!course) return <NotFoundCard title="Course not found" back="/student/learning" />;
  if (!lesson) return <Card><EmptyState icon={FileVideo} title="Lessons are on the way" description="Your instructor hasn't published any lessons in this course yet." action={<Button variant="secondary" to="/student/learning">Back to My learning</Button>} /></Card>;
  const done = new Set(data.learning.completed[s.id] ?? []);
  const p = courseProgress(data, s.id, course.id);
  const i = lessons.indexOf(lesson);
  const go = (l?: { id: string }) => { if (l) nav(`/student/learn/${course.id}/${l.id}`); };
  const isDone = done.has(lesson.id);
  const mark = (v: boolean) => {
    if (v === isDone) return;
    const finishes = v && p.done + 1 === p.total && !data.certificates.some((c) => c.studentId === s.id && c.courseId === course.id);
    actions.setLessonComplete(s.id, course.id, lesson.id, v);
    if (finishes) toast.success('Course complete!', 'Your certificate is ready in Certificates.');
    else if (v) toast.success('Lesson completed', `${p.done + 1} of ${p.total} lessons done`);
  };
  const start = saved?.lessonId === lesson.id ? saved.position : 0;
  const talk = data.discussions.filter((d) => d.lessonId === lesson.id);
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2"><Link to="/student/learning" className="inline-flex items-center gap-1 text-[13px] font-medium text-muted hover:text-ink"><ChevronLeft size={15} />My learning</Link><h1 className="min-w-0 flex-1 truncate text-base font-bold">{course.title}</h1><div className="flex w-full items-center gap-3 sm:w-64"><ProgressBar value={p.percent} label="Course progress" /><span className="text-[13px] font-semibold">{p.percent}%</span></div></div>
      <div className="grid items-start gap-5 xl:grid-cols-[1fr_360px]">
        <div className="min-w-0">
          <div className="-mx-4 sm:mx-0"><VideoPlayer key={lesson.id} lesson={lesson} course={course} start={start} onProgress={(sec) => actions.setResume(s.id, course.id, lesson.id, sec)} onEnded={() => mark(true)} /></div>
          {start > 30 && !isDone && <p className="mt-2 text-xs text-muted">Resuming from {fmtDuration(start)}</p>}
          <div className="mt-5 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between"><div><p className="text-[13px] text-muted">Lesson {i + 1} of {lessons.length}</p><h2 className="mt-0.5 text-xl font-bold">{lesson.title}</h2></div><div className="flex flex-wrap gap-2"><Button variant="secondary" size="icon" icon={ChevronLeft} aria-label="Previous lesson" disabled={i === 0} onClick={() => go(lessons[i - 1])} /><Button variant={isDone ? 'secondary' : 'primary'} icon={isDone ? CheckCircle2 : Check} className={isDone ? '!text-success' : ''} aria-pressed={isDone} onClick={() => mark(!isDone)}>{isDone ? 'Completed' : 'Mark as completed'}</Button><Button variant="secondary" iconRight={ChevronRight} disabled={i === lessons.length - 1} onClick={() => go(lessons[i + 1])}>Next</Button></div></div>
          <Tabs<PTab> className="mb-5 mt-6" value={tab} onChange={setTab} tabs={[{ value: 'overview', label: 'Overview' }, { value: 'resources', label: 'Resources', count: lesson.resources.length }, { value: 'notes', label: 'Notes' }, { value: 'discussion', label: 'Discussion', count: talk.length }]} />
          {tab === 'overview' && <p className="max-w-3xl leading-relaxed">{lesson.description || 'No description for this lesson.'}</p>}
          {tab === 'resources' && (lesson.resources.length ? <div className="grid gap-3 sm:grid-cols-2">{lesson.resources.map((r) => <ResourceCard key={r.id} resource={r} />)}</div> : <EmptyState compact icon={ClipboardList} title="No resources for this lesson" />)}
          {tab === 'notes' && <Notes key={lesson.id} studentId={s.id} lessonId={lesson.id} />}
          {tab === 'discussion' && <DiscussionTab key={lesson.id} lessonId={lesson.id} />}
        </div>
        <Card className="overflow-hidden xl:sticky xl:top-20"><CardHeader title="Course content" action={<ListVideo size={17} className="text-muted" />} /><div className="grid grid-cols-3 gap-2 border-b border-line px-4 pb-4"><Stat label="Modules" value={`${p.modulesDone}/${p.modulesTotal}`} /><Stat label="Completed" value={p.done} /><Stat label="Remaining" value={p.total - p.done} /></div><div className="xl:max-h-[calc(100vh-240px)] xl:overflow-y-auto"><ModuleAccordion course={course} completed={done} currentId={lesson.id} onSelect={(id) => go({ id })} /></div></Card>
      </div>
    </>
  );
}

function Notes({ studentId, lessonId }: { studentId: string; lessonId: string }) {
  const { data, actions } = useStore();
  const stored = data.learning.notes[studentId]?.[lessonId] ?? '';
  const [t, setT] = useState(stored);
  return <div className="max-w-3xl"><Textarea label="Private notes" rows={7} placeholder="Only you can see these." value={t} onChange={(e) => setT(e.target.value)} /><div className="mt-3 flex items-center gap-3"><Button size="sm" disabled={t === stored} onClick={() => actions.saveNote(studentId, lessonId, t)}>Save notes</Button><span className="text-xs text-muted">{t === stored ? (stored ? 'Saved' : '') : 'Not saved yet'}</span></div></div>;
}
function DiscussionTab({ lessonId }: { lessonId: string }) {
  const { data, actions } = useStore();
  const [t, setT] = useState('');
  const list = data.discussions.filter((d) => d.lessonId === lessonId);
  const post = (e: FormEvent) => { e.preventDefault(); if (t.trim()) { actions.addDiscussion(lessonId, t.trim()); setT(''); } };
  return (
    <div className="max-w-3xl">
      {list.length ? <ul className="mb-5 space-y-4">{list.map((d) => <li key={d.id} className="flex gap-3"><Avatar id={d.authorId} name={personName(data, d.authorId)} /><div className="min-w-0 flex-1 rounded-xl border border-line bg-white p-3.5"><p className="text-[13px] font-semibold">{personName(data, d.authorId)} {findPerson(data, d.authorId)?.role === 'instructor' && <Badge tone="primary">Instructor</Badge>} <span className="font-normal text-muted">{timeAgo(d.at)}</span></p><p className="mt-1 break-words">{d.text}</p></div></li>)}</ul> : <EmptyState compact icon={MessageCircle} title="No questions yet" description="Ask the first one." />}
      <form onSubmit={post}><Textarea label="Ask a question or reply" rows={3} value={t} onChange={(e) => setT(e.target.value)} /><Button type="submit" size="sm" className="mt-3" disabled={!t.trim()}>Post</Button></form>
    </div>
  );
}

type ATab = 'all' | 'pending' | 'submitted' | 'graded';
export function StudentAssignments() {
  const { data } = useStore();
  const s = useStudent();
  const [tab, setTab] = useState<ATab>('all');
  const all = studentAssignments(data, s).map((a) => ({ a, ...studentAssignmentState(data, s.id, a.id) })).sort((x, y) => Number(!!x.submission) - Number(!!y.submission) || (x.submission ? y.a.deadline.localeCompare(x.a.deadline) : x.a.deadline.localeCompare(y.a.deadline)));
  const kind = (x: (typeof all)[number]): ATab => (!x.submission ? 'pending' : x.submission.status === 'graded' ? 'graded' : 'submitted');
  const n = (t: ATab) => all.filter((x) => kind(x) === t).length;
  const list = all.filter((x) => tab === 'all' || kind(x) === tab);
  return (
    <>
      <PageHeader title="Assignments" subtitle={n('pending') ? `${n('pending')} still to submit` : 'Everything is submitted.'} />
      <Tabs<ATab> className="mb-5" value={tab} onChange={setTab} tabs={[{ value: 'all', label: 'All assignments', count: all.length }, { value: 'pending', label: 'Pending', count: n('pending') }, { value: 'submitted', label: 'Submitted', count: n('submitted') }, { value: 'graded', label: 'Graded', count: n('graded') }]} />
      {!list.length && <Card><EmptyState icon={ClipboardList} title="No assignments here" /></Card>}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{list.map((x) => {
        const c = data.courses.find((v) => v.id === x.a.courseId); const open = !x.submission;
        return (
          <Link key={x.a.id} to={`/student/assignments/${x.a.id}`} className="card flex flex-col p-5 transition-shadow hover:shadow-pop">
            <span className="flex items-center justify-between"><StatusBadge status={x.state === 'pending' ? 'not_submitted' : x.state} /><span className="text-[13px] font-semibold">{x.submission?.marks !== undefined ? `${x.submission.marks}/${x.a.maxMarks}` : `${x.a.maxMarks} marks`}</span></span>
            <span className="mt-3 font-display text-[15px] font-bold">{x.a.title}</span><span className="mt-1 text-[13px] text-muted">{c?.title}</span><span className="text-[13px] text-muted">{c?.modules.find((m) => m.id === x.a.moduleId)?.title}</span>
            <span className={cn('mt-auto flex items-center gap-1.5 pt-4 text-[13px]', open && daysUntil(x.a.deadline) <= 2 ? 'font-medium text-danger' : 'text-muted')}><Clock size={14} />{open ? `Due ${dueLabel(x.a.deadline)}` : `Submitted ${fmtDate(x.submission!.submittedAt)}`}</span>
          </Link>
        );
      })}</div>
    </>
  );
}

export function StudentAssignmentDetail() {
  const { id } = useParams();
  const { data } = useStore();
  const s = useStudent();
  const [again, setAgain] = useState(false);
  const a = studentAssignments(data, s).find((x) => x.id === id);
  if (!a) return <NotFoundCard title="Assignment not found" back="/student/assignments" />;
  const { state, submission: sub } = studentAssignmentState(data, s.id, a.id);
  const c = data.courses.find((x) => x.id === a.courseId);
  const graded = sub?.status === 'graded';
  const score = graded ? pct(sub.marks!, a.maxMarks) : 0;
  const teacher = data.batches.find((b) => b.id === a.batchId)?.instructorId;
  return (
    <>
      <PageHeader breadcrumbs={[{ label: 'Assignments', to: '/student/assignments' }, { label: a.title }]} title={a.title} subtitle={`${c?.title} · ${c?.modules.find((m) => m.id === a.moduleId)?.title ?? ''}`} actions={<StatusBadge status={state === 'pending' ? 'not_submitted' : state} />} />
      <div className="grid items-start gap-5 lg:grid-cols-[1fr_380px]">
        <div className="space-y-5">
          {graded && <Card className="flex flex-col gap-5 p-6 sm:flex-row sm:items-center"><ProgressRing value={score} size={104} stroke={9} tone={score >= 60 ? '#16A36A' : '#E65353'}><span className="text-center"><span className="block font-display text-2xl font-bold leading-none">{sub.marks}</span><span className="text-xs text-muted">of {a.maxMarks}</span></span></ProgressRing><div><h2 className="text-base font-bold">Feedback from {personName(data, teacher ?? a.createdBy)}</h2><p className="mt-1.5 leading-relaxed">{sub.feedback}</p><p className="mt-2 text-xs text-muted">Graded {fmtDate(sub.gradedAt)}</p></div></Card>}
          <Card className="p-6"><h2 className="section-title">Description</h2><p className="mt-2 leading-relaxed">{a.description}</p><h2 className="section-title mt-6">Instructions</h2><ul className="mt-3 space-y-2.5">{a.instructions.split('\n').filter(Boolean).map((l, i) => <li key={i} className="flex gap-2.5"><CheckCircle2 size={17} className="mt-0.5 shrink-0 text-primary-400" />{l}</li>)}</ul>{a.resources.length > 0 && <><h2 className="section-title mb-3 mt-6">Resources</h2><div className="grid gap-3 sm:grid-cols-2">{a.resources.map((r) => <ResourceCard key={r.id} resource={r} />)}</div></>}</Card>
        </div>
        <div className="space-y-5 lg:sticky lg:top-20">
          <Card className="grid grid-cols-2 gap-5 p-5"><Stat label="Deadline" value={fmtDateTime(a.deadline)} /><Stat label="Maximum marks" value={a.maxMarks} /><div className="col-span-2"><Stat label="Accepted files" value={a.fileTypes.join(', ')} /></div></Card>
          {sub && !again ? (
            <Card className="p-5"><h2 className="section-title">Your submission</h2><p className="mb-3 mt-0.5 text-xs text-muted">{fmtDateTime(sub.submittedAt)}{sub.late && ' · late'}</p><div className="space-y-2">{sub.files.map((f) => <ResourceCard key={f.name} resource={f} />)}{[['GitHub repository', sub.githubUrl], ['Project', sub.projectUrl]].map(([l, u]) => u && <a key={l} href={u} target="_blank" rel="noopener noreferrer" className="flex items-center justify-between rounded-lg border border-line p-3 text-[13px] font-medium hover:text-primary">{l}<ExternalLink size={15} /></a>)}</div>{sub.comments && <p className="mt-3 rounded-lg bg-canvas p-3 text-[13px]">{sub.comments}</p>}{!graded && a.status === 'active' && <Button variant="secondary" className="mt-4 w-full" onClick={() => setAgain(true)}>Replace submission</Button>}</Card>
          ) : a.status === 'closed' ? <Card><EmptyState compact icon={Clock} title="Submissions are closed" description="Message your instructor if you need an extension." action={<Button variant="secondary" to={`/student/messages?to=${teacher}`}>Message instructor</Button>} /></Card> : <SubmitForm a={a} studentId={s.id} onDone={() => setAgain(false)} onCancel={again ? () => setAgain(false) : undefined} />}
        </div>
      </div>
    </>
  );
}

function SubmitForm({ a, studentId, onDone, onCancel }: { a: Assignment; studentId: string; onDone: () => void; onCancel?: () => void }) {
  const { actions } = useStore();
  const toast = useToast();
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [git, setGit] = useState('');
  const [url, setUrl] = useState('');
  const [comments, setComments] = useState('');
  const [err, setErr] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const late = new Date(a.deadline) < new Date();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const x: Record<string, string> = {};
    if (!files.length && !git.trim()) x.files = 'Add a file or a GitHub link.';
    if (git && !/^https:\/\/(www\.)?github\.com\/[^/\s]+\/[^/\s]+/i.test(git.trim())) x.git = 'Use a link like https://github.com/you/project';
    if (url && !isUrl(url)) x.url = 'Enter a full URL, starting with https://';
    setErr(x);
    if (Object.keys(x).length) return;
    setBusy(true);
    void actions.submitAssignment({ assignmentId: a.id, studentId, files: files.map(({ name, size, path }) => ({ name, size, path })), githubUrl: git.trim() || undefined, projectUrl: url.trim() || undefined, comments: comments.trim() || undefined })
      .then((ok) => { setBusy(false); if (ok) { toast.success('Assignment submitted', 'Your instructor has been notified.'); onDone(); } });
  };
  return (
    <Card className="p-5"><h2 className="section-title mb-4">Submit your work</h2>{late && <p className="mb-4 rounded-lg bg-warning-soft p-3 text-[13px] text-warning-ink">The deadline has passed. Your work will be marked as late.</p>}
      <form noValidate onSubmit={submit} className="space-y-4"><div><FileUpload value={files} onChange={setFiles} accept={a.fileTypes} target={{ kind: 'submissions', owner: studentId }} />{err.files && <p role="alert" className="mt-1.5 text-xs font-medium text-danger">{err.files}</p>}</div><Input label="GitHub repository" placeholder="https://github.com/you/project" value={git} error={err.git} onChange={(e) => setGit(e.target.value)} /><Input label="Project URL (optional)" placeholder="https://" value={url} error={err.url} onChange={(e) => setUrl(e.target.value)} /><Textarea label="Comments (optional)" rows={3} value={comments} onChange={(e) => setComments(e.target.value)} /><Button type="submit" icon={Upload} className="w-full" loading={busy}>Submit assignment</Button>{onCancel && <Button variant="ghost" className="w-full" onClick={onCancel}>Keep current submission</Button>}</form>
    </Card>
  );
}

export function StudentFees() {
  const s = useStudent();
  return <><PageHeader title="Fees & payments" subtitle="Your balance, schedule and receipts." actions={<Button variant="secondary" to="/student/messages?to=u-admin">Ask about a payment</Button>} /><FeePanel student={s} /></>;
}

function requirementText(r: ReturnType<typeof certificateRequirements>) {
  const parts: string[] = [];
  if (r.lessonsLeft > 0) parts.push(`${r.lessonsLeft} lesson${r.lessonsLeft === 1 ? '' : 's'} to go`);
  if (r.notSubmitted > 0) parts.push(`${r.notSubmitted} assignment${r.notSubmitted === 1 ? '' : 's'} to submit`);
  if (r.awaitingGrade > 0) parts.push(`${r.awaitingGrade} awaiting grading`);
  if (r.failed > 0) parts.push(`${r.failed} below the ${CERT_PASS_PERCENT}% pass mark`);
  return parts.length ? parts.join(' · ') : 'All requirements met. Your certificate is being issued.';
}

export function Certificates() {
  const { data } = useStore();
  const s = useStudent();
  const courses = useMyCourses();
  const [view, setView] = useState<Certificate | null>(null);
  const certs = data.certificates.filter((c) => c.studentId === s.id);
  const next = courses.filter((x) => !certs.some((c) => c.courseId === x.c.id));
  return (
    <>
      <PageHeader title="Certificates" subtitle="Share them with employers. Anyone can verify them with the ID." />
      {!certs.length && <Card className="mb-6"><EmptyState icon={Award} title="Your first certificate is waiting" description="Complete every lesson in a course and pass its assignments, and your certificate is issued automatically." action={<Button to="/student/learning">Go to My learning</Button>} /></Card>}
      <div className="grid gap-5 lg:grid-cols-2">{certs.map((c) => (
        <Card key={c.id} className="overflow-hidden"><button onClick={() => setView(c)} aria-label="Open certificate" className="relative block h-64 w-full overflow-hidden bg-canvas p-5 pb-0"><span aria-hidden className="pointer-events-none mx-auto block max-w-[480px]"><CertificateArt cert={c} /></span></button><div className="border-t border-line p-5"><div className="flex items-start justify-between gap-3"><div><h2 className="text-base font-bold">{data.courses.find((x) => x.id === c.courseId)?.title}</h2><p className="mt-0.5 text-[13px] text-muted">Completed {fmtDate(c.issuedAt)} · {c.id}</p></div><StatusBadge status="verified" /></div><div className="mt-4 flex flex-wrap gap-2"><Button onClick={() => setView(c)}>View and download</Button><Button variant="secondary" to={`/verify/${c.id}`}>Verify certificate</Button></div></div></Card>
      ))}</div>
      {next.length > 0 && <><h2 className="section-title mb-3 mt-8">On the way</h2><div className="grid gap-4 md:grid-cols-2">{next.map((x) => <Card key={x.c.id} className="flex items-center gap-4 p-5"><ProgressRing value={x.p.percent} size={56} stroke={5} /><div className="min-w-0 flex-1"><p className="truncate font-semibold">{x.c.title}</p><p className="text-[13px] text-muted">{requirementText(certificateRequirements(data, s.id, x.c.id))}</p></div><Button size="sm" variant="soft" to={`/student/learn/${x.c.id}`}>Continue</Button></Card>)}</div></>}
      <CertificateModal cert={view} onClose={() => setView(null)} />
    </>
  );
}
