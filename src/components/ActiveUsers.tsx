"use client";

import { useEffect, useState } from "react";
import type { User } from "@/types/whiteboard";

export function UserAvatar({
  user,
  size = "md",
  className = ""
}: {
  user: Pick<User, "name" | "color" | "avatar">;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [user.avatar]);

  const showImg = Boolean(user.avatar && !imgError);
  const sizeClass =
    size === "sm" ? "h-7 w-7 text-[11px]" : size === "lg" ? "h-11 w-11 text-sm" : "h-9 w-9 text-xs";

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full font-semibold text-white select-none ${sizeClass} ${className}`}
      style={showImg ? undefined : { backgroundColor: user.color || "#0d9488" }}
    >
      {showImg ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={user.avatar}
          alt={user.name}
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        initials(user.name || "Guest")
      )}
    </span>
  );
}

export function ActiveUsers({
  users,
  currentUserId,
  followingId,
  onSelectUser
}: {
  users: User[];
  currentUserId?: string;
  followingId?: string | null;
  onSelectUser?: (user: User) => void;
}) {
  const others = users.filter((u) => u.id !== currentUserId);
  const visible = others.slice(0, 6);

  if (others.length === 0) return null;

  return (
    <div className="hidden items-center gap-1 md:flex">
      {visible.map((user) => {
        const isFollowing = followingId === user.id;
        return (
          <button
            type="button"
            key={user.id}
            onClick={() => onSelectUser?.(user)}
            className={`rounded-full border-2 shadow-sm transition ${
              isFollowing ? "scale-105 border-teal-500 ring-2 ring-teal-400" : "border-white hover:scale-105"
            }`}
            title={isFollowing ? `Stop following ${user.name}` : `Follow ${user.name}`}
          >
            <UserAvatar user={user} size="md" />
          </button>
        );
      })}
      {others.length > 6 ? (
        <div className="flex h-9 min-w-9 items-center justify-center rounded-full bg-slate-200 px-2 text-xs font-semibold text-slate-700">
          +{others.length - 6}
        </div>
      ) : null}
    </div>
  );
}

export function initials(name: string) {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join("") || "G"
  );
}
