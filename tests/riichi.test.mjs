import assert from "node:assert/strict";
import test from "node:test";
import { applyAction, createLobby, GameError, isWinning, joinLobby, publicView } from "../lib/riichi.ts";

const waitingTypes = [2, 3, 5, 6, 7, 11, 12, 13, 23, 24, 25, 10, 10];
const token = (seat) => `player-${seat}`;

test("食替：一萬吃二三禁打一四；限制只適用於這次棄牌",()=>{
  const {state,tiles,discard}=fixture();
  const p=state.players[1];
  p.hand=tiles([0,1,2,3,4,5,12,14,19,20,27,28,30]);
  discard(0);
  const list=()=>publicView(state,token(1)).availableActions;
  const chi=list().find(a=>a.kind==="chi");
  applyAction(state,token(1),chi);
  const ids=list().find(a=>a.type==="discard").tileIds;
  for(const t of p.hand){
    assert.equal(ids.includes(t.id),t.type!==0 && t.type!==3);
    if(!ids.includes(t.id))assert.throws(()=>applyAction(state,token(1),{type:"discard",tileId:t.id}),/食替/);
  }
  applyAction(state,token(1),{type:"discard",tileId:ids[0]});
  assert.equal(state.game.noSwap,undefined);
});
test("赤五吃碰均可選用普通五；嵌張與邊界不禁另一門",()=>{
  for(const kind of ["chi","pon"]){
    const {state,tiles,discard}=fixture();
    const p=state.players[1];
    p.hand=tiles([4,4,4,6,2,3,9,13,17,21,24,26,27]);
    p.hand[0].red=true;
    discard(kind==="chi"?5:4);
    const options=publicView(state,token(1)).availableActions.filter(a=>a.kind===kind && (kind==="pon"||a.label.includes("5·6·7")));
    assert.equal(options.length,2);
    const normal=options.find(a=>a.label.includes("普通五"));
    assert.ok(options.some(a=>a.label.includes("赤五")));
    applyAction(state,token(1),normal);
    assert.ok(p.hand.some(t=>t.red));
    assert.ok(!p.melds[0].tiles.some(t=>t.red));
    assert.deepEqual(state.game.noSwap,[kind==="chi"?5:4]);
  }
  const {state,tiles,discard}=fixture();
  state.players[1].hand=tiles([7,8,9,14,16,18,21,24,25,26,27,30,32]);
  discard(6);
  applyAction(state,token(1),publicView(state,token(1)).availableActions.find(a=>a.kind==="chi"));
  assert.deepEqual(state.game.noSwap,[6]);
});
test("食替會令手中無牌可打時不提供該次鳴牌",()=>{
  const {state,tiles,discard}=fixture();
  state.players[1].hand=tiles([1,2,3,3]);
  discard(0);
  assert.equal(publicView(state,token(1)).availableActions.some(a=>a.kind==="chi"),false);
});

function fixture({ riichi = false, discards = [] } = {}) {
  const state = createLobby("TEST", "Player 0", token(0));
  for (let seat = 1; seat < 4; seat += 1) joinLobby(state, `Player ${seat}`, token(seat));
  let id = 0;
  const tiles = (types) => types.map((type) => ({ id: id++, type }));
  state.status = "playing";
  state.players[1].hand = tiles(waitingTypes);
  state.players[1].riichi = riichi;
  state.players[1].discards = discards.map((type) => ({ tile: tiles([type])[0] }));
  state.game = {
    round: 0,
    dealer: 0,
    honba: 0,
    riichiSticks: 0,
    wall: tiles([30, 29, 28]),
    rinshan: tiles([33]),
    doraIndicators: tiles([0]),
    doraReserve: [],
    uraIndicators: [],
    current: 0,
    phase: "discard",
    turn: 0,
    claimOptions: {},
    claimResponses: {},
    message: "",
  };
  function discard(type, from = 0) {
    const tile = tiles([type])[0];
    state.players[from].hand.push(tile);
    state.game.current = from;
    state.game.phase = "discard";
    state.game.lastDrawnId = tile.id;
    applyAction(state, token(from), { type: "discard", tileId: tile.id });
  }
  function draw() {
    state.game.current = 1;
    state.game.phase = "draw";
    applyAction(state, token(1), { type: "draw" });
    applyAction(state, token(1), { type: "discard", tileId: state.game.lastDrawnId });
  }
  const hasRon = () => publicView(state, token(1)).availableActions.some((action) => action.kind === "ron");
  return { state, tiles, discard, draw, hasRon };
}

test("discarding any tile in the full wait prevents ron on the other wait", () => {
  const { state, discard, hasRon } = fixture({ discards: [1] });
  assert.ok(isWinning([...state.players[1].hand, { id: -1, type: 1 }], []));
  assert.ok(isWinning([...state.players[1].hand, { id: -2, type: 4 }], []));
  discard(4);
  assert.equal(hasRon(), false);
});

test("a called tile in one's own discards still causes furiten", () => {
  const { state, discard, hasRon } = fixture({ discards: [1] });
  state.players[1].discards[0].called = true;
  discard(4);
  assert.equal(hasRon(), false);
});

test("a discard outside the wait does not prevent ron", () => {
  const { discard, hasRon } = fixture({ discards: [0] });
  discard(4);
  assert.equal(hasRon(), true);
});

for (const riichi of [false, true]) {
  test(`passing ron ${riichi ? "after riichi lasts for the round" : "expires on the next own draw"}`, () => {
    const { state, discard, draw, hasRon } = fixture({ riichi });
    discard(4);
    assert.equal(hasRon(), true);
    applyAction(state, token(1), { type: "pass" });
    assert.equal(state.players[1].furitenUntilDraw, true);
    discard(4, 2);
    assert.equal(hasRon(), false);
    draw();
    assert.equal(state.players[1].furitenUntilDraw, riichi);
    discard(4);
    assert.equal(hasRon(), !riichi);
  });

  test(`timing out a ron opportunity sets ${riichi ? "riichi" : "temporary"} furiten`, () => {
    const { state, discard, draw, hasRon } = fixture({ riichi });
    discard(4);
    assert.equal(hasRon(), true);
    state.game.claimDeadline = Date.now() - 1;
    applyAction(state, token(0), { type: "tick" });
    assert.equal(state.players[1].furitenUntilDraw, true);
    draw();
    assert.equal(state.players[1].furitenUntilDraw, riichi);
    discard(4);
    assert.equal(hasRon(), !riichi);
  });
}

test("choosing chi instead of an offered ron sets missed-win furiten", () => {
  const { state, discard, hasRon } = fixture();
  discard(4);
  assert.equal(hasRon(), true);
  const chi = publicView(state, token(1)).availableActions.find((action) => action.kind === "chi");
  assert.ok(chi);
  applyAction(state, token(1), { type: "claim", kind: "chi", consumeIds: chi.consumeIds });
  assert.equal(state.players[1].furitenUntilDraw, true);
});

test("responding without a ron opportunity does not set furiten", () => {
  const { state, discard, hasRon } = fixture({ discards: [4] });
  discard(4);
  assert.equal(hasRon(), false);
  applyAction(state, token(1), { type: "pass" });
  assert.equal(state.players[1].furitenUntilDraw, false);
});

test("riichi furiten allows tsumo and resets for the next round", () => {
  const { state, tiles, discard } = fixture({ riichi: true });
  discard(4);
  applyAction(state, token(1), { type: "pass" });
  state.game.current = 1;
  state.game.phase = "draw";
  state.game.wall = tiles([4]);
  applyAction(state, token(1), { type: "draw" });
  assert.equal(state.players[1].furitenUntilDraw, true);
  applyAction(state, token(1), { type: "tsumo" });
  assert.equal(state.game.result.kind, "tsumo");
  applyAction(state, token(0), { type: "next-round" });
  assert.equal(state.players[1].furitenUntilDraw, false);
});

test("an open-kan replacement draw clears temporary furiten", () => {
  const { state, tiles, discard } = fixture();
  state.players[1].hand = tiles([4, 4, 4, 0, 8, 9, 17, 18, 26, 27, 28, 29, 30]);
  state.players[1].furitenUntilDraw = true;
  discard(4);
  const kan = publicView(state, token(1)).availableActions.find((action) => action.kind === "kan");
  assert.ok(kan);
  const wallCount = state.game.wall.length;
  applyAction(state, token(1), { type: "claim", kind: "kan", consumeIds: kan.consumeIds });
  assert.equal(state.players[1].furitenUntilDraw, false);
  assert.equal(state.game.wall.length, wallCount - 1);
});

test("a closed-kan replacement draw clears temporary furiten", () => {
  const { state, tiles } = fixture();
  state.players[1].hand = tiles([4, 4, 4, 4, 0, 8, 9, 17, 18, 26, 27, 28, 29, 30]);
  state.players[1].furitenUntilDraw = true;
  state.game.current = 1;
  state.game.lastDrawnId = state.players[1].hand.at(-1).id;
  const wallCount = state.game.wall.length;
  applyAction(state, token(1), { type: "ankan", tileType: 4 });
  assert.equal(state.players[1].furitenUntilDraw, false);
  assert.equal(state.game.wall.length, wallCount - 1);
});

const unchangedWaitTypes = [31, 31, 31, 1, 2, 3, 10, 11, 12, 19, 20, 21, 27];

function closedKanFixture({ riichi = true, before = unchangedWaitTypes, drawnType = 31 } = {}) {
  const setup = fixture({ riichi });
  const { state, tiles } = setup;
  state.players[1].hand = tiles(before);
  state.game.current = 1;
  state.game.phase = "draw";
  state.game.wall = tiles([drawnType, 30, 29, 28]);
  applyAction(state, token(1), { type: "draw" });
  return setup;
}

function assertKanRejected(state, action) {
  const before = structuredClone(state);
  assert.throws(() => applyAction(state, token(1), action), GameError);
  assert.deepEqual(state, before, "a rejected kan must not consume tiles or change a claim response");
}

function hasAnkan(state, tileType) {
  return publicView(state, token(1)).availableActions.some((action) => action.type === "ankan" && action.tileType === tileType);
}

test("riichi permits drawing the fourth copy and declaring a wait-preserving kan", () => {
  const { state } = closedKanFixture();
  const wallCount = state.game.wall.length;
  assert.equal(hasAnkan(state, 31), true);
  applyAction(state, token(1), { type: "ankan", tileType: 31 });
  assert.equal(state.players[1].melds[0].kind, "kan");
  assert.equal(state.players[1].melds[0].open, false);
  assert.equal(state.game.wall.length, wallCount - 1);
  assert.equal(state.game.wall.some((tile) => tile.type === 28), false);
});

test("riichi rejects a nine-gates kan that changes its wait", () => {
  const { state } = closedKanFixture({ before: [0, 0, 0, 1, 2, 3, 4, 5, 6, 7, 8, 8, 8], drawnType: 0 });
  assertKanRejected(state, { type: "ankan", tileType: 0 });
  assert.equal(hasAnkan(state, 0), false);
});

test("riichi rejects a kan that preserves waits but removes a three-sequence interpretation", () => {
  const { state } = closedKanFixture({ before: [1, 1, 1, 2, 2, 2, 3, 3, 3, 10, 11, 12, 27], drawnType: 1 });
  assertKanRejected(state, { type: "ankan", tileType: 1 });
  assert.equal(hasAnkan(state, 1), false);
});

test("riichi rejects a kan of four tiles already held before this draw", () => {
  const { state } = closedKanFixture({ before: [0, 0, 0, 0, 1, 2, 10, 11, 12, 19, 20, 21, 27], drawnType: 30 });
  assertKanRejected(state, { type: "ankan", tileType: 0 });
  assert.equal(hasAnkan(state, 0), false);
});

test("a fixed kan's four tiles exclude an impossible fifth-copy wait", () => {
  const { state, tiles } = fixture();
  state.players[1].hand = tiles([0, 1, 10, 11, 12, 19, 20, 21, 27, 27, 30]);
  state.players[1].melds = [{ kind: "kan", tiles: tiles([2, 2, 2, 2]), from: 1, open: false }];
  state.game.current = 1;
  state.game.lastDrawnId = state.players[1].hand.at(-1).id;
  assert.equal(publicView(state, token(1)).availableActions.some((action) => action.type === "riichi"), false);
});

for (const kind of ["chi", "pon"]) {
  test(`a closed kan is unavailable immediately after ${kind} without drawing`, () => {
    const { state, tiles, discard } = fixture();
    state.players[1].hand = tiles([31, 31, 31, 31, ...(kind === "chi" ? [2, 3] : [4, 4]), 0, 8, 9, 17, 18, 26, 27]);
    discard(4);
    const option = publicView(state, token(1)).availableActions.find((action) => action.kind === kind);
    assert.ok(option);
    applyAction(state, token(1), { type: "claim", kind, consumeIds: option.consumeIds });
    assert.equal(state.game.lastDrawnId, undefined);
    assertKanRejected(state, { type: "ankan", tileType: 31 });
    assert.equal(hasAnkan(state, 31), false);
  });
}

const kanLimits = {
  "no live-wall tiles": ({ state }) => { state.game.wall = []; },
  "no replacement tiles": ({ state }) => { state.game.rinshan = []; },
  "four kans already declared": ({ state, tiles }) => {
    state.players[2].melds = [0, 9, 18, 27].map((type) => ({ kind: "kan", tiles: tiles([type, type, type, type]), from: 2, open: false }));
  },
};

for (const [label, exhaust] of Object.entries(kanLimits)) {
  test(`closed kan rejects ${label} before changing state`, () => {
    const setup = closedKanFixture({ riichi: false });
    exhaust(setup);
    assertKanRejected(setup.state, { type: "ankan", tileType: 31 });
    assert.equal(hasAnkan(setup.state, 31), false);
  });

  test(`open kan is not offered with ${label}; no pon on the final discard`, () => {
    const setup = fixture();
    const { state, tiles, discard } = setup;
    state.players[1].hand = tiles([4, 4, 4, 0, 8, 9, 17, 18, 26, 27, 28, 29, 30]);
    exhaust(setup);
    discard(4);
    const options = publicView(state, token(1)).availableActions;
    assert.equal(options.some((action) => action.kind === "kan"), false);
    assert.equal(options.some((action) => action.kind === "pon"), state.game.wall.length > 0);
    assertKanRejected(state, { type: "claim", kind: "kan" });
  });
}

test("an open-kan option is revalidated before recording a stale claim", () => {
  const { state, tiles, discard } = fixture();
  state.players[1].hand = tiles([4, 4, 4, 0, 8, 9, 17, 18, 26, 27, 28, 29, 30]);
  discard(4);
  const kan = publicView(state, token(1)).availableActions.find((action) => action.kind === "kan");
  assert.ok(kan);
  state.game.wall = [];
  assertKanRejected(state, { type: "claim", kind: "kan", consumeIds: kan.consumeIds });
});

test("the fourth kan is allowed with one remaining replacement and live-wall tile", () => {
  const { state, tiles } = closedKanFixture({ riichi: false });
  state.players[2].melds = [0, 9, 18].map((type) => ({ kind: "kan", tiles: tiles([type, type, type, type]), from: 2, open: false }));
  state.game.wall = tiles([30]);
  assert.equal(state.game.rinshan.length, 1);
  assert.equal(hasAnkan(state, 31), true);
  applyAction(state, token(1), { type: "ankan", tileType: 31 });
  assert.equal(state.game.wall.length, 0);
  assert.equal(state.game.rinshan.length, 0);
  assert.equal(state.players.flatMap((player) => player.melds).filter((meld) => meld.kind === "kan").length, 4);
});

test("retrying a join with the same token preserves its original seat and name", () => {
  const state = createLobby("TEST", "Host", token(0));
  const before = structuredClone(state);
  assert.equal(joinLobby(state, "Changed name", token(0)), state);
  assert.deepEqual(state, before);
});

for (const status of ["lobby", "playing", "round-end", "game-end"]) {
  test(`an existing token can retry a join in a full ${status} room`, () => {
    const { state } = fixture();
    state.status = status;
    const before = structuredClone(state);
    assert.equal(joinLobby(state, "Changed name", token(2)), state);
    assert.deepEqual(state, before);
  });
}

test("distinct tokens sharing a nickname occupy distinct seats", () => {
  const state = createLobby("TEST", "Same name", token(0));
  joinLobby(state, "Same name", token(1));
  assert.equal(state.players.length, 2);
  assert.equal(state.players[1].token, token(1));
});

import {scoreHand} from "../lib/riichi-score.ts";
function evaluate(types,tsumo=false,extra={}){
  const {state,tiles}=fixture();
  const p=state.players[1];
  p.hand=tiles(types);
  state.game.lastDrawnId=p.hand.at(-1).id;
  return scoreHand(p,p.hand,{...state.game,doraIndicators:[],...extra},{tsumo});
}
test("平和兩面榮和 30 符、自摸 20 符；單騎只靠寶牌不算役",()=>{
  const tiles=[0,1,2,12,13,14,23,24,25,4,4,5,6,7];
  const ron=evaluate(tiles);
  assert.deepEqual(ron,{han:1,fu:30,basic:240,yaku:["平和"]});
  const tsumo=evaluate(tiles,true);
  assert.equal(tsumo.han,2);
  assert.equal(tsumo.fu,20);
  assert.equal(evaluate([0,1,2,12,13,14,23,24,25,5,6,7,4,4],false,{doraIndicators:[{type:3}]}),null);
});
test("取較高得點的二盃口拆法，不和七對子重計；三色同順和一氣通貫",()=>{
  const two=evaluate([0,0,1,1,2,2,12,12,13,13,14,14,27,27]);
  assert.ok(two.yaku.includes("二盃口"));
  assert.ok(!two.yaku.includes("七對子"));
  assert.ok(evaluate([0,1,2,9,10,11,18,19,20,2,3,4,31,31]).yaku.includes("三色同順"));
  assert.ok(evaluate([0,1,2,3,4,5,6,7,8,21,22,23,27,27]).yaku.includes("一氣通貫"));
});
test("三暗刻和四暗刻分辨榮和完成的刻子，國士無雙只算役滿",()=>{
  const types=[2,2,2,4,4,4,11,11,11,1,1,19,19,19];
  assert.ok(evaluate(types,false).yaku.includes("三暗刻"));
  assert.deepEqual(evaluate(types,true).yaku,["四暗刻"]);
  assert.deepEqual(evaluate([0,8,9,17,18,26,27,28,29,30,31,32,33,33],true).yaku,["國士無雙"]);
});
