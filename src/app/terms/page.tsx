import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, FileText } from "lucide-react";

export const metadata: Metadata = {
  title: "Terms of Service | Sketnix",
  description: "Terms and conditions governing the use of the Sketnix collaborative whiteboard platform."
};

const EFFECTIVE_DATE = "November 28, 2026";

export default function TermsOfServicePage() {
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
            <Link href="/privacy" className="text-slate-600 hover:text-teal-700">
              Privacy Policy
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
              <FileText className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-950 md:text-3xl">Terms of Service</h1>
              <p className="mt-1 text-xs font-medium text-slate-500">Effective Date: {EFFECTIVE_DATE}</p>
            </div>
          </div>

          <div className="space-y-7 text-sm leading-relaxed text-slate-600">
            <section>
              <h2 className="mb-2 text-base font-bold text-slate-900">1. Acceptance of Terms</h2>
              <p>
                By accessing or using Sketnix (<span className="font-medium text-slate-800">sketnix.piyushravi.in</span>),
                whether as a registered user or a guest, you agree to be bound by these Terms of Service and our{" "}
                <Link href="/privacy" className="font-semibold text-teal-700 hover:underline">
                  Privacy Policy
                </Link>
                . If you do not agree, do not use the service.
              </p>
            </section>

            <section>
              <h2 className="mb-2 text-base font-bold text-slate-900">2. Accounts, Verification &amp; Security</h2>
              <ul className="list-disc space-y-2 pl-5">
                <li>
                  <strong className="text-slate-800">Accurate Registration:</strong> Email/password accounts require a
                  valid, non-disposable email address verified via a 6-digit one-time code and a strong password meeting
                  our complexity requirements.
                </li>
                <li>
                  <strong className="text-slate-800">Credential Responsibility:</strong> You are responsible for
                  maintaining the confidentiality of your password and session, and for all activity conducted under your
                  account.
                </li>
                <li>
                  <strong className="text-slate-800">Guest Mode:</strong> Guest sessions are intended for quick
                  collaboration and may not preserve board ownership across cleared cookies or expired sessions.
                </li>
              </ul>
            </section>

            <section>
              <h2 className="mb-2 text-base font-bold text-slate-900">3. Shared Rooms &amp; Collaboration</h2>
              <p>
                Whiteboard rooms in Sketnix are accessed via 6-digit room codes. Anyone with the room code can view,
                draw, and chat in that room. Do not share confidential, regulated, or sensitive personal data in
                shared rooms unless you control who has the room code. Only the room owner may permanently delete a
                room.
              </p>
            </section>

            <section>
              <h2 className="mb-2 text-base font-bold text-slate-900">4. Acceptable Use</h2>
              <p>You agree not to:</p>
              <ul className="mt-2 list-disc space-y-1.5 pl-5">
                <li>
                  Attempt to bypass rate limits, brute-force authentication, probe for vulnerabilities, or disrupt the
                  platform via denial-of-service or automated flooding.
                </li>
                <li>
                  Upload or broadcast malicious payloads, phishing links, unlawful content, harassment, or content that
                  infringes third-party intellectual property rights.
                </li>
                <li>Impersonate other users or falsify room ownership.</li>
              </ul>
            </section>

            <section>
              <h2 className="mb-2 text-base font-bold text-slate-900">5. Intellectual Property &amp; User Content</h2>
              <p>
                You retain ownership of the diagrams, drawings, notes, and text you create on Sketnix. By creating
                content in a shared room, you grant Sketnix a limited license to store, process, and transmit that
                content to collaborators in your room. The Sketnix name, interface, and source code remain the property
                of their respective owner.
              </p>
            </section>

            <section>
              <h2 className="mb-2 text-base font-bold text-slate-900">6. Service Availability &amp; Termination</h2>
              <p>
                We strive to keep Sketnix reliable, but the service is provided on an &ldquo;as is&rdquo; and &ldquo;as
                available&rdquo; basis. We may suspend or terminate accounts or rooms that violate these Terms or pose a
                security risk to the platform or its users.
              </p>
            </section>

            <section>
              <h2 className="mb-2 text-base font-bold text-slate-900">7. Limitation of Liability</h2>
              <p>
                To the maximum extent permitted by applicable law, Sketnix and its operators shall not be liable for any
                indirect, incidental, special, consequential, or punitive damages, or any loss of data, profits, or
                revenues arising out of your use or inability to use the service.
              </p>
            </section>

            <section>
              <h2 className="mb-2 text-base font-bold text-slate-900">8. Contact</h2>
              <p>
                Questions about these Terms can be sent to{" "}
                <a href="mailto:support@piyushravi.in" className="font-semibold text-teal-700 hover:underline">
                  support@piyushravi.in
                </a>
                .
              </p>
            </section>
          </div>
        </article>
      </div>
    </main>
  );
}

