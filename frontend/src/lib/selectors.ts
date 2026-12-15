/** Pure, derived-data helpers. Every page computes figures from the same shared data through these. */
import type { AppData, AttendanceMark, Course, Person, Role, Student, Submission } from '@/types';
import { daysUntil, pct } from './utils';

export const courseLessons = (c: Course) => c.modules.flatMap((m) => m.lessons);
export const publishedLessons = (c: Course) =>
  c.modules.filter((m) => m.visible).flatMap((m) => m.lessons.filter((l) => l.status === 'published'));
export const courseDuration = (c: Course) => courseLessons(c).reduce((s, l) => s + l.duration, 0);

export function findPerson(d: AppData, id: string): Person | undefined {
  const a = d.admins.find((x) => x.id === id);
  if (a) return { id, name: a.name, email: a.email, role: 'admin', subtitle: a.title };
  const i = d.instructors.find((x) => x.id === id);
  if (i) return { id, name: i.name, email: i.email, role: 'instructor', subtitle: i.specialization };
  const s = d.students.find((x) => x.id === id);
  if (s) return { id, name: s.name, email: s.email, role: 'student', subtitle: s.code };
  return undefined;
}
export const personName = (d: AppData, id: string) => findPerson(d, id)?.name ?? 'Unknown user';

export function courseProgress(d: AppData, studentId: string, courseId: string) {
  const c = d.courses.find((x) => x.id === courseId);
  if (!c) return { done: 0, total: 0, percent: 0, modulesDone: 0, modulesTotal: 0 };
  const lessons = publishedLessons(c);
  const set = new Set(d.learning.completed[studentId] ?? []);
  const done = lessons.filter((l) => set.has(l.id)).length;
  const mods = c.modules.filter((m) => m.visible && m.lessons.some((l) => l.status === 'published'));
  const modulesDone = mods.filter((m) => m.lessons.filter((l) => l.status === 'published').every((l) => set.has(l.id))).length;
  return { done, total: lessons.length, percent: pct(done, lessons.length), modulesDone, modulesTotal: mods.length };
}

export function studentOverallProgress(d: AppData, s: Student) {
  const active = s.enrollments;
  if (!active.length) return 0;
  const sums = active.map((e) => courseProgress(d, s.id, e.courseId));
  const done = sums.reduce((a, b) => a + b.done, 0);
  const total = sums.reduce((a, b) => a + b.total, 0);
  return pct(done, total);
}

export type FeeStatus = 'paid' | 'installment' | 'pending';
export function studentFee(d: AppData, s: Student) {
  const payments = d.payments.filter((p) => p.studentId === s.id).sort((a, b) => b.date.localeCompare(a.date));
  const paid = payments.reduce((sum, p) => sum + p.amount, 0);
  const balance = Math.max(0, s.totalFee - paid);
  // walk installments in order and determine which are covered by payments
  let covered = paid;
  const schedule = [...s.installments].sort((a, b) => a.dueDate.localeCompare(b.dueDate)).map((inst) => {
    const isPaid = covered >= inst.amount - 0.5;
    covered = Math.max(0, covered - inst.amount);
    const overdue = !isPaid && daysUntil(inst.dueDate) < 0;
    return { ...inst, paid: isPaid, overdue };
  });
  const overdueAmount = schedule.filter((i) => i.overdue).reduce((a, b) => a + b.amount, 0);
  const next = schedule.find((i) => !i.paid);
  const status: FeeStatus = balance <= 0 ? 'paid' : overdueAmount > 0 ? 'pending' : 'installment';
  return { total: s.totalFee, paid, balance, payments, schedule, overdueAmount, next, status };
}

export const batchStudents = (d: AppData, batchId: string) =>
  d.students.filter((s) => s.enrollments.some((e) => e.batchId === batchId));

export const courseStudents = (d: AppData, courseId: string) =>
  d.students.filter((s) => s.enrollments.some((e) => e.courseId === courseId));

export function attendanceStats(d: AppData, studentId: string, batchId?: string) {
  let present = 0, late = 0, absent = 0;
  const history: { date: string; batchId: string; mark: AttendanceMark }[] = [];
  for (const [key, marks] of Object.entries(d.attendance)) {
    const [b, date] = key.split('|') as [string, string];
    if (batchId && b !== batchId) continue;
    const m = marks[studentId];
    if (!m) continue;
    history.push({ date, batchId: b, mark: m });
    if (m === 'present') present++; else if (m === 'late') late++; else absent++;
  }
  const total = present + late + absent;
  history.sort((a, b) => b.date.localeCompare(a.date));
  return { present, late, absent, total, rate: total ? pct(present + late, total) : 100, history };
}

export function batchAttendance(d: AppData, batchId: string) {
  const sessions = Object.entries(d.attendance).filter(([k]) => k.startsWith(`${batchId}|`));
  let attended = 0, total = 0;
  const bySession = sessions.map(([k, marks]) => {
    const vals = Object.values(marks);
    const ok = vals.filter((v) => v !== 'absent').length;
    attended += ok; total += vals.length;
    return { date: k.split('|')[1]!, rate: pct(ok, vals.length), present: vals.filter((v) => v === 'present').length, late: vals.filter((v) => v === 'late').length, absent: vals.filter((v) => v === 'absent').length };
  }).sort((a, b) => a.date.localeCompare(b.date));
  return { rate: total ? pct(attended, total) : 0, sessions: bySession };
}

export function batchProgress(d: AppData, batchId: string) {
  const b = d.batches.find((x) => x.id === batchId);
  if (!b) return 0;
  if (b.status === 'completed') return 100;
  if (b.status === 'upcoming') return 0;
  const start = new Date(b.startDate).getTime();
  const end = new Date(b.endDate).getTime();
  return Math.min(100, Math.max(0, Math.round(((Date.now() - start) / (end - start)) * 100)));
}

export function batchLearningRate(d: AppData, batchId: string) {
  const b = d.batches.find((x) => x.id === batchId);
  if (!b) return 0;
  const roster = batchStudents(d, batchId);
  if (!roster.length) return 0;
  return Math.round(roster.reduce((sum, s) => sum + courseProgress(d, s.id, b.courseId).percent, 0) / roster.length);
}

export function assignmentStats(d: AppData, assignmentId: string) {
  const a = d.assignments.find((x) => x.id === assignmentId);
  const subs = d.submissions.filter((s) => s.assignmentId === assignmentId);
  const roster = a ? batchStudents(d, a.batchId).filter((s) => s.status !== 'inactive') : [];
  const graded = subs.filter((s) => s.status === 'graded');
  return {
    total: subs.length,
    expected: roster.length,
    pending: subs.filter((s) => s.status !== 'graded').length,
    graded: graded.length,
    avg: graded.length ? Math.round(graded.reduce((x, s) => x + (s.marks ?? 0), 0) / graded.length) : 0,
  };
}

export type StudentAssignmentState = 'pending' | 'overdue' | Submission['status'];
export function studentAssignmentState(d: AppData, studentId: string, assignmentId: string): { state: StudentAssignmentState; submission?: Submission } {
  const submission = d.submissions.find((s) => s.assignmentId === assignmentId && s.studentId === studentId);
  if (submission) return { state: submission.status, submission };
  const a = d.assignments.find((x) => x.id === assignmentId)!;
  return { state: daysUntil(a.deadline) < 0 || new Date(a.deadline) < new Date() ? 'overdue' : 'pending' };
}

export function studentAssignments(d: AppData, s: Student) {
  const batchIds = s.enrollments.map((e) => e.batchId);
  return d.assignments.filter((a) => batchIds.includes(a.batchId) && a.status !== 'draft');
}

export function unreadMessages(d: AppData, userId: string) {
  return d.conversations
    .filter((c) => c.participants.includes(userId))
    .reduce((sum, c) => sum + c.messages.filter((m) => m.senderId !== userId && m.at > (c.lastRead[userId] ?? '')).length, 0);
}

export const conversationUnread = (c: AppData['conversations'][number], userId: string) =>
  c.messages.filter((m) => m.senderId !== userId && m.at > (c.lastRead[userId] ?? '')).length;

/** Who a user is allowed to start a conversation with. */
export function allowedContacts(d: AppData, userId: string, role: Role): Person[] {
  const all = (ids: string[]) => ids.map((id) => findPerson(d, id)).filter(Boolean) as Person[];
  if (role === 'admin') {
    return all([...d.admins.filter((a) => a.id !== userId).map((a) => a.id), ...d.instructors.map((i) => i.id), ...d.students.map((s) => s.id)]);
  }
  if (role === 'instructor') {
    const batchIds = d.batches.filter((b) => b.instructorId === userId).map((b) => b.id);
    const students = d.students.filter((s) => s.enrollments.some((e) => batchIds.includes(e.batchId)));
    return all([...d.admins.map((a) => a.id), ...students.map((s) => s.id)]);
  }
  const me = d.students.find((s) => s.id === userId);
  const instructorIds = new Set(me?.enrollments.map((e) => d.batches.find((b) => b.id === e.batchId)?.instructorId).filter(Boolean) as string[]);
  return all([...instructorIds, ...d.admins.map((a) => a.id)]);
}

export function monthlySeries(months: number) {
  const out: { key: string; label: string }[] = [];
  const now = new Date();
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    out.push({ key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`, label: d.toLocaleDateString('en-US', { month: 'short' }) });
  }
  return out;
}

export function instructorScope(d: AppData, instructorId: string) {
  const courses = d.courses.filter((c) => c.instructorId === instructorId);
  const batches = d.batches.filter((b) => b.instructorId === instructorId);
  const batchIds = batches.map((b) => b.id);
  const students = d.students.filter((s) => s.enrollments.some((e) => batchIds.includes(e.batchId)));
  const assignments = d.assignments.filter((a) => batchIds.includes(a.batchId) || a.createdBy === instructorId);
  return { courses, batches, students, assignments, batchIds };
}

export function performanceLabel(progress: number, attendance: number, avgScore: number | null) {
  const score = progress * 0.35 + attendance * 0.35 + (avgScore ?? 75) * 0.3;
  if (score >= 80) return 'excellent' as const;
  if (score >= 65) return 'on_track' as const;
  return 'at_risk' as const;
}

/** Minimum score on each assignment for a certificate (keep in sync with the API's CERT_PASS_PERCENT). */
export const CERT_PASS_PERCENT = Number(import.meta.env.VITE_CERT_PASS_PERCENT ?? 50);

/**
 * What's left before a certificate is issued: every published lesson completed, and every assignment
 * for the student's batch graded at or above CERT_PASS_PERCENT. The API makes the final decision.
 */
export function certificateRequirements(d: AppData, studentId: string, courseId: string) {
  const progress = courseProgress(d, studentId, courseId);
  const batchId = d.students.find((s) => s.id === studentId)?.enrollments.find((e) => e.courseId === courseId)?.batchId;
  const assignments = d.assignments.filter((a) => a.courseId === courseId && a.batchId === batchId && a.status !== 'draft');
  const results = assignments.map((a) => ({ a, sub: d.submissions.find((s) => s.assignmentId === a.id && s.studentId === studentId) }));
  const awaitingGrade = results.filter((r) => r.sub && r.sub.status !== 'graded').length;
  const notSubmitted = results.filter((r) => !r.sub).length;
  const failed = results.filter((r) => r.sub?.status === 'graded' && ((r.sub.marks ?? 0) / r.a.maxMarks) * 100 < CERT_PASS_PERCENT).length;
  return { progress, lessonsLeft: progress.total - progress.done, awaitingGrade, notSubmitted, failed, total: assignments.length };
}
