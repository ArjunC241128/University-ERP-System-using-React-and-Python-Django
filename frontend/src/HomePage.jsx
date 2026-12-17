/**
 * IIUC ERP — Phase 1: Public Homepage
 * Stack: React + Tailwind CSS + Lucide React + Axios
 *
 * Install:  npm i react react-dom axios lucide-react
 * Tailwind: https://tailwindcss.com/docs/installation (Vite)
 * Font:     add to index.html <head>:
 *   <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap" rel="stylesheet">
 *   and in tailwind.config.js:  theme.extend.fontFamily.sans = ['Inter', 'system-ui', 'sans-serif']
 *
 * TYPOGRAPHY SCALE (used consistently on every section)
 *   Page title (H1)     text-5xl lg:text-6xl  font-extrabold
 *   Section title (H2)  text-4xl              font-bold
 *   Card title (H3)     text-2xl              font-semibold
 *   Eyebrow label       text-base uppercase   font-semibold tracking-widest
 *   Body / lead         text-xl               font-normal
 *   Body / card text    text-lg               font-normal
 *   Meta (dates, tags)  text-base             font-medium     (nothing smaller than 16px)
 *
 * DATA: every list below is fetched from the future Django REST API
 * (GET /api/public/notices/ etc.). Until the backend exists, the mock data
 * is used automatically, so the page works today and needs no rewrite later.
 */

import { useEffect, useState } from "react";
import axios from "axios";
import {
  BookOpen,
  CalendarCheck,
  Award,
  CreditCard,
  Clock,
  Bell,
  Users,
  Building2,
  UserCheck,
  Layers,
  MapPin,
  Phone,
  Mail,
  ArrowRight,
  Menu,
  X,
  Globe,
  Share2,
  PlayCircle,
  Calendar,
  ChevronRight,
} from "lucide-react";

/* ------------------------------------------------------------------ */
/* 1. API layer + mock data                                            */
/* ------------------------------------------------------------------ */

const api = axios.create({
  baseURL: import.meta.env?.VITE_API_URL || "http://localhost:8000/api",
  timeout: 5000,
});

const MOCK = {
  notices: [
    {
      id: 1,
      category: "Registration",
      title: "Spring 2027 Course Registration Open",
      summary:
        "Students may register for Spring 2027 courses from the student portal. Registration closes on 5 January 2027.",
      date: "2026-12-10",
      urgent: true,
    },
    {
      id: 2,
      category: "Examination",
      title: "Final Examination Schedule Published",
      summary:
        "The final examination schedule for Fall 2026 is now available. Check your department notice board for room allocation.",
      date: "2026-12-08",
      urgent: false,
    },
    {
      id: 3,
      category: "Scholarship",
      title: "Merit Scholarship Applications Invited",
      summary:
        "Eligible students can apply for the merit-based scholarship for the next semester through the accounts office.",
      date: "2026-12-05",
      urgent: false,
    },
    {
      id: 4,
      category: "Class Notice",
      title: "Classes Suspended on 16 December",
      summary:
        "All classes will remain suspended on 16 December 2026 on the occasion of Victory Day.",
      date: "2026-12-03",
      urgent: false,
    },
  ],
  calendar: [
    { id: 1, date: "2026-12-20", title: "Fall 2026 Final Examinations Begin", type: "Exam" },
    { id: 2, date: "2027-01-05", title: "Spring 2027 Registration Deadline", type: "Registration" },
    { id: 3, date: "2027-01-12", title: "Spring 2027 Classes Begin", type: "Semester" },
    { id: 4, date: "2027-02-21", title: "International Mother Language Day", type: "Holiday" },
    { id: 5, date: "2027-03-02", title: "Spring 2027 Midterm Examinations", type: "Exam" },
  ],
  stats: [
    { id: 1, label: "Total Students", value: 12500, icon: "students" },
    { id: 2, label: "Departments", value: 14, icon: "departments" },
    { id: 3, label: "Faculty Members", value: 480, icon: "faculty" },
    { id: 4, label: "Academic Programs", value: 32, icon: "programs" },
  ],
  events: [
    {
      id: 1,
      type: "Seminar",
      title: "AI in Modern Education",
      date: "2026-12-22",
      venue: "Main Auditorium",
    },
    {
      id: 2,
      type: "Competition",
      title: "Inter-University Programming Contest",
      date: "2027-01-08",
      venue: "CSE Computer Lab",
    },
    {
      id: 3,
      type: "Workshop",
      title: "Web Development Bootcamp",
      date: "2027-01-15",
      venue: "Seminar Hall 2",
    },
    {
      id: 4,
      type: "Cultural",
      title: "Annual Cultural Night",
      date: "2027-02-12",
      venue: "University Ground",
    },
  ],
};

/** Fetch public data; silently fall back to mock data if the API is down. */
function usePublicData(endpoint, fallback, map) {
  const [data, setData] = useState(fallback);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    api
      .get(endpoint)
      .then((res) => {
        const rows = Array.isArray(res.data) ? res.data : res.data?.results;
        if (!cancelled && Array.isArray(rows) && (map || rows.length)) setData(map ? rows.map(map) : rows);
      })
      .catch(() => {
        /* keep fallback */
      })
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [endpoint]);

  return { data, loading };
}

const toNotice = (n) => ({
  id: n.id, title: n.title, summary: n.body, date: n.publish_date,
  category: n.category_label, urgent: n.is_new,
});
const toEvent = (e) => ({ id: e.id, title: e.title, date: e.date, type: e.category_label });
const today = () => new Date().toISOString().slice(0, 10);

const formatDate = (iso) =>
  new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

const dayMonth = (iso) => {
  const d = new Date(iso);
  return {
    day: d.toLocaleDateString("en-GB", { day: "2-digit" }),
    month: d.toLocaleDateString("en-GB", { month: "short" }).toUpperCase(),
  };
};

/* ------------------------------------------------------------------ */
/* 2. Shared building blocks                                           */
/* ------------------------------------------------------------------ */

function Container({ children, className = "" }) {
  return <div className={`mx-auto w-full max-w-7xl px-6 lg:px-8 ${className}`}>{children}</div>;
}

/** Eyebrow + H2 + lead paragraph, used identically on every section. */
function SectionHeading({ eyebrow, title, subtitle, light = false }) {
  return (
    <div className="mb-14 max-w-3xl">
      <p
        className={`mb-3 text-base font-semibold uppercase tracking-widest ${
          light ? "text-blue-200" : "text-blue-700"
        }`}
      >
        {eyebrow}
      </p>
      <h2
        className={`text-4xl font-bold leading-tight tracking-tight ${
          light ? "text-white" : "text-slate-900"
        }`}
      >
        {title}
      </h2>
      {subtitle && (
        <p className={`mt-4 text-xl leading-relaxed ${light ? "text-blue-100" : "text-slate-600"}`}>
          {subtitle}
        </p>
      )}
    </div>
  );
}

const categoryStyles = {
  Registration: "bg-blue-100 text-blue-800",
  Examination: "bg-red-100 text-red-800",
  Scholarship: "bg-emerald-100 text-emerald-800",
  "Class Notice": "bg-amber-100 text-amber-800",
  General: "bg-slate-100 text-slate-800",
  Holiday: "bg-amber-100 text-amber-800",
  Event: "bg-violet-100 text-violet-800",
};

/* ------------------------------------------------------------------ */
/* 3. Top bar + Navbar                                                 */
/* ------------------------------------------------------------------ */

function Navbar() {
  const [open, setOpen] = useState(false);
  const [loginOpen, setLoginOpen] = useState(false);

  const links = [
    { label: "Home", href: "#home" },
    { label: "About", href: "#about" },
    { label: "Academics", href: "#quick-access" },
    { label: "Notices", href: "#notices" },
    { label: "Contact", href: "#contact" },
  ];

  const roles = [
    { label: "Student Login", href: "/login/student" },
    { label: "Faculty Login", href: "/login/faculty" },
    { label: "Admin Login", href: "/login/admin" },
  ];

  return (
    <header className="sticky top-0 z-50 border-b border-slate-200 bg-white shadow-sm">
      <Container className="flex items-center justify-between py-4">
        {/* Logo */}
        <a href="#home" className="flex items-center gap-3">
          <img src="/logo.png" alt="IIUC ERP logo" className="h-14 w-14 rounded-full" />
          <span className="leading-tight">
            <span className="block text-2xl font-extrabold tracking-tight text-slate-900">
              IIUC ERP
            </span>
            <span className="block text-base font-medium text-slate-500">Smart Campus Portal</span>
          </span>
        </a>

        {/* Desktop links */}
        <nav className="hidden items-center gap-9 lg:flex">
          {links.map((l) => (
            <a
              key={l.label}
              href={l.href}
              className="text-lg font-medium text-slate-700 transition hover:text-blue-700"
            >
              {l.label}
            </a>
          ))}
        </nav>

        {/* Create account + Login dropdown */}
        <div className="relative hidden items-center gap-3 lg:flex">
          <a
            href="/register"
            className="rounded-lg border-2 border-blue-700 px-6 py-2.5 text-lg font-semibold text-blue-700 transition hover:bg-blue-50"
          >
            Create Account
          </a>
          <button
            onClick={() => setLoginOpen((v) => !v)}
            className="flex items-center gap-2 rounded-lg bg-blue-700 px-6 py-3 text-lg font-semibold text-white transition hover:bg-blue-800"
          >
            Login <ChevronRight size={20} className={loginOpen ? "rotate-90" : ""} />
          </button>
          {loginOpen && (
            <div className="absolute right-0 top-full mt-2 w-64 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
              {roles.map((r) => (
                <a
                  key={r.label}
                  href={r.href}
                  className="block px-5 py-4 text-lg font-medium text-slate-800 hover:bg-blue-50 hover:text-blue-700"
                >
                  {r.label}
                </a>
              ))}
            </div>
          )}
        </div>

        {/* Mobile toggle */}
        <button
          className="rounded-lg p-2 text-slate-800 lg:hidden"
          onClick={() => setOpen((v) => !v)}
          aria-label="Toggle menu"
        >
          {open ? <X size={32} /> : <Menu size={32} />}
        </button>
      </Container>

      {/* Mobile menu */}
      {open && (
        <div className="border-t border-slate-200 bg-white lg:hidden">
          <Container className="flex flex-col py-4">
            {links.map((l) => (
              <a
                key={l.label}
                href={l.href}
                onClick={() => setOpen(false)}
                className="border-b border-slate-100 py-4 text-xl font-medium text-slate-800"
              >
                {l.label}
              </a>
            ))}
            {roles.map((r) => (
              <a
                key={r.label}
                href={r.href}
                className="mt-3 rounded-lg bg-blue-700 px-5 py-4 text-center text-xl font-semibold text-white"
              >
                {r.label}
              </a>
            ))}
            <a
              href="/register"
              className="mt-3 rounded-lg border-2 border-blue-700 px-5 py-4 text-center text-xl font-semibold text-blue-700"
            >
              Create Account
            </a>
          </Container>
        </div>
      )}
    </header>
  );
}

/* ------------------------------------------------------------------ */
/* 4. Hero                                                             */
/* ------------------------------------------------------------------ */

/** Full-width brand banner (/public/banner.jpg), shown directly under the navbar. */
function Banner() {
  return (
    <section aria-label="IIUC ERP banner" className="bg-white">
      <img
        src="/banner.jpg"
        alt="IIUC ERP - International Islamic University Chittagong. Smart Campus. Smarter Tomorrow."
        className="mx-auto block w-full max-w-[1920px]"
      />
    </section>
  );
}

function Hero() {
  return (
    <section id="home" className="bg-gradient-to-br from-blue-900 via-blue-800 to-indigo-900 text-white">
      <Container className="grid items-center gap-14 py-20 lg:grid-cols-2 lg:py-28">
        <div>
          <p className="mb-5 text-base font-semibold uppercase tracking-widest text-blue-200">
            University Management Portal
          </p>
          <h1 className="text-5xl font-extrabold leading-tight tracking-tight lg:text-6xl">
            Your Academic Journey, Simplified.
          </h1>
          <p className="mt-6 max-w-xl text-xl leading-relaxed text-blue-100">
            One platform to manage courses, results, attendance, fees and every academic activity
            of your university life.
          </p>

          <div className="mt-10 flex flex-wrap gap-4">
            <a
              href="/login/student"
              className="inline-flex items-center gap-2 rounded-lg bg-white px-8 py-4 text-xl font-semibold text-blue-800 shadow-lg transition hover:bg-blue-50"
            >
              Student Login <ArrowRight size={22} />
            </a>
            <a
              href="/register"
              className="inline-flex items-center gap-2 rounded-lg border-2 border-white px-8 py-4 text-xl font-semibold text-white transition hover:bg-white/10"
            >
              Create Account
            </a>
            <a
              href="/login/faculty"
              className="inline-flex items-center gap-2 rounded-lg px-4 py-4 text-xl font-semibold text-blue-100 underline underline-offset-4 transition hover:text-white"
            >
              Staff Login
            </a>
          </div>

          <p className="mt-6 text-base font-medium text-blue-200">
            New student or faculty?{" "}
            <a href="/register" className="underline underline-offset-4 hover:text-white">
              Create your account
            </a>{" "}
            in a minute.
          </p>
        </div>

        {/* Campus image: /public/campus.jpg */}
        <div className="relative">
          <img
            src="/campus.jpg"
            alt="International Islamic University Chittagong campus"
            className="w-full rounded-3xl border border-white/20 shadow-2xl"
          />
          <p className="mt-4 text-center text-lg font-medium text-blue-100">
            International Islamic University Chittagong
          </p>
        </div>
      </Container>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* 5. Quick access                                                     */
/* ------------------------------------------------------------------ */

const quickServices = [
  { title: "Course Registration", desc: "Register for courses every semester.", icon: BookOpen },
  { title: "Attendance", desc: "Check course-wise attendance records.", icon: CalendarCheck },
  { title: "Examination Results", desc: "View grades, GPA and CGPA.", icon: Award },
  { title: "Tuition Fees", desc: "Pay fees and see payment history.", icon: CreditCard },
  { title: "Class Routine", desc: "Daily and weekly class schedule.", icon: Clock },
  { title: "Notices", desc: "Stay updated with announcements.", icon: Bell, href: "/notices" },
];

function QuickAccess() {
  return (
    <section id="quick-access" className="bg-slate-50 py-20 lg:py-24">
      <Container>
        <SectionHeading
          eyebrow="Quick Access"
          title="Everything you need, one click away"
          subtitle="Sign in to open any of these services from your personal dashboard."
        />
        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
          {quickServices.map(({ title, desc, icon: Icon, href }) => (
            <a
              key={title}
              href={href || "/login/student"}
              className="group rounded-2xl border border-slate-200 bg-white p-8 shadow-sm transition hover:-translate-y-1 hover:border-blue-300 hover:shadow-lg"
            >
              <span className="flex h-16 w-16 items-center justify-center rounded-xl bg-blue-100 text-blue-700 transition group-hover:bg-blue-700 group-hover:text-white">
                <Icon size={32} />
              </span>
              <h3 className="mt-6 text-2xl font-semibold text-slate-900">{title}</h3>
              <p className="mt-2 text-lg leading-relaxed text-slate-600">{desc}</p>
              <span className="mt-5 inline-flex items-center gap-2 text-lg font-semibold text-blue-700">
                Open <ArrowRight size={20} className="transition group-hover:translate-x-1" />
              </span>
            </a>
          ))}
        </div>
      </Container>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* 6. Notice board                                                     */
/* ------------------------------------------------------------------ */

function NoticeBoard() {
  const { data: notices } = usePublicData("/public/notices/?page_size=5", MOCK.notices, toNotice);

  return (
    <section id="notices" className="bg-white py-20 lg:py-24">
      <Container>
        <div className="mb-14 flex flex-wrap items-end justify-between gap-6">
          <div className="max-w-3xl">
            <p className="mb-3 text-base font-semibold uppercase tracking-widest text-blue-700">
              Notice Board
            </p>
            <h2 className="text-4xl font-bold leading-tight tracking-tight text-slate-900">
              Latest Announcements
            </h2>
            <p className="mt-4 text-xl leading-relaxed text-slate-600">
              Registration deadlines, examination notices, scholarships and university updates.
            </p>
          </div>
          <a
            href="/notices"
            className="inline-flex items-center gap-2 text-xl font-semibold text-blue-700 hover:text-blue-900"
          >
            View all notices <ArrowRight size={22} />
          </a>
        </div>

        {notices.length === 0 && (
          <p className="rounded-2xl border border-slate-200 bg-slate-50 p-10 text-center text-xl text-slate-600">No announcements at the moment.</p>
        )}
        <div className="divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-white shadow-sm">
          {notices.map((n) => (
            <article
              key={n.id}
              className="flex flex-col gap-4 p-8 transition hover:bg-slate-50 md:flex-row md:items-start md:justify-between"
            >
              <div className="max-w-3xl">
                <div className="mb-3 flex flex-wrap items-center gap-3">
                  <span
                    className={`rounded-full px-4 py-1 text-base font-semibold ${
                      categoryStyles[n.category] || "bg-slate-100 text-slate-800"
                    }`}
                  >
                    {n.category}
                  </span>
                  {n.urgent && (
                    <span className="rounded-full bg-red-600 px-4 py-1 text-base font-semibold text-white">
                      New
                    </span>
                  )}
                </div>
                <h3 className="text-2xl font-semibold text-slate-900">{n.title}</h3>
                <p className="mt-2 text-lg leading-relaxed text-slate-600">{n.summary}</p>
              </div>
              <p className="flex shrink-0 items-center gap-2 text-base font-medium text-slate-500">
                <Calendar size={18} /> {formatDate(n.date)}
              </p>
            </article>
          ))}
        </div>
      </Container>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* 7. Academic calendar                                                */
/* ------------------------------------------------------------------ */

const calendarTypeStyles = {
  Exam: "bg-red-100 text-red-800",
  Registration: "bg-blue-100 text-blue-800",
  Semester: "bg-emerald-100 text-emerald-800",
  Holiday: "bg-amber-100 text-amber-800",
  Event: "bg-violet-100 text-violet-800",
};

function AcademicCalendar() {
  const { data: all } = usePublicData(`/public/calendar/?from=${today()}`, MOCK.calendar, toEvent);
  const items = all.slice(0, 6);

  return (
    <section id="calendar" className="bg-slate-50 py-20 lg:py-24">
      <Container className="grid gap-14 lg:grid-cols-3">
        <div className="lg:col-span-1">
          <SectionHeading
            eyebrow="Academic Calendar"
            title="Important dates this semester"
            subtitle="Semester start and end, registration periods, examinations and holidays."
          />
          <a
            href="/calendar"
            className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-7 py-4 text-xl font-semibold text-white hover:bg-blue-800"
          >
            Full Calendar <ArrowRight size={22} />
          </a>
        </div>

        <ul className="space-y-5 lg:col-span-2">
          {items.length === 0 && <li className="rounded-2xl border border-slate-200 bg-white p-8 text-xl text-slate-600">No upcoming events. Open the full calendar for past dates.</li>}
          {items.map((it) => {
            const { day, month } = dayMonth(it.date);
            return (
              <li
                key={it.id}
                className="flex items-center gap-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
              >
                <div className="flex h-20 w-20 shrink-0 flex-col items-center justify-center rounded-xl bg-blue-700 text-white">
                  <span className="text-3xl font-bold leading-none">{day}</span>
                  <span className="mt-1 text-base font-semibold tracking-wider">{month}</span>
                </div>
                <div>
                  <h3 className="text-2xl font-semibold text-slate-900">{it.title}</h3>
                  <span
                    className={`mt-2 inline-block rounded-full px-4 py-1 text-base font-semibold ${
                      calendarTypeStyles[it.type] || "bg-slate-100 text-slate-800"
                    }`}
                  >
                    {it.type}
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
      </Container>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* 8. University statistics                                            */
/* ------------------------------------------------------------------ */

const statIcons = {
  students: Users,
  departments: Building2,
  faculty: UserCheck,
  programs: Layers,
};

function Stats() {
  const { data: stats } = usePublicData("/public/stats/", MOCK.stats);

  return (
    <section id="about" className="bg-blue-900 py-20 text-white lg:py-24">
      <Container>
        <SectionHeading
          light
          eyebrow="University at a Glance"
          title="A growing academic community"
          subtitle="Numbers that reflect our students, faculty and academic strength."
        />
        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
          {stats.map((s) => {
            const Icon = statIcons[s.icon] || Users;
            return (
              <div key={s.id} className="rounded-2xl border border-white/15 bg-white/10 p-8">
                <Icon size={40} className="text-blue-200" />
                <p className="mt-5 text-5xl font-extrabold tracking-tight">
                  {Number(s.value).toLocaleString()}+
                </p>
                <p className="mt-2 text-xl font-medium text-blue-100">{s.label}</p>
              </div>
            );
          })}
        </div>
      </Container>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* 9. Events                                                           */
/* ------------------------------------------------------------------ */

function Events() {
  const { data: events } = usePublicData("/public/events/", MOCK.events);

  return (
    <section id="events" className="bg-white py-20 lg:py-24">
      <Container>
        <SectionHeading
          eyebrow="Events & Campus Activities"
          title="Upcoming on campus"
          subtitle="Seminars, workshops, cultural programs and programming competitions."
        />
        <div className="grid gap-8 md:grid-cols-2 lg:grid-cols-4">
          {events.map((e) => (
            <article
              key={e.id}
              className="flex flex-col rounded-2xl border border-slate-200 bg-white p-7 shadow-sm transition hover:shadow-lg"
            >
              <span className="w-fit rounded-full bg-indigo-100 px-4 py-1 text-base font-semibold text-indigo-800">
                {e.type}
              </span>
              <h3 className="mt-5 text-2xl font-semibold leading-snug text-slate-900">{e.title}</h3>
              <div className="mt-auto space-y-2 pt-6 text-lg text-slate-600">
                <p className="flex items-center gap-2">
                  <Calendar size={20} className="text-blue-700" /> {formatDate(e.date)}
                </p>
                <p className="flex items-center gap-2">
                  <MapPin size={20} className="text-blue-700" /> {e.venue}
                </p>
              </div>
            </article>
          ))}
        </div>
      </Container>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* 10. Footer                                                          */
/* ------------------------------------------------------------------ */

function Footer() {
  const col = "space-y-3 text-lg text-slate-300";
  const link = "hover:text-white";
  const heading = "mb-5 text-xl font-semibold text-white";

  return (
    <footer id="footer" className="bg-slate-900 pt-20 text-slate-300">
      <Container>
        <div className="grid gap-12 pb-16 md:grid-cols-2 lg:grid-cols-4">
          <div>
            <div className="flex items-center gap-3">
              <img src="/logo.png" alt="IIUC ERP logo" className="h-14 w-14 rounded-full" />
              <span className="text-2xl font-extrabold text-white">IIUC ERP</span>
            </div>
            <p className="mt-5 text-lg leading-relaxed">
              International Islamic University Chittagong: one platform for courses, results, attendance, fees and academic management.
            </p>
            <div className="mt-6 flex gap-4">
              {/* Brand icons were removed from recent lucide-react versions; swap in your own SVGs later */}
              {[Globe, Share2, PlayCircle].map((Icon, i) => (
                <a
                  key={i}
                  href="#"
                  aria-label="Social link"
                  className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-800 hover:bg-blue-700"
                >
                  <Icon size={22} className="text-white" />
                </a>
              ))}
            </div>
          </div>

          <div>
            <h3 className={heading}>Important Links</h3>
            <ul className={col}>
              {[
                ["Create Account", "/register"],
                ["Student Login", "/login/student"],
                ["Faculty Login", "/login/faculty"],
                ["Admin Login", "/login/admin"],
                ["Notices", "/notices"],
                ["Academic Calendar", "/calendar"],
              ].map(
                ([t, href]) => (
                  <li key={t}>
                    <a href={href} className={link}>
                      {t}
                    </a>
                  </li>
                )
              )}
            </ul>
          </div>

          <div>
            <h3 className={heading}>Departments</h3>
            <ul className={col}>
              {[
                "Computer Science & Engineering",
                "Electrical & Electronic Engineering",
                "Business Administration",
                "English",
              ].map((t) => (
                <li key={t}>
                  <a href="#" className={link}>
                    {t}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className={heading}>Contact</h3>
            <ul className={col}>
              <li className="flex gap-3">
                <MapPin size={22} className="mt-1 shrink-0" /> Chattogram, Bangladesh
              </li>
              <li className="flex gap-3">
                <Phone size={22} className="mt-1 shrink-0" /> +880 1234-567890
              </li>
              <li className="flex gap-3">
                <Mail size={22} className="mt-1 shrink-0" /> info@uni-erp.edu.bd
              </li>
            </ul>
          </div>
        </div>

        <div className="flex flex-col items-center justify-between gap-4 border-t border-slate-700 py-8 text-base md:flex-row">
          <p>© 2026 IIUC ERP. All Rights Reserved.</p>
          <div className="flex gap-6">
            <a href="#" className={link}>
              Privacy Policy
            </a>
            <a href="#" className={link}>
              Terms of Use
            </a>
          </div>
        </div>
      </Container>
    </footer>
  );
}


/* ------------------------------------------------------------------ */
/* Contact form                                                        */
/* ------------------------------------------------------------------ */

function ContactSection() {
  const blank = { name: "", email: "", phone: "", subject: "", message: "", website: "" };
  const [f, setF] = useState(blank);
  const [state, setState] = useState({ busy: false, ok: "", error: "", fields: {} });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const input = (k) =>
    `mt-2 w-full rounded-lg border px-4 py-3 text-lg text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-200 ${
      state.fields[k] ? "border-red-500" : "border-slate-300"
    }`;

  const submit = async (e) => {
    e.preventDefault();
    setState({ busy: true, ok: "", error: "", fields: {} });
    try {
      const { data } = await api.post("/public/contact/", f);
      setF(blank);
      setState({ busy: false, ok: data.detail, error: "", fields: {} });
    } catch (err) {
      const d = err.response?.data;
      if (err.response?.status === 429) setState({ busy: false, ok: "", error: "Too many messages. Please try again later.", fields: {} });
      else if (d && typeof d === "object")
        setState({ busy: false, ok: "", error: "Please correct the highlighted fields.", fields: Object.fromEntries(Object.entries(d).map(([k, v]) => [k, [].concat(v)[0]])) });
      else setState({ busy: false, ok: "", error: "Could not send your message. Please try again.", fields: {} });
    }
  };

  const Err = ({ k }) => (state.fields[k] ? <p className="mt-1 text-base text-red-600">{state.fields[k]}</p> : null);
  const label = "block text-lg font-semibold text-slate-800";

  return (
    <section id="contact" className="bg-white py-20 lg:py-24">
      <Container className="grid gap-14 lg:grid-cols-5">
        <div className="lg:col-span-2">
          <SectionHeading eyebrow="Contact Us" title="We would love to hear from you" subtitle="Questions about admission, fees, results or your account? Send us a message and the university office will reply." />
          <ul className="space-y-5 text-xl text-slate-700">
            <li className="flex gap-3"><MapPin size={26} className="mt-1 shrink-0 text-blue-700" /> Chattogram, Bangladesh</li>
            <li className="flex gap-3"><Phone size={26} className="mt-1 shrink-0 text-blue-700" /> +880 1234-567890</li>
            <li className="flex gap-3"><Mail size={26} className="mt-1 shrink-0 text-blue-700" /> info@uni-erp.edu.bd</li>
          </ul>
        </div>

        <form onSubmit={submit} noValidate className="space-y-6 rounded-2xl border border-slate-200 bg-slate-50 p-8 shadow-sm lg:col-span-3">
          {state.ok && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-5 py-4 text-lg text-emerald-800">{state.ok}</p>}
          {state.error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-5 py-4 text-lg text-red-700">{state.error}</p>}
          <div className="grid gap-6 sm:grid-cols-2">
            <div><label htmlFor="c-name" className={label}>Full name *</label><input id="c-name" className={input("name")} value={f.name} onChange={set("name")} maxLength={100} /><Err k="name" /></div>
            <div><label htmlFor="c-email" className={label}>Email *</label><input id="c-email" type="email" className={input("email")} value={f.email} onChange={set("email")} /><Err k="email" /></div>
            <div><label htmlFor="c-phone" className={label}>Phone</label><input id="c-phone" className={input("phone")} value={f.phone} onChange={set("phone")} maxLength={20} /><Err k="phone" /></div>
            <div><label htmlFor="c-subject" className={label}>Subject *</label><input id="c-subject" className={input("subject")} value={f.subject} onChange={set("subject")} maxLength={150} /><Err k="subject" /></div>
          </div>
          <div><label htmlFor="c-msg" className={label}>Message *</label><textarea id="c-msg" rows={5} className={input("message")} value={f.message} onChange={set("message")} maxLength={3000} /><Err k="message" /></div>
          {/* honeypot: hidden from people, bots fill it in */}
          <div aria-hidden="true" style={{ position: "absolute", left: "-9999px" }}>
            <label>Website<input tabIndex={-1} autoComplete="off" value={f.website} onChange={set("website")} /></label>
          </div>
          <button type="submit" disabled={state.busy} className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-8 py-4 text-xl font-semibold text-white hover:bg-blue-800 disabled:bg-blue-300">
            {state.busy ? "Sending…" : "Send message"} <ArrowRight size={22} />
          </button>
        </form>
      </Container>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* 11. Page                                                            */
/* ------------------------------------------------------------------ */

export { api, toNotice, toEvent };

export default function HomePage() {
  return (
    <div className="font-sans text-slate-900 antialiased">
      <Navbar />
      <main>
        <Banner />
        <Hero />
        <QuickAccess />
        <NoticeBoard />
        <AcademicCalendar />
        <Stats />
        <Events />
        <ContactSection />
      </main>
      <Footer />
    </div>
  );
}
