export type Role = 'admin' | 'instructor' | 'student';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  title: string;
}

export interface Admin {
  id: string;
  name: string;
  email: string;
  phone: string;
  title: string;
  avatar?: string;
}

export interface Instructor {
  id: string;
  name: string;
  email: string;
  phone: string;
  specialization: string;
  bio: string;
  status: 'active' | 'on_leave';
  joinedAt: string;
  rating: number;
  avatar?: string;
}

export type StudentStatus = 'active' | 'inactive' | 'graduated';

export interface Enrollment {
  courseId: string;
  batchId: string;
  enrolledAt: string;
}

export interface Installment {
  id: string;
  dueDate: string;
  amount: number;
}

export interface Student {
  id: string;
  code: string;
  name: string;
  email: string;
  phone: string;
  address: string;
  status: StudentStatus;
  registeredAt: string;
  enrollments: Enrollment[];
  instructorId: string;
  feePlan: 'full' | 'installment';
  /** Total fee agreed (sum of enrolled course fees, after any discount). */
  totalFee: number;
  installments: Installment[];
  lastActiveAt: string;
  avatar?: string;
}

export type ResourceType = 'pdf' | 'pptx' | 'docx' | 'zip' | 'link';

export interface Resource {
  id: string;
  name: string;
  type: ResourceType;
  size: number; // bytes
  /** Path in the private Storage bucket. Absent for sample files without an upload. */
  path?: string;
}

/** A file attached to a submission, announcement or message. */
export interface FileRef {
  name: string;
  size: number;
  path?: string;
}

export interface Lesson {
  id: string;
  title: string;
  description: string;
  duration: number; // seconds
  videoName?: string;
  videoUrl?: string;
  status: 'published' | 'draft';
  preview: boolean;
  resources: Resource[];
}

export interface Module {
  id: string;
  title: string;
  description: string;
  visible: boolean;
  lessons: Lesson[];
}

export type CourseStatus = 'published' | 'draft' | 'archived';

export interface Course {
  id: string;
  title: string;
  description: string;
  category: string;
  theme: ThemeKey;
  instructorId: string;
  durationWeeks: number;
  fee: number;
  status: CourseStatus;
  visibility: 'public' | 'private';
  level: 'Beginner' | 'Intermediate' | 'Advanced';
  objectives: string[];
  requirements: string[];
  modules: Module[];
  createdAt: string;
  thumbnail?: string;
}

export type ThemeKey = 'indigo' | 'teal' | 'amber' | 'rose' | 'sky' | 'violet' | 'emerald';

export type BatchStatus = 'upcoming' | 'active' | 'completed';

export interface Batch {
  id: string;
  name: string;
  courseId: string;
  instructorId: string;
  startDate: string;
  endDate: string;
  days: string[];
  time: string;
  capacity: number;
  description: string;
  status: BatchStatus;
  room: string;
}

export type AttendanceMark = 'present' | 'absent' | 'late';
/** key: `${batchId}|${yyyy-mm-dd}` */
export type AttendanceBook = Record<string, Record<string, AttendanceMark>>;

export type PaymentMethod = 'Card' | 'Bank Transfer' | 'Cash' | 'PayPal';

export interface Payment {
  id: string;
  receiptNo: string;
  studentId: string;
  courseId: string;
  amount: number;
  method: PaymentMethod;
  date: string;
  reference: string;
  note?: string;
}

export interface Announcement {
  id: string;
  title: string;
  body: string; // html
  authorId: string;
  courseId?: string;
  batchId?: string;
  audience: 'everyone' | 'students' | 'instructors';
  category: 'general' | 'live_class' | 'reminder' | 'update' | 'resource';
  link?: string;
  attachments: FileRef[];
  createdAt: string;
  scheduledFor?: string;
  status: 'published' | 'scheduled' | 'draft';
  readBy: string[];
  pinned?: boolean;
}

export interface Assignment {
  id: string;
  title: string;
  description: string;
  instructions: string;
  courseId: string;
  moduleId: string;
  batchId: string;
  deadline: string;
  maxMarks: number;
  fileTypes: string[];
  resources: Resource[];
  status: 'active' | 'closed' | 'draft';
  createdBy: string;
  createdAt: string;
}

export type SubmissionStatus = 'submitted' | 'under_review' | 'graded' | 'late';

export interface Submission {
  id: string;
  assignmentId: string;
  studentId: string;
  submittedAt: string;
  files: FileRef[];
  githubUrl?: string;
  projectUrl?: string;
  comments?: string;
  status: SubmissionStatus;
  late: boolean;
  marks?: number;
  feedback?: string;
  gradedAt?: string;
}

export interface Message {
  id: string;
  senderId: string;
  text: string;
  at: string;
  attachment?: FileRef;
}

export interface Conversation {
  id: string;
  participants: [string, string];
  courseId?: string;
  messages: Message[];
  lastRead: Record<string, string>;
}

export type NotificationCategory = 'course' | 'announcement' | 'deadline' | 'message' | 'fee' | 'achievement' | 'system';

export interface AppNotification {
  id: string;
  userId: string;
  category: NotificationCategory;
  title: string;
  body: string;
  at: string;
  read: boolean;
  link?: string;
}

export interface Certificate {
  id: string;
  studentId: string;
  courseId: string;
  instructorId: string;
  issuedAt: string;
  grade: string;
}

export interface LearningState {
  /** studentId -> completed lessonIds */
  completed: Record<string, string[]>;
  /** studentId -> courseId -> { lessonId, position seconds } */
  resume: Record<string, Record<string, { lessonId: string; position: number; at: string }>>;
  /** studentId -> lessonId -> note text */
  notes: Record<string, Record<string, string>>;
}

export interface ActivityItem {
  id: string;
  actorId: string;
  verb: string;
  target: string;
  at: string;
  kind: 'enroll' | 'payment' | 'submission' | 'lesson' | 'course' | 'batch' | 'announcement' | 'certificate';
}

export interface Discussion {
  id: string;
  lessonId: string;
  authorId: string;
  text: string;
  at: string;
}

export interface UserPrefs {
  emailNotifications: boolean;
  pushNotifications: boolean;
  weeklyDigest: boolean;
  categories: Record<NotificationCategory, boolean>;
}

export interface AppData {
  admins: Admin[];
  instructors: Instructor[];
  students: Student[];
  courses: Course[];
  batches: Batch[];
  attendance: AttendanceBook;
  payments: Payment[];
  announcements: Announcement[];
  assignments: Assignment[];
  submissions: Submission[];
  conversations: Conversation[];
  notifications: AppNotification[];
  certificates: Certificate[];
  learning: LearningState;
  activity: ActivityItem[];
  discussions: Discussion[];
  prefs: Record<string, UserPrefs>;
}

export interface Person {
  id: string;
  name: string;
  email: string;
  role: Role;
  subtitle: string;
}
