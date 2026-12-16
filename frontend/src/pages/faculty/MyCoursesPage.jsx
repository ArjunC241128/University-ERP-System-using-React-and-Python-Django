import { useEffect, useState } from "react";
import { LibraryBig, Users } from "lucide-react";
import api, { errorMessage } from "../../api/axios";
import { Alert, Button, Card, EmptyState, Modal, PageHeader, Spinner } from "../../components/ui";

const list = (d) => (Array.isArray(d) ? d : d.results || []);

export default function MyCoursesPage() {
  const [offerings, setOfferings] = useState(null);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(null);
  const [students, setStudents] = useState([]);
  const [loadingList, setLoadingList] = useState(false);

  useEffect(() => {
    api.get("/offerings/", { params: { mine: 1, page_size: 100 } }).then((r) => setOfferings(list(r.data))).catch((e) => { setError(errorMessage(e)); setOfferings([]); });
  }, []);

  async function showClass(o) {
    setOpen(o);
    setLoadingList(true);
    try {
      const { data } = await api.get("/enrollments/", { params: { offering: o.id, status: "registered", page_size: 100 } });
      setStudents(list(data));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoadingList(false);
    }
  }

  if (offerings === null) return <Spinner />;

  return (
    <div>
      <PageHeader title="My Courses" subtitle="Sections assigned to you." />
      <Alert type="error">{error}</Alert>
      {offerings.length === 0 ? (
        <Card><EmptyState icon={LibraryBig} title="No sections assigned" text="Sections appear here once the administration assigns them to you." /></Card>
      ) : (
        <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
          {offerings.map((o) => (
            <Card key={o.id}>
              <p className="text-sm font-semibold uppercase tracking-wide text-blue-700">{o.term_name} · Section {o.section}</p>
              <h2 className="mt-2 text-xl font-semibold text-slate-900">{o.course_code}</h2>
              <p className="text-base text-slate-600">{o.course_title}</p>
              <div className="mt-5 flex items-center justify-between">
                <p className="flex items-center gap-2 text-base text-slate-600"><Users size={20} /> {o.enrolled_count} / {o.capacity} students</p>
                <Button variant="secondary" className="px-4 py-2" onClick={() => showClass(o)}>Class list</Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      {open && (
        <Modal title={`${open.course_code} · Section ${open.section}`} onClose={() => setOpen(null)} wide>
          {loadingList ? <Spinner /> : students.length === 0 ? <p className="text-base text-slate-500">No students are registered yet.</p> : (
            <table className="w-full text-left text-base">
              <thead className="text-sm font-semibold uppercase tracking-wide text-slate-600"><tr><th className="py-2">#</th><th className="py-2">Student ID</th><th className="py-2">Name</th></tr></thead>
              <tbody className="divide-y divide-slate-200">
                {students.map((s, i) => (<tr key={s.id}><td className="py-3 text-slate-500">{i + 1}</td><td className="py-3 font-semibold">{s.student_id}</td><td className="py-3">{s.student_name}</td></tr>))}
              </tbody>
            </table>
          )}
        </Modal>
      )}
    </div>
  );
}
