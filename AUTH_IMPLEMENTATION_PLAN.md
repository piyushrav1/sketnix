# Production-Hardened Authentication & Security Plan — Sketnix

A zero-compromise, internet-ready authentication and authorization plan for **Sketnix** (`Next.js 14` + custom `server.mjs` + `Socket.io` + `MongoDB/Mongoose`), supporting **Google OAuth 2.0**, **Email/Password**, and **Guest Mode**.

---

## Core Security Principles (Non-Negotiable for Public Launch)
1. **Fail-Fast Secrets:** Server refuses to start in production if `AUTH_SECRET` (< 32 chars) or `MONGODB_URI` is missing—never use hardcoded fallback secrets.
2. **Server-Derived Identity:** Never trust `user.id`, `user.name`, or `ownerId` from client payloads; always derive identity from the verified `HttpOnly` JWT cookie (`sketnix_session`).
3. **Strict Origin & CORS:** Replace `cors: { origin: "*" }` in `server.mjs` with an explicit `ALLOWED_ORIGINS` allowlist (`https://sketnix.piyushravi.in`, `https://sketnix.onrender.com`, `http://localhost:3000`).
4. **Safe URLs Only:** Validate element `link` URLs to allow only `http://` and `https://` (blocks `javascript:` / `data:` XSS).

---

## Phase 1: Database Models & Security Foundations

### 1.1 `User` & `Room` Schemas (`src/server/models.js`)
- **`User` collection:**
  - `email`: `String` (unique, sparse, lowercase, trimmed)
  - `name`: `String` (required, trimmed, max 32)
  - `passwordHash`: `String` (`select: false` by default so it is never accidentally queried/returned)
  - `avatar`: `String`
  - `color`: `String`
  - `provider`: `"credentials" | "google" | "guest"`
  - `googleId`: `String` (unique, sparse)
  - `emailVerified`: `Boolean` (default `false`)
  - `tokenVersion`: `Number` (default `0` — incremented on password change or "Log out all devices" to immediately revoke old JWTs)
  - `failedLoginAttempts`: `Number` (default `0`)
  - `lockUntil`: `Date` (temporary account lockout after repeated failures)
  - `lastLoginAt`: `Date`
- **`Room` collection updates:**
  - `ownerId`: `String` (matches `User._id` or signed `guestId`, indexed)
  - `visibility`: `"public" | "private"` (default `"public"`)
  - `members`: `[{ userId: String, role: "owner" | "editor" | "viewer" }]`

### 1.2 Packages & Environment Variables
- Install **`jose`** (WebCrypto/Edge-compatible JWT signing/verification) and **`bcryptjs`** (password hashing, cost `12`).
- Required env vars (`.env.local` + Render Environment Variables):
  - `AUTH_SECRET` (cryptographically random 64-char hex string)
  - `GOOGLE_CLIENT_ID` & `GOOGLE_CLIENT_SECRET`
  - `APP_URL` (`http://localhost:3000` locally, `https://sketnix.piyushravi.in` in prod)

---

## Phase 2: Hardened Auth APIs & Socket.io Verification

### 2.1 Rate Limiting & Brute-Force Protection (`src/server/rateLimit.js`)
- Sliding-window limiter (in-memory + per-account DB lockout):
  - `POST /api/auth/login`: max **5 attempts / 15 min** per IP + temporary account lock (`lockUntil`).
  - `POST /api/auth/register`: max **5 registrations / hour** per IP.
  - `POST /api/rooms`: max **20 rooms / hour** per IP/user.

### 2.2 Auth Endpoints (`src/app/api/auth/...`)
- **`POST /api/auth/register`**:
  - Validate email regex, name (2–32 chars), password (8–128 chars; cap at 128 to prevent bcrypt CPU DoS).
  - Always hash with `bcryptjs.hash(password, 12)`.
  - Return generic conflict message or create user + set `sketnix_session` cookie.
- **`POST /api/auth/login`**:
  - Normalize email (`trim().toLowerCase()`).
  - Always run `bcryptjs.compare` (against a dummy hash if user not found) to prevent timing-based email enumeration.
  - Always return generic `"Invalid email or password"` on failure.
  - Check `lockUntil` before verifying; reset `failedLoginAttempts` on success.
- **`GET /api/auth/google` & `GET /api/auth/callback/google`**:
  - Generate random `state` (CSRF protection) and **PKCE `code_verifier` / `code_challenge` (`S256`)**, stored in short-lived `HttpOnly` cookies (`Max-Age=600`).
  - Verify `state` matches on callback, exchange code for ID token / userinfo.
  - Require `email_verified === true` from Google before linking to an existing `email` account (prevents account takeover).
  - Validate `redirect` parameter: must start with `/` and NOT `//` or `/\`, preventing Open Redirects.
- **`POST /api/auth/guest`**:
  - Issues a signed `sketnix_session` JWT with `isGuest: true`, server-generated `id` (`guest_<uuid>`), and sanitized display name (`Guest` default).
- **`GET /api/auth/me` & `POST /api/auth/logout`**:
  - `/me` verifies JWT + `tokenVersion` against MongoDB (for registered users) and returns safe public fields only.
  - `/logout` clears `sketnix_session` cookie (and optionally increments `tokenVersion` for "Log out all devices").

### 2.3 Cookie Security Standard
```js
{
  httpOnly: true,
  sameSite: "lax",
  path: "/",
  secure: process.env.NODE_ENV === "production",
  maxAge: 60 * 60 * 24 * 7 // 7 days
}
```

### 2.4 Socket.io Authentication & Authorization (`server.mjs`)
- **`io.use(async (socket, next) => ...)`**:
  - Parse `sketnix_session` from `socket.handshake.headers.cookie` and verify JWT with `jose`.
  - If valid, attach `socket.data.authUser = { id, name, color, isGuest }`.
  - If missing/invalid, either reject or assign a read-only/unverified guest ID—**never** accept `user.id` from the client's `join-room` payload.
- **Room Authorization:**
  - `Room.create` sets `ownerId = authUser.id`.
  - `delete-room` (both Socket.io and `DELETE /api/rooms`) **must** verify `room.ownerId === authUser.id`; otherwise return `403 Forbidden` / emit `room-error`.
  - Sanitize `chat-message`, `text`, and `link` (`http:` / `https:` only) on the server before persisting or broadcasting.

---

## Phase 3: HTTP Security Headers & Frontend Auth UI

### 3.1 Security Headers (`next.config.mjs`)
- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: DENY`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Permissions-Policy: camera=(), microphone=(), geolocation=()`
- `Strict-Transport-Security: max-age=31536000; includeSubDomains` (in production)

### 3.2 Auth Pages & UI (`src/app/login/page.tsx`, `src/app/signup/page.tsx`, `src/app/page.tsx`, `WhiteboardRoom.tsx`)
- **`/login` & `/signup`:**
  - **Continue with Google** button, **Email & Password** form (with show/hide toggle & strength hint), and **Continue as Guest** option.
  - Safe `?redirect=/room/<code>` handling.
- **Landing Page (`/`):**
  - Signed-in users see their profile menu + **"My Boards"** list (owned/recent rooms) + Sign Out.
  - Guests can still create/join rooms in 1 click, with a **Sign In / Sign Up** button in the top-right.
- **In-Room (`WhiteboardRoom.tsx`):**
  - Hydrate user from `/api/auth/me` (auto-creating a guest session via `/api/auth/guest` if needed).
  - Show **Delete Room** only when `roomOwnerId === user.id`.

---

## Phase 4: Pre-Publish Security Verification Checklist
- [x] `AUTH_SECRET` set to a 64-char random secret in `.env.local` (still needs to be set in Render before deploy).
- [ ] Google Cloud Console OAuth Redirect URIs restricted strictly to `http://localhost:3000/api/auth/callback/google` and `https://sketnix.piyushravi.in/api/auth/callback/google` (`GOOGLE_CLIENT_ID` & `GOOGLE_CLIENT_SECRET` not yet set in `.env.local`).
- [ ] `npm audit` reviewed (10 vulnerabilities reported in production deps: 2 moderate, 6 high, 2 critical; `npx tsc --noEmit` passes cleanly; `npm run build` not run while dev server is active).
- [x] Verify non-owner cannot `DELETE /api/rooms` or emit `delete-room` (`403` / rejected).
- [x] Verify brute-force login triggers rate limit (`429`) and generic error message (`Invalid email or password`).
- [x] Verify `sketnix_session` cookie has `HttpOnly`, `SameSite=Lax`, and `Secure` in production.
- [x] Verify Open Redirect (`?redirect=https://evil.com`) is blocked and falls back to `/`.
