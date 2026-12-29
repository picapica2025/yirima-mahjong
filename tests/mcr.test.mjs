import assert from "node:assert/strict";
import test from "node:test";
import { mcrScore } from "../lib/mcr.ts";

const tiles = types => types.map((type, id) => ({ type, id }));
const chow = t => [t, t + 1, t + 2];
const chi = t => ({ kind: "chi", open: true, tiles: tiles(chow(t)) });
const pon = t => ({ kind: "pon", open: true, tiles: tiles([t, t, t]) });
const kan = (t, open) => ({ kind: "kan", open, tiles: tiles([t, t, t, t]) });

// These are scored decompositions, not a second hand parser. Include every
// exposed tile and every fourth kong tile, just as lib/patterns.ts does.
function score({ sequences = [], triplets = [], pair = -1, special = "normal", types,
  melds = [], flowers = 0, win = pair, multiWait = false, twoSided = false, tsumo = false,
  seat = 1, game = {} }) {
  const kans = melds.filter(m => m.kind === "kan").map(m => m.tiles[0].type);
  const concealedTriplets = triplets.filter(t =>
    !melds.some(m => m.open && m.kind !== "chi" && m.tiles[0].type === t) && (t !== win || tsumo));
  const shape = {
    sequences, triplets, pair, special, kans, concealedTriplets, multiWait, twoSided,
    types: types ?? [...sequences.flatMap(chow), ...triplets.flatMap(t => [t, t, t]), ...kans, pair, pair],
  };
  const player = { melds, seat, flowers: tiles(Array.from({ length: flowers }, (_, i) => 34 + i)) };
  return mcrScore(shape, player, { round: 0, dealer: 0, wall: tiles([0]), ...game }, tsumo, { type: win });
}

test("七分加花不可和；八分才加入花牌，坎張只計單聽", () => {
  const hand = {
    sequences: [0, 10, 20], triplets: [6], pair: 27, melds: [chi(0)], tsumo: true, flowers: 2,
  };
  assert.equal(score({ ...hand, win: 10, twoSided: true, multiWait: true }), null);
  assert.equal(score({ ...hand, win: 11, multiWait: true }), null);
  assert.deepEqual(score({ ...hand, win: 11 }), {
    han: 10, yaku: ["三色三步高 6分", "花牌×2 2分", "坎張 1分", "自摸 1分"],
  });
});

test("無番和必須恰好零分；自摸一分不能補成無番和", () => {
  const hand = {
    sequences: [0, 12, 23], triplets: [5], pair: 27, melds: [chi(0)], win: 12,
    twoSided: true, multiWait: true, flowers: 1,
  };
  assert.deepEqual(score(hand), { han: 9, yaku: ["無番和 8分", "花牌 1分"] });
  assert.equal(score({ ...hand, tsumo: true }), null);
  assert.deepEqual(score({ ...hand, tsumo: true, game: { wall: [] } }),
    { han: 9, yaku: ["妙手回春 8分", "花牌 1分"] });
  assert.deepEqual(score({ ...hand, game: { wall: [] } }),
    { han: 9, yaku: ["海底撈月 8分", "花牌 1分"] });
});

test("三色三同順不重計喜相逢；第四副只套算一次；平和不重計無字", () => {
  const hand = { sequences: [0, 9, 18, 3], pair: 13, melds: [chi(9)], win: 3, multiWait: true };
  assert.deepEqual(score(hand), { han: 11, yaku: ["三色三同順 8分", "平和 2分", "連六 1分"] });
});

test("清龍不拆算老少副與連六，清一色不重計無字", () => {
  const hand = { sequences: [0, 3, 6], triplets: [1], pair: 4, melds: [pon(1)], win: 4, multiWait: true };
  assert.deepEqual(score(hand), { han: 42, yaku: ["清一色 24分", "清龍 16分", "四歸一 2分"] });
});

test("十三幺及連七對不重計門前清、單調將；門清自摸仍計不求人", () => {
  const types = [0, 8, 9, 17, 18, 26, 27, 28, 29, 30, 31, 32, 33, 33];
  assert.deepEqual(score({ special: "orphans", types, win: 33 }), { han: 88, yaku: ["十三幺 88分"] });
  const pairs = [0, 1, 2, 3, 4, 5, 6].flatMap(t => [t, t]);
  assert.deepEqual(score({ special: "pairs", types: pairs, win: 0, tsumo: true }),
    { han: 92, yaku: ["連七對 88分", "不求人 4分"] });
});

test("九蓮看和前十三張，相同終局牌面不一定是九蓮", () => {
  const hand = { sequences: [0, 3, 6], triplets: [0], pair: 8, multiWait: true };
  assert.deepEqual(score({ ...hand, win: 0 }),
    { han: 106, yaku: ["九蓮寶燈 88分", "清龍 16分", "四歸一 2分"] });
  assert.ok(score({ ...hand, win: 1 }).yaku.includes("清一色 24分"));
});

test("圈風與門風可兼計，非役風僅計幺九刻", () => {
  const hand = { sequences: [0, 9, 18], triplets: [27], pair: 4, melds: [pon(27)], seat: 0 };
  assert.deepEqual(score(hand),
    { han: 13, yaku: ["三色三同順 8分", "圈風刻 2分", "門風刻 2分", "單調將 1分"] });
  assert.deepEqual(score({ ...hand, game: { round: 4, dealer: 1 } }),
    { han: 10, yaku: ["三色三同順 8分", "幺九刻 1分", "單調將 1分"] });
});

test("大四喜字一色排除風刻、碰碰和及幺九刻，全求人不加單調將", () => {
  const triplets = [27, 28, 29, 30];
  assert.deepEqual(score({ triplets, pair: 31, melds: triplets.map(pon) }),
    { han: 158, yaku: ["大四喜 88分", "字一色 64分", "全求人 6分"] });
});

test("雙暗槓不加雙暗刻、四歸一；明暗槓另計，搶槓不算槓開", () => {
  const hand = { sequences: [0, 12], triplets: [21, 31], pair: 8 };
  assert.deepEqual(score({ ...hand, melds: [kan(21, false), kan(31, false)],
    tsumo: true, game: { afterKan: true } }),
    { han: 23, yaku: ["雙暗槓 8分", "槓上開花 8分", "不求人 4分", "箭刻 2分", "單調將 1分"] });
  assert.deepEqual(score({ ...hand, melds: [kan(21, true), kan(31, false)], game: { robKan: true } }),
    { han: 17, yaku: ["搶槓和 8分", "明暗槓 6分", "箭刻 2分", "單調將 1分"] });
});

import {scoreWin} from "../lib/scoring.ts";
import {preset} from "../lib/variants.ts";
const knitted=[0,3,6,10,13,16,20,23,26];
function tryHand(types,extra={}) {
  const hand=tiles(types);
  const winning=hand.pop();
  return scoreWin(preset("mcr"),{hand,seat:1,melds:[],flowers:[]},{round:0,dealer:0,wall:[{}],...extra},winning,false);
}
test("七星不靠、全不靠與九張組合龍拆牌，不重計五門齊",()=>{
  assert.deepEqual(tryHand([...knitted.slice(0,7),27,28,29,30,31,32,33]),{han:24,yaku:["七星不靠 24分"]});
  assert.deepEqual(tryHand([...knitted.slice(0,8),27,28,29,30,31,32]),{han:12,yaku:["全不靠 12分"]});
  assert.equal(tryHand([...knitted,27,28,29,30,31]).han,24);
  assert.equal(tryHand([...knitted.slice(0,6),1,27,28,29,30,31,32,33]),null);
  assert.ok(tryHand([...knitted,1,2,3,12,12]).yaku.includes("平和 2分"));
  assert.ok(tryHand([...knitted,1,1,1,27,27]).yaku.includes("組合龍 12分"));
});
test("七對可兼計字一色、混幺九與清幺九，十三幺不得重複計分",()=>{
  const pairs=(...ranks)=>tryHand(ranks.flatMap(t=>[t,t]));
  assert.deepEqual(pairs(27,28,29,30,31,32,33),{han:88,yaku:["字一色 64分","七對 24分"]});
  assert.deepEqual(pairs(0,8,9,17,18,26,27),{han:56,yaku:["混幺九 32分","七對 24分"]});
  assert.deepEqual(pairs(0,0,8,9,17,18,26),{han:90,yaku:["清幺九 64分","七對 24分","四歸一 2分"]});
  assert.deepEqual(tryHand([0,8,9,17,18,26,27,28,29,30,31,32,33,33]),{han:88,yaku:["十三幺 88分"]});
});
test("綠皮書口徑：門清七對自摸另計不求人；花分最後才加",()=>{
  const types=[27,28,29,30,31,32,33].flatMap(t=>[t,t]);
  assert.deepEqual(score({special:"pairs",types,win:33,tsumo:true,flowers:2}),
    {han:94,yaku:["字一色 64分","七對 24分","不求人 4分","花牌×2 2分"]});
});
test("和絕張只按此前明示的三張算，搶槓不能重算",()=>{
  const hand=[...knitted,1,2,3,12,12];
  const visibleCounts=Array(34).fill(0);
  visibleCounts[12]=3;
  assert.equal(tryHand(hand,{visibleCounts}).han,tryHand(hand).han+4);
  assert.ok(!tryHand(hand,{visibleCounts,robKan:true}).yaku.includes("和絕張 4分"));
});
