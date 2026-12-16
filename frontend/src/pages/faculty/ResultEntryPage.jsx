import { useEffect, useState } from "react";
import { Save, Send } from "lucide-react";
import api, { errorMessage } from "../../api/axios";
import { Alert, Badge, Button, Card, EmptyState, Field, PageHeader, Spinner, inputClass } from "../../components/ui";
import { gradeFor, gradeTone } from "../../lib/grading";

const list = (d) => (Array.isArray(d) ? d : d.results || []);

export default function ResultEntryPage() {
  const [offerings, setOfferings] = useState(null);
  const [offering, setOffering] = useState("");
  const [rows, setRows] = useState([]);
  const [marks, setMarks] = useState({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState("");
  const [notice, setNotice] = useState(null);

  useEffect(() => {
    api.get("/offerings/", { params: { mine: 1, page_size: 100 } }).then((r) => {
      const l = list(r.data);
      setOfferings(l);
      if (l.length) setOffering(String(l[0].id));
    }).catch((e) => { setNotice({ type: "error", text: errorMessage(e) }); setOfferings([]); });
  }, []);

  useEffect(() => {
    if (!offering) return;
    setLoading(true);
    api.get("/results/", { params: { offering, page_size: 100 } }).then((r) => {
      const l = list(r.data);
      setRows(l);
      setMarks(Object.fromEntries(l.map((x) => [x.id, x.marks ?? ""])));
    }).catch((e) => setNotice({ type: "error", text: errorMessage(e) })).finally(() => setLoading(false));
  }, [offering]);

  async function save(publish) {
    const bad = rows.find((r) => marks[r.id] !== "" && (Number(marks[r.id]) < 0 || Number(marks[r.id]) > 100));
    if (bad) return setNotice({ type: "error", text: `Marks for ${bad.student_name} must be between 0 and 100.` });
    setSaving(publish ? "publish" : "draft");
    setNotice(null);
    try {
      const payload = { results: rows.map((r) => ({ id: r.id, marks: marks[r.id] === "" ? null : marks[r.id] })), publish };
      const { data } = await api.post("/results/bulk-update/", payload);
      setNotice({ type: "success", text: publish ? "Marks saved and published to students." : "Marks saved as a draft. Students cannot see them yet." });
      const l = data.results || (await api.get("/results/", { params: { offering, page_size: 100 } }).then((r) => list(r.data)));
      setRows(l);
      setMarks(Object.fromEntries(l.map((x) => [x.id, x.marks ?? ""])));
    } catch (e) {
      setNotice({ type: "error", text: errorMessage(e) });
    } finally {
      setSaving("");
    }
  }

  if (offerings === null) return <Spinner />;
  if (offerings.length === 0) return (<div><PageHeader title="Result Entry" /><Card><EmptyState title="No sections assigned" text="You need an assigned section before you can enter marks." /></Card></div>);

  const published = rows.length > 0 && rows.every((r) => r.is_published);

  return (
    <div>
      <PageHeader title="Result Entry" subtitle="Enter marks out of 100. Letter grades are calculated automatically." />
      {notice && <div className="mb-6"><Alert type={notice.type} onClose={() => setNotice(null)}>{notice.text}</Alert></div>}

      <Card flush>
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 p-6">
          <Field id="section" label="Course section" className="min-w-72">
            <select id="section" className={inputClass} value={offering} onChange={(e) => setOffering(e.target.value)}>
              {offerings.map((o) => <option key={o.id} value={o.id}>{o.course_code} · Sec {o.section} · {o.term_name}</option>)}
            </select>
          </Field>
          <div className="flex flex-wrap items-center gap-3">
            {rows.length > 0 && <Badge tone={published ? "success" : "warning"}>{published ? "Published" : "Not fully published"}</Badge>}
            <Button variant="secondary" loading={saving === "draft"} disabled={!rows.length || !!saving} onClick={() => save(false)}><Save size={20} /> Save draft</Button>
            <Button loading={saving === "publish"} disabled={!rows.length || !!saving} onClick={() => save(true)}><Send size={20} /> Save & publish</Button>
          </div>
        </div>

        {loading ? <Spinner /> : rows.length === 0 ? (
          <EmptyState title="No registered students" text="Students will be listed here once they register for this section." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-base">
              <thead className="bg-slate-50 text-sm font-semibold uppercase tracking-wide text-slate-600"><tr><th className="px-6 py-3">Student</th><th className="px-6 py-3">Marks (0–100)</th><th className="px-6 py-3">Grade</th><th className="px-6 py-3">Status</th></tr></thead>
              <tbody className="divide-y divide-slate-200">
                {rows.map((r) => {
                  const g = marks[r.id] === "" ? null : gradeFor(Number(marks[r.id]));
                  return (
                    <tr key={r.id}>
                      <td className="px-6 py-3"><p className="font-semibold text-slate-900">{r.student_name}</p><p className="text-slate-500">{r.student_id}</p></td>
                      <td className="px-6 py-3"><input type="number" min="0" max="100" step="0.01" aria-label={`Marks for ${r.student_name}`} className={`${inputClass} w-32`} value={marks[r.id]} onChange={(e) => setMarks((m) => ({ ...m, [r.id]: e.target.value }))} /></td>
                      <td className="px-6 py-3">{g && g.letter ? <Badge tone={gradeTone(g.letter)}>{g.letter}</Badge> : "—"}</td>
                      <td className="px-6 py-3"><Badge tone={r.is_published ? "success" : "neutral"}>{r.is_published ? "Published" : "Draft"}</Badge></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
