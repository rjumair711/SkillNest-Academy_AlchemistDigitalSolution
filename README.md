# SkillNest — Training Academy Course Management, LMS & Batch Operations Portal

SkillNest replaces the WhatsApp groups and spreadsheets a training academy runs on. **Admins**, **Instructors** and **Students** share one portal: admissions and batches, attendance, fee installments with PDF receipts, a course and lesson builder with video and study materials, a student course player, assignments and grading, verified PDF certificates, direct messaging, batch announcements, and analytics.

| | |
|---|---|
| **Live app (Vercel)** | [skill-nest-academy-alchemist-digita.vercel.app](https://skill-nest-academy-alchemist-digita.vercel.app) |
| **API (Render)** | [skillnest-academy.onrender.com/api/health](https://skillnest-academy.onrender.com/api/health) (free instance: the first request after it sleeps can take up to a minute) |
| **Public certificate check** | [/verify/SN-CERT-PY01-7K4Q](https://skill-nest-academy-alchemist-digita.vercel.app/verify/SN-CERT-PY01-7K4Q) |
| **Repository** | [rjumair711/SkillNest-Academy_AlchemistDigitalSolution](https://github.com/rjumair711/SkillNest-Academy_AlchemistDigitalSolution) |

## Submission checklist

| Requirement | Where |
|---|---|
| Full-stack source: frontend, backend API | [`frontend/`](frontend), [`backend/`](backend) |
| Supabase PostgreSQL schema | [`supabase/schema.sql`](supabase/schema.sql) |
| Seed data script | [`backend/scripts/seed.ts`](backend/scripts/seed.ts) (`npm run seed`) |
| No service_role keys or `.env` committed; clean env templates | [`backend/.env.example`](backend/.env.example), [`frontend/.env.example`](frontend/.env.example) |
| Public repository ending in `_AlchemistDigitalSolution` | [SkillNest-Academy_AlchemistDigitalSolution](https://github.com/rjumair711/SkillNest-Academy_AlchemistDigitalSolution) |
| Screenshots: admin dashboard, course & lesson builder, student video player, messaging inbox | [Screenshots](#screenshots) |
| Test logins for Admin, Instructor and Student | [Test login credentials](#test-login-credentials) |
| Live deployment link | [Live app](https://skill-nest-academy-alchemist-digita.vercel.app) |
| Setup instructions | [Setup](#setup) and [Deployment](#deployment) |

## Test login credentials

Every seeded account uses the password **`SkillNest@2026`**. The sign-in page also has one-click demo buttons.

| Role | Email | What to try |
|---|---|---|
| Admin | `admin@skillnest.io` | Dashboard analytics, add a student to a batch, record a payment and download the PDF receipt, attendance |
| Instructor | `priya@skillnest.io` | Course & lesson builder, upload a video, post an assignment, grade submissions, batch announcement |
| Student | `alex.morgan@skillnest.io` | Course player, mark lessons complete, submit an assignment, download a certificate, message the instructor |

## Screenshots

| Admin dashboard | Course & lesson builder |
|---|---|
| ![Admin dashboard](docs/screenshots/admin-dashboard.jpg) | ![Course and lesson builder](docs/screenshots/course-builder.jpg) |
| **Student video player** | **Messaging inbox** |
| ![Student video player](docs/screenshots/student-player.jpg) | ![Messaging inbox](docs/screenshots/messaging-inbox.jpg) |

## Features

### 1. Multi-role authentication, onboarding and batches
- Supabase Auth (email + password, JWT). The API verifies every request's access token and maps it to a profile with a role: `admin`, `instructor` or `student`. Role checks run on the server for every route, and record-level checks (an instructor only manages their own batches, a student only sees their own records) run in each handler.
- Password reset and account activation by email (`/forgot-password`, `/reset-password`, `/activate`). Deactivated students can't sign in.
- Admins register students (with an optional initial password, otherwise the student receives a "set your password" email), assign them to a batch such as **Web Development — Batch 04**, track attendance per class session, and manage the fee plan: **Full Paid**, **Installment Plan** or **Pending Dues** (overdue installments). Payments generate a receipt number and a downloadable **PDF receipt**.

### 2. Course & curriculum builder (admins and instructors)
- Courses with title, description, thumbnail (uploaded to the public bucket, or a generated cover), duration, fee, level, and **Draft / Published** status.
- Ordered **modules** and **lessons**, reorderable by drag and drop, including moving a lesson between modules.
- Lesson video: **upload** (stored in the private `academy-files` bucket and streamed through short-lived signed URLs) or a **video URL**: an unlisted YouTube or Vimeo link (embedded) or a direct MP4/WebM file. Lesson duration and order.
- **Study materials**: PDF, DOCX, PPTX and ZIP files in Supabase Storage.
- **Automatic unlock**: students enrolled in a course (through their batch) see every published lesson in its visible modules. Drafts and hidden modules are filtered out by the API, not just hidden in the UI. Publishing a lesson or module notifies enrolled students.

### 3. Student learning portal, assignments and certificates
- Student dashboard, **course player** with resume position, mark-as-complete, an overall **completion percentage bar**, private notes, lesson discussions and resource downloads.
- **Assignments**: instructors post module assignments with deadlines, marks and allowed file types. Students upload solution files and/or a GitHub or live project link, and can replace a submission until it's graded. Late submissions are flagged. Instructors grade with marks and feedback.
- **Certificates** are issued automatically by the server once a student has completed **100% of the published lessons** and **every assignment** for their batch is graded at or above `CERT_PASS_PERCENT` (default 50%). Grade: Distinction (≥ 85% average), Merit (≥ 70%) or Pass. Each certificate has a unique ID, a **PDF download** with a QR code, and a public **`/verify/:certificateId`** page that needs no sign-in.

### 4. Messaging, announcements and analytics
- **Direct 1-on-1 inbox** between students and their instructors or admins (who may message whom is enforced by the API), with attachments, unread counts, and notifications that deep-link to the thread.
- **Batch & course announcement feed**: admins post to everyone, instructors, or a batch; instructors post to their own batches. Categories include live class links and deadline reminders, with attachments, pinning, and **scheduled publishing** (a server job publishes them on time). Read receipts drive the **unread notification badges**.
- **Analytics** for admins (and instructors, scoped to their batches): total active students, published courses, batch completion rates, pending fee dues, recent student messages, enrollment and revenue trends. Also available as JSON from `GET /api/analytics/overview`.

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React 18, TypeScript, Vite, Tailwind CSS, React Router, Recharts, `@supabase/supabase-js` (auth only) |
| Backend | Node.js 22, Express 4, Zod validation, `pg` (pooled Postgres), PDFKit + `qrcode` (receipts, certificates), Helmet, CORS, rate limiting |
| Database | Supabase PostgreSQL: 27 tables, enums, constraints, indexes, reporting views, Row Level Security |
| Auth | Supabase Auth (JWT access tokens verified by the API) |
| Storage | Supabase Storage: private `academy-files` (signed URLs) and public `public-assets` buckets |
| Hosting | Vercel (frontend), Render (API), Supabase (database, auth, storage) |

```
Browser (React SPA) ──sign in──▶ Supabase Auth ──JWT──┐
        │                                              │
        ├──REST + Bearer JWT──▶ SkillNest API (Express) ┼──SQL──▶ Supabase Postgres (RLS on)
        │                        │ role + record checks │
        │                        └──service role──▶ Supabase Storage (signed upload / download URLs)
        └──PUT file to signed URL (direct upload, real progress)──▶ Supabase Storage
```

## Repository structure

```
frontend/              React + Vite web app
  src/services/api.ts    API client (auth header, errors, direct-to-Storage uploads, PDF downloads)
  src/store/AppStore.tsx Data store: loads /api/bootstrap, optimistic updates, ordered sync queue, polling
  src/pages/             admin, instructor, student, shared, auth and public (verify) screens
backend/               Express REST API
  src/routes/            people, courses, batches, fees, announcements, assignments, messages, learning, files, analytics, public
  src/services/          access rules, role-scoped bootstrap, certificates, notifications, PDFs, accounts
  scripts/seed.ts        demo data seed (Auth users, rows, sample PDFs in Storage)
  scripts/apply-schema.js  applies supabase/schema.sql
supabase/
  schema.sql             full PostgreSQL schema, RLS, views, storage buckets
docs/screenshots/      README screenshots
render.yaml            Render blueprint for the API
```

## Setup

**Requirements:** Node.js 22.9 or newer, and a Supabase project (the free tier works).

### 1. Create the database

1. Create a project at [supabase.com](https://supabase.com).
2. Open **SQL Editor**, paste the contents of [`supabase/schema.sql`](supabase/schema.sql) and run it. This creates the tables, enums, RLS and both Storage buckets.
   _Or_ from `backend/` once `.env` is filled in: `npm run db:schema -- --yes`.
3. **Authentication → URL Configuration:** set **Site URL** to your frontend URL and add `<frontend>/reset-password` and `<frontend>/activate` to **Redirect URLs** (plus `http://localhost:5173/**` for local development).

### 2. Run the API

```bash
cd backend
cp .env.example .env      # fill in DATABASE_URL, SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY, FRONTEND_URL
npm install
npm run seed              # demo accounts and data (use `npm run seed -- --reset` to start over)
npm run dev               # http://localhost:4000/api/health
```

Where the values come from:
- `DATABASE_URL`: Supabase → **Connect** → Connection string → **Session pooler** URI (port 5432), with your database password.
- `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`: Supabase → **Settings → API**. The service role key is a server-only secret.

### 3. Run the web app

```bash
cd frontend
cp .env.example .env      # VITE_API_URL=http://localhost:4000, VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY
npm install
npm run dev               # http://localhost:5173
```

## Deployment

**API on Render:** New → Blueprint → select this repository (uses [`render.yaml`](render.yaml)), then fill in the environment variables from `backend/.env.example`. Set `FRONTEND_URL` to the Vercel URL. Health check: `/api/health`.
_Railway works too: root directory `backend`, start command `npm start`, same variables._

**Frontend on Vercel:** Import the repository, set **Root Directory** to `frontend` (framework: Vite), and add `VITE_API_URL` (the Render URL), `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. `vercel.json` handles SPA routing for deep links such as `/verify/:id`.

**Afterwards:** add the Vercel URL to Supabase Auth's Site URL and Redirect URLs, and run `npm run seed` once against the production database from your machine.

> **Free-tier note:** Supabase's free plan caps uploads at 50 MB per file. Raise the global limit under Storage settings on a paid plan for longer lecture videos (the bucket allows up to 500 MB), or use unlisted YouTube/Vimeo links.

## Security

- `.env` files are git-ignored. Only `.env.example` templates are committed. The **service role key is used only by the API** and never reaches the browser.
- RLS is enabled on every table. The anon key can't read application data. The API connects server-side and enforces role and record-level access in every handler.
- Private files are served through signed URLs that expire after an hour, issued only after an access check (for example, only enrolled students can stream a course's videos).
- Uploads go straight to Storage via one-time signed upload URLs, which the API grants per folder and role, with size limits.
- Input is validated with Zod on the server. Announcement HTML is sanitized on the server and again when rendered. Rate limiting, Helmet headers and a CORS allow-list are on.

## API overview

All routes are under `/api` and require `Authorization: Bearer <supabase access token>` unless marked public.

| Area | Endpoints |
|---|---|
| Public | `GET /health`, `GET /public/certificates/:id` |
| Session | `GET /bootstrap` (role-scoped data), `PATCH /me`, `PUT /me/prefs` |
| Students (admin) | `POST /students`, `PATCH /students/:id`, `POST /students/:id/batch` |
| Instructors (admin) | `POST /instructors`, `PATCH /instructors/:id` |
| Courses (staff) | `POST /courses`, `PATCH /courses/:id`, `POST /courses/:id/modules`, `PATCH|DELETE /modules/:id`, `POST /modules/:id/lessons`, `PATCH|DELETE /lessons/:id`, `PUT /courses/:id/order` |
| Batches | `POST /batches`, `PATCH /batches/:id` (admin), `PUT /batches/:id/attendance/:date` (admin or batch instructor) |
| Fees | `POST /payments` (admin), `GET /payments/:id/receipt.pdf` (admin or the student) |
| Announcements | `POST /announcements`, `DELETE /announcements/:id` (staff), `POST /announcements/:id/read` |
| Assignments | `POST /assignments`, `PATCH /assignments/:id` (staff), `POST /assignments/:id/submissions` (student), `PATCH /submissions/:id/status`, `POST /submissions/:id/grade` (staff) |
| Messaging | `POST /conversations`, `POST /conversations/:id/messages`, `POST /conversations/:id/read`, `PATCH|DELETE /notifications/:id`, `POST /notifications/read-all` |
| Learning | `PUT /learning/:courseId/lessons/:lessonId`, `PUT /learning/:courseId/resume`, `PUT /learning/notes/:lessonId`, `POST /discussions` |
| Certificates | `GET /certificates/eligibility/:courseId` (student), `GET /certificates/:id/pdf` |
| Files | `POST /files/upload-url`, `GET /files/url?path=` |
| Analytics | `GET /analytics/overview` (staff) |
