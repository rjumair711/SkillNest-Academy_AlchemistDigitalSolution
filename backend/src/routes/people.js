/** Students (registration, batch assignment, fee plan) and instructors. Admin only, except reads via /bootstrap. */
import { Router } from 'express';
import { z } from 'zod';
import { one, q, tx } from '../db.js';
import { ah, badRequest, conflict, notFound, parse } from '../lib/http.js';
import { newId, optionalId } from '../lib/ids.js';
import { adminOnly } from '../middleware/auth.js';
import { invalidateUser } from '../middleware/auth.js';
import { createAuthUser, deleteAuthUser, updateAuthEmail } from '../services/accounts.js';
import { adminIds, logActivity, notify, notifyMany } from '../services/notify.js';
import { defaultPrefs } from '../services/bootstrap.js';

const r = Router();
r.use(['/students', '/instructors'], adminOnly);

const email = z.string().trim().toLowerCase().email();
const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}/);
const money = z.coerce.number().min(0).max(10_000_000);
const password = z.string().min(8).max(72).optional().or(z.literal('').transform(() => undefined));

const newStudent = z.object({
  id: optionalId('s'),
  name: z.string().trim().min(1).max(120),
  email,
  phone: z.string().trim().max(40).default(''),
  address: z.string().trim().max(300).default(''),
  registeredAt: dateStr,
  avatar: z.string().url().optional(),
  courseId: z.string().min(1),
  batchId: z.string().min(1),
  status: z.enum(['active', 'inactive', 'graduated']).default('active'),
  instructorId: z.string().optional().default(''),
  totalFee: money,
  feePlan: z.enum(['full', 'installment']),
  initialPayment: money.default(0),
  method: z.enum(['Card', 'Bank Transfer', 'Cash', 'PayPal']).default('Card'),
  installmentsCount: z.coerce.number().int().min(1).max(24).default(3),
  password,
});

async function emailTaken(c, mail, exceptId) {
  return !!(await one('select 1 from profiles where lower(email) = lower($1) and id <> $2', [mail, exceptId ?? ''], c));
}
async function assertBatchHasRoom(c, batchId, courseId, exceptStudent) {
  const b = await one('select id, name, course_id, capacity, instructor_id, status from batches where id = $1', [batchId], c);
  if (!b) throw notFound('Batch not found.');
  if (courseId && b.course_id !== courseId) throw badRequest('That batch belongs to a different course.');
  const { n } = await one('select count(*)::int as n from enrollments where batch_id = $1 and student_id <> $2', [batchId, exceptStudent ?? ''], c);
  if (n >= b.capacity) throw conflict('This batch is full.');
  return b;
}
export async function nextReceiptNo(c) {
  const { n } = await one(`select nextval('receipt_seq')::int as n`, [], c);
  return `RCPT-${new Date().getFullYear()}-${n}`;
}
const txnRef = () => `TXN${Math.floor(Math.random() * 900000 + 100000)}`;

function addMonths(iso, k) {
  const d = new Date(`${iso.slice(0, 10)}T12:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + k);
  return d.toISOString().slice(0, 10);
}
/** Installment schedule: first payment on registration, the rest monthly. */
function schedule({ feePlan, totalFee, initialPayment, installmentsCount, registeredAt }) {
  const start = registeredAt.slice(0, 10);
  if (feePlan === 'full') return [{ dueDate: start, amount: totalFee }];
  const count = Math.max(2, installmentsCount);
  const first = initialPayment || Math.round(totalFee / count);
  const rest = Math.max(0, totalFee - first);
  const each = Math.floor(rest / (count - 1));
  return [
    { dueDate: start, amount: first },
    ...Array.from({ length: count - 1 }, (_, k) => ({ dueDate: addMonths(start, k + 1), amount: k === count - 2 ? rest - each * (count - 2) : each })),
  ].filter((i) => i.amount > 0);
}

r.post('/students', ah(async (req, res) => {
  const b = parse(newStudent, req.body);
  if (b.initialPayment > b.totalFee) throw badRequest("The initial payment can't exceed the course fee.");
  if (await emailTaken(undefined, b.email)) throw conflict('Another account already uses this email.');
  const { authId, invited } = await createAuthUser({ email: b.email, name: b.name, role: 'student', password: b.password });
  try {
    const out = await tx(async (c) => {
      const batch = await assertBatchHasRoom(c, b.batchId, b.courseId);
      const course = await one('select id, title from courses where id = $1', [b.courseId], c);
      if (!course) throw notFound('Course not found.');
      const { n } = await one(`select coalesce(max(nullif(regexp_replace(code, '\\D', '', 'g'), '')::bigint % 10000), 0)::int + 1 as n from students`, [], c);
      const code = `SN-${String(new Date().getFullYear()).slice(2)}-${String(n).padStart(4, '0')}`;
      await q(`insert into profiles (id, auth_id, role, name, email, phone, avatar_url) values ($1, $2, 'student', $3, $4, $5, $6)`, [b.id, authId, b.name, b.email, b.phone, b.avatar ?? null], c);
      await q(`insert into students (profile_id, code, address, status, registered_at, instructor_id, fee_plan, total_fee)
               values ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [b.id, code, b.address, b.status, `${b.registeredAt.slice(0, 10)}T12:00:00Z`, b.instructorId || batch.instructor_id, b.feePlan, b.totalFee], c);
      await q('insert into user_prefs (profile_id, prefs) values ($1, $2)', [b.id, defaultPrefs()], c);
      await q('insert into enrollments (student_id, course_id, batch_id) values ($1, $2, $3)', [b.id, b.courseId, b.batchId], c);
      for (const i of schedule(b)) await q('insert into installments (id, student_id, due_date, amount) values ($1, $2, $3, $4)', [newId('in'), b.id, i.dueDate, i.amount], c);
      const initial = b.feePlan === 'full' ? b.initialPayment || 0 : b.initialPayment;
      if (initial > 0) {
        await q(`insert into payments (id, receipt_no, student_id, course_id, amount, method, reference, recorded_by) values ($1, $2, $3, $4, $5, $6, $7, $8)`,
          [newId('p'), await nextReceiptNo(c), b.id, b.courseId, initial, b.method, txnRef(), req.user.id], c);
      }
      await logActivity(c, { actorId: b.id, verb: 'enrolled in', target: batch.name, kind: 'enroll' });
      await notifyMany(c, await adminIds(c), { category: 'course', title: 'New student enrolled', body: `${b.name} joined ${course.title}.`, link: `/admin/students/${b.id}` });
      if (batch.instructor_id) await notify(c, batch.instructor_id, { category: 'course', title: 'New student in your batch', body: `${b.name} joined ${batch.name}.`, link: `/instructor/students/${b.id}` });
      await notify(c, b.id, { category: 'course', title: `Welcome to ${course.title}`, body: `You're enrolled in ${batch.name}. Your lessons are unlocked in My Learning.`, link: '/student/learning' });
      return { id: b.id, code };
    });
    res.status(201).json({ ...out, invited });
  } catch (e) {
    await deleteAuthUser(authId);
    throw e;
  }
}));

const studentPatch = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  email: email.optional(),
  phone: z.string().trim().max(40).optional(),
  address: z.string().trim().max(300).optional(),
  status: z.enum(['active', 'inactive', 'graduated']).optional(),
  instructorId: z.string().optional(),
  registeredAt: z.string().optional(),
  totalFee: money.optional(),
  avatar: z.string().url().optional(),
  installments: z.array(z.object({ id: z.string().optional(), dueDate: dateStr, amount: money })).optional(),
  enrollments: z.array(z.object({ courseId: z.string(), batchId: z.string(), enrolledAt: z.string().optional() })).min(1).optional(),
});

r.patch('/students/:id', ah(async (req, res) => {
  const p = parse(studentPatch, req.body);
  const id = req.params.id;
  await tx(async (c) => {
    const cur = await one('select p.id, p.auth_id, p.email, s.total_fee from profiles p join students s on s.profile_id = p.id where p.id = $1 for update', [id], c);
    if (!cur) throw notFound('Student not found.');
    if (p.email && p.email !== cur.email.toLowerCase()) {
      if (await emailTaken(c, p.email, id)) throw conflict('Another account already uses this email.');
      await updateAuthEmail(cur.auth_id, p.email);
    }
    if (p.totalFee !== undefined) {
      const { paid } = await one('select coalesce(sum(amount), 0) as paid from payments where student_id = $1', [id], c);
      if (p.totalFee < paid) throw badRequest(`$${paid} has already been paid, so the fee can't be lower.`);
    }
    await q(`update profiles set name = coalesce($2, name), email = coalesce($3, email), phone = coalesce($4, phone), avatar_url = coalesce($5, avatar_url) where id = $1`,
      [id, p.name ?? null, p.email ?? null, p.phone ?? null, p.avatar ?? null], c);
    await q(`update students set address = coalesce($2, address), status = coalesce($3::student_status, status), instructor_id = coalesce(nullif($4, ''), instructor_id),
               registered_at = coalesce($5::timestamptz, registered_at), total_fee = coalesce($6, total_fee) where profile_id = $1`,
      [id, p.address ?? null, p.status ?? null, p.instructorId ?? null, p.registeredAt ?? null, p.totalFee ?? null], c);
    if (p.installments) {
      await q('delete from installments where student_id = $1', [id], c);
      for (const i of p.installments) await q('insert into installments (id, student_id, due_date, amount) values ($1, $2, $3, $4)', [newId('in'), id, i.dueDate.slice(0, 10), i.amount], c);
    }
    if (p.enrollments) {
      const seen = new Set();
      for (const [k, e] of p.enrollments.entries()) {
        if (seen.has(e.courseId)) throw badRequest('This student is already enrolled in that course.');
        seen.add(e.courseId);
        await assertBatchHasRoom(c, e.batchId, e.courseId, id);
        await q(`insert into enrollments (student_id, course_id, batch_id, enrolled_at, position) values ($1, $2, $3, coalesce($4::timestamptz, now()), $5)
                 on conflict (student_id, course_id) do update set batch_id = excluded.batch_id, position = excluded.position`, [id, e.courseId, e.batchId, e.enrolledAt ?? null, k], c);
      }
      await q('delete from enrollments where student_id = $1 and not (course_id = any($2))', [id, [...seen]], c);
    }
  });
  invalidateUser(id);
  res.json({ ok: true });
}));

r.post('/students/:id/batch', ah(async (req, res) => {
  const { batchId } = parse(z.object({ batchId: z.string() }), req.body);
  const id = req.params.id;
  await tx(async (c) => {
    if (!(await one('select 1 from students where profile_id = $1', [id], c))) throw notFound('Student not found.');
    const b = await assertBatchHasRoom(c, batchId, undefined, id);
    await q(`insert into enrollments (student_id, course_id, batch_id) values ($1, $2, $3)
             on conflict (student_id, course_id) do update set batch_id = excluded.batch_id`, [id, b.course_id, b.id], c);
    if (b.instructor_id) await q('update students set instructor_id = $2 where profile_id = $1', [id, b.instructor_id], c);
    await notify(c, id, { category: 'course', title: 'Batch assignment updated', body: `You've been assigned to ${b.name}.`, link: '/student/learning' });
  });
  res.json({ ok: true });
}));

// ---------------- instructors ----------------
const instructorBody = z.object({
  id: optionalId('i'),
  name: z.string().trim().min(1).max(120),
  email,
  phone: z.string().trim().max(40).default(''),
  specialization: z.string().trim().max(120).default(''),
  bio: z.string().trim().max(2000).default(''),
  status: z.enum(['active', 'on_leave']).default('active'),
  password,
});

r.post('/instructors', ah(async (req, res) => {
  const b = parse(instructorBody, req.body);
  if (await emailTaken(undefined, b.email)) throw conflict('Another account already uses this email.');
  const { authId, invited } = await createAuthUser({ email: b.email, name: b.name, role: 'instructor', password: b.password });
  try {
    await tx(async (c) => {
      await q(`insert into profiles (id, auth_id, role, name, email, phone, title) values ($1, $2, 'instructor', $3, $4, $5, $6)`, [b.id, authId, b.name, b.email, b.phone, b.specialization], c);
      await q('insert into instructors (profile_id, specialization, bio, status) values ($1, $2, $3, $4)', [b.id, b.specialization, b.bio, b.status], c);
      await q('insert into user_prefs (profile_id, prefs) values ($1, $2)', [b.id, defaultPrefs()], c);
    });
  } catch (e) {
    await deleteAuthUser(authId);
    throw e;
  }
  res.status(201).json({ id: b.id, invited });
}));

r.patch('/instructors/:id', ah(async (req, res) => {
  const p = parse(instructorBody.partial().omit({ id: true, password: true }), req.body);
  const id = req.params.id;
  await tx(async (c) => {
    const cur = await one(`select id, auth_id, email from profiles where id = $1 and role = 'instructor'`, [id], c);
    if (!cur) throw notFound('Instructor not found.');
    if (p.email && p.email !== cur.email.toLowerCase()) {
      if (await emailTaken(c, p.email, id)) throw conflict('Another account already uses this email.');
      await updateAuthEmail(cur.auth_id, p.email);
    }
    await q('update profiles set name = coalesce($2, name), email = coalesce($3, email), phone = coalesce($4, phone), title = coalesce($5, title) where id = $1',
      [id, p.name ?? null, p.email ?? null, p.phone ?? null, p.specialization ?? null], c);
    await q('update instructors set specialization = coalesce($2, specialization), bio = coalesce($3, bio), status = coalesce($4::instructor_status, status) where profile_id = $1',
      [id, p.specialization ?? null, p.bio ?? null, p.status ?? null], c);
  });
  invalidateUser(id);
  res.json({ ok: true });
}));

export default r;
