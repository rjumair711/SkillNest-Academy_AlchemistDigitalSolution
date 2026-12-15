import { useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { CalendarRange, CheckCircle2, CircleDollarSign, Clock, Download, Plus, Receipt, Wallet } from 'lucide-react';
import { useMe, useStore } from '@/store/AppStore';
import { studentFee } from '@/lib/selectors';
import { downloadText, fmtDate, money, pct, toCSV } from '@/lib/utils';
import type { Payment, PaymentMethod, Student } from '@/types';
import { Avatar, Badge, Button, Card, CardHeader, EmptyState, KpiCard, PageHeader, ProgressBar, StatusBadge } from '@/components/ui/primitives';
import { FilterSelect, Input, SearchInput, Select } from '@/components/ui/form';
import { Modal, useToast } from '@/components/ui/overlay';
import { ActionMenu, DataTable, FilterBar, NotFoundCard, useInitialLoad } from '@/components/ui/data';
import { ReceiptModal } from '@/components/documents';

const METHODS: PaymentMethod[] = ['Card', 'Bank Transfer', 'Cash', 'PayPal'];

export function PaymentModal({ student, onClose }: { student: Student; onClose: () => void }) {
  const { data, actions } = useStore();
  const toast = useToast();
  const fee = studentFee(data, student);
  const [amount, setAmount] = useState(String(Math.min(fee.next?.amount ?? fee.balance, fee.balance)));
  const [method, setMethod] = useState<PaymentMethod>('Card');
  const [courseId, setCourseId] = useState(student.enrollments[0]?.courseId ?? '');
  const [reference, setReference] = useState('');
  const [error, setError] = useState('');
  const submit = () => {
    const n = Number(amount);
    if (!(n > 0)) { setError('Enter an amount greater than zero.'); return; }
    if (n > fee.balance) { setError(`The most you can record is the ${money(fee.balance)} balance.`); return; }
    actions.recordPayment({ studentId: student.id, courseId, amount: n, method, date: new Date().toISOString(), reference });
    toast.success('Payment recorded', `${money(n)} from ${student.name}`);
    onClose();
  };
  return (
    <Modal open onClose={onClose} title="Record payment" description={`${student.name} · ${money(fee.balance)} outstanding`} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={submit}>Record payment</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Input data-autofocus label="Amount (USD)" type="number" min={1} value={amount} error={error} onChange={(e) => { setAmount(e.target.value); setError(''); }} />
        <Select label="Method" value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)} options={METHODS.map((m) => ({ value: m, label: m }))} />
        <Select label="Course" value={courseId} onChange={(e) => setCourseId(e.target.value)} options={student.enrollments.map((e) => ({ value: e.courseId, label: data.courses.find((c) => c.id === e.courseId)?.title ?? '' }))} />
        <Input label="Reference (optional)" value={reference} onChange={(e) => setReference(e.target.value)} />
      </div>
    </Modal>
  );
}

/** Balance, schedule and history for one student. Shared by admin views and the student's own fee page. */
export function FeePanel({ student }: { student: Student }) {
  const { data } = useStore();
  const me = useMe();
  const [receipt, setReceipt] = useState<Payment | null>(null);
  const [recording, setRecording] = useState(false);
  const fee = studentFee(data, student);
  const admin = me.role === 'admin';
  return (
    <>
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <KpiCard icon={Wallet} label="Total course fees" value={money(fee.total)} />
        <KpiCard icon={CheckCircle2} label="Amount paid" value={money(fee.paid)} tone="success" footer={<ProgressBar value={pct(fee.paid, fee.total)} size="sm" tone="success" className="mt-3" label="Fees paid" />} />
        <KpiCard icon={CircleDollarSign} label="Outstanding balance" value={money(fee.balance)} tone={fee.overdueAmount ? 'danger' : 'info'} footer={fee.overdueAmount ? <p className="mt-2 text-xs font-medium text-danger">{money(fee.overdueAmount)} overdue</p> : undefined} />
        <KpiCard icon={CalendarRange} label={fee.next?.overdue ? 'Overdue installment' : 'Next installment'} value={fee.next ? money(fee.next.amount) : 'None'} tone={fee.next?.overdue ? 'danger' : 'warning'} footer={fee.next && <p className="mt-2 text-xs text-muted">Due {fmtDate(fee.next.dueDate)}</p>} />
      </div>
      <div className="mt-5 grid items-start gap-5 xl:grid-cols-[360px_1fr]">
        <Card>
          <CardHeader title={student.feePlan === 'full' ? 'Payment schedule' : 'Installment schedule'} action={admin && fee.balance > 0 ? <Button size="sm" icon={Plus} onClick={() => setRecording(true)}>Record</Button> : undefined} />
          <ol className="divide-y divide-line">{fee.schedule.map((i, n) => (
            <li key={i.id} className="flex items-center gap-3 px-5 py-3.5">{i.paid ? <CheckCircle2 size={18} className="text-success" /> : <Clock size={18} className={i.overdue ? 'text-danger' : 'text-muted'} />}<span className="flex-1"><span className="block text-[13px] font-medium">{student.feePlan === 'full' ? 'Full payment' : `Installment ${n + 1}`}</span><span className="text-xs text-muted">Due {fmtDate(i.dueDate)}</span></span><span className="text-right"><span className="block font-semibold">{money(i.amount)}</span><Badge tone={i.paid ? 'success' : i.overdue ? 'danger' : 'neutral'}>{i.paid ? 'Paid' : i.overdue ? 'Overdue' : 'Upcoming'}</Badge></span></li>
          ))}</ol>
        </Card>
        <Card className="overflow-hidden">
          <CardHeader title="Payment history" subtitle={`${fee.payments.length} payments`} />
          <DataTable rows={fee.payments} rowKey={(p) => p.id} pageSize={8} empty={<EmptyState compact icon={Receipt} title="No payments yet" />}
            card={(p) => <div className="flex items-center justify-between gap-3"><div><p className="font-semibold">{money(p.amount)}</p><p className="text-xs text-muted">{fmtDate(p.date)} · {p.method}</p></div><Button size="sm" variant="secondary" onClick={() => setReceipt(p)}>Receipt</Button></div>}
            columns={[
              { key: 'date', header: 'Date', render: (p) => fmtDate(p.date), sort: (p) => p.date }, { key: 'amount', header: 'Amount', render: (p) => <span className="font-semibold">{money(p.amount)}</span>, sort: (p) => p.amount },
              { key: 'method', header: 'Method', render: (p) => p.method }, { key: 'ref', header: 'Transaction', render: (p) => <span className="text-muted">{p.reference}</span> }, { key: 'status', header: 'Status', render: () => <Badge tone="success" dot>Completed</Badge> },
              { key: 'r', header: '', render: (p) => <Button size="sm" variant="ghost" icon={Receipt} onClick={() => setReceipt(p)}>Receipt</Button> },
            ]} />
        </Card>
      </div>
      <ReceiptModal payment={receipt} onClose={() => setReceipt(null)} />
      {recording && <PaymentModal student={student} onClose={() => setRecording(false)} />}
    </>
  );
}

export function FeesPage() {
  const { data } = useStore();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const loading = useInitialLoad();
  const [q, setQ] = useState('');
  const [status, setStatus] = useState(params.get('status') ?? '');
  const [course, setCourse] = useState('');
  const [batch, setBatch] = useState('');
  const [pay, setPay] = useState<Student | null>(null);
  const [receipt, setReceipt] = useState<Payment | null>(null);
  const all = data.students.map((s) => ({ s, fee: studentFee(data, s), course: data.courses.find((c) => c.id === s.enrollments[0]?.courseId), batch: data.batches.find((b) => b.id === s.enrollments[0]?.batchId) }));
  const sum = (f: (x: (typeof all)[number]) => number) => all.reduce((a, x) => a + f(x), 0);
  const rows = all.filter((x) => `${x.s.name} ${x.s.code}`.toLowerCase().includes(q.toLowerCase()) && (!status || x.fee.status === status) && (!course || x.s.enrollments.some((e) => e.courseId === course)) && (!batch || x.s.enrollments.some((e) => e.batchId === batch)));
  const total = sum((x) => x.fee.total), paid = sum((x) => x.fee.paid);
  const plans = all.filter((x) => x.s.feePlan === 'installment' && x.fee.balance > 0);
  const exportCsv = () => downloadText('skillnest-fees.csv', toCSV(rows.map((x) => ({ Student: x.s.name, ID: x.s.code, Course: x.course?.title ?? '', Batch: x.batch?.name ?? '', Total: x.fee.total, Paid: x.fee.paid, Balance: x.fee.balance, Overdue: x.fee.overdueAmount }))), 'text/csv');
  return (
    <>
      <PageHeader title="Fees & payments" subtitle="Track what's been collected and who needs a reminder." actions={<Button variant="secondary" icon={Download} onClick={exportCsv}>Export CSV</Button>} />
      <div className="mb-5 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <KpiCard icon={Wallet} label="Expected revenue" value={money(total)} /><KpiCard icon={CheckCircle2} label="Collected" value={money(paid)} tone="success" footer={<p className="mt-2 text-xs text-muted">{pct(paid, total)}% of expected</p>} />
        <KpiCard icon={CircleDollarSign} label="Pending dues" value={money(sum((x) => x.fee.overdueAmount))} tone="danger" footer={<p className="mt-2 text-xs text-muted">{all.filter((x) => x.fee.overdueAmount).length} students overdue</p>} />
        <KpiCard icon={CalendarRange} label="On installments" value={money(plans.reduce((a, x) => a + x.fee.balance, 0))} tone="info" footer={<p className="mt-2 text-xs text-muted">{plans.length} open plans</p>} />
      </div>
      <Card className="overflow-hidden">
        <FilterBar>
          <SearchInput value={q} onChange={setQ} placeholder="Search students" />
          <FilterSelect label="All statuses" value={status} onChange={setStatus} options={[{ value: 'paid', label: 'Full Paid' }, { value: 'installment', label: 'Installment Plan' }, { value: 'pending', label: 'Pending Dues' }]} />
          <FilterSelect label="All courses" value={course} onChange={setCourse} options={data.courses.map((c) => ({ value: c.id, label: c.title }))} />
          <FilterSelect label="All batches" value={batch} onChange={setBatch} options={data.batches.map((b) => ({ value: b.id, label: b.name }))} />
        </FilterBar>
        <DataTable loading={loading} rows={rows} rowKey={(x) => x.s.id} onRowClick={(x) => nav(`/admin/fees/${x.s.id}`)}
          card={(x) => <button className="w-full text-left" onClick={() => nav(`/admin/fees/${x.s.id}`)}><span className="flex items-center justify-between"><span className="font-semibold">{x.s.name}</span><StatusBadge status={x.fee.status} /></span><span className="mt-1 block text-[13px] text-muted">{x.course?.title}</span><span className="mt-2 flex justify-between text-[13px]"><span>Paid {money(x.fee.paid)}</span><span className="font-semibold">{money(x.fee.balance)} left</span></span></button>}
          columns={[
            { key: 'name', header: 'Student', sort: (x) => x.s.name, render: (x) => <span className="flex items-center gap-3"><Avatar id={x.s.id} name={x.s.name} src={x.s.avatar} size={32} /><span><span className="block whitespace-nowrap font-semibold">{x.s.name}</span><span className="text-xs text-muted">{x.s.code}</span></span></span> },
            { key: 'course', header: 'Course and batch', sort: (x) => x.course?.title ?? '', render: (x) => <span className="block min-w-[190px]"><span className="block">{x.course?.title}{x.s.enrollments.length > 1 && ` +${x.s.enrollments.length - 1}`}</span><span className="text-xs text-muted">{x.batch?.name}</span></span> },
            { key: 'total', header: 'Total fee', sort: (x) => x.fee.total, render: (x) => money(x.fee.total) }, { key: 'paid', header: 'Paid', sort: (x) => x.fee.paid, render: (x) => money(x.fee.paid) },
            { key: 'bal', header: 'Balance', sort: (x) => x.fee.balance, render: (x) => <span className="font-semibold">{money(x.fee.balance)}</span> },
            { key: 'last', header: 'Last payment', sort: (x) => x.fee.payments[0]?.date ?? '', render: (x) => x.fee.payments[0] ? <span className="whitespace-nowrap"><span className="block">{fmtDate(x.fee.payments[0].date)}</span><span className="text-xs text-muted">{x.fee.payments[0].method}</span></span> : '—' },
            { key: 'status', header: 'Status', sort: (x) => x.fee.status, render: (x) => <StatusBadge status={x.fee.status} /> },
            { key: 'act', header: '', render: (x) => <ActionMenu items={[{ label: 'View details', onClick: () => nav(`/admin/fees/${x.s.id}`) }, { label: 'Record payment', disabled: x.fee.balance <= 0, onClick: () => setPay(x.s) }, { label: 'Latest receipt', disabled: !x.fee.payments.length, onClick: () => setReceipt(x.fee.payments[0]!) }]} /> },
          ]} />
      </Card>
      {pay && <PaymentModal student={pay} onClose={() => setPay(null)} />}
      <ReceiptModal payment={receipt} onClose={() => setReceipt(null)} />
    </>
  );
}

export function FeeDetailPage() {
  const { id } = useParams();
  const { data } = useStore();
  const s = data.students.find((x) => x.id === id);
  if (!s) return <NotFoundCard title="Student not found" back="/admin/fees" />;
  return <><PageHeader breadcrumbs={[{ label: 'Fees & Payments', to: '/admin/fees' }, { label: s.name }]} title={s.name} subtitle={s.code} actions={<><Button variant="secondary" to={`/admin/messages?to=${s.id}`}>Message</Button><Button variant="secondary" to={`/admin/students/${s.id}`}>View profile</Button></>} /><FeePanel student={s} /></>;
}
