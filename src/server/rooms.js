import { Room } from "./models.js";

export function makeRoomCode() {
  return String(Math.floor(100000 + Math.random() * 900000));
}

export async function createRoom(options = {}) {
  const { ownerId = null, name } = options;
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const code = makeRoomCode();
    try {
      return await Room.create({
        code,
        ...(ownerId ? { ownerId, members: [{ userId: ownerId, role: "owner" }] } : {}),
        ...(name ? { name: String(name).trim().slice(0, 64) } : {})
      });
    } catch (error) {
      if (error?.code !== 11000) throw error;
    }
  }

  throw new Error("Could not allocate a room code");
}
