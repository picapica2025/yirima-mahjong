import { env } from "cloudflare:workers";
import type { RoomState } from "./riichi";

// Drizzle migration 0000 owns the table. Polling must only read it.
export async function readRoom(code: string) {
  const row = await env.DB.prepare(
    "SELECT state_json, revision FROM mahjong_rooms WHERE code = ?",
  )
    .bind(code)
    .first<{ state_json: string; revision: number }>();
  if (!row) return null;
  return { state: JSON.parse(row.state_json) as RoomState, revision: row.revision };
}

export async function insertRoom(state: RoomState) {
  const now = Date.now();
  const result = await env.DB.prepare(
    "INSERT OR IGNORE INTO mahjong_rooms (code, state_json, revision, created_at, updated_at) VALUES (?, ?, 0, ?, ?)",
  )
    .bind(state.code, JSON.stringify(state), now, now)
    .run();
  return Number(result.meta.changes ?? 0) === 1;
}

export async function mutateRoom(
  code: string,
  mutate: (state: RoomState) => RoomState | Promise<RoomState>,
) {
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const loaded = await readRoom(code);
    if (!loaded) return null;
    const next = await mutate(loaded.state);
    const result = await env.DB.prepare(
      "UPDATE mahjong_rooms SET state_json = ?, revision = revision + 1, updated_at = ? WHERE code = ? AND revision = ?",
    )
      .bind(JSON.stringify(next), Date.now(), code, loaded.revision)
      .run();
    if (Number(result.meta.changes ?? 0) === 1) {
      return { state: next, revision: loaded.revision + 1 };
    }
  }
  throw new Error("Room changed too quickly; please retry");
}
