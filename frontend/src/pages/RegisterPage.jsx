import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Briefcase, GraduationCap, Loader2, ShieldCheck } from "lucide-react";
import { getApiErrorMessage } from "../api/client";
import SkillMultiSelect from "../components/SkillMultiSelect";
import {
  BRANCH_OPTIONS,
  CAREER_TRANSITION_OPTIONS,
  CURRENT_PRO_ROLES,
  DEGREE_OPTIONS,
  EXPERIENCE_OPTIONS,
  SEMESTER_OPTIONS,
  SKILLS_BY_DOMAIN,
  TARGET_JOB_ROLES,
} from "../constants/options";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";

export default function RegisterPage() {
  const { registerStudent, registerProfessional } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();

  const [roleType, setRoleType] = useState("student");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  // Shared fields (always start empty on registration)
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [selectedSkills, setSelectedSkills] = useState([]);
  const [targetJobRole, setTargetJobRole] = useState("");

  // Student fields
  const [collegeUniversity, setCollegeUniversity] = useState("");
  const [degree, setDegree] = useState("");
  const [branch, setBranch] = useState("");
  const [currentSemesterYear, setCurrentSemesterYear] = useState("");

  // Working professional fields
  const [currentCompany, setCurrentCompany] = useState("");
  const [currentJobRole, setCurrentJobRole] = useState("");
  const [yearsOfExperience, setYearsOfExperience] = useState("");
  const [careerGoals, setCareerGoals] = useState("");
  const [desiredCareerTransition, setDesiredCareerTransition] = useState("");

  const handleTargetRoleChange = (nextRole) => {
    setTargetJobRole(nextRole);
    const domainList = SKILLS_BY_DOMAIN[nextRole] || [];
    setSelectedSkills((prev) => prev.filter((s) => domainList.includes(s)));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (selectedSkills.length === 0) {
      setError("Please select at least one technical skill from the dropdown.");
      return;
    }

    setSubmitting(true);
    try {
      let data;
      if (roleType === "student") {
        data = await registerStudent({
          role: "student",
          full_name: fullName,
          email,
          password,
          college_university: collegeUniversity,
          degree,
          branch,
          current_semester_year: currentSemesterYear,
          technical_skills: selectedSkills,
          target_job_role: targetJobRole,
        });
      } else {
        data = await registerProfessional({
          role: "working_professional",
          full_name: fullName,
          email,
          password,
          current_company: currentCompany,
          current_job_role: currentJobRole,
          years_of_experience: Number(yearsOfExperience),
          technical_skills: selectedSkills,
          target_job_role: targetJobRole,
          career_goals: careerGoals,
          desired_career_transition: desiredCareerTransition,
        });
      }
      addToast("Account created successfully!", "success");
      navigate(data.redirect_to, { replace: true });
    } catch (err) {
      setError(getApiErrorMessage(err, "Registration failed"));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 px-4 py-10 text-slate-100">
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="text-center">
          <Link to="/" className="inline-flex items-center gap-2 text-xl font-bold">
            <ShieldCheck className="h-7 w-7 text-indigo-400" />
            <span>PrepVault</span>
          </Link>
          <h1 className="mt-3 text-2xl font-bold">Create Account</h1>
          <p className="mt-1 text-sm text-slate-400">
            Choose Student or Working Professional to customize your preparation setup.
          </p>
        </div>

        <div className="mx-auto max-w-md grid grid-cols-2 gap-1.5 rounded-xl border border-slate-800 bg-slate-900 p-1 text-xs font-semibold">
          <Link
            to="/login"
            className="rounded-lg py-2 text-center text-slate-400 hover:bg-slate-800 hover:text-white transition"
          >
            Sign In
          </Link>
          <span className="rounded-lg bg-indigo-600 py-2 text-center text-white">
            Register
          </span>
        </div>

        {/* Role Selector */}
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setRoleType("student")}
            className={`flex items-center gap-3 rounded-2xl border p-4 text-left transition ${
              roleType === "student"
                ? "border-indigo-500 bg-indigo-500/15 text-white"
                : "border-slate-800 bg-slate-900/60 text-slate-400 hover:border-slate-700"
            }`}
          >
            <GraduationCap className="h-6 w-6 text-indigo-400 shrink-0" />
            <div>
              <div className="text-sm font-semibold">1. Student / Fresher</div>
              <div className="text-xs text-slate-400">Campus placements & internships</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setRoleType("working_professional")}
            className={`flex items-center gap-3 rounded-2xl border p-4 text-left transition ${
              roleType === "working_professional"
                ? "border-emerald-500 bg-emerald-500/15 text-white"
                : "border-slate-800 bg-slate-900/60 text-slate-400 hover:border-slate-700"
            }`}
          >
            <Briefcase className="h-6 w-6 text-emerald-400 shrink-0" />
            <div>
              <div className="text-sm font-semibold">2. Working Professional</div>
              <div className="text-xs text-slate-400">Job switch & senior roles</div>
            </div>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="glass-card p-6 space-y-4">
          {error && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
              {error}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="text-xs font-semibold text-slate-400">Full Name *</label>
              <input
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Enter your full name"
                className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-400">Email *</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Enter your email address"
                className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="text-xs font-semibold text-slate-400">Password (min 8 chars) *</label>
              <input
                type="password"
                minLength={8}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-400">Target Job Role / Domain *</label>
              <select
                required
                value={targetJobRole}
                onChange={(e) => handleTargetRoleChange(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
              >
                <option value="">Select target role / domain</option>
                {TARGET_JOB_ROLES.map((roleOpt) => (
                  <option key={roleOpt} value={roleOpt}>
                    {roleOpt}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {roleType === "student" ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="text-xs font-semibold text-slate-400">College / University *</label>
                <input
                  required
                  value={collegeUniversity}
                  onChange={(e) => setCollegeUniversity(e.target.value)}
                  placeholder="Enter college or university name"
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-400">Degree *</label>
                <select
                  required
                  value={degree}
                  onChange={(e) => setDegree(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
                >
                  <option value="">Select degree</option>
                  {DEGREE_OPTIONS.map((deg) => (
                    <option key={deg} value={deg}>
                      {deg}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-400">Branch *</label>
                <select
                  required
                  value={branch}
                  onChange={(e) => setBranch(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
                >
                  <option value="">Select branch</option>
                  {BRANCH_OPTIONS.map((br) => (
                    <option key={br} value={br}>
                      {br}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-400">Current Semester / Year *</label>
                <select
                  required
                  value={currentSemesterYear}
                  onChange={(e) => setCurrentSemesterYear(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
                >
                  <option value="">Select semester / year</option>
                  {SEMESTER_OPTIONS.map((sem) => (
                    <option key={sem} value={sem}>
                      {sem}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          ) : (
            <>
              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="text-xs font-semibold text-slate-400">Current Company *</label>
                  <input
                    required
                    value={currentCompany}
                    onChange={(e) => setCurrentCompany(e.target.value)}
                    placeholder="Enter company name"
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-400">Current Job Role *</label>
                  <select
                    required
                    value={currentJobRole}
                    onChange={(e) => setCurrentJobRole(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
                  >
                    <option value="">Select current role</option>
                    {CURRENT_PRO_ROLES.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-400">Years of Experience *</label>
                  <select
                    required
                    value={yearsOfExperience}
                    onChange={(e) => setYearsOfExperience(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
                  >
                    <option value="">Select experience</option>
                    {EXPERIENCE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-400">Desired Career Transition *</label>
                <select
                  required
                  value={desiredCareerTransition}
                  onChange={(e) => setDesiredCareerTransition(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
                >
                  <option value="">Select career transition</option>
                  {CAREER_TRANSITION_OPTIONS.map((tr) => (
                    <option key={tr} value={tr}>
                      {tr}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-400">Career Goals *</label>
                <textarea
                  required
                  rows={2}
                  value={careerGoals}
                  onChange={(e) => setCareerGoals(e.target.value)}
                  placeholder="Describe your career objectives"
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
                />
              </div>
            </>
          )}

          <div>
            <label className="text-xs font-semibold text-slate-400">
              Technical Skills (select one or more) *
            </label>
            <SkillMultiSelect
              domain={targetJobRole}
              selectedSkills={selectedSkills}
              onChange={setSelectedSkills}
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className={`flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-semibold text-white disabled:opacity-60 ${
              roleType === "student"
                ? "bg-indigo-600 hover:bg-indigo-500"
                : "bg-emerald-600 hover:bg-emerald-500"
            }`}
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>
              Register as {roleType === "student" ? "Student" : "Working Professional"}
            </span>
          </button>
        </form>

        <p className="text-center text-xs text-slate-400">
          Already registered?{" "}
          <Link to="/login" className="text-indigo-400 font-semibold hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
