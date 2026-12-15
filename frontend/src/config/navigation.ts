import {
  Award, Bell, BookOpen, CalendarCheck, ClipboardList, CreditCard, GraduationCap, Layers, LayoutDashboard, LineChart, Megaphone, MessageSquare, Settings, Users, type LucideIcon,
} from 'lucide-react';
import type { Role } from '@/types';

export interface NavItem { label: string; to: string; icon: LucideIcon; badge?: 'messages' | 'notifications'; bottom?: boolean }
export interface NavGroup { label: string; items: NavItem[] }

export const NAVIGATION: Record<Role, NavGroup[]> = {
  admin: [
    { label: 'Overview', items: [{ label: 'Dashboard', to: '/admin', icon: LayoutDashboard }] },
    { label: 'Academy', items: [
      { label: 'Students', to: '/admin/students', icon: GraduationCap },
      { label: 'Instructors', to: '/admin/instructors', icon: Users },
      { label: 'Courses', to: '/admin/courses', icon: BookOpen },
      { label: 'Batches', to: '/admin/batches', icon: Layers },
      { label: 'Attendance', to: '/admin/attendance', icon: CalendarCheck },
    ] },
    { label: 'Operations', items: [
      { label: 'Fees & Payments', to: '/admin/fees', icon: CreditCard },
      { label: 'Announcements', to: '/admin/announcements', icon: Megaphone },
      { label: 'Messages', to: '/admin/messages', icon: MessageSquare, badge: 'messages' },
    ] },
    { label: 'Account', items: [{ label: 'Settings', to: '/admin/settings', icon: Settings }] },
  ],
  instructor: [
    { label: 'Overview', items: [{ label: 'Dashboard', to: '/instructor', icon: LayoutDashboard }] },
    { label: 'Teaching', items: [
      { label: 'My Courses', to: '/instructor/courses', icon: BookOpen },
      { label: 'My Batches', to: '/instructor/batches', icon: Layers },
      { label: 'Assignments', to: '/instructor/assignments', icon: ClipboardList },
      { label: 'Student Progress', to: '/instructor/students', icon: LineChart },
    ] },
    { label: 'Communication', items: [
      { label: 'Announcements', to: '/instructor/announcements', icon: Megaphone },
      { label: 'Messages', to: '/instructor/messages', icon: MessageSquare, badge: 'messages' },
    ] },
    { label: 'Account', items: [{ label: 'Settings', to: '/instructor/settings', icon: Settings }] },
  ],
  student: [
    { label: 'Learn', items: [
      { label: 'Dashboard', to: '/student', icon: LayoutDashboard, bottom: true },
      { label: 'My Learning', to: '/student/learning', icon: BookOpen, bottom: true },
      { label: 'Assignments', to: '/student/assignments', icon: ClipboardList, bottom: true },
      { label: 'Certificates', to: '/student/certificates', icon: Award },
    ] },
    { label: 'Stay in touch', items: [
      { label: 'Messages', to: '/student/messages', icon: MessageSquare, badge: 'messages', bottom: true },
      { label: 'Notifications', to: '/student/notifications', icon: Bell, badge: 'notifications' },
    ] },
    { label: 'Account', items: [
      { label: 'Fees & Payments', to: '/student/fees', icon: CreditCard },
      { label: 'Settings', to: '/student/settings', icon: Settings },
    ] },
  ],
};
