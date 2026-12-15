/** Fee payments and downloadable PDF receipts. */
import { Router } from 'express';
import { z } from 'zod';
import { one, tx, q } from '../db.js';
import { ah, badRequest, forbidden, notFound, parse } from '../lib/http.js';
import { optionalId } from '../lib/ids.js';
import { adminOnly } from '../middleware/auth.js';
import { logActivity, notify } from '../services/notify.js';
import { receiptPdf } from '../services/pdf.js';
import { nextReceiptNo } from './people.js';

const r = Router();

r.post('/payments', adminOnly, ah(async (req, res) => {
  const b = parse(z.object({
    id: optionalId('p'),
    studentId: z.string(),
    courseId: z.string().optional().default(''),
    amount: z.coerce.number().positive().max(10_000_000),
    method: z.enum(['Card', 'Bank Transfer', 'Cash', 'PayPal']),
    date: z.string().optional(),
    reference: z.string().max(120).optional(),
    note: z.string().max(500).optional(),
  }), req.body);
  const out = await tx(async (c) => {
    const s = await one(`select s.total_fee, coalesce((select sum(amount) from payments where student_id = s.profile_id), 0) as paid
                           from students s where s.profile_id = $1`, [b.studentId], c);
    if (!s) throw notFound('Student not found.');
    if (b.amount > s.total_fee - s.paid + 0.01) throw badRequest(`The outstanding balance is $${(s.total_fee - s.paid).toFixed(2)}.`);
    const receiptNo = await nextReceiptNo(c);
    await q(`insert into payments (id, receipt_no, student_id, course_id, amount, method, paid_at, reference, note, recorded_by)
             values ($1, $2, $3, $4, $5, $6, coalesce($7::timestamptz, now()), $8, $9, $10)`,
      [b.id, receiptNo, b.studentId, b.courseId || null, b.amount, b.method, b.date ?? null, b.reference || `TXN${Math.floor(Math.random() * 900000 + 100000)}`, b.note ?? null, req.user.id], c);
    const course = b.courseId ? await one('select title from courses where id = $1', [b.courseId], c) : null;
    await logActivity(c, { actorId: b.studentId, verb: 'paid', target: `$${b.amount.toLocaleString('en-US')} towards ${course?.title ?? 'course fees'}`, kind: 'payment' });
    await notify(c, b.studentId, { category: 'fee', title: 'Payment received', body: `We received your payment of $${b.amount.toLocaleString('en-US')}. Your receipt is ready.`, link: '/student/fees' });
    return { id: b.id, receiptNo };
  });
  res.status(201).json(out);
}));

/** PDF receipt: admins, or the student the payment belongs to. */
r.get('/payments/:id/receipt.pdf', ah(async (req, res) => {
  const p = await one(
    `select p.*, pr.name as student_name, s.code as student_code, s.total_fee, c.title as course_title
       from payments p join students s on s.profile_id = p.student_id join profiles pr on pr.id = p.student_id
       left join courses c on c.id = p.course_id where p.id = $1`, [req.params.id]);
  if (!p) throw notFound('Receipt not found.');
  if (req.user.role !== 'admin' && req.user.id !== p.student_id) throw forbidden();
  const { paid } = (await q('select coalesce(sum(amount), 0) as paid from payments where student_id = $1 and (paid_at, id) <= ($2, $3)', [p.student_id, p.paid_at, p.id]))[0];
  const pdf = await receiptPdf({
    receiptNo: p.receipt_no, date: p.paid_at, amount: p.amount, method: p.method, reference: p.reference, note: p.note,
    studentName: p.student_name, studentCode: p.student_code, courseTitle: p.course_title, totalFee: p.total_fee, paidToDate: paid,
  });
  res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="${p.receipt_no}.pdf"`, 'Cache-Control': 'private, no-store' });
  res.send(pdf);
}));

export default r;
