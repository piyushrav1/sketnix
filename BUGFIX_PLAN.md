# Bug Audit & Fix Implementation Plan — Sketnix

## Identified Bugs

1. **Hydration Mismatch & Broken Own-Message Detection (`WhiteboardRoom.tsx`, `ChatSidebar.tsx`):**
   - `readUser()` in `WhiteboardRoom.tsx` returns `"Guest"` on SSR and `""` (or `localStorage` value) on the client, causing React hydration mismatches and setting `me=""` for direct room links.
   - `ChatSidebar.tsx` compares `message.author.name === me` instead of `message.author.id === user.id`, misattributing messages when two guests share a name.

2. **`redo-request` Drops Newer Element Properties (`server.mjs`):**
   - `restore-stroke` omits `angle`, `link`, `imageData`, `startBinding`, and `endBinding`, stripping those properties when undoing and redoing.

3. **Every Stroke Sends Full PNG Snapshot Over WebSocket (`StreamCanvas.tsx`, `server.mjs`):**
   - `pointerUp` in `StreamCanvas.tsx` calls `canvas.toDataURL("image/png")` on *every* stroke, even though `server.mjs` only persists snapshots every 50th stroke (`zIndex % 50 === 0`).
   - `releasePointerCapture` at the end of `pointerUp` is unguarded by `hasPointerCapture`.

4. **Local `zIndex` Desync Breaks Layering (`StreamCanvas.tsx`, `server.mjs`):**
   - Local strokes use `zIndex: Date.now()` (~`1.79e12`) while MongoDB uses sequential `Room.strokeCount` (`1, 2, 3...`), breaking `[` (Send to Back) until refresh.

5. **SVG Export Gaps (`StreamCanvas.tsx`):**
   - `strokesToSvg` does not render `kind === "image"`, ignores `angle` rotation, and flattens multiline `text`/`note` into a single `<text>` line.

6. **False Unread Chat Count on Room Join (`ChatSidebar.tsx`):**
   - `lastSeenCount` initializes to `0`, so joining a room with existing chat history immediately flags all historical messages as unread.

7. **Mermaid Labels Invisible in Dark Mode (`QuickModals.tsx`):**
   - `MermaidModal` sets node label color to `#0f172a` instead of `#111827`, bypassing the dark-mode ink inversion in `StreamCanvas.tsx`.

---

## Phased Fix Plan

### Phase 1: State, Identity & Chat Fixes
- Initialize `user` safely in `WhiteboardRoom.tsx` via `useEffect` (with `"Guest"` fallback for empty names) to eliminate hydration mismatches.
- Pass `userId={user.id}` to `ChatSidebar.tsx` and match `message.author.id === userId`.
- Initialize `ChatSidebar` `lastSeenCount` from the initial room-load message count so historical messages don't trigger unread badges.

### Phase 2: Server & Sync Fixes
- Include `angle`, `link`, `imageData`, `startBinding`, and `endBinding` in `redo-request` (`restore-stroke`) in `server.mjs`.
- Emit `end-stroke` with `{ strokeID, zIndex }` back to the sender (`io.to(roomID).emit(...)`) and update the local stroke's `zIndex` in `StreamCanvas.tsx` so local and DB `zIndex` stay in sync.
- Only generate and send `snapshot` when needed (e.g. `strokesRef.current.length % 50 === 0`), or add a dedicated `request-snapshot` event from the server.

### Phase 3: Canvas, Pointer & Export Fixes
- Guard `releasePointerCapture` with `hasPointerCapture(event.pointerId)` in `StreamCanvas.tsx`.
- Update `strokesToSvg` to export `kind === "image"` (`<image>`), wrap rotated elements in `<g transform="rotate(...)">`, and render multiline text using `<tspan>` elements.
- Change `MermaidModal` label color from `#0f172a` to `#111827` so dark-mode inversion works automatically.

