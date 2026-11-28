import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import { connectMongo } from "@/server/db";
import { User } from "@/server/models";
import { getClientIp } from "@/server/auth";
import { checkRateLimit } from "@/server/rateLimit";
import { validatePasswordStrength } from "@/lib/passwordValidation";
import { hashOtp } from "@/server/mailer";

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const limit = checkRateLimit(`reset-pw:${ip}`, 10, 15 * 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many reset attempts. Please try again later." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSec) } }
    );
  }

  let body: { email?: string; code?: string; password?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const email = String(body.email || "").trim().toLowerCase();
  const code = String(body.code || "").replace(/\D/g, "");
  const password = String(body.password || "");

  if (!email || code.length !== 6) {
    return NextResponse.json({ error: "Enter the 6-digit reset code" }, { status: 400 });
  }

  const pwCheck = validatePasswordStrength(password, email);
  if (!pwCheck.valid) {
    return NextResponse.json({ error: pwCheck.reason || "Password is too weak" }, { status: 400 });
  }

  await connectMongo();
  const user = await User.findOne({ email }).select("+passwordResetCodeHash");
  if (!user || user.provider !== "credentials" || !user.emailVerified) {
    return NextResponse.json({ error: "Invalid or expired reset code" }, { status: 400 });
  }

  if (
    !user.passwordResetCodeHash ||
    !user.passwordResetExpiresAt ||
    user.passwordResetExpiresAt.getTime() < Date.now()
  ) {
    return NextResponse.json({ error: "Reset code expired. Please request a new code." }, { status: 400 });
  }

  if ((user.passwordResetAttempts || 0) >= 5) {
    return NextResponse.json({ error: "Too many incorrect attempts. Please request a new code." }, { status: 429 });
  }

  const expectedBuf = Buffer.from(user.passwordResetCodeHash, "hex");
  const actualBuf = Buffer.from(hashOtp(code), "hex");
  const matched = expectedBuf.length === actualBuf.length && crypto.timingSafeEqual(expectedBuf, actualBuf);

  if (!matched) {
    await User.updateOne({ _id: user._id }, { $inc: { passwordResetAttempts: 1 } });
    return NextResponse.json({ error: "Incorrect reset code" }, { status: 400 });
  }

  const passwordHash = await bcrypt.hash(password, 12);
  await User.updateOne(
    { _id: user._id },
    {
      $set: {
        passwordHash,
        passwordResetCodeHash: null,
        passwordResetExpiresAt: null,
        passwordResetAttempts: 0,
        failedLoginAttempts: 0,
        lockUntil: null
      },
      $inc: { tokenVersion: 1 }
    }
  );

  return NextResponse.json({ ok: true });
}

