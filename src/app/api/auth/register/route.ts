import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import { connectMongo } from "@/server/db";
import { User } from "@/server/models";
import {
  getClientIp,
  pickUserColor,
  SESSION_COOKIE,
  sessionCookieOptions,
  signSessionToken
} from "@/server/auth";
import { checkRateLimit } from "@/server/rateLimit";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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
  if (!EMAIL_RE.test(email) || email.length > 160) {
    return NextResponse.json({ error: "Enter a valid email address" }, { status: 400 });
  }
  if (password.length < 8 || password.length > 128) {
    return NextResponse.json({ error: "Password must be between 8 and 128 characters" }, { status: 400 });
  }

  await connectMongo();

  const existing = await User.findOne({ email }).lean();
  if (existing) {
    return NextResponse.json({ error: "An account with this email already exists" }, { status: 409 });
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const color = pickUserColor();
  const user = await User.create({
    name,
    email,
    passwordHash,
    color,
    provider: "credentials",
    emailVerified: false,
    tokenVersion: 0
  });

  const token = await signSessionToken({
    id: user._id.toString(),
    name: user.name,
    color: user.color,
    avatar: user.avatar,
    provider: user.provider,
    isGuest: false,
    tokenVersion: user.tokenVersion
  });

  const response = NextResponse.json(
    {
      user: {
        id: user._id.toString(),
        name: user.name,
        email: user.email,
        color: user.color,
        avatar: user.avatar,
        provider: user.provider,
        isGuest: false
      }
    },
    { status: 201 }
  );
  response.cookies.set(SESSION_COOKIE, token, sessionCookieOptions());
  return response;
}

