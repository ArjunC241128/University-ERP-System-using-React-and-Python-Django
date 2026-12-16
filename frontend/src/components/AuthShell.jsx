import { Link } from "react-router-dom";
import { ArrowLeft, ShieldCheck } from "lucide-react";

/** Two-panel layout shared by the Login and Create Account pages. */
export default function AuthShell({ eyebrow, title, subtitle, children }) {
  return (
    <div className="grid min-h-screen bg-white font-sans text-slate-900 antialiased lg:grid-cols-[5fr_6fr]">
      <div className="hidden flex-col justify-between bg-gradient-to-br from-blue-950 via-blue-900 to-blue-800 p-14 text-white lg:flex">
        <Link to="/" className="flex items-center gap-4">
          <img src="/logo.png" alt="IIUC ERP" className="h-20 w-20 rounded-full bg-white p-0.5" />
          <span className="text-3xl font-extrabold tracking-tight">IIUC ERP</span>
        </Link>
        <div>
          <p className="mb-4 text-base font-semibold uppercase tracking-widest text-blue-200">
            International Islamic University Chittagong
          </p>
          <h1 className="text-5xl font-extrabold leading-tight tracking-tight">Smart Campus. Smarter Tomorrow.</h1>
          <p className="mt-6 max-w-lg text-xl leading-relaxed text-blue-100">
            Courses, results, examinations and fees, all in one secure place.
          </p>
        </div>
        <p className="flex items-center gap-3 text-lg text-blue-100">
          <ShieldCheck size={24} /> Role-based access for students, faculty and administrators.
        </p>
      </div>

      <div className="flex items-center justify-center px-6 py-12 sm:px-12">
        <div className="w-full max-w-xl">
          <Link to="/" className="mb-8 inline-flex items-center gap-2 text-lg font-medium text-slate-600 hover:text-blue-700">
            <ArrowLeft size={20} /> Back to homepage
          </Link>
          <p className="mb-3 text-base font-semibold uppercase tracking-widest text-blue-700">{eyebrow}</p>
          <h2 className="text-4xl font-bold tracking-tight text-slate-900">{title}</h2>
          <p className="mt-3 text-lg text-slate-600">{subtitle}</p>
          {children}
        </div>
      </div>
    </div>
  );
}
