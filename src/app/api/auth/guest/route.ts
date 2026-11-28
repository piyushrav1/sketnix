import crypto from "node:crypto";
import { NextResponse } from "next/server";
import {
  getSessionFromRequest,
  pickUserColor,
  SESSION_COOKIE,
  sessionCookieOptions,
  signSessionToken
} from "@/server/auth";

export async function POST(request: Request) {
  let body: { name?: string } = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }

  const existing = await getSessionFromRequest(request);
  const name = String(body.name || existing?.name || "Guest").trim().slice(0, 32) || "Guest";
  const id = existing?.isGuest && existing.id ? existing.id : `guest_${crypto.randomUUID()}`;
  const color = existing?.color || pickUserColor();

  const token = await signSessionToken({
    id,
    name,
    color,
    avatar: "",
    provider: "guest",
    isGuest: true,
    tokenVersion: 0
  });

  const response = NextResponse.json({
    user: { id, name, color, avatar: "", provider: "guest", isGuest: true }
  });
  response.cookies.set(SESSION_COOKIE, token, sessionCookieOptions());
  return response;
}

