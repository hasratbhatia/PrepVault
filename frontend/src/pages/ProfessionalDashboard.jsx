import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  BookOpenCheck,
  Briefcase,
  Compass,
  FileText,
  Handshake,
  Layers,
  Loader2,
  Rocket,
  Server,
  TrendingUp,
  Users,
} from "lucide-react";
import { apiClient, getApiErrorMessage } from "../api/client";
import Layout from "../components/Layout";
import {
  ErrorBanner,
  LoadingState,
  ReadinessGauge,
  StatCard,
} from "../components/UIPrimitives";
import { useToast } from "../context/ToastContext";

export default function ProfessionalDashboard() {
  const navigate = useNavigate();
  const { addToast } = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [launchingTrack, setLaunchingTrack] = useState("");
  const [error, setError] = useState("");

  const loadDashboard = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await apiClient.get("/analytics/dashboard");
      setData(res.data);
    } catch (err) {
      setError(getApiErrorMessage(err, "Failed to load professional dashboard"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  const launchSpecializedTrack = async (mode, trackFocus) => {
    setLaunchingTrack(trackFocus);
    try {
      const { data: res } = await apiClient.post("/interviews/start", {
        mode,
        job_role: data?.profile?.target_job_role,
        difficulty: data?.profile?.preferred_difficulty || "advanced",
        question_count: 4,
        track_focus: trackFocus,
      });
      navigate(`/interviews/${res.session.id}/live`, { state: { initialData: res } });
    } catch (err) {
      addToast(getApiErrorMessage(err, "Could not start interview"), "error");
    } finally {
      setLaunchingTrack("");
    }
  };

  if (loading) {
    return (
      <Layout title="Career Transition Hub" subtitle="Working Professional Track">
        <LoadingState label="Loading your career readiness insights..." />
      </Layout>
    );
  }

  if (error) {
    return (
      <Layout title="Career Transition Hub">
        <ErrorBanner message={error} onRetry={loadDashboard} />
      </Layout>
    );
  }

  const {
    user,
    profile,
    readiness,
    learning_stats,
    coding_stats,
    interview_stats,
    resume_stats,
    recent_sessions,
    study_plan,
  } = data;

  const phases = study_plan?.phases || [];

  const TRACK_CARDS = [
    {
      title: "Advanced Technical",
      desc: "Deep concurrency, database internals, and production trade-offs.",
      icon: Server,
      mode: "technical",
      focus: "advanced_technical",
      accent: "text-emerald-400",
    },
    {
      title: "System Design",
      desc: "Distributed rate limiters, caching, outbox pattern, and scaling.",
      icon: Layers,
      mode: "technical",
      focus: "system_design",
      accent: "text-cyan-400",
    },
    {
      title: "Leadership & Managerial",
      desc: "RFC conflict resolution, mentoring, and stakeholder pushback.",
      icon: Users,
      mode: "hr",
      focus: "managerial",
      accent: "text-amber-400",
    },
    {
      title: "Salary Negotiation",
      desc: "Counter-offers, competing deadlines, and total-comp anchoring.",
      icon: Handshake,
      mode: "hr",
      focus: "salary_negotiation",
      accent: "text-indigo-400",
    },
  ];

  return (
    <Layout
      title={`Welcome, ${user.full_name.split(" ")[0]}`}
      subtitle={`${profile.current_job_role || "Engineer"} @ ${profile.current_company || "Current Org"} (${profile.years_of_experience ?? 0} yrs) → ${profile.target_job_role || "Next Role"}`}
    >
      <div className="space-y-6">
        <div className="grid gap-5 lg:grid-cols-3">
          <div className="glass-card p-6 lg:col-span-2 flex flex-col sm:flex-row sm:items-center justify-between gap-6 border-emerald-500/20">
            <ReadinessGauge
              score={readiness.readiness_score}
              label="Career Readiness Score"
            />
            <div className="space-y-2 max-w-xs">
              <div className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
                Job Switch Target
              </div>
              <div className="text-sm font-bold">{profile.target_job_role}</div>
              <p className="text-xs text-slate-400">{profile.desired_career_transition}</p>
              <Link
                to="/interviews/setup"
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
              >
                <Rocket className="h-3.5 w-3.5" />
                <span>Custom Job Switch Mock</span>
              </Link>
            </div>
          </div>

          <div className="glass-card p-6 space-y-3 border-emerald-500/20">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
                Experience Profile
              </span>
              <Briefcase className="h-4 w-4 text-emerald-400" />
            </div>
            <div className="text-sm font-bold">
              {profile.current_job_role} • {profile.years_of_experience} yrs
            </div>
            <p className="text-xs text-slate-400 line-clamp-3">
              {profile.career_goals || "Advancing toward senior architectural ownership and leadership."}
            </p>
            <Link to="/profile" className="inline-block text-xs font-semibold text-emerald-400 hover:underline">
              Update Career Goals →
            </Link>
          </div>
        </div>

        {/* 4 Specialized Working-Pro Prep Tracks */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {TRACK_CARDS.map((card) => {
            const Icon = card.icon;
            const busy = launchingTrack === card.focus;
            return (
              <div key={card.focus} className="glass-card p-5 flex flex-col justify-between gap-4 hover:border-emerald-500/40">
                <div>
                  <Icon className={`h-6 w-6 ${card.accent}`} />
                  <h3 className="mt-3 text-sm font-bold">{card.title}</h3>
                  <p className="mt-1 text-xs text-slate-400">{card.desc}</p>
                </div>
                <button
                  onClick={() => launchSpecializedTrack(card.mode, card.focus)}
                  disabled={Boolean(launchingTrack)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900/70 px-3 py-2 text-xs font-semibold hover:border-emerald-500/50 hover:text-emerald-300 disabled:opacity-60"
                >
                  {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                  <span>Start Practice</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })}
        </div>

        {/* Real DB Stats Row */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label="Completed Rounds"
            value={interview_stats?.total_completed ?? 0}
            hint={`Avg ${interview_stats?.average_score ?? 0}/10 • Tech ${interview_stats?.technical_performance ?? 0}/10`}
            icon={TrendingUp}
            accent="text-emerald-400"
          />
          <StatCard
            label="Topic Mastery"
            value={`${learning_stats?.topic_mastery_percent ?? 0}%`}
            hint={`${learning_stats?.completed_count ?? 0}/${learning_stats?.total_topics_available ?? 0} topics passed`}
            icon={BookOpenCheck}
            accent="text-cyan-400"
          />
          <StatCard
            label="Coding Solved"
            value={`${coding_stats?.solved_questions ?? 0} / ${coding_stats?.total_attempted_questions ?? 0}`}
            hint={`Accuracy ${coding_stats?.accuracy_percent ?? 0}%`}
            icon={Layers}
            accent="text-indigo-400"
          />
          <StatCard
            label="Latest ATS Score"
            value={resume_stats?.latest_ats_score !== null && resume_stats?.latest_ats_score !== undefined ? `${resume_stats.latest_ats_score}/100` : "—"}
            hint={resume_stats?.latest_jd_compatibility !== null && resume_stats?.latest_jd_compatibility !== undefined ? `JD Match ${resume_stats.latest_jd_compatibility}%` : "Upload PDF/DOCX"}
            icon={FileText}
            accent="text-amber-400"
          />
        </div>

        {/* Resume Improvements + Transition Roadmap */}
        <div className="grid gap-5 lg:grid-cols-2">
          <div className="glass-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold flex items-center gap-2">
                <FileText className="h-4 w-4 text-emerald-400" />
                <span>Resume Improvement Suggestions</span>
              </h2>
              <Link to="/resumes" className="text-xs text-emerald-400 hover:underline">
                Upload / Match JD
              </Link>
            </div>
            {resume_stats?.has_resume ? (
              <div className="space-y-2">
                <div className="text-xs text-slate-400">
                  General ATS: <strong className="text-white">{resume_stats.latest_ats_score}/100</strong>
                  {resume_stats.latest_jd_compatibility !== null && (
                    <> • JD Match: <strong className="text-emerald-400">{resume_stats.latest_jd_compatibility}%</strong></>
                  )}
                </div>
                {resume_stats.improvement_suggestions?.slice(0, 3).map((sug, i) => (
                  <div key={i} className="rounded-lg border border-slate-800 px-3 py-2 text-xs text-slate-300">
                    {sug}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-400 py-4">
                Upload your PDF or DOCX resume in Resume AI to get architecture & impact suggestions plus JD matching.
              </p>
            )}
          </div>

          <div className="glass-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold flex items-center gap-2">
                <Compass className="h-4 w-4 text-cyan-400" />
                <span>Career Transition Roadmap</span>
              </h2>
              <Link to="/study-plan" className="text-xs text-emerald-400 hover:underline">
                Topic Learning
              </Link>
            </div>
            {phases.slice(0, 3).map((p) => (
              <div key={p.phase_number} className="rounded-xl border border-slate-800 bg-slate-900/50 p-3">
                <div className="text-xs font-semibold text-emerald-300">{p.theme}</div>
                <div className="mt-1 text-[11px] text-slate-400">{p.mock_interview_target}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Professional Interview History */}
        <div className="glass-card p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold">Professional Interview History</h2>
            <Link to="/interviews/setup" className="text-xs text-emerald-400 hover:underline">
              + Schedule Mock
            </Link>
          </div>
          {recent_sessions.length === 0 ? (
            <p className="text-xs text-slate-400 py-5 text-center">
              No sessions recorded yet. Pick one of the 4 tracks above to start!
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-800 text-slate-400">
                  <tr>
                    <th className="py-2 pr-4">Mode / Track</th>
                    <th className="py-2 pr-4">Target Role</th>
                    <th className="py-2 pr-4">Difficulty</th>
                    <th className="py-2 pr-4">Status</th>
                    <th className="py-2 pr-4">Score</th>
                    <th className="py-2">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {recent_sessions.slice(0, 6).map((s) => (
                    <tr key={s.id}>
                      <td className="py-2.5 pr-4 font-semibold capitalize">
                        {s.track_focus ? s.track_focus.replace("_", " ") : s.mode.replace("_", " ")}
                      </td>
                      <td className="py-2.5 pr-4 text-slate-400">{s.job_role}</td>
                      <td className="py-2.5 pr-4 capitalize text-slate-400">{s.difficulty}</td>
                      <td className="py-2.5 pr-4">{s.status}</td>
                      <td className="py-2.5 pr-4 font-bold">
                        {s.overall_score !== null && s.overall_score !== undefined ? `${s.overall_score}/10` : "-"}
                      </td>
                      <td className="py-2.5">
                        <Link
                          to={s.status === "completed" ? `/interviews/${s.id}/result` : `/interviews/${s.id}/live`}
                          className="text-emerald-400 hover:underline"
                        >
                          {s.status === "completed" ? "Review" : "Resume"}
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </Layout>
  );
}
