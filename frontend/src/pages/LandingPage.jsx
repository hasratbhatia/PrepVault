import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  BrainCircuit,
  Briefcase,
  Code2,
  FileSearch,
  GraduationCap,
  LineChart,
  Mic,
  Moon,
  Shield,
  ShieldCheck,
  Sun,
} from "lucide-react";
import { apiClient } from "../api/client";
import { useTheme } from "../context/ThemeContext";
import { getDashboardPath, useAuth } from "../context/AuthContext";

const FEATURES = [
  {
    title: "6 Interview Modes",
    description: "Practice Technical, HR, Aptitude, Coding, Full Mock, and Resume-Based rounds.",
    icon: BrainCircuit,
  },
  {
    title: "Voice Input Support",
    description: "Record answers using browser Speech-to-Text, edit your transcript, and listen to questions.",
    icon: Mic,
  },
  {
    title: "Code Editor & Test Runner",
    description: "Solve programming problems in Python, Java, C, C++, or JavaScript with test cases.",
    icon: Code2,
  },
  {
    title: "Resume Checker & Roadmaps",
    description: "Check resume ATS score, match job descriptions, and track topic-wise progress.",
    icon: FileSearch,
  },
];

export default function LandingPage() {
  const { user } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [apiStatus, setApiStatus] = useState("checking");

  useEffect(() => {
    let active = true;
    apiClient
      .get("/health")
      .then((res) => {
        if (active) setApiStatus(res.data?.database === "connected" ? "online" : "api ready");
      })
      .catch(() => {
        if (active) setApiStatus("offline");
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <header className="border-b border-slate-200/80 dark:border-slate-800/80 bg-white/75 dark:bg-slate-950/80 backdrop-blur sticky top-0 z-20">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600 text-white">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <span className="text-base font-bold tracking-tight">PrepVault</span>
              <span className="ml-2 hidden text-xs text-slate-500 sm:inline">Interview & Coding Prep</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-slate-200 dark:border-slate-800 px-3 py-1 text-xs text-slate-500 dark:text-slate-400">
              <span className={`h-2 w-2 rounded-full ${apiStatus === "offline" ? "bg-rose-400" : "bg-emerald-400"}`} />
              System: {apiStatus}
            </span>
            <button
              onClick={toggleTheme}
              className="rounded-xl border border-slate-200 dark:border-slate-800 p-2 text-slate-500 hover:text-slate-900 dark:hover:text-white"
              title="Toggle theme"
            >
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            {user ? (
              <Link
                to={getDashboardPath(user.role)}
                className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
              >
                Open Dashboard
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="rounded-xl border border-slate-200 dark:border-slate-800 px-3.5 py-2 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-900"
                >
                  Log in
                </Link>
                <Link
                  to="/register"
                  className="rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
                >
                  Get Started
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-16">
        <div className="max-w-3xl">
          <span className="inline-flex items-center gap-2 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-3 py-1 text-xs font-semibold text-indigo-400">
            PrepVault - Prepare Smarter. Perform Better. Get Hired.
          </span>
          <h1 className="mt-5 text-4xl font-bold tracking-tight sm:text-5xl">
            Practice interviews, coding, and resumes in{" "}
            <span className="text-indigo-400">one place</span>
          </h1>
          <p className="mt-4 text-base leading-relaxed text-slate-600 dark:text-slate-300">
            A B.Tech CSE capstone project for college students, fresh graduates, and working
            professionals. Practice mock interviews with voice or text, run coding problems,
            check resume ATS scores, and follow topic-based study plans.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link
              to="/register"
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-600/25 hover:bg-indigo-500"
            >
              <span>Create Free Account</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              to="/login"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 px-5 py-3 text-sm font-semibold hover:bg-slate-100 dark:hover:bg-slate-900"
            >
              Learner Sign In
            </Link>
            <Link
              to="/admin/login"
              className="inline-flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm font-semibold text-rose-400 hover:bg-rose-500/20"
            >
              <Shield className="h-4 w-4" />
              <span>Admin Portal</span>
            </Link>
          </div>
        </div>

        {/* Role Tracks */}
        <div className="mt-14 grid gap-5 md:grid-cols-2">
          <div className="glass-card p-6 border-indigo-500/20">
            <div className="flex items-center gap-3">
              <div className="rounded-xl bg-indigo-500/15 p-2.5 text-indigo-400">
                <GraduationCap className="h-6 w-6" />
              </div>
              <div>
                <h2 className="text-lg font-bold">Student & Fresher Track</h2>
                <p className="text-xs text-slate-400">Campus placements, DSA, Core CS, Aptitude & Resume defense</p>
              </div>
            </div>
          </div>
          <div className="glass-card p-6 border-emerald-500/20">
            <div className="flex items-center gap-3">
              <div className="rounded-xl bg-emerald-500/15 p-2.5 text-emerald-400">
                <Briefcase className="h-6 w-6" />
              </div>
              <div>
                <h2 className="text-lg font-bold">Working Professional Career Track</h2>
                <p className="text-xs text-slate-400">Job switch prep, System Design, Managerial & Salary Negotiation</p>
              </div>
            </div>
          </div>
        </div>

        {/* Core Features */}
        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map((f) => {
            const Icon = f.icon;
            return (
              <div key={f.title} className="glass-card p-5 transition hover:border-indigo-500/40">
                <Icon className="h-6 w-6 text-indigo-400" />
                <h3 className="mt-3 text-base font-semibold">{f.title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  {f.description}
                </p>
              </div>
            );
          })}
        </div>

        <div className="mt-10 glass-card p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <LineChart className="h-5 w-5 text-cyan-400" />
            <span className="text-sm text-slate-600 dark:text-slate-300">
              Every score, weakness flag, XP point, streak, and roadmap updates live in MongoDB from your actual sessions.
            </span>
          </div>
        </div>
      </main>
    </div>
  );
}
