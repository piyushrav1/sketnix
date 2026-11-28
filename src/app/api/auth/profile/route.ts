import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import { connectMongo } from "@/server/db";
import { Message, Room, Snapshot, Stroke, User } from "@/server/models";
import {
  getSessionFromRequest,
  isSafeHttpUrl,
  SESSION_COOKIE,
  sessionCookieOptions,
  signSessionToken
} from "@/server/auth";
import { checkRateLimit } from "@/server/rateLimit";
import { validatePasswordStrength } from "@/lib/passwordValidation";

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

export async function PATCH(request: Request) {
  const session = await getSessionFromRequest(request);
  if (!session || session.isGuest) {
    return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  }

  let body: {
    name?: string;
    color?: string;
    avatar?: string;
    currentPassword?: string;
    newPassword?: string;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  await connectMongo();
  const user = await User.findById(session.id).select("+passwordHash");
  if (!user || (user.tokenVersion ?? 0) !== session.tokenVersion) {
    return NextResponse.json({ error: "Session expired" }, { status: 401 });
  }

  if (body.name !== undefined) {
    const cleanName = String(body.name || "").trim().slice(0, 32);
    if (cleanName.length < 2) {
      return NextResponse.json({ error: "Display name must be at least 2 characters" }, { status: 400 });
    }
    user.name = cleanName;
  }

  if (body.color !== undefined) {
    const cleanColor = String(body.color || "").trim();
    if (!HEX_COLOR_RE.test(cleanColor)) {
      return NextResponse.json({ error: "Invalid color format" }, { status: 400 });
    }
    user.color = cleanColor;
  }

  if (body.avatar !== undefined) {
    const cleanAvatar = String(body.avatar || "").trim().slice(0, 500);
    if (cleanAvatar && !isSafeHttpUrl(cleanAvatar)) {
      return NextResponse.json({ error: "Avatar URL must start with http:// or https://" }, { status: 400 });
    }
    user.avatar = cleanAvatar;
  }

  if (body.newPassword !== undefined && body.newPassword !== "") {
    if (user.provider !== "credentials" || !user.passwordHash) {
      return NextResponse.json({ error: "Password cannot be changed for Google accounts" }, { status: 400 });
    }
    const pwLimit = checkRateLimit(`pw-change:${session.id}`, 5, 15 * 60 * 1000);
    if (!pwLimit.allowed) {
      return NextResponse.json(
        { error: "Too many password change attempts. Please try again later." },
        { status: 429, headers: { "Retry-After": String(pwLimit.retryAfterSec) } }
      );
    }
    const currentPw = String(body.currentPassword || "");
    const ok = await bcrypt.compare(currentPw, user.passwordHash);
    if (!ok) {
      return NextResponse.json({ error: "Current password is incorrect" }, { status: 400 });
    }
    const pwCheck = validatePasswordStrength(String(body.newPassword), user.email);
    if (!pwCheck.valid) {
      return NextResponse.json({ error: pwCheck.reason || "Password is too weak" }, { status: 400 });
    }
    user.passwordHash = await bcrypt.hash(String(body.newPassword), 12);
    user.tokenVersion = (user.tokenVersion ?? 0) + 1;
  }

  await user.save();

  const token = await signSessionToken({
    id: user._id.toString(),
    name: user.name,
    color: user.color,
    avatar: user.avatar || "",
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
      avatar: user.avatar || "",
      provider: user.provider,
      isGuest: false
    }
  });
  response.cookies.set(SESSION_COOKIE, token, sessionCookieOptions());
  return response;
}

export async function DELETE(request: Request) {
  const session = await getSessionFromRequest(request);
  if (!session || session.isGuest) {
    return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  }

  await connectMongo();
  const user = await User.findById(session.id).lean() as { _id: unknown; tokenVersion?: number } | null;
  if (!user || (user.tokenVersion ?? 0) !== session.tokenVersion) {
    return NextResponse.json({ error: "Session expired" }, { status: 401 });
  }

  const ownedRooms = await Room.find({ ownerId: session.id }).select("code").lean();
  const codes = ownedRooms.map((r) => r.code);

  if (codes.length > 0) {
    await Promise.all([
      Room.deleteMany({ code: { $in: codes } }),
      Stroke.deleteMany({ roomID: { $in: codes } }),
      Message.deleteMany({ roomID: { $in: codes } }),
      Snapshot.deleteMany({ roomID: { $in: codes } })
    ]);
  }

  await User.deleteOne({ _id: session.id });

  const response = NextResponse.json({ deleted: true });
  response.cookies.set(SESSION_COOKIE, "", sessionCookieOptions(0));
  return response;
}

