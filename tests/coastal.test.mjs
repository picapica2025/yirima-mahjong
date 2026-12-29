import assert from "node:assert/strict";
import test from "node:test";
import { coastalPayment, coastalScore } from "../lib/coastal.ts";

const game = { dealer: 0, round: 0, honba: 0, wall: Array(40) };
const south = { seat: 1, melds: [{ open: true }] };
function hand(sequences, triplets = [], pair = 13, options = {}) {
  return {
    special: "normal", pair, sequences, triplets, concealedTriplets: [], kans: [],
    types: [
      ...sequences.flatMap((s) => [s, s + 1, s + 2]),
      ...triplets.flatMap((t) => [t, t, t]), ...(options.kans ?? []), pair, pair,
    ],
    twoSided: true, multiWait: true, ...options,
  };
}

function score(mode, shape, { tsumo = false, flowers = [], player = {}, state = {} } = {}) {
  const bonus = flowers.map((type, id) => ({ type, id }));
  return coastalScore(mode, shape, { ...south, ...player, flowers: bonus }, { ...game, ...state }, tsumo);
}

function payments(mode, han, from, winner = 1, honba = 0) {
  return [0, 1, 2, 3].map((payer) => coastalPayment(mode, han, winner, payer, from, { ...game, honba }));
}

const chows = hand([0, 12, 24, 1]); // 123萬、456筒、789索、234萬、55筒
const fiveChows = hand([0, 12, 24, 1, 5]);
const mixed = hand([0, 12, 24], [4]);

test("同一手：港式兩番不能食銃，廣東平胡一番，星式平胡四台，台灣要五組", () => {
  assert.equal(score("hk", chows), null);
  assert.deepEqual(score("hk", chows, { tsumo: true }), { han: 3, yaku: ["無花", "平糊", "自摸"] });
  assert.equal(score("guangdong", chows).han, 1);
  assert.equal(score("singapore", chows).han, 4);
  assert.equal(score("taiwan", chows), null);
  assert.equal(score("taiwan", fiveChows).han, 2);
  assert.equal(score("hk", fiveChows), null);
});

test("港式打花不計門清；正花按莊家輪轉，成套不另加其中的正花", () => {
  assert.equal(score("hk", chows, { player: { melds: [] } }), null);
  assert.equal(score("hk", chows, { flowers: [36], tsumo: true }), null);
  assert.equal(score("hk", chows, { flowers: [35, 39] }).han, 3);
  assert.equal(score("hk", chows, { flowers: [35, 39], state: { dealer: 1 } }), null);
  assert.equal(score("hk", chows, { flowers: [34, 35, 36, 37] }).han, 3);
  assert.equal(score("hk", hand([0, 12, 24, 1], [], 33), { tsumo: true }).han, 3);
});

test("廣東雞胡可零番、自摸不另加；小牌三番滿，例牌不再疊加", () => {
  assert.deepEqual(score("guangdong", mixed), { han: 0, yaku: ["雞胡"] });
  assert.equal(score("guangdong", mixed, { tsumo: true }).han, 0);
  assert.equal(score("guangdong", hand([0, 3], [33, 28], 7)).han, 3);
  assert.equal(score("guangdong", hand([0, 3, 5, 6], [], 2)).han, 4);
  assert.deepEqual(score("guangdong", hand([], [0, 2, 3, 5], 8)), { han: 5, yaku: ["清碰"] });
  assert.deepEqual(score("guangdong", hand([0], [31, 32, 33], 5), { tsumo: true }),
    { han: 6, yaku: ["大三元"] });
});

test("台灣平胡不能有花、字、獨聽或自摸；門清自摸合計三台", () => {
  assert.equal(score("taiwan", fiveChows, { flowers: [36] }).han, 0);
  assert.equal(score("taiwan", hand(fiveChows.sequences, [], 29)).han, 0);
  assert.equal(score("taiwan", { ...fiveChows, twoSided: false, multiWait: false }).han, 1);
  assert.equal(score("taiwan", { ...fiveChows, multiWait: false }).han, 1);
  assert.equal(score("taiwan", fiveChows, { tsumo: true }).han, 1);
  const hiddenKan = hand([0, 12, 24, 1], [6], 13, { kans: [6], concealedTriplets: [6] });
  assert.deepEqual(score("taiwan", hiddenKan, { tsumo: true, player: { melds: [{ open: false }] } }),
    { han: 3, yaku: ["門清一摸三"] });
  assert.equal(score("taiwan", fiveChows, { flowers: [38, 39, 40, 41] }).han, 2);
});

test("新加坡有偏花也改臭平胡；動物另計，四獸共五台", () => {
  assert.equal(score("singapore", chows, { flowers: [36] }).han, 1);
  assert.equal(score("singapore", chows, { flowers: [35, 42] }).han, 3);
  assert.equal(score("singapore", mixed, { flowers: [34, 35, 36, 37] }).han, 2);
  assert.equal(score("singapore", mixed, { flowers: [42, 43, 44, 45] }).han, 5);
  assert.equal(score("singapore", mixed, { tsumo: true }), null);
});

test("新加坡單聽要自摸才計平胡，門風、圈風與三元作眼都不可", () => {
  const single = { ...chows, multiWait: false, twoSided: false };
  assert.equal(score("singapore", single), null);
  assert.equal(score("singapore", single, { tsumo: true }).han, 4);
  for (const pair of [27, 28, 31, 32, 33]) {
    assert.equal(score("singapore", hand(chows.sequences, [], pair)), null);
  }
  assert.equal(score("singapore", hand(chows.sequences, [], 29)).han, 4);
});

test("小三元已包括兩副箭刻；風刻可兼算門風與圈風，台灣大四喜則取代風刻", () => {
  const little = hand([0, 12], [31, 32], 33);
  assert.equal(score("hk", little, { flowers: [36] }).han, 5);
  assert.equal(score("guangdong", little).han, 5);
  assert.equal(score("singapore", little).han, 3);
  assert.equal(score("taiwan", hand([0, 12, 24], [31, 32], 33)).han, 4);
  assert.equal(score("hk", hand([0, 12, 24], [28]), { state: { round: 4 } }).han, 3);
  assert.equal(score("taiwan", hand([0], [27, 28, 29, 30], 13)).han, 16);
});

test("台灣暗刻只計最高一階，字一色不另算碰碰胡", () => {
  const four = hand([0], [4, 10, 12, 19], 17, { concealedTriplets: [4, 10, 12, 19] });
  assert.deepEqual(score("taiwan", four), { han: 5, yaku: ["四暗刻"] });
  const honors = hand([], [27, 28, 29, 30, 31], 32);
  assert.deepEqual(score("taiwan", honors), { han: 33, yaku: ["字一色", "白板", "大四喜"] });
});

test("港式清一色加平糊、無花、自摸達十番；星式清一色與平胡五台封頂", () => {
  const pure = hand([0, 2, 4, 6], [], 1);
  assert.equal(score("hk", pure, { tsumo: true }).han, 10);
  assert.equal(score("singapore", pure).han, 5);
});

test("補花、槓上、搶槓及最後一張按牌桌計分，不重複觸發", () => {
  const kong = hand([0, 12, 24], [4], 13, { kans: [4] });
  assert.equal(score("guangdong", kong, { tsumo: true, state: { afterKan: true } }).han, 3);
  assert.equal(score("guangdong", mixed, { state: { robKan: true } }).han, 3);
  assert.equal(score("singapore", mixed, { tsumo: true, flowers: [36],
    state: { afterKan: true, afterFlower: true, wall: [] } }).han, 1);
  assert.equal(score("taiwan", fiveChows, { state: { wall: Array(16) } }).han, 3);
  assert.equal(score("taiwan", fiveChows, { state: { wall: Array(17) } }).han, 2);
});

test("十三么只在十三張桌成立；四桌都不接受單純七對或四紅中", () => {
  for (const [mode, value] of [["hk", 10], ["guangdong", 6], ["singapore", 5], ["taiwan", undefined]]) {
    assert.equal(score(mode, { special: "orphans" }, { player: { melds: [] } })?.han, value);
    assert.equal(score(mode, { special: "pairs" }), null);
    assert.equal(score(mode, { special: "four-red" }), null);
  }
});

test("港式半辣上與廣東零番起算；出銃時只有銃家付款", () => {
  const bases = [8, 16, 24, 32, 48, 64, 96, 128];
  for (const [i, base] of bases.entries()) {
    assert.deepEqual(payments("hk", i + 3, 2), [0, 0, 2 * base, 0]);
    assert.deepEqual(payments("hk", i + 3), [base, 0, base, base]);
  }
  assert.deepEqual(payments("guangdong", 0, 3), [0, 0, 0, 1]);
  assert.deepEqual(payments("guangdong", 6), [64, 0, 64, 64]);
});

test("台灣連莊只影響有莊家的交易，新加坡出銃仍由另外兩家各付一份", () => {
  assert.deepEqual(payments("taiwan", 3), [70, 0, 60, 60]);
  assert.deepEqual(payments("taiwan", 3, undefined, 1, 1), [90, 0, 60, 60]);
  assert.deepEqual(payments("taiwan", 2, 3, 1, 2), [0, 0, 0, 50]);
  assert.deepEqual(payments("taiwan", 2, 3, 0, 2), [0, 0, 0, 100]);
  assert.deepEqual(payments("singapore", 3, 0), [8, 0, 4, 4]);
  assert.deepEqual(payments("singapore", 3), [8, 0, 8, 8]);
});
