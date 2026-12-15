import { useState } from 'react';
import { ExternalLink, Eye, Megaphone, Paperclip, Plus, Trash2 } from 'lucide-react';
import { useMe, useStore } from '@/store/AppStore';
import { instructorScope, personName } from '@/lib/selectors';
import { fmtDate, fmtDateTime, isUrl, pct, uid } from '@/lib/utils';
import type { Announcement, AppData } from '@/types';
import { Badge, Button, Card, EmptyState, PageHeader, ProgressBar, StatusBadge } from '@/components/ui/primitives';
import { FilterSelect, Input, SearchInput, Select } from '@/components/ui/form';
import { ConfirmDialog, Modal, useToast } from '@/components/ui/overlay';
import { FileUpload, HtmlContent, RichText, type UploadedFile } from '@/components/ui/data';
import { ResourceCard } from '@/components/learning/learning';

const CATS: Record<Announcement['category'], string> = { general: 'General', live_class: 'Live class', reminder: 'Reminder', update: 'Class update', resource: 'Learning resource' };

function audienceSize(d: AppData, a: Announcement) {
  const students = d.students.filter((s) => s.status === 'active' && (!a.batchId || s.enrollments.some((e) => e.batchId === a.batchId)) && (!a.courseId || s.enrollments.some((e) => e.courseId === a.courseId))).length;
  return a.audience === 'instructors' ? d.instructors.length : students + (a.audience === 'everyone' ? d.instructors.length : 0);
}

export function AnnouncementDetail({ item, onClose }: { item: Announcement | null; onClose: () => void }) {
  const { data } = useStore();
  if (!item) return null;
  return (
    <Modal open onClose={onClose} title={item.title} description={`${personName(data, item.authorId)} · ${fmtDateTime(item.scheduledFor ?? item.createdAt)}`} footer={item.link ? <a href={item.link} target="_blank" rel="noopener noreferrer" className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 font-medium text-white hover:bg-primary-dark">Open link<ExternalLink size={15} /></a> : undefined}>
      <HtmlContent html={item.body} />
      {item.attachments.length > 0 && <div className="mt-4 space-y-2">{item.attachments.map((f) => <ResourceCard key={f.name} resource={f} />)}</div>}
    </Modal>
  );
}

const blank = { title: '', body: '', category: 'general' as Announcement['category'], audience: 'students' as Announcement['audience'], courseId: '', batchId: '', link: '', when: 'now' as 'now' | 'later', scheduledFor: '' };

export default function AnnouncementsPage() {
  const { data, actions } = useStore();
  const me = useMe();
  const toast = useToast();
  const isAdmin = me.role === 'admin';
  const scope = instructorScope(data, me.id);
  const courses = isAdmin ? data.courses.filter((c) => c.status !== 'archived') : scope.courses;
  const batches = isAdmin ? data.batches : scope.batches;
  const visible = data.announcements.filter((a) => isAdmin || a.authorId === me.id || (a.status === 'published' && (a.audience === 'instructors' || a.audience === 'everyone')));
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [cat, setCat] = useState('');
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<Announcement | null>(null);
  const [remove, setRemove] = useState<Announcement | null>(null);
  const [f, setF] = useState(blank);
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [annId, setAnnId] = useState(() => uid('an'));
  const [err, setErr] = useState<Record<string, string>>({});
  const shown = visible.filter((a) => a.title.toLowerCase().includes(q.toLowerCase()) && (!status || a.status === status) && (!cat || a.category === cat));

  const start = () => { setAnnId(uid('an')); setF(isAdmin ? blank : { ...blank, category: 'update', courseId: batches[0]?.courseId ?? '', batchId: batches[0]?.id ?? '' }); setFiles([]); setErr({}); setOpen(true); };
  const submit = (draft: boolean) => {
    const x: Record<string, string> = {};
    if (!f.title.trim()) x.title = 'Add a title.';
    if (!draft) {
      if (!f.body) x.body = 'Write your announcement.';
      if (!isAdmin && !f.batchId) x.batchId = 'Choose a batch.';
      if (f.category === 'live_class' && !f.link) x.link = 'Add the class link.';
      if (f.when === 'later' && (!f.scheduledFor || new Date(f.scheduledFor) <= new Date())) x.scheduledFor = 'Choose a time in the future.';
    }
    if (f.link && !isUrl(f.link)) x.link = 'Enter a full URL, starting with https://';
    setErr(x);
    if (Object.keys(x).length) return;
    const later = f.when === 'later' && !!f.scheduledFor;
    const instructorsOnly = f.audience === 'instructors';
    actions.createAnnouncement({
      title: f.title.trim(), body: f.body, category: f.category, audience: f.audience, authorId: me.id, link: f.link || undefined,
      courseId: instructorsOnly ? undefined : f.courseId || undefined, batchId: instructorsOnly ? undefined : f.batchId || undefined,
      attachments: files.map(({ name, size, path }) => ({ name, size, path })), status: draft ? 'draft' : later ? 'scheduled' : 'published', scheduledFor: later ? new Date(f.scheduledFor).toISOString() : undefined,
    }, annId);
    setOpen(false);
    toast.success(draft ? 'Draft saved' : later ? 'Announcement scheduled' : 'Announcement published');
  };
  const audienceLabel = (a: Announcement) => data.batches.find((b) => b.id === a.batchId)?.name ?? data.courses.find((c) => c.id === a.courseId)?.title ?? { everyone: 'Everyone', students: 'All students', instructors: 'All instructors' }[a.audience];

  return (
    <>
      <PageHeader title="Announcements" subtitle={isAdmin ? 'Share news with the whole academy or a single batch.' : 'Post updates, live class links and reminders to your batches.'} actions={<Button icon={Plus} onClick={start}>New announcement</Button>} />
      <div className="mb-4 flex flex-col gap-2 sm:flex-row">
        <SearchInput value={q} onChange={setQ} placeholder="Search announcements" className="sm:w-72" />
        <FilterSelect label="All statuses" value={status} onChange={setStatus} options={[{ value: 'published', label: 'Published' }, { value: 'scheduled', label: 'Scheduled' }, { value: 'draft', label: 'Draft' }]} />
        <FilterSelect label="All types" value={cat} onChange={setCat} options={Object.entries(CATS).map(([value, label]) => ({ value, label }))} />
      </div>
      {!shown.length && <Card><EmptyState icon={Megaphone} title="No announcements found" description="Clear your filters, or write a new one." action={<Button onClick={start}>New announcement</Button>} /></Card>}
      <Card className="divide-y divide-line overflow-hidden">
        {shown.map((a) => {
          const size = audienceSize(data, a);
          const read = Math.min(a.readBy.length, size);
          return (
            <article key={a.id} className="grid gap-4 p-5 lg:grid-cols-[1fr_200px_auto] lg:items-center">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2"><StatusBadge status={a.status} /><Badge>{CATS[a.category]}</Badge>{a.attachments.length > 0 && <span className="inline-flex items-center gap-1 text-xs text-muted"><Paperclip size={12} />{a.attachments.length}</span>}</div>
                <button onClick={() => setView(a)} className="mt-2 block text-left font-display text-[15px] font-bold hover:text-primary">{a.title}</button>
                <p className="mt-1 text-[13px] text-muted">{personName(data, a.authorId)} · {audienceLabel(a)} · {a.status === 'scheduled' ? `goes out ${fmtDateTime(a.scheduledFor!)}` : fmtDate(a.createdAt)}</p>
              </div>
              {a.status === 'published' ? <div><div className="mb-1.5 flex justify-between text-xs"><span className="text-muted">Read by</span><span className="font-semibold">{read} of {size}</span></div><ProgressBar value={pct(read, size)} size="sm" label="Read rate" /></div> : <span />}
              <div className="flex gap-1"><Button variant="ghost" size="icon" icon={Eye} aria-label={`View ${a.title}`} onClick={() => setView(a)} />{(isAdmin || a.authorId === me.id) && <Button variant="ghost" size="icon" icon={Trash2} aria-label={`Delete ${a.title}`} onClick={() => setRemove(a)} />}</div>
            </article>
          );
        })}
      </Card>

      <Modal open={open} onClose={() => setOpen(false)} title="New announcement" size="lg" footer={<><Button variant="secondary" onClick={() => submit(true)}>Save draft</Button><Button onClick={() => submit(false)}>{f.when === 'later' ? 'Schedule announcement' : 'Publish announcement'}</Button></>}>
        <div className="space-y-5">
          <Input data-autofocus label="Title" value={f.title} error={err.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
          <RichText label="Message" value={f.body} error={err.body} onChange={(body) => setF((x) => ({ ...x, body }))} placeholder="What do people need to know?" />
          <div className="grid gap-4 sm:grid-cols-2">
            <Select label="Type" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value as Announcement['category'] })} options={Object.entries(CATS).map(([value, label]) => ({ value, label }))} />
            {isAdmin && <Select label="Recipients" value={f.audience} onChange={(e) => setF({ ...f, audience: e.target.value as Announcement['audience'] })} options={[{ value: 'students', label: 'Students' }, { value: 'instructors', label: 'Instructors' }, { value: 'everyone', label: 'Everyone' }]} />}
            {f.audience !== 'instructors' && <>
              {isAdmin && <Select label="Course" placeholder="All courses" value={f.courseId} onChange={(e) => setF({ ...f, courseId: e.target.value, batchId: '' })} options={courses.map((c) => ({ value: c.id, label: c.title }))} />}
              <Select label="Batch" placeholder={isAdmin ? 'All batches' : 'Choose a batch'} error={err.batchId} value={f.batchId} onChange={(e) => setF({ ...f, batchId: e.target.value, courseId: batches.find((b) => b.id === e.target.value)?.courseId ?? f.courseId })} options={batches.filter((b) => !isAdmin || !f.courseId || b.courseId === f.courseId).map((b) => ({ value: b.id, label: b.name }))} />
            </>}
            <Input label={f.category === 'live_class' ? 'Class link' : 'Link (optional)'} placeholder="https://" value={f.link} error={err.link} onChange={(e) => setF({ ...f, link: e.target.value })} />
            <Select label="Send" value={f.when} onChange={(e) => setF({ ...f, when: e.target.value as 'now' | 'later' })} options={[{ value: 'now', label: 'Immediately' }, { value: 'later', label: 'Schedule for later' }]} />
            {f.when === 'later' && <Input label="Date and time" type="datetime-local" value={f.scheduledFor} error={err.scheduledFor} onChange={(e) => setF({ ...f, scheduledFor: e.target.value })} />}
          </div>
          <div><p className="label">Attachments</p><FileUpload compact value={files} onChange={setFiles} maxMB={25} target={{ kind: 'announcements', owner: annId }} /></div>
        </div>
      </Modal>
      <AnnouncementDetail item={view} onClose={() => setView(null)} />
      <ConfirmDialog open={!!remove} onClose={() => setRemove(null)} title="Delete announcement?" description={`"${remove?.title}" will be removed for everyone.`} confirmLabel="Delete" onConfirm={() => { actions.deleteAnnouncement(remove!.id); setRemove(null); toast.success('Announcement deleted'); }} />
    </>
  );
}
