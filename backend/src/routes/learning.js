/** Student learning: lesson completion, resume position, private notes, lesson discussions, certificates. */
import { Router } from 'express';
import { z } from 'zod';
import { one, q, tx } from '../db.js';
import { ah, badRequest, forbidden, notFound, parse } from '../lib/http.js';
import { optionalId } from '../lib/ids.js';
import { requireRole } from '../middleware/auth.js';
import { canViewCourse, canViewStudent } from '../services/access.js';
import { certificateEligibility, courseProgress, maybeIssueCertificate } from '../services/certificates.js';
import { logActivity } from '../services/notify.js';
import { certificatePdf } from '../services/pdf.js';

const r = Router();
const studentOnly = requireRole('student');

/** The lesson must be published, in a visible module, in a published course the student is enrolled in. */
async function unlockedLesson(studentId, courseId, lessonId) {
  const l = await one(
    `select l.id, l.title from lessons l join modules m on m.id = l.module_id join courses c on c.id = l.course_id
       join enrollments e on e.course_id = c.id and e.student_id = $1
      where l.id = $2 and l.course_id = $3 and l.status = 'published' and m.visible and c.status <> 'draft'`, [studentId, lessonId, courseId]);
  if (!l) throw notFound('This lesson is not available.');
  return l;
}

r.put('/learning/:courseId/lessons/:lessonId', studentOnly, ah(async (req, res) => {
  const { done } = parse(z.object({ done: z.boolean() }), req.body);
  const me = req.user.id;
  const { courseId, lessonId } = req.params;
  const lesson = await unlockedLesson(me, courseId, lessonId);
  const out = await tx(async (c) => {
    if (done) {
      const ins = await q('insert into lesson_progress (student_id, lesson_id, course_id) values ($1, $2, $3) on conflict do nothing returning lesson_id', [me, lessonId, courseId], c);
      if (ins.length) await logActivity(c, { actorId: me, verb: 'completed lesson', target: lesson.title, kind: 'lesson' });
    } else {
      await q('delete from lesson_progress where student_id = $1 and lesson_id = $2', [me, lessonId], c);
    }
    await q('update students set last_active_at = now() where profile_id = $1', [me], c);
    const cert = done ? await maybeIssueCertificate(c, me, courseId) : null;
    return { progress: await courseProgress(c, me, courseId), certificateId: cert?.id };
  });
  res.json(out);
}));

r.put('/learning/:courseId/resume', studentOnly, ah(async (req, res) => {
  const { lessonId, position } = parse(z.object({ lessonId: z.string(), position: z.coerce.number().int().min(0).max(86400) }), req.body);
  await unlockedLesson(req.user.id, req.params.courseId, lessonId);
  await q(`insert into course_resume (student_id, course_id, lesson_id, position, updated_at) values ($1, $2, $3, $4, now())
           on conflict (student_id, course_id) do update set lesson_id = excluded.lesson_id, position = excluded.position, updated_at = now()`,
    [req.user.id, req.params.courseId, lessonId, position]);
  await q('update students set last_active_at = now() where profile_id = $1', [req.user.id]);
  res.json({ ok: true });
}));

r.put('/learning/notes/:lessonId', studentOnly, ah(async (req, res) => {
  const { text } = parse(z.object({ text: z.string().max(20000) }), req.body);
  const l = await one('select course_id from lessons where id = $1', [req.params.lessonId]);
  if (!l || !(await canViewCourse(req.user, l.course_id))) throw notFound('Lesson not found.');
  await q(`insert into lesson_notes (student_id, lesson_id, body, updated_at) values ($1, $2, $3, now())
           on conflict (student_id, lesson_id) do update set body = excluded.body, updated_at = now()`, [req.user.id, req.params.lessonId, text]);
  res.json({ ok: true });
}));

r.post('/discussions', ah(async (req, res) => {
  const b = parse(z.object({ id: optionalId('d'), lessonId: z.string(), text: z.string().trim().min(1).max(5000) }), req.body);
  const l = await one('select course_id from lessons where id = $1', [b.lessonId]);
  if (!l || !(await canViewCourse(req.user, l.course_id))) throw notFound('Lesson not found.');
  await q('insert into discussions (id, lesson_id, author_id, body) values ($1, $2, $3, $4)', [b.id, b.lessonId, req.user.id, b.text]);
  res.status(201).json({ id: b.id });
}));

// ---------------- certificates ----------------
r.get('/certificates/eligibility/:courseId', studentOnly, ah(async (req, res) => {
  const el = await certificateEligibility(undefined, req.user.id, req.params.courseId);
  res.json(el);
}));

r.get('/certificates/:id/pdf', ah(async (req, res) => {
  const cert = await one(
    `select ce.*, sp.name as student_name, co.title as course_title, co.duration_weeks, ip.name as instructor_name
       from certificates ce join profiles sp on sp.id = ce.student_id join courses co on co.id = ce.course_id
       left join profiles ip on ip.id = ce.instructor_id where ce.id = $1`, [req.params.id]);
  if (!cert) throw notFound('Certificate not found.');
  if (!(await canViewStudent(req.user, cert.student_id))) throw forbidden();
  const director = await one(`select name, title from profiles where role = 'admin' order by created_at, id limit 1`);
  const pdf = await certificatePdf({
    id: cert.id, studentName: cert.student_name, courseTitle: cert.course_title, durationWeeks: cert.duration_weeks, grade: cert.grade,
    issuedAt: cert.issued_at, instructorName: cert.instructor_name, directorName: director?.name, directorTitle: director?.title,
  });
  res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="SkillNest-Certificate-${cert.id}.pdf"`, 'Cache-Control': 'private, no-store' });
  res.send(pdf);
}));

export default r;
