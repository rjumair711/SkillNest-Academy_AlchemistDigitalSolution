/** Batch & course announcement feed with unread tracking, plus publishing of scheduled announcements. */
import { Router } from 'express';
import { z } from 'zod';
import { one, q, tx, pool } from '../db.js';
import { ah, badRequest, forbidden, notFound, parse } from '../lib/http.js';
import { optionalId } from '../lib/ids.js';
import { sanitizeHtml } from '../lib/sanitize.js';
import { staffOnly } from '../middleware/auth.js';
import { instructorBatchIds, isAdmin } from '../services/access.js';
import { logActivity, notifyMany } from '../services/notify.js';

const r = Router();

async function recipients(c, a) {
  const instructors = async () => (await q(`select id from profiles where role = 'instructor'`, [], c)).map((x) => x.id);
  if (a.audience === 'instructors') return instructors();
  const students = (await q(
    `select distinct e.student_id from enrollments e join students s on s.profile_id = e.student_id
      where s.status <> 'inactive' and ($1::text is null or e.batch_id = $1) and ($2::text is null or e.course_id = $2)`,
    [a.batch_id ?? null, a.course_id ?? null], c)).map((x) => x.student_id);
  return a.audience === 'everyone' && !a.batch_id && !a.course_id ? [...students, ...(await instructors())] : students;
}

async function announce(c, a) {
  const author = await one('select name from profiles where id = $1', [a.author_id], c);
  const to = (await recipients(c, a)).filter((id) => id !== a.author_id);
  await notifyMany(c, to, {
    category: 'announcement', title: a.title, body: `${author?.name ?? 'SkillNest'} posted a new announcement.`,
    link: (role) => (role === 'student' ? '/student/notifications' : `/${role}/announcements`),
  });
  await logActivity(c, { actorId: a.author_id, verb: 'published an announcement', target: a.title, kind: 'announcement' });
}

r.post('/announcements', staffOnly, ah(async (req, res) => {
  const b = parse(z.object({
    id: optionalId('an'),
    title: z.string().trim().min(1).max(200),
    body: z.string().max(20000).default(''),
    courseId: z.string().optional(),
    batchId: z.string().optional(),
    audience: z.enum(['everyone', 'students', 'instructors']).default('students'),
    category: z.enum(['general', 'live_class', 'reminder', 'update', 'resource']).default('general'),
    link: z.string().url().max(1000).optional(),
    attachments: z.array(z.object({ name: z.string().max(255), size: z.number().min(0), path: z.string().max(500).optional() })).max(10).default([]),
    status: z.enum(['published', 'scheduled', 'draft']).default('published'),
    scheduledFor: z.string().datetime({ offset: true }).optional(),
    pinned: z.boolean().optional(),
  }), req.body);
  if (b.status === 'scheduled' && (!b.scheduledFor || new Date(b.scheduledFor) <= new Date())) throw badRequest('Choose a time in the future.');
  if (b.attachments.some((f) => f.path && !f.path.startsWith(`announcements/${b.id}/`))) throw badRequest('Invalid attachment.');
  if (!isAdmin(req.user)) {
    if (!b.batchId) throw badRequest('Choose one of your batches.');
    if (!(await instructorBatchIds(req.user.id)).includes(b.batchId)) throw forbidden('You can only post to your own batches.');
    b.audience = 'students';
  }
  if (b.batchId) {
    const batch = await one('select course_id from batches where id = $1', [b.batchId]);
    if (!batch) throw notFound('Batch not found.');
    b.courseId = batch.course_id;
  }
  await tx(async (c) => {
    const a = await one(
      `insert into announcements (id, title, body, author_id, course_id, batch_id, audience, category, link, attachments, status, scheduled_for, pinned)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) returning *`,
      [b.id, b.title, sanitizeHtml(b.body), req.user.id, b.courseId ?? null, b.batchId ?? null, b.audience, b.category, b.link ?? null,
        JSON.stringify(b.attachments), b.status, b.status === 'scheduled' ? b.scheduledFor : null, b.pinned ?? false], c);
    if (a.status === 'published') await announce(c, a);
  });
  res.status(201).json({ id: b.id });
}));

r.delete('/announcements/:id', staffOnly, ah(async (req, res) => {
  const a = await one('select author_id from announcements where id = $1', [req.params.id]);
  if (!a) throw notFound('Announcement not found.');
  if (!isAdmin(req.user) && a.author_id !== req.user.id) throw forbidden('You can only delete your own announcements.');
  await q('delete from announcements where id = $1', [req.params.id]);
  res.json({ ok: true });
}));

r.post('/announcements/:id/read', ah(async (req, res) => {
  await q(`insert into announcement_reads (announcement_id, profile_id) select id, $2 from announcements where id = $1 on conflict do nothing`, [req.params.id, req.user.id]);
  res.json({ ok: true });
}));

/** Publish scheduled announcements whose time has come. Safe with several API instances (row locks). */
export async function publishDueAnnouncements() {
  const client = await pool.connect();
  try {
    await client.query('begin');
    const due = (await client.query(
      `select * from announcements where status = 'scheduled' and scheduled_for <= now() for update skip locked`)).rows;
    for (const a of due) {
      await client.query(`update announcements set status = 'published', created_at = now() where id = $1`, [a.id]);
      await announce(client, a);
    }
    await client.query('commit');
    if (due.length) console.log(`[scheduler] published ${due.length} announcement(s)`);
  } catch (e) {
    await client.query('rollback').catch(() => {});
    console.error('[scheduler]', e.message);
  } finally {
    client.release();
  }
}

export default r;
