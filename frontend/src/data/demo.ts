import type { AppData, UserPrefs } from '@/types';

/** Demo accounts created by `npm run seed` in /backend. Shown on the sign-in page for quick access. */
export const DEMO_ACCOUNTS = [
  { role: 'admin' as const, email: 'admin@skillnest.io', label: 'Admin', person: 'Daniel Reyes' },
  { role: 'instructor' as const, email: 'priya@skillnest.io', label: 'Instructor', person: 'Priya Sharma' },
  { role: 'student' as const, email: 'alex.morgan@skillnest.io', label: 'Student', person: 'Alex Morgan' },
];
/** Must match SEED_PASSWORD used when seeding. Hide the demo panel by setting VITE_SHOW_DEMO_ACCOUNTS=false. */
export const DEMO_PASSWORD = (import.meta.env.VITE_DEMO_PASSWORD as string | undefined) ?? 'SkillNest@2026';
export const SHOW_DEMO_ACCOUNTS = import.meta.env.VITE_SHOW_DEMO_ACCOUNTS !== 'false';

export const defaultPrefs = (): UserPrefs => ({
  emailNotifications: true, pushNotifications: true, weeklyDigest: false,
  categories: { course: true, announcement: true, deadline: true, message: true, fee: true, achievement: true, system: true },
});

export const emptyData = (): AppData => ({
  admins: [], instructors: [], students: [], courses: [], batches: [], attendance: {}, payments: [], announcements: [], assignments: [],
  submissions: [], conversations: [], notifications: [], certificates: [], learning: { completed: {}, resume: {}, notes: {} }, activity: [],
  discussions: [], prefs: {},
});
