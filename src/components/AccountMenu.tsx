"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ChevronDown,
  ExternalLink,
  FolderKanban,
  LogIn,
  LogOut,
  Moon,
  Search,
  Shield,
  Sun,
  Trash2,
  UserCog
} from "lucide-react";
import { UserAvatar } from "@/components/ActiveUsers";
import type { User } from "@/types/whiteboard";

type SavedBoard = {
  code: string;
  name: string;
  strokeCount: number;
};

export function AccountMenu({
  user,
  users,
  followingId,
  onFollowUser,
  roomID,
  isRoomOwner = false,
  onDeleteRoom,
  darkMode = false,
  onToggleDarkMode,
  onSignedOut
}: {
  user: User;
  users?: User[];
  followingId?: string | null;
  onFollowUser?: (u: User) => void;
  roomID?: string;
  isRoomOwner?: boolean;
  onDeleteRoom?: () => void;
  darkMode?: boolean;
  onToggleDarkMode?: () => void;
  onSignedOut?: () => void;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [collabQuery, setCollabQuery] = useState("");
  const [boards, setBoards] = useState<SavedBoard[]>([]);
  const [loadingBoards, setLoadingBoards] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onClick = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onClick);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onClick);
    };
  }, [open]);

  useEffect(() => {
    if (!open || user.isGuest !== false) return;
    let cancelled = false;
    setLoadingBoards(true);
    fetch("/api/rooms?mine=1")
      .then((r) => r.json())
      .then((d) => {
        if (!cancelled && Array.isArray(d.rooms)) setBoards(d.rooms.slice(0, 5));
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingBoards(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, user]);

  async function handleSignOut(allDevices = false) {
    await fetch(allDevices ? "/api/auth/logout?all=true" : "/api/auth/logout", { method: "POST" });
    setOpen(false);
    if (onSignedOut) {
      onSignedOut();
    } else {
      router.push("/login");
      router.refresh();
    }
  }

  const isGuest = user.isGuest !== false;
  const providerLabel = isGuest ? "Guest" : user.provider === "google" ? "Google" : "Email";
  const redirectParam = roomID ? `?redirect=${encodeURIComponent(`/room/${roomID}`)}` : "";

  const activeUsers = users || [];
  const filteredUsers = activeUsers.filter((u) =>
    u.name.toLowerCase().includes(collabQuery.trim().toLowerCase())
  );

  return (
    <div className="relative" ref={rootRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`flex items-center gap-1.5 rounded-full border py-0.5 pl-0.5 pr-2 transition ${
          darkMode
            ? "border-slate-700 bg-slate-900 text-slate-200 hover:border-slate-600 hover:bg-slate-800"
            : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50"
        }`}
        title={`${user.name} (${providerLabel})`}
        aria-expanded={open}
        aria-haspopup="menu"
      >
        <span className="relative">
          <UserAvatar user={user} size="sm" />
          <span
            className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 ${
              darkMode ? "border-slate-900" : "border-white"
            } ${isGuest ? "bg-amber-400" : "bg-teal-500"}`}
          />
        </span>
        <ChevronDown className="h-3.5 w-3.5 opacity-60" />
      </button>

      {open && (
        <div
          role="menu"
          className={`absolute right-0 top-11 z-50 w-72 overflow-hidden rounded-2xl border shadow-2xl ${
            darkMode
              ? "border-slate-700 bg-slate-900 text-slate-100"
              : "border-slate-200 bg-white text-slate-800"
          }`}
        >
          {/* Identity Header */}
          <div className={`flex items-center gap-3 border-b p-3.5 ${darkMode ? "border-slate-800" : "border-slate-100"}`}>
            <UserAvatar user={user} size="lg" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <p className="truncate text-sm font-bold">{user.name}</p>
                <span
                  className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                    isGuest
                      ? darkMode
                        ? "bg-amber-500/20 text-amber-300"
                        : "bg-amber-50 text-amber-700"
                      : darkMode
                        ? "bg-teal-500/20 text-teal-300"
                        : "bg-teal-50 text-teal-700"
                  }`}
                >
                  {providerLabel}
                </span>
              </div>
              <p className={`truncate text-xs ${darkMode ? "text-slate-400" : "text-slate-500"}`}>
                {!isGuest && user.email ? user.email : "Temporary guest session"}
              </p>
            </div>
          </div>

          {/* Excalidraw-style Collaborators List ("Who's here") */}
          {activeUsers.length > 0 && (
            <div className={`border-b p-2.5 ${darkMode ? "border-slate-800" : "border-slate-100"}`}>
              <div className="mb-1.5 flex items-center justify-between px-1.5">
                <span className={`text-[10px] font-bold uppercase tracking-wider ${darkMode ? "text-slate-400" : "text-slate-400"}`}>
                  In this room ({activeUsers.length})
                </span>
              </div>

              {activeUsers.length >= 6 && (
                <div className="relative mb-2">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    value={collabQuery}
                    onChange={(e) => setCollabQuery(e.target.value)}
                    placeholder="Find collaborator..."
                    className={`h-8 w-full rounded-lg border pl-8 pr-2 text-xs outline-none ${
                      darkMode
                        ? "border-slate-700 bg-slate-800 text-slate-100 placeholder:text-slate-500"
                        : "border-slate-200 bg-slate-50 text-slate-800 placeholder:text-slate-400"
                    }`}
                  />
                </div>
              )}

              <div className="max-h-36 space-y-0.5 overflow-y-auto">
                {filteredUsers.map((u) => {
                  const isSelf = u.id === user.id;
                  const isFollowing = followingId === u.id;
                  return (
                    <button
                      key={u.id}
                      type="button"
                      disabled={isSelf}
                      onClick={() => {
                        if (!isSelf) onFollowUser?.(u);
                      }}
                      className={`flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left text-xs transition ${
                        isSelf
                          ? "cursor-default opacity-90"
                          : darkMode
                            ? "hover:bg-slate-800"
                            : "hover:bg-slate-50"
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <UserAvatar user={u} size="sm" />
                        <span className="truncate font-medium">{u.name}</span>
                      </span>
                      {isSelf ? (
                        <span className={`text-[10px] font-semibold ${darkMode ? "text-slate-400" : "text-slate-400"}`}>
                          You
                        </span>
                      ) : (
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                            isFollowing
                              ? "bg-teal-600 text-white"
                              : darkMode
                                ? "bg-slate-800 text-slate-300"
                                : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {isFollowing ? "Following" : "Follow"}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Quick Saved Boards (Signed-in only) */}
          {!isGuest && (
            <div className={`border-b p-2.5 ${darkMode ? "border-slate-800" : "border-slate-100"}`}>
              <div className="mb-1 flex items-center justify-between px-1.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Recent Saved Boards
                </span>
                <Link
                  href="/account"
                  onClick={() => setOpen(false)}
                  className="text-[10px] font-semibold text-teal-600 hover:underline"
                >
                  Manage all
                </Link>
              </div>
              {loadingBoards ? (
                <p className="px-2 py-1.5 text-xs text-slate-400">Loading...</p>
              ) : boards.length === 0 ? (
                <p className="px-2 py-1.5 text-xs text-slate-400">No saved boards yet</p>
              ) : (
                <div className="space-y-0.5">
                  {boards.map((b) => (
                    <Link
                      key={b.code}
                      href={`/room/${b.code}`}
                      onClick={() => setOpen(false)}
                      className={`flex items-center justify-between rounded-lg px-2 py-1.5 text-xs transition ${
                        b.code === roomID
                          ? darkMode
                            ? "bg-teal-500/15 text-teal-300"
                            : "bg-teal-50 text-teal-700"
                          : darkMode
                            ? "hover:bg-slate-800"
                            : "hover:bg-slate-50"
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <FolderKanban className="h-3.5 w-3.5 shrink-0 opacity-70" />
                        <span className="truncate font-medium">{b.name || "Untitled board"}</span>
                      </span>
                      <span className="ml-2 flex shrink-0 items-center gap-1 font-mono text-[10px] opacity-60">
                        {b.code}
                        <ExternalLink className="h-3 w-3" />
                      </span>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Account & Room Controls */}
          <div className="space-y-0.5 p-2">
            {!isGuest ? (
              <Link
                href="/account"
                onClick={() => setOpen(false)}
                className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-semibold transition ${
                  darkMode ? "hover:bg-slate-800" : "hover:bg-slate-50"
                }`}
              >
                <UserCog className="h-4 w-4 text-teal-600" />
                Account Dashboard
              </Link>
            ) : (
              <Link
                href={`/login${redirectParam}`}
                onClick={() => setOpen(false)}
                className="flex w-full items-center gap-2.5 rounded-lg bg-teal-600 px-2.5 py-2 text-xs font-semibold text-white transition hover:bg-teal-700"
              >
                <LogIn className="h-4 w-4" />
                Sign in / Create Account
              </Link>
            )}

            {onToggleDarkMode && (
              <button
                type="button"
                onClick={() => {
                  onToggleDarkMode();
                  setOpen(false);
                }}
                className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium transition ${
                  darkMode ? "hover:bg-slate-800" : "hover:bg-slate-50"
                }`}
              >
                {darkMode ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4 text-slate-500" />}
                {darkMode ? "Switch to Light Mode" : "Switch to Dark Mode"}
              </button>
            )}

            {isRoomOwner && onDeleteRoom && (
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onDeleteRoom();
                }}
                className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-rose-600 transition ${
                  darkMode ? "hover:bg-rose-500/10" : "hover:bg-rose-50"
                }`}
              >
                <Trash2 className="h-4 w-4" />
                Delete This Room
              </button>
            )}

            {!isGuest && (
              <>
                <div className={`my-1 h-px ${darkMode ? "bg-slate-800" : "bg-slate-100"}`} />
                <button
                  type="button"
                  onClick={() => handleSignOut(false)}
                  className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium transition ${
                    darkMode ? "hover:bg-slate-800" : "hover:bg-slate-50"
                  }`}
                >
                  <LogOut className="h-4 w-4 text-slate-400" />
                  Sign out
                </button>
                <button
                  type="button"
                  onClick={() => handleSignOut(true)}
                  className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-rose-600 transition ${
                    darkMode ? "hover:bg-rose-500/10" : "hover:bg-rose-50"
                  }`}
                >
                  <Shield className="h-4 w-4" />
                  Sign out all devices
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

