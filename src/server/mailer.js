import crypto from "node:crypto";

export function generateEmailOtp() {
  return String(crypto.randomInt(100000, 1000000));
}

export function hashOtp(code) {
  return crypto.createHash("sha256").update(String(code || "").trim()).digest("hex");
}

async function sendEmail({ to, subject, html, text, devLabel }) {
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
    body: JSON.stringify({ from, to: [to], subject, html, text })
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Email send failed: ${res.status} ${errText}`);
  }

  return { sent: true, devFallback: false };
}

function renderEmailTemplate({ badge, heading, greetingName, intro, code, securityNote }) {
  const safeName = escapeHtml(greetingName || "there");
  return `
    <!DOCTYPE html>
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width,initial-scale=1" />
        <title>${escapeHtml(heading)}</title>
      </head>
      <body style="margin:0;padding:0;background-color:#f5f7fb;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f5f7fb;padding:36px 16px;">
          <tr>
            <td align="center">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:500px;background-color:#ffffff;border:1px solid #e2e8f0;border-radius:20px;overflow:hidden;box-shadow:0 10px 30px rgba(15,23,42,0.06);">
                <tr>
                  <td style="padding:24px 28px 20px;border-bottom:1px solid #f1f5f9;">
                    <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                      <tr>
                        <td style="vertical-align:middle;">
                          <span style="display:inline-block;width:32px;height:32px;line-height:32px;text-align:center;border-radius:9px;background-color:#0d9488;color:#ffffff;font-weight:800;font-size:15px;vertical-align:middle;">S</span>
                          <span style="display:inline-block;margin-left:9px;font-size:17px;font-weight:700;letter-spacing:-0.3px;color:#0f172a;vertical-align:middle;">Sketnix</span>
                        </td>
                        <td align="right" style="vertical-align:middle;">
                          <span style="display:inline-block;padding:4px 10px;border-radius:999px;background-color:#f0fdfa;border:1px solid #ccfbf1;color:#0f766e;font-size:11px;font-weight:700;">${escapeHtml(badge)}</span>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>

                <tr>
                  <td style="padding:28px 28px 24px;">
                    <h1 style="margin:0 0 10px;font-size:22px;line-height:1.3;font-weight:700;color:#0f172a;">${escapeHtml(heading)}</h1>
                    <p style="margin:0 0 22px;font-size:14px;line-height:1.6;color:#475569;">
                      Hi <strong style="color:#0f172a;">${safeName}</strong>, ${escapeHtml(intro)}
                    </p>

                    <div style="margin:0 0 18px;padding:20px 16px;background-color:#f0fdfa;border:1px solid #99f6e4;border-radius:14px;text-align:center;">
                      <div style="font-size:11px;font-weight:700;letter-spacing:1.4px;text-transform:uppercase;color:#0f766e;margin-bottom:8px;">One-Time Verification Code</div>
                      <div style="font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,monospace;font-size:34px;font-weight:800;letter-spacing:10px;color:#0f172a;padding-left:10px;">${escapeHtml(code)}</div>
                    </div>

                    <p style="margin:0 0 18px;font-size:12px;line-height:1.5;color:#64748b;text-align:center;">
                      This code expires in <strong style="color:#0f172a;">10 minutes</strong> and can only be used once.
                    </p>

                    <div style="padding:12px 14px;background-color:#f8fafc;border-left:3px solid #cbd5e1;border-radius:6px;font-size:12px;line-height:1.5;color:#475569;">
                      ${escapeHtml(securityNote)}
                    </div>
                  </td>
                </tr>

                <tr>
                  <td style="padding:16px 28px 22px;background-color:#f8fafc;border-top:1px solid #f1f5f9;text-align:center;">
                    <p style="margin:0 0 4px;font-size:12px;font-weight:600;color:#334155;">Sketnix Collaborative Whiteboard</p>
                    <p style="margin:0;font-size:11px;color:#94a3b8;">
                      <a href="https://sketnix.piyushravi.in" style="color:#0f766e;text-decoration:none;">sketnix.piyushravi.in</a>
                      &nbsp;·&nbsp;
                      <a href="https://sketnix.piyushravi.in/privacy" style="color:#64748b;text-decoration:none;">Privacy</a>
                      &nbsp;·&nbsp;
                      <a href="https://sketnix.piyushravi.in/terms" style="color:#64748b;text-decoration:none;">Terms</a>
                    </p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </body>
    </html>
  `;
}

export async function sendVerificationEmail({ to, name, code }) {
  return sendEmail({
    to,
    subject: `${code} is your Sketnix verification code`,
    devLabel: `[Sketnix Dev OTP] Verification code for ${to}: ${code}`,
    text: `Hi ${name || "there"},\n\nYour Sketnix email verification code is: ${code}\n\nThis code expires in 10 minutes. If you didn't create a Sketnix account, you can safely ignore this email.\n\n— Sketnix (https://sketnix.piyushravi.in)`,
    html: renderEmailTemplate({
      badge: "Verify Email",
      heading: "Confirm your email address",
      greetingName: name,
      intro: "enter the 6-digit code below to verify your email and activate your Sketnix account.",
      code,
      securityNote: "Didn't sign up for Sketnix? You can safely ignore this email — your address won't be activated without this code."
    })
  });
}

export async function sendPasswordResetEmail({ to, name, code }) {
  return sendEmail({
    to,
    subject: `${code} is your Sketnix password reset code`,
    devLabel: `[Sketnix Dev Reset OTP] Password reset code for ${to}: ${code}`,
    text: `Hi ${name || "there"},\n\nYour Sketnix password reset code is: ${code}\n\nThis code expires in 10 minutes. If you didn't request a password reset, you can safely ignore this email.\n\n— Sketnix (https://sketnix.piyushravi.in)`,
    html: renderEmailTemplate({
      badge: "Password Reset",
      heading: "Reset your Sketnix password",
      greetingName: name,
      intro: "enter the 6-digit code below to set a new password for your Sketnix account.",
      code,
      securityNote: "Didn't request a password reset? Ignore this email and your current password will remain unchanged. Never share this code with anyone."
    })
  });
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

