import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ShieldCheck } from "lucide-react";

export const metadata: Metadata = {
  title: "Privacy Policy | Sketnix",
  description: "How Sketnix collects, uses, secures, and protects your account and collaborative board data."
};

const EFFECTIVE_DATE = "November 28, 2026";

export default function PrivacyPolicyPage() {
  return (
    <main className="min-h-screen bg-[#f5f7fb] px-5 py-8 text-slate-800">
      <div className="mx-auto max-w-3xl">
        <header className="mb-8 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-600 text-sm font-bold text-white shadow-sm">
              S
            </span>
            <span className="text-base font-bold tracking-tight text-slate-900">Sketnix</span>
          </Link>
          <div className="flex items-center gap-3 text-xs font-semibold">
            <Link href="/terms" className="text-slate-600 hover:text-teal-700">
              Terms of Service
            </Link>
            <Link
              href="/"
              className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-slate-700 transition hover:bg-slate-50"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to App
            </Link>
          </div>
        </header>

        <article className="rounded-2xl border border-slate-200 bg-white p-7 shadow-soft md:p-10">
          <div className="mb-6 flex items-center gap-3 border-b border-slate-100 pb-6">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-600">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-950 md:text-3xl">Privacy Policy</h1>
              <p className="mt-1 text-xs font-medium text-slate-500">Effective Date: {EFFECTIVE_DATE}</p>
            </div>
          </div>

          <div className="space-y-7 text-sm leading-relaxed text-slate-600">
            <section>
              <h2 className="mb-2 text-base font-bold text-slate-900">1. Overview</h2>
              <p>
                Sketnix (&ldquo;we,&rdquo; &ldquo;our,&rdquo; or &ldquo;us&rdquo;) operates the Sketnix collaborative
                whiteboard platform at <span className="font-medium text-slate-800">sketnix.piyushravi.in</span>. This
                Privacy Policy explains what information we collect, how we use and protect it, and what choices you
                have when using Sketnix as a registered user or guest.
              </p>
            </section>

            <section>
              <h2 className="mb-2 text-base font-bold text-slate-900">2. Information We Collect</h2>
              <ul className="list-disc space-y-2 pl-5">
                <li>
                  <strong className="text-slate-800">Account Information:</strong> When you create an account with
                  email and password, we collect your display name, email address, and a salted{" "}
                  <code className="rounded bg-slate-100 px-1 py-0.5 text-xs">bcryptjs</code> hash of your password
                  (never plaintext). When you sign in with Google, we receive your Google account identifier, verified
                  email address, display name, and profile avatar via OAuth 2.0 (<code className="rounded bg-slate-100 px-1 py-0.5 text-xs">openid</code>,{" "}
                  <code className="rounded bg-slate-100 px-1 py-0.5 text-xs">email</code>,{" "}
                  <code className="rounded bg-slate-100 px-1 py-0.5 text-xs">profile</code>).
                </li>
                <li>
                  <strong className="text-slate-800">Guest Sessions:</strong> If you use Guest Mode, we assign a
                  temporary server-generated identifier and your chosen display name so you can draw, chat, and manage
                  rooms you create during your session.
                </li>
                <li>
                  <strong className="text-slate-800">Board &amp; Collaboration Data:</strong> We store whiteboard
                  strokes, shapes, sticky notes, text, embedded images, links, snapshots, and room chat messages
                  associated with each 6-digit room code so collaborators can sync in real time and reload saved boards.
                </li>
                <li>
                  <strong className="text-slate-800">Security &amp; Rate-Limit Metadata:</strong> We process request IP
                  addresses in memory for rate limiting, brute-force protection, and abuse prevention, and store failed
                  login counters and lock timestamps on user accounts to protect against unauthorized access.
                </li>
              </ul>
            </section>

            <section>
              <h2 className="mb-2 text-base font-bold text-slate-900">3. How We Use Information</h2>
              <ul className="list-disc space-y-2 pl-5">
                <li>Authenticate users, verify email ownership via 6-digit one-time codes, and process password resets.</li>
                <li>Deliver real-time cursor, drawing, and chat synchronization inside whiteboard rooms.</li>
                <li>Enforce room ownership permissions (such as deleting a room) and display your saved boards.</li>
                <li>Detect, prevent, and mitigate spam, disposable-email abuse, brute-force attacks, and service disruptions.</li>
              </ul>
            </section>

            <section>
              <h2 className="mb-2 text-base font-bold text-slate-900">4. Cookies &amp; Session Security</h2>
              <p>
                Sketnix uses essential, first-party cookies only — we do not use advertising or cross-site tracking
                cookies:
              </p>
              <ul className="mt-2 list-disc space-y-1.5 pl-5">
                <li>
                  <code className="rounded bg-slate-100 px-1 py-0.5 text-xs">sketnix_session</code>: Signed{" "}
                  <code className="rounded bg-slate-100 px-1 py-0.5 text-xs">HttpOnly</code>,{" "}
                  <code className="rounded bg-slate-100 px-1 py-0.5 text-xs">SameSite=Lax</code> JWT cookie (marked{" "}
                  <code className="rounded bg-slate-100 px-1 py-0.5 text-xs">Secure</code> over HTTPS in production)
                  used to maintain your authenticated or guest session.
                </li>
                <li>
                  Short-lived OAuth PKCE cookies (<code className="rounded bg-slate-100 px-1 py-0.5 text-xs">sketnix_oauth_state</code>,{" "}
                  <code className="rounded bg-slate-100 px-1 py-0.5 text-xs">sketnix_oauth_verifier</code>,{" "}
                  <code className="rounded bg-slate-100 px-1 py-0.5 text-xs">sketnix_oauth_redirect</code>) used solely
                  during Google Sign-In and cleared immediately after callback.
                </li>
              </ul>
            </section>

            <section>
              <h2 className="mb-2 text-base font-bold text-slate-900">5. Third-Party Service Providers</h2>
              <p>We rely on trusted infrastructure providers strictly to operate Sketnix:</p>
              <ul className="mt-2 list-disc space-y-1.5 pl-5">
                <li>
                  <strong className="text-slate-800">MongoDB Atlas:</strong> Encrypted cloud database storage for user
                  profiles, rooms, strokes, snapshots, and messages.
                </li>
                <li>
                  <strong className="text-slate-800">Google OAuth 2.0:</strong> Optional federated sign-in when you
                  choose &ldquo;Continue with Google.&rdquo;
                </li>
                <li>
                  <strong className="text-slate-800">Resend:</strong> Transactional email delivery for 6-digit email
                  verification and password reset codes.
                </li>
              </ul>
            </section>

            <section>
              <h2 className="mb-2 text-base font-bold text-slate-900">6. Data Retention, Deletion &amp; Your Rights</h2>
              <p>
                Room owners can permanently delete any board they created at any time from the dashboard or inside the
                room, which removes the room along with its strokes, chat messages, and snapshots. Resetting your
                password or signing out of all devices immediately invalidates prior session tokens. You may request
                account export or deletion by contacting us at{" "}
                <a href="mailto:support@piyushravi.in" className="font-semibold text-teal-700 hover:underline">
                  support@piyushravi.in
                </a>
                .
              </p>
            </section>

            <section>
              <h2 className="mb-2 text-base font-bold text-slate-900">7. Children&apos;s Privacy &amp; Policy Updates</h2>
              <p>
                Sketnix is not directed to children under 13, and we do not knowingly collect personal information from
                children under 13. We may update this Privacy Policy from time to time; material changes will be
                reflected by updating the Effective Date above.
              </p>
            </section>
          </div>
        </article>
      </div>
    </main>
  );
}

