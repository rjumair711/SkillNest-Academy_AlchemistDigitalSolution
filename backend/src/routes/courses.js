/** Course & curriculum builder: courses, modules, lessons (video + study materials), ordering. Admins and course instructors. */
import { Router } from 'express';
import { z } from 'zod';
import { one, q, tx } from '../db.js';
import { ah, badRequest, forbidden, parse } from '../lib/http.js';
import { idSchema, newId, optionalId } from '../lib/ids.js';
import { staffOnly } from '../middleware/auth.js';
import { assertCourseEditor, courseOfLesson, courseOfModule, isAdmin } from '../services/access.js';
import { logActivity, notifyMany } from '../services/notify.js';

const r = Router();
r.use(['/courses', '/modules', '/lessons'], staffOnly);

const themes = ['indigo', 'teal', 'amber', 'rose', 'sky', 'violet', 'emerald'];
const courseBody = z.object({
  id: optionalId('c'),
  firstModuleId: optionalId('m'),
  title: z.string().trim().min(1).max(160),
  description: z.string().trim().max(5000).default(''),
  category: z.string().trim().max(80).default(''),
  theme: z.enum(themes).default('indigo'),
  instructorId: z.string().optional(),
  durationWeeks: z.coerce.number().int().min(1).max(260),
  fee: z.coerce.number().min(0).max(1_000_000),
  status: z.enum(['draft', 'published', 'archived']).default('draft'),
  visibility: z.enum(['public', 'private']).default('private'),
  level: z.enum(['Beginner', 'Intermediate', 'Advanced']).default('Beginner'),
  objectives: z.array(z.string().trim().max(300)).max(30).default([]),
  requirements: z.array(z.string().trim().max(300)).max(30).default([]),
  thumbnail: z.string().url().optional().nullable(),
});

const enrolledStudents = async (c, courseId) => (await q('select student_id from enrollments where course_id = $1', [courseId], c)).map((x) => x.student_id);

r.post('/courses', ah(async (req, res) => {
  const b = parse(courseBody, req.body);
  const instructorId = isAdmin(req.user) ? b.instructorId || null : req.user.id;
  await tx(async (c) => {
    await q(`insert into courses (id, title, description, category, theme, thumbnail_url, instructor_id, duration_weeks, fee, status, visibility, level, objectives, requirements)
             values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
      [b.id, b.title, b.description, b.category, b.theme, b.thumbnail ?? null, instructorId, b.durationWeeks, b.fee, b.status, b.visibility, b.level, b.objectives, b.requirements], c);
    await q(`insert into modules (id, course_id, title, description, position) values ($1, $2, 'Getting Started', 'Welcome and course orientation.', 0)`, [b.firstModuleId, b.id], c);
    await logActivity(c, { actorId: req.user.id, verb: 'created course', target: b.title, kind: 'course' });
  });
  res.status(201).json({ id: b.id });
}));

r.patch('/courses/:id', ah(async (req, res) => {
  const p = parse(courseBody.partial().omit({ id: true, firstModuleId: true }), req.body);
  const course = await assertCourseEditor(req.user, req.params.id);
  if (p.instructorId !== undefined && !isAdmin(req.user) && p.instructorId !== req.user.id) throw forbidden('Only an admin can reassign a course.');
  const map = { title: 'title', description: 'description', category: 'category', theme: 'theme', thumbnail: 'thumbnail_url', instructorId: 'instructor_id', durationWeeks: 'duration_weeks', fee: 'fee', status: 'status', visibility: 'visibility', level: 'level', objectives: 'objectives', requirements: 'requirements' };
  const sets = [];
  const vals = [req.params.id];
  for (const [k, col] of Object.entries(map)) {
    if (p[k] === undefined) continue;
    vals.push(k === 'instructorId' ? p[k] || null : p[k]);
    sets.push(`${col} = $${vals.length}`);
  }
  if (sets.length) {
    await tx(async (c) => {
      await q(`update courses set ${sets.join(', ')} where id = $1`, vals, c);
      if (p.status === 'published' && course.status !== 'published') {
        await notifyMany(c, await enrolledStudents(c, course.id), { category: 'course', title: 'Course published', body: `${p.title ?? course.title} is now open in My Learning.`, link: '/student/learning' });
        await logActivity(c, { actorId: req.user.id, verb: 'published course', target: p.title ?? course.title, kind: 'course' });
      }
    });
  }
  res.json({ ok: true });
}));

// ---------------- modules ----------------
r.post('/courses/:id/modules', ah(async (req, res) => {
  const b = parse(z.object({ id: optionalId('m'), title: z.string().trim().max(200).optional() }), req.body);
  await assertCourseEditor(req.user, req.params.id);
  const { n } = await one('select count(*)::int as n from modules where course_id = $1', [req.params.id]);
  await q('insert into modules (id, course_id, title, position) values ($1, $2, $3, $4)', [b.id, req.params.id, b.title || `Module ${n + 1}: Untitled`, n]);
  res.status(201).json({ id: b.id });
}));

r.patch('/modules/:id', ah(async (req, res) => {
  const p = parse(z.object({ title: z.string().trim().min(1).max(200).optional(), description: z.string().max(3000).optional(), visible: z.boolean().optional() }), req.body);
  const m = await courseOfModule(req.params.id);
  const course = await assertCourseEditor(req.user, m.course_id);
  const before = await one('select visible, title from modules where id = $1', [m.id]);
  await tx(async (c) => {
    await q('update modules set title = coalesce($2, title), description = coalesce($3, description), visible = coalesce($4, visible) where id = $1', [m.id, p.title ?? null, p.description ?? null, p.visible ?? null], c);
    if (p.visible && !before.visible && course.status === 'published') {
      await notifyMany(c, await enrolledStudents(c, course.id), { category: 'course', title: 'New module unlocked', body: `${p.title ?? before.title} is now available in ${course.title}.`, link: '/student/learning' });
    }
  });
  res.json({ ok: true });
}));

r.delete('/modules/:id', ah(async (req, res) => {
  const m = await courseOfModule(req.params.id);
  await assertCourseEditor(req.user, m.course_id);
  await q('delete from modules where id = $1', [m.id]);
  res.json({ ok: true });
}));

/** Persist the full curriculum order: modules in order, each with its lessons in order (lessons may move between modules). */
r.put('/courses/:id/order', ah(async (req, res) => {
  const b = parse(z.object({ modules: z.array(z.object({ id: z.string(), lessonIds: z.array(z.string()) })) }), req.body);
  await assertCourseEditor(req.user, req.params.id);
  await tx(async (c) => {
    const mods = new Set((await q('select id from modules where course_id = $1', [req.params.id], c)).map((x) => x.id));
    const lessons = new Set((await q('select id from lessons where course_id = $1', [req.params.id], c)).map((x) => x.id));
    for (const [i, m] of b.modules.entries()) {
      if (!mods.has(m.id)) throw badRequest('A module does not belong to this course.');
      await q('update modules set position = $2 where id = $1', [m.id, i], c);
      for (const [j, l] of m.lessonIds.entries()) {
        if (!lessons.has(l)) throw badRequest('A lesson does not belong to this course.');
        await q('update lessons set module_id = $2, position = $3 where id = $1', [l, m.id, j], c);
      }
    }
  });
  res.json({ ok: true });
}));

// ---------------- lessons ----------------
r.post('/modules/:id/lessons', ah(async (req, res) => {
  const b = parse(z.object({ id: optionalId('l'), title: z.string().trim().max(200).optional() }), req.body);
  const m = await courseOfModule(req.params.id);
  await assertCourseEditor(req.user, m.course_id);
  const { n } = await one('select count(*)::int as n from lessons where module_id = $1', [m.id]);
  await q(`insert into lessons (id, module_id, course_id, title, position) values ($1, $2, $3, $4, $5)`, [b.id, m.id, m.course_id, b.title || 'Untitled lesson', n]);
  res.status(201).json({ id: b.id });
}));

const resource = z.object({
  id: idSchema.optional(),
  name: z.string().min(1).max(255),
  type: z.enum(['pdf', 'pptx', 'docx', 'zip', 'link']).default('link'),
  size: z.coerce.number().min(0).default(0),
  path: z.string().max(500).optional(),
});
const videoUrl = z.string().max(2000).refine((v) => /^https?:\/\//i.test(v) || /^storage:lessons\//.test(v), 'Use an https:// link or upload a file').optional().nullable();

r.patch('/lessons/:id', ah(async (req, res) => {
  const p = parse(z.object({
    title: z.string().trim().min(1).max(200).optional(),
    description: z.string().max(5000).optional(),
    duration: z.coerce.number().int().min(0).max(86400).optional(),
    videoName: z.string().max(255).optional().nullable(),
    videoUrl,
    status: z.enum(['draft', 'published']).optional(),
    preview: z.boolean().optional(),
    resources: z.array(resource).max(50).optional(),
  }), req.body);
  const l = await courseOfLesson(req.params.id);
  const course = await assertCourseEditor(req.user, l.course_id);
  if (p.videoUrl?.startsWith('storage:') && !p.videoUrl.startsWith(`storage:lessons/${l.course_id}/`)) throw badRequest('That video belongs to another course.');
  const before = await one('select status from lessons where id = $1', [l.id]);
  await tx(async (c) => {
    await q(`update lessons set title = coalesce($2, title), description = coalesce($3, description), duration_sec = coalesce($4, duration_sec),
               video_name = case when $5::boolean then $6 else video_name end, video_url = case when $7::boolean then $8 else video_url end,
               status = coalesce($9::lesson_status, status), preview = coalesce($10, preview) where id = $1`,
      [l.id, p.title ?? null, p.description ?? null, p.duration ?? null, 'videoName' in p, p.videoName ?? null, 'videoUrl' in p, p.videoUrl ?? null, p.status ?? null, p.preview ?? null], c);
    if (p.resources) {
      const keep = p.resources.map((x) => x.id).filter(Boolean);
      await q('delete from resources where lesson_id = $1 and not (id = any($2))', [l.id, keep], c);
      for (const [i, x] of p.resources.entries()) {
        if (x.path && !x.path.startsWith(`lessons/${l.course_id}/`)) throw badRequest('A file belongs to another course.');
        await q(`insert into resources (id, lesson_id, name, type, size_bytes, storage_path, position) values ($1, $2, $3, $4, $5, $6, $7)
                 on conflict (id) do update set name = excluded.name, type = excluded.type, size_bytes = excluded.size_bytes, storage_path = coalesce(excluded.storage_path, resources.storage_path), position = excluded.position
                 where resources.lesson_id = excluded.lesson_id`,
          [x.id ?? newId('r'), l.id, x.name, x.type, x.size, x.path ?? null, i], c);
      }
    }
    if (p.status === 'published' && before.status !== 'published' && course.status === 'published') {
      await notifyMany(c, await enrolledStudents(c, course.id), { category: 'course', title: 'New lesson available', body: `${p.title ?? l.title} was added to ${course.title}.`, link: `/student/learn/${course.id}/${l.id}` });
    }
  });
  res.json({ ok: true });
}));

r.delete('/lessons/:id', ah(async (req, res) => {
  const l = await courseOfLesson(req.params.id);
  await assertCourseEditor(req.user, l.course_id);
  await q('delete from lessons where id = $1', [l.id]);
  res.json({ ok: true });
}));

export default r;
