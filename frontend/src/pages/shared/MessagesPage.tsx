import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArrowLeft, MessageSquare, Paperclip, Plus, SendHorizontal, X } from 'lucide-react';
import { useMe, useStore } from '@/store/AppStore';
import { allowedContacts, conversationUnread, findPerson } from '@/lib/selectors';
import { cn, fmtBytes, fmtDate, fmtTime, timeAgo } from '@/lib/utils';
import { Avatar, Badge, Button, Card, EmptyState, PageHeader } from '@/components/ui/primitives';
import { SearchInput } from '@/components/ui/form';
import { Modal, Tabs, useToast } from '@/components/ui/overlay';
import { FileChip } from '@/components/learning/learning';

type Filter = 'all' | 'unread';

export default function MessagesPage() {
  const { data, actions } = useStore();
  const me = useMe();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [composing, setComposing] = useState(false);
  const [contactQ, setContactQ] = useState('');
  const [text, setText] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const scroller = useRef<HTMLDivElement>(null);

  const mine = data.conversations.filter((c) => c.participants.includes(me.id))
    .map((c) => ({ c, other: findPerson(data, c.participants.find((p) => p !== me.id)!), last: c.messages[c.messages.length - 1], unread: conversationUnread(c, me.id) }))
    .sort((a, b) => (b.last?.at ?? '9').localeCompare(a.last?.at ?? '9'));
  const activeId = params.get('c');
  const active = mine.find((x) => x.c.id === activeId);
  const list = mine.filter((x) => x.other?.name.toLowerCase().includes(q.trim().toLowerCase()) && (filter === 'all' || x.unread > 0 || x.c.id === activeId));
  const contacts = allowedContacts(data, me.id, me.role);
  const shownContacts = contacts.filter((p) => `${p.name} ${p.subtitle}`.toLowerCase().includes(contactQ.toLowerCase()));

  // ?to=<personId> opens (or creates) a conversation with a permitted contact
  const to = params.get('to');
  useEffect(() => {
    if (!to) return;
    setParams(contacts.some((p) => p.id === to) ? { c: actions.startConversation(to) } : {}, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [to]);
  const count = active?.c.messages.length ?? 0;
  useEffect(() => {
    if (!active) return;
    if (active.unread) actions.markConversationRead(active.c.id);
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeId, count]);
  useEffect(() => { setText(''); setFile(null); }, [activeId]);

  const send = () => {
    if (!active || (!text.trim() && !file)) return;
    actions.sendMessage(active.c.id, text.trim(), file ?? undefined);
    setText(''); setFile(null);
  };

  const otherStudent = data.students.find((s) => s.id === active?.other?.id);
  const meStudent = data.students.find((s) => s.id === me.id);
  const shared = (meStudent ?? otherStudent)?.enrollments.filter((e) => {
    const b = data.batches.find((x) => x.id === e.batchId);
    return me.role === 'admin' || active?.other?.role === 'admin' ? false : b?.instructorId === (meStudent ? active?.other?.id : me.id);
  }) ?? [];
  const context = shared.length ? shared : me.role === 'admin' && otherStudent ? otherStudent.enrollments : [];

  return (
    <>
      <div className={cn(active && 'hidden md:block')}><PageHeader title="Messages" subtitle={me.role === 'student' ? 'Talk with your instructors and the academy office.' : me.role === 'instructor' ? 'Talk with your students and administrators.' : 'Academy-wide conversations.'} actions={<Button icon={Plus} onClick={() => { setContactQ(''); setComposing(true); }}>New message</Button>} /></div>
      <Card className="grid h-[calc(100dvh-180px)] min-h-[420px] md:h-[calc(100vh-220px)] md:min-h-[480px] overflow-hidden md:grid-cols-[300px_1fr] xl:grid-cols-[320px_1fr_270px]">
        <section aria-label="Conversations" className={cn('flex min-h-0 flex-col border-r border-line', active && 'hidden md:flex')}>
          <div className="space-y-3 border-b border-line p-4">
            <SearchInput value={q} onChange={setQ} placeholder="Search conversations" />
            <Tabs<Filter> variant="pill" value={filter} onChange={setFilter} tabs={[{ value: 'all', label: 'All' }, { value: 'unread', label: 'Unread', count: mine.filter((x) => x.unread).length }]} />
          </div>
          <ul className="min-h-0 flex-1 overflow-y-auto">
            {!list.length && <EmptyState compact icon={MessageSquare} title="No conversations" description={filter === 'unread' ? "You've read everything." : 'Start one with New message.'} />}
            {list.map(({ c, other, last, unread }) => (
              <li key={c.id}>
                <button onClick={() => setParams({ c: c.id })} aria-current={c.id === activeId ? 'true' : undefined} className={cn('flex w-full gap-3 border-b border-line px-4 py-3.5 text-left', c.id === activeId ? 'bg-primary-50' : 'hover:bg-canvas')}>
                  <Avatar id={other?.id} name={other?.name ?? '?'} size={40} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2"><span className="truncate text-[13px] font-semibold">{other?.name}</span><span className="shrink-0 text-xs text-muted">{last && timeAgo(last.at)}</span></span>
                    <span className="mt-0.5 flex items-center gap-2"><span className={cn('min-w-0 flex-1 truncate text-[13px]', unread ? 'font-medium text-ink' : 'text-muted')}>{last ? `${last.senderId === me.id ? 'You: ' : ''}${last.text || last.attachment?.name}` : 'No messages yet'}</span>{unread > 0 && <span className="rounded-full bg-primary px-1.5 text-[11px] font-semibold text-white">{unread}</span>}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>

        {active ? (
          <section aria-label={`Conversation with ${active.other?.name}`} className="flex min-h-0 min-w-0 flex-col">
            <div className="flex items-center gap-3 border-b border-line px-4 py-3">
              <button onClick={() => setParams({})} aria-label="Back to conversations" className="-ml-1 rounded-lg p-2 hover:bg-canvas md:hidden"><ArrowLeft size={18} /></button>
              <Avatar id={active.other?.id} name={active.other?.name ?? '?'} size={38} />
              <div className="min-w-0"><p className="truncate font-semibold">{active.other?.name}</p><p className="truncate text-xs capitalize text-muted">{active.other?.role} · {active.other?.subtitle}</p></div>
            </div>
            <div ref={scroller} className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-canvas/60 p-4">
              {!active.c.messages.length && <EmptyState icon={MessageSquare} title={`Say hello to ${active.other?.name.split(' ')[0]}`} description="Messages you send appear here." />}
              {active.c.messages.map((m, i) => {
                const own = m.senderId === me.id;
                const newDay = fmtDate(active.c.messages[i - 1]?.at) !== fmtDate(m.at);
                return (
                  <div key={m.id}>
                    {newDay && <p className="my-4 text-center text-xs text-muted">{fmtDate(m.at)}</p>}
                    <div className={cn('flex items-end gap-2', own && 'justify-end')}>
                      {!own && <Avatar id={active.other?.id} name={active.other?.name ?? '?'} size={26} />}
                      <div className={cn('max-w-[78%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed', own ? 'rounded-br-md bg-primary text-white' : 'rounded-bl-md border border-line bg-white')}>
                        {m.text && <p className="whitespace-pre-wrap break-words">{m.text}</p>}
                        {m.attachment && <FileChip file={m.attachment} className={cn('flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[13px]', own ? 'bg-white/15 hover:bg-white/25' : 'bg-canvas hover:bg-line', m.text && 'mt-2')}><Paperclip size={14} className="shrink-0" /><span className="break-all">{m.attachment.name}</span><span className="shrink-0 opacity-75">{fmtBytes(m.attachment.size)}</span></FileChip>}
                        <p className={cn('mt-1 text-[11px]', own ? 'text-right text-white/80' : 'text-muted')}>{fmtTime(m.at)}</p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
            <form onSubmit={(e) => { e.preventDefault(); send(); }} className="border-t border-line p-3">
              {file && <p className="mb-2 inline-flex items-center gap-2 rounded-lg bg-primary-50 px-2.5 py-1.5 text-[13px] text-primary"><Paperclip size={13} />{file.name}<button type="button" onClick={() => setFile(null)} aria-label="Remove attachment"><X size={14} /></button></p>}
              <div className="flex items-end gap-2">
                <input ref={fileRef} type="file" className="hidden" aria-label="Attach file" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; if (f.size > 25 * 1048576) { toast.error('File is larger than 25 MB'); return; } setFile(f); }} />
                <Button variant="ghost" size="icon" icon={Paperclip} aria-label="Attach a file" onClick={() => fileRef.current?.click()} />
                <textarea rows={1} value={text} aria-label="Message" placeholder="Write a message…" onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }} className="input max-h-32 min-h-10 resize-none" />
                <Button type="submit" size="icon" icon={SendHorizontal} aria-label="Send message" disabled={!text.trim() && !file} />
              </div>
            </form>
          </section>
        ) : <div className="hidden items-center justify-center md:flex xl:col-span-2"><EmptyState icon={MessageSquare} title="Select a conversation" description="Choose someone on the left, or start a new message." /></div>}

        {active && (
          <aside aria-label="Contact details" className="hidden overflow-y-auto border-l border-line p-5 xl:block">
            <div className="text-center"><Avatar id={active.other?.id} name={active.other?.name ?? '?'} size={68} /><p className="mt-3 font-display text-base font-bold">{active.other?.name}</p><p className="text-[13px] text-muted">{active.other?.subtitle}</p><div className="mt-2"><Badge tone="primary"><span className="capitalize">{active.other?.role}</span></Badge></div></div>
            <dl className="mt-6 space-y-4 text-[13px]">
              <div><dt className="text-xs text-muted">Email</dt><dd className="mt-0.5 break-all font-medium">{active.other?.email}</dd></div>
              {context.map((e) => <div key={e.batchId}><dt className="text-xs text-muted">Course and batch</dt><dd className="mt-0.5 font-medium">{data.courses.find((c) => c.id === e.courseId)?.title}</dd><dd className="text-muted">{data.batches.find((b) => b.id === e.batchId)?.name}</dd></div>)}
            </dl>
          </aside>
        )}
      </Card>

      <Modal open={composing} onClose={() => setComposing(false)} title="New message">
        <SearchInput value={contactQ} onChange={setContactQ} placeholder="Search people" />
        <ul className="mt-3 max-h-[50vh] overflow-y-auto">
          {shownContacts.map((p) => (
            <li key={p.id}><button onClick={() => { setComposing(false); setParams({ c: actions.startConversation(p.id) }); }} className="flex w-full items-center gap-3 rounded-lg p-2.5 text-left hover:bg-canvas"><Avatar id={p.id} name={p.name} /><span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{p.name}</span><span className="block truncate text-xs text-muted">{p.subtitle}</span></span><Badge><span className="capitalize">{p.role}</span></Badge></button></li>
          ))}
          {!shownContacts.length && <EmptyState compact icon={MessageSquare} title="No one matches that search" />}
        </ul>
      </Modal>
    </>
  );
}
