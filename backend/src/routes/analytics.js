/** Admin & instructor analytics overview (instructors see their own batches only). */
import { Router } from 'express';
import { q } from '../db.js';
import { ah } from '../lib/http.js';
import { staffOnly } from '../middleware/auth.js';
import { instructorBatchIds } from '../services/access.js';

const r = Router();

r.get('/analytics/overview', staffOnly, ah(async (req, res) => {
  const admin = req.user.role === 'admin';
  const batchIds = admin ? null : await instructorBatchIds(req.user.id);
  const scope = (col) => (admin ? 'true' : `${col} = any($1)`);
  const p = admin ? [] : [batchIds];

  const [students, courses, batches, fees, messages] = await Promise.all([
    q(`select count(distinct s.profile_id)::int as n from students s join enrollments e on e.student_id = s.profile_id
        where s.status = 'active' and ${scope('e.batch_id')}`, p),
    q(admin ? `select count(*)::int as n from courses where status = 'published'`
      : `select count(*)::int as n from courses where status = 'published' and (instructor_id = $2 or id in (select course_id from batches where id = any($1)))`, admin ? [] : [batchIds, req.user.id]),
    q(`select b.id, b.name, b.status, b.course_id, count(e.student_id)::int as students,
              coalesce(round(avg(case when lc.published_lessons > 0 then (select count(*) from lesson_progress lp join lessons l on l.id = lp.lesson_id join modules m on m.id = l.module_id
                    where lp.student_id = e.student_id and lp.course_id = b.course_id and l.status = 'published' and m.visible)::numeric * 100 / lc.published_lessons end)), 0)::int as completion_rate,
              count(ce.id)::int as certificates
         from batches b
         left join enrollments e on e.batch_id = b.id
         left join v_course_lesson_counts lc on lc.course_id = b.course_id
         left join certificates ce on ce.student_id = e.student_id and ce.course_id = b.course_id
        where ${scope('b.id')} group by b.id, b.name, b.status, b.course_id, lc.published_lessons order by b.start_date desc`, p),
    admin ? q(`select s.profile_id, s.total_fee, coalesce(sum(p.amount), 0) as paid from students s left join payments p on p.student_id = s.profile_id group by s.profile_id, s.total_fee`) : [],
    q(`select m.id, m.body, m.created_at, m.sender_id, p.name as sender_name, m.conversation_id
         from messages m join conversations c on c.id = m.conversation_id join profiles p on p.id = m.sender_id
        where (c.participant_a = $1 or c.participant_b = $1) and m.sender_id <> $1 and p.role = 'student'
        order by m.created_at desc limit 8`, [req.user.id]),
  ]);

  let pendingDues = null;
  if (admin) {
    const inst = await q('select student_id, due_date, amount from installments order by due_date');
    const today = new Date().toISOString().slice(0, 10);
    const byStudent = Object.groupBy ? Object.groupBy(inst, (i) => i.student_id) : inst.reduce((a, i) => ((a[i.student_id] ??= []).push(i), a), {});
    let outstanding = 0;
    let overdue = 0;
    let studentsWithDues = 0;
    for (const f of fees) {
      const balance = Math.max(0, f.total_fee - f.paid);
      outstanding += balance;
      let covered = f.paid;
      let late = 0;
      for (const i of byStudent[f.profile_id] ?? []) {
        if (covered >= i.amount - 0.5) { covered -= i.amount; continue; }
        covered = 0;
        if (i.due_date < today) late += i.amount;
      }
      overdue += Math.min(late, balance);
      if (late > 0) studentsWithDues++;
    }
    pendingDues = { outstanding, overdue, studentsWithDues };
  }

  res.json({
    totalActiveStudents: students[0].n,
    publishedCourses: courses[0].n,
    batchCompletion: batches.map((b) => ({ batchId: b.id, name: b.name, status: b.status, courseId: b.course_id, students: b.students, completionRate: b.completion_rate, certificates: b.certificates })),
    pendingDues,
    recentStudentMessages: messages.map((m) => ({ id: m.id, conversationId: m.conversation_id, from: m.sender_name, fromId: m.sender_id, text: m.body, at: m.created_at })),
  });
}));

export default r;
