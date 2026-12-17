import { BrowserRouter, Link, Navigate, Route, Routes } from "react-router-dom";
import HomePage from "./HomePage"; // Phase 1
import { NoticesPage, CalendarPage } from "./PublicPages";
import { AuthProvider } from "./context/AuthContext";
import ProtectedRoute from "./components/ProtectedRoute";
import DashboardLayout from "./components/DashboardLayout";
import LoginPage from "./pages/LoginPage";
import RegisterPage from "./pages/RegisterPage";
import DashboardHome from "./pages/DashboardHome";
import ProfilePage from "./pages/ProfilePage";
import MyRoutinePage from "./pages/shared/MyRoutinePage";
import RoutineBuilderPage from "./pages/admin/RoutineBuilderPage";
import { NoticesAdminPage, CalendarAdminPage, ContactInboxPage } from "./pages/admin/CampusPages";
import ExamsPage from "./pages/shared/ExamsPage";
import CourseRegistrationPage from "./pages/student/CourseRegistrationPage";
import ResultsPage from "./pages/student/ResultsPage";
import FeesPage from "./pages/student/FeesPage";
import PayInvoicePage from "./pages/student/PayInvoicePage";
import MyCoursesPage from "./pages/faculty/MyCoursesPage";
import ResultEntryPage from "./pages/faculty/ResultEntryPage";
import PayslipsPage from "./pages/faculty/PayslipsPage";
import {
  StudentsPage, StaffPage, UsersPage, DepartmentsPage, TermsPage, CoursesPage, OfferingsPage,
  RegistrationsPage, ExamsAdminPage, ResultsAdminPage, InvoicesPage, PaymentsPage, PayrollPage,
} from "./pages/admin/AdminPages";

function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-6 text-center font-sans">
      <p className="text-base font-semibold uppercase tracking-widest text-blue-700">Error 404</p>
      <h1 className="mt-3 text-5xl font-extrabold tracking-tight text-slate-900">Page not found</h1>
      <p className="mt-4 text-xl text-slate-600">The page you are looking for does not exist.</p>
      <Link to="/" className="mt-8 rounded-lg bg-blue-700 px-8 py-4 text-xl font-semibold text-white hover:bg-blue-800">Go to homepage</Link>
    </div>
  );
}

const portal = (role) => (
  <ProtectedRoute roles={[role]}>
    <DashboardLayout />
  </ProtectedRoute>
);

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/notices" element={<NoticesPage />} />
          <Route path="/calendar" element={<CalendarPage />} />
          <Route path="/login" element={<Navigate to="/login/student" replace />} />
          <Route path="/login/:role" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />

          <Route path="/student" element={portal("student")}>
            <Route index element={<DashboardHome />} />
            <Route path="registration" element={<CourseRegistrationPage />} />
            <Route path="results" element={<ResultsPage />} />
            <Route path="routine" element={<MyRoutinePage />} />
            <Route path="exams" element={<ExamsPage />} />
            <Route path="fees" element={<FeesPage />} />
            <Route path="fees/pay/:id" element={<PayInvoicePage />} />
            <Route path="profile" element={<ProfilePage />} />
          </Route>

          <Route path="/faculty" element={portal("faculty")}>
            <Route index element={<DashboardHome />} />
            <Route path="courses" element={<MyCoursesPage />} />
            <Route path="results" element={<ResultEntryPage />} />
            <Route path="routine" element={<MyRoutinePage />} />
            <Route path="exams" element={<ExamsPage />} />
            <Route path="payslips" element={<PayslipsPage />} />
            <Route path="profile" element={<ProfilePage />} />
          </Route>

          <Route path="/admin" element={portal("admin")}>
            <Route index element={<DashboardHome />} />
            <Route path="students" element={<StudentsPage />} />
            <Route path="staff" element={<StaffPage />} />
            <Route path="users" element={<UsersPage />} />
            <Route path="departments" element={<DepartmentsPage />} />
            <Route path="terms" element={<TermsPage />} />
            <Route path="courses" element={<CoursesPage />} />
            <Route path="offerings" element={<OfferingsPage />} />
            <Route path="registrations" element={<RegistrationsPage />} />
            <Route path="routine" element={<RoutineBuilderPage />} />
            <Route path="notices" element={<NoticesAdminPage />} />
            <Route path="calendar" element={<CalendarAdminPage />} />
            <Route path="messages" element={<ContactInboxPage />} />
            <Route path="exams" element={<ExamsAdminPage />} />
            <Route path="results" element={<ResultsAdminPage />} />
            <Route path="invoices" element={<InvoicesPage />} />
            <Route path="payments" element={<PaymentsPage />} />
            <Route path="payroll" element={<PayrollPage />} />
            <Route path="profile" element={<ProfilePage />} />
          </Route>

          <Route path="*" element={<NotFound />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
