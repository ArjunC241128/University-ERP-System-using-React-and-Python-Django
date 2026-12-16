import { useEffect, useMemo, useState } from "react";
import { Award, GraduationCap } from "lucide-react";
import api, { errorMessage } from "../../api/axios";
import { Alert, Badge, Card, EmptyState, PageHeader, Spinner, StatCard } from "../../components/ui";
import { BarCard, LineCard, SERIES } from "../../components/charts";
import { gradeTone } from "../../lib/grading";

export default function ResultsPage() {
  const [rows, setRows] = useState(null);
  const [dash, setDash] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([api.get("/results/", { params: { page_size: 100 } }), api.get("/dashboard/")])
      .then(([r, d]) => {
        setRows(Array.isArray(r.data) ? r.data : r.data.results);
        setDash(d.data);
      })
      .catch((e) => {
        setError(errorMessage(e));
        setRows([]);
      });
  }, []);

  const terms = useMemo(() => {
    const map = new Map();
    (rows || []).forEach((r) => map.set(r.term_name, [...(map.get(r.term_name) || []), r]));
    return [...map.entries()];
  }, [rows]);

  if (rows === null) return <Spinner />;

  return (
    <div>
      <PageHeader title="Results" subtitle="Published grades for every term." />
      <Alert type="error">{error}</Alert>
      {dash && (
        <div className="grid gap-6 sm:grid-cols-2">
          <StatCard label="Cumulative GPA" value={dash.cards.cgpa != null ? dash.cards.cgpa.toFixed(2) : "—"} icon={Award} tone="blue" hint="Out of 4.00" />
          <StatCard label="Credits earned" value={dash.cards.credits_earned} icon={GraduationCap} tone="green" />
        </div>
      )}

      {dash && rows.length > 0 && (
        <div className="mt-6 grid gap-6 xl:grid-cols-2">
          <LineCard title="GPA by term" subtitle="Term GPA over time" data={dash.gpa_trend} xKey="term" series={[{ key: "gpa", name: "GPA", color: SERIES[0] }]} yDomain={[0, 4]} format={(v) => Number(v).toFixed(2)} />
          <BarCard title="Grade distribution" subtitle="Letter grades received" data={dash.grade_distribution} xKey="grade" series={[{ key: "count", name: "Courses", color: SERIES[0] }]} />
        </div>
      )}

      <div className="mt-6 space-y-6">
        {terms.length === 0 && !error && (
          <Card><EmptyState icon={Award} title="No published results yet" text="Results appear here once your instructors publish them." /></Card>
        )}
        {terms.map(([term, list]) => (
          <Card key={term} title={term} flush>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-base">
                <thead className="bg-slate-50 text-sm font-semibold uppercase tracking-wide text-slate-600">
                  <tr><th className="px-6 py-3">Course</th><th className="px-6 py-3 text-right">Credits</th><th className="px-6 py-3 text-right">Marks</th><th className="px-6 py-3">Grade</th><th className="px-6 py-3 text-right">Grade point</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {list.map((r) => (
                    <tr key={r.id}>
                      <td className="px-6 py-4"><p className="font-semibold text-slate-900">{r.course_code}</p><p className="text-slate-500">{r.course_title}</p></td>
                      <td className="px-6 py-4 text-right tabular-nums">{r.credit}</td>
                      <td className="px-6 py-4 text-right tabular-nums">{r.marks ?? "—"}</td>
                      <td className="px-6 py-4">{r.grade ? <Badge tone={gradeTone(r.grade)}>{r.grade}</Badge> : "—"}</td>
                      <td className="px-6 py-4 text-right tabular-nums">{r.grade_point != null ? Number(r.grade_point).toFixed(2) : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
