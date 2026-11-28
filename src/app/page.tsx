"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, ExternalLink, Loader2, LogOut, Plus, Trash2 } from "lucide-react";
import { ConfirmModal } from "@/components/QuickModals";

type AuthUser = {
  id: string;
  name: string;
  email?: string;
  color: string;
  avatar?: string;
  provider?: string;
  isGuest: boolean;
};

type SavedRoom = {
  code: string;
  name: string;
  strokeCount: number;
  updatedAt: string;
};

export default function LandingPage() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState<"create" | "join" | null>(null);
  const [error, setError] = useState("");
  const [user, setUser] = useState<AuthUser | null>(null);
  const [myRooms, setMyRooms] = useState<SavedRoom[]>([]);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((data) => {
        if (cancelled) return;
        const u: AuthUser | null = data.user || null;
        setUser(u);
        if (u && !u.isGuest) {
          setName(u.name);
          fetch("/api/rooms?mine=1")
            .then((res) => res.json())
            .then((d) => {
              if (!cancelled && Array.isArray(d.rooms)) setMyRooms(d.rooms);
            })
            .catch(() => {});
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  async function ensureSession() {
    if (user && !user.isGuest) return;
    const res = await fetch("/api/auth/guest", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: name.trim() || "Guest" })
    });
    if (res.ok) {
      const data = await res.json();
      if (data.user) setUser(data.user);
    }
  }

  async function createRoom() {
    setBusy("create");
    setError("");

    try {
      await ensureSession();
      const response = await fetch("/api/rooms", { method: "POST" });
      if (!response.ok) {
        const d = await response.json().catch(() => ({}));
        throw new Error(d.error || "Could not create a room");
      }
      const data = await response.json();
      router.push(`/room/${data.code}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
      setBusy(null);
    }
  }

  async function joinRoom(event: FormEvent) {
    event.preventDefault();
    const clean = code.replace(/\D/g, "");
    if (clean.length !== 6) return setError("Enter a 6-digit room code");

    setBusy("join");
    setError("");

    try {
      await ensureSession();
      const response = await fetch(`/api/rooms?code=${clean}`);
      const data = await response.json();
      if (!response.ok || !data.exists) throw new Error("Room not found");
      router.push(`/room/${clean}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not join that room");
      setBusy(null);
    }
  }

  async function signOut() {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    setMyRooms([]);
    setName("");
  }

  async function confirmDeleteRoom(roomCode: string) {
    const res = await fetch(`/api/rooms?code=${roomCode}`, { method: "DELETE" });
    if (res.ok) {
      setMyRooms((prev) => prev.filter((r) => r.code !== roomCode));
    }
  }

  return (
    <main className="min-h-screen bg-[#f5f7fb] px-5 py-6">
      {/* Top Bar */}
      <header className="mx-auto flex max-w-5xl items-center justify-between pb-6">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-600 text-sm font-bold text-white shadow-sm">
            S
          </span>
          <span className="text-base font-bold tracking-tight text-slate-900">Sketnix</span>
        </div>

        <div className="flex items-center gap-2.5">
          {user && !user.isGuest ? (
            <>
              <div className="flex items-center gap-2 rounded-full border border-slate-200 bg-white py-1 pl-1.5 pr-3 shadow-xs">
                {user.avatar ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={user.avatar} alt={user.name} className="h-6 w-6 rounded-full object-cover" />
                ) : (
                  <span
                    className="flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold text-white"
                    style={{ backgroundColor: user.color }}
                  >
                    {user.name[0]?.toUpperCase() || "U"}
                  </span>
                )}
                <span className="text-xs font-semibold text-slate-800">{user.name}</span>
              </div>
              <button
                onClick={signOut}
                className="flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 transition hover:bg-slate-50"
                title="Sign out"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Sign out</span>
              </button>
            </>
          ) : (
            <>
              <Link
                href="/login"
                className="flex h-9 items-center rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                Sign in
              </Link>
              <Link
                href="/signup"
                className="flex h-9 items-center rounded-lg bg-teal-600 px-3.5 text-xs font-semibold text-white transition hover:bg-teal-700"
              >
                Sign up
              </Link>
            </>
          )}
        </div>
      </header>

      <section className="mx-auto flex min-h-[calc(100vh-10rem)] max-w-5xl flex-col justify-center">
        <div className="grid w-full gap-8 lg:grid-cols-[1.05fr_0.95fr] lg:items-center">
          <div>
            <p className="mb-4 text-sm font-semibold uppercase tracking-[0.2em] text-teal-700">Sketnix</p>
            <h1 className="max-w-2xl text-5xl font-semibold leading-tight text-slate-950 md:text-7xl">
              Collaborative visual workspace
            </h1>
            <p className="mt-5 max-w-xl text-lg leading-8 text-slate-600">
              Sketch together with live strokes, named cursors, persistent chat, undo history, snapshots, and exports.
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-soft">
            {(!user || user.isGuest) && (
              <div className="mb-4">
                <label className="text-sm font-medium text-slate-700" htmlFor="name">
                  Display name <span className="text-xs font-normal text-slate-400">(Guest mode)</span>
                </label>
                <input
                  id="name"
                  className="mt-2 h-12 w-full rounded-xl border border-slate-300 px-3 outline-none transition focus:border-teal-600 focus:ring-4 focus:ring-teal-100"
                  maxLength={32}
                  placeholder="Ada"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                />
              </div>
            )}

            <button
              className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-slate-950 px-4 font-medium text-white transition hover:bg-slate-800 disabled:opacity-60"
              disabled={busy !== null}
              onClick={createRoom}
            >
              {busy === "create" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
              Create room
            </button>

            <div className="my-5 h-px bg-slate-200" />

            <form onSubmit={joinRoom}>
              <label className="text-sm font-medium text-slate-700" htmlFor="code">
                Join with code
              </label>
              <div className="mt-2 flex gap-2">
                <input
                  id="code"
                  inputMode="numeric"
                  className="h-12 min-w-0 flex-1 rounded-xl border border-slate-300 px-3 text-lg tracking-[0.28em] outline-none transition focus:border-teal-600 focus:ring-4 focus:ring-teal-100"
                  maxLength={6}
                  placeholder="123456"
                  value={code}
                  onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
                />
                <button
                  className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-teal-600 text-white transition hover:bg-teal-700 disabled:opacity-60"
                  disabled={busy !== null}
                  aria-label="Join room"
                >
                  {busy === "join" ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-5 w-5" />}
                </button>
              </div>
            </form>

            {error ? <p className="mt-4 text-sm font-medium text-rose-600">{error}</p> : null}
          </div>
        </div>

        {/* Saved Boards for Signed-In Users */}
        {user && !user.isGuest && myRooms.length > 0 && (
          <div className="mt-12">
            <h2 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-500">Your Saved Boards</h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {myRooms.map((r) => (
                <div
                  key={r.code}
                  className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs transition hover:border-teal-500/40"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900">{r.name || "Untitled board"}</p>
                    <p className="text-xs text-slate-500">
                      Room <span className="font-mono font-semibold">{r.code}</span> · {r.strokeCount} items
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <Link
                      href={`/room/${r.code}`}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-teal-600 transition hover:bg-teal-50"
                      title="Open board"
                    >
                      <ExternalLink className="h-4 w-4" />
                    </Link>
                    <button
                      onClick={() => setDeleteTarget(r.code)}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-rose-500 transition hover:bg-rose-50"
                      title="Delete board"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      <footer className="mx-auto mt-10 flex max-w-5xl flex-wrap items-center justify-between gap-3 border-t border-slate-200/80 pt-5 text-xs text-slate-400">
        <span>Sketnix Collaborative Whiteboard</span>
        <div className="flex items-center gap-4">
          <Link href="/privacy" className="font-medium text-slate-500 hover:text-teal-700">
            Privacy Policy
          </Link>
          <Link href="/terms" className="font-medium text-slate-500 hover:text-teal-700">
            Terms of Service
          </Link>
        </div>
      </footer>

      <ConfirmModal
        open={deleteTarget !== null}
        title={`Delete board ${deleteTarget}?`}
        description="This will permanently delete the board and all its drawings, notes, and chat history."
        confirmLabel="Delete Board"
        danger
        onConfirm={() => {
          if (deleteTarget) confirmDeleteRoom(deleteTarget);
        }}
        onClose={() => setDeleteTarget(null)}
      />
    </main>
  );
}
