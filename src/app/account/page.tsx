"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Check,
  Clipboard,
  ExternalLink,
  KeyRound,
  Loader2,
  LogOut,
  Pencil,
  Plus,
  Search,
  ShieldAlert,
  Trash2,
  UserCheck
} from "lucide-react";
import { UserAvatar } from "@/components/ActiveUsers";
import { ConfirmModal } from "@/components/QuickModals";
import { validatePasswordStrength } from "@/lib/passwordValidation";
import type { User } from "@/types/whiteboard";

type SavedRoom = {
  code: string;
  name: string;
  strokeCount: number;
  updatedAt: string;
};

const COLOR_PALETTE = ["#0f766e", "#2563eb", "#be123c", "#7c3aed", "#ca8a04", "#0891b2", "#0f172a"];

export default function AccountDashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [rooms, setRooms] = useState<SavedRoom[]>([]);
  const [boardSearch, setBoardSearch] = useState("");
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [color, setColor] = useState("#0f766e");
  const [avatar, setAvatar] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [savingPw, setSavingPw] = useState(false);
  const [pwMsg, setPwMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const [editingRoom, setEditingRoom] = useState<{ code: string; name: string } | null>(null);
  const [boardError, setBoardError] = useState<string | null>(null);
  const [confirmState, setConfirmState] = useState<{
    title: string;
    description: string;
    confirmLabel: string;
    danger?: boolean;
    onConfirm: () => void;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const meRes = await fetch("/api/auth/me");
        const meData = await meRes.json();
        if (cancelled) return;
        if (!meData.user || meData.user.isGuest) {
          router.replace("/login?redirect=/account");
          return;
        }
        setUser(meData.user);
        setName(meData.user.name || "");
        setColor(meData.user.color || "#0f766e");
        setAvatar(meData.user.avatar || "");

        const roomsRes = await fetch("/api/rooms?mine=1");
        const roomsData = await roomsRes.json();
        if (!cancelled && Array.isArray(roomsData.rooms)) {
          setRooms(roomsData.rooms);
        }
      } catch {
        if (!cancelled) router.replace("/login?redirect=/account");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [router]);

  const pwStrength = validatePasswordStrength(newPassword, user?.email);

  async function handleSaveProfile(e: FormEvent) {
    e.preventDefault();
    setProfileMsg(null);
    if (name.trim().length < 2) {
      setProfileMsg({ type: "err", text: "Display name must be at least 2 characters." });
      return;
    }
    setSavingProfile(true);
    try {
      const res = await fetch("/api/auth/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), color, avatar: avatar.trim() })
      });
      const data = await res.json();
      if (!res.ok) {
        setProfileMsg({ type: "err", text: data.error || "Could not update profile" });
      } else {
        setUser(data.user);
        setProfileMsg({ type: "ok", text: "Profile updated." });
      }
    } catch {
      setProfileMsg({ type: "err", text: "Network error. Please try again." });
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleChangePassword(e: FormEvent) {
    e.preventDefault();
    setPwMsg(null);
    if (!pwStrength.valid) {
      setPwMsg({ type: "err", text: pwStrength.reason || "Password is too weak." });
      return;
    }
    setSavingPw(true);
    try {
      const res = await fetch("/api/auth/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword })
      });
      const data = await res.json();
      if (!res.ok) {
        setPwMsg({ type: "err", text: data.error || "Could not update password" });
      } else {
        setCurrentPassword("");
        setNewPassword("");
        setPwMsg({ type: "ok", text: "Password updated and other sessions revoked." });
      }
    } catch {
      setPwMsg({ type: "err", text: "Network error. Please try again." });
    } finally {
      setSavingPw(false);
    }
  }

  async function handleCreateBoard() {
    setBoardError(null);
    try {
      const res = await fetch("/api/rooms", { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setBoardError(data.error || "Could not create a new board.");
        return;
      }
      if (data.code) router.push(`/room/${data.code}`);
    } catch {
      setBoardError("Network error while creating board.");
    }
  }

  async function handleRenameRoom(code: string, nextName: string) {
    const clean = nextName.trim();
    if (!clean) return;
    setBoardError(null);
    try {
      const res = await fetch("/api/rooms", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, name: clean })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setBoardError(data.error || "Could not rename board.");
        return;
      }
      setRooms((prev) => prev.map((r) => (r.code === code ? { ...r, name: clean } : r)));
      setEditingRoom(null);
    } catch {
      setBoardError("Network error while renaming board.");
    }
  }

  async function handleDeleteRoom(code: string) {
    setBoardError(null);
    try {
      const res = await fetch(`/api/rooms?code=${code}`, { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setBoardError(data.error || "Could not delete board.");
        return;
      }
      setRooms((prev) => prev.filter((r) => r.code !== code));
    } catch {
      setBoardError("Network error while deleting board.");
    }
  }

  async function handleSignOutAll() {
    await fetch("/api/auth/logout?all=true", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  async function handleDeleteAccount() {
    setBoardError(null);
    try {
      const res = await fetch("/api/auth/profile", { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setBoardError(data.error || "Could not delete account.");
        return;
      }
      router.push("/");
      router.refresh();
    } catch {
      setBoardError("Network error while deleting account.");
    }
  }

  if (loading || !user) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#f5f7fb]">
        <Loader2 className="h-6 w-6 animate-spin text-teal-600" />
      </main>
    );
  }

  const filteredRooms = rooms.filter(
    (r) =>
      (r.name || "Untitled board").toLowerCase().includes(boardSearch.trim().toLowerCase()) ||
      r.code.includes(boardSearch.trim())
  );

  return (
    <main className="min-h-screen bg-[#f5f7fb] px-5 py-8 text-slate-900">
      <div className="mx-auto max-w-5xl">
        <header className="mb-8 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link href="/" className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-600 text-sm font-bold text-white shadow-sm">
                S
              </span>
              <span className="text-base font-bold tracking-tight">Sketnix</span>
            </Link>
            <span className="rounded-full bg-teal-50 px-2.5 py-0.5 text-[11px] font-semibold text-teal-700">
              Account Dashboard
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/"
              className="flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Home
            </Link>
            <button
              type="button"
              onClick={handleSignOutAll}
              className="flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign out all devices
            </button>
          </div>
        </header>

        <div className="grid gap-6 lg:grid-cols-[1fr_1.35fr]">
          {/* Left Column: Profile & Security */}
          <div className="space-y-6">
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-soft">
              <div className="flex items-center gap-3.5 border-b border-slate-100 pb-5">
                <UserAvatar user={{ name: name || user.name, color, avatar }} size="lg" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <h1 className="truncate text-lg font-bold text-slate-950">{user.name}</h1>
                    <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-2 py-0.5 text-[10px] font-semibold text-teal-700">
                      <UserCheck className="h-3 w-3" />
                      {user.provider === "google" ? "Google" : "Verified"}
                    </span>
                  </div>
                  <p className="truncate text-xs text-slate-500">{user.email}</p>
                </div>
              </div>

              <form onSubmit={handleSaveProfile} className="mt-5 space-y-4">
                <div>
                  <label className="text-xs font-semibold text-slate-700" htmlFor="acct-name">
                    Display name
                  </label>
                  <input
                    id="acct-name"
                    maxLength={32}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="mt-1 h-10 w-full rounded-xl border border-slate-300 px-3 text-sm outline-none transition focus:border-teal-600 focus:ring-4 focus:ring-teal-100"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-700" htmlFor="acct-avatar">
                    Avatar image URL <span className="font-normal text-slate-400">(optional)</span>
                  </label>
                  <div className="mt-1 flex gap-2">
                    <input
                      id="acct-avatar"
                      value={avatar}
                      onChange={(e) => setAvatar(e.target.value)}
                      placeholder="https://..."
                      className="h-10 min-w-0 flex-1 rounded-xl border border-slate-300 px-3 text-sm outline-none transition focus:border-teal-600 focus:ring-4 focus:ring-teal-100"
                    />
                    {avatar && (
                      <button
                        type="button"
                        onClick={() => setAvatar("")}
                        className="rounded-xl border border-slate-200 px-3 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>

                <div>
                  <span className="text-xs font-semibold text-slate-700">Cursor &amp; badge color</span>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {COLOR_PALETTE.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => setColor(hex)}
                        className={`h-7 w-7 rounded-full border-2 transition ${
                          color === hex ? "scale-110 border-slate-900 ring-2 ring-teal-400" : "border-white shadow-xs"
                        }`}
                        style={{ backgroundColor: hex }}
                        aria-label={`Select color ${hex}`}
                      />
                    ))}
                  </div>
                </div>

                {profileMsg && (
                  <p
                    className={`rounded-lg px-3 py-2 text-xs font-medium ${
                      profileMsg.type === "ok" ? "bg-teal-50 text-teal-700" : "bg-rose-50 text-rose-600"
                    }`}
                  >
                    {profileMsg.text}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={savingProfile}
                  className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-slate-950 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
                >
                  {savingProfile && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Save Profile
                </button>
              </form>
            </section>

            {user.provider === "credentials" && (
              <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-soft">
                <div className="mb-4 flex items-center gap-2">
                  <KeyRound className="h-4 w-4 text-teal-600" />
                  <h2 className="text-sm font-bold text-slate-900">Change Password</h2>
                </div>
                <form onSubmit={handleChangePassword} className="space-y-3">
                  <input
                    type="password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Current password"
                    className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm outline-none focus:border-teal-600 focus:ring-4 focus:ring-teal-100"
                  />
                  <input
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="New strong password"
                    className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm outline-none focus:border-teal-600 focus:ring-4 focus:ring-teal-100"
                  />
                  {newPassword.length > 0 && (
                    <div className="flex items-center gap-1.5">
                      {[1, 2, 3, 4].map((bar) => (
                        <div
                          key={bar}
                          className={`h-1.5 flex-1 rounded-full ${
                            pwStrength.score >= bar
                              ? pwStrength.score <= 1
                                ? "bg-rose-500"
                                : pwStrength.score === 2
                                  ? "bg-amber-500"
                                  : pwStrength.score === 3
                                    ? "bg-teal-400"
                                    : "bg-teal-600"
                              : "bg-slate-200"
                          }`}
                        />
                      ))}
                      <span className="ml-1 text-[10px] font-semibold text-slate-500">{pwStrength.label}</span>
                    </div>
                  )}
                  {pwMsg && (
                    <p
                      className={`rounded-lg px-3 py-2 text-xs font-medium ${
                        pwMsg.type === "ok" ? "bg-teal-50 text-teal-700" : "bg-rose-50 text-rose-600"
                      }`}
                    >
                      {pwMsg.text}
                    </p>
                  )}
                  <button
                    type="submit"
                    disabled={savingPw}
                    className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-teal-600 text-xs font-semibold text-white transition hover:bg-teal-700 disabled:opacity-60"
                  >
                    {savingPw && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    Update Password
                  </button>
                </form>
              </section>
            )}

            <section className="rounded-2xl border border-rose-200 bg-white p-6 shadow-soft">
              <div className="flex items-center gap-2 text-rose-600">
                <ShieldAlert className="h-4 w-4" />
                <h2 className="text-sm font-bold">Danger Zone</h2>
              </div>
              <p className="mt-1.5 text-xs text-slate-500">
                Permanently delete your account and all boards you own. This cannot be undone.
              </p>
              <button
                type="button"
                onClick={() =>
                  setConfirmState({
                    title: "Delete your Sketnix account?",
                    description:
                      "This will permanently delete your account and every saved board, drawing, and chat history you own.",
                    confirmLabel: "Delete Account",
                    danger: true,
                    onConfirm: handleDeleteAccount
                  })
                }
                className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-600 transition hover:bg-rose-100"
              >
                Delete Account
              </button>
            </section>
          </div>

          {/* Right Column: Saved Boards Manager */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-soft">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-base font-bold text-slate-950">Your Saved Boards ({rooms.length})</h2>
                <p className="text-xs text-slate-500">Rename, share, open, or delete boards you created.</p>
              </div>
              <button
                type="button"
                onClick={handleCreateBoard}
                className="flex h-9 items-center gap-1.5 rounded-xl bg-teal-600 px-3.5 text-xs font-semibold text-white transition hover:bg-teal-700"
              >
                <Plus className="h-3.5 w-3.5" />
                New Board
              </button>
            </div>

            <div className="relative mt-4">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={boardSearch}
                onChange={(e) => setBoardSearch(e.target.value)}
                placeholder="Search by board name or 6-digit code..."
                className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm outline-none focus:border-teal-600 focus:bg-white"
              />
            </div>

            {boardError && (
              <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-600">{boardError}</p>
            )}

            <div className="mt-4 space-y-2.5">
              {filteredRooms.length === 0 ? (
                <p className="py-12 text-center text-xs text-slate-400">
                  {rooms.length === 0 ? "You haven't created any boards yet." : "No matching boards found."}
                </p>
              ) : (
                filteredRooms.map((r) => (
                  <div
                    key={r.code}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 px-4 py-3 transition hover:border-teal-500/40"
                  >
                    <div className="min-w-0 flex-1">
                      {editingRoom?.code === r.code ? (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            handleRenameRoom(r.code, editingRoom.name);
                          }}
                          className="flex items-center gap-2"
                        >
                          <input
                            autoFocus
                            maxLength={64}
                            value={editingRoom.name}
                            onChange={(e) => setEditingRoom({ code: r.code, name: e.target.value })}
                            className="h-8 flex-1 rounded-lg border border-teal-500 px-2.5 text-sm outline-none"
                          />
                          <button
                            type="submit"
                            className="rounded-lg bg-teal-600 px-2.5 py-1 text-xs font-semibold text-white"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingRoom(null)}
                            className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-600"
                          >
                            Cancel
                          </button>
                        </form>
                      ) : (
                        <>
                          <p className="truncate text-sm font-semibold text-slate-900">{r.name || "Untitled board"}</p>
                          <p className="text-xs text-slate-500">
                            Code <span className="font-mono font-semibold text-slate-700">{r.code}</span> ·{" "}
                            {r.strokeCount} items
                          </p>
                        </>
                      )}
                    </div>

                    {editingRoom?.code !== r.code && (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard.writeText(r.code);
                            setCopiedCode(r.code);
                            setTimeout(() => setCopiedCode(null), 1500);
                          }}
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
                          title="Copy room code"
                        >
                          {copiedCode === r.code ? (
                            <Check className="h-4 w-4 text-teal-600" />
                          ) : (
                            <Clipboard className="h-4 w-4" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingRoom({ code: r.code, name: r.name || "Untitled board" })}
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
                          title="Rename board"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <Link
                          href={`/room/${r.code}`}
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-teal-600 hover:bg-teal-50"
                          title="Open board"
                        >
                          <ExternalLink className="h-4 w-4" />
                        </Link>
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmState({
                              title: `Delete board ${r.code}?`,
                              description: "This permanently deletes the board and all its drawings and messages.",
                              confirmLabel: "Delete Board",
                              danger: true,
                              onConfirm: () => handleDeleteRoom(r.code)
                            })
                          }
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-rose-500 hover:bg-rose-50"
                          title="Delete board"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      </div>

      <ConfirmModal
        open={confirmState !== null}
        title={confirmState?.title || "Confirm"}
        description={confirmState?.description || ""}
        confirmLabel={confirmState?.confirmLabel || "Confirm"}
        danger={confirmState?.danger}
        onConfirm={() => confirmState?.onConfirm()}
        onClose={() => setConfirmState(null)}
      />
    </main>
  );
}

