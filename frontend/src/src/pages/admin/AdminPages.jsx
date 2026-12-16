/**
 * Admin management screens. Each one is just configuration for <ResourcePage/>,
 * so every screen shares the same layout, type scale and behaviour.
 */
import { useState } from "react";
import { Ban, CheckCircle2, Eye, EyeOff, FilePlus2, HandCoins, ReceiptText, Wallet } from "lucide-react";
import api, { errorMessage, fieldErrors } from "../../api/axios";
import ResourcePage from "../../components/ResourcePage";
import { Alert, Avatar, Badge, Button, Field, Modal, RoleBadge, StatusBadge, inputClass } from "../../components/ui";
import { fmtBDT, fmtDate, fmtMonth, fmtTime } from "../../lib/format";
import { gradeTone } from "../../lib/grading";

/* ---------- shared bits ---------- */

const DEPARTMENT = { name: "department", label: "Department", type: "select", optionsFrom: "/departments/", optionLabel: (d) => d.name };
const TERM = { name: "term", label: "Term", type: "select", optionsFrom: "/terms/", optionLabel: (t) => t.name };
const termFilter = { name: "term", label: "All terms", optionsFrom: "/terms/", optionLabel: (t) => t.name };
const deptFilter = { name: "department", label: "All departments", optionsFrom: "/departments/", optionLabel: (d) => d.name };
const yesNo = (v) => <Badge tone={v ? "success" : "neutral"}>{v ? "Yes" : "No"}</Badge>;

const person = (row) => (
  <div className="flex items-center gap-3">
    <Avatar user={row} size={40} />
    <div className="leading-tight">
      <p className="font-semibold text-slate-900">{row.full_name}</p>
      <p className="text-slate-500">{row.username}</p>
    </div>
  </div>
);

const personLabel = (u) => `${u.full_name || u.username} (${u.username})`;

/** Activate / deactivate (also approves a pending faculty sign-up). */
function activeToggle(endpoint) {
  return (row, { reload, notify }) => (
    <button
      title={row.is_active ? "Deactivate account" : "Activate / approve account"}
      aria-label={row.is_active ? "Deactivate account" : "Activate account"}
      className={`rounded-lg p-2 ${row.is_active ? "text-slate-600 hover:bg-amber-50 hover:text-amber-700" : "text-emerald-700 hover:bg-emerald-50"}`}
      onClick={async () => {
        try {
          await api.patch(`${endpoint}${row.id}/`, { is_active: !row.is_active });
          notify(row.is_active ? `${row.full_name} was deactivated.` : `${row.full_name} is now active.`);
          reload();
        } catch (e) {
          notify(errorMessage(e), "error");
        }
      }}
    >
      {row.is_active ? <Ban size={20} /> : <CheckCircle2 size={20} />}
    </button>
  );
}

/* ---------- people ---------- */

export function StudentsPage() {
  return (
    <ResourcePage
      title="Students"
      subtitle="Admissions, profiles and academic standing."
      endpoint="/students/"
      itemName="student"
      searchPlaceholder="Search by name, ID or email…"
      filters={[deptFilter]}
      columns={[
        { key: "name", label: "Student", render: person },
        { key: "department_name", label: "Department", render: (r) => r.department_name || "—" },
        { key: "batch", label: "Batch", render: (r) => r.batch ?? "—" },
        { key: "current_semester", label: "Semester" },
        { key: "cgpa", label: "CGPA", align: "right", render: (r) => (r.cgpa ? Number(r.cgpa).toFixed(2) : "—") },
        { key: "is_active", label: "Status", render: (r) => <StatusBadge active={r.is_active} /> },
      ]}
      rowActions={activeToggle("/students/")}
      fields={[
        { name: "username", label: "Student ID", required: true },
        { name: "first_name", label: "First name", required: true },
        { name: "last_name", label: "Last name" },
        { name: "email", label: "Email", type: "email" },
        { name: "phone", label: "Phone" },
        DEPARTMENT,
        { name: "batch", label: "Batch", type: "number" },
        { name: "current_semester", label: "Current semester", type: "number", min: 1, default: 1, required: true },
        { name: "admission_date", label: "Admission date", type: "date" },
        { name: "guardian_name", label: "Guardian name" },
        { name: "guardian_phone", label: "Guardian phone" },
        { name: "address", label: "Address", type: "textarea" },
        { name: "password", label: "Password", type: "password", hint: "Leave blank when editing to keep the current one." },
        { name: "is_active", label: "Account", type: "checkbox", checkboxLabel: "Active", default: true },
      ]}
    />
  );
}

export function StaffPage() {
  return (
    <ResourcePage
      title="Staff & Faculty"
      subtitle="Employees, designations and salary details used for payroll."
      endpoint="/employees/"
      itemName="employee"
      searchPlaceholder="Search by name, ID or designation…"
      filters={[deptFilter]}
      columns={[
        { key: "name", label: "Employee", render: person },
        { key: "role", label: "Role", render: (r) => <RoleBadge role={r.role} /> },
        { key: "designation", label: "Designation", render: (r) => r.designation || "—" },
        { key: "department_name", label: "Department", render: (r) => r.department_name || "—" },
        { key: "base_salary", label: "Base salary", align: "right", render: (r) => fmtBDT(r.base_salary) },
        { key: "is_active", label: "Status", render: (r) => <StatusBadge active={r.is_active} /> },
      ]}
      rowActions={activeToggle("/employees/")}
      fields={[
        { name: "username", label: "Employee ID", required: true },
        { name: "first_name", label: "First name", required: true },
        { name: "last_name", label: "Last name" },
        { name: "email", label: "Email", type: "email" },
        { name: "phone", label: "Phone" },
        { name: "role", label: "Role", type: "select", required: true, default: "faculty", options: [{ value: "faculty", label: "Faculty" }, { value: "admin", label: "Admin" }] },
        DEPARTMENT,
        { name: "designation", label: "Designation" },
        { name: "joining_date", label: "Joining date", type: "date" },
        { name: "base_salary", label: "Base salary (BDT)", type: "number", step: "0.01", min: 0, default: 0 },
        { name: "allowances", label: "Allowances (BDT)", type: "number", step: "0.01", min: 0, default: 0 },
        { name: "deductions", label: "Deductions (BDT)", type: "number", step: "0.01", min: 0, default: 0 },
        { name: "password", label: "Password", type: "password", hint: "Leave blank when editing to keep the current one." },
        { name: "is_active", label: "Account", type: "checkbox", checkboxLabel: "Active", default: true },
      ]}
    />
  );
}

export function UsersPage() {
  return (
    <ResourcePage
      title="All Accounts"
      subtitle="Every sign-in on the platform. Approve pending faculty sign-ups here."
      endpoint="/users/"
      itemName="account"
      searchPlaceholder="Search by name, ID or email…"
      filters={[{ name: "role", label: "All roles", options: [{ value: "student", label: "Students" }, { value: "faculty", label: "Faculty" }, { value: "admin", label: "Admins" }] }]}
      columns={[
        { key: "name", label: "User", render: person },
        { key: "role", label: "Role", render: (r) => <RoleBadge role={r.role} /> },
        { key: "email", label: "Email", render: (r) => r.email || "—" },
        { key: "is_active", label: "Status", render: (r) => (r.is_active ? <StatusBadge active /> : <Badge tone="warning">Inactive / pending</Badge>) },
        { key: "date_joined", label: "Joined", render: (r) => fmtDate(r.date_joined) },
      ]}
      rowActions={activeToggle("/users/")}
      fields={[
        { name: "username", label: "User ID", required: true },
        { name: "first_name", label: "First name", required: true },
        { name: "last_name", label: "Last name" },
        { name: "email", label: "Email", type: "email" },
        { name: "phone", label: "Phone" },
        { name: "role", label: "Role", type: "select", required: true, default: "student", options: [{ value: "student", label: "Student" }, { value: "faculty", label: "Faculty" }, { value: "admin", label: "Admin" }] },
        DEPARTMENT,
        { name: "password", label: "Password", type: "password", hint: "Leave blank when editing to keep the current one." },
        { name: "is_active", label: "Account", type: "checkbox", checkboxLabel: "Active", default: true },
      ]}
    />
  );
}

/* ---------- academics ---------- */

export function DepartmentsPage() {
  return (
    <ResourcePage
      title="Departments"
      subtitle="Academic departments and their size."
      endpoint="/departments/"
      itemName="department"
      columns={[
        { key: "code", label: "Code", render: (r) => <span className="font-semibold">{r.code}</span> },
        { key: "name", label: "Department" },
        { key: "student_count", label: "Students", align: "right" },
        { key: "course_count", label: "Courses", align: "right" },
      ]}
      fields={[
        { name: "code", label: "Code", required: true, hint: "Short code, for example CSE." },
        { name: "name", label: "Department name", required: true },
      ]}
    />
  );
}

export function TermsPage() {
  return (
    <ResourcePage
      title="Terms"
      subtitle="Semesters, and whether students can currently register."
      endpoint="/terms/"
      itemName="term"
      searchPlaceholder="Search terms…"
      columns={[
        { key: "name", label: "Term", render: (r) => <span className="font-semibold">{r.name}</span> },
        { key: "start_date", label: "Starts", render: (r) => fmtDate(r.start_date) },
        { key: "end_date", label: "Ends", render: (r) => fmtDate(r.end_date) },
        { key: "registration_open", label: "Registration", render: (r) => <Badge tone={r.registration_open ? "success" : "neutral"}>{r.registration_open ? "Open" : "Closed"}</Badge> },
        { key: "is_current", label: "Current", render: (r) => yesNo(r.is_current) },
      ]}
      rowActions={(row, { reload, notify }) => (
        <Button
          variant="ghost"
          className="px-3 py-2"
          onClick={async () => {
            try {
              await api.patch(`/terms/${row.id}/`, { registration_open: !row.registration_open });
              notify(`Registration for ${row.name} is now ${row.registration_open ? "closed" : "open"}.`);
              reload();
            } catch (e) {
              notify(errorMessage(e), "error");
            }
          }}
        >
          {row.registration_open ? "Close registration" : "Open registration"}
        </Button>
      )}
      fields={[
        { name: "name", label: "Term name", required: true, hint: "For example Spring 2027." },
        { name: "start_date", label: "Start date", type: "date", required: true },
        { name: "end_date", label: "End date", type: "date", required: true },
        { name: "registration_open", label: "Registration", type: "checkbox", checkboxLabel: "Open for course registration" },
        { name: "is_current", label: "Current term", type: "checkbox", checkboxLabel: "This is the current term" },
      ]}
    />
  );
}

export function CoursesPage() {
  return (
    <ResourcePage
      title="Courses"
      subtitle="The course catalogue."
      endpoint="/courses/"
      itemName="course"
      searchPlaceholder="Search by code or title…"
      filters={[deptFilter]}
      columns={[
        { key: "code", label: "Code", render: (r) => <span className="font-semibold">{r.code}</span> },
        { key: "title", label: "Title" },
        { key: "department_code", label: "Dept." },
        { key: "credit", label: "Credits", align: "right" },
        { key: "semester_level", label: "Semester", align: "right" },
      ]}
      fields={[
        { name: "code", label: "Course code", required: true },
        { name: "title", label: "Title", required: true },
        { name: "credit", label: "Credits", type: "number", step: "0.5", min: 0.5, default: 3, required: true },
        { ...DEPARTMENT, required: true },
        { name: "semester_level", label: "Semester level", type: "number", min: 1, default: 1, required: true },
        { name: "description", label: "Description", type: "textarea" },
      ]}
    />
  );
}

export function OfferingsPage() {
  return (
    <ResourcePage
      title="Course Offerings"
      subtitle="Sections of a course in a term, with instructor and capacity."
      endpoint="/offerings/"
      itemName="offering"
      searchPlaceholder="Search by course or instructor…"
      filters={[termFilter, deptFilter]}
      columns={[
        { key: "course_code", label: "Course", render: (r) => (<div className="leading-tight"><p className="font-semibold">{r.course_code}</p><p className="text-slate-500">{r.course_title}</p></div>) },
        { key: "term_name", label: "Term" },
        { key: "section", label: "Section" },
        { key: "faculty_name", label: "Instructor", render: (r) => r.faculty_name || "Unassigned" },
        { key: "seats", label: "Seats", align: "right", render: (r) => `${r.enrolled_count} / ${r.capacity}` },
      ]}
      fields={[
        { name: "course", label: "Course", type: "lookup", required: true, endpoint: "/courses/", optionLabel: (c) => `${c.code} — ${c.title}`, initialLabel: (r) => `${r.course_code} — ${r.course_title}` },
        { ...TERM, required: true },
        { name: "faculty", label: "Instructor", type: "lookup", endpoint: "/employees/", optionLabel: personLabel, initialLabel: (r) => r.faculty_name, hint: "Search by name or ID." },
        { name: "section", label: "Section", required: true, default: "A" },
        { name: "capacity", label: "Capacity", type: "number", min: 1, default: 60, required: true },
      ]}
    />
  );
}

export function RegistrationsPage() {
  return (
    <ResourcePage
      title="Registrations"
      subtitle="Which students are registered in which sections."
      endpoint="/enrollments/"
      itemName="registration"
      searchPlaceholder="Search by student, ID or course…"
      filters={[termFilter, { name: "status", label: "All statuses", options: [{ value: "registered", label: "Registered" }, { value: "dropped", label: "Dropped" }] }]}
      columns={[
        { key: "student_name", label: "Student", render: (r) => (<div className="leading-tight"><p className="font-semibold">{r.student_name}</p><p className="text-slate-500">{r.student_id}</p></div>) },
        { key: "course_code", label: "Course", render: (r) => `${r.course_code} · ${r.course_title}` },
        { key: "term_name", label: "Term" },
        { key: "section", label: "Sec." },
        { key: "status", label: "Status", render: (r) => <Badge tone={r.status === "registered" ? "success" : "neutral"}>{r.status === "registered" ? "Registered" : "Dropped"}</Badge> },
      ]}
      fields={[
        { name: "student", label: "Student", type: "lookup", required: true, endpoint: "/students/", optionLabel: personLabel, initialLabel: (r) => `${r.student_name} (${r.student_id})`, hint: "Search by name or ID." },
        { name: "offering", label: "Course section", type: "lookup", required: true, endpoint: "/offerings/", optionLabel: (o) => `${o.course_code} · Sec ${o.section} · ${o.term_name}`, initialLabel: (r) => `${r.course_code} · Sec ${r.section} · ${r.term_name}` },
        { name: "status", label: "Status", type: "select", required: true, default: "registered", options: [{ value: "registered", label: "Registered" }, { value: "dropped", label: "Dropped" }] },
      ]}
    />
  );
}

const EXAM_TYPES = [{ value: "quiz", label: "Quiz" }, { value: "midterm", label: "Midterm" }, { value: "final", label: "Final" }];
export const examColumns = [
  { key: "date", label: "Date", nowrap: true, render: (r) => fmtDate(r.date) },
  { key: "start_time", label: "Time", nowrap: true, render: (r) => `${fmtTime(r.start_time)} · ${r.duration_minutes} min` },
  { key: "course_code", label: "Course", render: (r) => (<div className="leading-tight"><p className="font-semibold">{r.course_code}</p><p className="text-slate-500">{r.course_title}</p></div>) },
  { key: "exam_type", label: "Type", render: (r) => <Badge tone={r.exam_type === "final" ? "danger" : r.exam_type === "midterm" ? "warning" : "info"}>{r.exam_type_label}</Badge> },
  { key: "room", label: "Room", render: (r) => r.room || "—" },
  { key: "total_marks", label: "Marks", align: "right" },
];

export function ExamsAdminPage() {
  return (
    <ResourcePage
      title="Examinations"
      subtitle="Schedule quizzes, midterms and finals."
      endpoint="/exams/"
      itemName="exam"
      searchPlaceholder="Search by course or room…"
      filters={[termFilter, { name: "type", label: "All types", options: EXAM_TYPES }]}
      columns={examColumns}
      fields={[
        { name: "offering", label: "Course section", type: "lookup", required: true, endpoint: "/offerings/", optionLabel: (o) => `${o.course_code} · Sec ${o.section} · ${o.term_name}`, initialLabel: (r) => `${r.course_code} · Sec ${r.section} · ${r.term_name}` },
        { name: "exam_type", label: "Exam type", type: "select", required: true, default: "midterm", options: EXAM_TYPES },
        { name: "date", label: "Date", type: "date", required: true },
        { name: "start_time", label: "Start time", type: "time", required: true, getValue: (r) => (r.start_time || "").slice(0, 5) },
        { name: "duration_minutes", label: "Duration (minutes)", type: "number", min: 10, default: 90, required: true },
        { name: "room", label: "Room" },
        { name: "total_marks", label: "Total marks", type: "number", min: 1, default: 100, required: true },
      ]}
    />
  );
}

export function ResultsAdminPage() {
  return (
    <ResourcePage
      title="Results"
      subtitle="Marks entered by faculty. Edit a mark here or publish it to the student."
      endpoint="/results/"
      itemName="result"
      canCreate={false}
      canDelete={false}
      searchPlaceholder="Search by student, ID or course…"
      filters={[termFilter, { name: "published", label: "All results", options: [{ value: "true", label: "Published" }, { value: "false", label: "Not published" }] }]}
      columns={[
        { key: "student_name", label: "Student", render: (r) => (<div className="leading-tight"><p className="font-semibold">{r.student_name}</p><p className="text-slate-500">{r.student_id}</p></div>) },
        { key: "course_code", label: "Course", render: (r) => `${r.course_code} · Sec ${r.section}` },
        { key: "term_name", label: "Term" },
        { key: "marks", label: "Marks", align: "right", render: (r) => (r.marks ?? "—") },
        { key: "grade", label: "Grade", render: (r) => (r.grade ? <Badge tone={gradeTone(r.grade)}>{r.grade}</Badge> : "—") },
        { key: "is_published", label: "Published", render: (r) => <Badge tone={r.is_published ? "success" : "warning"}>{r.is_published ? "Published" : "Draft"}</Badge> },
      ]}
      rowActions={(row, { reload, notify }) => (
        <button
          title={row.is_published ? "Unpublish" : "Publish"}
          aria-label={row.is_published ? "Unpublish result" : "Publish result"}
          className="rounded-lg p-2 text-slate-600 hover:bg-blue-50 hover:text-blue-700"
          onClick={async () => {
            try {
              await api.patch(`/results/${row.id}/`, { is_published: !row.is_published });
              notify(row.is_published ? "Result hidden from the student." : "Result published.");
              reload();
            } catch (e) {
              notify(errorMessage(e), "error");
            }
          }}
        >
          {row.is_published ? <EyeOff size={20} /> : <Eye size={20} />}
        </button>
      )}
      fields={[
        { name: "marks", label: "Marks (0–100)", type: "number", step: "0.01", min: 0, hint: "The letter grade is calculated automatically." },
        { name: "is_published", label: "Visibility", type: "checkbox", checkboxLabel: "Published to the student" },
      ]}
    />
  );
}

/* ---------- finance ---------- */

const INVOICE_TONE = { paid: "success", unpaid: "warning", cancelled: "neutral" };

function RecordPaymentButton({ row, ctx }) {
  const [open, setOpen] = useState(false);
  const [method, setMethod] = useState("cash");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  if (row.status !== "unpaid") return null;

  async function submit() {
    setSaving(true);
    setError("");
    try {
      await api.post(`/invoices/${row.id}/record-payment/`, { method });
      setOpen(false);
      ctx.notify(`Payment recorded for ${row.invoice_no}.`);
      ctx.reload();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <button title="Record cash or bank payment" aria-label="Record payment" onClick={() => setOpen(true)} className="rounded-lg p-2 text-emerald-700 hover:bg-emerald-50">
        <HandCoins size={20} />
      </button>
      {open && (
        <Modal title="Record payment" onClose={() => setOpen(false)}>
          <p className="mb-5 text-base text-slate-700">
            {row.invoice_no} · {row.student_name} · <strong>{fmtBDT(row.amount)}</strong>
          </p>
          <Alert type="error">{error}</Alert>
          <Field id="pay-method" label="Received by">
            <select id="pay-method" className={inputClass} value={method} onChange={(e) => setMethod(e.target.value)}>
              <option value="cash">Cash at the accounts office</option>
              <option value="bank">Bank deposit</option>
            </select>
          </Field>
          <div className="mt-6 flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
            <Button variant="success" loading={saving} onClick={submit}>Mark as paid</Button>
          </div>
        </Modal>
      )}
    </>
  );
}

function BulkInvoiceButton({ ctx }) {
  const [open, setOpen] = useState(false);
  const [v, setV] = useState({ title: "", amount: "", due_date: "", term: "", department: "", semester: "" });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [terms, setTerms] = useState([]);
  const [depts, setDepts] = useState([]);
  const set = (k) => (e) => setV((s) => ({ ...s, [k]: e.target.value }));

  async function show() {
    setOpen(true);
    const [t, d] = await Promise.all([api.get("/terms/", { params: { page_size: 100 } }), api.get("/departments/", { params: { page_size: 100 } })]).catch(() => [null, null]);
    if (t) setTerms(t.data.results || t.data);
    if (d) setDepts(d.data.results || d.data);
  }

  async function submit(e) {
    e.preventDefault();
    setSaving(true);
    setError("");
    setErrors({});
    try {
      const body = Object.fromEntries(Object.entries(v).filter(([, x]) => x !== ""));
      const { data } = await api.post("/invoices/bulk-create/", body);
      setOpen(false);
      ctx.notify(`${data.created} invoice${data.created === 1 ? "" : "s"} created${data.skipped ? `, ${data.skipped} skipped (already invoiced)` : ""}.`);
      ctx.reload();
    } catch (err) {
      const fe = fieldErrors(err);
      setErrors(fe);
      if (!Object.keys(fe).length) setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Button variant="secondary" onClick={show}>
        <FilePlus2 size={20} /> Generate invoices
      </Button>
      {open && (
        <Modal title="Generate invoices" onClose={() => setOpen(false)}>
          <form onSubmit={submit} className="space-y-5" noValidate>
            <p className="text-base text-slate-600">Creates one invoice for every active student that matches. Students who already have this invoice are skipped.</p>
            <Alert type="error">{error}</Alert>
            <Field id="b-title" label="Invoice title" required error={errors.title}><input id="b-title" className={inputClass} value={v.title} onChange={set("title")} placeholder="Tuition fee — Spring 2027" /></Field>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field id="b-amount" label="Amount (BDT)" required error={errors.amount}><input id="b-amount" type="number" min="1" className={inputClass} value={v.amount} onChange={set("amount")} /></Field>
              <Field id="b-due" label="Due date" required><input id="b-due" type="date" className={inputClass} value={v.due_date} onChange={set("due_date")} /></Field>
              <Field id="b-term" label="Term">
                <select id="b-term" className={inputClass} value={v.term} onChange={set("term")}><option value="">None</option>{terms.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
              </Field>
              <Field id="b-dept" label="Department">
                <select id="b-dept" className={inputClass} value={v.department} onChange={set("department")}><option value="">All departments</option>{depts.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
              </Field>
              <Field id="b-sem" label="Semester"><input id="b-sem" type="number" min="1" max="12" className={inputClass} value={v.semester} onChange={set("semester")} placeholder="All semesters" /></Field>
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <Button type="button" variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" loading={saving} disabled={!v.title || !v.amount || !v.due_date}>Generate</Button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}

export function InvoicesPage() {
  return (
    <ResourcePage
      title="Fee Invoices"
      subtitle="Tuition and other charges. Students pay online through SSLCommerz."
      endpoint="/invoices/"
      itemName="invoice"
      searchPlaceholder="Search by student, ID or invoice…"
      filters={[{ name: "status", label: "All statuses", options: [{ value: "unpaid", label: "Unpaid" }, { value: "paid", label: "Paid" }, { value: "cancelled", label: "Cancelled" }] }, termFilter]}
      headerActions={(ctx) => <BulkInvoiceButton ctx={ctx} />}
      rowActions={(row, ctx) => <RecordPaymentButton row={row} ctx={ctx} />}
      columns={[
        { key: "invoice_no", label: "Invoice", nowrap: true, render: (r) => <span className="font-semibold">{r.invoice_no}</span> },
        { key: "student_name", label: "Student", render: (r) => (<div className="leading-tight"><p className="font-semibold">{r.student_name}</p><p className="text-slate-500">{r.student_id}</p></div>) },
        { key: "title", label: "Description" },
        { key: "amount", label: "Amount", align: "right", render: (r) => fmtBDT(r.amount) },
        { key: "due_date", label: "Due", nowrap: true, render: (r) => fmtDate(r.due_date) },
        { key: "status", label: "Status", render: (r) => r.is_overdue ? <Badge tone="danger">Overdue</Badge> : <Badge tone={INVOICE_TONE[r.status]}>{r.status[0].toUpperCase() + r.status.slice(1)}</Badge> },
      ]}
      fields={[
        { name: "student", label: "Student", type: "lookup", required: true, endpoint: "/students/", optionLabel: personLabel, initialLabel: (r) => `${r.student_name} (${r.student_id})` },
        { ...TERM },
        { name: "title", label: "Description", required: true },
        { name: "amount", label: "Amount (BDT)", type: "number", step: "0.01", min: 1, required: true },
        { name: "due_date", label: "Due date", type: "date", required: true },
        { name: "status", label: "Status", type: "select", required: true, default: "unpaid", options: [{ value: "unpaid", label: "Unpaid" }, { value: "cancelled", label: "Cancelled" }], hint: "To mark an invoice as paid use the Record payment action." },
      ]}
    />
  );
}

const PAY_TONE = { success: "success", pending: "warning", failed: "danger", cancelled: "neutral" };

export const paymentColumns = (admin) => [
  { key: "paid_at", label: "Date", nowrap: true, render: (r) => fmtDate(r.paid_at || r.created_at) },
  ...(admin ? [{ key: "student_name", label: "Student", render: (r) => (<div className="leading-tight"><p className="font-semibold">{r.student_name}</p><p className="text-slate-500">{r.student_id}</p></div>) }] : []),
  { key: "invoice_title", label: "For", render: (r) => (<div className="leading-tight"><p>{r.invoice_title}</p><p className="text-slate-500">{r.invoice_no}</p></div>) },
  { key: "method_label", label: "Paid via", render: (r) => (r.channel_label ? `${r.channel_label}` : r.method_label) },
  { key: "tran_id", label: "Transaction", render: (r) => <span className="font-mono text-sm text-slate-600">{r.tran_id}</span> },
  { key: "amount", label: "Amount", align: "right", render: (r) => fmtBDT(r.amount) },
  { key: "status", label: "Status", render: (r) => <Badge tone={PAY_TONE[r.status]}>{r.status[0].toUpperCase() + r.status.slice(1)}</Badge> },
];

function PaymentDetailsButton({ row }) {
  const [open, setOpen] = useState(false);
  const item = (label, value) => (
    <div>
      <dt className="text-sm font-semibold uppercase tracking-wide text-slate-500">{label}</dt>
      <dd className="mt-1 break-words text-base text-slate-900">{value || "—"}</dd>
    </div>
  );
  return (
    <>
      <button title="View payment details" aria-label="View payment details" onClick={() => setOpen(true)} className="rounded-lg p-2 text-slate-600 hover:bg-blue-50 hover:text-blue-700">
        <ReceiptText size={20} />
      </button>
      {open && (
        <Modal title="Payment details" onClose={() => setOpen(false)} wide>
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <p className="text-3xl font-bold text-slate-900">{fmtBDT(row.amount)}</p>
            <Badge tone={PAY_TONE[row.status]}>{row.status[0].toUpperCase() + row.status.slice(1)}</Badge>
          </div>
          <dl className="grid gap-x-6 gap-y-5 sm:grid-cols-2">
            {item("Student", `${row.student_name} (${row.student_id})`)}
            {item("Invoice", `${row.invoice_no} · ${row.invoice_title}`)}
            {item("Paid via", row.channel_label || row.method_label)}
            {item("Gateway", row.provider)}
            {item("Transaction ID", row.tran_id)}
            {item("Gateway reference", row.bank_tran_id)}
            {item("Wallet number", row.wallet_number)}
            {item("Started", fmtDate(row.created_at))}
            {item("Paid on", row.paid_at ? fmtDate(row.paid_at) : "")}
          </dl>
          {(row.payer_name || row.address) && (
            <>
              <h3 className="mb-4 mt-8 border-t border-slate-200 pt-6 text-xl font-semibold text-slate-900">Billing information submitted</h3>
              <dl className="grid gap-x-6 gap-y-5 sm:grid-cols-2">
                {item("Name", row.payer_name)}
                {item("Email", row.payer_email)}
                {item("Mobile", row.payer_phone)}
                {item("Country", row.country)}
                {item("Address", row.address)}
                {item("City", row.city)}
                {item("State / division", row.state)}
                {item("Postcode", row.postcode)}
              </dl>
            </>
          )}
        </Modal>
      )}
    </>
  );
}

export function PaymentsPage() {
  return (
    <ResourcePage
      title="Payments"
      subtitle="Every online, cash and bank payment received."
      endpoint="/payments/"
      itemName="payment"
      canCreate={false}
      canEdit={false}
      canDelete={false}
      searchPlaceholder="Search by transaction, student or invoice…"
      filters={[{ name: "status", label: "All statuses", options: [{ value: "success", label: "Success" }, { value: "pending", label: "Pending" }, { value: "failed", label: "Failed" }, { value: "cancelled", label: "Cancelled" }] }, { name: "channel", label: "All wallets", options: [{ value: "bkash", label: "bKash" }, { value: "nagad", label: "Nagad" }, { value: "rocket", label: "Rocket" }, { value: "card", label: "Card / net banking" }] }, { name: "method", label: "All methods", options: [{ value: "online", label: "Online" }, { value: "sslcommerz", label: "SSLCommerz" }, { value: "cash", label: "Cash" }, { value: "bank", label: "Bank" }] }]}
      rowActions={(row) => <PaymentDetailsButton row={row} />}
      columns={paymentColumns(true)}
    />
  );
}

function PayrollTools({ ctx }) {
  const now = new Date();
  const [month, setMonth] = useState(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`);
  const [busy, setBusy] = useState("");

  async function run(kind) {
    setBusy(kind);
    try {
      const { data } = await api.post(`/payroll/${kind}/`, { month });
      ctx.notify(kind === "generate" ? `${data.created} payslip${data.created === 1 ? "" : "s"} generated for ${fmtMonth(`${month}-01`)}${data.skipped ? ` (${data.skipped} already existed)` : ""}.` : `${data.updated} payslip${data.updated === 1 ? "" : "s"} marked as paid.`);
      ctx.reload();
    } catch (e) {
      ctx.notify(errorMessage(e), "error");
    } finally {
      setBusy("");
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <input type="month" aria-label="Payroll month" className={`${inputClass} w-auto`} value={month} onChange={(e) => setMonth(e.target.value)} />
      <Button variant="secondary" loading={busy === "generate"} onClick={() => run("generate")}>Generate payslips</Button>
      <Button variant="success" loading={busy === "mark-paid"} onClick={() => run("mark-paid")}><Wallet size={20} /> Mark month paid</Button>
    </div>
  );
}

export const payrollColumns = (admin) => [
  { key: "month", label: "Month", nowrap: true, render: (r) => <span className="font-semibold">{fmtMonth(r.month)}</span> },
  ...(admin ? [{ key: "employee_name", label: "Employee", render: (r) => (<div className="leading-tight"><p className="font-semibold">{r.employee_name}</p><p className="text-slate-500">{r.designation || r.employee_id}</p></div>) }] : []),
  { key: "basic", label: "Basic", align: "right", render: (r) => fmtBDT(r.basic) },
  { key: "allowances", label: "Allowances", align: "right", render: (r) => fmtBDT(r.allowances) },
  { key: "deductions", label: "Deductions", align: "right", render: (r) => fmtBDT(r.deductions) },
  { key: "net_pay", label: "Net pay", align: "right", render: (r) => <span className="font-semibold">{fmtBDT(r.net_pay)}</span> },
  { key: "status", label: "Status", render: (r) => <Badge tone={r.status === "paid" ? "success" : "warning"}>{r.status === "paid" ? "Paid" : "Draft"}</Badge> },
];

export function PayrollPage() {
  return (
    <ResourcePage
      title="Payroll"
      subtitle="Monthly salaries for faculty and staff, built from each employee’s salary details."
      endpoint="/payroll/"
      itemName="payslip"
      searchPlaceholder="Search by employee…"
      filters={[{ name: "status", label: "All statuses", options: [{ value: "draft", label: "Draft" }, { value: "paid", label: "Paid" }] }]}
      headerActions={(ctx) => <PayrollTools ctx={ctx} />}
      columns={payrollColumns(true)}
      fields={[
        { name: "employee", label: "Employee", type: "lookup", required: true, endpoint: "/employees/", optionLabel: personLabel, initialLabel: (r) => `${r.employee_name} (${r.employee_id})` },
        { name: "month", label: "Month", type: "month", required: true, getValue: (r) => (r.month || "").slice(0, 7) },
        { name: "basic", label: "Basic (BDT)", type: "number", step: "0.01", min: 0, required: true, default: 0 },
        { name: "allowances", label: "Allowances (BDT)", type: "number", step: "0.01", min: 0, default: 0 },
        { name: "deductions", label: "Deductions (BDT)", type: "number", step: "0.01", min: 0, default: 0 },
        { name: "status", label: "Status", type: "select", required: true, default: "draft", options: [{ value: "draft", label: "Draft" }, { value: "paid", label: "Paid" }] },
      ]}
    />
  );
}
