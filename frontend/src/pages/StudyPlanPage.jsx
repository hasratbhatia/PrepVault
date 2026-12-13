import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Clock3,
  Code2,
  Loader2,
  Play,
} from "lucide-react";
import { apiClient, getApiErrorMessage } from "../api/client";
import Layout from "../components/Layout";
import { ErrorBanner, LoadingState } from "../components/UIPrimitives";
import { useToast } from "../context/ToastContext";

const STATUS_STYLES = {
  "Not Started": "border-slate-700 bg-slate-800/70 text-slate-300",
  "In Progress": "border-cyan-500/40 bg-cyan-500/15 text-cyan-300",
  "Pending Assessment": "border-indigo-500/40 bg-indigo-500/15 text-indigo-300",
  "Completed": "border-emerald-500/40 bg-emerald-500/15 text-emerald-400",
  "Weak Topic": "border-amber-500/40 bg-amber-500/15 text-amber-300",
};

export default function StudyPlanPage() {
  const { addToast } = useToast();

  const [roadmap, setRoadmap] = useState(null);
  const [selectedDomain, setSelectedDomain] = useState("");
  const [activeTopic, setActiveTopic] = useState(null);
  const [assessment, setAssessment] = useState(null);
  const [answers, setAnswers] = useState({});
  const [assessmentResult, setAssessmentResult] = useState(null);

  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState(false);
  const [error, setError] = useState("");

  const loadRoadmap = async (domain = selectedDomain) => {
    setLoading(true);
    setError("");
    try {
      const params = domain ? { domain } : {};
      const { data } = await apiClient.get("/learning/roadmap", { params });
      setRoadmap(data);
      if (!domain && data.domains?.length > 0) {
        setSelectedDomain(data.domains[0]);
      }
    } catch (err) {
      setError(getApiErrorMessage(err, "Failed to load learning roadmap"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRoadmap("");
  }, []);

  const handleDomainSelect = async (domain) => {
    setSelectedDomain(domain);
    setActiveTopic(null);
    setAssessment(null);
    setAssessmentResult(null);
    await loadRoadmap(domain);
  };

  const handleOpenTopicForStudy = async (topicId) => {
    setBusyAction(true);
    setAssessment(null);
    setAssessmentResult(null);
    try {
      const { data } = await apiClient.post(`/learning/topics/${topicId}/study`);
      setActiveTopic({ ...data.topic, status: data.progress.status });
      await loadRoadmap(selectedDomain);
    } catch (err) {
      addToast(getApiErrorMessage(err, "Could not open topic"), "error");
    } finally {
      setBusyAction(false);
    }
  };

  const handleCompleteStudyAndStartAssessment = async () => {
    if (!activeTopic) return;
    setBusyAction(true);
    setAssessmentResult(null);
    setAnswers({});
    try {
      const { data } = await apiClient.post(
        `/learning/topics/${activeTopic.topic_id}/complete-study`
      );
      setAssessment(data.assessment);
      setActiveTopic((prev) => ({ ...prev, status: data.progress.status }));
      await loadRoadmap(selectedDomain);
      addToast("Topic study complete! Assessment initiated (70% passing score).", "info");
    } catch (err) {
      addToast(getApiErrorMessage(err, "Could not start assessment"), "error");
    } finally {
      setBusyAction(false);
    }
  };

  const handleSubmitAssessment = async (e) => {
    e.preventDefault();
    if (!assessment) return;
    setBusyAction(true);
    try {
      const formatted = assessment.questions.map((q) => ({
        question_id: q.question_id,
        answer_text: answers[q.question_id] || "",
      }));
      const { data } = await apiClient.post(
        `/learning/assessments/${assessment.id}/submit`,
        { answers: formatted }
      );
      setAssessmentResult(data);
      setActiveTopic((prev) => (prev ? { ...prev, status: data.progress.status } : prev));
      await loadRoadmap(selectedDomain);
      addToast(
        data.passed
          ? `Passed with ${data.assessment.score_percent}%! Topic marked Completed.`
          : `Scored ${data.assessment.score_percent}% (<70%). Topic moved to Weak Topics for review.`,
        data.passed ? "success" : "info"
      );
    } catch (err) {
      addToast(getApiErrorMessage(err, "Failed to grade assessment"), "error");
    } finally {
      setBusyAction(false);
    }
  };

  if (loading && !roadmap) {
    return (
      <Layout title="Topic-Based Learning & Progress">
        <LoadingState label="Loading domains and automatic progress tracker..." />
      </Layout>
    );
  }

  const summary = roadmap?.summary || {};
  const visibleTopics = (roadmap?.topics || []).filter(
    (t) => !selectedDomain || t.domain === selectedDomain
  );

  return (
    <Layout
      title="Topic-Based Learning & Automatic Progress"
      subtitle="Study topics -> pass automatic assessments (>=70%) -> earn verified green-tick mastery"
    >
      <div className="space-y-6">
        {error && <ErrorBanner message={error} onRetry={() => loadRoadmap(selectedDomain)} />}

        {/* Automatic Progress Overview (Zero Time Tracking) */}
        <div className="glass-card p-5 space-y-4 border-indigo-500/20">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold">Automatic Topic Progress Tracker</h2>
              <p className="text-xs text-slate-400">
                Statuses update automatically from study activity and passed assessments (manual completion is disabled).
              </p>
            </div>
            <div className="text-right">
              <div className="text-2xl font-extrabold text-emerald-400">
                {summary.topic_mastery_percent ?? 0}%
              </div>
              <div className="text-[11px] text-slate-400">Overall Topic Mastery</div>
            </div>
          </div>

          <div className="h-2.5 w-full rounded-full bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-indigo-500 to-emerald-400 transition-all duration-500"
              style={{ width: `${summary.topic_mastery_percent ?? 0}%` }}
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5 text-center text-xs">
            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-2.5">
              <div className="text-lg font-bold">{summary.total_topics_available ?? 0}</div>
              <div className="text-[11px] text-slate-400">Total Topics</div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-2.5">
              <div className="text-lg font-bold text-slate-300">{summary.not_started_count ?? 0}</div>
              <div className="text-[11px] text-slate-400">Not Started</div>
            </div>
            <div className="rounded-xl border border-cyan-500/20 bg-cyan-500/5 p-2.5">
              <div className="text-lg font-bold text-cyan-300">{summary.in_progress_count ?? 0}</div>
              <div className="text-[11px] text-slate-400">In Progress</div>
            </div>
            <div className="rounded-xl border border-indigo-500/20 bg-indigo-500/5 p-2.5">
              <div className="text-lg font-bold text-indigo-300">{summary.pending_assessment_count ?? 0}</div>
              <div className="text-[11px] text-slate-400">Pending Quiz</div>
            </div>
            <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-2.5">
              <div className="text-lg font-bold text-emerald-400">{summary.completed_count ?? 0}</div>
              <div className="text-[11px] text-slate-400">Completed</div>
            </div>
            <Link
              to="/weak-topics"
              className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-2.5 hover:border-amber-400"
            >
              <div className="text-lg font-bold text-amber-300">{summary.weak_topics_count ?? 0}</div>
              <div className="text-[11px] text-amber-200 underline">Weak Topics</div>
            </Link>
          </div>
        </div>

        {/* Step 1: Select Domain */}
        <div className="space-y-2">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Step 1: Select Technical Domain
          </div>
          <div className="flex flex-wrap gap-2">
            {(roadmap?.domains || []).map((dom) => (
              <button
                key={dom}
                onClick={() => handleDomainSelect(dom)}
                className={`rounded-xl px-4 py-2 text-xs font-semibold transition ${
                  selectedDomain === dom
                    ? "bg-indigo-600 text-white shadow"
                    : "border border-slate-800 bg-slate-900/60 text-slate-300 hover:border-slate-700"
                }`}
              >
                {dom}
              </button>
            ))}
          </div>
        </div>

        {/* Step 2: Topics Roadmap + Step 3/4/5 Study & Assessment Workspace */}
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Topics List */}
          <div className="lg:col-span-5 space-y-3">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Step 2: {selectedDomain} Topics
            </div>
            {visibleTopics.map((t) => {
              const isSelected = activeTopic?.topic_id === t.topic_id;
              return (
                <button
                  key={t.topic_id}
                  onClick={() => handleOpenTopicForStudy(t.topic_id)}
                  className={`w-full glass-card p-4 text-left transition ${
                    isSelected ? "border-indigo-500 bg-indigo-500/10" : "hover:border-slate-700"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {t.status === "Completed" ? (
                        <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0" />
                      ) : t.status === "Weak Topic" ? (
                        <AlertTriangle className="h-5 w-5 text-amber-400 shrink-0" />
                      ) : t.status === "Pending Assessment" ? (
                        <Clock3 className="h-5 w-5 text-indigo-400 shrink-0" />
                      ) : (
                        <BookOpen className="h-4 w-4 text-slate-400 shrink-0" />
                      )}
                      <span className="text-sm font-bold">{t.title}</span>
                    </div>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold shrink-0 ${
                        STATUS_STYLES[t.status] || STATUS_STYLES["Not Started"]
                      }`}
                    >
                      {t.status}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-slate-400">{t.summary}</p>
                  {t.last_score_percent !== null && (
                    <div className="mt-2 text-[11px] text-slate-300">
                      Last Assessment: <strong>{t.last_score_percent}%</strong> (Best: {t.best_score_percent}%)
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          {/* Right: Topic Study Material OR Assessment */}
          <div className="lg:col-span-7">
            {!activeTopic ? (
              <div className="glass-card p-10 text-center space-y-3">
                <BookOpen className="h-8 w-8 text-indigo-400 mx-auto" />
                <h3 className="text-base font-bold">Select a Topic to Begin Studying</h3>
                <p className="text-xs text-slate-400 max-w-md mx-auto">
                  Opening a topic sets its status to <strong>In Progress</strong>. Completing the study guide automatically launches its topic assessment (70% pass required for the green tick).
                </p>
              </div>
            ) : assessment && !assessmentResult ? (
              <form onSubmit={handleSubmitAssessment} className="glass-card p-6 space-y-5 border-indigo-500/30">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-xs font-semibold uppercase text-indigo-400">
                      Topic Assessment • Passing Score: {assessment.passing_score_percent}%
                    </span>
                    <h3 className="text-lg font-bold">{activeTopic.title}</h3>
                  </div>
                  <ClipboardCheck className="h-6 w-6 text-indigo-400" />
                </div>

                {assessment.questions.map((q, idx) => (
                  <div key={q.question_id} className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 space-y-2.5">
                    <div className="text-xs font-semibold text-white">
                      {idx + 1}. {q.prompt}
                    </div>
                    {q.question_type === "mcq" && q.options ? (
                      <div className="space-y-1.5">
                        {q.options.map((opt) => (
                          <label
                            key={opt}
                            className={`flex items-start gap-2.5 rounded-lg border p-2.5 text-xs cursor-pointer ${
                              answers[q.question_id] === opt
                                ? "border-indigo-500 bg-indigo-500/15"
                                : "border-slate-800 hover:border-slate-700"
                            }`}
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
                        placeholder="Write your clear technical explanation..."
                        className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-xs text-white"
                      />
                    )}
                  </div>
                ))}

                <div className="flex justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setAssessment(null)}
                    className="rounded-xl border border-slate-700 px-4 py-2 text-xs font-semibold"
                  >
                    Back to Study Notes
                  </button>
                  <button
                    type="submit"
                    disabled={busyAction}
                    className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-60"
                  >
                    {busyAction && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    <span>Submit Topic Assessment</span>
                  </button>
                </div>
              </form>
            ) : assessmentResult ? (
              <div className="glass-card p-6 space-y-4 border-emerald-500/20">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs font-semibold uppercase text-slate-400">Assessment Outcome</div>
                    <h3 className="text-xl font-extrabold flex items-center gap-2">
                      {assessmentResult.passed ? (
                        <>
                          <CheckCircle2 className="h-6 w-6 text-emerald-400" />
                          <span className="text-emerald-400">
                            Passed ({assessmentResult.assessment.score_percent}%) - Completed!
                          </span>
                        </>
                      ) : (
                        <>
                          <AlertTriangle className="h-6 w-6 text-amber-400" />
                          <span className="text-amber-300">
                            Scored {assessmentResult.assessment.score_percent}% - Moved to Weak Topics
                          </span>
                        </>
                      )}
                    </h3>
                  </div>
                </div>

                <div className="space-y-3">
                  {assessmentResult.assessment.results?.map((r, i) => (
                    <div
                      key={r.question_id}
                      className={`rounded-xl border p-3.5 text-xs space-y-1 ${
                        r.is_correct ? "border-emerald-500/30 bg-emerald-500/5" : "border-rose-500/30 bg-rose-500/5"
                      }`}
                    >
                      <div className="font-semibold">
                        Q{i + 1}: {r.prompt} ({r.score}/10)
                      </div>
                      <div className="text-slate-300">{r.feedback}</div>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap gap-3 justify-end">
                  {!assessmentResult.passed && (
                    <Link
                      to="/weak-topics"
                      className="rounded-xl border border-amber-500/40 bg-amber-500/15 px-4 py-2 text-xs font-semibold text-amber-300"
                    >
                      Review in Weak Topics
                    </Link>
                  )}
                  <button
                    onClick={() => {
                      setAssessmentResult(null);
                      setAssessment(null);
                    }}
                    className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white"
                  >
                    Return to Study Notes
                  </button>
                </div>
              </div>
            ) : (
              <div className="glass-card p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-xs font-semibold uppercase text-indigo-400">
                      Step 3: Study Material • {activeTopic.domain}
                    </span>
                    <h3 className="text-lg font-bold">{activeTopic.title}</h3>
                  </div>
                  <span
                    className={`rounded-full border px-3 py-1 text-xs font-bold ${
                      STATUS_STYLES[activeTopic.status] || STATUS_STYLES["In Progress"]
                    }`}
                  >
                    {activeTopic.status}
                  </span>
                </div>

                <p className="text-sm text-slate-300 leading-relaxed">{activeTopic.summary}</p>

                <div>
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
                    Core Concepts & Explanations
                  </h4>
                  <ul className="space-y-2">
                    {activeTopic.key_concepts?.map((kc, i) => (
                      <li key={i} className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-xs text-slate-200">
                        {kc}
                      </li>
                    ))}
                  </ul>
                </div>

                {activeTopic.code_example && (
                  <div>
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2 flex items-center gap-1.5">
                      <Code2 className="h-3.5 w-3.5 text-cyan-400" />
                      <span>Worked Example</span>
                    </h4>
                    <pre className="rounded-xl border border-slate-800 bg-slate-950 p-3.5 text-xs font-mono text-cyan-200 overflow-x-auto">
                      {activeTopic.code_example}
                    </pre>
                  </div>
                )}

                <div>
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
                    Practical Exercises
                  </h4>
                  <ul className="list-disc list-inside space-y-1 text-xs text-slate-300">
                    {activeTopic.practical_exercises?.map((ex, i) => (
                      <li key={i}>{ex}</li>
                    ))}
                  </ul>
                </div>

                <div className="pt-2 border-t border-slate-800 flex items-center justify-between gap-3">
                  <span className="text-xs text-slate-400 flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4 text-indigo-400" />
                    Passing the assessment (&ge;70%) automatically marks this topic Completed.
                  </span>
                  <button
                    onClick={handleCompleteStudyAndStartAssessment}
                    disabled={busyAction}
                    className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-60"
                  >
                    {busyAction ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
                    <span>Complete Study & Start Assessment</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </Layout>
  );
}
