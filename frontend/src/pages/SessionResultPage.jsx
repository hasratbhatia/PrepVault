import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ArrowRight, CheckCircle2, Trophy } from "lucide-react";
import { apiClient, getApiErrorMessage } from "../api/client";
import Layout from "../components/Layout";
import { ErrorBanner, LoadingState } from "../components/UIPrimitives";
import { getDashboardPath, useAuth } from "../context/AuthContext";

export default function SessionResultPage() {
  const { sessionId } = useParams();
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    apiClient
      .get(`/interviews/${sessionId}`)
      .then((res) => setData(res.data))
      .catch((err) => setError(getApiErrorMessage(err, "Failed to load session report")))
      .finally(() => setLoading(false));
  }, [sessionId]);

  if (loading) {
    return (
      <Layout title="Session Report">
        <LoadingState label="Compiling interview evaluation report..." />
      </Layout>
    );
  }

  if (error) {
    return (
      <Layout title="Session Report">
        <ErrorBanner message={error} />
      </Layout>
    );
  }

  const { session, items, readiness } = data;
  const catScores = session.category_scores || {};
  const chartData = Object.entries(catScores).map(([key, val]) => ({
    name: key.charAt(0).toUpperCase() + key.slice(1),
    score: val,
  }));

  return (
    <Layout
      title="Interview Session Report"
      subtitle={`${session.mode?.replace("_", " ").toUpperCase()} • Role: ${session.job_role}`}
    >
      <div className="space-y-6">
        <div className="grid gap-5 lg:grid-cols-3">
          <div className="glass-card p-6 space-y-3 border-emerald-500/20">
            <div className="flex items-center gap-2 text-emerald-400 text-xs font-semibold uppercase">
              <Trophy className="h-4 w-4" />
              <span>Overall Session Score</span>
            </div>
            <div className="text-4xl font-extrabold">
              {session.overall_score ?? 0} <span className="text-lg text-slate-400">/ 10</span>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">{session.summary_feedback}</p>
            <div className="pt-2 text-xs text-slate-400">
              Updated Platform Readiness: <span className="font-bold text-white">{readiness.readiness_score}/100</span>
            </div>
          </div>

          <div className="glass-card p-5 lg:col-span-2">
            <h2 className="text-sm font-bold mb-3">5-Criteria Breakdown</h2>
            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="name" stroke="#94a3b8" fontSize={12} />
                  <YAxis domain={[0, 10]} stroke="#94a3b8" fontSize={12} />
                  <Tooltip
                    contentStyle={{ backgroundColor: "#0f172a", borderColor: "#334155", borderRadius: 12 }}
                  />
                  <Bar dataKey="score" fill="#6366f1" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* Per-question detailed feedback */}
        <div className="space-y-4">
          <h2 className="text-base font-bold">Question-by-Question Review</h2>
          {items.map((item, idx) => (
            <div key={item.question.id} className="glass-card p-5 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="text-xs font-semibold text-indigo-400">
                    Q{idx + 1} • {item.question.topic} {item.question.is_follow_up ? "(Follow-up)" : ""}
                  </span>
                  <h3 className="mt-1 text-sm font-semibold">{item.question.question_text}</h3>
                </div>
                {item.evaluation && (
                  <span className="rounded-lg bg-emerald-500/15 px-2.5 py-1 text-xs font-bold text-emerald-400 shrink-0">
                    {item.evaluation.overall_score}/10
                  </span>
                )}
              </div>

              {item.answer && (
                <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-xs text-slate-300">
                  <span className="font-semibold text-slate-400">Your Answer: </span>
                  {item.answer.answer_text}
                </div>
              )}

              {item.evaluation && (
                <div className="rounded-xl border border-indigo-500/20 bg-indigo-500/5 p-3 text-xs text-slate-300">
                  <span className="font-semibold text-indigo-300">Model / Improved Answer: </span>
                  {item.evaluation.improved_answer}
                </div>
              )}
            </div>
          ))}
        </div>

        <div className="flex flex-wrap gap-3 justify-end">
          <Link
            to="/study-plan"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-700 px-4 py-2.5 text-sm font-semibold hover:bg-slate-800"
          >
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            <span>View Updated Study Plan</span>
          </Link>
          <Link
            to={getDashboardPath(user?.role)}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500"
          >
            <span>Back to Dashboard</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </Layout>
  );
}
