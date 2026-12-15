import { useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, CalendarClock, CircleDollarSign, GraduationCap, Layers, Megaphone, Plus, Target, UserPlus, Users } from 'lucide-react';
import { useMe, useStore } from '@/store/AppStore';
import { batchProgress, batchStudents, courseStudents, findPerson, monthlySeries, personName, studentFee, studentOverallProgress } from '@/lib/selectors';
import { compactMoney, daysUntil, fmtDate, greeting, money, timeAgo, toDay } from '@/lib/utils';
import type { AppData } from '@/types';
import { Avatar, Badge, Button, Card, CardHeader, CardLink, KpiCard, PageHeader, ProgressBar, Skeleton, StatusBadge } from '@/components/ui/primitives';
import { useInitialLoad } from '@/components/ui/data';
import { ColumnChart, DonutChart, TrendChart } from '@/components/charts/charts';

const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
/** Next class sessions, derived from batch schedules. */
export function upcomingSessions(d: AppData, batchIds: string[], limit = 5) {
  const out: { batchId: string; date: Date }[] = [];
  for (let i = 0; i < 21 && out.length < limit; i++) {
    const date = new Date(); date.setDate(date.getDate() + i);
    const day = toDay(date);
    d.batches.filter((b) => batchIds.includes(b.id) && b.status !== 'completed' && b.startDate <= day && b.endDate >= day && b.days.includes(DAY[date.getDay()]!))
      .forEach((b) => out.push({ batchId: b.id, date }));
  }
  return out.slice(0, limit);
}
export function SessionList({ sessions }: { sessions: { batchId: string; date: Date }[] }) {
  const { data } = useStore();
  if (!sessions.length) return <p className="px-5 pb-5 text-[13px] text-muted">No classes in the next three weeks.</p>;
  return (
    <ul className="divide-y divide-line">
      {sessions.map(({ batchId, date }) => {
        const b = data.batches.find((x) => x.id === batchId)!;
        return (
          <li key={batchId + date.toISOString()} className="flex items-center gap-3 px-5 py-3">
            <span className="w-11 shrink-0 rounded-lg bg-primary-50 py-1 text-center text-primary"><span className="block text-[11px] font-medium">{date.toLocaleDateString('en-US', { month: 'short' })}</span><span className="block font-display text-base font-bold leading-none">{date.getDate()}</span></span>
            <span className="min-w-0"><span className="block truncate text-[13px] font-semibold">{b.name}</span><span className="block truncate text-xs text-muted">{DAY[date.getDay()]} · {b.time} · {b.room}</span></span>
          </li>
        );
      })}
    </ul>
  );
}

export default function AdminDashboard() {
  const { data } = useStore();
  const me = useMe();
  const loading = useInitialLoad();
  const [range, setRange] = useState(6);
  if (loading) return <div className="space-y-5" aria-busy="true"><Skeleton className="h-12 w-72" /><div className="grid grid-cols-2 gap-4 xl:grid-cols-3">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-36" />)}</div><Skeleton className="h-72" /></div>;

  const ago30 = Date.now() - 30 * 86400000, ago60 = Date.now() - 60 * 86400000;
  const enrollments = data.students.flatMap((s) => s.enrollments.map((e) => ({ ...e, s })));
  const activeStudents = data.students.filter((s) => s.status === 'active');
  const change = (now: number, before: number) => (before ? Math.round(((now - before) / before) * 100) : now ? 100 : 0);
  // growth vs. the number that already existed 30 days ago
  const growth = (dates: string[]) => change(dates.length, dates.filter((d) => new Date(d).getTime() < ago30).length);
  const fees = data.students.map((s) => ({ s, fee: studentFee(data, s) }));
  const dues = fees.reduce((a, x) => a + x.fee.overdueAmount, 0);
  const overdue = fees.filter((x) => x.fee.overdueAmount > 0).sort((a, b) => b.fee.overdueAmount - a.fee.overdueAmount);
  const paidIn = (from: number, to: number) => data.payments.filter((p) => { const t = new Date(p.date).getTime(); return t >= from && t < to; }).reduce((a, p) => a + p.amount, 0);
  const completion = activeStudents.length ? Math.round(activeStudents.reduce((a, s) => a + studentOverallProgress(data, s), 0) / activeStudents.length) : 0;
  const months = monthlySeries(range);
  const revenue = months.map((m) => ({ label: m.label, value: data.payments.filter((p) => toDay(new Date(p.date)).startsWith(m.key)).reduce((a, p) => a + p.amount, 0) }));
  const enroll = months.map((m) => ({ label: m.label, value: enrollments.filter((e) => toDay(new Date(e.enrolledAt)).startsWith(m.key)).length }));
  const popularity = data.courses.map((c) => ({ label: c.title, value: courseStudents(data, c.id).length })).filter((x) => x.value).sort((a, b) => b.value - a.value);
  const activeBatches = data.batches.filter((b) => b.status === 'active');
  const recent = [...enrollments].sort((a, b) => b.enrolledAt.localeCompare(a.enrolledAt)).slice(0, 5);
  const messages = data.conversations.filter((c) => c.participants.includes(me.id) && c.messages.length).map((c) => ({ c, last: c.messages[c.messages.length - 1]!, other: findPerson(data, c.participants.find((p) => p !== me.id)!) })).sort((a, b) => b.last.at.localeCompare(a.last.at)).slice(0, 3);
  const note = (t: string) => <p className="mt-2 text-xs text-muted">{t}</p>;
  return (
    <>
      <PageHeader title={`${greeting()}, ${me.name.split(' ')[0]}!`} subtitle="Here's what's happening across your academy today." actions={<><Button variant="secondary" icon={Megaphone} to="/admin/announcements">Send announcement</Button><Button icon={UserPlus} to="/admin/students/new">Add student</Button></>} />
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-3 2xl:grid-cols-6">
        <KpiCard icon={GraduationCap} label="Active students" value={activeStudents.length} delta={growth(activeStudents.map((s) => s.registeredAt))} deltaLabel="vs 30 days ago" to="/admin/students" />
        <KpiCard icon={Users} label="Instructors" value={data.instructors.length} footer={note(`${data.instructors.filter((i) => i.status === 'active').length} teaching now`)} tone="info" to="/admin/instructors" />
        <KpiCard icon={BookOpen} label="Published courses" value={data.courses.filter((c) => c.status === 'published').length} footer={note(`${data.courses.filter((c) => c.status === 'draft').length} in draft`)} to="/admin/courses" />
        <KpiCard icon={Layers} label="Active batches" value={activeBatches.length} footer={note(`${data.batches.filter((b) => b.status === 'upcoming').length} starting soon`)} tone="info" to="/admin/batches" />
        <KpiCard icon={CircleDollarSign} label="Pending fee dues" value={money(dues)} footer={note(`${overdue.length} students overdue`)} tone="danger" to="/admin/fees" />
        <KpiCard icon={Target} label="Course completion" value={`${completion}%`} footer={<ProgressBar value={completion} size="sm" tone="success" className="mt-3" />} tone="success" />
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-2">
        <Card>
          <CardHeader title="Student enrollment" subtitle={`${enroll.reduce((a, x) => a + x.value, 0)} enrollments in ${range} months`} action={<div className="flex gap-1">{[6, 9].map((m) => <button key={m} aria-pressed={range === m} onClick={() => setRange(m)} className={`chip ${range === m ? 'chip-active' : ''}`}>{m} mo</button>)}</div>} />
          <div className="px-4 pb-4"><TrendChart data={enroll} name="enrollments" /></div>
        </Card>
        <Card>
          <CardHeader title="Monthly revenue" subtitle={`${money(paidIn(ago30, Date.now() + 1))} in the last 30 days`} action={<Badge tone={paidIn(ago30, Date.now()) >= paidIn(ago60, ago30) ? 'success' : 'danger'}>{change(paidIn(ago30, Date.now()), paidIn(ago60, ago30))}% vs prior 30 days</Badge>} />
          <div className="px-4 pb-4"><ColumnChart data={revenue} name="collected" format={compactMoney} /></div>
        </Card>
        <Card><CardHeader title="Course popularity" subtitle="Enrollments by course" /><div className="p-5 pt-2"><DonutChart data={popularity} centerLabel="enrollments" /></div></Card>
        <Card>
          <CardHeader title="Batch completion" subtitle="Share of each schedule delivered" action={<CardLink to="/admin/batches" />} />
          <ul className="space-y-4 p-5 pt-2">{activeBatches.map((b) => { const v = batchProgress(data, b.id); return <li key={b.id}><div className="mb-1.5 flex justify-between gap-3 text-[13px]"><Link to={`/admin/batches/${b.id}`} className="truncate font-medium hover:text-primary">{b.name}</Link><span className="font-semibold">{v}%</span></div><ProgressBar value={v} label={b.name} /></li>; })}</ul>
        </Card>
      </div>

      <div className="mt-5 grid items-start gap-5 xl:grid-cols-3">
        <Card className="overflow-hidden xl:col-span-2">
          <CardHeader title="Recent enrollments" action={<CardLink to="/admin/students" />} />
          <ul className="divide-y divide-line">{recent.map((e) => (
            <li key={e.s.id + e.courseId}><Link to={`/admin/students/${e.s.id}`} className="flex items-center gap-3 px-5 py-3 hover:bg-canvas"><Avatar id={e.s.id} name={e.s.name} src={e.s.avatar} /><span className="min-w-0 flex-1"><span className="block truncate text-[13px] font-semibold">{e.s.name}</span><span className="block truncate text-xs text-muted">{data.batches.find((b) => b.id === e.batchId)?.name}</span></span><span className="hidden text-xs text-muted sm:block">{fmtDate(e.enrolledAt)}</span><StatusBadge status={studentFee(data, e.s).status} /></Link></li>
          ))}</ul>
        </Card>
        <Card><CardHeader title="Quick actions" /><div className="grid gap-2 p-5 pt-0">{([['Add student', '/admin/students/new', UserPlus], ['Create course', '/admin/courses/new', BookOpen], ['Create batch', '/admin/batches?new=1', Plus], ['Add instructor', '/admin/instructors?new=1', Users], ['Send announcement', '/admin/announcements', Megaphone]] as const).map(([l, to, I]) => <Button key={l} to={to} variant="secondary" className="!justify-start" icon={I}>{l}</Button>)}</div></Card>
        <Card className="overflow-hidden"><CardHeader title="Upcoming sessions" action={<CalendarClock size={17} className="text-muted" />} /><SessionList sessions={upcomingSessions(data, data.batches.map((b) => b.id))} /></Card>
        <Card className="overflow-hidden">
          <CardHeader title="Pending payments" action={<CardLink to="/admin/fees?status=pending" />} />
          <ul className="divide-y divide-line">{overdue.slice(0, 5).map(({ s, fee }) => { const first = fee.schedule.find((i) => i.overdue)!; return <li key={s.id}><Link to={`/admin/fees/${s.id}`} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-canvas"><span className="min-w-0"><span className="block truncate text-[13px] font-semibold">{s.name}</span><span className="text-xs text-muted">{-daysUntil(first.dueDate)} days overdue</span></span><span className="font-semibold text-danger">{money(fee.overdueAmount)}</span></Link></li>; })}</ul>
        </Card>
        <Card className="overflow-hidden">
          <CardHeader title="Recent messages" action={<CardLink to="/admin/messages" />} />
          <ul className="divide-y divide-line">{messages.map(({ c, last, other }) => <li key={c.id}><Link to={`/admin/messages?c=${c.id}`} className="flex gap-3 px-5 py-3 hover:bg-canvas"><Avatar id={other?.id} name={other?.name ?? '?'} /><span className="min-w-0"><span className="block text-[13px] font-semibold">{other?.name} <span className="font-normal text-muted">· {timeAgo(last.at)}</span></span><span className="block truncate text-xs text-muted">{last.text || last.attachment?.name}</span></span></Link></li>)}</ul>
        </Card>
        <Card className="overflow-hidden xl:col-span-2">
          <CardHeader title="Activity" />
          <ul className="divide-y divide-line">{data.activity.slice(0, 6).map((a) => <li key={a.id} className="flex items-center gap-3 px-5 py-3"><Avatar id={a.actorId} name={personName(data, a.actorId)} size={32} /><p className="min-w-0 flex-1 text-[13px]"><span className="font-semibold">{personName(data, a.actorId)}</span> {a.verb} <span className="font-medium">{a.target}</span></p><span className="shrink-0 text-xs text-muted">{timeAgo(a.at)}</span></li>)}</ul>
        </Card>
        <Card className="overflow-hidden">
          <CardHeader title="Announcements" action={<CardLink to="/admin/announcements" />} />
          <ul className="divide-y divide-line">{data.announcements.filter((a) => a.status === 'published').slice(0, 4).map((a) => <li key={a.id} className="px-5 py-3"><p className="text-[13px] font-semibold">{a.title}</p><p className="mt-0.5 text-xs text-muted">{personName(data, a.authorId)} · {timeAgo(a.createdAt)}{a.batchId && ` · ${batchStudents(data, a.batchId).length} students`}</p></li>)}</ul>
        </Card>
      </div>
    </>
  );
}
