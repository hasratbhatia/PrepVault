import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  Award,
  BookOpenCheck,
  BrainCircuit,
  Code2,
  Flame,
  Mic,
  Trophy,
} from "lucide-react";
import { apiClient, getApiErrorMessage } from "../api/client";
import Layout from "../components/Layout";
import {
  ErrorBanner,
  LoadingState,
  ReadinessGauge,
  StatCard,
} from "../components/UIPrimitives";

export default function StudentDashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadDashboard = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await apiClient.get("/analytics/dashboard");
      setData(res.data);
    } catch (err) {
      setError(getApiErrorMessage(err, "Failed to load student dashboard"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  if (loading) {
    return (
      <Layout title="Student Dashboard" subtitle="Campus Placement & Interview Readiness">
        <LoadingState label="Loading your real-time analytics..." />
      </Layout>
    );
  }

  if (error) {
    return (
      <Layout title="Student Dashboard">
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
    gamification,
    assessment_weak_topics,
    weak_topics,
    recent_sessions,
  } = data;

  const unlockedBadges = gamification.achievements.filter((a) => a.unlocked);

  return (
    <Layout
      title={`Welcome back, ${user.full_name.split(" ")[0]}`}
      subtitle={`${profile.college_university || "Campus Track"} • Target: ${profile.target_job_role || "Software Engineer"}`}
    >
      <div className="space-y-6">
        {/* Top Hero + Readiness + Streak */}
        <div className="grid gap-5 lg:grid-cols-3">
          <div className="glass-card p-6 lg:col-span-2 flex flex-col sm:flex-row sm:items-center justify-between gap-6 border-indigo-500/20">
            <ReadinessGauge
              score={readiness.readiness_score}
              label="Overall Interview Readiness"
            />
            <div className="flex flex-col gap-2.5 shrink-0">
              <Link
                to="/interviews/setup"
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500"
              >
                <Mic className="h-4 w-4" />
                <span>Start AI Interview</span>
              </Link>
              <Link
                to="/coding"
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-700 px-4 py-2 text-xs font-semibold hover:bg-slate-800"
              >
                <Code2 className="h-4 w-4 text-cyan-400" />
                <span>Unlimited Coding Lab</span>
              </Link>
            </div>
          </div>

          <div className="glass-card p-6 flex flex-col justify-between bg-gradient-to-br from-indigo-950/60 to-slate-900">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-indigo-300">
                Streak & XP
              </span>
              <Flame className="h-5 w-5 text-amber-400" />
            </div>
            <div className="mt-3 flex items-baseline gap-4">
              <div>
                <div className="text-3xl font-extrabold text-amber-400">
                  {gamification.current_streak}d
                </div>
                <div className="text-xs text-slate-400">Daily Streak</div>
              </div>
              <div className="h-8 w-px bg-slate-800" />
              <div>
                <div className="text-3xl font-extrabold text-indigo-400">
                  {gamification.xp_points}
                </div>
                <div className="text-xs text-slate-400">Total XP</div>
              </div>
            </div>
            <div className="mt-3 flex items-center justify-between text-xs text-slate-400">
              <span>{gamification.unlocked_count} / {gamification.total_badges} Badges</span>
              <Link to="/analytics" className="text-indigo-400 hover:underline">
                Full Analytics →
              </Link>
            </div>
          </div>
        </div>

        {/* KPI Cards */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label="Topic Mastery"
            value={`${learning_stats?.topic_mastery_percent ?? 0}%`}
            hint={`${learning_stats?.completed_count ?? 0}/${learning_stats?.total_topics_available ?? 0} topics passed`}
            icon={BookOpenCheck}
            accent="text-emerald-400"
          />
          <StatCard
            label="Interviews Completed"
            value={interview_stats?.total_completed ?? 0}
            hint={`Avg ${interview_stats?.average_score ?? 0}/10 • Comm ${interview_stats?.communication_performance ?? 0}/10`}
            icon={BrainCircuit}
          />
          <StatCard
            label="Coding Solved"
            value={`${coding_stats?.solved_questions ?? 0} / ${coding_stats?.total_attempted_questions ?? 0}`}
            hint={`Accuracy ${coding_stats?.accuracy_percent ?? 0}%`}
            icon={Code2}
            accent="text-cyan-400"
          />
          <StatCard
            label="Latest Resume ATS"
            value={resume_stats?.latest_ats_score !== null && resume_stats?.latest_ats_score !== undefined ? `${resume_stats.latest_ats_score} / 100` : "Not Uploaded"}
            hint={resume_stats?.latest_jd_compatibility !== null && resume_stats?.latest_jd_compatibility !== undefined ? `JD Match: ${resume_stats.latest_jd_compatibility}%` : "Upload PDF or DOCX"}
            icon={Trophy}
            accent="text-amber-400"
          />
        </div>

        {/* Automatic Topic Progress + Weak Topics + Resume Insights */}
        <div className="grid gap-5 lg:grid-cols-3">
          <div className="glass-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold flex items-center gap-2">
                <BookOpenCheck className="h-4 w-4 text-emerald-400" />
                <span>Topic Learning Progress</span>
              </h2>
              <Link to="/study-plan" className="text-xs text-indigo-400 hover:underline">
                Open Roadmap
              </Link>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-lg border border-slate-800 p-2.5">
                <div className="font-bold text-cyan-300">{learning_stats?.in_progress_count ?? 0}</div>
                <div className="text-slate-400">In Progress</div>
              </div>
              <div className="rounded-lg border border-slate-800 p-2.5">
                <div className="font-bold text-indigo-300">{learning_stats?.pending_assessment_count ?? 0}</div>
                <div className="text-slate-400">Pending Quiz</div>
              </div>
              <div className="rounded-lg border border-slate-800 p-2.5">
                <div className="font-bold text-emerald-400">{learning_stats?.completed_count ?? 0}</div>
                <div className="text-slate-400">Completed</div>
              </div>
              <div className="rounded-lg border border-slate-800 p-2.5">
                <div className="font-bold text-amber-300">{learning_stats?.weak_topics_count ?? 0}</div>
                <div className="text-slate-400">Weak Topics</div>
              </div>
            </div>
          </div>

          <div className="glass-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-amber-400" />
                <span>Weak Topics</span>
              </h2>
              <Link to="/weak-topics" className="text-xs text-indigo-400 hover:underline">
                Improve & Retest
              </Link>
            </div>
            {(assessment_weak_topics?.length || 0) === 0 && weak_topics.length === 0 ? (
              <p className="text-xs text-slate-400 py-4">
                No weak topics flagged yet. Failed topic assessments (&lt;70%) appear here with study notes and retests.
              </p>
            ) : (
              <div className="space-y-2">
                {(assessment_weak_topics || []).slice(0, 3).map((w) => (
                  <Link
                    key={w.topic_id}
                    to="/weak-topics"
                    className="flex items-center justify-between rounded-xl border border-amber-500/20 bg-amber-500/5 px-3 py-2"
                  >
                    <div className="text-xs font-semibold">{w.topic_title}</div>
                    <span className="text-xs font-bold text-amber-400">{w.last_score_percent}%</span>
                  </Link>
                ))}
                {weak_topics.slice(0, 2).map((w) => (
                  <div
                    key={w.topic}
                    className="flex items-center justify-between rounded-xl border border-amber-500/20 bg-amber-500/5 px-3 py-2"
                  >
                    <div className="text-xs font-semibold">{w.topic}</div>
                    <span className="text-xs font-bold text-amber-400">{w.average_score}/10</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="glass-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold flex items-center gap-2">
                <Award className="h-4 w-4 text-amber-400" />
                <span>Earned Achievements</span>
              </h2>
              <Link to="/analytics" className="text-xs text-indigo-400 hover:underline">
                All Badges
              </Link>
            </div>
            {unlockedBadges.length === 0 ? (
              <p className="text-xs text-slate-400 py-4">
                Complete mocks, solve coding sets, or pass topic assessments to unlock badges!
              </p>
            ) : (
              <div className="space-y-2">
                {unlockedBadges.slice(0, 3).map((b) => (
                  <div
                    key={b.badge_code}
                    className="flex items-center justify-between rounded-xl border border-indigo-500/20 bg-indigo-500/10 px-3 py-2"
                  >
                    <div className="text-xs font-semibold">{b.title}</div>
                    <span className="text-xs font-bold text-indigo-300">+{b.xp_reward} XP</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Recent History */}
        <div className="glass-card p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold">Recent Interview History</h2>
            <Link to="/interviews/setup" className="text-xs text-indigo-400 hover:underline">
              + New Session
            </Link>
          </div>
          {recent_sessions.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">
              No interviews yet. Launch your first AI interview above!
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-800 text-slate-400">
                  <tr>
                    <th className="py-2 pr-4">Mode</th>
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
                        {s.mode.replace("_", " ")}
                      </td>
                      <td className="py-2.5 pr-4 text-slate-400">{s.job_role}</td>
                      <td className="py-2.5 pr-4 capitalize text-slate-400">{s.difficulty}</td>
                      <td className="py-2.5 pr-4">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            s.status === "completed"
                              ? "bg-emerald-500/15 text-emerald-400"
                              : "bg-amber-500/15 text-amber-400"
                          }`}
                        >
                          {s.status}
                        </span>
                      </td>
                      <td className="py-2.5 pr-4 font-bold">
                        {s.overall_score !== null && s.overall_score !== undefined
                          ? `${s.overall_score}/10`
                          : "-"}
                      </td>
                      <td className="py-2.5">
                        <Link
                          to={
                            s.status === "completed"
                              ? `/interviews/${s.id}/result`
                              : `/interviews/${s.id}/live`
                          }
                          className="text-indigo-400 hover:underline"
                        >
                          {s.status === "completed" ? "View Feedback" : "Resume"}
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
