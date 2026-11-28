# Account Avatar, Popover Menu & Account Dashboard — Implementation Plan (Sketnix)

An Excalidraw-inspired, production-ready account experience inside the Sketnix whiteboard and landing page: **fix collaborator & profile avatar rendering**, add a **clickable Account Avatar Menu** in the whiteboard top bar, and build a full **Account Dashboard** (`/account` + in-room quick modal).

---

## Root Cause of Missing Avatars Today
1. `src/types/whiteboard.ts` defines `User` with only `{ id, name, color }` (no `avatar`).
2. `server.mjs` (`join-room` and `publicUsers`) strips `authUser.avatar` when broadcasting `users-update`.
3. `src/components/ActiveUsers.tsx` only renders text initials (`initials(user.name)`) and never renders `<img src={user.avatar} />`.
4. `src/components/WhiteboardRoom.tsx` has no dedicated current-user account button on the right side of the header.

---

## Phase 1: Real Avatar Propagation & Rendering (Excalidraw Pattern)
1. **Extend `User` type (`src/types/whiteboard.ts`):**
   - Add optional `avatar?: string`, `email?: string`, `provider?: "credentials" | "google" | "guest"`, `isGuest?: boolean`.
2. **Propagate `avatar` in Socket.io (`server.mjs`):**
   - Include `avatar: authUser.avatar || ""` in `member` inside `join-room`, `publicUsers(roomID)`, and `disconnect` broadcasts so Google profile photos (and custom avatars) sync live across all collaborators.
3. **Render Real Avatars (`src/components/ActiveUsers.tsx`):**
   - Render `<img src={user.avatar} alt={user.name} referrerPolicy="no-referrer" />` when `user.avatar` is present (with `onError` fallback to colored initials, matching Excalidraw's `Avatar.tsx`).
   - Show on mobile too (no `hidden md:flex` hiding all users on small screens).

---

## Phase 2: Excalidraw-Style Current-User Pill, Collaborator Search & Account Popover
Upgrade `ActiveUsers.tsx` + create `src/components/AccountMenu.tsx` in the `WhiteboardRoom.tsx` header (and Landing Page header):
- **Current-User Pill (`Avatar + Chevron`):** Always reserve the last slot for the current user (never hidden by overflow), clickable to open the unified popover.
- **Unified "Who's Here" + Account Controls Popover:**
  - **Collaborators Section:** Live collaborator list with **QuickSearch filter** (when 6+ collaborators), **Follow cursor** toggle (`isBeingFollowed`), and **You** badge.
  - **`currentUserControls` Divider + Account Menu:**
    - Identity header (Avatar, Display Name, Email or `Guest session`, provider badge: `Google` / `Email` / `Guest`)
    - **Account Dashboard** (`/account`)
    - **My Saved Boards** quick list (`GET /api/rooms?mine=1`) with 1-click jump or delete
    - **Current Room Controls** (if owner): Rename / Delete room shortcut
    - **Theme Toggle** (Dark / Light mode)
    - **Guest CTA** ("Sign in / Create Account" preserving `?redirect=/room/<code>`) or **Sign Out** / **Sign out all devices** (`POST /api/auth/logout?all=true`)
- **Responsive Mobile View:** Dedicated mobile popover/menu so mobile users can access both collaborators and account controls.

---

## Phase 3: Professional Account Dashboard (`/account`) & Profile APIs
1. **Backend Account APIs (`src/app/api/auth/profile/route.ts` & `src/app/api/rooms/route.ts`):**
   - **`PATCH /api/auth/profile`** (authenticated non-guest users only):
     - Update `name` (2–32 chars), `color` (validated hex palette), and optional `avatar` (safe `https://` URL or preset avatar).
     - Re-issues the signed `sketnix_session` JWT cookie so the updated name/color/avatar takes effect immediately.
   - **`PATCH /api/rooms`** (room owner only):
     - Rename a saved board (`name`, max 64 chars).
   - **`DELETE /api/auth/profile`** (authenticated non-guest users, requires confirmation):
     - Permanently deletes the user account (and optionally transfers/deletes owned rooms) + clears `sketnix_session`.
2. **Account Dashboard Page (`src/app/account/page.tsx`):**
   - **Profile Card:** Edit Display Name, Cursor/Badge Color picker, Avatar preview (Google photo or custom/initials), Email & Verification status badge, Provider badge, and `Last login` timestamp.
   - **My Boards Manager:** Searchable/sortable grid of owned boards (`GET /api/rooms?mine=1`) with **Open**, **Rename**, **Copy Room Code**, and **Delete** (via `ConfirmModal`).
   - **Security & Sessions:**
     - **Change Password** form (for `credentials` users, reusing `validatePasswordStrength` + live strength meter + incrementing `tokenVersion`).
     - **Sign out all devices** button (`POST /api/auth/logout?all=true`).
     - **Danger Zone:** Delete Account with `ConfirmModal`.

---

## Phase 4: Verification
- `npx tsc --noEmit` & `npm run build` pass cleanly.
- Verify Google avatar & initials render in `ActiveUsers` and `AccountMenu` in both light and dark mode.
- Verify `PATCH /api/auth/profile` updates name/color across reloads and `POST /api/auth/logout?all=true` revokes active sessions.

