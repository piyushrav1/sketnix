import crypto from "node:crypto";

export function generateEmailOtp() {
  return String(crypto.randomInt(100000, 1000000));
}

export function hashOtp(code) {
  return crypto.createHash("sha256").update(String(code || "").trim()).digest("hex");
}

async function sendEmail({ to, subject, html, devLabel }) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM || "Sketnix <onboarding@resend.dev>";

  if (!apiKey) {
    if (process.env.NODE_ENV !== "production") {
      console.log(devLabel);
      return { sent: true, devFallback: true };
    }
    throw new Error("RESEND_API_KEY is required in production to send emails");
  }

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ from, to: [to], subject, html })
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Email send failed: ${res.status} ${errText}`);
  }

  return { sent: true, devFallback: false };
}

export async function sendVerificationEmail({ to, name, code }) {
  return sendEmail({
    to,
    subject: `${code} is your Sketnix verification code`,
    devLabel: `[Sketnix Dev OTP] Verification code for ${to}: ${code}`,
    html: `
      <div style="font-family:system-ui,-apple-system,sans-serif;max-width:460px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:16px">
        <h2 style="margin:0 0 8px;color:#0f172a">Verify your Sketnix email</h2>
        <p style="margin:0 0 20px;color:#475569;font-size:14px">Hi ${escapeHtml(name || "there")}, enter this 6-digit code to activate your account. It expires in 10 minutes.</p>
        <div style="font-size:32px;font-weight:700;letter-spacing:8px;text-align:center;padding:16px;background:#f0fdfa;color:#0f766e;border-radius:12px">${code}</div>
      </div>
    `
  });
}

export async function sendPasswordResetEmail({ to, name, code }) {
  return sendEmail({
    to,
    subject: `${code} is your Sketnix password reset code`,
    devLabel: `[Sketnix Dev Reset OTP] Password reset code for ${to}: ${code}`,
    html: `
      <div style="font-family:system-ui,-apple-system,sans-serif;max-width:460px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:16px">
        <h2 style="margin:0 0 8px;color:#0f172a">Reset your Sketnix password</h2>
        <p style="margin:0 0 20px;color:#475569;font-size:14px">Hi ${escapeHtml(name || "there")}, enter this 6-digit code to set a new password. It expires in 10 minutes.</p>
        <div style="font-size:32px;font-weight:700;letter-spacing:8px;text-align:center;padding:16px;background:#f0fdfa;color:#0f766e;border-radius:12px">${code}</div>
      </div>
    `
  });
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

