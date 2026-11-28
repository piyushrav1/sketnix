"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Check, Eye, EyeOff, KeyRound, Loader2, MailCheck, UserCheck } from "lucide-react";
import { validateEmailFormat } from "@/lib/emailValidation";
import { validatePasswordStrength } from "@/lib/passwordValidation";
import { ConfirmModal } from "@/components/QuickModals";

const OAUTH_ERRORS: Record<string, string> = {
  google_not_configured: "Google Sign-In is not configured yet. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in environment variables.",
  oauth_failed: "Google sign-in could not be verified. Please try again.",
  oauth_token_failed: "Could not complete Google authentication. Please try again.",
  oauth_token_missing: "Google authentication did not return an access token.",
  oauth_profile_failed: "Could not fetch your Google profile.",
  email_not_verified: "Your Google email must be verified to sign in.",
  oauth_error: "Something went wrong during Google sign-in."
};

export function AuthForm({
  mode,
  redirectTo = "/",
  initialError = ""
}: {
  mode: "login" | "signup";
  redirectTo?: string;
  initialError?: string;
}) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState<"submit" | "guest" | "verify" | "resend" | "forgot" | "reset" | null>(null);
  const [error, setError] = useState(OAUTH_ERRORS[initialError] || initialError);
  const [notice, setNotice] = useState("");
  const [popupModal, setPopupModal] = useState<{ title: string; description: string } | null>(null);
  const [verifyEmail, setVerifyEmail] = useState<string | null>(null);
  const [resetStage, setResetStage] = useState<"email" | "code" | null>(null);
  const [resetEmail, setResetEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [resendCooldown, setResendCooldown] = useState(0);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = setTimeout(() => setResendCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [resendCooldown]);

  const safeRedirect =
    redirectTo.startsWith("/") && !redirectTo.startsWith("//") && !redirectTo.startsWith("/\\")
      ? redirectTo
      : "/";

  const pwStrength = validatePasswordStrength(resetStage === "code" ? newPassword : password, resetStage === "code" ? resetEmail : email);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");

    if (mode === "signup" && name.trim().length < 2) {
      setPopupModal({
        title: "Invalid Display Name",
        description: "Display name must be at least 2 characters."
      });
      return;
    }

    const emailCheck = validateEmailFormat(email);
    if (!emailCheck.valid) {
      setPopupModal({
        title: "Invalid Email Address",
        description: emailCheck.reason || "Please enter a valid email address."
      });
      return;
    }

    if (mode === "signup" && !pwStrength.valid) {
      setPopupModal({
        title: "Password Requirement",
        description: pwStrength.reason || "Please choose a stronger password."
      });
      return;
    }

    setBusy("submit");

    try {
      const endpoint = mode === "signup" ? "/api/auth/register" : "/api/auth/login";
      const payload = mode === "signup" ? { name, email, password } : { email, password };
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (data.requiresVerification) {
        setVerifyEmail(data.email || email.trim().toLowerCase());
        setOtpCode("");
        setResendCooldown(60);
        setBusy(null);
        return;
      }
      if (!res.ok) {
        const msg = data.error || "Authentication failed";
        if (res.status === 400 && msg.toLowerCase().includes("email")) {
          setPopupModal({ title: "Invalid Email Address", description: msg });
        } else if (res.status === 400 && msg.toLowerCase().includes("password")) {
          setPopupModal({ title: "Password Requirement", description: msg });
        } else {
          setError(msg);
        }
        setBusy(null);
        return;
      }
      router.push(safeRedirect);
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
      setBusy(null);
    }
  }

  async function continueAsGuest() {
    setError("");
    setBusy("guest");
    try {
      const res = await fetch("/api/auth/guest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim() || "Guest" })
      });
      if (!res.ok) throw new Error("Could not start guest session");
      router.push(safeRedirect);
      router.refresh();
    } catch {
      setError("Could not start guest session");
      setBusy(null);
    }
  }

  async function handleVerifyOtp(e: FormEvent) {
    e.preventDefault();
    if (!verifyEmail) return;
    setError("");
    setBusy("verify");
    try {
      const res = await fetch("/api/auth/verify-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: verifyEmail, code: otpCode })
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Verification failed");
        setBusy(null);
        return;
      }
      router.push(safeRedirect);
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
      setBusy(null);
    }
  }

  async function handleResendOtp() {
    if (!verifyEmail || resendCooldown > 0) return;
    setError("");
    setBusy("resend");
    try {
      const res = await fetch("/api/auth/resend-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: verifyEmail })
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not resend code");
      } else {
        setResendCooldown(60);
      }
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setBusy(null);
    }
  }

  async function handleSendResetCode(e: FormEvent) {
    e.preventDefault();
    setError("");
    setNotice("");
    const emailCheck = validateEmailFormat(resetEmail);
    if (!emailCheck.valid) {
      setPopupModal({
        title: "Invalid Email Address",
        description: emailCheck.reason || "Please enter a valid email address."
      });
      return;
    }
    setBusy("forgot");
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: resetEmail })
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not send reset code");
        setBusy(null);
        return;
      }
      setResetStage("code");
      setOtpCode("");
      setNewPassword("");
      setResendCooldown(60);
      setBusy(null);
    } catch {
      setError("Network error. Please try again.");
      setBusy(null);
    }
  }

  async function handleResetPassword(e: FormEvent) {
    e.preventDefault();
    setError("");
    if (otpCode.length !== 6) {
      setError("Enter the 6-digit reset code");
      return;
    }
    if (!pwStrength.valid) {
      setPopupModal({
        title: "Password Requirement",
        description: pwStrength.reason || "Please choose a stronger password."
      });
      return;
    }
    setBusy("reset");
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: resetEmail, code: otpCode, password: newPassword })
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not reset password");
        setBusy(null);
        return;
      }
      setResetStage(null);
      setEmail(resetEmail);
      setPassword("");
      setNotice("Password updated! Please sign in with your new password.");
      setBusy(null);
    } catch {
      setError("Network error. Please try again.");
      setBusy(null);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f5f7fb] px-4 py-10">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-7 shadow-soft">
        <div className="mb-6 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-600 text-sm font-bold text-white">
              S
            </span>
            <span className="text-lg font-bold tracking-tight text-slate-900">Sketnix</span>
          </Link>
          <span className="rounded-full bg-teal-50 px-2.5 py-0.5 text-[11px] font-semibold text-teal-700">
            {verifyEmail ? "Verify Email" : resetStage ? "Reset Password" : mode === "signup" ? "Create Account" : "Welcome Back"}
          </span>
        </div>

        {resetStage ? (
          <div>
            <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-teal-50 text-teal-600">
              <KeyRound className="h-5 w-5" />
            </div>
            <h1 className="text-2xl font-semibold text-slate-950">
              {resetStage === "email" ? "Forgot your password?" : "Set a new password"}
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              {resetStage === "email"
                ? "Enter your account email and we'll send a 6-digit reset code."
                : `Enter the 6-digit code sent to ${resetEmail.trim().toLowerCase()} and choose a strong password.`}
            </p>

            {resetStage === "email" ? (
              <form onSubmit={handleSendResetCode} noValidate className="mt-5 space-y-4">
                <div>
                  <label className="text-xs font-semibold text-slate-700" htmlFor="reset-email">
                    Email address
                  </label>
                  <input
                    id="reset-email"
                    type="email"
                    autoFocus
                    value={resetEmail}
                    onChange={(e) => setResetEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="mt-1 h-11 w-full rounded-xl border border-slate-300 px-3 text-sm outline-none transition focus:border-teal-600 focus:ring-4 focus:ring-teal-100"
                  />
                </div>
                {error ? (
                  <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-600">{error}</p>
                ) : null}
                <button
                  type="submit"
                  disabled={busy !== null}
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-teal-600 text-sm font-semibold text-white transition hover:bg-teal-700 disabled:opacity-60"
                >
                  {busy === "forgot" && <Loader2 className="h-4 w-4 animate-spin" />}
                  Send Reset Code
                </button>
              </form>
            ) : (
              <form onSubmit={handleResetPassword} noValidate className="mt-5 space-y-4">
                <div>
                  <label className="text-xs font-semibold text-slate-700" htmlFor="reset-otp">
                    6-digit reset code
                  </label>
                  <input
                    id="reset-otp"
                    autoFocus
                    inputMode="numeric"
                    maxLength={6}
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    placeholder="123456"
                    className="mt-1 h-12 w-full rounded-xl border border-slate-300 px-3 text-center font-mono text-2xl tracking-[0.4em] outline-none transition focus:border-teal-600 focus:ring-4 focus:ring-teal-100"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700" htmlFor="reset-password">
                    New password
                  </label>
                  <div className="relative mt-1">
                    <input
                      id="reset-password"
                      type={showPassword ? "text" : "password"}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="At least 8 characters"
                      className="h-11 w-full rounded-xl border border-slate-300 pl-3 pr-10 text-sm outline-none transition focus:border-teal-600 focus:ring-4 focus:ring-teal-100"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700"
                      aria-label={showPassword ? "Hide password" : "Show password"}
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  <div className="mt-2 flex items-center gap-1.5">
                    {[1, 2, 3, 4].map((bar) => (
                      <div
                        key={bar}
                        className={`h-1.5 flex-1 rounded-full transition-colors ${
                          pwStrength.score >= bar
                            ? pwStrength.score <= 1
                              ? "bg-rose-500"
                              : pwStrength.score === 2
                                ? "bg-amber-500"
                                : pwStrength.score === 3
                                  ? "bg-teal-400"
                                  : "bg-teal-600"
                            : "bg-slate-200"
                        }`}
                      />
                    ))}
                    {newPassword.length > 0 && (
                      <span className="ml-1 text-[10px] font-semibold text-slate-500">{pwStrength.label}</span>
                    )}
                  </div>
                </div>
                {error ? (
                  <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-600">{error}</p>
                ) : null}
                <button
                  type="submit"
                  disabled={busy !== null}
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-teal-600 text-sm font-semibold text-white transition hover:bg-teal-700 disabled:opacity-60"
                >
                  {busy === "reset" && <Loader2 className="h-4 w-4 animate-spin" />}
                  Update Password
                </button>
              </form>
            )}

            <div className="mt-4 flex items-center justify-between text-xs">
              <button
                type="button"
                onClick={() => {
                  setResetStage(null);
                  setError("");
                }}
                className="flex items-center gap-1 font-medium text-slate-500 hover:text-slate-800"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to sign in
              </button>
              {resetStage === "code" && (
                <button
                  type="button"
                  onClick={handleSendResetCode}
                  disabled={resendCooldown > 0 || busy !== null}
                  className="font-semibold text-teal-700 hover:underline disabled:text-slate-400 disabled:no-underline"
                >
                  {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : "Resend code"}
                </button>
              )}
            </div>
          </div>
        ) : verifyEmail ? (
          <div>
            <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-teal-50 text-teal-600">
              <MailCheck className="h-5 w-5" />
            </div>
            <h1 className="text-2xl font-semibold text-slate-950">Check your inbox</h1>
            <p className="mt-1 text-sm text-slate-500">
              We sent a 6-digit verification code to <span className="font-semibold text-slate-800">{verifyEmail}</span>.
            </p>

            <form onSubmit={handleVerifyOtp} className="mt-5 space-y-4">
              <input
                autoFocus
                inputMode="numeric"
                maxLength={6}
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                placeholder="123456"
                className="h-12 w-full rounded-xl border border-slate-300 px-3 text-center font-mono text-2xl tracking-[0.4em] outline-none transition focus:border-teal-600 focus:ring-4 focus:ring-teal-100"
              />

              {error ? (
                <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-600">{error}</p>
              ) : null}

              <button
                type="submit"
                disabled={busy !== null || otpCode.length !== 6}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-teal-600 text-sm font-semibold text-white transition hover:bg-teal-700 disabled:opacity-60"
              >
                {busy === "verify" && <Loader2 className="h-4 w-4 animate-spin" />}
                Verify &amp; Continue
              </button>
            </form>

            <div className="mt-4 flex items-center justify-between text-xs">
              <button
                type="button"
                onClick={() => {
                  setVerifyEmail(null);
                  setError("");
                }}
                className="flex items-center gap-1 font-medium text-slate-500 hover:text-slate-800"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back
              </button>
              <button
                type="button"
                onClick={handleResendOtp}
                disabled={resendCooldown > 0 || busy !== null}
                className="font-semibold text-teal-700 hover:underline disabled:text-slate-400 disabled:no-underline"
              >
                {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : "Resend code"}
              </button>
            </div>
          </div>
        ) : (
          <>

        <h1 className="text-2xl font-semibold text-slate-950">
          {mode === "signup" ? "Create your Sketnix account" : "Sign in to Sketnix"}
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          {mode === "signup"
            ? "Save boards, manage room ownership, and collaborate in real time."
            : "Access your saved boards or jump straight in as a guest."}
        </p>

        {/* Google OAuth */}
        <a
          href={`/api/auth/google?redirect=${encodeURIComponent(safeRedirect)}`}
          className="mt-5 flex h-11 w-full items-center justify-center gap-2.5 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-800 transition hover:bg-slate-50"
        >
          <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
            <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
            <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z" />
            <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z" />
            <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z" />
          </svg>
          Continue with Google
        </a>

        <div className="my-5 flex items-center gap-3">
          <div className="h-px flex-1 bg-slate-200" />
          <span className="text-xs font-medium text-slate-400">or with email</span>
          <div className="h-px flex-1 bg-slate-200" />
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-3.5">
          {mode === "signup" && (
            <div>
              <label className="text-xs font-semibold text-slate-700" htmlFor="auth-name">
                Display name
              </label>
              <input
                id="auth-name"
                required
                minLength={2}
                maxLength={32}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ada Lovelace"
                className="mt-1 h-11 w-full rounded-xl border border-slate-300 px-3 text-sm outline-none transition focus:border-teal-600 focus:ring-4 focus:ring-teal-100"
              />
            </div>
          )}

          <div>
            <label className="text-xs font-semibold text-slate-700" htmlFor="auth-email">
              Email address
            </label>
            <input
              id="auth-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="mt-1 h-11 w-full rounded-xl border border-slate-300 px-3 text-sm outline-none transition focus:border-teal-600 focus:ring-4 focus:ring-teal-100"
            />
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-700" htmlFor="auth-password">
                Password
              </label>
              {mode === "login" && (
                <button
                  type="button"
                  onClick={() => {
                    setError("");
                    setNotice("");
                    setResetEmail(email);
                    setResetStage("email");
                  }}
                  className="text-xs font-semibold text-teal-700 hover:underline"
                >
                  Forgot password?
                </button>
              )}
            </div>
            <div className="relative mt-1">
              <input
                id="auth-password"
                type={showPassword ? "text" : "password"}
                required
                minLength={8}
                maxLength={128}
                autoComplete={mode === "signup" ? "new-password" : "current-password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === "signup" ? "At least 8 characters" : "Enter your password"}
                className="h-11 w-full rounded-xl border border-slate-300 pl-3 pr-10 text-sm outline-none transition focus:border-teal-600 focus:ring-4 focus:ring-teal-100"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700"
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {mode === "signup" && (
              <div className="mt-2 space-y-1.5">
                <div className="flex items-center gap-1.5">
                  {[1, 2, 3, 4].map((bar) => (
                    <div
                      key={bar}
                      className={`h-1.5 flex-1 rounded-full transition-colors ${
                        pwStrength.score >= bar
                          ? pwStrength.score <= 1
                            ? "bg-rose-500"
                            : pwStrength.score === 2
                              ? "bg-amber-500"
                              : pwStrength.score === 3
                                ? "bg-teal-400"
                                : "bg-teal-600"
                          : "bg-slate-200"
                      }`}
                    />
                  ))}
                  {password.length > 0 && (
                    <span className="ml-1 text-[10px] font-semibold text-slate-500">{pwStrength.label}</span>
                  )}
                </div>
                <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px]">
                  {[
                    ["8+ chars", pwStrength.checks.length],
                    ["A–Z", pwStrength.checks.upper],
                    ["a–z", pwStrength.checks.lower],
                    ["0–9", pwStrength.checks.number],
                    ["!@#$", pwStrength.checks.special]
                  ].map(([label, ok]) => (
                    <span key={String(label)} className={`flex items-center gap-1 ${ok ? "font-medium text-teal-700" : "text-slate-400"}`}>
                      <Check className={`h-3 w-3 ${ok ? "opacity-100" : "opacity-30"}`} />
                      {label}
                    </span>
                  ))}
                </div>
                {!pwStrength.valid &&
                  pwStrength.checks.length &&
                  pwStrength.checks.upper &&
                  pwStrength.checks.lower &&
                  pwStrength.checks.number &&
                  pwStrength.checks.special &&
                  pwStrength.reason && (
                    <p className="text-[11px] font-medium text-rose-600">{pwStrength.reason}</p>
                  )}
              </div>
            )}
          </div>

          {notice ? (
            <p className="rounded-lg bg-teal-50 px-3 py-2 text-xs font-medium text-teal-700">{notice}</p>
          ) : null}

          {error ? (
            <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-600">{error}</p>
          ) : null}

          <button
            type="submit"
            disabled={busy !== null}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-slate-950 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
          >
            {busy === "submit" && <Loader2 className="h-4 w-4 animate-spin" />}
            {mode === "signup" ? "Create account" : "Sign in"}
          </button>
        </form>

        <button
          type="button"
          onClick={continueAsGuest}
          disabled={busy !== null}
          className="mt-3 flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-60"
        >
          {busy === "guest" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <UserCheck className="h-3.5 w-3.5 text-teal-600" />}
          Continue as Guest
        </button>

        <p className="mt-5 text-center text-xs text-slate-500">
          {mode === "signup" ? (
            <>
              Already have an account?{" "}
              <Link href={`/login?redirect=${encodeURIComponent(safeRedirect)}`} className="font-semibold text-teal-700 hover:underline">
                Sign in
              </Link>
            </>
          ) : (
            <>
              New to Sketnix?{" "}
              <Link href={`/signup?redirect=${encodeURIComponent(safeRedirect)}`} className="font-semibold text-teal-700 hover:underline">
                Create an account
              </Link>
            </>
          )}
        </p>
          </>
        )}

        <p className="mt-5 border-t border-slate-100 pt-4 text-center text-[11px] text-slate-400">
          By continuing, you agree to our{" "}
          <Link href="/terms" className="font-medium text-slate-600 hover:text-teal-700 hover:underline">
            Terms of Service
          </Link>{" "}
          and{" "}
          <Link href="/privacy" className="font-medium text-slate-600 hover:text-teal-700 hover:underline">
            Privacy Policy
          </Link>
          .
        </p>
      </div>

      <ConfirmModal
        open={popupModal !== null}
        title={popupModal?.title || "Validation Error"}
        description={popupModal?.description || ""}
        confirmLabel="OK"
        cancelLabel=""
        onConfirm={() => {}}
        onClose={() => setPopupModal(null)}
      />
    </main>
  );
}

