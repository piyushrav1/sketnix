import { SignJWT, jwtVerify } from "jose";

export const SESSION_COOKIE = "sketnix_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

export function getAuthSecret() {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("AUTH_SECRET environment variable must be at least 32 characters");
  }
  return new TextEncoder().encode(secret);
}

export async function signSessionToken(payload) {
  return new SignJWT({
    sub: payload.id,
    name: payload.name,
    color: payload.color,
    avatar: payload.avatar || "",
    provider: payload.provider || "guest",
    isGuest: Boolean(payload.isGuest),
    tokenVersion: payload.tokenVersion ?? 0
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setIssuer("sketnix")
    .setAudience("sketnix-web")
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .sign(getAuthSecret());
}

export async function verifySessionToken(token) {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, getAuthSecret(), {
      issuer: "sketnix",
      audience: "sketnix-web"
    });
    if (!payload.sub) return null;
    return {
      id: String(payload.sub),
      name: String(payload.name || "Guest").slice(0, 32),
      color: String(payload.color || "#0d9488"),
      avatar: String(payload.avatar || ""),
      provider: String(payload.provider || "guest"),
      isGuest: Boolean(payload.isGuest),
      tokenVersion: Number(payload.tokenVersion ?? 0)
    };
  } catch {
    return null;
  }
}

export function parseCookie(cookieHeader, name) {
  if (!cookieHeader) return null;
  const parts = cookieHeader.split(";");
  for (const part of parts) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    if (key === name) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return null;
}

export async function getSessionFromCookieHeader(cookieHeader) {
  const token = parseCookie(cookieHeader, SESSION_COOKIE);
  return verifySessionToken(token);
}

export async function getSessionFromRequest(request) {
  return getSessionFromCookieHeader(request.headers.get("cookie") || "");
}

/**
 * @param {number} [maxAge]
 * @returns {{ httpOnly: boolean; sameSite: "lax"; path: string; secure: boolean; maxAge: number }}
 */
export function sessionCookieOptions(maxAge = SESSION_TTL_SECONDS) {
  return {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge
  };
}

export function sanitizeRedirect(target) {
  if (!target || typeof target !== "string") return "/";
  const trimmed = target.trim();
  if (
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.startsWith("/\\") ||
    /[\x00-\x1f\x7f]/.test(trimmed)
  ) {
    return "/";
  }
  return trimmed;
}

export function isSafeHttpUrl(url) {
  if (!url || typeof url !== "string") return false;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function getClientIp(request) {
  const cfIp = request.headers.get("cf-connecting-ip");
  if (cfIp) return cfIp.trim();
  const realIp = request.headers.get("x-real-ip");
  if (realIp) return realIp.trim();
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const parts = forwarded.split(",").map((p) => p.trim()).filter(Boolean);
    if (parts.length > 0) return parts[parts.length - 1];
  }
  return "local";
}

export function pickUserColor() {
  const colors = ["#0f766e", "#2563eb", "#be123c", "#7c3aed", "#ca8a04", "#0891b2"];
  return colors[Math.floor(Math.random() * colors.length)];
}
