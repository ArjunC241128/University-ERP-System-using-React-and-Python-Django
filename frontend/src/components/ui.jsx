/**
 * Design system for every screen.
 *
 * COLOUR   primary blue-700 · navy sidebar blue-950 · page slate-50 · cards white / slate-200
 *          status: emerald = good, amber = attention, red = problem, blue = info, slate = neutral
 * TYPE     Inter. Page title 30px bold · page subtitle 18px · card title 20px semibold
 *          body, form fields, table cells 16px · stat value 30px bold · table headers 14px caps
 * SPACING  page padding 24/40px · cards 24px · gap between cards 24px · form fields gap 20px
 */
import { useEffect } from "react";
import { Loader2, X } from "lucide-react";
import { initials } from "../lib/format";

export const inputClass =
  "w-full rounded-lg border border-slate-300 bg-white px-4 py-3 text-base text-slate-900 " +
  "placeholder-slate-400 focus:border-blue-600 focus:outline-none focus:ring-4 focus:ring-blue-100 " +
  "disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500";

export function Field({ id, label, hint, error, required, children, className = "" }) {
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-2 block text-base font-semibold text-slate-800">
        {label}
        {required && <span className="ml-1 text-red-600">*</span>}
      </label>
      {children}
      {hint && !error && <p className="mt-2 text-base text-slate-500">{hint}</p>}
      {error && <p className="mt-2 text-base font-medium text-red-600">{error}</p>}
    </div>
  );
}

const buttonStyles = {
  primary: "bg-blue-700 text-white hover:bg-blue-800 disabled:bg-blue-300",
  secondary: "border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 disabled:opacity-60",
  danger: "bg-red-600 text-white hover:bg-red-700 disabled:bg-red-300",
  success: "bg-emerald-600 text-white hover:bg-emerald-700 disabled:bg-emerald-300",
  ghost: "text-blue-700 hover:bg-blue-50",
};

export function Button({ variant = "primary", loading = false, className = "", children, ...props }) {
  return (
    <button
      {...props}
      disabled={props.disabled || loading}
      className={`inline-flex items-center justify-center gap-2 rounded-lg px-5 py-3 text-base font-semibold transition disabled:cursor-not-allowed ${buttonStyles[variant]} ${className}`}
    >
      {loading && <Loader2 size={20} className="animate-spin" />}
      {children}
    </button>
  );
}

const alertStyles = {
  error: "border-red-200 bg-red-50 text-red-800",
  success: "border-emerald-200 bg-emerald-50 text-emerald-800",
  info: "border-blue-200 bg-blue-50 text-blue-800",
  warning: "border-amber-200 bg-amber-50 text-amber-900",
};

export function Alert({ type = "info", children, onClose }) {
  if (!children) return null;
  return (
    <div role="alert" className={`flex items-start justify-between gap-4 rounded-lg border px-5 py-4 text-base font-medium ${alertStyles[type]}`}>
      <span>{children}</span>
      {onClose && (
        <button onClick={onClose} aria-label="Dismiss" className="shrink-0 opacity-70 hover:opacity-100">
          <X size={20} />
        </button>
      )}
    </div>
  );
}

export function Spinner({ label = "Loading…" }) {
  return (
    <div className="flex items-center justify-center gap-3 py-16 text-lg text-slate-500">
      <Loader2 size={26} className="animate-spin" /> {label}
    </div>
  );
}

export function FullPageSpinner() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50">
      <Spinner />
    </div>
  );
}

export function EmptyState({ icon: Icon, title, text }) {
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center">
      {Icon && (
        <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-slate-100 text-slate-500">
          <Icon size={28} />
        </span>
      )}
      <p className="text-xl font-semibold text-slate-900">{title}</p>
      {text && <p className="mt-1 max-w-md text-base text-slate-500">{text}</p>}
    </div>
  );
}

export function Card({ title, subtitle, action, children, className = "", flush = false }) {
  return (
    <section className={`rounded-2xl border border-slate-200 bg-white shadow-sm ${className}`}>
      {(title || action) && (
        <header className="flex flex-wrap items-start justify-between gap-3 px-6 pt-6">
          <div>
            {title && <h2 className="text-xl font-semibold text-slate-900">{title}</h2>}
            {subtitle && <p className="mt-1 text-base text-slate-500">{subtitle}</p>}
          </div>
          {action}
        </header>
      )}
      <div className={flush ? "mt-4" : title || action ? "p-6 pt-5" : "p-6"}>{children}</div>
    </section>
  );
}

export function PageHeader({ title, subtitle, action }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-slate-900">{title}</h1>
        {subtitle && <p className="mt-2 text-lg text-slate-600">{subtitle}</p>}
      </div>
      {action && <div className="flex flex-wrap items-center gap-3">{action}</div>}
    </div>
  );
}

const statTones = {
  blue: "bg-blue-50 text-blue-700",
  green: "bg-emerald-50 text-emerald-700",
  amber: "bg-amber-50 text-amber-700",
  violet: "bg-violet-50 text-violet-700",
  red: "bg-red-50 text-red-700",
};

export function StatCard({ label, value, icon: Icon, tone = "blue", hint }) {
  return (
    <div className="flex items-start gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      {Icon && (
        <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${statTones[tone]}`}>
          <Icon size={24} />
        </span>
      )}
      <div className="min-w-0">
        <p className="text-base font-medium text-slate-600">{label}</p>
        <p className="mt-1 truncate text-3xl font-bold tracking-tight text-slate-900">{value}</p>
        {hint && <p className="mt-1 text-base text-slate-500">{hint}</p>}
      </div>
    </div>
  );
}

export function Modal({ title, onClose, children, wide = false }) {
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/60 p-4 sm:p-8">
      <div role="dialog" aria-modal="true" aria-label={title} className={`w-full ${wide ? "max-w-3xl" : "max-w-lg"} rounded-2xl bg-white p-6 shadow-2xl sm:p-8`}>
        <div className="mb-6 flex items-start justify-between gap-4">
          <h2 className="text-2xl font-semibold text-slate-900">{title}</h2>
          <button onClick={onClose} aria-label="Close" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100">
            <X size={24} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

const badgeTones = {
  success: "bg-emerald-100 text-emerald-800",
  warning: "bg-amber-100 text-amber-800",
  danger: "bg-red-100 text-red-800",
  info: "bg-blue-100 text-blue-800",
  violet: "bg-violet-100 text-violet-800",
  neutral: "bg-slate-100 text-slate-700",
};

export function Badge({ tone = "neutral", children }) {
  return (
    <span className={`inline-flex items-center whitespace-nowrap rounded-full px-3 py-1 text-sm font-semibold ${badgeTones[tone]}`}>
      {children}
    </span>
  );
}

const roleTones = { admin: "violet", faculty: "warning", student: "info" };
export const RoleBadge = ({ role }) => (
  <Badge tone={roleTones[role] || "neutral"}>{role ? role[0].toUpperCase() + role.slice(1) : "—"}</Badge>
);

export function StatusBadge({ active }) {
  return <Badge tone={active ? "success" : "neutral"}>{active ? "Active" : "Inactive"}</Badge>;
}

export function Avatar({ user, size = 40 }) {
  const name = user?.full_name || user?.username || "?";
  if (user?.profile_picture) {
    return (
      <img
        src={user.profile_picture}
        alt={name}
        className="shrink-0 rounded-full object-cover ring-2 ring-white"
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <span
      aria-label={name}
      className="inline-flex shrink-0 items-center justify-center rounded-full bg-blue-100 font-semibold text-blue-800 ring-2 ring-white"
      style={{ width: size, height: size, fontSize: size * 0.38 }}
    >
      {initials(name)}
    </span>
  );
}
