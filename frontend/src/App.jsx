import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import ProtectedRoute from "./components/ProtectedRoute";
import { AuthProvider, getDashboardPath, useAuth } from "./context/AuthContext";
import { ThemeProvider } from "./context/ThemeContext";
import { ToastProvider } from "./context/ToastContext";
import AdminDashboardPage from "./pages/AdminDashboardPage";
import AdminLoginPage from "./pages/AdminLoginPage";
import AnalyticsPage from "./pages/AnalyticsPage";
import CodingPracticePage from "./pages/CodingPracticePage";
import ForgotPasswordPage from "./pages/ForgotPasswordPage";
import InterviewSetupPage from "./pages/InterviewSetupPage";
import LandingPage from "./pages/LandingPage";
import LiveInterviewPage from "./pages/LiveInterviewPage";
import LoginPage from "./pages/LoginPage";
import ProfessionalDashboard from "./pages/ProfessionalDashboard";
import ProfilePage from "./pages/ProfilePage";
import RegisterPage from "./pages/RegisterPage";
import ResumeAnalyzerPage from "./pages/ResumeAnalyzerPage";
import SessionResultPage from "./pages/SessionResultPage";
import StudentDashboard from "./pages/StudentDashboard";
import StudyPlanPage from "./pages/StudyPlanPage";
import WeakTopicsPage from "./pages/WeakTopicsPage";

function RootEntry() {
  const { user, loading } = useAuth();
  if (!loading && user) {
    return <Navigate to={getDashboardPath(user.role)} replace />;
  }
  return <LoginPage />;
}

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <BrowserRouter>
            <Routes>
              {/* Launch directly to Login / Registration */}
              <Route path="/" element={<RootEntry />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/home" element={<LandingPage />} />
              <Route path="/admin/login" element={<AdminLoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />

              {/* Student Dashboard */}
              <Route
                path="/student/dashboard"
                element={
                  <ProtectedRoute allowedRoles={["student"]}>
                    <StudentDashboard />
                  </ProtectedRoute>
                }
              />

              {/* Working Professional Dashboard */}
              <Route
                path="/professional/dashboard"
                element={
                  <ProtectedRoute allowedRoles={["working_professional"]}>
                    <ProfessionalDashboard />
                  </ProtectedRoute>
                }
              />

              {/* Shared Learner Modules */}
              <Route
                path="/interviews/setup"
                element={
                  <ProtectedRoute allowedRoles={["student", "working_professional"]}>
                    <InterviewSetupPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/interviews/:sessionId/live"
                element={
                  <ProtectedRoute allowedRoles={["student", "working_professional"]}>
                    <LiveInterviewPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/interviews/:sessionId/result"
                element={
                  <ProtectedRoute allowedRoles={["student", "working_professional"]}>
                    <SessionResultPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/coding"
                element={
                  <ProtectedRoute allowedRoles={["student", "working_professional"]}>
                    <CodingPracticePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/resumes"
                element={
                  <ProtectedRoute allowedRoles={["student", "working_professional"]}>
                    <ResumeAnalyzerPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/study-plan"
                element={
                  <ProtectedRoute allowedRoles={["student", "working_professional"]}>
                    <StudyPlanPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/weak-topics"
                element={
                  <ProtectedRoute allowedRoles={["student", "working_professional"]}>
                    <WeakTopicsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/analytics"
                element={
                  <ProtectedRoute allowedRoles={["student", "working_professional"]}>
                    <AnalyticsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/profile"
                element={
                  <ProtectedRoute allowedRoles={["student", "working_professional"]}>
                    <ProfilePage />
                  </ProtectedRoute>
                }
              />

              {/* Separate Administrator Dashboard */}
              <Route
                path="/admin/dashboard"
                element={
                  <ProtectedRoute allowedRoles={["admin"]}>
                    <AdminDashboardPage />
                  </ProtectedRoute>
                }
              />

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
