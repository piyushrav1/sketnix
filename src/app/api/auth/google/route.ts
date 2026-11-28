import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { sanitizeRedirect, sessionCookieOptions } from "@/server/auth";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const redirectTarget = sanitizeRedirect(url.searchParams.get("redirect"));
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const appUrl = (process.env.APP_URL || url.origin).replace(/\/$/, "");

  if (!clientId) {
    return NextResponse.redirect(`${appUrl}/login?error=google_not_configured`);
  }

  const state = crypto.randomBytes(24).toString("hex");
  const codeVerifier = crypto.randomBytes(32).toString("base64url");
  const codeChallenge = crypto.createHash("sha256").update(codeVerifier).digest("base64url");

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: `${appUrl}/api/auth/callback/google`,
    response_type: "code",
    scope: "openid email profile",
    state,
    code_challenge: codeChallenge,
    code_challenge_method: "S256",
    prompt: "select_account"
  });

  const response = NextResponse.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
  const tempOpts = sessionCookieOptions(600);
  response.cookies.set("sketnix_oauth_state", state, tempOpts);
  response.cookies.set("sketnix_oauth_verifier", codeVerifier, tempOpts);
  response.cookies.set("sketnix_oauth_redirect", redirectTarget, tempOpts);
  return response;
}

