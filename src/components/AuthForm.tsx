"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Loader2, UserCheck } from "lucide-react";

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
  const [busy, setBusy] = useState<"submit" | "guest" | null>(null);
  const [error, setError] = useState(OAUTH_ERRORS[initialError] || initialError);

  const safeRedirect =
    redirectTo.startsWith("/") && !redirectTo.startsWith("//") && !redirectTo.startsWith("/\\")
      ? redirectTo
      : "/";

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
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
      if (!res.ok) {
        setError(data.error || "Authentication failed");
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
            {mode === "signup" ? "Create Account" : "Welcome Back"}
          </span>
        </div>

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

        <form onSubmit={handleSubmit} className="space-y-3.5">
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
            <label className="text-xs font-semibold text-slate-700" htmlFor="auth-password">
              Password
            </label>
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
          </div>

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
      </div>
    </main>
  );
}

