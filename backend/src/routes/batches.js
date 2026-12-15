/** Batches (admin) and attendance (admin or the batch's instructor). */
import { Router } from 'express';
import { z } from 'zod';
import { q, tx } from '../db.js';
import { ah, badRequest, notFound, parse } from '../lib/http.js';
import { optionalId } from '../lib/ids.js';
import { adminOnly, staffOnly } from '../middleware/auth.js';
import { assertBatchManager } from '../services/access.js';
import { logActivity, notify } from '../services/notify.js';

const r = Router();
r.use('/batches', staffOnly);

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');
const batchBody = z.object({
  id: optionalId('b'),
  name: z.string().trim().min(1).max(160),
  courseId: z.string().min(1),
  instructorId: z.string().min(1),
  startDate: date,
  endDate: date,
  days: z.array(z.enum(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'])).max(7).default([]),
  time: z.string().max(60).default(''),
  capacity: z.coerce.number().int().min(1).max(1000),
  description: z.string().max(3000).default(''),
  status: z.enum(['upcoming', 'active', 'completed']).default('upcoming'),
  room: z.string().max(120).default(''),
});

r.post('/batches', adminOnly, ah(async (req, res) => {
  const b = parse(batchBody, req.body);
  if (b.endDate < b.startDate) throw badRequest('The end date must be after the start date.');
  await tx(async (c) => {
    await q(`insert into batches (id, name, course_id, instructor_id, start_date, end_date, days, time, capacity, description, status, room)
             values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
      [b.id, b.name, b.courseId, b.instructorId, b.startDate, b.endDate, b.days, b.time, b.capacity, b.description, b.status, b.room], c);
    await logActivity(c, { actorId: req.user.id, verb: 'created batch', target: b.name, kind: 'batch' });
    await notify(c, b.instructorId, { category: 'course', title: 'New batch assigned', body: `You've been assigned to ${b.name}.`, link: `/instructor/batches/${b.id}` });
  });
  res.status(201).json({ id: b.id });
}));

r.patch('/batches/:id', adminOnly, ah(async (req, res) => {
  const p = parse(batchBody.partial().omit({ id: true }), req.body);
  const map = { name: 'name', courseId: 'course_id', instructorId: 'instructor_id', startDate: 'start_date', endDate: 'end_date', days: 'days', time: 'time', capacity: 'capacity', description: 'description', status: 'status', room: 'room' };
  const sets = [];
  const vals = [req.params.id];
  for (const [k, col] of Object.entries(map)) if (p[k] !== undefined) { vals.push(p[k]); sets.push(`${col} = $${vals.length}`); }
  if (!sets.length) return res.json({ ok: true });
  const rows = await q(`update batches set ${sets.join(', ')} where id = $1 returning id`, vals);
  if (!rows.length) throw notFound('Batch not found.');
  res.json({ ok: true });
}));

/** Save one class session's attendance (replaces that day's register). */
r.put('/batches/:id/attendance/:date', ah(async (req, res) => {
  const day = parse(date, req.params.date);
  const { marks } = parse(z.object({ marks: z.record(z.enum(['present', 'absent', 'late'])) }), req.body);
  const batch = await assertBatchManager(req.user, req.params.id);
  const roster = new Set((await q('select student_id from enrollments where batch_id = $1', [batch.id])).map((x) => x.student_id));
  const entries = Object.entries(marks);
  if (entries.some(([sid]) => !roster.has(sid))) throw badRequest('Attendance includes a student who is not in this batch.');
  await tx(async (c) => {
    await q('delete from attendance where batch_id = $1 and session_on = $2', [batch.id, day], c);
    for (const [sid, mark] of entries) {
      await q('insert into attendance (batch_id, session_on, student_id, mark, marked_by) values ($1, $2, $3, $4, $5)', [batch.id, day, sid, mark, req.user.id], c);
    }
  });
  res.json({ ok: true, saved: entries.length });
}));

export default r;
