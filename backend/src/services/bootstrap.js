/**
 * Builds the role-scoped dataset the web app renders from (the `AppData` shape in frontend/src/types).
 *
 *  admin       everything
 *  instructor  their courses and batches, the students in those batches (no fee data), related work
 *  student     only their own records; enrolled, published courses with visible modules and published lessons
 */
import { q, pool } from '../db.js';
import { instructorBatchIds, instructorCourseIds } from './access.js';

const iso = (d) => (d instanceof Date ? d.toISOString() : d ?? undefined);
const undef = (v) => (v === null ? undefined : v);

export const defaultPrefs = () => ({
  emailNotifications: true, pushNotifications: true, weeklyDigest: false,
  categories: { course: true, announcement: true, deadline: true, message: true, fee: true, achievement: true, system: true },
});

const toResource = (r) => ({ id: r.id, name: r.name, type: r.type, size: r.size_bytes, path: undef(r.storage_path) });

/** Courses with modules → lessons → resources. `studentView` drops hidden modules and unpublished lessons. */
export async function loadCourses(courseIds, { studentView = false } = {}, c = pool) {
  if (Array.isArray(courseIds) && !courseIds.length) return [];
  const all = courseIds === 'all';
  const courses = await q(`select * from courses ${all ? '' : 'where id = any($1)'} ${studentView ? (all ? 'where' : 'and') + " status <> 'draft'" : ''} order by created_at desc`, all ? [] : [courseIds], c);
  if (!courses.length) return [];
  const ids = courses.map((x) => x.id);
  const [modules, lessons] = await Promise.all([
    q(`select * from modules where course_id = any($1) ${studentView ? 'and visible' : ''} order by position, id`, [ids], c),
    q(`select * from lessons where course_id = any($1) ${studentView ? "and status = 'published'" : ''} order by position, id`, [ids], c),
  ]);
  const resources = lessons.length ? await q('select * from resources where lesson_id = any($1) order by position, name', [lessons.map((l) => l.id)], c) : [];
  const resByLesson = group(resources, 'lesson_id');
  const lessonsByModule = group(lessons, 'module_id');
  const modsByCourse = group(modules, 'course_id');
  return courses.map((co) => ({
    id: co.id, title: co.title, description: co.description, category: co.category, theme: co.theme, instructorId: co.instructor_id ?? '',
    durationWeeks: co.duration_weeks, fee: co.fee, status: co.status, visibility: co.visibility, level: co.level,
    objectives: co.objectives, requirements: co.requirements, createdAt: iso(co.created_at), thumbnail: undef(co.thumbnail_url),
    modules: (modsByCourse[co.id] ?? []).map((m) => ({
      id: m.id, title: m.title, description: m.description, visible: m.visible,
      lessons: (lessonsByModule[m.id] ?? []).map((l) => ({
        id: l.id, title: l.title, description: l.description, duration: l.duration_sec, videoName: undef(l.video_name), videoUrl: undef(l.video_url),
        status: l.status, preview: l.preview, resources: (resByLesson[l.id] ?? []).map(toResource),
      })),
    })),
  }));
}

function group(rows, key) {
  const out = {};
  for (const r of rows) (out[r[key]] ??= []).push(r);
  return out;
}

export async function buildBootstrap(user, c = pool) {
  const me = user.id;
  const role = user.role;
  const admin = role === 'admin';
  const instructor = role === 'instructor';
  const student = role === 'student';

  // ---------- scope ----------
  let courseIds = 'all';
  let batchIds = null; // null = all
  let studentIds = null; // null = all
  if (instructor) {
    courseIds = await instructorCourseIds(me, c);
    batchIds = (await q('select id from batches where instructor_id = $1 or course_id = any($2)', [me, courseIds], c)).map((r) => r.id);
    const own = await instructorBatchIds(me, c);
    studentIds = (await q('select distinct student_id from enrollments where batch_id = any($1)', [own], c)).map((r) => r.student_id);
  } else if (student) {
    const enr = await q('select course_id, batch_id from enrollments where student_id = $1', [me], c);
    courseIds = enr.map((e) => e.course_id);
    batchIds = enr.map((e) => e.batch_id);
    studentIds = [me];
  }
  const inBatches = (col) => (batchIds === null ? 'true' : `${col} = any($BATCHES)`);
  const withScope = (sql, params = []) => {
    // Replace named scope placeholders with positional parameters.
    let text = sql;
    const p = [...params];
    if (text.includes('$BATCHES')) { p.push(batchIds ?? []); const n = p.length; text = text.replaceAll('$BATCHES', () => `$${n}`); }
    if (text.includes('$STUDENTS')) { p.push(studentIds ?? []); const n = p.length; text = text.replaceAll('$STUDENTS', () => `$${n}`); }
    return q(text, p, c);
  };
  const studentFilter = (col) => (studentIds === null ? 'true' : `${col} = any($STUDENTS)`);

  // ---------- people ----------
  const [admins, instructors] = await Promise.all([
    q(`select id, name, email, phone, title, avatar_url from profiles where role = 'admin' order by created_at, id`, [], c),
    q(`select p.id, p.name, p.email, p.phone, p.avatar_url, i.* from profiles p join instructors i on i.profile_id = p.id order by p.created_at, p.id`, [], c),
  ]);

  let studentRows;
  if (student) {
    // self in full + classmates (name only) so discussion authors resolve
    studentRows = await q(
      `select p.id, p.name, p.email, p.phone, p.avatar_url, s.* from profiles p join students s on s.profile_id = p.id
        where p.id = $1
       union all
       select p.id, p.name, '' as email, '' as phone, p.avatar_url, s.profile_id, '' as code, '' as address, s.status, s.registered_at,
              null as instructor_id, 'full'::fee_plan, 0::numeric, s.last_active_at
         from profiles p join students s on s.profile_id = p.id
        where p.id <> $1 and exists (select 1 from enrollments e where e.student_id = p.id and e.batch_id = any($2))`,
      [me, batchIds], c);
  } else {
    studentRows = await withScope(`select p.id, p.name, p.email, p.phone, p.avatar_url, s.* from profiles p join students s on s.profile_id = p.id where ${studentFilter('p.id')} order by s.registered_at desc`);
  }
  const visibleStudentIds = studentRows.map((s) => s.id);
  const [enrollments, installments] = await Promise.all([
    q('select * from enrollments where student_id = any($1) order by position, enrolled_at', [visibleStudentIds], c),
    admin ? q('select * from installments where student_id = any($1) order by due_date', [visibleStudentIds], c)
      : student ? q('select * from installments where student_id = $1 order by due_date', [me], c) : [],
  ]);
  const enrBy = group(enrollments, 'student_id');
  const instBy = group(installments, 'student_id');
  const showFees = (id) => admin || id === me;
  const students = studentRows.map((s) => ({
    id: s.id, code: s.code, name: s.name, email: s.email, phone: s.phone, address: s.address, status: s.status,
    registeredAt: iso(s.registered_at), instructorId: s.instructor_id ?? '', feePlan: s.fee_plan,
    totalFee: showFees(s.id) ? s.total_fee : 0, lastActiveAt: iso(s.last_active_at), avatar: undef(s.avatar_url),
    enrollments: (student && s.id !== me ? (enrBy[s.id] ?? []).filter((e) => batchIds.includes(e.batch_id)) : enrBy[s.id] ?? [])
      .map((e) => ({ courseId: e.course_id, batchId: e.batch_id, enrolledAt: iso(e.enrolled_at) })),
    installments: showFees(s.id) ? (instBy[s.id] ?? []).map((i) => ({ id: i.id, dueDate: i.due_date, amount: i.amount })) : [],
  }));

  // ---------- courses & batches ----------
  const courses = await loadCourses(courseIds, { studentView: student }, c);
  const batchRows = await withScope(`select * from batches where ${inBatches('id')} order by start_date desc`);
  const batches = batchRows.map((b) => ({
    id: b.id, name: b.name, courseId: b.course_id, instructorId: b.instructor_id ?? '', startDate: b.start_date, endDate: b.end_date,
    days: b.days, time: b.time, capacity: b.capacity, description: b.description, status: b.status, room: b.room,
  }));

  // ---------- attendance ----------
  const attRows = student
    ? await q('select batch_id, session_on, student_id, mark from attendance where student_id = $1', [me], c)
    : await withScope(`select batch_id, session_on, student_id, mark from attendance where ${inBatches('batch_id')}`);
  const attendance = {};
  for (const a of attRows) (attendance[`${a.batch_id}|${a.session_on}`] ??= {})[a.student_id] = a.mark;

  // ---------- payments ----------
  const paymentRows = admin ? await q('select * from payments order by paid_at desc', [], c)
    : student ? await q('select * from payments where student_id = $1 order by paid_at desc', [me], c) : [];
  const payments = paymentRows.map((p) => ({ id: p.id, receiptNo: p.receipt_no, studentId: p.student_id, courseId: p.course_id ?? '', amount: p.amount, method: p.method, date: iso(p.paid_at), reference: p.reference, note: undef(p.note) }));

  // ---------- announcements ----------
  let annRows;
  if (admin) annRows = await q('select * from announcements order by pinned desc, created_at desc', [], c);
  else if (instructor) {
    annRows = await q(
      `select * from announcements
        where author_id = $1
           or (status = 'published' and (audience in ('instructors','everyone') and batch_id is null or batch_id = any($2)))
        order by pinned desc, created_at desc`, [me, batchIds], c);
  } else {
    annRows = await q(
      `select * from announcements
        where status = 'published' and audience in ('everyone','students')
          and (batch_id is null or batch_id = any($1)) and (course_id is null or course_id = any($2))
        order by pinned desc, created_at desc`, [batchIds, courseIds], c);
  }
  const reads = annRows.length ? await q(
    `select announcement_id, profile_id from announcement_reads where announcement_id = any($1) ${admin ? '' : 'and profile_id = $2'}`,
    admin ? [annRows.map((a) => a.id)] : [annRows.map((a) => a.id), me], c) : [];
  const readsBy = group(reads, 'announcement_id');
  const announcements = annRows.map((a) => ({
    id: a.id, title: a.title, body: a.body, authorId: a.author_id ?? '', courseId: undef(a.course_id), batchId: undef(a.batch_id), audience: a.audience,
    category: a.category, link: undef(a.link), attachments: a.attachments, createdAt: iso(a.created_at), scheduledFor: iso(a.scheduled_for) , status: a.status,
    pinned: a.pinned, readBy: (readsBy[a.id] ?? []).map((r) => r.profile_id),
  }));

  // ---------- assignments & submissions ----------
  const asgRows = admin ? await q('select * from assignments order by deadline desc', [], c)
    : instructor ? await q('select * from assignments where batch_id = any($1) or created_by = $2 order by deadline desc', [batchIds, me], c)
      : await q(`select * from assignments where batch_id = any($1) and status <> 'draft' order by deadline desc`, [batchIds], c);
  const asgIds = asgRows.map((a) => a.id);
  const asgRes = asgIds.length ? await q('select * from resources where assignment_id = any($1) order by position, name', [asgIds], c) : [];
  const asgResBy = group(asgRes, 'assignment_id');
  const assignments = asgRows.map((a) => ({
    id: a.id, title: a.title, description: a.description, instructions: a.instructions, courseId: a.course_id, moduleId: a.module_id ?? '', batchId: a.batch_id,
    deadline: iso(a.deadline), maxMarks: a.max_marks, fileTypes: a.file_types, resources: (asgResBy[a.id] ?? []).map(toResource), status: a.status,
    createdBy: a.created_by ?? '', createdAt: iso(a.created_at),
  }));
  const subRows = student ? await q('select * from submissions where student_id = $1', [me], c)
    : asgIds.length ? await q('select * from submissions where assignment_id = any($1) order by submitted_at desc', [asgIds], c) : [];
  const submissions = subRows.map((s) => ({
    id: s.id, assignmentId: s.assignment_id, studentId: s.student_id, submittedAt: iso(s.submitted_at), files: s.files, githubUrl: undef(s.github_url),
    projectUrl: undef(s.project_url), comments: undef(s.comments), status: s.status, late: s.late, marks: undef(s.marks), feedback: undef(s.feedback), gradedAt: iso(s.graded_at),
  }));

  // ---------- messaging ----------
  const convRows = await q('select * from conversations where participant_a = $1 or participant_b = $1', [me], c);
  const convIds = convRows.map((x) => x.id);
  const [msgRows, readRows] = convIds.length ? await Promise.all([
    q('select * from messages where conversation_id = any($1) order by created_at', [convIds], c),
    q('select * from conversation_reads where conversation_id = any($1)', [convIds], c),
  ]) : [[], []];
  const msgBy = group(msgRows, 'conversation_id');
  const readBy = group(readRows, 'conversation_id');
  const conversations = convRows.map((cv) => ({
    id: cv.id, participants: [cv.participant_a, cv.participant_b], courseId: undef(cv.course_id),
    messages: (msgBy[cv.id] ?? []).map((m) => ({ id: m.id, senderId: m.sender_id, text: m.body, at: iso(m.created_at), attachment: undef(m.attachment) })),
    lastRead: Object.fromEntries((readBy[cv.id] ?? []).map((r) => [r.profile_id, iso(r.last_read_at)])),
  })).sort((a, b) => (b.messages.at(-1)?.at ?? '').localeCompare(a.messages.at(-1)?.at ?? ''));

  // ---------- notifications, certificates, learning, activity, discussions, prefs ----------
  const [notifRows, certRows, progressRows, resumeRows, noteRows, actRows, prefRow] = await Promise.all([
    q('select * from notifications where user_id = $1 order by created_at desc limit 200', [me], c),
    withScope(`select * from certificates where ${studentFilter('student_id')} order by issued_at desc`),
    withScope(`select student_id, lesson_id from lesson_progress where ${studentFilter('student_id')} order by completed_at`),
    withScope(`select * from course_resume where ${studentFilter('student_id')}`),
    student ? q('select lesson_id, body from lesson_notes where student_id = $1', [me], c) : [],
    admin ? q('select * from activity order by created_at desc limit 200', [], c)
      : instructor ? q('select * from activity where actor_id = $1 or actor_id = any($2) order by created_at desc limit 150', [me, studentIds], c)
        : q('select * from activity where actor_id = $1 order by created_at desc limit 50', [me], c),
    q('select prefs from user_prefs where profile_id = $1', [me], c),
  ]);
  const completed = {};
  for (const r of progressRows) (completed[r.student_id] ??= []).push(r.lesson_id);
  const resume = {};
  for (const r of resumeRows) (resume[r.student_id] ??= {})[r.course_id] = { lessonId: r.lesson_id, position: r.position, at: iso(r.updated_at) };
  const notes = student ? { [me]: Object.fromEntries(noteRows.map((n) => [n.lesson_id, n.body])) } : {};

  const lessonIds = courses.flatMap((co) => co.modules.flatMap((m) => m.lessons.map((l) => l.id)));
  const discRows = lessonIds.length ? await q('select * from discussions where lesson_id = any($1) order by created_at', [lessonIds], c) : [];

  return {
    me: { id: me, role, name: user.name, email: user.email, title: role === 'student' ? 'Student' : user.title },
    admins: admins.map((a) => ({ id: a.id, name: a.name, email: a.email, phone: a.phone, title: a.title, avatar: undef(a.avatar_url) })),
    instructors: instructors.map((i) => ({ id: i.id, name: i.name, email: i.email, phone: student ? '' : i.phone, specialization: i.specialization, bio: i.bio, status: i.status, joinedAt: iso(i.joined_at), rating: i.rating, avatar: undef(i.avatar_url) })),
    students, courses, batches, attendance, payments, announcements, assignments, submissions, conversations,
    notifications: notifRows.map((n) => ({ id: n.id, userId: n.user_id, category: n.category, title: n.title, body: n.body, at: iso(n.created_at), read: n.read, link: undef(n.link) })),
    certificates: certRows.map((x) => ({ id: x.id, studentId: x.student_id, courseId: x.course_id, instructorId: x.instructor_id ?? '', issuedAt: iso(x.issued_at), grade: x.grade })),
    learning: { completed, resume, notes },
    activity: actRows.map((a) => ({ id: a.id, actorId: a.actor_id, verb: a.verb, target: a.target, at: iso(a.created_at), kind: a.kind })),
    discussions: discRows.map((d) => ({ id: d.id, lessonId: d.lesson_id, authorId: d.author_id, text: d.body, at: iso(d.created_at) })),
    prefs: { [me]: prefRow[0]?.prefs ?? defaultPrefs() },
  };
}
