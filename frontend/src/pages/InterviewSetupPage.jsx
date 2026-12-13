import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  BrainCircuit,
  CheckCircle2,
  Code2,
  FileText,
  Layers,
  Loader2,
  Play,
  Users,
  Zap,
} from "lucide-react";
import { apiClient, getApiErrorMessage } from "../api/client";
import Layout from "../components/Layout";
import { INTERVIEW_DOMAIN_OPTIONS, TARGET_JOB_ROLES } from "../constants/options";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";

const MODES = [
  { id: "technical", label: "Technical Interview", desc: "Core CS, backend/frontend, ML, or system design", icon: BrainCircuit },
  { id: "hr", label: "HR & Behavioral", desc: "STAR stories, leadership, & salary negotiation", icon: Users },
  { id: "aptitude", label: "Aptitude Test", desc: "Timed quantitative & logical MCQs", icon: Zap },
  { id: "coding", label: "Coding Interview", desc: "Unlimited personalized coding lab", icon: Code2 },
  { id: "full_mock", label: "Full Mock Interview", desc: "Mixed technical, behavioral & problem-solving", icon: Layers },
  { id: "resume_based", label: "Resume-Based", desc: "Personalized to your uploaded PDF/DOCX resume", icon: FileText },
];

const DIFFICULTIES = [
  { id: "beginner", label: "Beginner", desc: "Foundational concepts & clear examples" },
  { id: "intermediate", label: "Intermediate", desc: "Practical mechanics, edge cases & trade-offs" },
  { id: "advanced", label: "Advanced", desc: "Deep internals, scalability & architecture" },
  { id: "expert", label: "Expert", desc: "Staff-level distributed systems & failure isolation" },
];

export default function InterviewSetupPage() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();

  const [mode, setMode] = useState("technical");
  const [jobRole, setJobRole] = useState(
    user?.profile?.target_job_role || "Software Development Engineer (SDE)"
  );
  const [difficulty, setDifficulty] = useState(
    user?.profile?.preferred_difficulty ||
      (user?.role === "working_professional" ? "intermediate" : "beginner")
  );
  const [questionCount, setQuestionCount] = useState(4);
  const [focusTopic, setFocusTopic] = useState("");
  const [trackFocus, setTrackFocus] = useState("");
  const [resumes, setResumes] = useState([]);
  const [resumeId, setResumeId] = useState("");
  const [rolesCatalog, setRolesCatalog] = useState([]);
  const [starting, setStarting] = useState(false);

  useEffect(() => {
    apiClient.get("/profile/catalog").then((res) => {
      setRolesCatalog(res.data.job_roles || []);
    }).catch(() => {});
    apiClient.get("/resumes").then((res) => {
      const list = res.data.resumes || [];
      setResumes(list);
      if (list[0]) setResumeId(list[0].id);
    }).catch(() => {});
  }, []);

  const selectedResume = resumes.find((r) => r.id === resumeId) || resumes[0];

  const handleStart = async (e) => {
    e.preventDefault();
    if (mode === "coding") {
      navigate("/coding");
      return;
    }
    if (mode === "resume_based" && !selectedResume && !focusTopic.trim()) {
      addToast("Upload a resume first or enter a Domain / Topic Focus below.", "info");
      return;
    }

    setStarting(true);
    try {
      const { data } = await apiClient.post("/interviews/start", {
        mode,
        job_role: jobRole,
        difficulty,
        question_count: Number(questionCount),
        focus_topic: focusTopic || null,
        resume_id: mode === "resume_based" && selectedResume ? selectedResume.id : null,
        track_focus: trackFocus || null,
      });
      navigate(`/interviews/${data.session.id}/live`, {
        state: { initialData: data },
      });
    } catch (err) {
      addToast(getApiErrorMessage(err, "Failed to start interview session"), "error");
    } finally {
      setStarting(false);
    }
  };

  return (
    <Layout
      title="Mock Interview Setup"
      subtitle="Unique questions per session, difficulty selection, and resume-based rounds"
    >
      <form onSubmit={handleStart} className="space-y-6 max-w-4xl">
        {/* 6 Interview Modes */}
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">
            Select Interview Mode
          </label>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {MODES.map((m) => {
              const Icon = m.icon;
              const active = mode === m.id;
              return (
                <button
                  type="button"
                  key={m.id}
                  onClick={() => setMode(m.id)}
                  className={`flex items-start gap-3 rounded-2xl border p-4 text-left transition ${
                    active
                      ? "border-indigo-500 bg-indigo-500/15 shadow-sm"
                      : "border-slate-800 bg-slate-900/50 hover:border-slate-700"
                  }`}
                >
                  <Icon className={`h-5 w-5 shrink-0 mt-0.5 ${active ? "text-indigo-400" : "text-slate-400"}`} />
                  <div>
                    <div className="text-sm font-semibold">{m.label}</div>
                    <div className="mt-0.5 text-xs text-slate-400">{m.desc}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* 4 Difficulty Levels */}
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">
            Select Interview Difficulty
          </label>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {DIFFICULTIES.map((d) => {
              const active = difficulty === d.id;
              return (
                <button
                  type="button"
                  key={d.id}
                  onClick={() => setDifficulty(d.id)}
                  className={`rounded-2xl border p-3.5 text-left transition ${
                    active
                      ? "border-emerald-500 bg-emerald-500/15"
                      : "border-slate-800 bg-slate-900/50 hover:border-slate-700"
                  }`}
                >
                  <div className={`text-sm font-bold ${active ? "text-emerald-300" : "text-white"}`}>
                    {d.label}
                  </div>
                  <div className="mt-1 text-[11px] text-slate-400">{d.desc}</div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Parameters */}
        <div className="glass-card p-6 grid gap-4 sm:grid-cols-2">
          <div>
            <label className="text-xs font-semibold text-slate-400">Target Job Role</label>
            <select
              value={jobRole}
              onChange={(e) => setJobRole(e.target.value)}
              required
              className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white"
            >
              {[
                ...new Set([
                  jobRole,
                  ...rolesCatalog.map((r) => r.name),
                  ...TARGET_JOB_ROLES,
                ].filter(Boolean)),
              ].map((roleName) => (
                <option key={roleName} value={roleName}>
                  {roleName}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-400">Number of Questions</label>
            <select
              value={questionCount}
              onChange={(e) => setQuestionCount(Number(e.target.value))}
              className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white"
            >
              <option value={3}>3 Questions (Quick Drill)</option>
              <option value={4}>4 Questions (Standard)</option>
              <option value={5}>5 Questions (Full Round)</option>
              <option value={8}>8 Questions (Deep Mock)</option>
            </select>
          </div>

          <div className="sm:col-span-2">
            <label className="text-xs font-semibold text-slate-400">
              Domain / Topic Focus (Optional)
            </label>
            <select
              value={focusTopic}
              onChange={(e) => setFocusTopic(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white"
            >
              <option value="">Auto (Match Target Role & Resume)</option>
              {INTERVIEW_DOMAIN_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>

          {user?.role === "working_professional" && (
            <div>
              <label className="text-xs font-semibold text-slate-400">Pro Track Focus (Optional)</label>
              <select
                value={trackFocus}
                onChange={(e) => setTrackFocus(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white"
              >
                <option value="">General Role Track</option>
                <option value="system_design">System Design & Scalability</option>
                <option value="managerial">Leadership & Managerial</option>
                <option value="salary_negotiation">Salary Negotiation</option>
              </select>
            </div>
          )}

          {mode === "resume_based" && (
            <div className="sm:col-span-2 rounded-xl border border-indigo-500/30 bg-indigo-500/5 p-4 space-y-2">
              <label className="text-xs font-semibold text-indigo-300">
                Selected Resume for Personalized Questions
              </label>
              {resumes.length === 0 ? (
                <div className="text-xs text-amber-300 space-y-1">
                  <p>
                    No resume uploaded yet. Either upload a PDF/DOCX resume or specify a Domain / Topic Focus above to generate domain-based questions.
                  </p>
                  <Link to="/resumes" className="inline-block font-semibold text-indigo-400 hover:underline">
                    Upload PDF / DOCX Resume →
                  </Link>
                </div>
              ) : (
                <>
                  <select
                    value={resumeId}
                    onChange={(e) => setResumeId(e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white"
                  >
                    {resumes.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.original_filename} (ATS Score {r.ats_score ?? r.structure_score}/100)
                      </option>
                    ))}
                  </select>
                  {selectedResume && (
                    <div className="text-xs text-slate-400">
                      Detected skills:{" "}
                      <span className="text-slate-200">
                        {(selectedResume.parsed_data?.skills || []).slice(0, 8).join(", ") || "General"}
                      </span>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <CheckCircle2 className="h-4 w-4 text-indigo-400" />
            <span>Questions are saved per user so previously asked questions are not repeated.</span>
          </div>
          <button
            type="submit"
            disabled={starting}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-600/20 hover:bg-indigo-500 disabled:opacity-60"
          >
            {starting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
            <span>{mode === "coding" ? "Open Coding Lab" : "Launch Interview"}</span>
          </button>
        </div>
      </form>
    </Layout>
  );
}
