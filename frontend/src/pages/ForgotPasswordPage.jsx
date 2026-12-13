import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Loader2, ShieldCheck } from "lucide-react";
import { apiClient, getApiErrorMessage } from "../api/client";
import { useToast } from "../context/ToastContext";

export default function ForgotPasswordPage() {
  const { addToast } = useToast();
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [step, setStep] = useState("request");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const requestReset = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const { data } = await apiClient.post("/auth/forgot-password", { email });
      if (data.reset_token) {
        setResetToken(data.reset_token);
      }
      addToast(data.message, "info");
      setStep("reset");
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const submitNewPassword = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await apiClient.post("/auth/reset-password", {
        reset_token: resetToken,
        new_password: newPassword,
      });
      addToast("Password reset successful! Please sign in.", "success");
      navigate("/login");
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-950 px-4 text-slate-100">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center">
          <Link to="/" className="inline-flex items-center gap-2 text-xl font-bold">
            <ShieldCheck className="h-7 w-7 text-indigo-400" />
            <span>PrepVault</span>
          </Link>
          <h1 className="mt-4 text-2xl font-bold">Password Recovery</h1>
        </div>

        <div className="glass-card p-6 space-y-4">
          {error && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {error}
            </div>
          )}

          {step === "request" ? (
            <form onSubmit={requestReset} className="space-y-4">
              <div>
                <label className="text-xs font-semibold text-slate-400">Account Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500"
              >
                {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>Request Reset Token</span>
              </button>
            </form>
          ) : (
            <form onSubmit={submitNewPassword} className="space-y-4">
              <div>
                <label className="text-xs font-semibold text-slate-400">Reset Token</label>
                <input
                  required
                  value={resetToken}
                  onChange={(e) => setResetToken(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-mono text-white"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-400">New Password (min 8 chars)</label>
                <input
                  type="password"
                  minLength={8}
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500"
              >
                {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>Update Password</span>
              </button>
            </form>
          )}
        </div>

        <div className="text-center text-xs text-slate-400">
          <Link to="/login" className="text-indigo-400 hover:underline">
            Return to Login
          </Link>
        </div>
      </div>
    </div>
  );
}
