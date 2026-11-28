import { NextResponse } from "next/server";
import { connectMongo } from "@/server/db";
import { User } from "@/server/models";
import { getSessionFromRequest, SESSION_COOKIE, sessionCookieOptions } from "@/server/auth";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const session = await getSessionFromRequest(request);
  if (!session) {
    return NextResponse.json({ user: null });
  }

  if (session.isGuest) {
    return NextResponse.json({ user: session });
  }

  await connectMongo();
  const dbUser = await User.findById(session.id).lean() as
    | { _id: { toString(): string }; name: string; email?: string; color: string; avatar?: string; provider: string; tokenVersion?: number }
    | null;

  if (!dbUser || (dbUser.tokenVersion ?? 0) !== session.tokenVersion) {
    const res = NextResponse.json({ user: null });
    res.cookies.set(SESSION_COOKIE, "", sessionCookieOptions(0));
    return res;
  }

  return NextResponse.json({
    user: {
      id: dbUser._id.toString(),
      name: dbUser.name,
      email: dbUser.email,
      color: dbUser.color,
      avatar: dbUser.avatar || "",
      provider: dbUser.provider,
      isGuest: false
    }
  });
}

