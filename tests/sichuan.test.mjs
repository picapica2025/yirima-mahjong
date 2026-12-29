import assert from "node:assert/strict";
import test from "node:test";
import { settleKong, settleWall, sichuanPayment, sichuanScore } from "../lib/sichuan.ts";

const tiles = (types) => types.map((type, id) => ({ id, type }));
const meld = (type, kind = "pon") => ({ kind, tiles: tiles(Array(kind === "kan" ? 4 : 3).fill(type)) });
const player = (seat = 0) => ({ seat, name: `P${seat}`, score: 0, wins: 0, missingSuit: 2, hand: [], melds: [] });
const room = (id) => ({ rules: { id }, game: { wall: [] }, players: [0, 1, 2, 3].map(player) });
const scores = (state) => state.players.map((p) => p.score);

function normal(pair, sequences, triplets = [], kans = []) {
  return {
    special: "normal", pair, sequences, triplets, kans,
    types: [pair, pair, ...sequences.flatMap((t) => [t, t + 1, t + 2]),
      ...triplets.flatMap((t) => [t, t, t]), ...kans.flatMap((t) => [t, t, t, t])],
  };
}

const plain = normal(4, [0, 3, 10, 15]);
const live = { wall: tiles([8]) };

test("平胡零番也可胡；缺門、字牌、吃牌和其他玩法的特殊牌型不能胡", () => {
  assert.deepEqual(sichuanScore(plain, player(), live, false), { han: 0, yaku: ["平胡"] });
  assert.equal(sichuanScore(plain, { ...player(), missingSuit: undefined }, live, true), null);
  assert.equal(sichuanScore(plain, { ...player(), missingSuit: 0 }, live, true), null);
  assert.equal(sichuanScore(normal(27, [0, 3, 10, 15]), player(), live, false), null);
  assert.equal(sichuanScore(plain, { ...player(), melds: [{ kind: "chi" }] }, live, false), null);
  for (const special of ["orphans", "four-red"]) {
    assert.equal(sichuanScore({ ...plain, special }, player(), live, false), null);
  }
});

test("七對允許四張當兩對，另計一根；清七對封頂，自摸只加底", () => {
  const pairs = { special: "pairs", types: [0, 0, 0, 0, 1, 1, 3, 3, 4, 4, 6, 6, 12, 12] };
  assert.equal(sichuanScore(pairs, player(), live, false).han, 3);
  assert.equal(sichuanScore(pairs, { ...player(), melds: [meld(0)] }, live, false), null);
  const pure = { ...pairs, types: pairs.types.map((t) => t === 12 ? 8 : t) };
  assert.equal(sichuanScore(pure, player(), live, true).han, 4);
  assert.deepEqual([0, 1, 2, 3, 4, 5].map((n) => sichuanPayment(n, false)), [1, 2, 4, 8, 16, 16]);
  assert.deepEqual([0, 1, 2, 3, 4, 5].map((n) => sichuanPayment(n, true)), [2, 3, 5, 9, 17, 17]);
});

test("金鉤釣包含對對胡，槓只計一根；帶么九需每一組與將牌都有么九", () => {
  const shape = normal(4, [], [1, 11, 14], [7]);
  const open = { ...player(), melds: [meld(1), meld(11), meld(14), meld(7, "kan")] };
  assert.equal(sichuanScore(shape, open, live, false).han, 3);
  assert.equal(sichuanScore(shape, { ...player(), melds: [meld(7, "kan")] }, live, false).han, 2);
  assert.equal(sichuanScore(normal(0, [0, 6, 9, 15]), player(), live, false).han, 2);
  assert.equal(sichuanScore(normal(4, [0, 6, 9, 15]), player(), live, false).han, 0);
});

test("槓上與海底可累計；搶補槓並非槓上炮；查叫忽略所有事件", () => {
  const end = { wall: [], afterKan: true };
  const robbed = { ...live, afterKan: true, robKan: true };
  assert.equal(sichuanScore(plain, player(), end, true).han, 2);
  assert.equal(sichuanScore(plain, player(), end, false).han, 2);
  assert.equal(sichuanScore(plain, player(), robbed, false).han, 1);
  assert.ok(sichuanScore(plain, player(), robbed, false).yaku.includes("搶槓胡"));
  for (const game of [end, robbed]) {
    assert.deepEqual(sichuanScore(plain, player(), game, false, true), { han: 0, yaku: ["平胡"] });
  }
});

test("直槓只收放槓家；血戰退出者不付暗槓或補槓，血流已胡仍付", () => {
  for (const id of ["battle", "river"]) {
    const state = room(id);
    state.players[3].wins = 1;
    settleKong(state, 0, "open", 1);
    assert.deepEqual(scores(state), [2, -2, 0, 0]);
    settleKong(state, 0, "closed");
    assert.deepEqual(scores(state), id === "battle" ? [6, -4, -2, 0] : [8, -4, -2, -2]);
    settleKong(state, 0, "added");
    assert.deepEqual(scores(state), id === "battle" ? [8, -5, -3, 0] : [11, -5, -3, -3]);
    assert.equal(state.game.adjustments.length, 3);
  }
});

test("查花豬與大叫分開；按各聽家最高分，不查缺門、第五張或已退出者", () => {
  for (const id of ["battle", "river"]) {
    const state = room(id);
    state.game.adjustments = ["先前槓分"];
    state.players[0].hand = tiles([18]); // 花豬，只付封頂。
    state.players[1].hand = tiles([4]);
    state.players[1].melds = [meld(4)]; // 手牌和明牌共四張，不能用第五張聽牌。
    state.players[3].wins = 1;
    settleWall(state, (p, tile) => {
      assert.notEqual(p.seat, 0);
      assert.ok(tile.type >= 0 && tile.type < 18);
      if (p.seat === 1) {
        assert.notEqual(tile.type, 4);
        return null;
      }
      if (p.seat === 3) {
        assert.equal(id, "river");
        return tile.type === 5 ? 4 : null;
      }
      return tile.type === 1 ? 2 : tile.type === 7 ? 8 : null;
    });
    assert.deepEqual(scores(state), id === "battle" ? [-32, 8, 24, 0] : [-48, 4, 24, 20]);
    assert.equal(state.game.adjustments[0], "先前槓分");
  }
});

test("血戰三家胡後不查叫；血流全員已胡時不產生額外賠付", () => {
  const battle = room("battle");
  battle.players.slice(1).forEach((p) => { p.wins = 1; });
  settleWall(battle, () => assert.fail("不應再查叫"));
  assert.deepEqual(scores(battle), [0, 0, 0, 0]);
  const river = room("river");
  river.players.forEach((p) => { p.wins = 2; });
  settleWall(river, () => 4);
  assert.deepEqual(scores(river), [0, 0, 0, 0]);
});
