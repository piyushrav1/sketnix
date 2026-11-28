import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import { connectMongo } from "@/server/db";
import { User } from "@/server/models";
import { getClientIp, pickUserColor } from "@/server/auth";
import { checkRateLimit } from "@/server/rateLimit";
import { validateEmailFormat } from "@/lib/emailValidation";
import { validatePasswordStrength } from "@/lib/passwordValidation";
import { hasValidMxRecord } from "@/server/emailMx";
import { generateEmailOtp, hashOtp, sendVerificationEmail } from "@/server/mailer";

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const limit = checkRateLimit(`register:${ip}`, 5, 60 * 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many sign-up attempts. Please try again later." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSec) } }
    );
  }

  let body: { name?: string; email?: string; password?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const name = String(body.name || "").trim().slice(0, 32);
  const email = String(body.email || "").trim().toLowerCase();
  const password = String(body.password || "");

  if (name.length < 2) {
    return NextResponse.json({ error: "Display name must be at least 2 characters" }, { status: 400 });
  }
  const emailCheck = validateEmailFormat(email);
  if (!emailCheck.valid) {
    return NextResponse.json({ error: emailCheck.reason || "Please enter a valid email address." }, { status: 400 });
  }
  if (!(await hasValidMxRecord(email))) {
    return NextResponse.json(
      { error: "Please enter a valid email address — this domain cannot receive emails." },
      { status: 400 }
    );
  }
  const pwCheck = validatePasswordStrength(password, email);
  if (!pwCheck.valid) {
    return NextResponse.json({ error: pwCheck.reason || "Password is too weak" }, { status: 400 });
  }

  await connectMongo();

  const existing = await User.findOne({ email });
  if (existing && (existing.emailVerified || existing.provider !== "credentials")) {
    return NextResponse.json({ error: "An account with this email already exists" }, { status: 409 });
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const otp = generateEmailOtp();
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

  let user;
  let isNew = false;
  if (existing && !existing.emailVerified) {
    existing.name = name;
    existing.passwordHash = passwordHash;
    existing.emailVerificationCodeHash = hashOtp(otp);
    existing.emailVerificationExpiresAt = expiresAt;
    existing.emailVerificationAttempts = 0;
    user = await existing.save();
  } else {
    isNew = true;
    user = await User.create({
      name,
      email,
      passwordHash,
      color: pickUserColor(),
      provider: "credentials",
      emailVerified: false,
      emailVerificationCodeHash: hashOtp(otp),
      emailVerificationExpiresAt: expiresAt,
      emailVerificationAttempts: 0,
      tokenVersion: 0
    });
  }

  try {
    await sendVerificationEmail({ to: email, name, code: otp });
  } catch (err) {
    console.error("[Sketnix Mailer Error][register]", err);
    if (isNew) await User.deleteOne({ _id: user._id });
    return NextResponse.json(
      { error: "Could not send verification email. Please try again later." },
      { status: 502 }
    );
  }

  return NextResponse.json(
    {
      requiresVerification: true,
      email
    },
    { status: 201 }
  );
}
