import { NextResponse } from "next/server";
import { connectMongo } from "@/server/db";
import { Message, Room, Snapshot, Stroke } from "@/server/models";
import { createRoom } from "@/server/rooms";
import { getClientIp, getSessionFromRequest } from "@/server/auth";
import { checkRateLimit } from "@/server/rateLimit";

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const limit = checkRateLimit(`create-room:${ip}`, 20, 60 * 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many rooms created. Please try again later." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSec) } }
    );
  }

  await connectMongo();
  const session = await getSessionFromRequest(request);
  let body: { name?: string } = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }

  const room = await createRoom({ ownerId: session?.id || null, name: body.name });
  return NextResponse.json({ code: room.code });
}

export async function GET(request: Request) {
  await connectMongo();
  const { searchParams } = new URL(request.url);

  if (searchParams.get("mine") === "1") {
    const session = await getSessionFromRequest(request);
    if (!session || session.isGuest) {
      return NextResponse.json({ rooms: [] });
    }
    const rooms = await Room.find({ ownerId: session.id })
      .sort({ updatedAt: -1 })
      .limit(24)
      .select("code name strokeCount updatedAt")
      .lean();
    return NextResponse.json({
      rooms: rooms.map((r) => ({
        code: r.code,
        name: r.name,
        strokeCount: r.strokeCount,
        updatedAt: r.updatedAt
      }))
    });
  }

  const code = searchParams.get("code");
  if (!code || !/^\d{6}$/.test(code)) {
    return NextResponse.json({ exists: false }, { status: 400 });
  }

  const room = await Room.findOne({ code }).select("ownerId").lean() as { ownerId?: string | null } | null;
  return NextResponse.json({ exists: Boolean(room), ownerId: room?.ownerId || null });
}

export async function DELETE(request: Request) {
  await connectMongo();
  const { searchParams } = new URL(request.url);
  const code = searchParams.get("code");

  if (!code || !/^\d{6}$/.test(code)) {
    return NextResponse.json({ deleted: false, error: "Invalid room code" }, { status: 400 });
  }

  const room = await Room.findOne({ code }).select("ownerId").lean() as { ownerId?: string | null } | null;
  if (!room) {
    return NextResponse.json({ deleted: false, error: "Room not found" }, { status: 404 });
  }

  const session = await getSessionFromRequest(request);
  if (!session || (room.ownerId && session.id !== room.ownerId)) {
    return NextResponse.json({ deleted: false, error: "Only the room owner can delete this room" }, { status: 403 });
  }

  await Room.deleteOne({ code });
  await Promise.all([
    Stroke.deleteMany({ roomID: code }),
    Message.deleteMany({ roomID: code }),
    Snapshot.deleteMany({ roomID: code })
  ]);

  return NextResponse.json({ deleted: true });
}

export async function PATCH(request: Request) {
  const session = await getSessionFromRequest(request);
  if (!session || session.isGuest) {
    return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  }

  let body: { code?: string; name?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const code = String(body.code || "").trim();
  const name = String(body.name || "").trim().slice(0, 64);
  if (!/^\d{6}$/.test(code) || name.length < 1) {
    return NextResponse.json({ error: "Valid room code and name are required" }, { status: 400 });
  }

  await connectMongo();
  const room = await Room.findOne({ code }).select("ownerId").lean() as { ownerId?: string | null } | null;
  if (!room) {
    return NextResponse.json({ error: "Room not found" }, { status: 404 });
  }
  if (room.ownerId !== session.id) {
    return NextResponse.json({ error: "Only the room owner can rename this room" }, { status: 403 });
  }

  await Room.updateOne({ code }, { $set: { name } });
  return NextResponse.json({ ok: true, name });
}
