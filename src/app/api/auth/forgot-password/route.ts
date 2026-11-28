import { NextResponse } from "next/server";
import { connectMongo } from "@/server/db";
import { User } from "@/server/models";
import { getClientIp } from "@/server/auth";
import { checkRateLimit } from "@/server/rateLimit";
import { validateEmailFormat } from "@/lib/emailValidation";
import { generateEmailOtp, hashOtp, sendPasswordResetEmail } from "@/server/mailer";

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const ipLimit = checkRateLimit(`forgot-ip:${ip}`, 6, 60 * 60 * 1000);
  if (!ipLimit.allowed) {
    return NextResponse.json(
      { error: "Too many password reset requests. Please try again later." },
      { status: 429, headers: { "Retry-After": String(ipLimit.retryAfterSec) } }
    );
  }

  let body: { email?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const email = String(body.email || "").trim().toLowerCase();
  const emailCheck = validateEmailFormat(email);
  if (!emailCheck.valid) {
    return NextResponse.json({ error: emailCheck.reason || "Please enter a valid email address." }, { status: 400 });
  }

  const cooldown = checkRateLimit(`forgot-email:${email}`, 1, 60 * 1000);
  if (!cooldown.allowed) {
    return NextResponse.json(
      { error: `Please wait ${cooldown.retryAfterSec}s before requesting another code.` },
      { status: 429, headers: { "Retry-After": String(cooldown.retryAfterSec) } }
    );
  }

  await connectMongo();
  const user = await User.findOne({ email });
  if (!user || user.provider !== "credentials" || !user.emailVerified) {
    return NextResponse.json({ ok: true });
  }

  const otp = generateEmailOtp();
  await User.updateOne(
    { _id: user._id },
    {
      $set: {
        passwordResetCodeHash: hashOtp(otp),
        passwordResetExpiresAt: new Date(Date.now() + 10 * 60 * 1000),
        passwordResetAttempts: 0
      }
    }
  );

  try {
    await sendPasswordResetEmail({ to: email, name: user.name, code: otp });
  } catch (err) {
    console.error("[Sketnix Mailer Error][forgot]", err);
    return NextResponse.json({ error: "Could not send reset email. Please try again later." }, { status: 502 });
  }

  return NextResponse.json({ ok: true });
}

