import { useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  Award,
  BookOpen,
  Building2,
  CalendarRange,
  ClipboardList,
  CreditCard,
  CalendarClock,
  GraduationCap,
  Inbox,
  Megaphone,
  Landmark,
  LayoutDashboard,
  LibraryBig,
  ListChecks,
  LogOut,
  Menu,
  PenSquare,
  Receipt,
  UserCircle,
  UserCog,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { Avatar, Button, RoleBadge } from "./ui";

const dash = { to: "", label: "Dashboard", icon: LayoutDashboard, end: true };
const profile = { to: "profile", label: "My Profile", icon: UserCircle };

// To add a screen later: add one line here and one <Route> in App.jsx.
const NAV = {
  student: [
    { items: [dash] },
    {
      title: "Academics",
      items: [
        { to: "registration", label: "Course Registration", icon: BookOpen },
        { to: "results", label: "Results", icon: Award },
        { to: "routine", label: "Class Routine", icon: CalendarClock },
        { to: "exams", label: "Exam Schedule", icon: ClipboardList },
      ],
    },
    { title: "Finance", items: [{ to: "fees", label: "Fees & Payments", icon: Wallet }] },
    { title: "Account", items: [profile] },
  ],
  faculty: [
    { items: [dash] },
    {
      title: "Teaching",
      items: [
        { to: "courses", label: "My Courses", icon: LibraryBig },
        { to: "results", label: "Result Entry", icon: PenSquare },
        { to: "routine", label: "Class Routine", icon: CalendarClock },
        { to: "exams", label: "Exam Schedule", icon: ClipboardList },
      ],
    },
    { title: "Finance", items: [{ to: "payslips", label: "Payslips", icon: Receipt }] },
    { title: "Account", items: [profile] },
  ],
  admin: [
    { items: [dash] },
    {
      title: "People",
      items: [
        { to: "students", label: "Students", icon: GraduationCap },
        { to: "staff", label: "Staff & Faculty", icon: UserCog },
        { to: "users", label: "All Accounts", icon: Users },
      ],
    },
    {
      title: "Academics",
      items: [
        { to: "departments", label: "Departments", icon: Building2 },
        { to: "terms", label: "Terms", icon: CalendarRange },
        { to: "courses", label: "Courses", icon: BookOpen },
        { to: "offerings", label: "Course Offerings", icon: LibraryBig },
        { to: "registrations", label: "Registrations", icon: ListChecks },
        { to: "routine", label: "Class Routine", icon: CalendarClock },
        { to: "exams", label: "Examinations", icon: ClipboardList },
        { to: "results", label: "Results", icon: Award },
      ],
    },
    {
      title: "Finance",
      items: [
        { to: "invoices", label: "Fee Invoices", icon: Receipt },
        { to: "payments", label: "Payments", icon: CreditCard },
        { to: "payroll", label: "Payroll", icon: Landmark },
      ],
    },
    {
      title: "Website",
      items: [
        { to: "notices", label: "Notices", icon: Megaphone },
        { to: "calendar", label: "Academic Calendar", icon: CalendarRange },
        { to: "messages", label: "Contact Messages", icon: Inbox },
      ],
    },
    { title: "Account", items: [profile] },
  ],
};

export default function DashboardLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const base = `/${user.role}`;

  async function handleLogout() {
    await logout();
    navigate(`/login/${user.role}`, { replace: true });
  }

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-900 antialiased lg:flex">
      {open && <div className="fixed inset-0 z-30 bg-slate-900/50 lg:hidden" onClick={() => setOpen(false)} />}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-72 flex-col bg-blue-950 text-white transition-transform lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex items-center gap-3 border-b border-white/10 px-6 py-5">
          <img src="/logo.png" alt="IIUC ERP" className="h-12 w-12 rounded-full bg-white p-0.5" />
          <div className="leading-tight">
            <p className="text-xl font-bold tracking-tight">IIUC ERP</p>
            <p className="text-sm font-medium capitalize text-blue-200">{user.role} Portal</p>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-4 py-5">
          {NAV[user.role].map((group, gi) => (
            <div key={gi} className={gi ? "mt-6" : ""}>
              {group.title && (
                <p className="mb-2 px-3 text-sm font-semibold uppercase tracking-wider text-blue-300">{group.title}</p>
              )}
              <ul className="space-y-1">
                {group.items.map(({ to, label, icon: Icon, end }) => (
                  <li key={label}>
                    <NavLink
                      to={to ? `${base}/${to}` : base}
                      end={end}
                      onClick={() => setOpen(false)}
                      className={({ isActive }) =>
                        `flex items-center gap-3 rounded-lg px-3 py-2.5 text-base font-medium transition ${
                          isActive ? "bg-blue-700 text-white" : "text-blue-100 hover:bg-white/10 hover:text-white"
                        }`
                      }
                    >
                      <Icon size={20} /> {label}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>

        <div className="border-t border-white/10 px-6 py-4">
          <a href="/" className="text-base font-medium text-blue-200 hover:text-white">
            ← Public website
          </a>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex items-center justify-between gap-4 border-b border-slate-200 bg-white px-6 py-3">
          <button className="rounded-lg p-2 text-slate-800 lg:hidden" onClick={() => setOpen((v) => !v)} aria-label="Toggle menu">
            {open ? <X size={28} /> : <Menu size={28} />}
          </button>

          <div className="ml-auto flex items-center gap-4">
            <NavLink to={`${base}/profile`} className="flex items-center gap-3 rounded-lg px-2 py-1 hover:bg-slate-50">
              <Avatar user={user} size={44} />
              <span className="hidden text-left leading-tight sm:block">
                <span className="block text-base font-semibold text-slate-900">{user.full_name}</span>
                <span className="block text-base text-slate-500">{user.username}</span>
              </span>
            </NavLink>
            <span className="hidden md:block">
              <RoleBadge role={user.role} />
            </span>
            <Button variant="secondary" onClick={handleLogout} className="px-4 py-2">
              <LogOut size={18} /> Logout
            </Button>
          </div>
        </header>

        <main className="flex-1 p-6 lg:p-10">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
