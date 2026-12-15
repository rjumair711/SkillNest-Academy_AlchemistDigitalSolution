# Supabase

- **`schema.sql`**: the full PostgreSQL schema: enums, 27 tables with constraints and indexes, reporting views, Row Level Security, and the two Storage buckets (`academy-files` private, `public-assets` public). Run it in the Supabase SQL editor, or from `backend/` with `npm run db:schema -- --yes`. It drops and recreates the SkillNest tables, so run it on a fresh project.
- **Seed data**: `backend/scripts/seed.ts` (run with `npm run seed` from `backend/`). It needs Auth admin access to create the demo users, so it runs in Node with the service role key from `backend/.env` instead of as plain SQL. It creates 2 admins, 5 instructors, 49 students, 7 courses with 23 modules and 68 lessons, 7 batches, attendance, installments and payments, assignments and submissions, announcements, conversations, notifications, certificates, and sample PDF study materials in Storage.

## Tables

| Group | Tables |
|---|---|
| People | `profiles` (links to `auth.users`, holds the role), `instructors`, `students`, `user_prefs` |
| Curriculum | `courses`, `modules`, `lessons`, `resources` |
| Operations | `batches`, `enrollments`, `attendance`, `installments`, `payments` |
| Learning | `assignments`, `submissions`, `lesson_progress`, `course_resume`, `lesson_notes`, `discussions`, `certificates` |
| Communication | `announcements`, `announcement_reads`, `conversations`, `conversation_reads`, `messages`, `notifications`, `activity` |
