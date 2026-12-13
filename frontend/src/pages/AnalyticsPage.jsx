import { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Award, BookOpenCheck, Code2, FileSearch, Flame, Lock, Trophy } from "lucide-react";
import { apiClient, getApiErrorMessage } from "../api/client";
import Layout from "../components/Layout";
import { ErrorBanner, LoadingState, StatCard } from "../components/UIPrimitives";

export default function AnalyticsPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    apiClient
      .get("/analytics/dashboard")
      .then((res) => setData(res.data))
      .catch((err) => setError(getApiErrorMessage(err, "Failed to load analytics")))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <Layout title="Progress Analytics & Gamification">
        <LoadingState label="Crunching your learning, coding, interview & resume stats..." />
      </Layout>
    );
  }

  if (error) {
    return (
      <Layout title="Progress Analytics & Gamification">
        <ErrorBanner message={error} />
      </Layout>
    );
  }

  const {
    readiness,
    learning_stats,
    coding_stats,
    interview_stats,
    resume_stats,
    gamification,
    score_trend,
    category_breakdown,
    topic_progress,
  } = data;

  return (
    <Layout
      title="Progress Analytics & Gamification"
      subtitle="Automatic database-backed metrics across Learning, Coding, Interviews, and Resumes"
    >
      <div className="space-y-6">
        {/* Top Metrics */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard label="Readiness Score" value={`${readiness?.readiness_score ?? 0} / 100`} icon={Trophy} />
          <StatCard
            label="Topic Mastery"
            value={`${learning_stats?.topic_mastery_percent ?? 0}%`}
            hint={`${learning_stats?.completed_count ?? 0}/${learning_stats?.total_topics_available ?? 0} topics completed`}
            icon={BookOpenCheck}
            accent="text-emerald-400"
          />
          <StatCard
            label="Coding Accuracy"
            value={`${coding_stats?.accuracy_percent ?? 0}%`}
            hint={`${coding_stats?.solved_questions ?? 0} solved / ${coding_stats?.unsolved_questions ?? 0} unsolved`}
            icon={Code2}
            accent="text-cyan-400"
          />
          <StatCard
            label="XP & Best Streak"
            value={`${gamification.xp_points} XP`}
            hint={`Best streak: ${gamification.longest_streak} days`}
            icon={Flame}
            accent="text-amber-400"
          />
        </div>

        {/* Structured Breakdown Cards: Learning, Coding, Interviews, Resume */}
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-4 text-xs">
          <div className="glass-card p-4 space-y-2">
            <div className="font-bold text-sm flex items-center gap-1.5 text-emerald-400">
              <BookOpenCheck className="h-4 w-4" />
              <span>Learning Statistics</span>
            </div>
            <div className="flex justify-between"><span>Available Topics</span><strong>{learning_stats?.total_topics_available}</strong></div>
            <div className="flex justify-between"><span>Studied</span><strong>{learning_stats?.total_topics_studied}</strong></div>
            <div className="flex justify-between"><span>Completed</span><strong className="text-emerald-400">{learning_stats?.completed_count}</strong></div>
            <div className="flex justify-between"><span>In Progress</span><strong>{learning_stats?.in_progress_count}</strong></div>
            <div className="flex justify-between"><span>Pending Assessment</span><strong>{learning_stats?.pending_assessment_count}</strong></div>
            <div className="flex justify-between"><span>Weak Topics</span><strong className="text-amber-300">{learning_stats?.weak_topics_count}</strong></div>
          </div>

          <div className="glass-card p-4 space-y-2">
            <div className="font-bold text-sm flex items-center gap-1.5 text-cyan-400">
              <Code2 className="h-4 w-4" />
              <span>Coding Statistics</span>
            </div>
            <div className="flex justify-between"><span>Attempted Questions</span><strong>{coding_stats?.total_attempted_questions}</strong></div>
            <div className="flex justify-between"><span>Solved</span><strong className="text-emerald-400">{coding_stats?.solved_questions}</strong></div>
            <div className="flex justify-between"><span>Unsolved</span><strong className="text-amber-300">{coding_stats?.unsolved_questions}</strong></div>
            <div className="flex justify-between"><span>Accuracy</span><strong>{coding_stats?.accuracy_percent}%</strong></div>
            {coding_stats?.by_language?.length > 0 && (
              <div className="pt-1 border-t border-slate-800 space-y-1">
                <div className="text-slate-400 font-semibold">By Language</div>
                {coding_stats.by_language.map((l) => (
                  <div key={l.language} className="flex justify-between uppercase">
                    <span>{l.language}</span>
                    <span>{l.accuracy_percent}% ({l.accepted}/{l.attempts})</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="glass-card p-4 space-y-2">
            <div className="font-bold text-sm flex items-center gap-1.5 text-indigo-400">
              <Trophy className="h-4 w-4" />
              <span>Interview Statistics</span>
            </div>
            <div className="flex justify-between"><span>Mocks Completed</span><strong>{interview_stats?.total_completed}</strong></div>
            <div className="flex justify-between"><span>Average Score</span><strong>{interview_stats?.average_score}/10</strong></div>
            <div className="flex justify-between"><span>Technical Perf</span><strong>{interview_stats?.technical_performance}/10</strong></div>
            <div className="flex justify-between"><span>Communication Perf</span><strong>{interview_stats?.communication_performance}/10</strong></div>
            <div className="pt-1 border-t border-slate-800">
              <span className="text-emerald-400 font-semibold">Strong: </span>
              <span>{(interview_stats?.strong_areas || []).join(", ") || "-"}</span>
            </div>
            <div>
              <span className="text-amber-400 font-semibold">Weak: </span>
              <span>{(interview_stats?.weak_areas || []).join(", ") || "-"}</span>
            </div>
          </div>

          <div className="glass-card p-4 space-y-2">
            <div className="font-bold text-sm flex items-center gap-1.5 text-amber-400">
              <FileSearch className="h-4 w-4" />
              <span>Resume Statistics</span>
            </div>
            <div className="flex justify-between">
              <span>Latest ATS Score</span>
              <strong>{resume_stats?.latest_ats_score !== null && resume_stats?.latest_ats_score !== undefined ? `${resume_stats.latest_ats_score}/100` : "-"}</strong>
            </div>
            <div className="flex justify-between">
              <span>JD Compatibility</span>
              <strong>{resume_stats?.latest_jd_compatibility !== null && resume_stats?.latest_jd_compatibility !== undefined ? `${resume_stats.latest_jd_compatibility}%` : "-"}</strong>
            </div>
            <div className="pt-1 border-t border-slate-800">
              <span className="text-amber-300 font-semibold">Missing Skills: </span>
              <span>{(resume_stats?.missing_skills || []).slice(0, 4).join(", ") || "None"}</span>
            </div>
          </div>
        </div>

        {/* Charts */}
        <div className="grid gap-5 lg:grid-cols-2">
          <div className="glass-card p-5">
            <h2 className="text-sm font-bold mb-3">Interview Score Trend Over Time</h2>
            {score_trend.length === 0 ? (
              <p className="text-xs text-slate-400 py-14 text-center">
                Complete at least one interview session to visualize your score progression.
              </p>
            ) : (
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={score_trend}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="label" stroke="#94a3b8" fontSize={11} />
                    <YAxis domain={[0, 10]} stroke="#94a3b8" fontSize={11} />
                    <Tooltip contentStyle={{ backgroundColor: "#0f172a", borderColor: "#334155", borderRadius: 12 }} />
                    <Line type="monotone" dataKey="score" stroke="#6366f1" strokeWidth={3} dot={{ r: 4 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          <div className="glass-card p-5">
            <h2 className="text-sm font-bold mb-3">5-Criteria Evaluation Profile</h2>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={category_breakdown}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="metric" stroke="#94a3b8" fontSize={11} />
                  <YAxis domain={[0, 10]} stroke="#94a3b8" fontSize={11} />
                  <Tooltip contentStyle={{ backgroundColor: "#0f172a", borderColor: "#334155", borderRadius: 12 }} />
                  <Bar dataKey="score" fill="#10b981" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* Coding Topic Performance + Interview Topic Mastery */}
        {coding_stats?.by_topic?.length > 0 && (
          <div className="glass-card p-5">
            <h2 className="text-sm font-bold mb-3">Coding Performance by Topic</h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 text-xs">
              {coding_stats.by_topic.map((ct) => (
                <div key={ct.topic} className="rounded-xl border border-slate-800 p-3">
                  <div className="font-semibold">{ct.topic}</div>
                  <div className="mt-1 text-slate-400">
                    Accuracy: <strong className="text-cyan-400">{ct.accuracy_percent}%</strong> ({ct.accepted}/{ct.attempts})
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Achievement Badges */}
        <div className="glass-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold">Achievement Badges & Milestones</h2>
            <span className="text-xs text-slate-400">
              {gamification.unlocked_count} of {gamification.total_badges} unlocked
            </span>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {gamification.achievements.map((b) => (
              <div
                key={b.badge_code}
                className={`rounded-2xl border p-4 transition ${
                  b.unlocked
                    ? "border-indigo-500/40 bg-indigo-500/10"
                    : "border-slate-800 bg-slate-900/40 opacity-60"
                }`}
              >
                <div className="flex items-center justify-between">
                  {b.unlocked ? (
                    <Award className="h-5 w-5 text-amber-400" />
                  ) : (
                    <Lock className="h-5 w-5 text-slate-500" />
                  )}
                  <span className="text-xs font-bold text-indigo-400">+{b.xp_reward} XP</span>
                </div>
                <div className="mt-2.5 text-sm font-bold">{b.title}</div>
                <p className="mt-1 text-xs text-slate-400">{b.description}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </Layout>
  );
}
