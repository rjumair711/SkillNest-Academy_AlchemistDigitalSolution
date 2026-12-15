/**
 * Course completion and certificate issuing.
 * A certificate is issued automatically when a student has completed every published lesson of a course
 * AND every assignment for their batch of that course is graded at or above CERT_PASS_PERCENT.
 */
import { randomBytes } from 'node:crypto';
import { one, q } from '../db.js';
import { config } from '../config.js';
import { notify, logActivity } from './notify.js';

export async function courseProgress(c, studentId, courseId) {
  const r = await one(
    `select count(l.id)::int as total, count(lp.lesson_id)::int as done
       from lessons l
       join modules m on m.id = l.module_id and m.visible
       left join lesson_progress lp on lp.lesson_id = l.id and lp.student_id = $1
      where l.course_id = $2 and l.status = 'published'`, [studentId, courseId], c);
  const percent = r.total ? Math.round((r.done / r.total) * 100) : 0;
  return { done: r.done, total: r.total, percent };
}

/** Assignment results for the student's batch of a course. */
export async function assignmentResults(c, studentId, courseId) {
  return q(
    `select a.id, a.title, a.max_marks, s.status, s.marks
       from enrollments e
       join assignments a on a.batch_id = e.batch_id and a.course_id = e.course_id and a.status <> 'draft'
       left join submissions s on s.assignment_id = a.id and s.student_id = e.student_id
      where e.student_id = $1 and e.course_id = $2`, [studentId, courseId], c);
}

export async function certificateEligibility(c, studentId, courseId) {
  const progress = await courseProgress(c, studentId, courseId);
  const results = await assignmentResults(c, studentId, courseId);
  const pending = results.filter((r) => r.status !== 'graded');
  const failed = results.filter((r) => r.status === 'graded' && (Number(r.marks) / r.max_marks) * 100 < config.certPassPercent);
  const eligible = progress.total > 0 && progress.done >= progress.total && !pending.length && !failed.length;
  const avg = results.length ? results.reduce((t, r) => t + (Number(r.marks ?? 0) / r.max_marks) * 100, 0) / results.length : null;
  const grade = avg === null ? 'Pass' : avg >= 85 ? 'Distinction' : avg >= 70 ? 'Merit' : 'Pass';
  return { eligible, progress, pending: pending.length, failed: failed.length, grade };
}

const courseCode = (courseId) => courseId.replace(/^c-/, '').replace(/[^a-z0-9]/gi, '').slice(0, 4).toUpperCase() || 'CRS';
const suffix = () => randomBytes(4).toString('hex').slice(0, 4).toUpperCase();

/** Issue the certificate if the student now qualifies. Returns the new certificate, or null. */
export async function maybeIssueCertificate(c, studentId, courseId) {
  const existing = await one('select id from certificates where student_id = $1 and course_id = $2', [studentId, courseId], c);
  if (existing) return null;
  const el = await certificateEligibility(c, studentId, courseId);
  if (!el.eligible) return null;
  const course = await one(
    `select c.title, coalesce(b.instructor_id, c.instructor_id) as instructor_id
       from courses c left join enrollments e on e.course_id = c.id and e.student_id = $1
       left join batches b on b.id = e.batch_id where c.id = $2`, [studentId, courseId], c);
  const id = `SN-CERT-${courseCode(courseId)}-${suffix()}`;
  const cert = await one(
    `insert into certificates (id, student_id, course_id, instructor_id, grade) values ($1, $2, $3, $4, $5)
     on conflict (student_id, course_id) do nothing returning *`, [id, studentId, courseId, course.instructor_id, el.grade], c);
  if (!cert) return null;
  await notify(c, studentId, { category: 'achievement', title: 'Certificate issued 🎉', body: `You completed ${course.title}. Your certificate is ready to download.`, link: '/student/certificates' });
  await logActivity(c, { actorId: studentId, verb: 'earned a certificate for', target: course.title, kind: 'certificate' });
  return cert;
}
