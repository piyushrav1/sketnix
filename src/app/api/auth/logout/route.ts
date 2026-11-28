import { NextResponse } from "next/server";
import { connectMongo } from "@/server/db";
import { User } from "@/server/models";
import { getSessionFromRequest, SESSION_COOKIE, sessionCookieOptions } from "@/server/auth";

export async function POST(request: Request) {
  const url = new URL(request.url);
  if (url.searchParams.get("all") === "true") {
    const session = await getSessionFromRequest(request);
    if (session && !session.isGuest) {
      await connectMongo();
      await User.updateOne({ _id: session.id }, { $inc: { tokenVersion: 1 } });
    }
  }

  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE, "", sessionCookieOptions(0));
  return response;
}

