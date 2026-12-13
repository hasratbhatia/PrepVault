import { useEffect, useState } from "react";
import { Bell, CheckCheck, KeyRound, Loader2, Save } from "lucide-react";
import { apiClient, getApiErrorMessage } from "../api/client";
import Layout from "../components/Layout";
import SkillMultiSelect from "../components/SkillMultiSelect";
import { LoadingState } from "../components/UIPrimitives";
import {
  BRANCH_OPTIONS,
  CAREER_TRANSITION_OPTIONS,
  CURRENT_PRO_ROLES,
  DEGREE_OPTIONS,
  SEMESTER_OPTIONS,
  TARGET_JOB_ROLES,
} from "../constants/options";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";

export default function ProfilePage() {
  const { user, refreshUser } = useAuth();
  const { addToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notifications, setNotifications] = useState([]);

  const [fullName, setFullName] = useState("");
  const [selectedSkills, setSelectedSkills] = useState([]);
  const [targetRole, setTargetRole] = useState("");
  const [preferredDifficulty, setPreferredDifficulty] = useState("intermediate");

  const [college, setCollege] = useState("");
  const [degree, setDegree] = useState("");
  const [branch, setBranch] = useState("");
  const [semester, setSemester] = useState("");

  const [company, setCompany] = useState("");
  const [currentRole, setCurrentRole] = useState("");
  const [yoe, setYoe] = useState(0);
  const [careerGoals, setCareerGoals] = useState("");
  const [transition, setTransition] = useState("");

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");

  const loadAll = async () => {
    setLoading(true);
    try {
      const [profRes, notifRes] = await Promise.all([
        apiClient.get("/profile/me"),
        apiClient.get("/analytics/notifications"),
      ]);
      const { user: u, profile: p } = profRes.data;
      setFullName(u.full_name || "");
      setSelectedSkills(p.technical_skills || []);
      setTargetRole(p.target_job_role || "");
      setPreferredDifficulty(
        p.preferred_difficulty || (u.role === "working_professional" ? "intermediate" : "beginner")
      );

      if (u.role === "student") {
        setCollege(p.college_university || "");
        setDegree(p.degree || "");
        setBranch(p.branch || "");
        setSemester(p.current_semester_year || "");
      } else {
        setCompany(p.current_company || "");
        setCurrentRole(p.current_job_role || "");
        setYoe(p.years_of_experience || 0);
        setCareerGoals(p.career_goals || "");
        setTransition(p.desired_career_transition || "");
      }
      setNotifications(notifRes.data.notifications || []);
    } catch (err) {
      addToast(getApiErrorMessage(err, "Failed to load profile"), "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSaving(true);
    const skills = selectedSkills;
    const payload =
      user.role === "student"
        ? {
            full_name: fullName,
            college_university: college,
            degree,
            branch,
            current_semester_year: semester,
            technical_skills: skills,
            target_job_role: targetRole,
            preferred_difficulty: preferredDifficulty,
          }
        : {
            full_name: fullName,
            current_company: company,
            current_job_role: currentRole,
            years_of_experience: Number(yoe),
            technical_skills: skills,
            target_job_role: targetRole,
            career_goals: careerGoals,
            desired_career_transition: transition,
            preferred_difficulty: preferredDifficulty,
          };
    try {
      await apiClient.put("/profile/me", payload);
      await refreshUser();
      addToast("Profile updated!", "success");
    } catch (err) {
      addToast(getApiErrorMessage(err, "Could not save profile"), "error");
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    try {
      await apiClient.post("/auth/change-password", {
        current_password: currentPassword,
        new_password: newPassword,
      });
      setCurrentPassword("");
      setNewPassword("");
      addToast("Password changed successfully", "success");
    } catch (err) {
      addToast(getApiErrorMessage(err, "Password update failed"), "error");
    }
  };

  const markAllRead = async () => {
    await apiClient.post("/analytics/notifications/read-all");
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
  };

  if (loading) {
    return (
      <Layout title="Profile & Notifications">
        <LoadingState />
      </Layout>
    );
  }

  return (
    <Layout title="Profile & Notifications" subtitle="Manage your preparation profile, difficulty preferences, and alerts">
      <div className="grid gap-6 lg:grid-cols-12">
        <form onSubmit={handleSaveProfile} className="glass-card p-6 lg:col-span-7 space-y-4">
          <h2 className="text-base font-bold">
            {user?.role === "student" ? "Student Profile" : "Working Professional Profile"}
          </h2>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="text-xs text-slate-400">Full Name</label>
              <input
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
                className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="text-xs text-slate-400">Target Job Role</label>
              <select
                value={targetRole}
                onChange={(e) => setTargetRole(e.target.value)}
                required
                className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              >
                {[...new Set([targetRole, ...TARGET_JOB_ROLES].filter(Boolean))].map((roleOpt) => (
                  <option key={roleOpt} value={roleOpt}>{roleOpt}</option>
                ))}
              </select>
            </div>
          </div>

          {user?.role === "student" ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="text-xs text-slate-400">College / University</label>
                <input value={college} onChange={(e) => setCollege(e.target.value)} placeholder="Enter college or university name" className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white" />
              </div>
              <div>
                <label className="text-xs text-slate-400">Degree</label>
                <select value={degree} onChange={(e) => setDegree(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white">
                  {[...new Set([degree, ...DEGREE_OPTIONS].filter(Boolean))].map((opt) => (
                    <option key={opt} value={opt}>{opt}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs text-slate-400">Branch</label>
                <select value={branch} onChange={(e) => setBranch(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white">
                  {[...new Set([branch, ...BRANCH_OPTIONS].filter(Boolean))].map((opt) => (
                    <option key={opt} value={opt}>{opt}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs text-slate-400">Current Semester / Year</label>
                <select value={semester} onChange={(e) => setSemester(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white">
                  {[...new Set([semester, ...SEMESTER_OPTIONS].filter(Boolean))].map((opt) => (
                    <option key={opt} value={opt}>{opt}</option>
                  ))}
                </select>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="text-xs text-slate-400">Current Company</label>
                  <input value={company} onChange={(e) => setCompany(e.target.value)} placeholder="Enter company name" className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white" />
                </div>
                <div>
                  <label className="text-xs text-slate-400">Current Job Role</label>
                  <select value={currentRole} onChange={(e) => setCurrentRole(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white">
                    {[...new Set([currentRole, ...CURRENT_PRO_ROLES].filter(Boolean))].map((opt) => (
                      <option key={opt} value={opt}>{opt}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs text-slate-400">Years Experience</label>
                  <input type="number" step="0.5" value={yoe} onChange={(e) => setYoe(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white" />
                </div>
              </div>
              <div>
                <label className="text-xs text-slate-400">Desired Career Transition</label>
                <select value={transition} onChange={(e) => setTransition(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white">
                  {[...new Set([transition, ...CAREER_TRANSITION_OPTIONS].filter(Boolean))].map((opt) => (
                    <option key={opt} value={opt}>{opt}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs text-slate-400">Career Goals</label>
                <textarea rows={2} value={careerGoals} onChange={(e) => setCareerGoals(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white" />
              </div>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="text-xs text-slate-400">Technical Skills</label>
              <SkillMultiSelect
                domain={targetRole || "Software Development Engineer (SDE)"}
                selectedSkills={selectedSkills}
                onChange={setSelectedSkills}
              />
            </div>
            <div>
              <label className="text-xs text-slate-400">Interview Difficulty</label>
              <select
                value={preferredDifficulty}
                onChange={(e) => setPreferredDifficulty(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              >
                <option value="beginner">Beginner</option>
                <option value="intermediate">Intermediate</option>
                <option value="advanced">Advanced</option>
                <option value="expert">Expert</option>
              </select>
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            <span>Save Profile</span>
          </button>
        </form>

        <div className="lg:col-span-5 space-y-6">
          <form onSubmit={handlePasswordChange} className="glass-card p-6 space-y-3">
            <h2 className="text-sm font-bold flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-indigo-400" />
              <span>Change Password</span>
            </h2>
            <input
              type="password"
              required
              placeholder="Current password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
            />
            <input
              type="password"
              required
              minLength={8}
              placeholder="New password (min 8 chars)"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
            />
            <button
              type="submit"
              className="rounded-xl border border-slate-700 px-4 py-2 text-xs font-semibold hover:bg-slate-800"
            >
              Update Password
            </button>
          </form>

          <div className="glass-card p-6 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold flex items-center gap-2">
                <Bell className="h-4 w-4 text-amber-400" />
                <span>Notifications</span>
              </h2>
              <button
                onClick={markAllRead}
                className="inline-flex items-center gap-1 text-xs text-indigo-400 hover:underline"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Mark all read
              </button>
            </div>
            <div className="space-y-2 max-h-72 overflow-y-auto">
              {notifications.length === 0 ? (
                <p className="text-xs text-slate-400 py-4 text-center">No notifications yet.</p>
              ) : (
                notifications.map((n) => (
                  <div
                    key={n.id}
                    className={`rounded-xl border p-3 text-xs ${
                      n.is_read ? "border-slate-800 opacity-60" : "border-indigo-500/30 bg-indigo-500/10"
                    }`}
                  >
                    <div className="font-semibold">{n.title}</div>
                    <p className="mt-0.5 text-slate-400">{n.message}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </Layout>
  );
}
