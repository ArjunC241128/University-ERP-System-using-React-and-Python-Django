import { useEffect, useMemo, useState } from "react";
import { Trash2 } from "lucide-react";
import api, { errorMessage } from "../../api/axios";
import { Alert, Button, Card, Field, Modal, PageHeader, Spinner, inputClass } from "../../components/ui";
import { RoutineGrid } from "../shared/MyRoutinePage";

const unwrap = (r) => (Array.isArray(r.data) ? r.data : r.data.results);

export default function RoutineBuilderPage() {
  const [meta, setMeta] = useState(null);
  const [terms, setTerms] = useState([]);
  const [depts, setDepts] = useState([]);
  const [term, setTerm] = useState("");
  const [dept, setDept] = useState("");
  const [semester, setSemester] = useState("1");
  const [section, setSection] = useState("A");
  const [offerings, setOfferings] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [cell, setCell] = useState(null); // {day, period, session}
  const [msg, setMsg] = useState(null);

  useEffect(() => {
    Promise.all([api.get("/routine/slots/"), api.get("/terms/", { params: { page_size: 100 } }), api.get("/departments/", { params: { page_size: 100 } })])
      .then(([m, t, d]) => {
        setMeta(m.data);
        const ts = unwrap(t), ds = unwrap(d);
        setTerms(ts); setDepts(ds);
        setTerm(String((ts.find((x) => x.is_current) || ts[0] || {}).id || ""));
        setDept(String((ds[0] || {}).id || ""));
      })
      .catch((e) => setMsg({ type: "error", text: errorMessage(e) }));
  }, []);

  const load = async () => {
    if (!term || !dept) return;
    setLoading(true);
    try {
      const params = { term, department: dept, semester, section };
      const [o, s] = await Promise.all([
        api.get("/offerings/", { params: { term, department: dept, page_size: 100 } }),
        api.get("/routine/", { params }),
      ]);
      setOfferings(unwrap(o).filter((x) => String(x.semester) === semester && x.section === section));
      setSessions(s.data);
    } catch (e) {
      setMsg({ type: "error", text: errorMessage(e) });
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [term, dept, semester, section]);

  return (
    <div className="space-y-6">
      <PageHeader title="Class Routine" subtitle="Click a slot to assign a course. Saturday to Wednesday, 50-minute periods." />
      {msg && <Alert type={msg.type} onClose={() => setMsg(null)}>{msg.text}</Alert>}
      <Card>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field id="r-term" label="Term">
            <select id="r-term" className={inputClass} value={term} onChange={(e) => setTerm(e.target.value)}>
              {terms.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </Field>
          <Field id="r-dept" label="Department">
            <select id="r-dept" className={inputClass} value={dept} onChange={(e) => setDept(e.target.value)}>
              {depts.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </Field>
          <Field id="r-sem" label="Semester">
            <select id="r-sem" className={inputClass} value={semester} onChange={(e) => setSemester(e.target.value)}>
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((n) => <option key={n} value={n}>Semester {n}</option>)}
            </select>
          </Field>
          <Field id="r-sec" label="Section">
            <select id="r-sec" className={inputClass} value={section} onChange={(e) => setSection(e.target.value)}>
              {["A", "B", "C", "D"].map((s) => <option key={s} value={s}>Section {s}</option>)}
            </select>
          </Field>
        </div>
        {!loading && offerings.length === 0 && (
          <p className="mt-4 text-base text-amber-700">
            No course sections exist for this term, department, semester and section. Create them first under <strong>Course Offerings</strong>.
          </p>
        )}
      </Card>
      <Card flush>
        {loading || !meta ? <div className="p-6"><Spinner /></div> : (
          <RoutineGrid meta={meta} sessions={sessions} showSection={false} onCell={(day, period, session) => setCell({ day, period, session })} />
        )}
      </Card>
      {cell && (
        <SlotModal
          meta={meta} cell={cell} offerings={offerings}
          onClose={() => setCell(null)}
          onDone={(text) => { setCell(null); setMsg({ type: "success", text }); load(); }}
        />
      )}
    </div>
  );
}

function SlotModal({ meta, cell, offerings, onClose, onDone }) {
  const { day, period, session } = cell;
  const [offering, setOffering] = useState(session ? String(session.offering) : String(offerings[0]?.id || ""));
  const [room, setRoom] = useState(session?.room || "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const dayLabel = meta.days.find((d) => d.value === day)?.label;
  const time = meta.periods.find((p) => p.period === period)?.label;

  const save = async () => {
    setBusy(true); setError("");
    try {
      const body = { offering: Number(offering), day, period, room };
      if (session) await api.put(`/routine/${session.id}/`, body); else await api.post("/routine/", body);
      onDone("Class saved.");
    } catch (e) {
      const d = e.response?.data;
      setError(d?.non_field_errors?.[0] || (d && Object.values(d).flat()[0]) || errorMessage(e));
      setBusy(false);
    }
  };
  const remove = async () => {
    setBusy(true);
    try { await api.delete(`/routine/${session.id}/`); onDone("Class removed."); }
    catch (e) { setError(errorMessage(e)); setBusy(false); }
  };

  return (
    <Modal title={`${dayLabel} · Period ${period}`} onClose={onClose}>
      <p className="mb-4 text-base text-slate-600">{time}</p>
      {error && <div className="mb-4"><Alert type="error">{error}</Alert></div>}
      <div className="space-y-4">
        <Field id="s-off" label="Course section">
          <select id="s-off" className={inputClass} value={offering} onChange={(e) => setOffering(e.target.value)}>
            {offerings.map((o) => <option key={o.id} value={o.id}>{o.course_code} · {o.course_title}{o.faculty_name ? ` (${o.faculty_name})` : ""}</option>)}
          </select>
        </Field>
        <Field id="s-room" label="Room" hint="Optional. The same room cannot be used twice in one period.">
          <input id="s-room" className={inputClass} value={room} maxLength={30} onChange={(e) => setRoom(e.target.value)} />
        </Field>
      </div>
      <div className="mt-6 flex items-center justify-between gap-3">
        {session ? <Button variant="danger" onClick={remove} loading={busy}><Trash2 size={18} /> Remove</Button> : <span />}
        <div className="flex gap-3">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={save} loading={busy} disabled={!offering}>Save</Button>
        </div>
      </div>
    </Modal>
  );
}
