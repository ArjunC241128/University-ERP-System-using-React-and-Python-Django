/**
 * Public pages that need no login: /notices (all notices) and /calendar (full academic calendar).
 * Data comes from the admin-managed /api/public/* endpoints.
 */
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Calendar, ChevronLeft, ChevronRight, Search } from "lucide-react";
import { api } from "./HomePage";

const TONES = {
  registration: "bg-blue-100 text-blue-800", examination: "bg-red-100 text-red-800", exam: "bg-red-100 text-red-800",
  scholarship: "bg-emerald-100 text-emerald-800", semester: "bg-emerald-100 text-emerald-800",
  holiday: "bg-amber-100 text-amber-800", event: "bg-violet-100 text-violet-800", general: "bg-slate-100 text-slate-800",
};
const fmt = (iso) => new Date(iso + "T00:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

function Shell({ title, subtitle, children }) {
  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-900 antialiased">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
          <Link to="/" className="flex items-center gap-3">
            <img src="/logo.png" alt="" className="h-12 w-12 rounded-full" />
            <span className="text-2xl font-extrabold text-blue-950">IIUC ERP</span>
          </Link>
          <div className="flex items-center gap-3">
            <Link to="/" className="inline-flex items-center gap-2 text-lg font-semibold text-blue-700 hover:text-blue-900"><ArrowLeft size={20} /> Home</Link>
            <Link to="/login/student" className="rounded-lg bg-blue-700 px-5 py-2.5 text-lg font-semibold text-white hover:bg-blue-800">Login</Link>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-6 py-12">
        <h1 className="text-4xl font-bold tracking-tight">{title}</h1>
        <p className="mt-3 text-xl text-slate-600">{subtitle}</p>
        <div className="mt-10">{children}</div>
      </main>
    </div>
  );
}

const chip = (on) =>
  `rounded-full border px-4 py-2 text-base font-semibold ${on ? "border-blue-700 bg-blue-700 text-white" : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100"}`;

/* ---------------------------- /notices ---------------------------- */
const NOTICE_CATS = [["", "All"], ["registration", "Registration"], ["examination", "Examination"], ["scholarship", "Scholarship"], ["holiday", "Holiday"], ["event", "Event"], ["general", "General"]];

export function NoticesPage() {
  const [cat, setCat] = useState("");
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [error, setError] = useState(false);
  const [open, setOpen] = useState(null);

  useEffect(() => { const t = setTimeout(() => { setQuery(q); setPage(1); }, 300); return () => clearTimeout(t); }, [q]);
  useEffect(() => {
    setError(false);
    api.get("/public/notices/", { params: { category: cat || undefined, search: query || undefined, page, page_size: 10 } })
      .then((r) => setData(r.data)).catch(() => { setError(true); setData({ results: [], count: 0 }); });
  }, [cat, query, page]);
  const pages = data ? Math.max(1, Math.ceil(data.count / 10)) : 1;

  return (
    <Shell title="Notice Board" subtitle="Registration deadlines, examination notices, scholarships and university updates.">
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <div className="relative w-full sm:w-80">
          <Search size={20} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
          <input aria-label="Search notices" placeholder="Search notices…" value={q} onChange={(e) => setQ(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white py-3 pl-12 pr-4 text-lg focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-200" />
        </div>
        {NOTICE_CATS.map(([v, l]) => <button key={v} onClick={() => { setCat(v); setPage(1); }} className={chip(cat === v)}>{l}</button>)}
      </div>
      {error && <p className="rounded-lg bg-red-50 p-4 text-lg text-red-700">Could not load notices. Please try again later.</p>}
      {data && !error && data.results.length === 0 && <p className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-xl text-slate-600">No notices found.</p>}
      <div className="space-y-4">
        {data?.results.map((n) => (
          <article key={n.id} className="rounded-2xl border border-slate-200 bg-white p-7 shadow-sm">
            <div className="mb-3 flex flex-wrap items-center gap-3">
              <span className={`rounded-full px-4 py-1 text-base font-semibold ${TONES[n.category] || TONES.general}`}>{n.category_label}</span>
              {n.is_new && <span className="rounded-full bg-red-600 px-4 py-1 text-base font-semibold text-white">New</span>}
              {n.pinned && <span className="text-base font-semibold text-slate-500">Pinned</span>}
              <span className="ml-auto flex items-center gap-2 text-base text-slate-500"><Calendar size={18} /> {fmt(n.publish_date)}</span>
            </div>
            <h2 className="text-2xl font-semibold">{n.title}</h2>
            <p className={`mt-2 whitespace-pre-line text-lg leading-relaxed text-slate-600 ${open === n.id ? "" : "line-clamp-2"}`}>{n.body}</p>
            {n.body.length > 140 && (
              <button onClick={() => setOpen(open === n.id ? null : n.id)} className="mt-3 text-lg font-semibold text-blue-700 hover:text-blue-900">
                {open === n.id ? "Show less" : "Read more"}
              </button>
            )}
          </article>
        ))}
      </div>
      {pages > 1 && (
        <div className="mt-8 flex items-center justify-center gap-4 text-lg">
          <button disabled={page <= 1} onClick={() => setPage(page - 1)} className="rounded-lg border border-slate-300 bg-white p-3 disabled:opacity-40" aria-label="Previous page"><ChevronLeft size={20} /></button>
          <span>Page {page} of {pages}</span>
          <button disabled={page >= pages} onClick={() => setPage(page + 1)} className="rounded-lg border border-slate-300 bg-white p-3 disabled:opacity-40" aria-label="Next page"><ChevronRight size={20} /></button>
        </div>
      )}
    </Shell>
  );
}

/* ---------------------------- /calendar ---------------------------- */
const EV_CATS = [["", "All"], ["semester", "Semester"], ["registration", "Registration"], ["exam", "Exam"], ["holiday", "Holiday"], ["event", "Event"]];

export function CalendarPage() {
  const [events, setEvents] = useState(null);
  const [cat, setCat] = useState("");
  const [error, setError] = useState(false);
  useEffect(() => { api.get("/public/calendar/").then((r) => setEvents(r.data)).catch(() => { setError(true); setEvents([]); }); }, []);

  const groups = useMemo(() => {
    const g = new Map();
    (events || []).filter((e) => !cat || e.category === cat).forEach((e) => {
      const key = e.date.slice(0, 7);
      if (!g.has(key)) g.set(key, []);
      g.get(key).push(e);
    });
    return [...g.entries()];
  }, [events, cat]);
  const todayIso = new Date().toISOString().slice(0, 10);

  return (
    <Shell title="Academic Calendar" subtitle="Semester dates, registration periods, examinations and holidays.">
      <div className="mb-8 flex flex-wrap gap-3">
        {EV_CATS.map(([v, l]) => <button key={v} onClick={() => setCat(v)} className={chip(cat === v)}>{l}</button>)}
      </div>
      {error && <p className="rounded-lg bg-red-50 p-4 text-lg text-red-700">Could not load the calendar. Please try again later.</p>}
      {events && !error && groups.length === 0 && <p className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-xl text-slate-600">No events found.</p>}
      <div className="space-y-10">
        {groups.map(([key, list]) => (
          <section key={key}>
            <h2 className="mb-4 text-2xl font-bold text-blue-950">
              {new Date(key + "-01T00:00:00").toLocaleDateString("en-GB", { month: "long", year: "numeric" })}
            </h2>
            <ul className="space-y-3">
              {list.map((e) => {
                const d = new Date(e.date + "T00:00:00");
                const past = (e.end_date || e.date) < todayIso;
                return (
                  <li key={e.id} className={`flex items-center gap-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm ${past ? "opacity-60" : ""}`}>
                    <div className="flex h-16 w-16 shrink-0 flex-col items-center justify-center rounded-xl bg-blue-700 text-white">
                      <span className="text-2xl font-bold leading-none">{String(d.getDate()).padStart(2, "0")}</span>
                      <span className="text-sm font-semibold uppercase">{d.toLocaleDateString("en-GB", { month: "short" })}</span>
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-xl font-semibold">{e.title}</h3>
                      <p className="text-base text-slate-500">{e.end_date ? `${fmt(e.date)} – ${fmt(e.end_date)}` : fmt(e.date)}</p>
                    </div>
                    <span className={`ml-auto shrink-0 rounded-full px-4 py-1 text-base font-semibold ${TONES[e.category] || TONES.general}`}>{e.category_label}</span>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </Shell>
  );
}
