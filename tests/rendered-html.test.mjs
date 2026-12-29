import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("defines the multi-rule landing experience and retains the original identity", async () => {
  const [page, layout, hall, board] = await Promise.all([
    readFile(new URL("../app/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/layout.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/hall.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/board.tsx", import.meta.url), "utf8"),
  ]);
  assert.match(layout, /谐不压怔！一日麻！/);
  assert.match(page, /杨振山快来，就等你来玩了！/);
  assert.match(hall, /免登入/);
  assert.match(hall, /建立四人房/);
  assert.match(hall, /單人練習/);
  assert.match(hall, /自訂房規/);
  assert.match(board, /原房再開一場/);
  assert.doesNotMatch(`${page}\n${layout}`, /codex-preview|Your site is taking shape|react-loading-skeleton/i);
});

test("keeps room state server-backed and private by construction", async () => {
  const [page, roomApi, engine, hosting, schema] = await Promise.all([
    readFile(new URL("../app/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/api/rooms/[code]/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../lib/game.ts", import.meta.url), "utf8"),
    readFile(new URL("../.openai/hosting.json", import.meta.url), "utf8"),
    readFile(new URL("../drizzle/0000_careful_tony_stark.sql", import.meta.url), "utf8"),
  ]);
  assert.match(hosting, /"d1": "DB"/);
  assert.match(schema, /CREATE TABLE `mahjong_rooms`/);
  assert.match(roomApi, /publicView/);
  assert.match(engine, /p\.seat === viewer\?\.seat \? sortTiles\(p\.hand\) : undefined/);
  assert.match(page, /X-Mahjong-Seat/);
  assert.doesNotMatch(page, /\?token=/);
  assert.match(page, /localStorage\.setItem\(`yique-riichi:/);
  assert.doesNotMatch(page, /password|email|sign.?in/i);
});
