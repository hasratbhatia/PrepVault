import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import {
  Bot,
  CheckCircle2,
  Clock,
  Flag,
  Loader2,
  Mic,
  MicOff,
  Send,
  Volume2,
  VolumeX,
} from "lucide-react";
import { apiClient, getApiErrorMessage } from "../api/client";
import Layout from "../components/Layout";
import { ErrorBanner, LoadingState } from "../components/UIPrimitives";
import { useToast } from "../context/ToastContext";

export default function LiveInterviewPage() {
  const { sessionId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { addToast } = useToast();

  const [session, setSession] = useState(null);
  const [items, setItems] = useState([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Answer & Voice state
  const [answerText, setAnswerText] = useState("");
  const [selectedOption, setSelectedOption] = useState("");
  const [rawVoiceTranscript, setRawVoiceTranscript] = useState("");
  const [inputMode, setInputMode] = useState("text");
  const [isRecording, setIsRecording] = useState(false);
  const [ttsEnabled, setTtsEnabled] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [completing, setCompleting] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  const recognitionRef = useRef(null);
  const questionStartRef = useRef(Date.now());

  const loadSession = async () => {
    setLoading(true);
    setError("");
    try {
      const { data } = await apiClient.get(`/interviews/${sessionId}`);
      setSession(data.session);
      setItems(data.items || []);
      const firstUnanswered = (data.items || []).findIndex((it) => !it.answer);
      setActiveIndex(firstUnanswered >= 0 ? firstUnanswered : Math.max(0, (data.items?.length || 1) - 1));
    } catch (err) {
      setError(getApiErrorMessage(err, "Failed to load interview session"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const initial = location.state?.initialData;
    if (initial?.session?.id === sessionId && initial?.questions) {
      setSession(initial.session);
      setItems(initial.questions.map((q) => ({ question: q, answer: null, evaluation: null })));
      setActiveIndex(0);
      setLoading(false);
    } else {
      loadSession();
    }
    return () => {
      if (recognitionRef.current) {
        recognitionRef.current.stop();
      }
      window.speechSynthesis?.cancel();
    };
  }, [sessionId]);

  useEffect(() => {
    const timer = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const activeItem = items[activeIndex];
  const currentQuestion = activeItem?.question;

  useEffect(() => {
    questionStartRef.current = Date.now();
    if (ttsEnabled && currentQuestion?.question_text && window.speechSynthesis) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(currentQuestion.question_text);
      utterance.rate = 1.02;
      window.speechSynthesis.speak(utterance);
    }
  }, [activeIndex, currentQuestion?.id, ttsEnabled]);

  const toggleVoiceRecording = () => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      addToast("Speech-to-Text requires Chrome or Edge browser Web Speech API.", "info");
      return;
    }

    if (isRecording) {
      recognitionRef.current?.stop();
      setIsRecording(false);
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = "en-US";

    let finalAccum = answerText ? `${answerText} ` : "";
    recognition.onresult = (event) => {
      let interim = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const transcript = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          finalAccum += `${transcript} `;
        } else {
          interim += transcript;
        }
      }
      const combined = (finalAccum + interim).trim();
      setAnswerText(combined);
      setRawVoiceTranscript(combined);
      setInputMode("voice");
    };

    recognition.onerror = () => {
      setIsRecording(false);
      addToast("Microphone access denied or speech capture interrupted.", "error");
    };
    recognition.onend = () => {
      setIsRecording(false);
    };

    recognitionRef.current = recognition;
    recognition.start();
    setIsRecording(true);
  };

  const handleSubmitAnswer = async (e) => {
    e.preventDefault();
    if (!currentQuestion) return;

    if (isRecording) {
      recognitionRef.current?.stop();
      setIsRecording(false);
    }

    const isMcq = currentQuestion.question_type === "mcq";
    if (isMcq && !selectedOption) {
      addToast("Please choose an option before submitting.", "info");
      return;
    }
    if (!isMcq && !answerText.trim()) {
      addToast("Please type or record your answer.", "info");
      return;
    }

    setSubmitting(true);
    try {
      const timeTaken = Math.round((Date.now() - questionStartRef.current) / 1000);
      const { data } = await apiClient.post(`/interviews/${sessionId}/answer`, {
        interview_question_id: currentQuestion.id,
        input_mode: isMcq ? "mcq" : inputMode,
        answer_text: isMcq ? selectedOption : answerText,
        selected_option: isMcq ? selectedOption : null,
        audio_transcript_raw: rawVoiceTranscript || null,
        time_taken_seconds: timeTaken,
      });

      setItems((prev) => {
        const next = prev.map((it, idx) =>
          idx === activeIndex
            ? { ...it, answer: data.answer, evaluation: data.evaluation }
            : it
        );
        if (data.follow_up_question) {
          next.splice(activeIndex + 1, 0, {
            question: data.follow_up_question,
            answer: null,
            evaluation: null,
          });
          addToast("AI added an adaptive follow-up question based on your response!", "info");
        }
        return next;
      });
      setAnswerText("");
      setSelectedOption("");
      setRawVoiceTranscript("");
      setInputMode("text");
    } catch (err) {
      addToast(getApiErrorMessage(err, "Evaluation failed"), "error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleNextOrComplete = async () => {
    if (activeIndex < items.length - 1) {
      setActiveIndex((idx) => idx + 1);
      return;
    }
    setCompleting(true);
    try {
      await apiClient.post(`/interviews/${sessionId}/complete`);
      addToast("Interview completed! Generating full analytics report.", "success");
      navigate(`/interviews/${sessionId}/result`, { replace: true });
    } catch (err) {
      addToast(getApiErrorMessage(err, "Could not finalize session"), "error");
    } finally {
      setCompleting(false);
    }
  };

  if (loading) {
    return (
      <Layout title="Live AI Interview">
        <LoadingState label="Preparing AI interviewer room..." />
      </Layout>
    );
  }

  if (error) {
    return (
      <Layout title="Live AI Interview">
        <ErrorBanner message={error} onRetry={loadSession} />
      </Layout>
    );
  }

  const mins = String(Math.floor(elapsedSeconds / 60)).padStart(2, "0");
  const secs = String(elapsedSeconds % 60).padStart(2, "0");
  const currentEval = activeItem?.evaluation;

  return (
    <Layout
      title={`${session?.mode?.replace("_", " ").toUpperCase()} Interview`}
      subtitle={`Target Role: ${session?.job_role} • Difficulty: ${session?.difficulty}`}
    >
      <div className="space-y-5 max-w-4xl">
        {/* Top Status Bar */}
        <div className="glass-card px-5 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="text-xs font-semibold text-indigo-400">
              Question {activeIndex + 1} of {items.length}
            </span>
            {currentQuestion?.is_follow_up && (
              <span className="rounded-full bg-amber-500/15 border border-amber-500/30 px-2.5 py-0.5 text-[11px] font-semibold text-amber-400">
                Adaptive Follow-Up
              </span>
            )}
            <span className="rounded-full bg-slate-800 px-2.5 py-0.5 text-[11px] text-slate-300">
              {currentQuestion?.topic}
            </span>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setTtsEnabled((v) => !v);
                window.speechSynthesis?.cancel();
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs ${
                ttsEnabled
                  ? "border-indigo-500/50 bg-indigo-500/15 text-indigo-300"
                  : "border-slate-700 text-slate-400"
              }`}
              title="Toggle AI Interviewer Text-to-Speech"
            >
              {ttsEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
              <span>AI Voice</span>
            </button>
            <span className="inline-flex items-center gap-1.5 text-xs font-mono text-slate-300">
              <Clock className="h-3.5 w-3.5 text-indigo-400" />
              {mins}:{secs}
            </span>
          </div>
        </div>

        {/* AI Interviewer Question Bubble */}
        <div className="glass-card p-6 border-indigo-500/20">
          <div className="flex items-start gap-3.5">
            <div className="rounded-xl bg-indigo-500/15 p-2.5 text-indigo-400 shrink-0">
              <Bot className="h-5 w-5" />
            </div>
            <div className="space-y-2 flex-1">
              <div className="text-xs font-semibold uppercase tracking-wider text-indigo-400">
                PrepVault AI Interviewer
              </div>
              <p className="text-base leading-relaxed font-medium text-white">
                {currentQuestion?.question_text}
              </p>
              {currentQuestion?.hints?.length > 0 && !activeItem?.answer && (
                <p className="text-xs text-slate-400 italic">
                  Hint: {currentQuestion.hints[0]}
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Response Form OR Evaluation Card */}
        {!activeItem?.answer ? (
          <form onSubmit={handleSubmitAnswer} className="glass-card p-6 space-y-4">
            {currentQuestion?.question_type === "mcq" && currentQuestion?.options ? (
              <div className="space-y-2.5">
                <label className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Choose the best option
                </label>
                {currentQuestion.options.map((opt) => (
                  <label
                    key={opt}
                    className={`flex items-center gap-3 rounded-xl border p-3.5 cursor-pointer text-sm transition ${
                      selectedOption === opt
                        ? "border-indigo-500 bg-indigo-500/15"
                        : "border-slate-800 hover:border-slate-700"
                    }`}
                  >
                    <input
                      type="radio"
                      name="mcq_opt"
                      checked={selectedOption === opt}
                      onChange={() => setSelectedOption(opt)}
                    />
                    <span>{opt}</span>
                  </label>
                ))}
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Your Answer ({inputMode === "voice" ? "Voice Transcript (Editable)" : "Text Mode"})
                  </label>
                  <button
                    type="button"
                    onClick={toggleVoiceRecording}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                      isRecording
                        ? "bg-rose-600 text-white animate-pulse"
                        : "border border-slate-700 bg-slate-900 text-slate-200 hover:border-indigo-500"
                    }`}
                  >
                    {isRecording ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5 text-indigo-400" />}
                    <span>{isRecording ? "Stop Recording" : "Record Voice Answer"}</span>
                  </button>
                </div>

                <textarea
                  rows={6}
                  value={answerText}
                  onChange={(e) => setAnswerText(e.target.value)}
                  placeholder="Type your structured response or click 'Record Voice Answer' to dictate and edit your transcript..."
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3.5 text-sm text-white focus:border-indigo-500 focus:outline-none"
                />
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-60"
              >
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                <span>Submit for AI Evaluation</span>
              </button>
            </div>
          </form>
        ) : (
          <div className="space-y-4">
            {/* User's submitted answer */}
            <div className="glass-card p-4 border-slate-800 bg-slate-900/50">
              <div className="text-xs font-semibold text-slate-400 mb-1">
                Your Submitted Response ({activeItem.answer.input_mode})
              </div>
              <p className="text-sm text-slate-200 whitespace-pre-wrap">
                {activeItem.answer.answer_text}
              </p>
            </div>

            {/* 5-Criteria Evaluation Feedback */}
            {currentEval && (
              <div className="glass-card p-6 border-emerald-500/20 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                    <h3 className="text-base font-bold">Answer Evaluation</h3>
                  </div>
                  <span className="rounded-xl bg-emerald-500/15 border border-emerald-500/30 px-3 py-1 text-sm font-extrabold text-emerald-400">
                    Overall: {currentEval.overall_score} / 10
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                  {[
                    ["Accuracy", currentEval.accuracy_score],
                    ["Relevance", currentEval.relevance_score],
                    ["Completeness", currentEval.completeness_score],
                    ["Clarity", currentEval.clarity_score],
                    ["Communication", currentEval.communication_score],
                  ].map(([label, score]) => (
                    <div key={label} className="rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-center">
                      <div className="text-[11px] text-slate-400">{label}</div>
                      <div className="mt-1 text-lg font-bold text-white">{score}</div>
                    </div>
                  ))}
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <div className="text-xs font-semibold text-emerald-400 mb-1">Strengths</div>
                    {currentEval.strengths?.length > 0 ? (
                      <ul className="list-disc list-inside space-y-1 text-xs text-slate-300">
                        {currentEval.strengths.map((s, i) => <li key={i}>{s}</li>)}
                      </ul>
                    ) : (
                      <p className="text-xs text-slate-500 italic">None detected for this response.</p>
                    )}
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-amber-400 mb-1">Weaknesses & Missing Concepts</div>
                    <ul className="list-disc list-inside space-y-1 text-xs text-slate-300">
                      {currentEval.weaknesses?.map((w, i) => <li key={`w${i}`}>{w}</li>)}
                      {currentEval.missing_concepts?.map((m, i) => (
                        <li key={`m${i}`} className="text-rose-300">Missing: {m}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-4">
                  <div className="text-xs font-semibold text-indigo-400 mb-1">
                    Improved / Ideal Sample Answer
                  </div>
                  <p className="text-xs leading-relaxed text-slate-300">
                    {currentEval.improved_answer}
                  </p>
                </div>

                {currentEval.suggestions?.length > 0 && (
                  <div>
                    <div className="text-xs font-semibold text-cyan-400 mb-1">Suggestions</div>
                    <ul className="list-disc list-inside text-xs text-slate-300 space-y-1">
                      {currentEval.suggestions.map((s, i) => <li key={i}>{s}</li>)}
                    </ul>
                  </div>
                )}
              </div>
            )}

            <div className="flex justify-end">
              <button
                onClick={handleNextOrComplete}
                disabled={completing}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-60"
              >
                {completing ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : activeIndex < items.length - 1 ? (
                  <CheckCircle2 className="h-4 w-4" />
                ) : (
                  <Flag className="h-4 w-4" />
                )}
                <span>
                  {activeIndex < items.length - 1 ? "Next Question" : "Finish & View Session Report"}
                </span>
              </button>
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
}
