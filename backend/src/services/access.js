/**
 * Authorization rules shared by every route. The UI hides what a role can't do,
 * but these checks are what actually enforce it.
 */
import { one, q, pool } from '../db.js';
import { forbidden, notFound } from '../lib/http.js';

export const isAdmin = (u) => u.role === 'admin';

export async function instructorBatchIds(instructorId, c = pool) {
  return (await q('select id from batches where instructor_id = $1', [instructorId], c)).map((r) => r.id);
}
export async function instructorCourseIds(instructorId, c = pool) {
  return (await q(`select id from courses where instructor_id = $1
                   union select course_id from batches where instructor_id = $1`, [instructorId], c)).map((r) => r.id);
}
export async function studentEnrollments(studentId, c = pool) {
  return q('select course_id, batch_id from enrollments where student_id = $1', [studentId], c);
}

/** Admins manage every course; instructors manage the courses they own. */
export async function assertCourseEditor(user, courseId, c = pool) {
  const course = await one('select id, instructor_id, title, status from courses where id = $1', [courseId], c);
  if (!course) throw notFound('Course not found.');
  if (!isAdmin(user) && course.instructor_id !== user.id) throw forbidden('Only the course instructor or an admin can change this course.');
  return course;
}
export async function courseOfModule(moduleId, c = pool) {
  const m = await one('select id, course_id from modules where id = $1', [moduleId], c);
  if (!m) throw notFound('Module not found.');
  return m;
}
export async function courseOfLesson(lessonId, c = pool) {
  const l = await one('select id, course_id, module_id, title from lessons where id = $1', [lessonId], c);
  if (!l) throw notFound('Lesson not found.');
  return l;
}

/** Admins manage every batch; instructors manage their own batches. */
export async function assertBatchManager(user, batchId, c = pool) {
  const b = await one('select * from batches where id = $1', [batchId], c);
  if (!b) throw notFound('Batch not found.');
  if (!isAdmin(user) && b.instructor_id !== user.id) throw forbidden('You can only manage your own batches.');
  return b;
}

/** Can `user` open the content of `courseId` (videos, files, discussions)? */
export async function canViewCourse(user, courseId, c = pool) {
  if (isAdmin(user)) return true;
  if (user.role === 'instructor') return (await instructorCourseIds(user.id, c)).includes(courseId);
  const row = await one(`select 1 from enrollments e join courses co on co.id = e.course_id
                          where e.student_id = $1 and e.course_id = $2 and co.status <> 'draft'`, [user.id, courseId], c);
  return !!row;
}

/** Can `user` see `studentId`'s records? Admins: all. Instructors: students in their batches. Students: themselves. */
export async function canViewStudent(user, studentId, c = pool) {
  if (isAdmin(user)) return true;
  if (user.role === 'student') return user.id === studentId;
  const row = await one(`select 1 from enrollments e join batches b on b.id = e.batch_id
                          where e.student_id = $1 and b.instructor_id = $2 limit 1`, [studentId, user.id], c);
  return !!row;
}

/** Messaging rules, mirroring the contact picker in the UI. */
export async function canContact(user, otherId, c = pool) {
  if (otherId === user.id) return false;
  const other = await one('select id, role from profiles where id = $1', [otherId], c);
  if (!other) return false;
  if (isAdmin(user)) return true;
  if (other.role === 'admin') return true;
  if (user.role === 'instructor') return other.role === 'student' && canViewStudent(user, other.id, c);
  // student → instructors who teach one of their batches
  if (other.role !== 'instructor') return false;
  const row = await one(`select 1 from enrollments e join batches b on b.id = e.batch_id
                          where e.student_id = $1 and b.instructor_id = $2 limit 1`, [user.id, other.id], c);
  return !!row;
}
