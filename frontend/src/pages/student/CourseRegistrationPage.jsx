import { useCallback, useEffect, useState } from "react";
import { BookOpen, Check, Minus, Plus } from "lucide-react";
import api, { errorMessage } from "../../api/axios";
import { Alert, Badge, Button, Card, EmptyState, PageHeader, Spinner } from "../../components/ui";

const MAX_CREDITS = 21;
const list = (d) => (Array.isArray(d) ? d : d.results || []);

export default function CourseRegistrationPage() {
  const [offerings, setOfferings] = useState(null);
  const [mine, setMine] = useState([]);
  const [busy, setBusy] = useState(null);
  const [notice, setNotice] = useState(null);
  const [search, setSearch] = useState("");

  const load = useCallback(async () => {
    try {
      const [o, e] = await Promise.all([
        api.get("/offerings/", { params: { open: 1, page_size: 100 } }),
        api.get("/enrollments/", { params: { status: "registered", page_size: 100 } }),
      ]);
      setOfferings(list(o.data));
      setMine(list(e.data).filter((x) => x.registration_open));
    } catch (err) {
      setNotice({ type: "error", text: errorMessage(err) });
      setOfferings([]);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const credits = mine.reduce((s, e) => s + Number(e.credit), 0);
  const termName = offerings?.[0]?.term_name || mine[0]?.term_name;

  async function register(o) {
    setBusy(o.id);
    setNotice(null);
    try {
      await api.post("/enrollments/", { offering: o.id });
      setNotice({ type: "success", text: `Registered for ${o.course_code}.` });
      await load();
    } catch (err) {
      setNotice({ type: "error", text: errorMessage(err) });
    } finally {
      setBusy(null);
    }
  }

  async function drop(enrollment) {
    setBusy(enrollment.offering);
    setNotice(null);
    try {
      await api.delete(`/enrollments/${enrollment.id}/`);
      setNotice({ type: "success", text: `Dropped ${enrollment.course_code}.` });
      await load();
    } catch (err) {
      setNotice({ type: "error", text: errorMessage(err) });
    } finally {
      setBusy(null);
    }
  }

  const q = search.trim().toLowerCase();
  const visible = (offerings || []).filter((o) => !q || `${o.course_code} ${o.course_title} ${o.faculty_name}`.toLowerCase().includes(q));
  const pct = Math.min(100, (credits / MAX_CREDITS) * 100);

  return (
    <div>
      <PageHeader title="Course Registration" subtitle={termName ? `Register for ${termName}. You can take up to ${MAX_CREDITS} credits.` : "Register for the courses you will take this term."} />
      {notice && <div className="mb-6"><Alert type={notice.type} onClose={() => setNotice(null)}>{notice.text}</Alert></div>}

      {offerings === null ? (
        <Spinner />
      ) : offerings.length === 0 && mine.length === 0 ? (
        <Card><EmptyState icon={BookOpen} title="Registration is closed" text="No term is open for registration right now. Please check back later." /></Card>
      ) : (
        <div className="grid gap-6 xl:grid-cols-3">
          <div className="xl:col-span-2">
            <Card title="Available courses" subtitle="Choose a section to register" flush>
              <div className="border-b border-slate-200 p-6">
                <input className="w-full rounded-lg border border-slate-300 px-4 py-3 text-base focus:border-blue-600 focus:outline-none focus:ring-4 focus:ring-blue-100" placeholder="Search by course, title or instructor…" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search courses" />
              </div>
              <ul className="divide-y divide-slate-200">
                {visible.map((o) => (
                  <li key={o.id} className="flex flex-wrap items-center justify-between gap-4 px-6 py-5">
                    <div className="min-w-0">
                      <p className="text-base font-semibold text-slate-900">{o.course_code} · {o.course_title}</p>
                      <p className="mt-1 text-base text-slate-500">Section {o.section} · {o.credit} credits · {o.faculty_name || "Instructor to be announced"}</p>
                      <p className="mt-1 text-base text-slate-500">{o.seats_left > 0 ? `${o.seats_left} of ${o.capacity} seats left` : "Section full"}</p>
                    </div>
                    {o.is_registered ? (
                      <Badge tone="success"><Check size={16} className="mr-1" /> Registered</Badge>
                    ) : (
                      <Button variant="secondary" disabled={o.seats_left === 0 || busy === o.id} loading={busy === o.id} onClick={() => register(o)}>
                        <Plus size={18} /> Register
                      </Button>
                    )}
                  </li>
                ))}
                {visible.length === 0 && <li className="px-6 py-10 text-center text-base text-slate-500">No courses match your search.</li>}
              </ul>
            </Card>
          </div>

          <div className="space-y-6">
            <Card title="Credit load" subtitle={termName}>
              <p className="text-3xl font-bold text-slate-900">{credits} <span className="text-lg font-medium text-slate-500">/ {MAX_CREDITS} credits</span></p>
              <div className="mt-4 h-3 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuenow={credits} aria-valuemax={MAX_CREDITS}>
                <div className={`h-full rounded-full ${pct > 90 ? "bg-amber-500" : "bg-blue-700"}`} style={{ width: `${pct}%` }} />
              </div>
            </Card>

            <Card title="My registrations" subtitle={`${mine.length} course${mine.length === 1 ? "" : "s"}`}>
              {mine.length === 0 ? (
                <p className="text-base text-slate-500">You have not registered for any course yet.</p>
              ) : (
                <ul className="divide-y divide-slate-200">
                  {mine.map((e) => (
                    <li key={e.id} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                      <div className="min-w-0">
                        <p className="truncate text-base font-semibold text-slate-900">{e.course_code} · Sec {e.section}</p>
                        <p className="truncate text-base text-slate-500">{e.course_title} · {e.credit} cr</p>
                      </div>
                      <button aria-label={`Drop ${e.course_code}`} title="Drop course" disabled={busy === e.offering} onClick={() => drop(e)} className="rounded-lg p-2 text-slate-500 hover:bg-red-50 hover:text-red-700 disabled:opacity-50">
                        <Minus size={20} />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
