import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowDown, ArrowUp, ChevronDown, Eye, EyeOff, FileVideo, GripVertical, Plus, Trash2 } from 'lucide-react';
import { useMe, useStore } from '@/store/AppStore';
import { courseDuration, courseLessons, publishedLessons } from '@/lib/selectors';
import { cn, fmtDuration, fmtMinutes, isUrl, money, uid } from '@/lib/utils';
import type { Course, Lesson, Module } from '@/types';
import { Badge, Button, Card, CardHeader, EmptyState, PageHeader, StatusBadge } from '@/components/ui/primitives';
import { Input, Select, Switch, Textarea } from '@/components/ui/form';
import { ConfirmDialog, useToast } from '@/components/ui/overlay';
import { FileUpload, NotFoundCard, type UploadedFile } from '@/components/ui/data';
import { CourseThumb, ModuleAccordion, resourceType } from '@/components/learning/learning';
import { VideoPlayer } from '@/components/learning/VideoPlayer';

/** Course visible to the current role, or undefined when it isn't theirs. */
export function useScopedCourse() {
  const { id } = useParams();
  const { data } = useStore();
  const me = useMe();
  return data.courses.find((c) => c.id === id && (me.role === 'admin' || c.instructorId === me.id));
}

type Selection = { kind: 'module' | 'lesson'; id: string } | null;
type Drag = { kind: 'module' | 'lesson'; id: string } | null;

export function CurriculumBuilder() {
  const course = useScopedCourse();
  const { actions } = useStore();
  const me = useMe();
  const toast = useToast();
  const base = `/${me.role}/courses`;
  const [open, setOpen] = useState<Set<string>>(() => new Set(course?.modules[0] ? [course.modules[0].id] : []));
  const [sel, setSel] = useState<Selection>(() => { const l = course?.modules[0]?.lessons[0]; return l ? { kind: 'lesson', id: l.id } : course?.modules[0] ? { kind: 'module', id: course.modules[0].id } : null; });
  const [drag, setDrag] = useState<Drag>(null);
  const [over, setOver] = useState('');
  const [remove, setRemove] = useState<{ kind: 'module' | 'lesson'; id: string; title: string } | null>(null);
  const [dirty, setDirty] = useState(false);
  const [next, setNext] = useState<{ sel: Selection } | null>(null);
  if (!course) return <NotFoundCard title="Course not found" back={base} />;

  const lessonHit = sel?.kind === 'lesson' ? course.modules.flatMap((m, mi) => m.lessons.map((l, li) => ({ l, li, m, mi }))).find((x) => x.l.id === sel.id) : undefined;
  const moduleIdx = sel?.kind === 'module' ? course.modules.findIndex((m) => m.id === sel.id) : -1;
  const select = (s: Selection) => { if (s?.id === sel?.id) return; if (dirty) setNext({ sel: s }); else setSel(s); };
  const toggle = (id: string) => setOpen((s) => { const n = new Set(s); if (!n.delete(id)) n.add(id); return n; });
  const expand = (id: string) => setOpen((s) => new Set(s).add(id));
  const drop = (moduleId: string, index: number) => {
    setOver('');
    if (!drag) return;
    if (drag.kind === 'module') actions.moveModule(course.id, course.modules.findIndex((m) => m.id === drag.id), course.modules.findIndex((m) => m.id === moduleId));
    else {
      const target = course.modules.find((m) => m.id === moduleId)!;
      const from = target.lessons.findIndex((l) => l.id === drag.id);
      actions.moveLesson(course.id, drag.id, moduleId, from >= 0 && from < index ? index - 1 : index);
      expand(moduleId);
    }
    setDrag(null);
  };
  const addLesson = (moduleId: string) => { const id = actions.addLesson(course.id, moduleId); expand(moduleId); select({ kind: 'lesson', id }); };

  return (
    <>
      <PageHeader breadcrumbs={[{ label: 'Courses', to: base }, { label: course.title, to: `${base}/${course.id}` }, { label: 'Curriculum' }]} title="Curriculum builder" subtitle={`${course.modules.length} modules · ${courseLessons(course).length} lessons · ${fmtMinutes(courseDuration(course))}`}
        actions={<><StatusBadge status={course.status} /><Button variant="secondary" icon={Eye} to={`${base}/${course.id}/preview`}>Preview as student</Button></>} />
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(320px,400px)_1fr]">
        <Card className="lg:sticky lg:top-20 lg:max-h-[calc(100vh-100px)] lg:overflow-y-auto">
          <CardHeader title="Course outline" subtitle="Drag to reorder, or use the arrows." action={<Button size="sm" variant="soft" icon={Plus} onClick={() => { const id = actions.addModule(course.id); expand(id); select({ kind: 'module', id }); }}>Module</Button>} />
          {!course.modules.length && <EmptyState compact icon={FileVideo} title="Start with a module" description="Modules group related lessons." />}
          <ol className="px-3 pb-3">
            {course.modules.map((m, mi) => (
              <li key={m.id} className={cn('mb-2 rounded-lg border bg-white', over === m.id ? 'border-primary' : 'border-line')}
                onDragOver={(e) => { e.preventDefault(); setOver(m.id); }} onDrop={(e) => { e.preventDefault(); drop(m.id, m.lessons.length); }}>
                <div className={cn('group flex items-center gap-1 rounded-lg p-1.5', sel?.id === m.id && 'bg-primary-50')}>
                  <span draggable onDragStart={() => setDrag({ kind: 'module', id: m.id })} onDragEnd={() => { setDrag(null); setOver(''); }} className="cursor-grab p-1 text-muted" aria-hidden><GripVertical size={15} /></span>
                  <button onClick={() => select({ kind: 'module', id: m.id })} className="min-w-0 flex-1 text-left"><span className="block text-xs text-muted">Module {mi + 1} · {m.lessons.length} lessons{!m.visible && ' · hidden'}</span><span className="block truncate text-[13px] font-semibold">{m.title}</span></button>
                  <MoveButtons name={m.title} first={mi === 0} last={mi === course.modules.length - 1} onMove={(d) => actions.moveModule(course.id, mi, mi + d)} />
                  <button onClick={() => toggle(m.id)} aria-expanded={open.has(m.id)} aria-label={`Toggle lessons in ${m.title}`} className="rounded p-1.5 text-muted hover:bg-canvas"><ChevronDown size={16} className={cn('transition-transform', open.has(m.id) && 'rotate-180')} /></button>
                </div>
                {open.has(m.id) && (
                  <ol className="border-t border-line p-1.5">
                    {!m.lessons.length && <li className="px-3 py-3 text-xs text-muted">No lessons yet. Add one, or drop a lesson here.</li>}
                    {m.lessons.map((l, li) => (
                      <li key={l.id} onDragOver={(e) => { if (drag?.kind === 'lesson') { e.preventDefault(); e.stopPropagation(); setOver(l.id); } }} onDrop={(e) => { if (drag?.kind === 'lesson') { e.preventDefault(); e.stopPropagation(); drop(m.id, li); } }}
                        className={cn('flex items-center gap-1 rounded-lg border-t-2 px-1 py-1', over === l.id ? 'border-primary' : 'border-transparent', sel?.id === l.id ? 'bg-primary-50' : 'hover:bg-canvas', drag?.id === l.id && 'opacity-40')}>
                        <span draggable onDragStart={() => setDrag({ kind: 'lesson', id: l.id })} onDragEnd={() => { setDrag(null); setOver(''); }} className="cursor-grab p-1 text-muted" aria-hidden><GripVertical size={14} /></span>
                        <button onClick={() => select({ kind: 'lesson', id: l.id })} className="min-w-0 flex-1 py-1 text-left"><span className={cn('block truncate text-[13px]', sel?.id === l.id ? 'font-semibold text-primary' : 'font-medium')}>{mi + 1}.{li + 1} {l.title}</span><span className="text-xs text-muted">{l.duration ? fmtDuration(l.duration) : 'No video'}{l.status === 'draft' && ' · draft'}</span></button>
                        <MoveButtons name={l.title} first={li === 0} last={li === m.lessons.length - 1} onMove={(d) => actions.moveLesson(course.id, l.id, m.id, li + d)} />
                      </li>
                    ))}
                    <li><button onClick={() => addLesson(m.id)} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-[13px] font-medium text-primary hover:bg-primary-50"><Plus size={15} />Add lesson</button></li>
                  </ol>
                )}
              </li>
            ))}
          </ol>
        </Card>
        <div className="min-w-0">
          {lessonHit ? <LessonEditor key={lessonHit.l.id} course={course} lesson={lessonHit.l} moduleId={lessonHit.m.id} order={lessonHit.li + 1} onDirty={setDirty} onDelete={() => setRemove({ kind: 'lesson', id: lessonHit.l.id, title: lessonHit.l.title })} />
            : moduleIdx >= 0 ? <ModuleEditor key={sel!.id} course={course} module={course.modules[moduleIdx]!} order={moduleIdx + 1} onDirty={setDirty} onAddLesson={() => addLesson(sel!.id)} onDelete={() => setRemove({ kind: 'module', id: sel!.id, title: course.modules[moduleIdx]!.title })} />
              : <Card><EmptyState icon={FileVideo} title="Select a module or lesson" description="Choose an item in the outline to edit it." /></Card>}
        </div>
      </div>
      <ConfirmDialog open={!!remove} onClose={() => setRemove(null)} title={`Delete ${remove?.kind}?`} description={<>"{remove?.title}"{remove?.kind === 'module' && ' and all of its lessons'} will be permanently removed from this course.</>} confirmLabel="Delete" onConfirm={() => {
        if (remove!.kind === 'module') actions.deleteModule(course.id, remove!.id); else actions.deleteLesson(course.id, remove!.id);
        setSel(null); setDirty(false); toast.success(`${remove!.kind === 'module' ? 'Module' : 'Lesson'} deleted`); setRemove(null);
      }} />
      <ConfirmDialog open={!!next} onClose={() => setNext(null)} title="Discard unsaved changes?" description="You have edits that haven't been saved yet." confirmLabel="Discard" onConfirm={() => { setDirty(false); setSel(next!.sel); setNext(null); }} />
    </>
  );
}

function MoveButtons({ name, first, last, onMove }: { name: string; first: boolean; last: boolean; onMove: (d: 1 | -1) => void }) {
  const cls = 'rounded p-1 text-muted hover:bg-white hover:text-ink disabled:opacity-25';
  return <span className="flex shrink-0"><button className={cls} disabled={first} onClick={() => onMove(-1)} aria-label={`Move ${name} up`}><ArrowUp size={13} /></button><button className={cls} disabled={last} onClick={() => onMove(1)} aria-label={`Move ${name} down`}><ArrowDown size={13} /></button></span>;
}

function ModuleEditor({ course, module: m, order, onDirty, onDelete, onAddLesson }: { course: Course; module: Module; order: number; onDirty: (d: boolean) => void; onDelete: () => void; onAddLesson: () => void }) {
  const { actions } = useStore();
  const toast = useToast();
  const [f, setF] = useState({ title: m.title, description: m.description, visible: m.visible });
  const [error, setError] = useState('');
  const edit = (p: Partial<typeof f>) => { setF({ ...f, ...p }); onDirty(true); };
  return (
    <Card className="p-6">
      <div className="mb-5 flex items-center justify-between"><div><h2 className="text-lg font-bold">Module {order}</h2><p className="text-[13px] text-muted">{m.lessons.length} lessons</p></div><Button variant="ghost" size="sm" icon={Trash2} className="text-danger" onClick={onDelete}>Delete</Button></div>
      <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); if (!f.title.trim()) { setError('Add a module title.'); return; } setError(''); actions.updateModule(course.id, m.id, f); onDirty(false); toast.success('Module saved'); }}>
        <Input label="Module title" value={f.title} error={error} onChange={(e) => edit({ title: e.target.value })} />
        <Textarea label="Description" value={f.description} onChange={(e) => edit({ description: e.target.value })} />
        <Select label="Position" value={String(order)} onChange={(e) => actions.moveModule(course.id, order - 1, Number(e.target.value) - 1)} options={course.modules.map((_, i) => ({ value: String(i + 1), label: `${i + 1} of ${course.modules.length}` }))} />
        <Switch label="Visible to students" description="Hidden modules don't count toward course progress." checked={f.visible} onChange={(visible) => edit({ visible })} />
        <div className="flex gap-2"><Button type="submit">Save module</Button><Button variant="secondary" icon={Plus} onClick={onAddLesson}>Add lesson</Button></div>
      </form>
    </Card>
  );
}

function LessonEditor({ course, lesson, moduleId, order, onDirty, onDelete }: { course: Course; lesson: Lesson; moduleId: string; order: number; onDirty: (d: boolean) => void; onDelete: () => void }) {
  const { actions } = useStore();
  const toast = useToast();
  const [f, setF] = useState(lesson);
  const [minutes, setMinutes] = useState(lesson.duration ? String(Math.round(lesson.duration / 6) / 10) : '');
  const [source, setSource] = useState<'upload' | 'url'>(lesson.videoUrl?.startsWith('http') ? 'url' : 'upload');
  const [err, setErr] = useState<Record<string, string>>({});
  const edit = (p: Partial<Lesson>) => { setF((x) => ({ ...x, ...p })); onDirty(true); };
  const siblings = course.modules.find((m) => m.id === moduleId)!.lessons;
  const setVideo = (v?: UploadedFile) => {
    edit({ videoName: v?.name, videoUrl: v?.path ? `storage:${v.path}` : undefined });
    if (!v?.previewUrl) return;
    const probe = document.createElement('video');
    probe.preload = 'metadata';
    probe.onloadedmetadata = () => { if (Number.isFinite(probe.duration)) { setMinutes(String(Math.round(probe.duration / 6) / 10)); setF((x) => ({ ...x, duration: Math.round(probe.duration) })); } };
    probe.src = v.previewUrl;
  };
  const save = (status: Lesson['status']) => {
    const x: Record<string, string> = {};
    if (!f.title.trim()) x.title = 'Add a lesson title.';
    if (source === 'url' && f.videoUrl && !isUrl(f.videoUrl)) x.url = 'Enter a full URL, starting with https://';
    if (status === 'published' && !f.videoUrl && !f.videoName) x.video = 'Add a video before publishing.';
    if (status === 'published' && !(f.duration > 0)) x.duration = 'Enter the video length.';
    setErr(x);
    if (Object.keys(x).length) return;
    const { id: _id, ...patch } = { ...f, status };
    actions.updateLesson(course.id, lesson.id, patch);
    setF({ ...f, status });
    onDirty(false);
    toast.success(status === 'published' ? 'Lesson saved and published' : 'Lesson saved as draft');
  };
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-6 py-4"><div className="flex items-center gap-3"><h2 className="text-lg font-bold">Edit lesson</h2><StatusBadge status={f.status} /></div><Button variant="ghost" size="sm" icon={Trash2} className="text-danger" onClick={onDelete}>Delete</Button></div>
      <div className="space-y-7 p-6">
        <section className="space-y-4">
          <Input label="Lesson title" value={f.title} error={err.title} onChange={(e) => edit({ title: e.target.value })} />
          <Textarea label="Description" rows={3} value={f.description} onChange={(e) => edit({ description: e.target.value })} />
        </section>
        <section>
          <div className="mb-3 flex items-center justify-between"><h3 className="section-title">Video</h3><div className="flex gap-1 rounded-lg bg-canvas p-1">{(['upload', 'url'] as const).map((s) => <button key={s} aria-pressed={source === s} onClick={() => setSource(s)} className={cn('rounded-md px-3 py-1 text-[13px] font-medium', source === s ? 'bg-white shadow-card' : 'text-muted')}>{s === 'upload' ? 'Upload' : 'Video URL'}</button>)}</div></div>
          {(f.videoName || f.videoUrl) && <div className="mb-3"><VideoPlayer key={f.videoUrl ?? f.videoName} lesson={f} course={course} /></div>}
          {source === 'upload' ? <FileUpload multiple={false} accept={['.mp4', '.webm', '.mov']} maxMB={500} value={f.videoName && f.videoUrl?.startsWith('storage:') ? [{ name: f.videoName, size: f.duration * 180000 }] : []} onChange={(v) => setVideo(v[0])} target={{ kind: 'lessons', owner: course.id }} hint="MP4, WebM or MOV. Stored privately and streamed only to enrolled students." /> : <Input label="Video URL" placeholder="https://youtu.be/… or https://cdn.example.com/lesson.mp4" hint="An unlisted YouTube or Vimeo link, or a direct MP4/WebM file." error={err.url} value={f.videoUrl?.startsWith('http') ? f.videoUrl : ''} onChange={(e) => edit({ videoUrl: e.target.value || undefined, videoName: e.target.value.split('/').pop() || undefined })} />}
          {err.video && <p role="alert" className="mt-2 text-xs font-medium text-danger">{err.video}</p>}
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Input label="Length (minutes)" type="number" min={0} step={0.1} value={minutes} error={err.duration} onChange={(e) => { setMinutes(e.target.value); edit({ duration: Math.round(Number(e.target.value) * 60) || 0 }); }} />
            <Select label="Lesson order" value={String(order)} onChange={(e) => actions.moveLesson(course.id, lesson.id, moduleId, Number(e.target.value) - 1)} options={siblings.map((_, i) => ({ value: String(i + 1), label: `${i + 1} of ${siblings.length}` }))} />
          </div>
        </section>
        <section>
          <h3 className="section-title mb-3">Study materials</h3>
          <FileUpload compact accept={['.pdf', '.docx', '.pptx', '.zip']} value={f.resources.map(({ name, size, path }) => ({ name, size, path }))} onChange={(files) => edit({ resources: files.map((x) => f.resources.find((r) => r.name === x.name && r.path === x.path) ?? { id: uid('r'), name: x.name, size: x.size, type: resourceType(x.name), path: x.path }) })} target={{ kind: 'lessons', owner: course.id }} />
        </section>
        <Switch label="Free preview" description="Marks this lesson as available before enrolling." checked={f.preview} onChange={(preview) => edit({ preview })} />
      </div>
      <div className="flex flex-wrap justify-end gap-2 border-t border-line px-6 py-4"><Button variant="secondary" icon={f.status === 'published' ? EyeOff : undefined} onClick={() => save('draft')}>{f.status === 'published' ? 'Unpublish' : 'Save draft'}</Button><Button onClick={() => save('published')}>{f.status === 'published' ? 'Save lesson' : 'Save and publish'}</Button></div>
    </Card>
  );
}

/** Exactly what students see: only visible modules and published lessons. */
export function CoursePreview() {
  const course = useScopedCourse();
  const me = useMe();
  const nav = useNavigate();
  const { data } = useStore();
  const lessons = course ? publishedLessons(course) : [];
  const [current, setCurrent] = useState(lessons[0]?.id);
  useEffect(() => { if (!lessons.some((l) => l.id === current)) setCurrent(lessons[0]?.id); }, [lessons, current]);
  if (!course) return <NotFoundCard title="Course not found" back={`/${me.role}/courses`} />;
  const lesson = lessons.find((l) => l.id === current);
  return (
    <>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-navy px-5 py-3 text-white"><p className="flex items-center gap-2 text-[13px]"><Eye size={16} />Student preview. Progress isn't recorded.</p><Button size="sm" variant="secondary" onClick={() => nav(`/${me.role}/courses/${course.id}/curriculum`)}>Back to builder</Button></div>
      {!lesson ? <Card><EmptyState icon={FileVideo} title="Nothing published yet" description="Publish at least one lesson in a visible module to preview this course." /></Card> : (
        <div className="grid items-start gap-5 xl:grid-cols-[1fr_360px]">
          <div className="min-w-0"><VideoPlayer key={lesson.id} lesson={lesson} course={course} /><h1 className="mt-5 text-xl font-bold">{lesson.title}</h1><p className="mt-2 max-w-3xl leading-relaxed text-muted">{lesson.description}</p></div>
          <Card className="overflow-hidden"><CardHeader title={course.title} subtitle={`${lessons.length} lessons with ${data.instructors.find((i) => i.id === course.instructorId)?.name}`} /><ModuleAccordion course={course} currentId={current} onSelect={setCurrent} /></Card>
        </div>
      )}
    </>
  );
}

export function CourseDetail() {
  const course = useScopedCourse();
  const me = useMe();
  const { data } = useStore();
  if (!course) return <NotFoundCard title="Course not found" back={`/${me.role}/courses`} />;
  const base = `/${me.role}/courses/${course.id}`;
  const enrolled = data.students.filter((s) => s.enrollments.some((e) => e.courseId === course.id)).length;
  return (
    <>
      <PageHeader breadcrumbs={[{ label: 'Courses', to: `/${me.role}/courses` }, { label: course.title }]} title={course.title} actions={<><Button variant="secondary" to={`${base}/preview`}>Preview</Button><Button variant="secondary" to={`${base}/edit`}>Edit details</Button><Button to={`${base}/curriculum`}>Manage curriculum</Button></>} />
      <div className="grid items-start gap-5 lg:grid-cols-[1fr_340px]">
        <div className="space-y-5">
          <Card className="overflow-hidden"><CourseThumb course={course} className="h-44 w-full" iconSize={48} /><div className="p-6"><div className="flex gap-2"><StatusBadge status={course.status} /><Badge>{course.level}</Badge><Badge>{course.category}</Badge></div><p className="mt-4 leading-relaxed">{course.description}</p>
            <div className="mt-6 grid gap-6 sm:grid-cols-2">{([['What students will learn', course.objectives], ['Requirements', course.requirements]] as const).map(([t, l]) => <div key={t}><h3 className="section-title">{t}</h3><ul className="mt-2 list-disc space-y-1.5 pl-4 text-[13px]">{l.map((x) => <li key={x}>{x}</li>)}</ul></div>)}</div></div></Card>
          <Card className="overflow-hidden"><CardHeader title="Curriculum" subtitle={`${course.modules.length} modules`} /><ModuleAccordion course={course} showDrafts /></Card>
        </div>
        <Card className="p-5"><dl className="space-y-4">{([['Instructor', data.instructors.find((i) => i.id === course.instructorId)?.name], ['Course fee', money(course.fee)], ['Duration', `${course.durationWeeks} weeks`], ['Students', enrolled], ['Lessons', courseLessons(course).length], ['Video content', fmtMinutes(courseDuration(course))], ['Visibility', course.visibility === 'public' ? 'Public' : 'Private']] as const).map(([k, v]) => <div key={k} className="flex justify-between gap-3 text-[13px]"><dt className="text-muted">{k}</dt><dd className="font-semibold">{v}</dd></div>)}</dl></Card>
      </div>
    </>
  );
}
