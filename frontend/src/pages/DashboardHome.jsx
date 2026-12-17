import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Award, BookOpen, CalendarClock, CircleDollarSign, GraduationCap, Hourglass, LibraryBig, Library, Receipt, UserCheck, Users, Wallet } from "lucide-react";
import api, { errorMessage } from "../api/axios";
import { useAuth } from "../context/AuthContext";
import { Alert, Badge, Card, EmptyState, FullPageSpinner, PageHeader, StatCard } from "../components/ui";
import { BarCard, DonutCard, DonutLegend, LineCard, SERIES } from "../components/charts";
import { fmtBDT, fmtCompact, fmtDate, fmtMonth, fmtTime } from "../lib/format";

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
};

function UpcomingExams({ exams, to }) {
  return (
    <Card title="Upcoming exams" subtitle="Your next scheduled examinations" action={<Link to={to} className="text-base font-semibold text-blue-700 hover:underline">View all</Link>}>
      {exams.length === 0 ? (
        <EmptyState icon={CalendarClock} title="No upcoming exams" text="Scheduled exams will appear here." />
      ) : (
        <ul className="divide-y divide-slate-200">
          {exams.map((e) => (
            <li key={e.id} className="flex items-center justify-between gap-4 py-4 first:pt-0 last:pb-0">
              <div className="min-w-0">
                <p className="truncate text-base font-semibold text-slate-900">{e.course_code} · {e.course_title}</p>
                <p className="text-base text-slate-500">{fmtDate(e.date)} · {fmtTime(e.start_time)}{e.room ? ` · ${e.room}` : ""}</p>
              </div>
              <Badge tone={e.exam_type === "Final" ? "danger" : e.exam_type === "Midterm" ? "warning" : "info"}>{e.exam_type}</Badge>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function StudentDashboard({ d }) {
  const fees = [{ name: "Paid", value: d.fees.paid }, { name: "Due", value: d.fees.due }];
  return (
    <>
      <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Current CGPA" value={d.cards.cgpa != null ? d.cards.cgpa.toFixed(2) : "—"} icon={Award} tone="blue" hint="Out of 4.00" />
        <StatCard label="Credits earned" value={d.cards.credits_earned} icon={GraduationCap} tone="green" />
        <StatCard label="Courses this term" value={d.cards.current_courses} icon={BookOpen} tone="violet" hint={d.term} />
        <StatCard label="Fees due" value={fmtBDT(d.cards.due_amount)} icon={Wallet} tone={d.cards.due_amount > 0 ? "amber" : "green"} hint={d.cards.due_amount > 0 ? "Pay online from Fees" : "All settled"} />
      </div>
      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <LineCard title="GPA by term" subtitle="Your term GPA over time" data={d.gpa_trend} xKey="term" series={[{ key: "gpa", name: "GPA", color: SERIES[0] }]} yDomain={[0, 4]} format={(v) => Number(v).toFixed(2)} />
        </div>
        <DonutCard title="Fee status" subtitle="Paid versus outstanding" data={fees} format={fmtBDT} centerFormat={(v) => `Tk ${fmtCompact(v)}`} centerLabel="Total billed" />
      </div>
      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <BarCard title="Grade distribution" subtitle="Letter grades across your published results" data={d.grade_distribution} xKey="grade" series={[{ key: "count", name: "Courses", color: SERIES[0] }]} />
        <UpcomingExams exams={d.upcoming_exams} to="/student/exams" />
      </div>
    </>
  );
}

function FacultyDashboard({ d }) {
  const p = d.latest_payslip;
  return (
    <>
      <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Sections this term" value={d.cards.sections} icon={LibraryBig} tone="blue" hint={d.term} />
        <StatCard label="Students taught" value={d.cards.students} icon={Users} tone="green" />
        <StatCard label="Upcoming exams" value={d.cards.upcoming_exams} icon={CalendarClock} tone="violet" />
        <StatCard label="Results to publish" value={d.cards.pending_results} icon={Hourglass} tone={d.cards.pending_results > 0 ? "amber" : "green"} hint={d.cards.pending_results > 0 ? "Enter marks and publish" : "Up to date"} />
      </div>
      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <BarCard title="Students per section" subtitle="Registered students against section capacity" data={d.enrollment_by_course} xKey="course" series={[{ key: "students", name: "Registered", color: SERIES[0] }, { key: "capacity", name: "Capacity", color: SERIES[1] }]} />
        </div>
        <BarCard title="Grade distribution" subtitle="Across your sections" data={d.grade_distribution} xKey="grade" series={[{ key: "count", name: "Students", color: SERIES[2] }]} />
      </div>
      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <UpcomingExams exams={d.upcoming_exams} to="/faculty/exams" />
        <Card title="Latest payslip" subtitle="Your most recent salary record" action={<Link to="/faculty/payslips" className="text-base font-semibold text-blue-700 hover:underline">All payslips</Link>}>
          {p ? (
            <div className="flex items-center justify-between">
              <div>
                <p className="text-base text-slate-500">{fmtMonth(p.month)}</p>
                <p className="mt-1 text-3xl font-bold text-slate-900">{fmtBDT(p.net_pay)}</p>
                <p className="text-base text-slate-500">Net pay</p>
              </div>
              <Badge tone={p.status === "paid" ? "success" : "warning"}>{p.status === "paid" ? "Paid" : "Processing"}</Badge>
            </div>
          ) : (
            <EmptyState icon={Receipt} title="No payslips yet" text="Your salary records will appear here." />
          )}
        </Card>
      </div>
    </>
  );
}

function AdminDashboard({ d }) {
  const c = d.cards;
  return (
    <>
      {c.pending_approvals > 0 && (
        <div className="mb-6">
          <Alert type="warning">
            {c.pending_approvals} faculty sign-up{c.pending_approvals > 1 ? "s are" : " is"} waiting for approval.{" "}
            <Link to="/admin/users" className="font-semibold underline">Review accounts</Link>
          </Alert>
        </div>
      )}
      <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard label="Active students" value={c.students} icon={GraduationCap} tone="blue" />
        <StatCard label="Faculty members" value={c.faculty} icon={UserCheck} tone="violet" />
        <StatCard label="Courses" value={c.courses} icon={Library} tone="green" />
        <StatCard label="Collected this month" value={fmtBDT(c.collected_this_month)} icon={CircleDollarSign} tone="green" />
        <StatCard label="Outstanding dues" value={fmtBDT(c.outstanding_dues)} icon={Wallet} tone="amber" />
        <StatCard label="Pending approvals" value={c.pending_approvals} icon={Hourglass} tone={c.pending_approvals ? "red" : "green"} />
      </div>
      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <LineCard area title="Fee collection" subtitle="Online and counter payments, last 7 days" data={d.fee_collection_7d} xKey="date" series={[{ key: "amount", name: "Collected", color: SERIES[0] }]} format={fmtBDT} />
        </div>
        <DonutCard title="Fee status" subtitle="All invoices by outcome" data={d.fee_status} format={fmtBDT} centerFormat={(v) => `Tk ${fmtCompact(v)}`} centerLabel="Total billed" />
      </div>
      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <BarCard title="Students by department" subtitle="Active students" data={d.students_by_department} xKey="department" series={[{ key: "students", name: "Students", color: SERIES[0] }]} />
        <BarCard title="Registrations by term" subtitle="Course registrations, recent terms" data={d.registrations_by_term} xKey="term" xFormat={(t) => t.slice(0, 2) + t.slice(-2)} series={[{ key: "registrations", name: "Registrations", color: SERIES[2] }]} />
        <BarCard title="Payroll" subtitle="Net salaries, last 6 months" data={d.payroll_by_month} xKey="month" series={[{ key: "amount", name: "Net pay", color: SERIES[1] }]} format={fmtBDT} />
      </div>
      <div className="mt-6">
        <Card title="Recent payments" subtitle="Latest successful fee payments" action={<Link to="/admin/payments" className="text-base font-semibold text-blue-700 hover:underline">All payments</Link>}>
          {d.recent_payments.length === 0 ? (
            <EmptyState icon={Receipt} title="No payments yet" text="Payments will appear here as students pay." />
          ) : (
            <ul className="divide-y divide-slate-200">
              {d.recent_payments.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-4 py-4 first:pt-0 last:pb-0">
                  <div className="min-w-0">
                    <p className="truncate text-base font-semibold text-slate-900">{p.student_name}</p>
                    <p className="truncate text-base text-slate-500">{p.title} · {p.method} · {fmtDate(p.paid_at)}</p>
                  </div>
                  <p className="text-base font-semibold text-slate-900">{fmtBDT(p.amount)}</p>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}

export default function DashboardHome() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api.get("/dashboard/").then((r) => setData(r.data)).catch((e) => setError(errorMessage(e)));
  }, []);

  const subtitle = { student: "Here is your academic and fee summary.", faculty: "Here is what is happening across your sections.", admin: "Here is how the university is doing today." }[user.role];

  return (
    <div>
      <PageHeader title={`${greeting()}, ${user.first_name || user.full_name}`} subtitle={subtitle} />
      {error && <Alert type="error">{error}</Alert>}
      {!data && !error && <FullPageSpinner />}
      {data?.role === "student" && <StudentDashboard d={data} />}
      {data?.role === "faculty" && <FacultyDashboard d={data} />}
      {data?.role === "admin" && <AdminDashboard d={data} />}
    </div>
  );
}
