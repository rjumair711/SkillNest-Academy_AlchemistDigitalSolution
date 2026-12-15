/** Unauthenticated endpoints: health check and public certificate verification (/verify/:certificateId). */
import { Router } from 'express';
import { one } from '../db.js';
import { config } from '../config.js';
import { ah, notFound } from '../lib/http.js';

const r = Router();

r.get('/health', ah(async (_req, res) => {
  await one('select 1');
  res.json({ ok: true, service: 'skillnest-api', time: new Date().toISOString() });
}));

r.get('/public/certificates/:id', ah(async (req, res) => {
  const id = String(req.params.id).trim().slice(0, 64);
  const c = await one(
    `select ce.id, ce.issued_at, ce.grade, sp.name as student_name, co.title as course_title, ip.name as instructor_name
       from certificates ce join profiles sp on sp.id = ce.student_id join courses co on co.id = ce.course_id
       left join profiles ip on ip.id = ce.instructor_id
      where upper(ce.id) = upper($1)`, [id]);
  if (!c) throw notFound('No certificate matches that ID.');
  res.set('Cache-Control', 'public, max-age=300');
  res.json({
    id: c.id, studentName: c.student_name, courseTitle: c.course_title, instructorName: c.instructor_name ?? '—',
    academy: config.academyName, issuedAt: c.issued_at, grade: c.grade, verifiedAt: new Date().toISOString(),
  });
}));

export default r;
