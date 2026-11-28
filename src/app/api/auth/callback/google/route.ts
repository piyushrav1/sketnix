import { NextResponse } from "next/server";
import { connectMongo } from "@/server/db";
import { User } from "@/server/models";
import {
  parseCookie,
  pickUserColor,
  sanitizeRedirect,
  SESSION_COOKIE,
  sessionCookieOptions,
  signSessionToken
} from "@/server/auth";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const appUrl = (process.env.APP_URL || url.origin).replace(/\/$/, "");
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const cookieHeader = request.headers.get("cookie") || "";

  const expectedState = parseCookie(cookieHeader, "sketnix_oauth_state");
  const codeVerifier = parseCookie(cookieHeader, "sketnix_oauth_verifier");
  const redirectTarget = sanitizeRedirect(parseCookie(cookieHeader, "sketnix_oauth_redirect"));

  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;

  if (!code || !state || !expectedState || state !== expectedState || !codeVerifier || !clientId || !clientSecret) {
    return NextResponse.redirect(`${appUrl}/login?error=oauth_failed`);
  }

  try {
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: `${appUrl}/api/auth/callback/google`,
        grant_type: "authorization_code",
        code_verifier: codeVerifier
      })
    });

    if (!tokenRes.ok) {
      return NextResponse.redirect(`${appUrl}/login?error=oauth_token_failed`);
    }

    const tokens = (await tokenRes.json()) as { access_token?: string };
    if (!tokens.access_token) {
      return NextResponse.redirect(`${appUrl}/login?error=oauth_token_missing`);
    }

    const profileRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
      headers: { Authorization: `Bearer ${tokens.access_token}` }
    });
    if (!profileRes.ok) {
      return NextResponse.redirect(`${appUrl}/login?error=oauth_profile_failed`);
    }

    const profile = (await profileRes.json()) as {
      sub?: string;
      email?: string;
      email_verified?: boolean;
      name?: string;
      picture?: string;
    };

    if (!profile.sub || !profile.email || !profile.email_verified) {
      return NextResponse.redirect(`${appUrl}/login?error=email_not_verified`);
    }

    const email = profile.email.trim().toLowerCase();
    const displayName = (profile.name || email.split("@")[0] || "User").trim().slice(0, 32);

    await connectMongo();

    let user = await User.findOne({ $or: [{ googleId: profile.sub }, { email }] });
    if (user) {
      if (user.provider === "credentials" && !user.emailVerified) {
        user.passwordHash = undefined;
        user.provider = "google";
        user.name = displayName;
        user.emailVerificationCodeHash = null;
        user.emailVerificationExpiresAt = null;
        user.emailVerificationAttempts = 0;
      }
      user.googleId = profile.sub;
      user.emailVerified = true;
      if (profile.picture) user.avatar = profile.picture;
      if (!user.name) user.name = displayName;
      user.lastLoginAt = new Date();
      await user.save();
    } else {
      user = await User.create({
        email,
        name: displayName,
        avatar: profile.picture || "",
        color: pickUserColor(),
        provider: "google",
        googleId: profile.sub,
        emailVerified: true,
        tokenVersion: 0
      });
    }

    const sessionToken = await signSessionToken({
      id: user._id.toString(),
      name: user.name,
      color: user.color,
      avatar: user.avatar,
      provider: "google",
      isGuest: false,
      tokenVersion: user.tokenVersion ?? 0
    });

    const response = NextResponse.redirect(`${appUrl}${redirectTarget}`);
    response.cookies.set(SESSION_COOKIE, sessionToken, sessionCookieOptions());
    response.cookies.set("sketnix_oauth_state", "", sessionCookieOptions(0));
    response.cookies.set("sketnix_oauth_verifier", "", sessionCookieOptions(0));
    response.cookies.set("sketnix_oauth_redirect", "", sessionCookieOptions(0));
    return response;
  } catch {
    return NextResponse.redirect(`${appUrl}/login?error=oauth_error`);
  }
}

