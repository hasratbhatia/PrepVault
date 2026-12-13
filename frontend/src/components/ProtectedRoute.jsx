import { Navigate } from "react-router-dom";
import { getDashboardPath, useAuth } from "../context/AuthContext";
import { LoadingState } from "./UIPrimitives";

export default function ProtectedRoute({ allowedRoles, children }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-950">
        <LoadingState label="Restoring secure session..." />
      </div>
    );
  }

  if (!user) {
    const isAdminRoute = allowedRoles?.includes("admin") && allowedRoles.length === 1;
    return <Navigate to={isAdminRoute ? "/admin/login" : "/login"} replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to={getDashboardPath(user.role)} replace />;
  }

  return children;
}
