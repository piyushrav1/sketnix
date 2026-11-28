import { NextResponse } from "next/server";
import { connectMongo } from "@/server/db";
import { User } from "@/server/models";
import { getClientIp } from "@/server/auth";
import { checkRateLimit } from "@/server/rateLimit";
import { generateEmailOtp, hashOtp, sendVerificationEmail } from "@/server/mailer";

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const ipLimit = checkRateLimit(`resend-ip:${ip}`, 6, 60 * 60 * 1000);
  if (!ipLimit.allowed) {
    return NextResponse.json(
      { error: "Too many resend requests. Please try again later." },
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
  if (!email) {
    return NextResponse.json({ error: "Email is required" }, { status: 400 });
  }

  const cooldown = checkRateLimit(`resend-email:${email}`, 1, 60 * 1000);
  if (!cooldown.allowed) {
    return NextResponse.json(
      { error: `Please wait ${cooldown.retryAfterSec}s before requesting another code.` },
      { status: 429, headers: { "Retry-After": String(cooldown.retryAfterSec) } }
    );
  }

  await connectMongo();
  const user = await User.findOne({ email });
  if (!user || user.emailVerified) {
    return NextResponse.json({ ok: true });
  }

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

  try {
    await sendVerificationEmail({ to: email, name: user.name, code: otp });
  } catch (err) {
    console.error("[Sketnix Mailer Error][resend]", err);
    return NextResponse.json({ error: "Could not send verification email. Please try again later." }, { status: 502 });
  }
  return NextResponse.json({ ok: true });
}

