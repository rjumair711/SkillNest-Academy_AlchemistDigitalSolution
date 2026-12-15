/** Assignment workflow: instructors post with deadlines, students submit files/links, instructors grade with feedback. */
import { Router } from 'express';
import { z } from 'zod';
import { one, q, tx } from '../db.js';
import { ah, badRequest, conflict, forbidden, notFound, parse } from '../lib/http.js';
import { newId, optionalId } from '../lib/ids.js';
import { requireRole, staffOnly } from '../middleware/auth.js';
import { assertBatchManager, isAdmin } from '../services/access.js';
import { logActivity, notify, notifyMany } from '../services/notify.js';
import { maybeIssueCertificate } from '../services/certificates.js';

const r = Router();

const file = z.object({ name: z.string().min(1).max(255), size: z.coerce.number().min(0), path: z.string().max(500).optional() });
const assignmentBody = z.object({
  id: optionalId('a'),
  title: z.string().trim().min(1).max(200),
  description: z.string().max(5000).default(''),
  instructions: z.string().max(10000).default(''),
  courseId: z.string(),
  moduleId: z.string().optional().default(''),
  batchId: z.string(),
  deadline: z.string().datetime({ offset: true }),
  maxMarks: z.coerce.number().int().min(1).max(1000),
  fileTypes: z.array(z.string().max(20)).max(20).default([]),
  resources: z.array(file.extend({ id: z.string().optional(), type: z.enum(['pdf', 'pptx', 'docx', 'zip', 'link']).default('link') })).max(20).default([]),
  status: z.enum(['active', 'closed', 'draft']).default('active'),
});

async function saveResources(c, assignmentId, resources) {
  if (resources.some((x) => x.path && !x.path.startsWith(`assignments/${assignmentId}/`))) throw badRequest('Invalid resource file.');
  await q('delete from resources where assignment_id = $1', [assignmentId], c);
  for (const [i, x] of resources.entries()) {
    await q('insert into resources (id, assignment_id, name, type, size_bytes, storage_path, position) values ($1, $2, $3, $4, $5, $6, $7)',
      [newId('r'), assignmentId, x.name, x.type, x.size, x.path ?? null, i], c);
  }
}
const deadlineLabel = (iso) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
const rosterOf = async (c, batchId) => (await q(`select e.student_id from enrollments e join students s on s.profile_id = e.student_id where e.batch_id = $1 and s.status = 'active'`, [batchId], c)).map((x) => x.student_id);

r.post('/assignments', staffOnly, ah(async (req, res) => {
  const b = parse(assignmentBody, req.body);
  const batch = await assertBatchManager(req.user, b.batchId);
  if (batch.course_id !== b.courseId) throw badRequest('That batch belongs to a different course.');
  if (b.moduleId && !(await one('select 1 from modules where id = $1 and course_id = $2', [b.moduleId, b.courseId]))) throw badRequest('That module is not part of the course.');
  await tx(async (c) => {
    await q(`insert into assignments (id, title, description, instructions, course_id, module_id, batch_id, deadline, max_marks, file_types, status, created_by)
             values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
      [b.id, b.title, b.description, b.instructions, b.courseId, b.moduleId || null, b.batchId, b.deadline, b.maxMarks, b.fileTypes, b.status, req.user.id], c);
    await saveResources(c, b.id, b.resources);
    if (b.status === 'active') {
      await notifyMany(c, await rosterOf(c, b.batchId), { category: 'deadline', title: 'New assignment posted', body: `${b.title} — due ${deadlineLabel(b.deadline)}.`, link: `/student/assignments/${b.id}` });
    }
  });
  res.status(201).json({ id: b.id });
}));

r.patch('/assignments/:id', staffOnly, ah(async (req, res) => {
  const p = parse(assignmentBody.partial().omit({ id: true }), req.body);
  const a = await one('select * from assignments where id = $1', [req.params.id]);
  if (!a) throw notFound('Assignment not found.');
  await assertBatchManager(req.user, a.batch_id);
  if (p.batchId && p.batchId !== a.batch_id) await assertBatchManager(req.user, p.batchId);
  const map = { title: 'title', description: 'description', instructions: 'instructions', courseId: 'course_id', moduleId: 'module_id', batchId: 'batch_id', deadline: 'deadline', maxMarks: 'max_marks', fileTypes: 'file_types', status: 'status' };
  const sets = [];
  const vals = [a.id];
  for (const [k, col] of Object.entries(map)) if (p[k] !== undefined) { vals.push(k === 'moduleId' ? p[k] || null : p[k]); sets.push(`${col} = $${vals.length}`); }
  await tx(async (c) => {
    if (sets.length) await q(`update assignments set ${sets.join(', ')} where id = $1`, vals, c);
    if (p.resources) await saveResources(c, a.id, p.resources);
    if (p.status === 'active' && a.status === 'draft') {
      await notifyMany(c, await rosterOf(c, p.batchId ?? a.batch_id), { category: 'deadline', title: 'New assignment posted', body: `${p.title ?? a.title} — due ${deadlineLabel(p.deadline ?? a.deadline)}.`, link: `/student/assignments/${a.id}` });
    } else if (p.deadline && new Date(p.deadline).getTime() !== new Date(a.deadline).getTime() && a.status === 'active') {
      await notifyMany(c, await rosterOf(c, a.batch_id), { category: 'deadline', title: 'Deadline changed', body: `${p.title ?? a.title} is now due ${deadlineLabel(p.deadline)}.`, link: `/student/assignments/${a.id}` });
    }
  });
  res.json({ ok: true });
}));

// ---------------- submissions ----------------
r.post('/assignments/:id/submissions', requireRole('student'), ah(async (req, res) => {
  const b = parse(z.object({
    id: optionalId('sub'),
    files: z.array(file).max(10).default([]),
    githubUrl: z.string().url().max(500).optional(),
    projectUrl: z.string().url().max(500).optional(),
    comments: z.string().max(3000).optional(),
  }), req.body);
  const me = req.user.id;
  if (!b.files.length && !b.githubUrl) throw badRequest('Add a file or a GitHub link.');
  if (b.files.some((f) => !f.path || !f.path.startsWith(`submissions/${me}/`))) throw badRequest('Upload your files before submitting.');
  const a = await one(`select a.* from assignments a join enrollments e on e.batch_id = a.batch_id and e.student_id = $2 where a.id = $1`, [req.params.id, me]);
  if (!a || a.status === 'draft') throw notFound('Assignment not found.');
  if (a.status === 'closed') throw badRequest('This assignment is closed for submissions.');
  const prev = await one('select status from submissions where assignment_id = $1 and student_id = $2', [a.id, me]);
  if (prev?.status === 'graded') throw conflict('This submission has already been graded.');
  const late = new Date(a.deadline) < new Date();
  await tx(async (c) => {
    await q(`insert into submissions (id, assignment_id, student_id, files, github_url, project_url, comments, status, late)
             values ($1, $2, $3, $4, $5, $6, $7, $8, $9)
             on conflict (assignment_id, student_id) do update set files = excluded.files, github_url = excluded.github_url, project_url = excluded.project_url,
               comments = excluded.comments, status = excluded.status, late = excluded.late, submitted_at = now()`,
      [b.id, a.id, me, JSON.stringify(b.files), b.githubUrl ?? null, b.projectUrl ?? null, b.comments ?? null, late ? 'late' : 'submitted', late], c);
    const batch = await one('select instructor_id from batches where id = $1', [a.batch_id], c);
    if (batch?.instructor_id) await notify(c, batch.instructor_id, { category: 'course', title: 'New submission', body: `${req.user.name} submitted ${a.title}.`, link: `/instructor/assignments/${a.id}` });
    await logActivity(c, { actorId: me, verb: 'submitted', target: a.title, kind: 'submission' });
    await q('update students set last_active_at = now() where profile_id = $1', [me], c);
  });
  res.status(201).json({ ok: true, late });
}));

async function submissionForStaff(user, id) {
  const s = await one('select s.*, a.batch_id, a.max_marks, a.title, a.course_id from submissions s join assignments a on a.id = s.assignment_id where s.id = $1', [id]);
  if (!s) throw notFound('Submission not found.');
  await assertBatchManager(user, s.batch_id);
  return s;
}

r.patch('/submissions/:id/status', staffOnly, ah(async (req, res) => {
  const { status } = parse(z.object({ status: z.enum(['submitted', 'under_review', 'late']) }), req.body);
  const s = await submissionForStaff(req.user, req.params.id);
  if (s.status === 'graded' && !isAdmin(req.user)) throw forbidden('This submission is already graded.');
  await q('update submissions set status = $2 where id = $1', [s.id, status]);
  res.json({ ok: true });
}));

r.post('/submissions/:id/grade', staffOnly, ah(async (req, res) => {
  const { marks, feedback } = parse(z.object({ marks: z.coerce.number().min(0), feedback: z.string().max(5000).default('') }), req.body);
  const s = await submissionForStaff(req.user, req.params.id);
  if (marks > s.max_marks) throw badRequest(`Marks can't exceed ${s.max_marks}.`);
  const cert = await tx(async (c) => {
    await q(`update submissions set marks = $2, feedback = $3, status = 'graded', graded_at = now(), graded_by = $4 where id = $1`, [s.id, marks, feedback, req.user.id], c);
    await notify(c, s.student_id, { category: 'course', title: 'Your assignment was graded', body: `${s.title} — ${marks}/${s.max_marks}.`, link: `/student/assignments/${s.assignment_id}` });
    await logActivity(c, { actorId: req.user.id, verb: 'graded', target: s.title, kind: 'submission' });
    return maybeIssueCertificate(c, s.student_id, s.course_id);
  });
  res.json({ ok: true, certificateId: cert?.id });
}));

export default r;
