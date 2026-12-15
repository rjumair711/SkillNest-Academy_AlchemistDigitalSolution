/**
 * Mock seed data for SkillNest.
 * Everything is generated relative to "now" so deadlines and schedules always look current.
 * This is the only place sample data is defined — pages read it through the store / services.
 */
import type {
  ActivityItem, Admin, AppData, AppNotification, Assignment, AttendanceBook, AttendanceMark, Batch, Certificate,
  Conversation, Course, Discussion, Instructor, Lesson, Module, Payment, PaymentMethod, Resource, Student, Submission, Announcement,
  UserPrefs,
} from '../../frontend/src/types';

// ---------- helpers ----------
function rng(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = rng(20261213);
const pick = <T,>(arr: T[]) => arr[Math.floor(rand() * arr.length)]!;
const between = (a: number, b: number) => Math.floor(a + rand() * (b - a + 1));

const NOW = new Date();
export const daysFromNow = (d: number, hour = 10, minute = 0) => {
  const x = new Date(NOW);
  x.setDate(x.getDate() + d);
  x.setHours(hour, minute, 0, 0);
  return x.toISOString();
};
const dayISO = (d: number) => daysFromNow(d).slice(0, 10);
const hoursAgo = (h: number) => new Date(NOW.getTime() - h * 3600_000).toISOString();

/** Short, openly licensed sample clips (Google's public test bucket) so seeded lessons play real video. */
const SAMPLE_VIDEOS = [
  'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4',
  'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4',
  'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerFun.mp4',
  'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerJoyrides.mp4',
  'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerMeltdowns.mp4',
];

let lessonSeq = 0;
const res = (name: string, type: Resource['type'], kb: number): Resource => ({ id: `r-${++lessonSeq}-${type}`, name, type, size: kb * 1024 });

function mod(prefix: string, idx: number, title: string, description: string, lessons: [string, number, string?][]): Module {
  return {
    id: `${prefix}-m${idx}`,
    title,
    description,
    visible: true,
    lessons: lessons.map(([t, min, desc], i): Lesson => ({
      id: `${prefix}-m${idx}-l${i + 1}`,
      title: t,
      description: desc ?? `In this lesson we cover ${t.toLowerCase()} with practical, real-world examples and a short guided exercise you can complete alongside the video.`,
      duration: min * 60 + between(0, 50),
      videoName: `${t.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.mp4`,
      videoUrl: SAMPLE_VIDEOS[(idx + i) % SAMPLE_VIDEOS.length],
      status: 'published',
      preview: idx === 1 && i === 0,
      resources: i % 2 === 0
        ? [res(`${t} — Notes.pdf`, 'pdf', between(300, 2400)), res(`${t} — Slides.pptx`, 'pptx', between(1200, 6000))]
        : [res(`${t} — Starter Code.zip`, 'zip', between(40, 900))],
    })),
  };
}

// ---------- people ----------
export const ADMINS: Admin[] = [
  { id: 'u-admin', name: 'Daniel Reyes', email: 'admin@skillnest.io', phone: '+1 (415) 555-0110', title: 'Academy Director' },
  { id: 'u-ops', name: 'Hannah Lee', email: 'hannah.lee@skillnest.io', phone: '+1 (415) 555-0114', title: 'Operations Manager' },
];

const INSTRUCTORS: Instructor[] = [
  { id: 'i-priya', name: 'Priya Sharma', email: 'priya@skillnest.io', phone: '+1 (415) 555-0131', specialization: 'Full-Stack JavaScript', bio: 'Former senior engineer at a fintech scale-up. 9 years building production web apps with React and Node.', status: 'active', joinedAt: daysFromNow(-720), rating: 4.9 },
  { id: 'i-marcus', name: 'Marcus Chen', email: 'marcus.chen@skillnest.io', phone: '+1 (415) 555-0132', specialization: 'Python & Cloud', bio: 'Automation engineer and AWS certified architect who loves turning tedious workflows into scripts.', status: 'active', joinedAt: daysFromNow(-610), rating: 4.8 },
  { id: 'i-elena', name: 'Elena Rossi', email: 'elena.rossi@skillnest.io', phone: '+1 (415) 555-0133', specialization: 'Product & UX Design', bio: 'Product designer with a decade of experience across SaaS, health-tech and e-commerce.', status: 'active', joinedAt: daysFromNow(-540), rating: 4.9 },
  { id: 'i-james', name: 'James Okafor', email: 'james.okafor@skillnest.io', phone: '+1 (415) 555-0134', specialization: 'Growth Marketing', bio: 'Growth lead who has managed seven-figure ad budgets and built content engines from scratch.', status: 'active', joinedAt: daysFromNow(-400), rating: 4.7 },
  { id: 'i-aisha', name: 'Aisha Khan', email: 'aisha.khan@skillnest.io', phone: '+1 (415) 555-0135', specialization: 'Data Analytics', bio: 'Analytics consultant specialising in SQL, dashboards and helping teams make data-informed decisions.', status: 'on_leave', joinedAt: daysFromNow(-200), rating: 4.8 },
];

// ---------- courses ----------
const COURSES: Course[] = [
  {
    id: 'c-web', title: 'Full-Stack Web Development', category: 'Web Development', theme: 'indigo', instructorId: 'i-priya',
    description: 'Go from HTML fundamentals to deploying production-ready full-stack apps with React, Node.js and PostgreSQL.',
    durationWeeks: 24, fee: 1800, status: 'published', visibility: 'public', level: 'Beginner', createdAt: daysFromNow(-300),
    objectives: ['Build responsive, accessible interfaces with HTML, CSS and Tailwind', 'Write modern JavaScript and TypeScript with confidence', 'Create REST APIs with Node.js and Express', 'Ship full-stack React applications to the cloud'],
    requirements: ['A laptop with 8GB+ RAM', 'Basic computer literacy', 'No prior coding experience required'],
    modules: [
      mod('web', 1, 'Web Foundations', 'How the web works, semantic HTML and modern CSS layout.', [['How the Web Works', 12], ['Semantic HTML5', 18], ['CSS Box Model & Flexbox', 24], ['CSS Grid Layouts', 21]]),
      mod('web', 2, 'JavaScript Essentials', 'Core language features, the DOM and asynchronous programming.', [['Variables, Types & Operators', 16], ['Functions & Scope', 22], ['Working with the DOM', 26], ['Events & Event Delegation', 19], ['Promises & Async/Await', 28]]),
      mod('web', 3, 'Backend with Node.js', 'Build and test REST APIs with Express and PostgreSQL.', [['Node.js Runtime Basics', 17], ['Building REST APIs with Express', 31], ['Connecting PostgreSQL', 27], ['Authentication with JWT', 33]]),
      mod('web', 4, 'Modern React', 'Component architecture, hooks, routing and state management.', [['Thinking in Components', 20], ['State & Hooks Deep Dive', 29], ['Routing with React Router', 18], ['Data Fetching Patterns', 24]]),
      mod('web', 5, 'Capstone & Deployment', 'Plan, build and deploy your full-stack capstone project.', [['Planning Your Capstone', 14], ['CI/CD Pipelines', 22], ['Deploying to the Cloud', 25]]),
    ],
  },
  {
    id: 'c-python', title: 'Python Programming & Automation', category: 'Programming', theme: 'teal', instructorId: 'i-marcus',
    description: 'Learn Python from scratch and automate real-world tasks — files, spreadsheets, web scraping and APIs.',
    durationWeeks: 16, fee: 1200, status: 'published', visibility: 'public', level: 'Beginner', createdAt: daysFromNow(-280),
    objectives: ['Master Python syntax and data structures', 'Automate file and spreadsheet workflows', 'Scrape and process web data', 'Integrate third-party APIs'],
    requirements: ['A laptop running Windows, macOS or Linux', 'Curiosity and patience'],
    modules: [
      mod('py', 1, 'Python Fundamentals', 'Syntax, control flow and core data types.', [['Installing Python & VS Code', 10], ['Variables and Data Types', 18], ['Control Flow', 20], ['Functions', 22]]),
      mod('py', 2, 'Data Structures', 'Lists, dictionaries, sets and comprehensions.', [['Lists & Tuples', 19], ['Dictionaries & Sets', 21], ['Comprehensions', 16]]),
      mod('py', 3, 'Automation in Practice', 'Files, Excel, scraping and scheduling.', [['Working with Files', 23], ['Automating Excel with openpyxl', 27], ['Web Scraping with BeautifulSoup', 30], ['Calling REST APIs', 24]]),
      mod('py', 4, 'Final Project', 'Design and build an automation tool.', [['Project Brief', 9], ['Packaging & Distribution', 18]]),
    ],
  },
  {
    id: 'c-uiux', title: 'UI/UX Design Fundamentals', category: 'Design', theme: 'rose', instructorId: 'i-elena',
    description: 'Master the end-to-end product design process — research, wireframing, visual design and prototyping in Figma.',
    durationWeeks: 12, fee: 1400, status: 'published', visibility: 'public', level: 'Beginner', createdAt: daysFromNow(-260),
    objectives: ['Run user research and synthesise insights', 'Create wireframes and high-fidelity UI', 'Build interactive prototypes in Figma', 'Present and defend design decisions'],
    requirements: ['A free Figma account', 'No prior design experience required'],
    modules: [
      mod('ux', 1, 'Design Thinking', 'The double-diamond process and problem framing.', [['What is UX Design?', 11], ['The Design Thinking Process', 17], ['Framing the Problem', 15]]),
      mod('ux', 2, 'User Research', 'Interviews, personas and journey maps.', [['Planning User Interviews', 21], ['Building Personas', 18], ['Journey Mapping', 22]]),
      mod('ux', 3, 'Wireframing & IA', 'Information architecture and low-fidelity design.', [['Information Architecture', 19], ['Sketching & Wireframes', 24], ['Usability Heuristics', 20]]),
      mod('ux', 4, 'Visual Design & Prototyping', 'Typography, colour, components and prototypes.', [['Typography & Colour', 26], ['Design Systems in Figma', 31], ['Interactive Prototyping', 28]]),
    ],
  },
  {
    id: 'c-dm', title: 'Digital Marketing Strategy', category: 'Marketing', theme: 'amber', instructorId: 'i-james',
    description: 'Plan and execute data-driven campaigns across search, social, email and content.',
    durationWeeks: 10, fee: 950, status: 'published', visibility: 'public', level: 'Beginner', createdAt: daysFromNow(-220),
    objectives: ['Build a full-funnel marketing strategy', 'Run paid search and social campaigns', 'Measure performance with analytics'],
    requirements: ['Basic familiarity with social media platforms'],
    modules: [
      mod('dm', 1, 'Marketing Foundations', 'Positioning, audiences and funnels.', [['The Modern Marketing Funnel', 14], ['Audience & Positioning', 18]]),
      mod('dm', 2, 'Search & SEO', 'Organic and paid search.', [['SEO Fundamentals', 25], ['Google Ads Essentials', 27]]),
      mod('dm', 3, 'Social & Content', 'Content engines and paid social.', [['Content Strategy', 20], ['Paid Social Campaigns', 23], ['Email Marketing', 19]]),
      mod('dm', 4, 'Analytics', 'Measurement and optimisation.', [['Google Analytics 4', 26], ['Reporting & Optimisation', 21]]),
    ],
  },
  {
    id: 'c-data', title: 'Data Analytics with SQL & Power BI', category: 'Data', theme: 'sky', instructorId: 'i-aisha',
    description: 'Query, model and visualise business data. Build dashboards stakeholders actually use.',
    durationWeeks: 14, fee: 1350, status: 'published', visibility: 'public', level: 'Intermediate', createdAt: daysFromNow(-120),
    objectives: ['Write analytical SQL queries', 'Model data for reporting', 'Build interactive Power BI dashboards'],
    requirements: ['Comfort with spreadsheets', 'Windows machine for Power BI Desktop'],
    modules: [
      mod('da', 1, 'SQL Foundations', 'SELECT, filtering and joins.', [['Relational Databases 101', 15], ['Filtering & Sorting', 18], ['Joins Explained', 26]]),
      mod('da', 2, 'Analytical SQL', 'Aggregations and window functions.', [['GROUP BY & Aggregates', 22], ['Window Functions', 29]]),
      mod('da', 3, 'Power BI', 'Modelling and dashboard design.', [['Power Query', 24], ['Data Modelling & DAX', 32], ['Dashboard Design', 21]]),
    ],
  },
  {
    id: 'c-react', title: 'Advanced React & TypeScript', category: 'Web Development', theme: 'violet', instructorId: 'i-priya',
    description: 'Scalable React architecture, advanced patterns, performance and type-safe APIs.',
    durationWeeks: 8, fee: 900, status: 'draft', visibility: 'private', level: 'Advanced', createdAt: daysFromNow(-30),
    objectives: ['Design scalable component architecture', 'Use advanced TypeScript generics', 'Profile and optimise React apps'],
    requirements: ['Solid React fundamentals', '6+ months JavaScript experience'],
    modules: [
      mod('rx', 1, 'Advanced Patterns', 'Compound components, render props and hooks.', [['Compound Components', 22], ['Custom Hook Design', 25]]),
      mod('rx', 2, 'TypeScript for React', 'Generics, utility types and inference.', [['Typing Props & State', 19], ['Generic Components', 27]]),
    ],
  },
  {
    id: 'c-cloud', title: 'Cloud Fundamentals with AWS', category: 'Cloud', theme: 'emerald', instructorId: 'i-marcus',
    description: 'Core AWS services, networking and cost-aware architecture for beginners.',
    durationWeeks: 6, fee: 700, status: 'archived', visibility: 'private', level: 'Beginner', createdAt: daysFromNow(-500),
    objectives: ['Understand core AWS services', 'Deploy a simple web application'],
    requirements: ['Basic networking knowledge'],
    modules: [mod('aws', 1, 'AWS Core', 'Compute, storage and IAM.', [['IAM & Security', 18], ['EC2 & S3', 24]])],
  },
];
// Draft lessons in the new course, for realistic builder states
COURSES[5]!.modules[1]!.lessons[1]!.status = 'draft';

// ---------- batches ----------
const BATCHES: Batch[] = [
  { id: 'b-web-04', name: 'Web Development — Batch 04', courseId: 'c-web', instructorId: 'i-priya', startDate: dayISO(-70), endDate: dayISO(98), days: ['Mon', 'Wed', 'Fri'], time: '6:00 PM – 8:00 PM', capacity: 30, description: 'Evening cohort for working professionals switching into software engineering.', status: 'active', room: 'Lab A / Live' },
  { id: 'b-py-02', name: 'Python Programming — Batch 02', courseId: 'c-python', instructorId: 'i-marcus', startDate: dayISO(-42), endDate: dayISO(70), days: ['Tue', 'Thu'], time: '7:00 PM – 9:00 PM', capacity: 25, description: 'Hands-on Python automation cohort with weekly code reviews.', status: 'active', room: 'Lab B / Live' },
  { id: 'b-ux-03', name: 'UI/UX Design — Batch 03', courseId: 'c-uiux', instructorId: 'i-elena', startDate: dayISO(-35), endDate: dayISO(49), days: ['Tue', 'Thu', 'Sat'], time: '10:00 AM – 12:00 PM', capacity: 20, description: 'Studio-style design cohort with live critiques and a portfolio project.', status: 'active', room: 'Design Studio' },
  { id: 'b-dm-01', name: 'Digital Marketing — Batch 01', courseId: 'c-dm', instructorId: 'i-james', startDate: dayISO(-56), endDate: dayISO(14), days: ['Mon', 'Thu'], time: '5:30 PM – 7:30 PM', capacity: 25, description: 'Inaugural marketing cohort focused on campaign execution.', status: 'active', room: 'Room 204 / Live' },
  { id: 'b-data-01', name: 'Data Analytics — Batch 01', courseId: 'c-data', instructorId: 'i-aisha', startDate: dayISO(12), endDate: dayISO(110), days: ['Sat', 'Sun'], time: '9:00 AM – 12:00 PM', capacity: 24, description: 'Weekend cohort for analysts and finance professionals.', status: 'upcoming', room: 'Lab B' },
  { id: 'b-web-03', name: 'Web Development — Batch 03', courseId: 'c-web', instructorId: 'i-priya', startDate: dayISO(-250), endDate: dayISO(-82), days: ['Mon', 'Wed', 'Fri'], time: '6:00 PM – 8:00 PM', capacity: 30, description: 'Graduated evening cohort.', status: 'completed', room: 'Lab A' },
  { id: 'b-py-01', name: 'Python Programming — Batch 01', courseId: 'c-python', instructorId: 'i-marcus', startDate: dayISO(-210), endDate: dayISO(-98), days: ['Tue', 'Thu'], time: '7:00 PM – 9:00 PM', capacity: 25, description: 'First Python cohort — graduated.', status: 'completed', room: 'Lab B' },
];

// ---------- students ----------
const FIRST = ['Liam', 'Sofia', 'Noah', 'Mia', 'Ethan', 'Zara', 'Lucas', 'Chloe', 'Omar', 'Isla', 'Mateo', 'Ava', 'Ryan', 'Leah', 'Kai', 'Nora', 'Arjun', 'Grace', 'Diego', 'Hana', 'Samuel', 'Elif', 'Jonah', 'Maya', 'Felix', 'Amara', 'Theo', 'Layla', 'Adrian', 'Yuki', 'Caleb', 'Ines', 'Victor', 'Fatima', 'Owen', 'Clara', 'Hugo', 'Naomi', 'Ibrahim', 'Ruby', 'Leo', 'Priyanka', 'Marco', 'Sara', 'Daniel', 'Jade', 'Tomás', 'Aria'];
const LAST = ['Patel', 'Nguyen', 'Garcia', 'Johnson', 'Kim', 'Hassan', 'Silva', 'Murphy', 'Ali', 'Novak', 'Rivera', 'Thompson', 'Okoye', 'Schmidt', 'Tanaka', 'Bennett', 'Mehta', 'Lopez', 'Andersen', 'Costa', 'Wright', 'Yilmaz', 'Brooks', 'Fernandes'];
const STREETS = ['Maple Ave', 'Oak Street', 'Pine Road', 'Cedar Lane', 'Elm Street', 'Harbor Blvd', 'Mission St', 'Valencia St'];
const CITIES = ['San Francisco, CA', 'Oakland, CA', 'San Jose, CA', 'Berkeley, CA', 'Palo Alto, CA'];

const courseById = (id: string) => COURSES.find((c) => c.id === id)!;
const batchById = (id: string) => BATCHES.find((b) => b.id === id)!;

const ALEX: Student = {
  id: 's-alex', code: 'SN-24-0001', name: 'Alex Morgan', email: 'alex.morgan@skillnest.io', phone: '+1 (415) 555-0187',
  address: '742 Valencia St, San Francisco, CA', status: 'active', registeredAt: daysFromNow(-230), instructorId: 'i-priya',
  enrollments: [
    { courseId: 'c-web', batchId: 'b-web-04', enrolledAt: daysFromNow(-84) },
    { courseId: 'c-uiux', batchId: 'b-ux-03', enrolledAt: daysFromNow(-45) },
    { courseId: 'c-python', batchId: 'b-py-01', enrolledAt: daysFromNow(-225) },
  ],
  feePlan: 'installment', totalFee: 1800 + 1400 + 1200,
  installments: [
    { id: 'in-a1', dueDate: dayISO(-225), amount: 1200 },
    { id: 'in-a2', dueDate: dayISO(-84), amount: 900 },
    { id: 'in-a3', dueDate: dayISO(-45), amount: 700 },
    { id: 'in-a4', dueDate: dayISO(-14), amount: 600 },
    { id: 'in-a5', dueDate: dayISO(9), amount: 500 },
    { id: 'in-a6', dueDate: dayISO(39), amount: 500 },
  ],
  lastActiveAt: hoursAgo(1),
};

const batchPlan: [string, number][] = [
  ['b-web-04', 13], ['b-py-02', 9], ['b-ux-03', 8], ['b-dm-01', 7], ['b-data-01', 4], ['b-web-03', 4], ['b-py-01', 3],
];

const STUDENTS: Student[] = [ALEX];
let nameIdx = 0;
batchPlan.forEach(([batchId, count]) => {
  const b = batchById(batchId);
  const course = courseById(b.courseId);
  for (let i = 0; i < count; i++) {
    const first = FIRST[nameIdx % FIRST.length]!;
    const last = LAST[(nameIdx * 7 + 3) % LAST.length]!;
    nameIdx++;
    const offset = Math.round((new Date(b.startDate).getTime() - NOW.getTime()) / 86400000);
    const enrolledDay = offset - between(2, 30);
    const plan: Student['feePlan'] = rand() < 0.45 ? 'full' : 'installment';
    const installments = plan === 'full'
      ? [{ id: `in-${nameIdx}-1`, dueDate: dayISO(enrolledDay), amount: course.fee }]
      : [0, 1, 2].map((k) => ({ id: `in-${nameIdx}-${k + 1}`, dueDate: dayISO(enrolledDay + k * 30), amount: Math.round(course.fee / 3) + (k === 2 ? course.fee - Math.round(course.fee / 3) * 3 : 0) }));
    const status: Student['status'] = b.status === 'completed' ? 'graduated' : rand() < 0.07 ? 'inactive' : 'active';
    STUDENTS.push({
      id: `s-${nameIdx}`,
      code: `SN-24-${String(nameIdx + 1).padStart(4, '0')}`,
      name: `${first} ${last}`,
      email: `${first.toLowerCase().replace('á', 'a')}.${last.toLowerCase()}@student.skillnest.io`,
      phone: `+1 (${pick(['415', '510', '408', '650'])}) 555-${String(between(1000, 9999))}`,
      address: `${between(10, 990)} ${pick(STREETS)}, ${pick(CITIES)}`,
      status,
      registeredAt: daysFromNow(enrolledDay - between(0, 6)),
      enrollments: [{ courseId: b.courseId, batchId, enrolledAt: daysFromNow(enrolledDay) }],
      instructorId: b.instructorId,
      feePlan: plan,
      totalFee: course.fee,
      installments,
      lastActiveAt: status === 'active' ? hoursAgo(between(1, 160)) : hoursAgo(between(300, 2000)),
    });
  }
});

// ---------- payments ----------
const METHODS: PaymentMethod[] = ['Card', 'Bank Transfer', 'Card', 'PayPal', 'Cash'];
const PAYMENTS: Payment[] = [];
let receipt = 1040;
STUDENTS.forEach((s) => {
  const course = s.enrollments[0]!.courseId;
  s.installments.forEach((inst, k) => {
    const due = new Date(inst.dueDate).getTime();
    if (due > NOW.getTime()) return; // future installments not yet paid
    // a few students are behind on their latest installment
    const behind = s.id !== 's-alex' && k > 0 && k === s.installments.length - 1 ? rand() < 0.45 : s.id !== 's-alex' && k > 0 && rand() < 0.12;
    if (behind) return;
    if (s.id === 's-alex' && inst.id === 'in-a4') return; // Alex has one overdue installment
    const paidAt = new Date(due - between(0, 4) * 86400000);
    paidAt.setHours(between(9, 18), between(0, 59));
    PAYMENTS.push({
      id: `p-${receipt}`, receiptNo: `RCPT-${new Date(paidAt).getFullYear()}-${receipt++}`, studentId: s.id,
      courseId: s.id === 's-alex' ? (k === 0 ? 'c-python' : k === 1 ? 'c-web' : k === 2 ? 'c-uiux' : 'c-web') : course,
      amount: inst.amount, method: pick(METHODS), date: paidAt.toISOString(),
      reference: `TXN${between(100000, 999999)}${String.fromCharCode(65 + between(0, 25))}`,
    });
  });
});

// ---------- learning progress ----------
const allLessons = (c: Course) => c.modules.flatMap((m) => m.lessons);
const completed: Record<string, string[]> = {};
const resume: AppData['learning']['resume'] = {};
STUDENTS.forEach((s) => {
  const ids: string[] = [];
  resume[s.id] = {};
  s.enrollments.forEach((e) => {
    const b = batchById(e.batchId);
    const lessons = allLessons(courseById(e.courseId));
    let ratio: number;
    if (b.status === 'completed') ratio = 1;
    else if (b.status === 'upcoming') ratio = 0;
    else {
      const elapsed = (NOW.getTime() - new Date(b.startDate).getTime()) / (new Date(b.endDate).getTime() - new Date(b.startDate).getTime());
      ratio = Math.min(1, Math.max(0, elapsed + (rand() - 0.5) * 0.35));
    }
    if (s.id === 's-alex') ratio = e.courseId === 'c-web' ? 0.42 : e.courseId === 'c-uiux' ? 0.25 : 1;
    if (s.status === 'inactive') ratio *= 0.4;
    const n = Math.round(lessons.length * ratio);
    ids.push(...lessons.slice(0, n).map((l) => l.id));
    const next = lessons[Math.min(n, lessons.length - 1)];
    if (next && ratio > 0) resume[s.id]![e.courseId] = { lessonId: next.id, position: ratio < 1 ? between(60, 400) : 0, at: hoursAgo(between(1, 72)) };
  });
  completed[s.id] = ids;
});
resume['s-alex']!['c-web']!.at = hoursAgo(2);

// ---------- attendance ----------
const DAYNAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const ATTENDANCE: AttendanceBook = {};
BATCHES.filter((b) => b.status === 'active').forEach((b) => {
  const roster = STUDENTS.filter((s) => s.enrollments.some((e) => e.batchId === b.id));
  const propensity: Record<string, number> = {};
  roster.forEach((s, i) => { propensity[s.id] = s.id === 's-alex' ? 0.93 : s.status === 'inactive' ? 0.45 : i % 6 === 4 ? 0.64 : 0.82 + rand() * 0.16; });
  for (let d = -63; d <= -1; d++) {
    const date = new Date(NOW); date.setDate(date.getDate() + d);
    if (new Date(b.startDate) > date) continue;
    if (!b.days.includes(DAYNAMES[date.getDay()]!)) continue;
    const key = `${b.id}|${dayISO(d)}`;
    ATTENDANCE[key] = {};
    roster.forEach((s) => {
      const r = rand();
      const p = propensity[s.id]!;
      const mark: AttendanceMark = r < p ? 'present' : r < p + (1 - p) * 0.35 ? 'late' : 'absent';
      ATTENDANCE[key]![s.id] = mark;
    });
  }
});

// ---------- assignments ----------
const ASSIGNMENTS: Assignment[] = [
  { id: 'a-web-1', title: 'Responsive Portfolio Landing Page', courseId: 'c-web', moduleId: 'web-m1', batchId: 'b-web-04', deadline: daysFromNow(-49, 23, 59), maxMarks: 100, fileTypes: ['.zip', '.pdf'], status: 'closed', createdBy: 'i-priya', createdAt: daysFromNow(-60),
    description: 'Design and build a responsive personal portfolio landing page using semantic HTML and modern CSS layout.',
    instructions: 'Use semantic HTML5 elements throughout.\nImplement layout with Flexbox and CSS Grid — no frameworks.\nThe page must be fully responsive from 360px to 1440px.\nInclude a hero, projects grid, about section and contact form.\nDeploy to GitHub Pages and submit the repository link.',
    resources: [res('Portfolio Brief.pdf', 'pdf', 420), res('Design Reference.zip', 'zip', 3200)] },
  { id: 'a-web-2', title: 'JavaScript DOM To-Do Application', courseId: 'c-web', moduleId: 'web-m2', batchId: 'b-web-04', deadline: daysFromNow(-6, 23, 59), maxMarks: 100, fileTypes: ['.zip'], status: 'active', createdBy: 'i-priya', createdAt: daysFromNow(-20),
    description: 'Build an interactive to-do application with vanilla JavaScript, persisting tasks in localStorage.',
    instructions: 'Add, edit, complete and delete tasks.\nFilter by All / Active / Completed.\nPersist tasks in localStorage.\nUse event delegation for list interactions.\nWrite clean, commented, modular code.',
    resources: [res('To-Do Requirements.pdf', 'pdf', 310), res('Starter Files.zip', 'zip', 96)] },
  { id: 'a-web-3', title: 'REST API with Express & PostgreSQL', courseId: 'c-web', moduleId: 'web-m3', batchId: 'b-web-04', deadline: daysFromNow(4, 23, 59), maxMarks: 100, fileTypes: ['.zip', '.pdf', '.md'], status: 'active', createdBy: 'i-priya', createdAt: daysFromNow(-5),
    description: 'Create a RESTful API for a bookstore with full CRUD endpoints, validation and a PostgreSQL database.',
    instructions: 'Implement CRUD endpoints for books and authors.\nValidate request bodies and return proper status codes.\nUse parameterised queries to prevent SQL injection.\nDocument your endpoints in a README.\nInclude a Postman collection or HTTP file for testing.',
    resources: [res('API Specification.pdf', 'pdf', 520), res('Database Schema.docx', 'docx', 88)] },
  { id: 'a-web-4', title: 'React Component Library', courseId: 'c-web', moduleId: 'web-m4', batchId: 'b-web-04', deadline: daysFromNow(16, 23, 59), maxMarks: 50, fileTypes: ['.zip'], status: 'active', createdBy: 'i-priya', createdAt: daysFromNow(-1),
    description: 'Build a small, documented library of reusable React components (Button, Modal, Tabs, Toast).',
    instructions: 'Components must be accessible and keyboard friendly.\nExpose a clear props API for each component.\nInclude a demo page showing each component state.',
    resources: [res('Component Specs.pdf', 'pdf', 260)] },
  { id: 'a-ux-1', title: 'User Persona & Journey Map', courseId: 'c-uiux', moduleId: 'ux-m2', batchId: 'b-ux-03', deadline: daysFromNow(2, 23, 59), maxMarks: 50, fileTypes: ['.pdf', '.fig', '.png'], status: 'active', createdBy: 'i-elena', createdAt: daysFromNow(-8),
    description: 'Synthesise your interview notes into two personas and an end-to-end journey map for a grocery delivery app.',
    instructions: 'Create two distinct personas grounded in your research notes.\nMap one persona\'s journey across five stages.\nHighlight pain points and opportunities.\nExport as PDF and share your Figma link.',
    resources: [res('Persona Template.pdf', 'pdf', 180), res('Interview Notes Sample.docx', 'docx', 64)] },
  { id: 'a-ux-2', title: 'Wireframe a Mobile Banking App', courseId: 'c-uiux', moduleId: 'ux-m3', batchId: 'b-ux-03', deadline: daysFromNow(-12, 23, 59), maxMarks: 50, fileTypes: ['.pdf', '.png'], status: 'closed', createdBy: 'i-elena', createdAt: daysFromNow(-24),
    description: 'Produce low-fidelity wireframes for the core flows of a mobile banking application.',
    instructions: 'Cover onboarding, account overview and transfer flows.\nAnnotate key interactions.\nApply at least three usability heuristics and explain them.',
    resources: [res('Wireframe Kit.zip', 'zip', 2400)] },
  { id: 'a-py-1', title: 'File Organizer Script', courseId: 'c-python', moduleId: 'py-m3', batchId: 'b-py-02', deadline: daysFromNow(-3, 23, 59), maxMarks: 100, fileTypes: ['.py', '.zip'], status: 'active', createdBy: 'i-marcus', createdAt: daysFromNow(-14),
    description: 'Write a script that organises a messy downloads folder into categorised sub-folders.',
    instructions: 'Group files by extension into folders.\nHandle name collisions safely.\nAdd a --dry-run flag.\nInclude a README with usage examples.',
    resources: [res('Sample Folder.zip', 'zip', 1200)] },
  { id: 'a-py-0', title: 'Automation Capstone', courseId: 'c-python', moduleId: 'py-m4', batchId: 'b-py-01', deadline: daysFromNow(-110, 23, 59), maxMarks: 100, fileTypes: ['.zip'], status: 'closed', createdBy: 'i-marcus', createdAt: daysFromNow(-140),
    description: 'Design and ship an automation tool that solves a real problem in your daily workflow.',
    instructions: 'Solve a real, repetitive task.\nPackage the tool with clear install instructions.\nRecord a 3-minute demo video.',
    resources: [] },
];

// ---------- submissions ----------
const SUBMISSIONS: Submission[] = [];
const feedbackBank = [
  'Excellent work — clean structure and great attention to responsive details. Consider extracting repeated styles into utility classes.',
  'Solid submission. Your logic is correct; focus on naming and splitting larger functions into smaller ones.',
  'Good effort. A few edge cases are not handled — review the requirements checklist and test with empty inputs.',
  'Very strong work. The documentation is clear and the code is easy to follow. Well done!',
];
ASSIGNMENTS.forEach((a) => {
  const roster = STUDENTS.filter((s) => s.enrollments.some((e) => e.batchId === a.batchId) && s.status !== 'inactive');
  const deadline = new Date(a.deadline).getTime();
  roster.forEach((s, i) => {
    if (s.id === 's-alex' && (a.id === 'a-web-3' || a.id === 'a-web-4' || a.id === 'a-ux-1')) return;
    const isPast = deadline < NOW.getTime();
    if (!isPast && (i % 3 !== 0)) return; // only some early submissions for open assignments
    if (isPast && s.id !== 's-alex' && rand() < 0.08) return; // missing submission
    const late = isPast && s.id !== 's-alex' && rand() < 0.12;
    const submittedAt = new Date(late ? deadline + between(2, 40) * 3600_000 : Math.min(deadline, NOW.getTime()) - between(3, 96) * 3600_000).toISOString();
    const graded = a.status === 'closed' || (a.id === 'a-web-2' && i % 3 === 0) || (s.id === 's-alex' && a.id === 'a-web-2');
    const marks = graded ? Math.round(a.maxMarks * (0.62 + rand() * 0.36)) : undefined;
    SUBMISSIONS.push({
      id: `sub-${a.id}-${s.id}`, assignmentId: a.id, studentId: s.id, submittedAt,
      files: [{ name: `${s.name.split(' ')[0]!.toLowerCase()}-${a.id}.zip`, size: between(80, 4000) * 1024 }],
      githubUrl: `https://github.com/${s.name.toLowerCase().replace(/[^a-z]/g, '')}/${a.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      projectUrl: a.courseId === 'c-web' ? `https://${s.name.split(' ')[0]!.toLowerCase()}-${a.id}.netlify.app` : undefined,
      comments: i % 2 === 0 ? 'I added a few extra features beyond the brief — happy to get feedback on structure.' : undefined,
      status: graded ? 'graded' : late ? 'late' : i % 4 === 1 ? 'under_review' : 'submitted',
      late,
      marks: s.id === 's-alex' && marks !== undefined ? Math.round(a.maxMarks * (a.id === 'a-web-2' ? 0.88 : 0.92)) : marks,
      feedback: graded ? (s.id === 's-alex' ? feedbackBank[3] : pick(feedbackBank)) : undefined,
      gradedAt: graded ? new Date(Math.min(deadline + between(24, 96) * 3600_000, NOW.getTime() - 3600_000)).toISOString() : undefined,
    });
  });
});

// ---------- certificates ----------
const CERTIFICATES: Certificate[] = [
  { id: 'SN-CERT-PY01-7K4Q', studentId: 's-alex', courseId: 'c-python', instructorId: 'i-marcus', issuedAt: daysFromNow(-95), grade: 'Distinction' },
  ...STUDENTS.filter((s) => s.status === 'graduated').map((s, i): Certificate => {
    const e = s.enrollments[0]!;
    const b = batchById(e.batchId);
    return { id: `SN-CERT-${e.courseId === 'c-web' ? 'WD03' : 'PY01'}-${(4821 + i * 137).toString(36).toUpperCase()}`, studentId: s.id, courseId: e.courseId, instructorId: b.instructorId, issuedAt: daysFromNow(e.courseId === 'c-web' ? -78 : -95), grade: i % 3 === 0 ? 'Distinction' : 'Merit' };
  }),
];

// ---------- announcements ----------
const ANNOUNCEMENTS: Announcement[] = [
  { id: 'an-1', title: 'Live Q&A: Express & PostgreSQL this Friday', authorId: 'i-priya', courseId: 'c-web', batchId: 'b-web-04', audience: 'students', category: 'live_class', link: 'https://meet.skillnest.io/web04-qa',
    body: '<p>Hi everyone! We\'ll run a <b>live Q&amp;A</b> on Friday focused on the REST API assignment.</p><ul><li>Bring your questions about routing and validation</li><li>We\'ll live-debug two submissions</li></ul><p>The session will be recorded.</p>',
    attachments: [], createdAt: hoursAgo(5), status: 'published', readBy: ['s-alex', 's-1', 's-2', 's-3', 's-4', 's-6', 's-7'], pinned: true },
  { id: 'an-2', title: 'Holiday schedule for the last two weeks of December', authorId: 'u-admin', audience: 'everyone', category: 'general',
    body: '<p>The academy will be closed from <b>December 24 to January 1</b>. Live classes resume on January 2. Recorded lessons and the learning portal remain available throughout the break.</p>',
    attachments: [{ name: 'Holiday Calendar 2026.pdf', size: 180 * 1024 }], createdAt: hoursAgo(28), status: 'published', readBy: ['s-alex', 'i-priya', 'i-marcus', 's-1', 's-5', 's-9', 's-14', 's-15', 's-20', 's-22', 's-25'] },
  { id: 'an-3', title: 'Persona assignment due Thursday', authorId: 'i-elena', courseId: 'c-uiux', batchId: 'b-ux-03', audience: 'students', category: 'reminder',
    body: '<p>Friendly reminder that the <b>User Persona &amp; Journey Map</b> assignment is due this Thursday at 11:59 PM. Use the template in the resources tab.</p>',
    attachments: [], createdAt: hoursAgo(20), status: 'published', readBy: ['s-23', 's-24'] },
  { id: 'an-4', title: 'New module unlocked: Modern React', authorId: 'i-priya', courseId: 'c-web', batchId: 'b-web-04', audience: 'students', category: 'update',
    body: '<p>Module 4 is now live with four new lessons covering components, hooks, routing and data fetching. Start with <i>Thinking in Components</i>.</p>',
    attachments: [], createdAt: hoursAgo(76), status: 'published', readBy: ['s-alex', 's-1', 's-2', 's-3', 's-4', 's-5', 's-6', 's-8', 's-9', 's-10'] },
  { id: 'an-5', title: 'Data Analytics Batch 01 — orientation', authorId: 'u-admin', courseId: 'c-data', batchId: 'b-data-01', audience: 'students', category: 'general',
    body: '<p>Welcome to SkillNest! Orientation takes place on the first Saturday of the batch at 9:00 AM. Please install Power BI Desktop beforehand.</p>',
    attachments: [{ name: 'Setup Guide.pdf', size: 640 * 1024 }], createdAt: daysFromNow(-1), scheduledFor: daysFromNow(9, 9), status: 'scheduled', readBy: [] },
  { id: 'an-6', title: 'Instructor sync: Q1 curriculum review', authorId: 'u-admin', audience: 'instructors', category: 'general',
    body: '<p>Please review your course outlines before our curriculum sync next Wednesday. Flag any outdated lessons in the builder.</p>',
    attachments: [], createdAt: hoursAgo(50), status: 'published', readBy: ['i-priya', 'i-elena'] },
  { id: 'an-7', title: 'Python scraping cheat-sheet', authorId: 'i-marcus', courseId: 'c-python', batchId: 'b-py-02', audience: 'students', category: 'resource',
    body: '<p>Attached is a one-page cheat-sheet for BeautifulSoup selectors and request headers.</p>',
    attachments: [{ name: 'BeautifulSoup Cheat-sheet.pdf', size: 210 * 1024 }], createdAt: hoursAgo(100), status: 'published', readBy: ['s-14', 's-15', 's-16'] },
];

// ---------- conversations ----------
const conv = (id: string, a: string, b: string, courseId: string | undefined, msgs: [string, string, number][], readA = true): Conversation => {
  const messages = msgs.map(([sender, text, hAgo], i) => ({ id: `${id}-m${i}`, senderId: sender, text, at: hoursAgo(hAgo) }));
  const last = messages[messages.length - 1]!.at;
  return { id, participants: [a, b], courseId, messages, lastRead: { [a]: readA ? last : hoursAgo(999), [b]: last } };
};
const CONVERSATIONS: Conversation[] = [
  conv('cv-1', 's-alex', 'i-priya', 'c-web', [
    ['s-alex', 'Hi Priya! For the REST API assignment, should we include pagination on the /books endpoint?', 30],
    ['i-priya', 'Great question — pagination is optional but it will earn bonus marks. Use limit and offset query params.', 28],
    ['s-alex', 'Perfect, thank you. Also, is it okay to use Prisma instead of raw SQL?', 27],
    ['i-priya', 'For this one please stick to parameterised SQL with pg — we cover ORMs later in the course.', 3],
    ['i-priya', 'Also, I reviewed your to-do app. Really nice use of event delegation 👏', 2.5],
  ], false),
  conv('cv-2', 's-alex', 'i-elena', 'c-uiux', [
    ['i-elena', 'Hi Alex, I loved your wireframes last week. Would you be open to presenting them in Saturday\'s critique?', 50],
    ['s-alex', 'Absolutely, I\'d be happy to! I\'ll prepare a short walkthrough.', 48],
    ['i-elena', 'Wonderful. Keep it to about 5 minutes and focus on the transfer flow.', 47],
  ]),
  conv('cv-3', 's-alex', 'u-admin', undefined, [
    ['u-admin', 'Hi Alex, just a reminder that your 4th installment of $600 is now overdue. You can pay via card or bank transfer.', 70],
    ['s-alex', 'Thanks Daniel — I\'ll clear it this week.', 66],
  ]),
  conv('cv-4', 'i-priya', 'u-admin', undefined, [
    ['u-admin', 'Hi Priya, can you share the capstone rubric for Batch 04 by Friday?', 26],
    ['i-priya', 'Sure, I\'ll upload it to the course resources tomorrow.', 24],
    ['u-admin', 'Great, also the Advanced React course needs final review before we publish.', 4],
  ], false),
  conv('cv-5', 'i-priya', 's-1', 'c-web', [
    ['s-1', 'Hi! I\'m stuck connecting to Postgres locally — getting ECONNREFUSED.', 8],
    ['i-priya', 'Check that the service is running and your port is 5432. Share your .env (without secrets) if it persists.', 7],
    ['s-1', 'That was it, the service wasn\'t running. Thanks!', 6],
  ]),
  conv('cv-6', 'i-priya', 's-3', 'c-web', [
    ['s-3', 'Could I get a 24h extension on the to-do assignment? I was sick this week.', 40],
  ], false),
  conv('cv-7', 'u-admin', 'i-marcus', undefined, [
    ['i-marcus', 'Batch 02 attendance has dipped on Thursdays — might be worth moving the slot to Wednesday.', 12],
    ['u-admin', 'Thanks for flagging. Let me check room availability.', 11],
  ]),
  conv('cv-8', 'u-admin', 's-14', undefined, [
    ['s-14', 'Hello, could I switch from the full payment to an installment plan?', 9],
  ], false),
];

// ---------- notifications ----------
const n = (userId: string, category: AppNotification['category'], title: string, body: string, hAgo: number, read: boolean, link?: string): AppNotification =>
  ({ id: `n-${userId}-${title.length}-${hAgo}`, userId, category, title, body, at: hoursAgo(hAgo), read, link });
const NOTIFICATIONS: AppNotification[] = [
  n('s-alex', 'message', 'New message from Priya Sharma', 'Also, I reviewed your to-do app. Really nice use of event delegation 👏', 2.5, false, '/student/messages'),
  n('s-alex', 'announcement', 'Live Q&A: Express & PostgreSQL this Friday', 'Priya Sharma posted a live class link for Web Development — Batch 04.', 5, false, '/student/notifications'),
  n('s-alex', 'deadline', 'Assignment due in 2 days', 'User Persona & Journey Map is due Thursday at 11:59 PM.', 8, false, '/student/assignments/a-ux-1'),
  n('s-alex', 'course', 'Your assignment was graded', 'JavaScript DOM To-Do Application — 88/100.', 20, true, '/student/assignments/a-web-2'),
  n('s-alex', 'fee', 'Installment overdue', 'Your installment of $600 was due 14 days ago.', 30, false, '/student/fees'),
  n('s-alex', 'course', 'New module unlocked', 'Modern React is now available in Full-Stack Web Development.', 76, true, '/student/learning'),
  n('s-alex', 'achievement', 'Certificate issued 🎉', 'Your Python Programming & Automation certificate is ready.', 95 * 24, true, '/student/certificates'),
  n('i-priya', 'course', '6 new submissions', 'JavaScript DOM To-Do Application has new submissions awaiting review.', 6, false, '/instructor/assignments/a-web-2'),
  n('i-priya', 'message', 'Extension request from a student', 'Could I get a 24h extension on the to-do assignment?', 40, false, '/instructor/messages'),
  n('i-priya', 'message', 'New message from Daniel Reyes', 'The Advanced React course needs final review before we publish.', 4, false, '/instructor/messages'),
  n('i-priya', 'system', 'Low attendance alert', '2 students in Web Development — Batch 04 are below 75% attendance.', 30, true, '/instructor/students'),
  n('u-admin', 'fee', 'Pending dues increased', 'Several installment payments became overdue this week.', 3, false, '/admin/fees'),
  n('u-admin', 'course', 'New enrollment', 'Data Analytics — Batch 01 received 2 new enrollments.', 10, false, '/admin/students'),
  n('u-admin', 'message', 'New message from a student', 'Hello, could I switch from the full payment to an installment plan?', 9, false, '/admin/messages'),
  n('u-admin', 'system', 'Batch ending soon', 'Digital Marketing — Batch 01 ends in 14 days.', 26, true, '/admin/batches/b-dm-01'),
];

// ---------- activity ----------
const ACTIVITY: ActivityItem[] = [
  { id: 'ac-1', actorId: 's-alex', verb: 'completed lesson', target: 'Promises & Async/Await', at: hoursAgo(2), kind: 'lesson' },
  { id: 'ac-2', actorId: 's-5', verb: 'submitted', target: 'JavaScript DOM To-Do Application', at: hoursAgo(3.5), kind: 'submission' },
  { id: 'ac-3', actorId: 's-14', verb: 'paid an installment for', target: 'Python Programming & Automation', at: hoursAgo(5), kind: 'payment' },
  { id: 'ac-4', actorId: 'i-priya', verb: 'published an announcement in', target: 'Web Development — Batch 04', at: hoursAgo(5), kind: 'announcement' },
  { id: 'ac-5', actorId: 's-39', verb: 'enrolled in', target: 'Data Analytics — Batch 01', at: hoursAgo(10), kind: 'enroll' },
  { id: 'ac-6', actorId: 'i-elena', verb: 'graded 4 submissions in', target: 'Wireframe a Mobile Banking App', at: hoursAgo(22), kind: 'submission' },
  { id: 'ac-7', actorId: 's-23', verb: 'completed module', target: 'Design Thinking', at: hoursAgo(30), kind: 'lesson' },
  { id: 'ac-8', actorId: 'i-priya', verb: 'added 4 lessons to', target: 'Modern React', at: hoursAgo(76), kind: 'course' },
];

const DISCUSSIONS: Discussion[] = [
  { id: 'd-1', lessonId: 'web-m2-l5', authorId: 's-2', text: 'When would you use Promise.allSettled over Promise.all?', at: hoursAgo(30) },
  { id: 'd-2', lessonId: 'web-m2-l5', authorId: 'i-priya', text: 'allSettled when you want every result even if some fail — e.g. a dashboard loading several independent widgets.', at: hoursAgo(28) },
  { id: 'd-3', lessonId: 'web-m3-l1', authorId: 's-4', text: 'Is Node\'s event loop the same as the browser\'s?', at: hoursAgo(12) },
];

const defaultPrefs = (): UserPrefs => ({
  emailNotifications: true, pushNotifications: true, weeklyDigest: false,
  categories: { course: true, announcement: true, deadline: true, message: true, fee: true, achievement: true, system: true },
});

export function createSeed(): AppData {
  return structuredClone({
    admins: ADMINS,
    instructors: INSTRUCTORS,
    students: STUDENTS,
    courses: COURSES,
    batches: BATCHES,
    attendance: ATTENDANCE,
    payments: PAYMENTS,
    announcements: ANNOUNCEMENTS,
    assignments: ASSIGNMENTS,
    submissions: SUBMISSIONS,
    conversations: CONVERSATIONS,
    notifications: NOTIFICATIONS,
    certificates: CERTIFICATES,
    learning: { completed, resume, notes: { 's-alex': { 'web-m2-l5': 'Remember: await only pauses the async function, not the whole thread.' } } },
    activity: ACTIVITY,
    discussions: DISCUSSIONS,
    prefs: { 'u-admin': defaultPrefs(), 'i-priya': defaultPrefs(), 's-alex': defaultPrefs() },
  });
}

export { defaultPrefs };

/** Demo accounts used by mock authentication. Password for all: skillnest */
export const DEMO_ACCOUNTS = [
  { role: 'admin' as const, userId: 'u-admin', email: 'admin@skillnest.io', label: 'Admin', person: 'Daniel Reyes' },
  { role: 'instructor' as const, userId: 'i-priya', email: 'priya@skillnest.io', label: 'Instructor', person: 'Priya Sharma' },
  { role: 'student' as const, userId: 's-alex', email: 'alex.morgan@skillnest.io', label: 'Student', person: 'Alex Morgan' },
];
export const DEMO_PASSWORD = 'skillnest';
