import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate, useParams } from "react-router-dom";
import { Eye, EyeOff } from "lucide-react";
import { dashboardPath, useAuth } from "../context/AuthContext";
import { errorMessage } from "../api/axios";
import AuthShell from "../components/AuthShell";
import { Alert, Button, Field, inputClass } from "../components/ui";

const ROLES = {
  student: { label: "Student", idLabel: "Student ID", placeholder: "Enter your student ID" },
  faculty: { label: "Faculty", idLabel: "Faculty ID", placeholder: "Enter your faculty ID" },
  admin: { label: "Admin", idLabel: "Admin username", placeholder: "Enter your admin username" },
};

export default function LoginPage() {
  const { role } = useParams();
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (!ROLES[role]) return <Navigate to="/login/student" replace />;
  if (user) return <Navigate to={dashboardPath(user.role)} replace />;

  const config = ROLES[role];
  const notice = location.state?.notice;

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const signedIn = await login({ role, username: username.trim(), password });
      const from = location.state?.from;
      navigate(from && from.startsWith(`/${role}`) ? from : dashboardPath(signedIn.role), { replace: true });
    } catch (err) {
      setError(errorMessage(err, "Sign in failed. Please check your details."));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthShell eyebrow="Sign in as" title={`${config.label} Login`} subtitle="Enter your university ID and password.">
      <div className="mt-8 grid grid-cols-3 gap-2 rounded-xl bg-slate-100 p-1.5">
        {Object.entries(ROLES).map(([key, r]) => (
          <Link
            key={key}
            to={`/login/${key}`}
            className={`rounded-lg py-3 text-center text-base font-semibold transition ${
              key === role ? "bg-white text-blue-700 shadow" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            {r.label}
          </Link>
        ))}
      </div>

      <form onSubmit={handleSubmit} className="mt-8 space-y-5" noValidate>
        {notice && <Alert type="success">{notice}</Alert>}
        <Alert type="error">{error}</Alert>

        <Field id="username" label={config.idLabel}>
          <input id="username" className={inputClass} value={username} onChange={(e) => setUsername(e.target.value)} placeholder={config.placeholder} autoComplete="username" autoFocus />
        </Field>

        <Field id="password" label="Password">
          <div className="relative">
            <input id="password" type={showPassword ? "text" : "password"} className={`${inputClass} pr-14`} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Enter your password" autoComplete="current-password" />
            <button type="button" onClick={() => setShowPassword((v) => !v)} aria-label={showPassword ? "Hide password" : "Show password"} className="absolute inset-y-0 right-0 px-4 text-slate-500 hover:text-slate-800">
              {showPassword ? <EyeOff size={22} /> : <Eye size={22} />}
            </button>
          </div>
        </Field>

        <Button type="submit" loading={submitting} disabled={!username || !password} className="w-full py-4 text-lg">
          Sign in
        </Button>

        {role !== "admin" && (
          <p className="text-center text-base text-slate-600">
            New here?{" "}
            <Link to="/register" className="font-semibold text-blue-700 hover:underline">
              Create an account
            </Link>
          </p>
        )}
        <p className="text-center text-base text-slate-500">Forgot your password? Please contact the administration office.</p>
      </form>
    </AuthShell>
  );
}
