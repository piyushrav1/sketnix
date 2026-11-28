import { createServer } from "node:http";
import next from "next";
import { Server } from "socket.io";
import { connectMongo } from "./src/server/db.js";
import { Room, Stroke, Message, Snapshot } from "./src/server/models.js";
import { getAuthSecret, getSessionFromCookieHeader, isSafeHttpUrl } from "./src/server/auth.js";

const dev = process.env.NODE_ENV !== "production";
const app = next({ dev });
const handle = app.getRequestHandler();
const port = Number(process.env.PORT || 3000);

const activeStrokes = new Map();
const activeUsersByRoom = new Map();

function strokeKey(roomID, strokeID) {
  return `${roomID}:${strokeID}`;
}

function roomUsers(roomID) {
  if (!activeUsersByRoom.has(roomID)) activeUsersByRoom.set(roomID, new Map());
  return activeUsersByRoom.get(roomID);
}

function formatPublicUser({ id, name, color, avatar }) {
  return { id, name, color, ...(avatar ? { avatar } : {}) };
}

function publicUsers(roomID) {
  return [...roomUsers(roomID).values()].map(formatPublicUser);
}

async function getRoomState(roomID) {
  const [snapshot, strokes, messages] = await Promise.all([
    Snapshot.findOne({ roomID }).sort({ createdAt: -1 }).lean(),
    Stroke.find({ roomID, isDeleted: false }).sort({ zIndex: 1 }).lean(),
    Message.find({ roomID }).sort({ createdAt: -1 }).limit(80).lean()
  ]);

  return {
    snapshot: snapshot ? { image: snapshot.image, strokeCount: snapshot.strokeCount } : null,
    strokes: strokes.map((stroke) => ({
      strokeID: stroke.strokeID,
      author: stroke.author,
      points: stroke.points,
      style: stroke.style,
      zIndex: stroke.zIndex,
      ...(stroke.kind ? { kind: stroke.kind } : {}),
      ...(stroke.text !== undefined ? { text: stroke.text } : {}),
      ...(stroke.box ? { box: stroke.box } : {}),
      ...(stroke.groupId ? { groupId: stroke.groupId } : {}),
      ...(stroke.locked ? { locked: stroke.locked } : {}),
      ...(stroke.angle !== undefined ? { angle: stroke.angle } : {}),
      ...(stroke.link ? { link: stroke.link } : {}),
      ...(stroke.imageData ? { imageData: stroke.imageData } : {}),
      ...(stroke.startBinding ? { startBinding: stroke.startBinding } : {}),
      ...(stroke.endBinding ? { endBinding: stroke.endBinding } : {})
    })),
    messages: messages.reverse().map((message) => ({
      id: message._id.toString(),
      author: message.author,
      body: message.body,
      createdAt: message.createdAt
    }))
  };
}

await app.prepare();
getAuthSecret();
await connectMongo();

const allowedOrigins = new Set(
  [
    "http://localhost:3000",
    "https://sketnix.piyushravi.in",
    "https://sketnix.onrender.com",
    process.env.APP_URL
  ]
    .filter(Boolean)
    .map((o) => o.replace(/\/$/, ""))
);

const httpServer = createServer((req, res) => handle(req, res));
const io = new Server(httpServer, {
  cors: {
    origin: (origin, cb) => {
      if (!origin || allowedOrigins.has(origin.replace(/\/$/, ""))) {
        return cb(null, true);
      }
      return cb(new Error("Origin not allowed"));
    },
    credentials: true
  },
  maxHttpBufferSize: 8e6
});

io.use(async (socket, next) => {
  try {
    const authUser = await getSessionFromCookieHeader(socket.handshake.headers.cookie || "");
    socket.data.authUser = authUser;
    next();
  } catch {
    next();
  }
});

function safeSocketHandler(fn) {
  return async (...args) => {
    try {
      await fn(...args);
    } catch (err) {
      console.error("[Sketnix Socket Error]", err?.message || err);
    }
  };
}

io.on("connection", (socket) => {
  const on = (event, fn) => socket.on(event, safeSocketHandler(fn));

  on("join-room", async ({ roomID, user }) => {
    if (!/^\d{6}$/.test(roomID || "")) return socket.emit("room-error", "Invalid room code");

    const room = await Room.findOne({ code: roomID });
    if (!room) return socket.emit("room-error", "Room not found");

    const authUser = socket.data.authUser;
    const member = authUser
      ? { id: authUser.id, name: authUser.name, color: authUser.color, avatar: authUser.avatar || "" }
      : {
          id: `anon_${socket.id}`,
          name: user?.name?.trim()?.slice(0, 32) || "Guest",
          color: user?.color || "#2563eb",
          avatar: ""
        };

    socket.data.roomID = roomID;
    socket.data.user = member;
    socket.join(roomID);
    roomUsers(roomID).set(socket.id, member);

    const state = await getRoomState(roomID);
    socket.emit("room-state", { ...state, ownerId: room.ownerId || null });
    io.to(roomID).emit("users-update", publicUsers(roomID));
  });

  socket.on("cursor-move", ({ x, y }) => {
    const { roomID, user } = socket.data;
    if (!roomID || !user) return;
    socket.to(roomID).emit("cursor-move", { user, x, y });
  });

  socket.on("cursor-leave", () => {
    const { roomID, user } = socket.data;
    if (!roomID || !user) return;
    socket.to(roomID).emit("cursor-leave", { id: user.id });
  });

  socket.on("start-stroke", ({ strokeID, color, width, opacity, variant, fill, dashed, roughness, seed, startBinding, endBinding, initialCoords }) => {
    const { roomID, user } = socket.data;
    if (!roomID || !user || !strokeID || !initialCoords) return;

    const style = {
      color,
      width,
      ...(opacity !== undefined ? { opacity } : {}),
      ...(variant ? { variant } : {}),
      ...(fill ? { fill } : {}),
      ...(dashed ? { dashed } : {}),
      ...(roughness !== undefined ? { roughness } : {}),
      ...(seed !== undefined ? { seed } : {})
    };

    const stroke = {
      strokeID,
      roomID,
      author: { id: user.id, name: user.name },
      points: [initialCoords],
      style,
      ...(startBinding ? { startBinding } : {}),
      ...(endBinding ? { endBinding } : {}),
      startedAt: Date.now()
    };

    activeStrokes.set(strokeKey(roomID, strokeID), stroke);
    socket.to(roomID).emit("start-stroke", {
      strokeID,
      author: stroke.author,
      point: initialCoords,
      style: stroke.style
    });
  });

  socket.on("stream-stroke", ({ strokeID, point }) => {
    const { roomID } = socket.data;
    if (!roomID || !strokeID || !point) return;

    const stroke = activeStrokes.get(strokeKey(roomID, strokeID));
    if (!stroke) return;

    stroke.points.push(point);
    socket.to(roomID).emit("stream-stroke", { strokeID, point });
  });

  on("end-stroke", async ({ strokeID, snapshot }) => {
    const { roomID } = socket.data;
    if (!roomID || !strokeID) return;

    const key = strokeKey(roomID, strokeID);
    const active = activeStrokes.get(key);
    if (!active) return;

    activeStrokes.delete(key);
    const room = await Room.findOneAndUpdate({ code: roomID }, { $inc: { strokeCount: 1 } }, { new: true });
    const zIndex = room?.strokeCount || Date.now();

    await Stroke.create({
      strokeID: active.strokeID,
      roomID,
      author: active.author,
      points: active.points,
      style: active.style,
      ...(active.startBinding ? { startBinding: active.startBinding } : {}),
      ...(active.endBinding ? { endBinding: active.endBinding } : {}),
      zIndex
    });

    if (snapshot && zIndex % 50 === 0) {
      const saved = await Snapshot.create({ roomID, image: snapshot, strokeCount: zIndex });
      await Room.updateOne({ code: roomID }, { latestSnapshot: saved._id });
      io.to(roomID).emit("snapshot-saved", { strokeCount: zIndex });
    }

    io.to(roomID).emit("end-stroke", { strokeID, zIndex });
  });

  on("undo-request", async () => {
    const { roomID, user } = socket.data;
    if (!roomID || !user) return;

    const stroke = await Stroke.findOneAndUpdate(
      { roomID, "author.id": user.id, isDeleted: false },
      { isDeleted: true },
      { sort: { zIndex: -1 }, new: true }
    );

    if (stroke) io.to(roomID).emit("remove-stroke", { strokeID: stroke.strokeID });
  });

  on("redo-request", async () => {
    const { roomID, user } = socket.data;
    if (!roomID || !user) return;

    const stroke = await Stroke.findOneAndUpdate(
      { roomID, "author.id": user.id, isDeleted: true },
      { isDeleted: false },
      { sort: { zIndex: -1 }, new: true }
    ).lean();

    if (stroke) {
      io.to(roomID).emit("restore-stroke", {
        strokeID: stroke.strokeID,
        author: stroke.author,
        points: stroke.points,
        style: stroke.style,
        zIndex: stroke.zIndex,
        ...(stroke.kind ? { kind: stroke.kind } : {}),
        ...(stroke.text !== undefined ? { text: stroke.text } : {}),
        ...(stroke.box ? { box: stroke.box } : {}),
        ...(stroke.groupId ? { groupId: stroke.groupId } : {}),
        ...(stroke.locked ? { locked: stroke.locked } : {}),
        ...(stroke.angle !== undefined ? { angle: stroke.angle } : {}),
        ...(stroke.link ? { link: stroke.link } : {}),
        ...(stroke.imageData ? { imageData: stroke.imageData } : {}),
        ...(stroke.startBinding ? { startBinding: stroke.startBinding } : {}),
        ...(stroke.endBinding ? { endBinding: stroke.endBinding } : {})
      });
    }
  });

  on("remove-stroke", async ({ strokeID }) => {
    const { roomID } = socket.data;
    if (!roomID || !strokeID) return;

    const stroke = await Stroke.findOneAndUpdate(
      { roomID, strokeID, isDeleted: false },
      { isDeleted: true }
    );

    if (stroke) socket.to(roomID).emit("remove-stroke", { strokeID });
  });

  on("move-strokes", async ({ updates }) => {
    const { roomID } = socket.data;
    if (!roomID || !Array.isArray(updates) || updates.length === 0) return;

    const ops = updates
      .filter((u) => u?.strokeID && Array.isArray(u.points) && u.points.length > 0)
      .map((u) => ({
        updateOne: {
          filter: { roomID, strokeID: u.strokeID, isDeleted: false },
          update: {
            $set: {
              points: u.points,
              ...(u.box ? { box: u.box } : {}),
              ...(u.style ? { style: u.style } : {})
            }
          }
        }
      }));

    if (ops.length > 0) {
      await Stroke.bulkWrite(ops);
      socket.to(roomID).emit("strokes-moved", { updates });
    }
  });

  on("reorder-strokes", async ({ strokeIDs, direction }) => {
    const { roomID } = socket.data;
    if (!roomID || !Array.isArray(strokeIDs) || strokeIDs.length === 0) return;

    const all = await Stroke.find({ roomID, isDeleted: false }).sort({ zIndex: 1 }).lean();
    if (all.length === 0) return;

    let nextZ = direction === "front" ? (all[all.length - 1].zIndex || 0) + 1 : (all[0].zIndex || 0) - strokeIDs.length;
    const updates = strokeIDs.map((strokeID) => ({ strokeID, zIndex: nextZ++ }));

    await Stroke.bulkWrite(
      updates.map((u) => ({
        updateOne: {
          filter: { roomID, strokeID: u.strokeID },
          update: { $set: { zIndex: u.zIndex } }
        }
      }))
    );

    if (direction === "front") {
      await Room.updateOne({ code: roomID }, { $max: { strokeCount: nextZ } });
    }

    io.to(roomID).emit("strokes-reordered", { updates });
  });

  on("patch-strokes", async ({ patches }) => {
    const { roomID } = socket.data;
    if (!roomID || !Array.isArray(patches) || patches.length === 0) return;

    const cleanPatches = patches
      .filter((p) => p?.strokeID)
      .map((p) => ({
        ...p,
        ...(p.link !== undefined ? { link: p.link === "" ? "" : isSafeHttpUrl(p.link) ? p.link : "" } : {})
      }));

    const ops = cleanPatches.map((p) => {
      const set = {};
      if (p.points) set.points = p.points;
      if (p.box) set.box = p.box;
      if (p.style) set.style = p.style;
      if (p.groupId !== undefined) set.groupId = p.groupId;
      if (p.locked !== undefined) set.locked = p.locked;
      if (p.angle !== undefined) set.angle = p.angle;
      if (p.link !== undefined) set.link = p.link;
      return {
        updateOne: {
          filter: { roomID, strokeID: p.strokeID, isDeleted: false },
          update: { $set: set }
        }
      };
    });

    if (ops.length > 0) {
      await Stroke.bulkWrite(ops);
      socket.to(roomID).emit("strokes-patched", { patches: cleanPatches });
    }
  });

  on("import-strokes", async ({ items }) => {
    const { roomID, user } = socket.data;
    if (!roomID || !user || !Array.isArray(items) || items.length === 0) return;

    const safeItems = items.slice(0, 500).filter((item) => item && item.strokeID);
    if (safeItems.length === 0) return;

    const room = await Room.findOneAndUpdate(
      { code: roomID },
      { $inc: { strokeCount: safeItems.length } },
      { new: true }
    );
    let z = (room?.strokeCount || safeItems.length) - safeItems.length + 1;

    const docs = safeItems.map((item) => ({
      strokeID: String(item.strokeID),
      roomID,
      author: { id: user.id, name: user.name },
      points: Array.isArray(item.points) ? item.points : [],
      style: item.style || { color: "#111827", width: 4 },
      zIndex: z++,
      kind: item.kind || "stroke",
      ...(item.text !== undefined ? { text: String(item.text) } : {}),
      ...(item.box ? { box: item.box } : {}),
      ...(item.groupId ? { groupId: item.groupId } : {}),
      ...(item.locked ? { locked: Boolean(item.locked) } : {}),
      ...(item.link && isSafeHttpUrl(item.link) ? { link: item.link } : {})
    }));

    await Stroke.insertMany(docs, { ordered: false }).catch(() => {});
    io.to(roomID).emit("strokes-imported", { items: docs });
  });

  on("upsert-item", async ({ strokeID, points, style, kind, text, box, imageData, angle, link, startBinding, endBinding }) => {
    const { roomID, user } = socket.data;
    if (!roomID || !user || !strokeID || !Array.isArray(points) || points.length === 0) return;

    const existing = await Stroke.findOne({ roomID, strokeID });
    if (existing) {
      existing.points = points;
      existing.style = style;
      if (kind) existing.kind = kind;
      if (text !== undefined) existing.text = text;
      if (box) existing.box = box;
      if (imageData !== undefined) existing.imageData = imageData;
      if (angle !== undefined) existing.angle = angle;
      if (link !== undefined) existing.link = link === "" ? "" : isSafeHttpUrl(link) ? link : "";
      if (startBinding !== undefined) existing.startBinding = startBinding;
      if (endBinding !== undefined) existing.endBinding = endBinding;
      existing.isDeleted = false;
      await existing.save();

      io.to(roomID).emit("item-upserted", {
        strokeID: existing.strokeID,
        author: existing.author,
        points: existing.points,
        style: existing.style,
        zIndex: existing.zIndex,
        kind: existing.kind,
        text: existing.text,
        box: existing.box,
        imageData: existing.imageData,
        angle: existing.angle,
        link: existing.link,
        startBinding: existing.startBinding,
        endBinding: existing.endBinding
      });
      return;
    }

    const room = await Room.findOneAndUpdate({ code: roomID }, { $inc: { strokeCount: 1 } }, { new: true });
    const zIndex = room?.strokeCount || Date.now();
    const author = { id: user.id, name: user.name };

    const created = await Stroke.create({
      strokeID,
      roomID,
      author,
      points,
      style,
      zIndex,
      kind: kind || "text",
      text: text || "",
      ...(box ? { box } : {}),
      ...(imageData ? { imageData } : {}),
      ...(angle !== undefined ? { angle } : {}),
      ...(link && isSafeHttpUrl(link) ? { link } : {}),
      ...(startBinding ? { startBinding } : {}),
      ...(endBinding ? { endBinding } : {})
    });

    io.to(roomID).emit("item-upserted", {
      strokeID: created.strokeID,
      author: created.author,
      points: created.points,
      style: created.style,
      zIndex: created.zIndex,
      kind: created.kind,
      text: created.text,
      box: created.box,
      imageData: created.imageData,
      angle: created.angle,
      link: created.link,
      startBinding: created.startBinding,
      endBinding: created.endBinding
    });
  });

  socket.on("camera-sync", ({ x, y, zoom }) => {
    const { roomID, user } = socket.data;
    if (!roomID || !user) return;
    socket.to(roomID).emit("camera-sync", { userId: user.id, x, y, zoom });
  });

  socket.on("laser-move", ({ x, y, color, phase }) => {
    const { roomID, user } = socket.data;
    if (!roomID || !user) return;
    socket.to(roomID).emit("laser-move", { id: user.id, x, y, color, phase });
  });

  on("clear-canvas", async () => {
    const { roomID } = socket.data;
    if (!roomID) return;

    await Promise.all([
      Stroke.updateMany({ roomID }, { isDeleted: true }),
      Snapshot.deleteMany({ roomID }),
      Room.updateOne({ code: roomID }, { strokeCount: 0, latestSnapshot: null })
    ]);

    io.to(roomID).emit("clear-canvas");
  });

  on("delete-room", async () => {
    const { roomID, user } = socket.data;
    if (!roomID) return;

    const room = await Room.findOne({ code: roomID }).select("ownerId").lean();
    if (!room) return;
    if (!socket.data.authUser || (room.ownerId && user?.id !== room.ownerId)) {
      return socket.emit("room-error", "Only the room owner can delete this room");
    }

    await Promise.all([
      Room.deleteOne({ code: roomID }),
      Stroke.deleteMany({ roomID }),
      Message.deleteMany({ roomID }),
      Snapshot.deleteMany({ roomID })
    ]);

    for (const [key, stroke] of activeStrokes.entries()) {
      if (stroke.roomID === roomID) activeStrokes.delete(key);
    }
    activeUsersByRoom.delete(roomID);

    io.to(roomID).emit("room-deleted");
  });

  on("chat-message", async ({ body }) => {
    const { roomID, user } = socket.data;
    const clean = body?.trim();
    if (!roomID || !user || !clean) return;

    const message = await Message.create({
      roomID,
      author: { id: user.id, name: user.name },
      body: clean.slice(0, 1000)
    });

    io.to(roomID).emit("chat-message", {
      id: message._id.toString(),
      author: message.author,
      body: message.body,
      createdAt: message.createdAt
    });
  });

  socket.on("disconnect", () => {
    const { roomID } = socket.data;
    if (!roomID) return;

    for (const [key, stroke] of activeStrokes.entries()) {
      if (stroke.roomID === roomID && stroke.author.id === socket.data.user?.id) activeStrokes.delete(key);
    }

    const users = roomUsers(roomID);
    users.delete(socket.id);
    const remaining = [...users.values()].map(formatPublicUser);
    if (users.size === 0) {
      activeUsersByRoom.delete(roomID);
    }
    io.to(roomID).emit("users-update", remaining);
    socket.to(roomID).emit("cursor-leave", { id: socket.data.user?.id || socket.id });
  });
});

httpServer.listen(port, () => {
  console.log(`Sketnix ready on http://localhost:${port}`);
});
