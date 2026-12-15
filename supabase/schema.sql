-- =====================================================================
-- SkillNest — Training Academy LMS & Batch Operations Portal
-- Supabase PostgreSQL schema
--
-- Run this once in the Supabase SQL editor (or `psql "$DATABASE_URL" -f supabase/schema.sql`).
-- It is idempotent for a fresh project: it drops and recreates the app's own tables in
-- the `public` schema, and creates the two Storage buckets the app uses.
--
-- Security model
--   * Every table has Row Level Security enabled.
--   * The browser never queries tables directly: the Express API connects with the
--     database owner role / service role and enforces role-based access itself.
--   * The few policies below only let a signed-in user read their own profile,
--     notifications and certificates through PostgREST, as defence in depth.
--     Anonymous (anon key) access to every table is denied.
-- =====================================================================

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------
-- Clean slate (safe to re-run on a fresh project)
-- ---------------------------------------------------------------------
drop table if exists activity, discussions, lesson_notes, course_resume, lesson_progress, certificates,
  notifications, messages, conversation_reads, conversations, submissions, assignments, announcement_reads,
  announcements, payments, installments, attendance, enrollments, batches, resources, lessons, modules,
  courses, user_prefs, students, instructors, profiles cascade;
drop type if exists app_role, student_status, fee_plan, course_status, course_visibility, course_level,
  batch_status, attendance_mark, payment_method, announcement_audience, announcement_category,
  publish_status, assignment_status, submission_status, notification_category, resource_type,
  instructor_status, lesson_status cascade;

-- ---------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------
create type app_role              as enum ('admin', 'instructor', 'student');
create type instructor_status     as enum ('active', 'on_leave');
create type student_status        as enum ('active', 'inactive', 'graduated');
create type fee_plan              as enum ('full', 'installment');
create type course_status         as enum ('draft', 'published', 'archived');
create type course_visibility     as enum ('public', 'private');
create type course_level          as enum ('Beginner', 'Intermediate', 'Advanced');
create type lesson_status         as enum ('draft', 'published');
create type resource_type         as enum ('pdf', 'pptx', 'docx', 'zip', 'link');
create type batch_status          as enum ('upcoming', 'active', 'completed');
create type attendance_mark       as enum ('present', 'absent', 'late');
create type payment_method        as enum ('Card', 'Bank Transfer', 'Cash', 'PayPal');
create type announcement_audience as enum ('everyone', 'students', 'instructors');
create type announcement_category as enum ('general', 'live_class', 'reminder', 'update', 'resource');
create type publish_status        as enum ('published', 'scheduled', 'draft');
create type assignment_status     as enum ('active', 'closed', 'draft');
create type submission_status     as enum ('submitted', 'under_review', 'graded', 'late');
create type notification_category as enum ('course', 'announcement', 'deadline', 'message', 'fee', 'achievement', 'system');

-- ---------------------------------------------------------------------
-- People
-- ---------------------------------------------------------------------
-- One row per person. `auth_id` links to Supabase Auth (auth.users); `id` is the app's own key.
create table profiles (
  id          text primary key,
  auth_id     uuid unique references auth.users (id) on delete set null,
  role        app_role not null,
  name        text not null check (length(trim(name)) > 0),
  email       text not null,
  phone       text not null default '',
  title       text not null default '',          -- job title (admins) / display subtitle
  avatar_url  text,
  created_at  timestamptz not null default now()
);
create unique index profiles_email_key on profiles (lower(email));
create index profiles_role_idx on profiles (role);

create table instructors (
  profile_id      text primary key references profiles (id) on delete cascade,
  specialization  text not null default '',
  bio             text not null default '',
  status          instructor_status not null default 'active',
  joined_at       timestamptz not null default now(),
  rating          numeric(2,1) not null default 5.0 check (rating between 0 and 5)
);

create table students (
  profile_id      text primary key references profiles (id) on delete cascade,
  code            text not null unique,
  address         text not null default '',
  status          student_status not null default 'active',
  registered_at   timestamptz not null default now(),
  instructor_id   text references profiles (id) on delete set null,   -- mentor / primary instructor
  fee_plan        fee_plan not null default 'full',
  total_fee       numeric(12,2) not null default 0 check (total_fee >= 0),
  last_active_at  timestamptz not null default now()
);
create index students_status_idx on students (status);

create table user_prefs (
  profile_id  text primary key references profiles (id) on delete cascade,
  prefs       jsonb not null
);

-- ---------------------------------------------------------------------
-- Courses & curriculum
-- ---------------------------------------------------------------------
create table courses (
  id              text primary key,
  title           text not null check (length(trim(title)) > 0),
  description     text not null default '',
  category        text not null default '',
  theme           text not null default 'indigo',
  thumbnail_url   text,
  instructor_id   text references profiles (id) on delete set null,
  duration_weeks  int not null default 1 check (duration_weeks > 0),
  fee             numeric(12,2) not null default 0 check (fee >= 0),
  status          course_status not null default 'draft',
  visibility      course_visibility not null default 'private',
  level           course_level not null default 'Beginner',
  objectives      text[] not null default '{}',
  requirements    text[] not null default '{}',
  created_at      timestamptz not null default now()
);
create index courses_instructor_idx on courses (instructor_id);

create table modules (
  id           text primary key,
  course_id    text not null references courses (id) on delete cascade,
  title        text not null,
  description  text not null default '',
  visible      boolean not null default true,
  position     int not null default 0
);
create index modules_course_idx on modules (course_id, position);

create table lessons (
  id            text primary key,
  module_id     text not null references modules (id) on delete cascade,
  course_id     text not null references courses (id) on delete cascade,
  title         text not null,
  description   text not null default '',
  duration_sec  int not null default 0 check (duration_sec >= 0),
  video_name    text,
  -- Either an https URL (direct MP4/WebM, or an unlisted YouTube/Vimeo link)
  -- or `storage:<path>` for a file in the private `academy-files` bucket.
  video_url     text,
  status        lesson_status not null default 'draft',
  preview       boolean not null default false,
  position      int not null default 0
);
create index lessons_module_idx on lessons (module_id, position);
create index lessons_course_idx on lessons (course_id);

-- Study materials attached to a lesson or an assignment.
create table resources (
  id             text primary key,
  lesson_id      text references lessons (id) on delete cascade,
  assignment_id  text,  -- fk added after assignments is created
  name           text not null,
  type           resource_type not null default 'link',
  size_bytes     bigint not null default 0,
  storage_path   text,   -- path inside the `academy-files` bucket; null for sample files
  position       int not null default 0,
  check ((lesson_id is not null)::int + (assignment_id is not null)::int = 1)
);
create index resources_lesson_idx on resources (lesson_id);
create index resources_assignment_idx on resources (assignment_id);

-- ---------------------------------------------------------------------
-- Batches, enrollment & attendance
-- ---------------------------------------------------------------------
create table batches (
  id             text primary key,
  name           text not null,
  course_id      text not null references courses (id) on delete restrict,
  instructor_id  text references profiles (id) on delete set null,
  start_date     date not null,
  end_date       date not null,
  days           text[] not null default '{}',
  time           text not null default '',
  capacity       int not null default 30 check (capacity > 0),
  description    text not null default '',
  status         batch_status not null default 'upcoming',
  room           text not null default '',
  check (end_date >= start_date)
);
create index batches_course_idx on batches (course_id);
create index batches_instructor_idx on batches (instructor_id);

create table enrollments (
  student_id   text not null references students (profile_id) on delete cascade,
  course_id    text not null references courses (id) on delete cascade,
  batch_id     text not null references batches (id) on delete restrict,
  enrolled_at  timestamptz not null default now(),
  position     int not null default 0,   -- order shown on the student profile (0 = primary)
  primary key (student_id, course_id)
);
create index enrollments_batch_idx on enrollments (batch_id);

create table attendance (
  batch_id    text not null references batches (id) on delete cascade,
  session_on  date not null,
  student_id  text not null references students (profile_id) on delete cascade,
  mark        attendance_mark not null,
  marked_by   text references profiles (id) on delete set null,
  primary key (batch_id, session_on, student_id)
);
create index attendance_student_idx on attendance (student_id);

-- ---------------------------------------------------------------------
-- Fees
-- ---------------------------------------------------------------------
create table installments (
  id          text primary key,
  student_id  text not null references students (profile_id) on delete cascade,
  due_date    date not null,
  amount      numeric(12,2) not null check (amount >= 0)
);
create index installments_student_idx on installments (student_id, due_date);

create table payments (
  id           text primary key,
  receipt_no   text not null unique,
  student_id   text not null references students (profile_id) on delete cascade,
  course_id    text references courses (id) on delete set null,
  amount       numeric(12,2) not null check (amount > 0),
  method       payment_method not null,
  paid_at      timestamptz not null default now(),
  reference    text not null default '',
  note         text,
  recorded_by  text references profiles (id) on delete set null
);
create index payments_student_idx on payments (student_id, paid_at desc);

create sequence if not exists receipt_seq start 2000;

-- ---------------------------------------------------------------------
-- Announcements
-- ---------------------------------------------------------------------
create table announcements (
  id             text primary key,
  title          text not null,
  body           text not null default '',   -- sanitized HTML
  author_id      text references profiles (id) on delete set null,
  course_id      text references courses (id) on delete cascade,
  batch_id       text references batches (id) on delete cascade,
  audience       announcement_audience not null default 'students',
  category       announcement_category not null default 'general',
  link           text,
  attachments    jsonb not null default '[]',   -- [{name,size,path}]
  status         publish_status not null default 'published',
  scheduled_for  timestamptz,
  pinned         boolean not null default false,
  created_at     timestamptz not null default now()
);
create index announcements_batch_idx on announcements (batch_id);

create table announcement_reads (
  announcement_id  text not null references announcements (id) on delete cascade,
  profile_id       text not null references profiles (id) on delete cascade,
  read_at          timestamptz not null default now(),
  primary key (announcement_id, profile_id)
);

-- ---------------------------------------------------------------------
-- Assignments & submissions
-- ---------------------------------------------------------------------
create table assignments (
  id            text primary key,
  title         text not null,
  description   text not null default '',
  instructions  text not null default '',
  course_id     text not null references courses (id) on delete cascade,
  module_id     text references modules (id) on delete set null,
  batch_id      text not null references batches (id) on delete cascade,
  deadline      timestamptz not null,
  max_marks     int not null default 100 check (max_marks > 0),
  file_types    text[] not null default '{}',
  status        assignment_status not null default 'active',
  created_by    text references profiles (id) on delete set null,
  created_at    timestamptz not null default now()
);
create index assignments_batch_idx on assignments (batch_id);
alter table resources add constraint resources_assignment_fk foreign key (assignment_id) references assignments (id) on delete cascade;

create table submissions (
  id             text primary key,
  assignment_id  text not null references assignments (id) on delete cascade,
  student_id     text not null references students (profile_id) on delete cascade,
  submitted_at   timestamptz not null default now(),
  files          jsonb not null default '[]',   -- [{name,size,path}]
  github_url     text,
  project_url    text,
  comments       text,
  status         submission_status not null default 'submitted',
  late           boolean not null default false,
  marks          numeric(6,2),
  feedback       text,
  graded_at      timestamptz,
  graded_by      text references profiles (id) on delete set null,
  unique (assignment_id, student_id)
);
create index submissions_student_idx on submissions (student_id);

-- ---------------------------------------------------------------------
-- Messaging
-- ---------------------------------------------------------------------
create table conversations (
  id             text primary key,
  participant_a  text not null references profiles (id) on delete cascade,
  participant_b  text not null references profiles (id) on delete cascade,
  course_id      text references courses (id) on delete set null,
  created_at     timestamptz not null default now(),
  check (participant_a <> participant_b)
);
create unique index conversations_pair_key on conversations (least(participant_a, participant_b), greatest(participant_a, participant_b));

create table conversation_reads (
  conversation_id  text not null references conversations (id) on delete cascade,
  profile_id       text not null references profiles (id) on delete cascade,
  last_read_at     timestamptz not null default now(),
  primary key (conversation_id, profile_id)
);

create table messages (
  id               text primary key,
  conversation_id  text not null references conversations (id) on delete cascade,
  sender_id        text not null references profiles (id) on delete cascade,
  body             text not null default '',
  attachment       jsonb,   -- {name,size,path}
  created_at       timestamptz not null default now(),
  check (length(body) > 0 or attachment is not null)
);
create index messages_conversation_idx on messages (conversation_id, created_at);

-- ---------------------------------------------------------------------
-- Notifications, certificates, learning progress, activity
-- ---------------------------------------------------------------------
create table notifications (
  id          text primary key default ('n-' || replace(gen_random_uuid()::text, '-', '')),
  user_id     text not null references profiles (id) on delete cascade,
  category    notification_category not null,
  title       text not null,
  body        text not null default '',
  link        text,
  read        boolean not null default false,
  created_at  timestamptz not null default now()
);
create index notifications_user_idx on notifications (user_id, created_at desc);

create table certificates (
  id             text primary key,   -- public verification ID, e.g. SN-CERT-WEB-7K4Q
  student_id     text not null references students (profile_id) on delete cascade,
  course_id      text not null references courses (id) on delete cascade,
  instructor_id  text references profiles (id) on delete set null,
  issued_at      timestamptz not null default now(),
  grade          text not null default 'Pass',
  unique (student_id, course_id)
);

create table lesson_progress (
  student_id    text not null references students (profile_id) on delete cascade,
  lesson_id     text not null references lessons (id) on delete cascade,
  course_id     text not null references courses (id) on delete cascade,
  completed_at  timestamptz not null default now(),
  primary key (student_id, lesson_id)
);
create index lesson_progress_course_idx on lesson_progress (student_id, course_id);

create table course_resume (
  student_id  text not null references students (profile_id) on delete cascade,
  course_id   text not null references courses (id) on delete cascade,
  lesson_id   text not null references lessons (id) on delete cascade,
  position    int not null default 0,
  updated_at  timestamptz not null default now(),
  primary key (student_id, course_id)
);

create table lesson_notes (
  student_id  text not null references students (profile_id) on delete cascade,
  lesson_id   text not null references lessons (id) on delete cascade,
  body        text not null default '',
  updated_at  timestamptz not null default now(),
  primary key (student_id, lesson_id)
);

create table discussions (
  id          text primary key,
  lesson_id   text not null references lessons (id) on delete cascade,
  author_id   text not null references profiles (id) on delete cascade,
  body        text not null check (length(trim(body)) > 0),
  created_at  timestamptz not null default now()
);
create index discussions_lesson_idx on discussions (lesson_id);

create table activity (
  id          text primary key default ('ac-' || replace(gen_random_uuid()::text, '-', '')),
  actor_id    text references profiles (id) on delete cascade,
  verb        text not null,
  target      text not null,
  kind        text not null,
  created_at  timestamptz not null default now()
);
create index activity_created_idx on activity (created_at desc);

-- ---------------------------------------------------------------------
-- Reporting views (used by the analytics endpoint)
-- ---------------------------------------------------------------------
create or replace view v_student_fee_summary as
select s.profile_id as student_id,
       s.total_fee,
       coalesce(p.paid, 0) as paid,
       greatest(s.total_fee - coalesce(p.paid, 0), 0) as balance
from students s
left join (select student_id, sum(amount) as paid from payments group by student_id) p on p.student_id = s.profile_id;

create or replace view v_course_lesson_counts as
select c.id as course_id, count(l.id) as published_lessons
from courses c
left join modules m on m.course_id = c.id and m.visible
left join lessons l on l.module_id = m.id and l.status = 'published'
group by c.id;

-- ---------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['profiles','instructors','students','user_prefs','courses','modules','lessons','resources',
    'batches','enrollments','attendance','installments','payments','announcements','announcement_reads','assignments',
    'submissions','conversations','conversation_reads','messages','notifications','certificates','lesson_progress',
    'course_resume','lesson_notes','discussions','activity']
  loop
    execute format('alter table %I enable row level security', t);
  end loop;
end $$;

-- The views run with the privileges of the caller, so RLS on the base tables still applies.
alter view v_student_fee_summary set (security_invoker = true);
alter view v_course_lesson_counts set (security_invoker = true);

create or replace function current_profile_id() returns text
language sql stable security definer set search_path = public as $$
  select id from profiles where auth_id = auth.uid()
$$;

create policy "read own profile" on profiles for select to authenticated using (auth_id = auth.uid());
create policy "read own notifications" on notifications for select to authenticated using (user_id = current_profile_id());
create policy "read own certificates" on certificates for select to authenticated using (student_id = current_profile_id());

revoke all on all tables in schema public from anon;

-- ---------------------------------------------------------------------
-- Storage buckets
--   academy-files  (private): lesson videos, study materials, assignment files,
--                             submissions, announcement and message attachments.
--                             Served only through short-lived signed URLs from the API.
--   public-assets  (public) : course thumbnails and profile pictures.
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit)
values ('academy-files', 'academy-files', false, 524288000),
       ('public-assets', 'public-assets', true, 5242880)
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit;
