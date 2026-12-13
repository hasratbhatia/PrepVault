import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertCircle,
  Briefcase,
  CheckCircle2,
  FileSearch,
  FileText,
  FileUp,
  Loader2,
  Play,
  Trash2,
} from "lucide-react";
import { apiClient, getApiErrorMessage } from "../api/client";
import Layout from "../components/Layout";
import { EmptyState, ErrorBanner, LoadingState } from "../components/UIPrimitives";
import { useToast } from "../context/ToastContext";

export default function ResumeAnalyzerPage() {
  const { addToast, confirm } = useToast();
  const navigate = useNavigate();

  const [resumes, setResumes] = useState([]);
  const [selected, setSelected] = useState(null);
  const [jobDescription, setJobDescription] = useState("");
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [matchingJd, setMatchingJd] = useState(false);
  const [launching, setLaunching] = useState(false);
  const [error, setError] = useState("");

  const loadResumes = async () => {
    setLoading(true);
    setError("");
    try {
      const { data } = await apiClient.get("/resumes");
      const list = data.resumes || [];
      setResumes(list);
      setSelected(list[0] || null);
    } catch (err) {
      setError(getApiErrorMessage(err, "Failed to load resumes"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadResumes();
  }, []);

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const lower = file.name.toLowerCase();
    if (!lower.endsWith(".pdf") && !lower.endsWith(".docx")) {
      const msg = "Invalid file. Please upload a valid resume in PDF or DOCX format.";
      setError(msg);
      addToast(msg, "error");
      e.target.value = "";
      return;
    }

    const formData = new FormData();
    formData.append("file", file);
    if (jobDescription.trim()) {
      formData.append("job_description", jobDescription.trim());
    }
    setUploading(true);
    setError("");
    try {
      const { data } = await apiClient.post("/resumes/upload", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      addToast("Resume parsed & scored accurately!", "success");
      setResumes((prev) => [data.resume, ...prev]);
      setSelected(data.resume);
    } catch (err) {
      const msg = getApiErrorMessage(err, "Invalid file. Please upload a valid resume in PDF or DOCX format.");
      setError(msg);
      addToast(msg, "error");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const handleMatchJd = async (e) => {
    e.preventDefault();
    if (!selected || jobDescription.trim().length < 20) {
      addToast("Paste a job description (at least 20 characters).", "info");
      return;
    }
    setMatchingJd(true);
    try {
      const { data } = await apiClient.post(`/resumes/${selected.id}/match-jd`, {
        job_description: jobDescription.trim(),
      });
      setSelected(data.resume);
      setResumes((prev) => prev.map((r) => (r.id === data.resume.id ? data.resume : r)));
      addToast("Job-specific ATS compatibility score calculated!", "success");
    } catch (err) {
      addToast(getApiErrorMessage(err, "JD matching failed"), "error");
    } finally {
      setMatchingJd(false);
    }
  };

  const handleDelete = async (id) => {
    const ok = await confirm({
      title: "Delete Resume?",
      message: "This removes the stored file and its ATS analysis from your account.",
      confirmLabel: "Delete",
    });
    if (!ok) return;
    try {
      await apiClient.delete(`/resumes/${id}`);
      const remaining = resumes.filter((r) => r.id !== id);
      setResumes(remaining);
      setSelected(remaining[0] || null);
      addToast("Resume deleted", "info");
    } catch (err) {
      addToast(getApiErrorMessage(err, "Delete failed"), "error");
    }
  };

  const launchResumeInterview = async () => {
    if (!selected) return;
    setLaunching(true);
    try {
      const { data } = await apiClient.post("/interviews/start", {
        mode: "resume_based",
        resume_id: selected.id,
        question_count: 4,
      });
      navigate(`/interviews/${data.session.id}/live`, {
        state: { initialData: data },
      });
    } catch (err) {
      addToast(getApiErrorMessage(err, "Could not start resume interview"), "error");
    } finally {
      setLaunching(false);
    }
  };

  return (
    <Layout
      title="Resume Analyzer & ATS Scorer"
      subtitle="Upload a valid PDF or DOCX resume for ATS scoring and job description matching"
    >
      <div className="space-y-6">
        {error && <ErrorBanner message={error} />}

        {/* Upload + Optional Job Description */}
        <div className="grid gap-5 lg:grid-cols-2">
          <label className="glass-card flex flex-col items-center justify-center border-2 border-dashed border-indigo-500/40 p-7 text-center cursor-pointer hover:border-indigo-400 transition">
            <input
              type="file"
              accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              onChange={handleFileUpload}
              className="hidden"
              disabled={uploading}
            />
            {uploading ? (
              <Loader2 className="h-8 w-8 animate-spin text-indigo-400" />
            ) : (
              <FileUp className="h-8 w-8 text-indigo-400" />
            )}
            <div className="mt-3 text-sm font-semibold">
              {uploading ? "Validating & Scoring Resume..." : "Click to Upload Resume (PDF or DOCX, Max 5 MB)"}
            </div>
            <p className="mt-1 text-xs text-slate-400">
              Non-resume documents, corrupted, encrypted, or image-only files are automatically rejected.
            </p>
          </label>

          <form onSubmit={handleMatchJd} className="glass-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <Briefcase className="h-4 w-4 text-emerald-400" />
                <span>Job Description Matching (Optional)</span>
              </label>
              {selected && (
                <button
                  type="submit"
                  disabled={matchingJd}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-60"
                >
                  {matchingJd && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>Match Selected Resume</span>
                </button>
              )}
            </div>
            <textarea
              rows={4}
              value={jobDescription}
              onChange={(e) => setJobDescription(e.target.value)}
              placeholder="Paste target Job Description here before uploading or click 'Match Selected Resume' to calculate job-specific ATS compatibility..."
              className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-xs text-white"
            />
          </form>
        </div>

        {loading ? (
          <LoadingState label="Loading resume analyses..." />
        ) : resumes.length === 0 ? (
          <EmptyState
            icon={FileSearch}
            title="No Resumes Uploaded Yet"
            description="Upload a PDF or DOCX resume above to get your ATS score, missing skills breakdown, and personalized interview questions."
          />
        ) : (
          <div className="grid gap-5 lg:grid-cols-12">
            {/* Uploaded Resumes List */}
            <div className="lg:col-span-4 space-y-2.5">
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Analyzed Resumes ({resumes.length})
              </div>
              {resumes.map((r) => (
                <div
                  key={r.id}
                  onClick={() => setSelected(r)}
                  className={`glass-card p-4 cursor-pointer flex items-center justify-between transition ${
                    selected?.id === r.id ? "border-indigo-500 bg-indigo-500/10" : "hover:border-slate-700"
                  }`}
                >
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold">{r.original_filename}</div>
                    <div className="text-xs text-slate-400">
                      General ATS: <strong>{r.ats_score ?? r.structure_score}/100</strong>
                      {r.job_description_match ? ` • JD Match: ${r.job_description_match.job_compatibility_score}%` : ""}
                    </div>
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDelete(r.id);
                    }}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/15 hover:text-rose-400"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>

            {/* Selected Resume Analysis */}
            {selected && (
              <div className="lg:col-span-8 space-y-5">
                {/* Dual Score Header: General Quality vs Job-Specific Match */}
                <div className="glass-card p-6 grid gap-4 sm:grid-cols-3 items-center">
                  <div>
                    <div className="text-xs font-semibold uppercase text-indigo-400">
                      General Resume Quality (ATS)
                    </div>
                    <div className="mt-1 text-3xl font-extrabold">
                      {selected.ats_score ?? selected.structure_score}{" "}
                      <span className="text-base text-slate-400">/ 100</span>
                    </div>
                  </div>

                  <div>
                    <div className="text-xs font-semibold uppercase text-emerald-400">
                      Job-Specific Compatibility
                    </div>
                    <div className="mt-1 text-3xl font-extrabold">
                      {selected.job_description_match ? (
                        <>
                          {selected.job_description_match.job_compatibility_score}
                          <span className="text-base text-slate-400">%</span>
                        </>
                      ) : (
                        <span className="text-sm font-normal text-slate-400">Paste JD above</span>
                      )}
                    </div>
                  </div>

                  <div className="flex sm:justify-end">
                    <button
                      onClick={launchResumeInterview}
                      disabled={launching}
                      className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-60"
                    >
                      {launching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
                      <span>Start Resume Interview</span>
                    </button>
                  </div>
                </div>

                {/* ATS Breakdown */}
                {selected.ats_breakdown && (
                  <div className="glass-card p-5 space-y-3">
                    <h3 className="text-sm font-bold">ATS Score Breakdown</h3>
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-center text-xs">
                      {Object.entries(selected.ats_breakdown).map(([k, v]) => (
                        <div key={k} className="rounded-xl border border-slate-800 bg-slate-950/70 p-2.5">
                          <div className="text-[11px] text-slate-400 capitalize">{k.replace(/_/g, " ")}</div>
                          <div className="mt-1 text-base font-bold text-white">
                            {v.score} / {v.max}
                          </div>
                        </div>
                      ))}
                    </div>
                    <ul className="list-disc list-inside text-xs text-slate-300 space-y-1">
                      {selected.structure_feedback?.map((f, i) => <li key={i}>{f}</li>)}
                    </ul>
                  </div>
                )}

                {/* JD Match Breakdown */}
                {selected.job_description_match && (
                  <div className="glass-card p-5 border-emerald-500/30 space-y-3">
                    <h3 className="text-sm font-bold text-emerald-300">
                      Job Description Match Analysis ({selected.job_description_match.job_compatibility_score}%)
                    </h3>
                    <div className="grid gap-3 sm:grid-cols-2 text-xs">
                      <div>
                        <div className="font-semibold text-emerald-400 mb-1">Matching JD Skills</div>
                        <div className="flex flex-wrap gap-1.5">
                          {selected.job_description_match.matching_skills?.map((s) => (
                            <span key={s} className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-emerald-300">{s}</span>
                          ))}
                        </div>
                      </div>
                      <div>
                        <div className="font-semibold text-amber-400 mb-1">Missing JD Skills</div>
                        <div className="flex flex-wrap gap-1.5">
                          {selected.job_description_match.missing_skills?.map((s) => (
                            <span key={s} className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-amber-300">{s}</span>
                          ))}
                        </div>
                      </div>
                    </div>
                    <ul className="list-disc list-inside text-xs text-slate-300 space-y-1">
                      {selected.job_description_match.recommendations?.map((rec, i) => <li key={i}>{rec}</li>)}
                    </ul>
                  </div>
                )}

                {/* Extracted Skills & Sections */}
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="glass-card p-5">
                    <h3 className="text-xs font-semibold uppercase text-emerald-400 flex items-center gap-1.5 mb-3">
                      <CheckCircle2 className="h-4 w-4" />
                      Extracted Skills ({selected.parsed_data?.skills?.length || 0})
                    </h3>
                    <div className="flex flex-wrap gap-1.5">
                      {selected.parsed_data?.skills?.map((s) => (
                        <span key={s} className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-xs text-emerald-300">
                          {s}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="glass-card p-5">
                    <h3 className="text-xs font-semibold uppercase text-amber-400 flex items-center gap-1.5 mb-3">
                      <AlertCircle className="h-4 w-4" />
                      Missing {selected.target_job_role} Skills
                    </h3>
                    <div className="flex flex-wrap gap-1.5">
                      {selected.missing_skills?.length === 0 ? (
                        <span className="text-xs text-slate-400">Strong skill coverage for your target role!</span>
                      ) : (
                        selected.missing_skills?.map((s) => (
                          <span key={s} className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-xs text-amber-300">
                            {s}
                          </span>
                        ))
                      )}
                    </div>
                  </div>
                </div>

                {/* Weak Descriptions, Formatting Issues & Tailored Questions */}
                <div className="glass-card p-5 space-y-4">
                  {(selected.weak_descriptions?.length > 0 || selected.formatting_issues?.length > 0) && (
                    <div>
                      <h3 className="text-sm font-bold text-amber-300 mb-2">Formatting & Weak Description Findings</h3>
                      <ul className="list-disc list-inside space-y-1 text-xs text-slate-300">
                        {selected.formatting_issues?.map((fi, i) => <li key={`fi${i}`}>{fi}</li>)}
                        {selected.weak_descriptions?.map((wd, i) => <li key={`wd${i}`}>{wd}</li>)}
                      </ul>
                    </div>
                  )}

                  <div>
                    <h3 className="text-sm font-bold mb-2">Actionable Improvement Suggestions</h3>
                    <ul className="list-disc list-inside space-y-1 text-xs text-indigo-300">
                      {selected.improvement_suggestions?.map((s, i) => <li key={i}>{s}</li>)}
                    </ul>
                  </div>

                  <div>
                    <h3 className="text-sm font-bold flex items-center gap-1.5 mb-2">
                      <FileText className="h-4 w-4 text-cyan-400" />
                      <span>Resume-Specific Interview Questions</span>
                    </h3>
                    <div className="space-y-2">
                      {selected.tailored_questions?.map((q, i) => (
                        <div key={i} className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-xs text-slate-200">
                          {i + 1}. {q}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </Layout>
  );
}
