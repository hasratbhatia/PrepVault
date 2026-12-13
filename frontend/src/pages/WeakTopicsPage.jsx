import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { apiClient, getApiErrorMessage } from "../api/client";
import Layout from "../components/Layout";
import { EmptyState, ErrorBanner, LoadingState } from "../components/UIPrimitives";
import { useToast } from "../context/ToastContext";

export default function WeakTopicsPage() {
  const { addToast } = useToast();

  const [data, setData] = useState(null);
  const [retestingTopic, setRetestingTopic] = useState(null);
  const [assessment, setAssessment] = useState(null);
  const [answers, setAnswers] = useState({});
  const [retestResult, setRetestResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const loadWeakTopics = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await apiClient.get("/learning/weak-topics");
      setData(res.data);
    } catch (err) {
      setError(getApiErrorMessage(err, "Failed to load weak topics"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadWeakTopics();
  }, []);

  const handleStartRetest = async (weakTopic) => {
    setBusy(true);
    setRetestResult(null);
    setAnswers({});
    try {
      const { data: res } = await apiClient.post(
        `/learning/topics/${weakTopic.topic_id}/retest`
      );
      setRetestingTopic(weakTopic);
      setAssessment(res.assessment);
    } catch (err) {
      addToast(getApiErrorMessage(err, "Could not initiate retest"), "error");
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitRetest = async (e) => {
    e.preventDefault();
    if (!assessment) return;
    setBusy(true);
    try {
      const formatted = assessment.questions.map((q) => ({
        question_id: q.question_id,
        answer_text: answers[q.question_id] || "",
      }));
      const { data: res } = await apiClient.post(
        `/learning/assessments/${assessment.id}/submit`,
        { answers: formatted }
      );
      setRetestResult(res);
      setAssessment(null);
      await loadWeakTopics();
      addToast(
        res.passed
          ? `Passed retest (${res.assessment.score_percent}%)! Removed from Weak Topics & marked Completed.`
          : `Scored ${res.assessment.score_percent}% (<70%). Review the explanations and try again.`,
        res.passed ? "success" : "info"
      );
    } catch (err) {
      addToast(getApiErrorMessage(err, "Retest submission failed"), "error");
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <Layout title="Weak Topics & Remediation">
        <LoadingState label="Analyzing assessment history and weak areas..." />
      </Layout>
    );
  }

  const weakTopics = data?.weak_topics || [];
  const interviewWeak = data?.interview_weak_areas || [];

  return (
    <Layout
      title="Weak Topics & Improvement Center"
      subtitle="Review incorrect explanations, study recommended material, and pass retests (>=70%) to clear weak flags"
    >
      <div className="space-y-6">
        {error && <ErrorBanner message={error} onRetry={loadWeakTopics} />}

        {retestResult && (
          <div className="glass-card p-5 border-emerald-500/30 space-y-2">
            <div className="flex items-center gap-2 font-bold text-sm">
              {retestResult.passed ? (
                <>
                  <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                  <span className="text-emerald-400">
                    Retest Passed ({retestResult.assessment.score_percent}%) - Topic promoted to Completed!
                  </span>
                </>
              ) : (
                <>
                  <AlertTriangle className="h-5 w-5 text-amber-400" />
                  <span className="text-amber-300">
                    Retest Score: {retestResult.assessment.score_percent}% (Need {retestResult.passing_score_percent}% to pass)
                  </span>
                </>
              )}
            </div>
          </div>
        )}

        {/* Active Retest Runner */}
        {assessment && retestingTopic && (
          <form onSubmit={handleSubmitRetest} className="glass-card p-6 space-y-4 border-amber-500/30">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-xs font-semibold uppercase text-amber-400">
                  Weak Topic Retest • Passing Threshold: {assessment.passing_score_percent}%
                </span>
                <h2 className="text-lg font-bold">{retestingTopic.topic_title}</h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  setAssessment(null);
                  setRetestingTopic(null);
                }}
                className="text-xs text-slate-400 hover:text-white"
              >
                Cancel
              </button>
            </div>

            {assessment.questions.map((q, idx) => (
              <div key={q.question_id} className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 space-y-2">
                <div className="text-xs font-semibold">
                  {idx + 1}. {q.prompt}
                </div>
                {q.question_type === "mcq" && q.options ? (
                  <div className="space-y-1.5">
                    {q.options.map((opt) => (
                      <label
                        key={opt}
                        className="flex items-start gap-2 rounded-lg border border-slate-800 p-2 text-xs cursor-pointer"
                      >
                        <input
                          type="radio"
                          name={q.question_id}
                          checked={answers[q.question_id] === opt}
                          onChange={() =>
                            setAnswers((prev) => ({ ...prev, [q.question_id]: opt }))
                          }
                        />
                        <span>{opt}</span>
                      </label>
                    ))}
                  </div>
                ) : (
                  <textarea
                    rows={3}
                    required
                    value={answers[q.question_id] || ""}
                    onChange={(e) =>
                      setAnswers((prev) => ({ ...prev, [q.question_id]: e.target.value }))
                    }
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-xs text-white"
                  />
                )}
              </div>
            ))}

            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-emerald-500"
            >
              {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>Submit Retest</span>
            </button>
          </form>
        )}

        {/* Weak Topics List */}
        {weakTopics.length === 0 ? (
          <EmptyState
            icon={CheckCircle2}
            title="No Assessment Weak Topics Flagged"
            description="Great job! Either all attempted topics passed >=70%, or you haven't failed any topic assessments yet."
            action={
              <Link
                to="/study-plan"
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white"
              >
                <BookOpen className="h-4 w-4" />
                <span>Explore Topic Learning</span>
              </Link>
            }
          />
        ) : (
          <div className="space-y-4">
            {weakTopics.map((wt) => (
              <div key={wt.topic_id} className="glass-card p-6 border-amber-500/30 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-bold text-amber-300">
                      {wt.domain} • Previous Score: {wt.last_score_percent}%
                    </span>
                    <h3 className="mt-2 text-lg font-bold">{wt.topic_title}</h3>
                    <p className="mt-1 text-xs text-slate-400">{wt.recommended_material}</p>
                  </div>
                  <div className="flex gap-2">
                    <Link
                      to="/study-plan"
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 px-3.5 py-2 text-xs font-semibold hover:bg-slate-800"
                    >
                      <BookOpen className="h-3.5 w-3.5" />
                      <span>Study Again</span>
                    </Link>
                    <button
                      onClick={() => handleStartRetest(wt)}
                      disabled={busy}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-500"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      <span>Retake Assessment</span>
                    </button>
                  </div>
                </div>

                {wt.last_incorrect_explanations?.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-rose-300">
                      Explanations for Incorrect Answers
                    </div>
                    {wt.last_incorrect_explanations.map((ex, i) => (
                      <div key={i} className="rounded-xl border border-rose-500/20 bg-rose-500/5 p-3 text-xs space-y-1">
                        <div className="font-semibold text-white">{ex.question}</div>
                        <div className="text-slate-400">Your Answer: {ex.your_answer}</div>
                        <div className="text-emerald-300">{ex.explanation}</div>
                      </div>
                    ))}
                  </div>
                )}

                {wt.extra_practice_questions?.length > 0 && (
                  <div>
                    <div className="text-xs font-semibold text-indigo-300 mb-1.5">
                      Additional Practice Questions
                    </div>
                    <ul className="list-disc list-inside space-y-1 text-xs text-slate-300">
                      {wt.extra_practice_questions.map((pq, i) => (
                        <li key={i}>{pq}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Interview-based weak areas */}
        {interviewWeak.length > 0 && (
          <div className="glass-card p-5 space-y-3">
            <h2 className="text-sm font-bold">Interview Performance Weak Areas</h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {interviewWeak.map((iw) => (
                <div key={iw.topic} className="rounded-xl border border-slate-800 p-3 text-xs">
                  <div className="font-semibold">{iw.topic}</div>
                  <div className="text-slate-400 mt-1">
                    Avg Interview Score: <strong className="text-amber-300">{iw.average_score}/10</strong> ({iw.attempts_count} attempts)
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
}
