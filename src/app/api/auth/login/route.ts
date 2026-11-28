import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import { connectMongo } from "@/server/db";
import { User } from "@/server/models";
import {
  getClientIp,
  SESSION_COOKIE,
  sessionCookieOptions,
  signSessionToken
} from "@/server/auth";
import { checkRateLimit } from "@/server/rateLimit";
import { generateEmailOtp, hashOtp, sendVerificationEmail } from "@/server/mailer";

// Constant-time dummy hash used when user is not found to prevent email enumeration via timing
const DUMMY_HASH = "$2a$12$C6UzMDM.H6dfI/f/IKcEeO7eM2I8vQ9bH5mX5yKzP4N6lG8H1jK2m";

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const limit = checkRateLimit(`login:${ip}`, 10, 15 * 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many login attempts. Please try again later." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSec) } }
    );
  }

  let body: { email?: string; password?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const email = String(body.email || "").trim().toLowerCase();
  const password = String(body.password || "");

  if (!email || !password || password.length > 128) {
    return NextResponse.json({ error: "Invalid email or password" }, { status: 401 });
  }

  await connectMongo();

  const user = await User.findOne({ email }).select("+passwordHash");
  if (!user || !user.passwordHash) {
    await bcrypt.compare(password, DUMMY_HASH);
    return NextResponse.json({ error: "Invalid email or password" }, { status: 401 });
  }

  if (user.lockUntil && user.lockUntil.getTime() > Date.now()) {
    return NextResponse.json(
      { error: "Account temporarily locked due to failed attempts. Try again in a few minutes." },
      { status: 423 }
    );
  }

  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok) {
    const attempts = (user.failedLoginAttempts || 0) + 1;
    const lockUntil = attempts >= 5 ? new Date(Date.now() + 15 * 60 * 1000) : null;
    await User.updateOne(
      { _id: user._id },
      { $set: { failedLoginAttempts: attempts >= 5 ? 0 : attempts, lockUntil } }
    );
    return NextResponse.json({ error: "Invalid email or password" }, { status: 401 });
  }

  if (user.provider === "credentials" && !user.emailVerified) {
    const expired = !user.emailVerificationExpiresAt || user.emailVerificationExpiresAt.getTime() < Date.now();
    if (expired) {
      const otp = generateEmailOtp();
      await User.updateOne(
        { _id: user._id },
        {
          $set: {
            emailVerificationCodeHash: hashOtp(otp),
            emailVerificationExpiresAt: new Date(Date.now() + 10 * 60 * 1000),
            emailVerificationAttempts: 0
          }
        }
      );
      await sendVerificationEmail({ to: user.email, name: user.name, code: otp }).catch(() => {});
    }
    return NextResponse.json(
      { error: "Please verify your email address", requiresVerification: true, email: user.email },
      { status: 403 }
    );
  }

  await User.updateOne(
    { _id: user._id },
    { $set: { failedLoginAttempts: 0, lockUntil: null, lastLoginAt: new Date() } }
  );

  const token = await signSessionToken({
    id: user._id.toString(),
    name: user.name,
    color: user.color,
    avatar: user.avatar,
    provider: user.provider,
    isGuest: false,
    tokenVersion: user.tokenVersion ?? 0
  });

  const response = NextResponse.json({
    user: {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      color: user.color,
      avatar: user.avatar,
      provider: user.provider,
      isGuest: false
    }
  });
  response.cookies.set(SESSION_COOKIE, token, sessionCookieOptions());
  return response;
}

