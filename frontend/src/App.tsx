import { Component, lazy, type ComponentType, type ReactNode } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { SearchX, TriangleAlert } from 'lucide-react';
import { RequireRole, SessionGate } from '@/components/layout/AppShell';
import { Button, EmptyState } from '@/components/ui/primitives';
import { homeFor } from '@/services/authService';
import { useStore } from '@/store/AppStore';
import { ActivateAccountPage, ForgotPasswordPage, LoginPage, ResetPasswordPage, SessionExpiredPage, UnauthorizedPage, VerifyEmailPage } from '@/pages/auth/AuthPages';
import VerifyPage from '@/pages/public/VerifyPage';

/** Lazy-load a named export so each portal ships as its own chunk. */
function named<K extends string>(load: () => Promise<Record<K, ComponentType>>, key: K) {
  return lazy(() => load().then((m) => ({ default: m[key] })));
}
const AdminDashboard = lazy(() => import('@/pages/admin/AdminDashboard'));
const students = () => import('@/pages/admin/StudentPages');
const StudentsPage = named(students, 'StudentsPage');
const StudentFormPage = named(students, 'StudentFormPage');
const StudentDetailPage = named(students, 'StudentDetailPage');
const courses = () => import('@/pages/admin/CoursePages');
const CoursesPage = named(courses, 'CoursesPage');
const CourseFormPage = named(courses, 'CourseFormPage');
const InstructorsPage = named(courses, 'InstructorsPage');
const batches = () => import('@/pages/admin/BatchPages');
const BatchesPage = named(batches, 'BatchesPage');
const BatchDetailPage = named(batches, 'BatchDetailPage');
const AttendancePage = named(batches, 'AttendancePage');
const fees = () => import('@/pages/admin/FeePages');
const FeesPage = named(fees, 'FeesPage');
const FeeDetailPage = named(fees, 'FeeDetailPage');
const curriculum = () => import('@/pages/shared/CurriculumPages');
const CurriculumBuilder = named(curriculum, 'CurriculumBuilder');
const CoursePreview = named(curriculum, 'CoursePreview');
const CourseDetail = named(curriculum, 'CourseDetail');
const MessagesPage = lazy(() => import('@/pages/shared/MessagesPage'));
const AnnouncementsPage = lazy(() => import('@/pages/shared/AnnouncementsPage'));
const account = () => import('@/pages/shared/AccountPages');
const NotificationsPage = named(account, 'NotificationsPage');
const SettingsPage = named(account, 'SettingsPage');
const teach = () => import('@/pages/instructor/InstructorPages');
const InstructorDashboard = named(teach, 'InstructorDashboard');
const InstructorAssignments = named(teach, 'InstructorAssignments');
const AssignmentForm = named(teach, 'AssignmentForm');
const GradingWorkspace = named(teach, 'GradingWorkspace');
const StudentProgressPage = named(teach, 'StudentProgressPage');
const learn = () => import('@/pages/student/StudentPortal');
const StudentDashboard = named(learn, 'StudentDashboard');
const MyLearning = named(learn, 'MyLearning');
const CoursePlayer = named(learn, 'CoursePlayer');
const StudentAssignments = named(learn, 'StudentAssignments');
const StudentAssignmentDetail = named(learn, 'StudentAssignmentDetail');
const StudentFees = named(learn, 'StudentFees');
const Certificates = named(learn, 'Certificates');

function Home() {
  const { user, status } = useStore();
  if (status === 'loading' || status === 'error') return <SessionGate>{null}</SessionGate>;
  return <Navigate to={user ? homeFor(user.role) : '/login'} replace />;
}
const NotFound = () => <EmptyState icon={SearchX} title="Page not found" description="That link may be out of date." action={<Button to="/">Go to my dashboard</Button>} />;

class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (!this.state.failed) return this.props.children;
    return <div className="flex min-h-screen items-center justify-center"><EmptyState icon={TriangleAlert} title="This page ran into a problem" description="Reload to try again. Your saved changes are safe." action={<Button onClick={() => window.location.reload()}>Reload page</Button>} /></div>;
  }
}

const courseRoutes = (
  <>
    <Route path="courses" element={<CoursesPage />} />
    <Route path="courses/:id" element={<CourseDetail />} />
    <Route path="courses/:id/edit" element={<CourseFormPage key="edit" />} />
    <Route path="courses/:id/curriculum" element={<CurriculumBuilder />} />
    <Route path="courses/:id/preview" element={<CoursePreview />} />
    <Route path="batches" element={<BatchesPage />} />
    <Route path="batches/:id" element={<BatchDetailPage />} />
    <Route path="announcements" element={<AnnouncementsPage />} />
  </>
);
const commonRoutes = (
  <>
    <Route path="messages" element={<MessagesPage />} />
    <Route path="notifications" element={<NotificationsPage />} />
    <Route path="settings" element={<SettingsPage />} />
    <Route path="*" element={<NotFound />} />
  </>
);

export default function App() {
  return (
    <ErrorBoundary>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/verify-email" element={<VerifyEmailPage />} />
        <Route path="/activate" element={<ActivateAccountPage />} />
        <Route path="/unauthorized" element={<UnauthorizedPage />} />
        <Route path="/session-expired" element={<SessionExpiredPage />} />
        <Route path="/verify" element={<VerifyPage />} />
        <Route path="/verify/:certificateId" element={<VerifyPage />} />

        <Route path="/admin" element={<RequireRole role="admin" />}>
          <Route index element={<AdminDashboard />} />
          <Route path="students" element={<StudentsPage />} />
          <Route path="students/new" element={<StudentFormPage key="new" />} />
          <Route path="students/:id" element={<StudentDetailPage />} />
          <Route path="students/:id/edit" element={<StudentFormPage key="edit" />} />
          <Route path="instructors" element={<InstructorsPage />} />
          <Route path="courses/new" element={<CourseFormPage key="new" />} />
          <Route path="attendance" element={<AttendancePage />} />
          <Route path="fees" element={<FeesPage />} />
          <Route path="fees/:id" element={<FeeDetailPage />} />
          {courseRoutes}{commonRoutes}
        </Route>

        <Route path="/instructor" element={<RequireRole role="instructor" />}>
          <Route index element={<InstructorDashboard />} />
          <Route path="assignments" element={<InstructorAssignments />} />
          <Route path="assignments/new" element={<AssignmentForm key="new" />} />
          <Route path="assignments/:id" element={<GradingWorkspace />} />
          <Route path="assignments/:id/edit" element={<AssignmentForm key="edit" />} />
          <Route path="students" element={<StudentProgressPage />} />
          <Route path="students/:id" element={<StudentDetailPage />} />
          {courseRoutes}{commonRoutes}
        </Route>

        <Route path="/student" element={<RequireRole role="student" />}>
          <Route index element={<StudentDashboard />} />
          <Route path="learning" element={<MyLearning />} />
          <Route path="learn/:courseId" element={<CoursePlayer />} />
          <Route path="learn/:courseId/:lessonId" element={<CoursePlayer />} />
          <Route path="assignments" element={<StudentAssignments />} />
          <Route path="assignments/:id" element={<StudentAssignmentDetail />} />
          <Route path="certificates" element={<Certificates />} />
          <Route path="fees" element={<StudentFees />} />
          {commonRoutes}
        </Route>
        <Route path="*" element={<NotFound />} />
      </Routes>
    </ErrorBoundary>
  );
}
