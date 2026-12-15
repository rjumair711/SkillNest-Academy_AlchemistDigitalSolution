/**
 * Central client store, backed by the SkillNest API.
 *
 * - On sign-in the store loads the role-scoped dataset from `GET /api/bootstrap`.
 * - Actions apply an optimistic change locally (so the UI responds instantly), then send the change to the API.
 *   API calls run through a serial queue so dependent changes (create course → add module) reach the server in order.
 * - Once the queue drains, the store re-fetches from the server, which is the source of truth for side effects
 *   (notifications, certificates, receipt numbers). Failed calls show an error and roll back via that re-fetch.
 * - The data is refreshed every 30 seconds and when the tab regains focus, so new messages and announcements appear.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { defaultPrefs, emptyData } from '@/data/demo';
import { api, errorMessage } from '@/services/api';
import { supabase } from '@/lib/supabase';
import { courseLessons, findPerson } from '@/lib/selectors';
import { uid } from '@/lib/utils';
import { useToast } from '@/components/ui/overlay';
import type {
  Announcement, AppData, Assignment, AttendanceMark, AuthUser, Batch, Course, Instructor, Lesson, Module,
  Payment, Student, Submission, UserPrefs,
} from '@/types';

type Mutator = (d: AppData) => void;
type Bootstrap = AppData & { me: AuthUser };

export interface NewStudentInput {
  name: string; email: string; phone: string; address: string; registeredAt: string; avatar?: string;
  courseId: string; batchId: string; status: Student['status']; instructorId: string;
  totalFee: number; feePlan: Student['feePlan']; initialPayment: number; method: Payment['method']; installmentsCount: number;
  password?: string;
}

interface Sync {
  /** Queue an API call; resolves true on success. On failure shows `failTitle` and resyncs from the server. */
  send: (call: () => Promise<unknown>, failTitle?: string) => Promise<boolean>;
  /** Re-fetch from the server once pending calls finish. */
  refresh: (delay?: number) => void;
}

function makeActions(apply: (fn: Mutator) => AppData, get: () => AppData, getUser: () => AuthUser | null, sync: Sync) {
  const { send } = sync;
  const findLesson = (c: Course, lessonId: string) => {
    for (const m of c.modules) {
      const i = m.lessons.findIndex((l) => l.id === lessonId);
      if (i >= 0) return { module: m, index: i, lesson: m.lessons[i]! };
    }
    return null;
  };
  const me = () => getUser()?.id ?? '';
  const sendOrder = (courseId: string) => {
    const c = get().courses.find((x) => x.id === courseId);
    if (!c) return;
    void send(() => api.put(`/courses/${courseId}/order`, { modules: c.modules.map((m) => ({ id: m.id, lessonIds: m.lessons.map((l) => l.id) })) }), "Couldn't save the new order");
  };

  return {
    // ---------- students ----------
    /** Creates the student's sign-in account, enrollment and fee plan. Resolves once the server has saved it. */
    async addStudent(input: NewStudentInput) {
      const id = uid('s');
      const out = await api.post<{ id: string; code: string; invited: boolean }>('/students', { id, ...input });
      sync.refresh(0);
      return out;
    },
    updateStudent(id: string, patch: Partial<Student>) {
      apply((d) => { const s = d.students.find((x) => x.id === id); if (s) Object.assign(s, patch); });
      const { name, email, phone, address, status, instructorId, registeredAt, totalFee, avatar, installments, enrollments } = patch;
      void send(() => api.patch(`/students/${id}`, { name, email, phone, address, status, instructorId, registeredAt, totalFee, avatar, installments, enrollments }), "Couldn't update the student");
    },
    setStudentStatus(id: string, status: Student['status']) {
      apply((d) => { const s = d.students.find((x) => x.id === id); if (s) s.status = status; });
      void send(() => api.patch(`/students/${id}`, { status }), "Couldn't change the account status");
    },
    assignBatch(studentId: string, batchId: string) {
      apply((d) => {
        const s = d.students.find((x) => x.id === studentId);
        const b = d.batches.find((x) => x.id === batchId);
        if (!s || !b) return;
        const existing = s.enrollments.find((e) => e.courseId === b.courseId);
        if (existing) existing.batchId = batchId;
        else s.enrollments.push({ courseId: b.courseId, batchId, enrolledAt: new Date().toISOString() });
        s.instructorId = b.instructorId;
      });
      void send(() => api.post(`/students/${studentId}/batch`, { batchId }), "Couldn't assign the batch");
    },

    // ---------- instructors ----------
    async addInstructor(input: Omit<Instructor, 'id' | 'joinedAt' | 'rating'> & { password?: string }) {
      const id = uid('i');
      const out = await api.post<{ id: string; invited: boolean }>('/instructors', { id, ...input });
      sync.refresh(0);
      return out;
    },
    updateInstructor(id: string, patch: Partial<Instructor>) {
      apply((d) => { const i = d.instructors.find((x) => x.id === id); if (i) Object.assign(i, patch); });
      const { name, email, phone, specialization, bio, status } = patch;
      void send(() => api.patch(`/instructors/${id}`, { name, email, phone, specialization, bio, status }), "Couldn't update the instructor");
    },

    // ---------- courses & curriculum ----------
    addCourse(input: Omit<Course, 'id' | 'modules' | 'createdAt'>, id = uid('c')) {
      const firstModuleId = uid('m');
      apply((d) => {
        d.courses.unshift({ ...input, id, createdAt: new Date().toISOString(), modules: [{ id: firstModuleId, title: 'Getting Started', description: 'Welcome and course orientation.', visible: true, lessons: [] }] });
      });
      void send(() => api.post('/courses', { id, firstModuleId, ...input, thumbnail: input.thumbnail || undefined }), "Couldn't create the course");
      return id;
    },
    updateCourse(id: string, patch: Partial<Course>) {
      apply((d) => { const c = d.courses.find((x) => x.id === id); if (c) Object.assign(c, patch); });
      const { modules: _m, id: _i, createdAt: _c, ...rest } = patch;
      void send(() => api.patch(`/courses/${id}`, rest), "Couldn't update the course");
    },
    addModule(courseId: string) {
      const id = uid('m');
      let title = '';
      apply((d) => {
        const c = d.courses.find((x) => x.id === courseId);
        title = `Module ${(c?.modules.length ?? 0) + 1}: Untitled`;
        c?.modules.push({ id, title, description: '', visible: true, lessons: [] });
      });
      void send(() => api.post(`/courses/${courseId}/modules`, { id, title }), "Couldn't add the module");
      return id;
    },
    updateModule(courseId: string, moduleId: string, patch: Partial<Module>) {
      apply((d) => {
        const m = d.courses.find((x) => x.id === courseId)?.modules.find((x) => x.id === moduleId);
        if (m) Object.assign(m, patch);
      });
      const { title, description, visible } = patch;
      void send(() => api.patch(`/modules/${moduleId}`, { title, description, visible }), "Couldn't save the module");
    },
    deleteModule(courseId: string, moduleId: string) {
      apply((d) => { const c = d.courses.find((x) => x.id === courseId); if (c) c.modules = c.modules.filter((m) => m.id !== moduleId); });
      void send(() => api.del(`/modules/${moduleId}`), "Couldn't delete the module");
    },
    moveModule(courseId: string, from: number, to: number) {
      apply((d) => {
        const c = d.courses.find((x) => x.id === courseId);
        if (!c || to < 0 || to >= c.modules.length) return;
        const [m] = c.modules.splice(from, 1);
        c.modules.splice(to, 0, m!);
      });
      sendOrder(courseId);
    },
    addLesson(courseId: string, moduleId: string) {
      const id = uid('l');
      apply((d) => {
        const m = d.courses.find((x) => x.id === courseId)?.modules.find((x) => x.id === moduleId);
        m?.lessons.push({ id, title: 'Untitled lesson', description: '', duration: 0, status: 'draft', preview: false, resources: [] });
      });
      void send(() => api.post(`/modules/${moduleId}/lessons`, { id }), "Couldn't add the lesson");
      return id;
    },
    updateLesson(courseId: string, lessonId: string, patch: Partial<Lesson>) {
      apply((d) => {
        const c = d.courses.find((x) => x.id === courseId);
        const hit = c && findLesson(c, lessonId);
        if (hit) Object.assign(hit.lesson, patch);
      });
      const { id: _id, ...rest } = patch;
      const body = {
        ...rest,
        ...('videoUrl' in patch ? { videoUrl: patch.videoUrl?.startsWith('blob:') ? undefined : patch.videoUrl ?? null } : {}),
        ...('videoName' in patch ? { videoName: patch.videoName ?? null } : {}),
      };
      void send(() => api.patch(`/lessons/${lessonId}`, body), "Couldn't save the lesson");
    },
    deleteLesson(courseId: string, lessonId: string) {
      apply((d) => {
        const c = d.courses.find((x) => x.id === courseId);
        c?.modules.forEach((m) => { m.lessons = m.lessons.filter((l) => l.id !== lessonId); });
      });
      void send(() => api.del(`/lessons/${lessonId}`), "Couldn't delete the lesson");
    },
    /** Move a lesson to (moduleId, index). Works within and across modules. */
    moveLesson(courseId: string, lessonId: string, toModuleId: string, toIndex: number) {
      apply((d) => {
        const c = d.courses.find((x) => x.id === courseId);
        if (!c) return;
        const hit = findLesson(c, lessonId);
        const target = c.modules.find((m) => m.id === toModuleId);
        if (!hit || !target) return;
        hit.module.lessons.splice(hit.index, 1);
        const idx = Math.max(0, Math.min(toIndex, target.lessons.length));
        target.lessons.splice(idx, 0, hit.lesson);
      });
      sendOrder(courseId);
    },

    // ---------- batches & attendance ----------
    addBatch(input: Omit<Batch, 'id'>) {
      const id = uid('b');
      apply((d) => { d.batches.unshift({ ...input, id }); });
      void send(() => api.post('/batches', { id, ...input }), "Couldn't create the batch");
      return id;
    },
    updateBatch(id: string, patch: Partial<Batch>) {
      apply((d) => { const b = d.batches.find((x) => x.id === id); if (b) Object.assign(b, patch); });
      const { id: _id, ...rest } = patch;
      void send(() => api.patch(`/batches/${id}`, rest), "Couldn't update the batch");
    },
    saveAttendance(batchId: string, date: string, marks: Record<string, AttendanceMark>) {
      apply((d) => { d.attendance[`${batchId}|${date}`] = { ...marks }; });
      void send(() => api.put(`/batches/${batchId}/attendance/${date}`, { marks }), "Couldn't save attendance");
    },

    // ---------- payments ----------
    recordPayment(input: Omit<Payment, 'id' | 'receiptNo' | 'reference'> & { reference?: string }) {
      const id = uid('p');
      apply((d) => {
        d.payments.unshift({ ...input, id, receiptNo: 'Generating…', reference: input.reference || '—' });
      });
      void send(() => api.post('/payments', { id, ...input, reference: input.reference || undefined }), "Couldn't record the payment");
      return id;
    },

    // ---------- announcements ----------
    createAnnouncement(input: Omit<Announcement, 'id' | 'createdAt' | 'readBy'>, id = uid('an')) {
      apply((d) => { d.announcements.unshift({ ...input, id, createdAt: new Date().toISOString(), readBy: [] }); });
      void send(() => api.post('/announcements', { id, ...input }), "Couldn't post the announcement");
      return id;
    },
    deleteAnnouncement(id: string) {
      apply((d) => { d.announcements = d.announcements.filter((a) => a.id !== id); });
      void send(() => api.del(`/announcements/${id}`), "Couldn't delete the announcement");
    },
    markAnnouncementRead(id: string, userId: string) {
      const a = get().announcements.find((x) => x.id === id);
      if (!a || a.readBy.includes(userId)) return;
      apply((d) => { d.announcements.find((x) => x.id === id)?.readBy.push(userId); });
      void send(() => api.post(`/announcements/${id}/read`));
    },

    // ---------- assignments ----------
    createAssignment(input: Omit<Assignment, 'id' | 'createdAt'>, id = uid('a')) {
      apply((d) => { d.assignments.unshift({ ...input, id, createdAt: new Date().toISOString() }); });
      void send(() => api.post('/assignments', { id, ...input }), "Couldn't create the assignment");
      return id;
    },
    updateAssignment(id: string, patch: Partial<Assignment>) {
      apply((d) => { const a = d.assignments.find((x) => x.id === id); if (a) Object.assign(a, patch); });
      const { id: _id, createdAt: _c, createdBy: _b, ...rest } = patch;
      void send(() => api.patch(`/assignments/${id}`, rest), "Couldn't update the assignment");
    },
    submitAssignment(input: Pick<Submission, 'assignmentId' | 'studentId' | 'files' | 'githubUrl' | 'projectUrl' | 'comments'>) {
      const id = uid('sub');
      apply((d) => {
        const a = d.assignments.find((x) => x.id === input.assignmentId);
        const late = !!a && new Date(a.deadline) < new Date();
        d.submissions = d.submissions.filter((s) => !(s.assignmentId === input.assignmentId && s.studentId === input.studentId));
        d.submissions.unshift({ ...input, id, submittedAt: new Date().toISOString(), status: late ? 'late' : 'submitted', late });
      });
      const { assignmentId, files, githubUrl, projectUrl, comments } = input;
      return send(() => api.post(`/assignments/${assignmentId}/submissions`, { id, files, githubUrl, projectUrl, comments }), "Couldn't submit your assignment");
    },
    setSubmissionStatus(id: string, status: Submission['status']) {
      apply((d) => { const s = d.submissions.find((x) => x.id === id); if (s) s.status = status; });
      void send(() => api.patch(`/submissions/${id}/status`, { status }), "Couldn't update the submission");
    },
    gradeSubmission(id: string, marks: number, feedback: string) {
      apply((d) => {
        const s = d.submissions.find((x) => x.id === id);
        if (s) Object.assign(s, { marks, feedback, status: 'graded', gradedAt: new Date().toISOString() });
      });
      void send(() => api.post(`/submissions/${id}/grade`, { marks, feedback }), "Couldn't save the grade");
    },

    // ---------- messaging ----------
    /** Sends a message; an attached File is uploaded to Storage first. */
    sendMessage(conversationId: string, text: string, file?: File) {
      const sender = me();
      const id = uid('msg');
      const at = new Date().toISOString();
      apply((d) => {
        const c = d.conversations.find((x) => x.id === conversationId);
        if (!c) return;
        c.messages.push({ id, senderId: sender, text, at, attachment: file ? { name: file.name, size: file.size } : undefined });
        c.lastRead[sender] = at;
      });
      return send(async () => {
        const attachment = file ? { name: file.name, size: file.size, path: (await api.upload(file, { kind: 'messages', owner: conversationId })).path } : undefined;
        await api.post(`/conversations/${conversationId}/messages`, { id, text, attachment });
      }, "Your message wasn't sent");
    },
    startConversation(otherId: string, courseId?: string) {
      const self = me();
      const existing = get().conversations.find((c) => c.participants.includes(self) && c.participants.includes(otherId));
      if (existing) return existing.id;
      const id = uid('cv');
      apply((d) => { d.conversations.unshift({ id, participants: [self, otherId], courseId, messages: [], lastRead: { [self]: new Date().toISOString() } }); });
      void send(() => api.post('/conversations', { id, otherId, courseId }), "Couldn't start the conversation");
      return id;
    },
    markConversationRead(conversationId: string) {
      const self = me();
      const c = get().conversations.find((x) => x.id === conversationId);
      const last = c?.messages[c.messages.length - 1]?.at;
      if (!c || !last || (c.lastRead[self] ?? '') >= last) return;
      apply((d) => {
        const x = d.conversations.find((y) => y.id === conversationId);
        if (x) x.lastRead[self] = last;
        d.notifications.forEach((n) => { if (n.category === 'message' && n.link?.endsWith(`c=${conversationId}`)) n.read = true; });
      });
      void send(() => api.post(`/conversations/${conversationId}/read`));
    },

    // ---------- notifications ----------
    markNotificationRead(id: string, read = true) {
      apply((d) => { const n = d.notifications.find((x) => x.id === id); if (n) n.read = read; });
      void send(() => api.patch(`/notifications/${id}`, { read }));
    },
    markAllNotificationsRead(userId: string) {
      apply((d) => { d.notifications.forEach((n) => { if (n.userId === userId) n.read = true; }); });
      void send(() => api.post('/notifications/read-all'));
    },
    deleteNotification(id: string) {
      apply((d) => { d.notifications = d.notifications.filter((n) => n.id !== id); });
      void send(() => api.del(`/notifications/${id}`));
    },

    // ---------- learning ----------
    setLessonComplete(studentId: string, courseId: string, lessonId: string, done: boolean) {
      apply((d) => {
        const list = new Set(d.learning.completed[studentId] ?? []);
        if (done) list.add(lessonId); else list.delete(lessonId);
        d.learning.completed[studentId] = [...list];
        const student = d.students.find((s) => s.id === studentId);
        if (student) student.lastActiveAt = new Date().toISOString();
        const c = d.courses.find((x) => x.id === courseId);
        const lesson = c && courseLessons(c).find((l) => l.id === lessonId);
        if (done && lesson) d.activity.unshift({ id: uid('ac'), actorId: studentId, verb: 'completed lesson', target: lesson.title, at: new Date().toISOString(), kind: 'lesson' });
      });
      // The server checks lesson completion and assignment grades, and issues the certificate when both are met.
      void send(() => api.put(`/learning/${courseId}/lessons/${lessonId}`, { done }), "Couldn't save your progress");
    },
    setResume(studentId: string, courseId: string, lessonId: string, position: number) {
      apply((d) => {
        d.learning.resume[studentId] ??= {};
        d.learning.resume[studentId]![courseId] = { lessonId, position, at: new Date().toISOString() };
      });
      void send(() => api.put(`/learning/${courseId}/resume`, { lessonId, position: Math.max(0, Math.round(position)) }));
    },
    saveNote(studentId: string, lessonId: string, text: string) {
      apply((d) => { d.learning.notes[studentId] ??= {}; d.learning.notes[studentId]![lessonId] = text; });
      void send(() => api.put(`/learning/notes/${lessonId}`, { text }), "Couldn't save your notes");
    },
    addDiscussion(lessonId: string, text: string) {
      const id = uid('d');
      apply((d) => { d.discussions.push({ id, lessonId, authorId: me(), text, at: new Date().toISOString() }); });
      void send(() => api.post('/discussions', { id, lessonId, text }), "Couldn't post your comment");
    },

    // ---------- profile & prefs ----------
    updateProfile(userId: string, patch: { name?: string; email?: string; phone?: string; avatar?: string | null; bio?: string }) {
      apply((d) => {
        const a = d.admins.find((x) => x.id === userId);
        const i = d.instructors.find((x) => x.id === userId);
        const s = d.students.find((x) => x.id === userId);
        const avatar = patch.avatar === null ? undefined : patch.avatar;
        const has = 'avatar' in patch;
        if (a) Object.assign(a, { name: patch.name ?? a.name, email: patch.email ?? a.email, phone: patch.phone ?? a.phone, avatar: has ? avatar : a.avatar });
        if (i) Object.assign(i, { name: patch.name ?? i.name, email: patch.email ?? i.email, phone: patch.phone ?? i.phone, bio: patch.bio ?? i.bio, avatar: has ? avatar : i.avatar });
        if (s) Object.assign(s, { name: patch.name ?? s.name, email: patch.email ?? s.email, phone: patch.phone ?? s.phone, avatar: has ? avatar : s.avatar });
      });
      return send(() => api.patch('/me', patch), "Couldn't save your profile");
    },
    updatePrefs(userId: string, prefs: UserPrefs) {
      apply((d) => { d.prefs[userId] = prefs; });
      void send(() => api.put('/me/prefs', prefs), "Couldn't save your preferences");
    },
  };
}

export type Actions = ReturnType<typeof makeActions>;
export type SessionStatus = 'loading' | 'ready' | 'signed_out' | 'error';

interface Store {
  data: AppData;
  user: AuthUser | null;
  status: SessionStatus;
  loadError: string | null;
  actions: Actions;
  /** Load the signed-in user's data (after sign-in). */
  load: () => Promise<AuthUser | null>;
  signOut: () => Promise<void>;
  /** Avatar URLs by person id. */
  avatars: Record<string, string>;
  /** True while changes are still being saved. */
  saving: boolean;
}

const Ctx = createContext<Store | null>(null);
const POLL_MS = 30_000;

export function AppStoreProvider({ children }: { children: ReactNode }) {
  const toast = useToast();
  const [data, setData] = useState<AppData>(emptyData);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [status, setStatus] = useState<SessionStatus>('loading');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const dataRef = useRef(data);
  const userRef = useRef(user);
  userRef.current = user;

  // sync machinery
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const pending = useRef(0);
  const version = useRef(0);
  const refreshTimer = useRef<number>();
  const toastRef = useRef(toast);
  toastRef.current = toast;

  const apply = useCallback((fn: Mutator) => {
    const next = structuredClone(dataRef.current);
    fn(next);
    dataRef.current = next;
    version.current++;
    setData(next);
    return next;
  }, []);

  const fetchData = useCallback(async () => {
    const started = version.current;
    const { me, ...rest } = await api.get<Bootstrap>('/bootstrap');
    // a local change happened while loading: this snapshot is stale, the next refresh will pick it up
    if (version.current !== started || pending.current > 0) return me;
    dataRef.current = rest;
    setData(rest);
    setUser((u) => (u && u.id === me.id && u.name === me.name && u.email === me.email && u.title === me.title ? u : me));
    return me;
  }, []);

  const refresh = useCallback((delay = 400) => {
    window.clearTimeout(refreshTimer.current);
    refreshTimer.current = window.setTimeout(() => {
      if (!userRef.current) return;
      if (pending.current > 0) { refresh(delay); return; }
      fetchData().catch(() => { /* transient: the next poll will retry */ });
    }, delay);
  }, [fetchData]);

  const send = useCallback<Sync['send']>((call, failTitle) => {
    pending.current++;
    setSaving(true);
    const run = queue.current.then(call);
    queue.current = run.catch(() => undefined);
    return run
      .then(() => true)
      .catch((e) => {
        if (failTitle) toastRef.current.error(failTitle, errorMessage(e));
        return false;
      })
      .finally(() => {
        pending.current--;
        if (pending.current === 0) { setSaving(false); version.current++; refresh(300); }
      });
  }, [refresh]);

  const actions = useMemo(() => makeActions(apply, () => dataRef.current, () => userRef.current, { send, refresh }), [apply, send, refresh]);

  const load = useCallback(async () => {
    try {
      setLoadError(null);
      const me = await fetchData();
      setUser(me);
      setStatus('ready');
      return me;
    } catch (e) {
      const msg = errorMessage(e);
      setLoadError(msg);
      setStatus('error');
      throw e;
    }
  }, [fetchData]);

  const reset = useCallback(() => {
    dataRef.current = emptyData();
    setData(dataRef.current);
    setUser(null);
    setStatus('signed_out');
  }, []);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut().catch(() => {});
    reset();
  }, [reset]);

  // restore an existing session on first load, and react to sign-in/out in other tabs
  useEffect(() => {
    let live = true;
    void supabase.auth.getSession().then(({ data: s }) => {
      if (!live) return;
      if (s.session) load().catch(() => {});
      else setStatus('signed_out');
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT' || (!session && event !== 'INITIAL_SESSION')) reset();
    });
    const onUnauthorized = () => { void supabase.auth.getSession().then(({ data: s }) => { if (!s.session) reset(); }); };
    window.addEventListener('skillnest:unauthorized', onUnauthorized);
    return () => { live = false; sub.subscription.unsubscribe(); window.removeEventListener('skillnest:unauthorized', onUnauthorized); };
  }, [load, reset]);

  // keep data fresh: poll while visible, refresh on focus
  useEffect(() => {
    if (status !== 'ready') return;
    const tick = () => { if (document.visibilityState === 'visible') refresh(0); };
    const t = window.setInterval(tick, POLL_MS);
    window.addEventListener('focus', tick);
    return () => { window.clearInterval(t); window.removeEventListener('focus', tick); };
  }, [status, refresh]);

  // warn before leaving with unsaved changes in flight
  useEffect(() => {
    if (!saving) return;
    const h = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [saving]);

  const avatars = useMemo(() => {
    const out: Record<string, string> = {};
    for (const p of [...data.admins, ...data.instructors, ...data.students]) if (p.avatar) out[p.id] = p.avatar;
    return out;
  }, [data]);

  // keep the header name in sync with profile edits
  const shownUser = useMemo(() => {
    if (!user) return null;
    const p = findPerson(data, user.id);
    return p && (p.name !== user.name || p.email !== user.email) ? { ...user, name: p.name, email: p.email } : user;
  }, [data, user]);

  const value = useMemo<Store>(() => ({ data, user: shownUser, status, loadError, actions, load, signOut, avatars, saving }), [data, shownUser, status, loadError, actions, load, signOut, avatars, saving]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore() {
  const s = useContext(Ctx);
  if (!s) throw new Error('useStore must be used inside AppStoreProvider');
  return s;
}

/** The signed-in user; only call inside role-protected routes. */
export function useMe() {
  const { user } = useStore();
  if (!user) throw new Error('No authenticated user');
  return user;
}

export { defaultPrefs };
