import { Navigate, useLocation } from "react-router-dom";
import { dashboardPath, useAuth } from "../context/AuthContext";
import { FullPageSpinner } from "./ui";

/**
 * Role-based route guard.
 *   <ProtectedRoute roles={["admin"]}>…</ProtectedRoute>
 *  - not signed in      -> that portal's login page
 *  - wrong role         -> the user's own dashboard
 */
export default function ProtectedRoute({ roles, children }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return <FullPageSpinner />;

  if (!user) {
    return (
      <Navigate
        to={`/login/${roles?.[0] || "student"}`}
        replace
        state={{ from: location.pathname }}
      />
    );
  }

  if (roles && !roles.includes(user.role)) {
    return <Navigate to={dashboardPath(user.role)} replace />;
  }

  return children;
}
