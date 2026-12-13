import { useEffect, useState } from "react";
import Editor from "@monaco-editor/react";
import {
  CheckCircle2,
  Code2,
  History,
  Lightbulb,
  Loader2,
  Play,
  PlusCircle,
  Send,
  Terminal,
  XCircle,
} from "lucide-react";
import { apiClient, getApiErrorMessage } from "../api/client";
import Layout from "../components/Layout";
import { ErrorBanner, LoadingState } from "../components/UIPrimitives";
import { useTheme } from "../context/ThemeContext";
import { useToast } from "../context/ToastContext";

const LANG_OPTIONS = [
  { id: "python", label: "Python 3", monaco: "python" },
  { id: "javascript", label: "JavaScript (Node)", monaco: "javascript" },
  { id: "java", label: "Java", monaco: "java" },
  { id: "c", label: "C (GCC)", monaco: "c" },
  { id: "cpp", label: "C++", monaco: "cpp" },
];

const BLANK_TEMPLATES = {
  python: "# Write your Python solution here\n",
  javascript: "// Write your JavaScript solution here\n",
  java: "import java.util.*;\n\npublic class Main {\n    public static void main(String[] args) {\n        // Write your Java solution here\n    }\n}\n",
  c: "#include <stdio.h>\n\nint main() {\n    // Write your C solution here\n    return 0;\n}\n",
  cpp: "#include <iostream>\nusing namespace std;\n\nint main() {\n    // Write your C++ solution here\n    return 0;\n}\n",
};

export default function CodingPracticePage() {
  const { theme } = useTheme();
  const { addToast } = useToast();

  // Setup state
  const [catalog, setCatalog] = useState({ domains: [], topics: [], difficulties: ["beginner", "intermediate", "advanced"] });
  const [domain, setDomain] = useState("Python");
  const [topic, setTopic] = useState("Arrays");
  const [difficulty, setDifficulty] = useState("beginner");
  const [questionCount, setQuestionCount] = useState(3);
  const [codingSession, setCodingSession] = useState(null);
  const [adaptiveNote, setAdaptiveNote] = useState("");
  const [generatingSession, setGeneratingSession] = useState(false);

  // Active workspace state
  const [problems, setProblems] = useState([]);
  const [selectedProblem, setSelectedProblem] = useState(null);
  const [language, setLanguage] = useState("python");
  const [sourceCode, setSourceCode] = useState("");
  const [executionResult, setExecutionResult] = useState(null);
  const [solutionData, setSolutionData] = useState(null);
  const [submissions, setSubmissions] = useState([]);
  const [codingStats, setCodingStats] = useState(null);
  const [activeTab, setActiveTab] = useState("problem");
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");

  const loadStatsAndBank = async () => {
    setLoading(true);
    setError("");
    try {
      const [catRes, probRes, statsRes] = await Promise.all([
        apiClient.get("/coding/catalog"),
        apiClient.get("/coding/problems"),
        apiClient.get("/coding/stats"),
      ]);
      setCatalog(catRes.data);
      setCodingStats(statsRes.data);
      const list = probRes.data.problems || [];
      setProblems(list);
      if (list[0]) {
        selectProblem(list[0], language);
      }
    } catch (err) {
      setError(getApiErrorMessage(err, "Failed to load coding problems"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStatsAndBank();
  }, []);

  const loadSubmissions = async (problemId) => {
    if (!problemId) return;
    try {
      const { data } = await apiClient.get("/coding/submissions", {
        params: { problem_id: problemId },
      });
      setSubmissions(data.submissions || []);
    } catch {
      // Ignore history error
    }
  };

  const selectProblem = (prob, lang = language) => {
    setSelectedProblem(prob);
    setSourceCode(BLANK_TEMPLATES[lang] || "// Write your solution here\n");
    setExecutionResult(null);
    setSolutionData(null);
    setActiveTab("problem");
    loadSubmissions(prob.id);
  };

  const handleLanguageChange = (nextLang) => {
    setLanguage(nextLang);
    if (selectedProblem) {
      setSourceCode(BLANK_TEMPLATES[nextLang] || "// Write your solution here\n");
    }
  };

  const handleStartPersonalizedSet = async (e) => {
    e.preventDefault();
    setGeneratingSession(true);
    try {
      const { data } = await apiClient.post("/coding/session/start", {
        domain,
        topic,
        difficulty,
        question_count: Number(questionCount),
        language,
      });
      setCodingSession(data.session);
      setAdaptiveNote(data.adaptive_note || "");
      setProblems(data.problems || []);
      if (data.problems?.[0]) {
        selectProblem(data.problems[0], language);
      }
      addToast(`Generated ${data.problems.length} fresh ${domain} (${topic}) problems!`, "success");
    } catch (err) {
      addToast(getApiErrorMessage(err, "Failed to generate personalized coding set"), "error");
    } finally {
      setGeneratingSession(false);
    }
  };

  const handleGenerateNextSet = async () => {
    if (!codingSession) return;
    setGeneratingSession(true);
    try {
      const { data } = await apiClient.post(`/coding/session/${codingSession.id}/next-set`);
      setCodingSession(data.session);
      setAdaptiveNote(data.adaptive_note || "");
      const newProbs = data.problems || [];
      setProblems((prev) => [...prev, ...newProbs]);
      if (newProbs[0]) {
        selectProblem(newProbs[0], language);
      }
      addToast(`Added ${newProbs.length} new non-repeating problems to your session!`, "success");
    } catch (err) {
      addToast(getApiErrorMessage(err, "Could not generate next set"), "error");
    } finally {
      setGeneratingSession(false);
    }
  };

  const handleRevealSolution = async () => {
    if (!selectedProblem) return;
    try {
      const { data } = await apiClient.get(`/coding/problems/${selectedProblem.id}/solution`);
      setSolutionData(data);
      setActiveTab("solution");
    } catch (err) {
      addToast(getApiErrorMessage(err, "Solution unavailable"), "error");
    }
  };

  const runCode = async (submitAll) => {
    if (!selectedProblem) return;
    setRunning(true);
    setExecutionResult(null);
    try {
      const { data } = await apiClient.post("/coding/execute", {
        problem_id: selectedProblem.id,
        language,
        source_code: sourceCode,
        run_hidden_tests: submitAll,
        coding_session_id: codingSession?.id || null,
      });
      setExecutionResult(data.submission);
      if (submitAll) {
        loadSubmissions(selectedProblem.id);
        const statsRes = await apiClient.get("/coding/stats");
        setCodingStats(statsRes.data);
        addToast(
          data.submission.status === "accepted"
            ? "Accepted! All sample & hidden tests passed."
            : `Submission status: ${data.submission.status}`,
          data.submission.status === "accepted" ? "success" : "info"
        );
      }
    } catch (err) {
      const msg = getApiErrorMessage(err, "Sandbox execution failed");
      addToast(msg, "error");
      setExecutionResult({
        status: "sandbox_error",
        stderr: msg,
        passed_test_cases: 0,
        total_test_cases: 0,
        test_results: [],
      });
    } finally {
      setRunning(false);
    }
  };

  const monacoLang = LANG_OPTIONS.find((l) => l.id === language)?.monaco || "python";

  return (
    <Layout
      title="Coding Practice"
      subtitle="Choose domain, topic, difficulty, and question count to generate practice problems"
    >
      <div className="space-y-5">
        {error && <ErrorBanner message={error} onRetry={loadStatsAndBank} />}

        {/* Personalized Session Configurator + Coding Stats */}
        <form onSubmit={handleStartPersonalizedSet} className="glass-card p-5 space-y-4 border-indigo-500/20">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold flex items-center gap-2">
              <Code2 className="h-4 w-4 text-indigo-400" />
              <span>Practice Problem Generator</span>
            </h2>
            {codingStats && (
              <div className="flex flex-wrap gap-3 text-xs text-slate-300">
                <span>Attempted: <strong>{codingStats.total_attempted_questions}</strong></span>
                <span>Solved: <strong className="text-emerald-400">{codingStats.solved_questions}</strong></span>
                <span>Accuracy: <strong className="text-cyan-400">{codingStats.accuracy_percent}%</strong></span>
              </div>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div>
              <label className="text-[11px] font-semibold text-slate-400">1. Programming Domain</label>
              <select
                value={domain}
                onChange={(e) => setDomain(e.target.value)}
                required
                className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
              >
                {[...new Set([domain, ...(catalog.domains || [])].filter(Boolean))].map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-[11px] font-semibold text-slate-400">2. Topic</label>
              <select
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                required
                className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
              >
                {[...new Set([topic, ...(catalog.topics || [])].filter(Boolean))].map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-[11px] font-semibold text-slate-400">3. Difficulty Level</label>
              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
              >
                <option value="beginner">Beginner</option>
                <option value="intermediate">Intermediate</option>
                <option value="advanced">Advanced</option>
              </select>
            </div>

            <div>
              <label className="text-[11px] font-semibold text-slate-400">4. Number of Questions</label>
              <input
                type="number"
                min={1}
                max={20}
                value={questionCount}
                onChange={(e) => setQuestionCount(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
              />
            </div>

            <div className="flex items-end">
              <button
                type="submit"
                disabled={generatingSession}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-60"
              >
                {generatingSession ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <PlusCircle className="h-3.5 w-3.5" />}
                <span>Generate Set</span>
              </button>
            </div>
          </div>

          {adaptiveNote && (
            <div className="text-[11px] text-cyan-300">
              Difficulty Update: {adaptiveNote}
            </div>
          )}
        </form>

        <div className="grid gap-5 lg:grid-cols-12">
          {/* Left: Problem Queue + Details */}
          <div className="lg:col-span-4 space-y-4">
            <div className="glass-card p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold flex items-center gap-2">
                  <Code2 className="h-4 w-4 text-indigo-400" />
                  <span>{codingSession ? `Session Queue (${problems.length})` : `All Problems (${problems.length})`}</span>
                </h2>
                {codingSession && (
                  <button
                    type="button"
                    onClick={handleGenerateNextSet}
                    disabled={generatingSession}
                    className="inline-flex items-center gap-1 rounded-lg border border-indigo-500/40 bg-indigo-500/15 px-2.5 py-1 text-[11px] font-semibold text-indigo-300 hover:bg-indigo-500/25"
                  >
                    <PlusCircle className="h-3.5 w-3.5" />
                    <span>Next Set</span>
                  </button>
                )}
              </div>

              {loading ? (
                <LoadingState label="Loading problems..." />
              ) : (
                <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
                  {problems.map((p, idx) => {
                    const active = selectedProblem?.id === p.id;
                    const diffBadge =
                      p.difficulty === "easy"
                        ? "bg-emerald-500/15 text-emerald-400"
                        : p.difficulty === "medium"
                          ? "bg-amber-500/15 text-amber-400"
                          : "bg-rose-500/15 text-rose-400";
                    return (
                      <button
                        key={p.id}
                        onClick={() => selectProblem(p)}
                        className={`w-full rounded-xl border p-3 text-left transition ${
                          active
                            ? "border-indigo-500 bg-indigo-500/15"
                            : "border-slate-800 hover:border-slate-700"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold">
                            {idx + 1}. {p.title}
                          </span>
                          <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${diffBadge}`}>
                            {p.difficulty_label || p.difficulty}
                          </span>
                        </div>
                        <div className="mt-1 text-[11px] text-slate-400">
                          {p.domain ? `${p.domain} • ` : ""}{p.topic}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {selectedProblem && (
              <div className="glass-card p-5 space-y-4">
                <div className="flex border-b border-slate-800 gap-4 text-xs font-semibold">
                  <button
                    onClick={() => setActiveTab("problem")}
                    className={`pb-2 border-b-2 ${
                      activeTab === "problem" ? "border-indigo-500 text-indigo-400" : "border-transparent text-slate-400"
                    }`}
                  >
                    Problem
                  </button>
                  <button
                    onClick={() => setActiveTab("history")}
                    className={`pb-2 border-b-2 flex items-center gap-1 ${
                      activeTab === "history" ? "border-indigo-500 text-indigo-400" : "border-transparent text-slate-400"
                    }`}
                  >
                    <History className="h-3.5 w-3.5" />
                    <span>History ({submissions.length})</span>
                  </button>
                  <button
                    onClick={handleRevealSolution}
                    className={`pb-2 border-b-2 flex items-center gap-1 ${
                      activeTab === "solution" ? "border-indigo-500 text-indigo-400" : "border-transparent text-slate-400"
                    }`}
                  >
                    <Lightbulb className="h-3.5 w-3.5" />
                    <span>Solution</span>
                  </button>
                </div>

                {activeTab === "problem" && (
                  <div className="space-y-3 text-xs leading-relaxed">
                    <h3 className="text-base font-bold text-white">{selectedProblem.title}</h3>
                    <p className="text-slate-300">{selectedProblem.description}</p>
                    <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3 space-y-1">
                      <div className="font-semibold text-slate-400">Input / Output Format</div>
                      <pre className="whitespace-pre-wrap text-[11px] text-slate-300">
                        {selectedProblem.input_format}{"\n"}Output: {selectedProblem.output_format}
                      </pre>
                      <div className="text-[11px] text-slate-400 pt-1">
                        Constraints: {selectedProblem.constraints}
                      </div>
                    </div>
                    <div className="space-y-2">
                      <div className="font-semibold text-slate-400">Sample Test Cases</div>
                      {selectedProblem.sample_test_cases?.map((tc, i) => (
                        <div key={i} className="rounded-xl border border-slate-800 bg-slate-950 p-3 font-mono text-[11px]">
                          <div><span className="text-slate-400">Input:</span> {tc.input.trim()}</div>
                          <div><span className="text-emerald-400">Expected:</span> {tc.expected_output}</div>
                          {tc.explanation && <div className="text-slate-400 mt-1">{tc.explanation}</div>}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {activeTab === "history" && (
                  <div className="space-y-2 max-h-80 overflow-y-auto">
                    {submissions.length === 0 ? (
                      <p className="text-xs text-slate-400 py-4 text-center">No official submissions yet.</p>
                    ) : (
                      submissions.map((sub) => (
                        <div key={sub.id} className="rounded-xl border border-slate-800 p-3 text-xs space-y-1">
                          <div className="flex items-center justify-between">
                            <span className={`font-bold uppercase ${sub.status === "accepted" ? "text-emerald-400" : "text-rose-400"}`}>
                              {sub.status.replace("_", " ")}
                            </span>
                            <span className="text-slate-400">{sub.language}</span>
                          </div>
                          <div className="text-[11px] text-slate-400">
                            Passed {sub.passed_test_cases}/{sub.total_test_cases} • {sub.execution_time_ms} ms
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {activeTab === "solution" && solutionData && (
                  <div className="space-y-3 text-xs">
                    <div className="text-indigo-300 font-semibold">Approach & Explanation</div>
                    <p className="text-slate-300 leading-relaxed">{solutionData.explanation}</p>
                    {solutionData.complexity_notes && (
                      <div className="text-emerald-400 font-mono text-[11px]">{solutionData.complexity_notes}</div>
                    )}
                    {Object.entries(solutionData.solution_code || {}).map(([lang, code]) => (
                      <div key={lang} className="space-y-1">
                        <div className="text-[11px] font-semibold uppercase text-slate-400">{lang}</div>
                        <pre className="rounded-xl border border-slate-800 bg-slate-950 p-3 overflow-x-auto text-[11px] text-slate-200">
                          {code}
                        </pre>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right: Monaco Editor + Sandbox Verdict */}
          <div className="lg:col-span-8 space-y-4">
            <div className="glass-card overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-4 py-3">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-slate-400">Language:</span>
                  <select
                    value={language}
                    onChange={(e) => handleLanguageChange(e.target.value)}
                    className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    {LANG_OPTIONS.map((l) => (
                      <option key={l.id} value={l.id}>{l.label}</option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => runCode(false)}
                    disabled={running || !selectedProblem}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 px-3.5 py-2 text-xs font-semibold hover:bg-slate-800 disabled:opacity-50"
                  >
                    {running ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5 text-cyan-400" />}
                    <span>Run Sample Tests</span>
                  </button>
                  <button
                    onClick={() => runCode(true)}
                    disabled={running || !selectedProblem}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                  >
                    {running ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                    <span>Submit (All Tests)</span>
                  </button>
                </div>
              </div>

              <div className="h-[420px]">
                <Editor
                  height="100%"
                  language={monacoLang}
                  theme={theme === "dark" ? "vs-dark" : "light"}
                  value={sourceCode}
                  onChange={(val) => setSourceCode(val || "")}
                  options={{
                    minimap: { enabled: false },
                    fontSize: 14,
                    scrollBeyondLastLine: false,
                    automaticLayout: true,
                  }}
                />
              </div>
            </div>

            {executionResult && (
              <div className="glass-card p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Terminal className="h-4 w-4 text-indigo-400" />
                    <span className="text-sm font-bold">Isolated Sandbox Verdict:</span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-bold uppercase ${
                        executionResult.status === "accepted"
                          ? "bg-emerald-500/15 text-emerald-400"
                          : "bg-rose-500/15 text-rose-400"
                      }`}
                    >
                      {executionResult.status.replace("_", " ")}
                    </span>
                  </div>
                  <div className="text-xs text-slate-400">
                    Passed {executionResult.passed_test_cases} / {executionResult.total_test_cases}
                    {executionResult.execution_time_ms ? ` • ${executionResult.execution_time_ms} ms` : ""}
                  </div>
                </div>

                {executionResult.stderr && (
                  <pre className="rounded-xl border border-rose-500/30 bg-rose-950/30 p-3 text-xs font-mono text-rose-300 whitespace-pre-wrap">
                    {executionResult.stderr}
                  </pre>
                )}

                <div className="grid gap-2.5 sm:grid-cols-2">
                  {executionResult.test_results?.map((tr) => (
                    <div
                      key={tr.case}
                      className={`rounded-xl border p-3 text-xs ${
                        tr.passed ? "border-emerald-500/30 bg-emerald-500/5" : "border-rose-500/30 bg-rose-500/5"
                      }`}
                    >
                      <div className="flex items-center justify-between font-semibold">
                        <span className="flex items-center gap-1.5">
                          {tr.passed ? (
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                          ) : (
                            <XCircle className="h-3.5 w-3.5 text-rose-400" />
                          )}
                          Case #{tr.case}
                        </span>
                        <span className="text-[11px] text-slate-400">{tr.time_ms} ms</span>
                      </div>
                      <div className="mt-1.5 font-mono text-[11px] text-slate-300">
                        <div>Expected: {tr.expected_output}</div>
                        <div>Output: {tr.actual_output || "(empty)"}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </Layout>
  );
}
