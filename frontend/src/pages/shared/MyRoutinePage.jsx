import { useEffect, useState } from "react";
import { CalendarDays } from "lucide-react";
import api, { errorMessage } from "../../api/axios";
import { Alert, Card, EmptyState, PageHeader, Spinner } from "../../components/ui";

/** Weekly timetable grid. `sessions` is a list from /routine/; `meta` from /routine/slots/. */
export function RoutineGrid({ meta, sessions, onCell, showFaculty = true, showSection = true }) {
  const at = (day, period) => sessions.filter((s) => s.day === day && s.period === period);
  const cols = meta.days.length;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[820px] table-fixed border-separate border-spacing-0 text-base">
        <thead>
          <tr>
            <th className="w-36 border-b border-slate-200 bg-slate-50 px-3 py-3 text-left font-semibold text-slate-600">Time</th>
            {meta.days.map((d) => (
              <th key={d.value} className="border-b border-l border-slate-200 bg-slate-50 px-3 py-3 text-left font-semibold text-slate-900">{d.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {meta.periods.map((p) => (
            <>
              <tr key={p.period}>
                <td className="border-b border-slate-200 px-3 py-3 align-top">
                  <p className="font-semibold text-slate-900">Period {p.period}</p>
                  <p className="text-sm text-slate-500">{p.label}</p>
                </td>
                {meta.days.map((d) => {
                  const list = at(d.value, p.period);
                  const Wrapper = onCell ? "button" : "div";
                  return (
                    <td key={d.value} className="h-24 border-b border-l border-slate-200 p-1.5 align-top">
                      <Wrapper
                        type={onCell ? "button" : undefined}
                        onClick={onCell ? () => onCell(d.value, p.period, list[0]) : undefined}
                        className={`h-full w-full rounded-lg p-2 text-left ${list.length ? "bg-blue-50 ring-1 ring-blue-200" : onCell ? "text-slate-400 hover:bg-slate-50" : ""} ${onCell ? "cursor-pointer hover:ring-2 hover:ring-blue-400" : ""}`}
                        aria-label={`${d.label} period ${p.period}`}
                      >
                        {list.length ? list.map((s) => (
                          <span key={s.id} className="block leading-snug">
                            <span className="block font-semibold text-blue-900">{s.course_code}{showSection ? ` · ${s.section}` : ""}</span>
                            <span className="block text-sm text-slate-600">{[s.room && `Room ${s.room}`, showFaculty && s.faculty_name].filter(Boolean).join(" · ")}</span>
                          </span>
                        )) : onCell ? <span className="text-sm">+ Add</span> : null}
                      </Wrapper>
                    </td>
                  );
                })}
              </tr>
              {p.period === meta.break.after_period && (
                <tr key="break">
                  <td colSpan={cols + 1} className="border-b border-slate-200 bg-amber-50 px-3 py-2.5 text-center font-semibold text-amber-800">
                    {meta.break.label} · {meta.break.time}
                  </td>
                </tr>
              )}
            </>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Read-only: students see their registered courses, faculty the sections they teach. */
export default function MyRoutinePage() {
  const [meta, setMeta] = useState(null);
  const [rows, setRows] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    Promise.all([api.get("/routine/slots/"), api.get("/routine/", { params: { mine: 1 } })])
      .then(([m, r]) => { setMeta(m.data); setRows(r.data); })
      .catch((e) => { setError(errorMessage(e)); setRows([]); });
  }, []);
  return (
    <div className="space-y-6">
      <PageHeader title="Class Routine" subtitle="Your weekly timetable, Saturday to Wednesday." />
      {error && <Alert type="error">{error}</Alert>}
      {!rows || !meta ? <Spinner /> : rows.length === 0 ? (
        <Card><EmptyState icon={CalendarDays} title="No classes scheduled yet" text="Your routine appears here once you are registered for courses and the admin has scheduled them." /></Card>
      ) : (
        <Card flush><RoutineGrid meta={meta} sessions={rows} /></Card>
      )}
    </div>
  );
}
