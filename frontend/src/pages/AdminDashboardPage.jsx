import { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Activity,
  Briefcase,
  Code2,
  Database,
  Edit3,
  Eye,
  GraduationCap,
  KeyRound,
  Plus,
  Search,
  Shield,
  Trash2,
  UserCheck,
  Users,
  UserX,
} from "lucide-react";
import { apiClient, getApiErrorMessage } from "../api/client";
import Layout from "../components/Layout";
import { ErrorBanner, LoadingState, StatCard } from "../components/UIPrimitives";
import { CODING_TOPIC_OPTIONS, INTERVIEW_DOMAIN_OPTIONS } from "../constants/options";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";

export default function AdminDashboardPage() {
  const { user: adminUser } = useAuth();
  const { addToast, confirm } = useToast();

  const [tab, setTab] = useState("analytics");
  const [analytics, setAnalytics] = useState(null);
  const [users, setUsers] = useState([]);
  const [userRoleFilter, setUserRoleFilter] = useState("");
  const [userSearch, setUserSearch] = useState("");
  const [inspectedUser, setInspectedUser] = useState(null);

  const [questions, setQuestions] = useState([]);
  const [codingProblems, setCodingProblems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Question form state
  const [editingQuestionId, setEditingQuestionId] = useState(null);
  const [qForm, setQForm] = useState({
    mode: "technical",
    domain: "Backend Engineering",
    topic: "REST APIs",
    difficulty: "medium",
    audience: "all",
    question_type: "open_ended",
    prompt: "",
    ideal_answer: "",
    options_text: "",
    correct_option: "",
  });

  // Coding problem form state
  const [cForm, setCForm] = useState({
    title: "",
    topic: "Arrays & Hashing",
    difficulty: "medium",
    description: "",
    constraints: "1 <= n <= 10^5",
    input_format: "Line 1: n",
    output_format: "Single integer",
    sample_input: "",
    sample_output: "",
  });

  // Admin password change
  const [currPass, setCurrPass] = useState("");
  const [newPass, setNewPass] = useState("");

  const loadAnalytics = async () => {
    const res = await apiClient.get("/admin/analytics");
    setAnalytics(res.data);
  };

  const loadUsers = async (role = userRoleFilter, search = userSearch) => {
    const params = {};
    if (role) params.role = role;
    if (search) params.search = search;
    const res = await apiClient.get("/admin/users", { params });
    setUsers(res.data.users || []);
  };

  const loadContent = async () => {
    const [qRes, cRes] = await Promise.all([
      apiClient.get("/admin/questions"),
      apiClient.get("/admin/coding-problems"),
    ]);
    setQuestions(qRes.data.questions || []);
    setCodingProblems(cRes.data.problems || []);
  };

  const loadAll = async () => {
    setLoading(true);
    setError("");
    try {
      await Promise.all([loadAnalytics(), loadUsers(), loadContent()]);
    } catch (err) {
      setError(getApiErrorMessage(err, "Failed to load admin console"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  useEffect(() => {
    loadUsers(userRoleFilter, userSearch).catch(() => {});
  }, [userRoleFilter]);

  const handleToggleUserStatus = async (u) => {
    const nextActive = !u.is_active;
    const ok = await confirm({
      title: `${nextActive ? "Activate" : "Deactivate"} User?`,
      message: `${u.full_name} (${u.email}) will ${nextActive ? "regain" : "lose"} platform access.`,
      confirmLabel: nextActive ? "Activate" : "Deactivate",
      tone: nextActive ? "primary" : "danger",
    });
    if (!ok) return;
    try {
      await apiClient.patch(`/admin/users/${u.id}/status`, { is_active: nextActive });
      addToast(`Account ${nextActive ? "activated" : "deactivated"}`, "success");
      loadUsers(userRoleFilter, userSearch);
      loadAnalytics();
    } catch (err) {
      addToast(getApiErrorMessage(err), "error");
    }
  };

  const inspectUser = async (id) => {
    try {
      const { data } = await apiClient.get(`/admin/users/${id}`);
      setInspectedUser(data.user);
    } catch (err) {
      addToast(getApiErrorMessage(err), "error");
    }
  };

  const handleSaveQuestion = async (e) => {
    e.preventDefault();
    const payload = {
      mode: qForm.mode,
      domain: qForm.domain,
      topic: qForm.topic,
      difficulty: qForm.difficulty,
      audience: qForm.audience,
      question_type: qForm.question_type,
      prompt: qForm.prompt,
      ideal_answer: qForm.ideal_answer,
      options:
        qForm.question_type === "mcq"
          ? qForm.options_text.split(",").map((s) => s.trim()).filter(Boolean)
          : null,
      correct_option: qForm.question_type === "mcq" ? qForm.correct_option : null,
      evaluation_rubric: ["Accuracy", "Completeness"],
      hints: [],
    };
    try {
      if (editingQuestionId) {
        await apiClient.put(`/admin/questions/${editingQuestionId}`, payload);
        addToast("Question updated!", "success");
      } else {
        await apiClient.post("/admin/questions", payload);
        addToast("Question added to bank!", "success");
      }
      setEditingQuestionId(null);
      setQForm({
        ...qForm,
        prompt: "",
        ideal_answer: "",
        options_text: "",
        correct_option: "",
      });
      loadContent();
      loadAnalytics();
    } catch (err) {
      addToast(getApiErrorMessage(err), "error");
    }
  };

  const handleDeleteQuestion = async (id) => {
    const ok = await confirm({
      title: "Delete Question?",
      message: "Remove this question permanently from the question bank?",
      confirmLabel: "Delete",
    });
    if (!ok) return;
    await apiClient.delete(`/admin/questions/${id}`);
    addToast("Question deleted", "info");
    loadContent();
    loadAnalytics();
  };

  const handleCreateCodingProblem = async (e) => {
    e.preventDefault();
    try {
      await apiClient.post("/admin/coding-problems", {
        title: cForm.title,
        topic: cForm.topic,
        difficulty: cForm.difficulty,
        description: cForm.description,
        constraints: cForm.constraints,
        input_format: cForm.input_format,
        output_format: cForm.output_format,
        sample_test_cases: [
          {
            input: cForm.sample_input,
            expected_output: cForm.sample_output,
            explanation: "Sample test case",
          },
        ],
        hidden_test_cases: [],
        starter_code: {
          python: "import sys\n# Write solution\n",
          javascript: "const fs = require('fs');\n",
          java: "public class Main { public static void main(String[] args) {} }\n",
          cpp: "#include <iostream>\nusing namespace std;\nint main(){return 0;}\n",
        },
      });
      addToast("Coding problem added!", "success");
      setCForm({ ...cForm, title: "", description: "", sample_input: "", sample_output: "" });
      loadContent();
      loadAnalytics();
    } catch (err) {
      addToast(getApiErrorMessage(err), "error");
    }
  };

  const handleDeleteCoding = async (id) => {
    const ok = await confirm({
      title: "Delete Coding Problem?",
      message: "Remove this coding problem from the platform?",
      confirmLabel: "Delete",
    });
    if (!ok) return;
    await apiClient.delete(`/admin/coding-problems/${id}`);
    addToast("Coding problem removed", "info");
    loadContent();
    loadAnalytics();
  };

  const handleAdminPasswordChange = async (e) => {
    e.preventDefault();
    try {
      await apiClient.post("/auth/change-password", {
        current_password: currPass,
        new_password: newPass,
      });
      setCurrPass("");
      setNewPass("");
      addToast("Admin password updated", "success");
    } catch (err) {
      addToast(getApiErrorMessage(err), "error");
    }
  };

  if (loading) {
    return (
      <Layout title="Admin Dashboard">
        <LoadingState label="Loading admin dashboard..." />
      </Layout>
    );
  }

  return (
    <Layout
      title="Admin Dashboard"
      subtitle="Manage users, question banks, coding problems, and platform statistics"
    >
      <div className="space-y-6">
        {error && <ErrorBanner message={error} onRetry={loadAll} />}

        {/* Tab Strip */}
        <div className="flex flex-wrap gap-2 border-b border-slate-800 pb-3">
          {[
            ["analytics", "Platform Analytics"],
            ["users", "User Management"],
            ["questions", "Question Bank"],
            ["coding", "Coding Problems"],
            ["profile", "Admin Profile"],
          ].map(([id, label]) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`rounded-xl px-4 py-2 text-xs font-semibold transition ${
                tab === id
                  ? "bg-rose-600 text-white"
                  : "border border-slate-800 text-slate-400 hover:text-white"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* 1. PLATFORM ANALYTICS */}
        {tab === "analytics" && analytics && (
          <div className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard label="Total Registered Users" value={analytics.total_users} icon={Users} accent="text-rose-400" />
              <StatCard label="Students" value={analytics.total_students} icon={GraduationCap} accent="text-indigo-400" />
              <StatCard label="Working Professionals" value={analytics.total_working_professionals} icon={Briefcase} accent="text-emerald-400" />
              <StatCard
                label="Interviews & Avg Score"
                value={`${analytics.total_interviews} (${analytics.average_platform_score}/10)`}
                icon={Activity}
                accent="text-amber-400"
              />
            </div>

            <div className="grid gap-5 lg:grid-cols-3">
              <div className="glass-card p-5 lg:col-span-2">
                <h2 className="text-sm font-bold mb-3">Popular Interview Categories</h2>
                {analytics.popular_categories.length === 0 ? (
                  <p className="text-xs text-slate-400 py-12 text-center">
                    No interviews conducted yet.
                  </p>
                ) : (
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={analytics.popular_categories}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                        <XAxis dataKey="category" stroke="#94a3b8" fontSize={11} />
                        <YAxis stroke="#94a3b8" fontSize={11} allowDecimals={false} />
                        <Tooltip contentStyle={{ backgroundColor: "#0f172a", borderColor: "#334155", borderRadius: 12 }} />
                        <Bar dataKey="count" fill="#f43f5e" radius={[8, 8, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>

              <div className="glass-card p-5 space-y-3">
                <h2 className="text-sm font-bold flex items-center gap-2">
                  <Database className="h-4 w-4 text-rose-400" />
                  <span>Engagement Totals</span>
                </h2>
                <div className="space-y-2.5 text-xs">
                  <div className="flex justify-between border-b border-slate-800 pb-2">
                    <span className="text-slate-400">Active Accounts</span>
                    <span className="font-bold">{analytics.active_users}</span>
                  </div>
                  <div className="flex justify-between border-b border-slate-800 pb-2">
                    <span className="text-slate-400">Completed Interviews</span>
                    <span className="font-bold">{analytics.completed_interviews}</span>
                  </div>
                  <div className="flex justify-between border-b border-slate-800 pb-2">
                    <span className="text-slate-400">Questions in Bank</span>
                    <span className="font-bold">{analytics.engagement.total_questions_in_bank}</span>
                  </div>
                  <div className="flex justify-between border-b border-slate-800 pb-2">
                    <span className="text-slate-400">Coding Problems</span>
                    <span className="font-bold">{analytics.engagement.total_coding_problems}</span>
                  </div>
                  <div className="flex justify-between border-b border-slate-800 pb-2">
                    <span className="text-slate-400">Code Submissions</span>
                    <span className="font-bold">{analytics.engagement.total_coding_submissions}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Resumes Analyzed</span>
                    <span className="font-bold">{analytics.engagement.total_resumes_analyzed}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 2. USER MANAGEMENT */}
        {tab === "users" && (
          <div className="space-y-4">
            <div className="glass-card p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex gap-2">
                {[
                  ["", "All Users"],
                  ["student", "Students"],
                  ["working_professional", "Working Professionals"],
                ].map(([r, label]) => (
                  <button
                    key={r}
                    onClick={() => setUserRoleFilter(r)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                      userRoleFilter === r
                        ? "bg-rose-600 text-white"
                        : "border border-slate-700 text-slate-300"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  loadUsers(userRoleFilter, userSearch);
                }}
                className="flex items-center gap-2"
              >
                <input
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Search name or email..."
                  className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white"
                />
                <button
                  type="submit"
                  className="rounded-xl border border-slate-700 px-3 py-1.5 text-xs hover:bg-slate-800"
                >
                  <Search className="h-3.5 w-3.5" />
                </button>
              </form>
            </div>

            <div className="glass-card p-5 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-800 text-slate-400">
                  <tr>
                    <th className="py-2 pr-4">Name</th>
                    <th className="py-2 pr-4">Email</th>
                    <th className="py-2 pr-4">Role</th>
                    <th className="py-2 pr-4">Activity</th>
                    <th className="py-2 pr-4">Status</th>
                    <th className="py-2">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {users.map((u) => (
                    <tr key={u.id}>
                      <td className="py-2.5 pr-4 font-semibold">{u.full_name}</td>
                      <td className="py-2.5 pr-4 text-slate-400">{u.email}</td>
                      <td className="py-2.5 pr-4 capitalize">{u.role.replace("_", " ")}</td>
                      <td className="py-2.5 pr-4 text-slate-400">
                        {u.interviews_count} interviews • {u.submissions_count} code runs
                      </td>
                      <td className="py-2.5 pr-4">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            u.is_active
                              ? "bg-emerald-500/15 text-emerald-400"
                              : "bg-rose-500/15 text-rose-400"
                          }`}
                        >
                          {u.is_active ? "Active" : "Inactive"}
                        </span>
                      </td>
                      <td className="py-2.5 flex items-center gap-2">
                        <button
                          onClick={() => inspectUser(u.id)}
                          className="rounded-lg border border-slate-700 p-1.5 hover:bg-slate-800"
                          title="Inspect profile"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => handleToggleUserStatus(u)}
                          className="rounded-lg border border-slate-700 p-1.5 hover:bg-slate-800"
                          title={u.is_active ? "Deactivate" : "Activate"}
                        >
                          {u.is_active ? (
                            <UserX className="h-3.5 w-3.5 text-rose-400" />
                          ) : (
                            <UserCheck className="h-3.5 w-3.5 text-emerald-400" />
                          )}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {inspectedUser && (
              <div className="glass-card p-5 border-rose-500/30 space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-sm font-bold">{inspectedUser.full_name} — Profile Details</span>
                  <button onClick={() => setInspectedUser(null)} className="text-slate-400 hover:text-white">
                    Close
                  </button>
                </div>
                <pre className="rounded-xl bg-slate-950 p-3 overflow-x-auto text-[11px] text-slate-300">
                  {JSON.stringify(inspectedUser.profile, null, 2)}
                </pre>
              </div>
            )}
          </div>
        )}

        {/* 3. QUESTION BANK CRUD */}
        {tab === "questions" && (
          <div className="grid gap-5 lg:grid-cols-12">
            <form onSubmit={handleSaveQuestion} className="glass-card p-5 lg:col-span-5 space-y-3">
              <h2 className="text-sm font-bold flex items-center gap-2">
                <Plus className="h-4 w-4 text-rose-400" />
                <span>{editingQuestionId ? "Edit Question" : "Add New Question"}</span>
              </h2>
              <div className="grid grid-cols-2 gap-2.5">
                <select value={qForm.mode} onChange={(e) => setQForm({ ...qForm, mode: e.target.value })} className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white">
                  <option value="technical">Technical</option>
                  <option value="hr">HR / Behavioral</option>
                  <option value="aptitude">Aptitude</option>
                  <option value="resume_based">Resume-Based</option>
                </select>
                <select value={qForm.difficulty} onChange={(e) => setQForm({ ...qForm, difficulty: e.target.value })} className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white">
                  <option value="easy">Easy</option>
                  <option value="medium">Medium</option>
                  <option value="hard">Hard</option>
                </select>
                <select value={qForm.audience} onChange={(e) => setQForm({ ...qForm, audience: e.target.value })} className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white">
                  <option value="all">All Audiences</option>
                  <option value="student">Students Only</option>
                  <option value="working_professional">Working Pros Only</option>
                </select>
                <select value={qForm.question_type} onChange={(e) => setQForm({ ...qForm, question_type: e.target.value })} className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white">
                  <option value="open_ended">Open Ended</option>
                  <option value="scenario">Scenario</option>
                  <option value="mcq">MCQ</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <select required value={qForm.domain} onChange={(e) => setQForm({ ...qForm, domain: e.target.value })} className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white">
                  {[...new Set([qForm.domain, ...INTERVIEW_DOMAIN_OPTIONS].filter(Boolean))].map((d) => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
                <input required placeholder="Topic" value={qForm.topic} onChange={(e) => setQForm({ ...qForm, topic: e.target.value })} className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white" />
              </div>
              <textarea required rows={3} placeholder="Question prompt..." value={qForm.prompt} onChange={(e) => setQForm({ ...qForm, prompt: e.target.value })} className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white" />
              {qForm.question_type === "mcq" && (
                <div className="space-y-2">
                  <input placeholder="Options (comma-separated)" value={qForm.options_text} onChange={(e) => setQForm({ ...qForm, options_text: e.target.value })} className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white" />
                  <input placeholder="Exact correct option" value={qForm.correct_option} onChange={(e) => setQForm({ ...qForm, correct_option: e.target.value })} className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white" />
                </div>
              )}
              <textarea required rows={3} placeholder="Ideal answer / explanation..." value={qForm.ideal_answer} onChange={(e) => setQForm({ ...qForm, ideal_answer: e.target.value })} className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white" />
              <div className="flex gap-2">
                <button type="submit" className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-500">
                  {editingQuestionId ? "Update Question" : "Save Question"}
                </button>
                {editingQuestionId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingQuestionId(null);
                      setQForm({ ...qForm, prompt: "", ideal_answer: "" });
                    }}
                    className="rounded-xl border border-slate-700 px-3 py-2 text-xs"
                  >
                    Cancel
                  </button>
                )}
              </div>
            </form>

            <div className="glass-card p-5 lg:col-span-7 space-y-3">
              <h2 className="text-sm font-bold">Question Bank ({questions.length})</h2>
              <div className="space-y-2.5 max-h-[540px] overflow-y-auto pr-1">
                {questions.map((q) => (
                  <div key={q.id} className="rounded-xl border border-slate-800 p-3 text-xs space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-rose-400 uppercase">
                        {q.mode} • {q.domain} • {q.difficulty}
                      </span>
                      <div className="flex gap-1.5">
                        <button
                          onClick={() => {
                            setEditingQuestionId(q.id);
                            setQForm({
                              mode: q.mode,
                              domain: q.domain,
                              topic: q.topic,
                              difficulty: q.difficulty,
                              audience: q.audience || "all",
                              question_type: q.question_type,
                              prompt: q.prompt,
                              ideal_answer: q.ideal_answer,
                              options_text: (q.options || []).join(", "),
                              correct_option: q.correct_option || "",
                            });
                          }}
                          className="rounded-lg border border-slate-700 p-1 hover:bg-slate-800"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => handleDeleteQuestion(q.id)}
                          className="rounded-lg border border-slate-700 p-1 hover:bg-rose-500/20 text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    <p className="text-slate-200">{q.prompt}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* 4. CODING PROBLEMS CRUD */}
        {tab === "coding" && (
          <div className="grid gap-5 lg:grid-cols-12">
            <form onSubmit={handleCreateCodingProblem} className="glass-card p-5 lg:col-span-5 space-y-3">
              <h2 className="text-sm font-bold flex items-center gap-2">
                <Code2 className="h-4 w-4 text-rose-400" />
                <span>Add Coding Problem</span>
              </h2>
              <input required placeholder="Problem Title" value={cForm.title} onChange={(e) => setCForm({ ...cForm, title: e.target.value })} className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white" />
              <div className="grid grid-cols-2 gap-2.5">
                <select required value={cForm.topic} onChange={(e) => setCForm({ ...cForm, topic: e.target.value })} className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white">
                  {[...new Set([cForm.topic, ...CODING_TOPIC_OPTIONS].filter(Boolean))].map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
                <select value={cForm.difficulty} onChange={(e) => setCForm({ ...cForm, difficulty: e.target.value })} className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white">
                  <option value="easy">Easy</option>
                  <option value="medium">Medium</option>
                  <option value="hard">Hard</option>
                </select>
              </div>
              <textarea required rows={3} placeholder="Problem description..." value={cForm.description} onChange={(e) => setCForm({ ...cForm, description: e.target.value })} className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white" />
              <div className="grid grid-cols-2 gap-2.5">
                <input required placeholder="Sample Input" value={cForm.sample_input} onChange={(e) => setCForm({ ...cForm, sample_input: e.target.value })} className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white" />
                <input required placeholder="Expected Output" value={cForm.sample_output} onChange={(e) => setCForm({ ...cForm, sample_output: e.target.value })} className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white" />
              </div>
              <button type="submit" className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-500">
                Create Coding Problem
              </button>
            </form>

            <div className="glass-card p-5 lg:col-span-7 space-y-2.5">
              <h2 className="text-sm font-bold">Coding Problems ({codingProblems.length})</h2>
              <div className="space-y-2 max-h-[500px] overflow-y-auto">
                {codingProblems.map((p) => (
                  <div key={p.id} className="flex items-center justify-between rounded-xl border border-slate-800 p-3 text-xs">
                    <div>
                      <div className="font-semibold">{p.title}</div>
                      <div className="text-[11px] text-slate-400">
                        {p.topic} • {p.difficulty} • {p.sample_test_cases?.length || 0} sample / {p.hidden_test_cases?.length || 0} hidden tests
                      </div>
                    </div>
                    <button
                      onClick={() => handleDeleteCoding(p.id)}
                      className="rounded-lg border border-slate-700 p-1.5 text-rose-400 hover:bg-rose-500/20"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* 5. ADMIN PROFILE */}
        {tab === "profile" && (
          <div className="grid gap-6 md:grid-cols-2 max-w-3xl">
            <div className="glass-card p-6 space-y-3">
              <h2 className="text-sm font-bold flex items-center gap-2">
                <Shield className="h-4 w-4 text-rose-400" />
                <span>Administrator Details</span>
              </h2>
              <div className="text-xs space-y-1.5 text-slate-300">
                <div><span className="text-slate-400">Name:</span> {adminUser?.full_name}</div>
                <div><span className="text-slate-400">Email:</span> {adminUser?.email}</div>
                <div><span className="text-slate-400">Role:</span> Administrator (Isolated Governance Auth)</div>
              </div>
            </div>

            <form onSubmit={handleAdminPasswordChange} className="glass-card p-6 space-y-3">
              <h2 className="text-sm font-bold flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-rose-400" />
                <span>Change Admin Password</span>
              </h2>
              <input type="password" required placeholder="Current password" value={currPass} onChange={(e) => setCurrPass(e.target.value)} className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white" />
              <input type="password" required minLength={8} placeholder="New password (min 8 chars)" value={newPass} onChange={(e) => setNewPass(e.target.value)} className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white" />
              <button type="submit" className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-500">
                Update Password
              </button>
            </form>
          </div>
        )}
      </div>
    </Layout>
  );
}
