import { useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  BarChart3,
  BookOpenCheck,
  Briefcase,
  Code2,
  FileSearch,
  LayoutDashboard,
  LogOut,
  Menu,
  Mic,
  Moon,
  Shield,
  ShieldCheck,
  Sun,
  UserCog,
  X,
} from "lucide-react";
import { getDashboardPath, useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";

const ROLE_THEMES = {
  student: {
    badge: "Student Track",
    pill: "bg-indigo-500/15 text-indigo-400 border-indigo-500/30",
    activeLink: "bg-indigo-600/15 text-indigo-400 border-indigo-500/30",
    gradient: "bg-indigo-600",
  },
  working_professional: {
    badge: "Professional Track",
    pill: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
    activeLink: "bg-emerald-600/15 text-emerald-400 border-emerald-500/30",
    gradient: "bg-emerald-600",
  },
  admin: {
    badge: "Admin Panel",
    pill: "bg-rose-500/15 text-rose-400 border-rose-500/30",
    activeLink: "bg-rose-600/15 text-rose-400 border-rose-500/30",
    gradient: "bg-rose-600",
  },
};

export default function Layout({ children, title, subtitle }) {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const role = user?.role || "student";
  const visual = ROLE_THEMES[role] || ROLE_THEMES.student;

  const learnerNav = [
    { to: getDashboardPath(role), label: role === "working_professional" ? "Pro Dashboard" : "Dashboard", icon: LayoutDashboard },
    { to: "/interviews/setup", label: "Mock Interviews", icon: Mic },
    { to: "/coding", label: "Coding Practice", icon: Code2 },
    { to: "/study-plan", label: "Topic Learning", icon: BookOpenCheck },
    { to: "/weak-topics", label: "Weak Topics", icon: AlertTriangle },
    { to: "/resumes", label: "Resume Checker", icon: FileSearch },
    { to: "/analytics", label: "Analytics", icon: BarChart3 },
    { to: "/profile", label: "Profile", icon: UserCog },
  ];

  const adminNav = [
    { to: "/admin/dashboard", label: "Admin Dashboard", icon: Shield },
  ];

  const navItems = role === "admin" ? adminNav : learnerNav;

  const handleLogout = async () => {
    const dest = role === "admin" ? "/admin/login" : "/login";
    await logout();
    navigate(dest);
  };

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Mobile backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/60 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 transform border-r border-slate-200 dark:border-slate-800/90 bg-white dark:bg-slate-950/95 backdrop-blur transition-transform duration-200 lg:static lg:translate-x-0 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex h-full flex-col justify-between p-4">
          <div>
            <div className="flex items-center justify-between px-2 py-2">
              <Link to={getDashboardPath(role)} className="flex items-center gap-2.5">
                <div className={`flex h-9 w-9 items-center justify-center rounded-lg ${visual.gradient} text-white`}>
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <div>
                  <div className="text-base font-bold tracking-tight">PrepVault</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">Interview Prep</div>
                </div>
              </Link>
              <button
                onClick={() => setSidebarOpen(false)}
                className="lg:hidden rounded-lg p-1 text-slate-400 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-3 px-2">
              <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${visual.pill}`}>
                {role === "working_professional" && <Briefcase className="h-3 w-3" />}
                {visual.badge}
              </span>
            </div>

            <nav className="mt-6 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={() => setSidebarOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center gap-3 rounded-xl border px-3 py-2.5 text-sm font-medium transition ${
                        isActive
                          ? visual.activeLink
                          : "border-transparent text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-900 hover:text-slate-900 dark:hover:text-slate-100"
                      }`
                    }
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </nav>
          </div>

          <div className="space-y-2 border-t border-slate-200 dark:border-slate-800 pt-4">
            <div className="px-2">
              <p className="truncate text-xs font-semibold text-slate-800 dark:text-slate-200">
                {user?.full_name}
              </p>
              <p className="truncate text-[11px] text-slate-500">{user?.email}</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={toggleTheme}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900"
                title="Toggle light/dark mode"
              >
                {theme === "dark" ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
                <span>{theme === "dark" ? "Light" : "Dark"}</span>
              </button>
              <button
                onClick={handleLogout}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-500 hover:bg-rose-500/20"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Logout</span>
              </button>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-200 dark:border-slate-800/80 bg-white/80 dark:bg-slate-950/80 px-4 py-3.5 backdrop-blur lg:px-8">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg border border-slate-200 dark:border-slate-800 p-2 lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div>
              {title && <h1 className="text-lg font-bold tracking-tight sm:text-xl">{title}</h1>}
              {subtitle && <p className="text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>}
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-8 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
