import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { connectMongo } from "@/server/db";
import { User } from "@/server/models";
import { getClientIp, SESSION_COOKIE, sessionCookieOptions, signSessionToken } from "@/server/auth";
import { checkRateLimit } from "@/server/rateLimit";
import { hashOtp } from "@/server/mailer";

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const limit = checkRateLimit(`verify-email:${ip}`, 10, 10 * 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many verification attempts. Please wait a few minutes." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSec) } }
    );
  }

  let body: { email?: string; code?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const email = String(body.email || "").trim().toLowerCase();
  const code = String(body.code || "").replace(/\D/g, "");
  if (!email || code.length !== 6) {
    return NextResponse.json({ error: "Enter the 6-digit verification code" }, { status: 400 });
  }

  await connectMongo();

  const user = await User.findOne({ email }).select("+emailVerificationCodeHash");
  if (!user || user.emailVerified) {
    return NextResponse.json({ error: "Invalid or expired verification code" }, { status: 400 });
  }

  if (
    !user.emailVerificationCodeHash ||
    !user.emailVerificationExpiresAt ||
    user.emailVerificationExpiresAt.getTime() < Date.now()
  ) {
    return NextResponse.json({ error: "Verification code expired. Please request a new code." }, { status: 400 });
  }

  if ((user.emailVerificationAttempts || 0) >= 5) {
    return NextResponse.json({ error: "Too many incorrect attempts. Please request a new code." }, { status: 429 });
  }

  const expectedBuf = Buffer.from(user.emailVerificationCodeHash, "hex");
  const actualBuf = Buffer.from(hashOtp(code), "hex");
  const matched = expectedBuf.length === actualBuf.length && crypto.timingSafeEqual(expectedBuf, actualBuf);

  if (!matched) {
    await User.updateOne({ _id: user._id }, { $inc: { emailVerificationAttempts: 1 } });
    return NextResponse.json({ error: "Incorrect verification code" }, { status: 400 });
  }

  await User.updateOne(
    { _id: user._id },
    {
      $set: {
        emailVerified: true,
        emailVerificationCodeHash: null,
        emailVerificationExpiresAt: null,
        emailVerificationAttempts: 0,
        lastLoginAt: new Date()
      }
    }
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

