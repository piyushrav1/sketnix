# Strict Email Verification & Password Policy — Implementation Plan (Sketnix)

A two-layer defense (instant client feedback + strict server enforcement) so only real, verified emails and strong passwords can register on **Sketnix**.

---

## Phase 1: Strict Email Validation & DNS MX Verification

### 1.1 Client & Server Format + Disposable Domain Check (`src/server/validation.js`)
- **Strict Email Regex:** Require valid local-part characters, no leading/trailing/consecutive dots (`..`), valid hostname labels, and a real TLD (`>= 2` alphabetic chars, e.g., reject `a@b.c` or `user@test.123`).
- **Disposable Domain Blocklist:** Block common throwaway domains (`mailinator.com`, `tempmail.com`, `guerrillamail.com`, `10minutemail.com`, `yopmail.com`, etc.).
- **In-App Popup (`AuthForm.tsx` + `ConfirmModal`):** If an invalid/unusual email is submitted, display a clean Sketnix modal: *"Please enter a valid email address."*

### 1.2 Server-Side DNS `MX` Record Check (`/api/auth/register`)
- Use Node's built-in `dns/promises` (`resolveMx(domain)`) with a short timeout (e.g., `2500ms`) on registration:
  - Reject domains with no `MX` records (e.g., `foo@fake12345.com`, `test@asd.xyz`) with `400 Bad Request` (`"Please enter a valid email address — this domain cannot receive emails."`).

---

## Phase 2: Real Email Verification (6-Digit OTP)

### 2.1 Database & Env Setup (`src/server/models.js`, `.env.local`)
- Add to `userSchema`:
  - `emailVerificationCodeHash`: `String` (`select: false`, SHA-256 hash of 6-digit OTP)
  - `emailVerificationExpiresAt`: `Date` (10-minute expiry)
  - `emailVerificationAttempts`: `Number` (max 5 attempts before requiring a new code)
- Email provider env vars (e.g. **Resend** `RESEND_API_KEY` or **Nodemailer** `SMTP_HOST` / `SMTP_USER` / `SMTP_PASS`).

### 2.2 Verification Endpoints (`src/app/api/auth/...`)
- **`POST /api/auth/register`**:
  - Creates the user with `emailVerified: false`, generates a random 6-digit OTP, emails it, and returns `{ requiresVerification: true, email }` (without issuing a full session until verified).
- **`POST /api/auth/verify-email`**:
  - Rate-limited (`5 attempts / 10 min`). Verifies the 6-digit OTP hash & expiry, sets `emailVerified: true`, clears OTP fields, and issues the `HttpOnly` `sketnix_session` cookie.
- **`POST /api/auth/resend-code`**:
  - Rate-limited (60-second cooldown, max 3 resends/hour) to issue a fresh 6-digit OTP.
- **`POST /api/auth/login`**:
  - If `emailVerified === false` for a credentials user, return `403` (`{ error: "Please verify your email address", requiresVerification: true }`) and prompt the OTP modal.

---

## Phase 3: Professional Password Policy & Live Strength UI

### 3.1 Server & Client Password Rules (`src/server/validation.js`)
Enforce all of the following (capped at 128 chars):
- Minimum **8 characters**
- At least **1 uppercase letter** (`A–Z`)
- At least **1 lowercase letter** (`a–z`)
- At least **1 number** (`0–9`)
- At least **1 special character** (`!@#$%^&*()_+-=[]{}|;':",./<>?`)
- **No spaces** and **not** a common/weak pattern (e.g., `Password123!`, `Qwerty@123`, `Admin@123`, or containing the user's email prefix).

### 3.2 Live Strength Meter & Validation Popup (`src/components/AuthForm.tsx`)
- Show a **live 4-bar strength indicator** (`Weak` → `Fair` → `Good` → `Strong`) and a compact **requirement checklist** (turns green with checkmarks as the user types).
- On submit, if any rule fails, show a clean Sketnix **Validation Popup Modal** listing the exact missing requirement(s) instead of silently failing or using browser alerts.

