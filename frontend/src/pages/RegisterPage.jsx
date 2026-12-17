import { useEffect, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { GraduationCap, Presentation } from "lucide-react";
import axios from "axios";
import api, { API_URL, errorMessage, fieldErrors } from "../api/axios";
import { dashboardPath, useAuth } from "../context/AuthContext";
import AuthShell from "../components/AuthShell";
import { Alert, Button, Field, inputClass } from "../components/ui";

const ROLE_OPTIONS = [
  { value: "student", label: "Student", icon: GraduationCap, idLabel: "Student ID" },
  { value: "faculty", label: "Faculty", icon: Presentation, idLabel: "Faculty ID" },
];

export default function RegisterPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [departments, setDepartments] = useState([]);
  const [form, setForm] = useState({
    role: "student", username: "", first_name: "", last_name: "", email: "", phone: "", department: "", current_semester: "1", batch: "", password: "", confirm: "",
  });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    axios.get(`${API_URL}/auth/departments/`).then((r) => setDepartments(r.data)).catch(() => {});
  }, []);

  if (user) return <Navigate to={dashboardPath(user.role)} replace />;

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const current = ROLE_OPTIONS.find((r) => r.value === form.role);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    if (form.password !== form.confirm) {
      setErrors({ confirm: "The two passwords do not match." });
      return;
    }
    setErrors({});
    setSaving(true);
    try {
      const { confirm, department, current_semester, batch, ...rest } = form;
      const body = { ...rest, department: department || null };
      if (form.role === "student") {
        body.current_semester = Number(current_semester);
        if (batch) body.batch = Number(batch);
      }
      const { data } = await api.post("/auth/register/", body);
      navigate(`/login/${form.role}`, { replace: true, state: { notice: data.detail } });
    } catch (err) {
      const fe = fieldErrors(err);
      setErrors(fe);
      if (!Object.keys(fe).length) setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <AuthShell eyebrow="Join the portal" title="Create your account" subtitle="Use the ID issued by the university. Faculty accounts are approved by an administrator.">
      <div className="mt-8 grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1.5">
        {ROLE_OPTIONS.map(({ value, label, icon: Icon }) => (
          <button
            key={value}
            type="button"
            onClick={() => setForm((f) => ({ ...f, role: value }))}
            className={`flex items-center justify-center gap-2 rounded-lg py-3 text-base font-semibold transition ${
              form.role === value ? "bg-white text-blue-700 shadow" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Icon size={20} /> {label}
          </button>
        ))}
      </div>

      <form onSubmit={handleSubmit} className="mt-8 space-y-5" noValidate>
        <Alert type="error">{error}</Alert>

        <div className="grid gap-5 sm:grid-cols-2">
          <Field id="r-first" label="First name" required error={errors.first_name}>
            <input id="r-first" className={inputClass} value={form.first_name} onChange={set("first_name")} autoComplete="given-name" />
          </Field>
          <Field id="r-last" label="Last name" error={errors.last_name}>
            <input id="r-last" className={inputClass} value={form.last_name} onChange={set("last_name")} autoComplete="family-name" />
          </Field>
          <Field id="r-id" label={current.idLabel} required error={errors.username}>
            <input id="r-id" className={inputClass} value={form.username} onChange={set("username")} autoComplete="username" />
          </Field>
          <Field id="r-dept" label="Department" error={errors.department}>
            <select id="r-dept" className={inputClass} value={form.department} onChange={set("department")}>
              <option value="">Select department</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </select>
          </Field>
          {form.role === "student" && (
            <>
              <Field id="r-sem" label="Current semester" required error={errors.current_semester}>
                <select id="r-sem" className={inputClass} value={form.current_semester} onChange={set("current_semester")}>
                  {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => (
                    <option key={n} value={n}>Semester {n}</option>
                  ))}
                </select>
              </Field>
              <Field id="r-batch" label="Batch" error={errors.batch} hint="Optional, for example 24.">
                <input id="r-batch" type="number" min="1" className={inputClass} value={form.batch} onChange={set("batch")} />
              </Field>
            </>
          )}
          <Field id="r-email" label="Email" error={errors.email}>
            <input id="r-email" type="email" className={inputClass} value={form.email} onChange={set("email")} autoComplete="email" />
          </Field>
          <Field id="r-phone" label="Phone" error={errors.phone}>
            <input id="r-phone" className={inputClass} value={form.phone} onChange={set("phone")} autoComplete="tel" />
          </Field>
          <Field id="r-pass" label="Password" required error={errors.password} hint="At least 8 characters, not too common.">
            <input id="r-pass" type="password" className={inputClass} value={form.password} onChange={set("password")} autoComplete="new-password" />
          </Field>
          <Field id="r-confirm" label="Confirm password" required error={errors.confirm}>
            <input id="r-confirm" type="password" className={inputClass} value={form.confirm} onChange={set("confirm")} autoComplete="new-password" />
          </Field>
        </div>

        <Button type="submit" loading={saving} disabled={!form.username || !form.first_name || !form.password} className="w-full py-4 text-lg">
          Create account
        </Button>
        <p className="text-center text-base text-slate-600">
          Already have an account?{" "}
          <Link to={`/login/${form.role}`} className="font-semibold text-blue-700 hover:underline">Sign in</Link>
        </p>
      </form>
    </AuthShell>
  );
}
