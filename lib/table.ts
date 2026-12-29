import { type Game, type RoomState, type Player, type Tile, type ClaimOption, type ClientAction,
  GameError, chiOptions, countsFor, randomInt, sortTiles } from "./riichi.ts";
import { knockDiscards, playableTypes } from "./patterns.ts";
import { payment, scoreWin } from "./scoring.ts";
import { settleKong, settleWall, sichuanPayment } from "./sichuan.ts";
import { sichuan, tileText, type Rules } from "./variants.ts";

export type Action = ClientAction | { type:"exchange"; tileIds:number[] } |
  { type:"missing"; suit:number } | { type:"added"; tileType:number } |
  { type:"declare" } | { type:"agree" } | { type:"reject" } |
  { type:"propose"; payments:number[]; reason:string; repeat:boolean } |
  { type:"fill" };
export type Choice = {
  type: Action["type"] | "riichi" | "knock";
  label:string;
  tileIds?:number[];
  tileType?:number;
  consumeIds?:number[];
  kind?:ClaimOption["kind"];
};
type Table = RoomState & { rules:Rules; game:Game };
const suit = (t: Tile) => Math.floor(t.type / 9);
const active = (s: Table, p: Player) => s.rules.id !== "battle" || !p.wins;
const toGo = (s: Table) => Math.max(0, s.game.wall.length - s.rules.reserve);
const order = (from: number) => [1,2,3].map(n => (from+n)%4);
const drawn = (s: Table, p: Player) => p.hand.find(t => t.id === s.game.lastDrawnId);

function updateVisible(s:Table,except?:Tile) {
  if(s.rules.id!=="mcr") return;
  s.game.visibleCounts=countsFor(s.players.flatMap(p=>[
    ...p.discards.filter(d=>!d.called && d.tile.id!==except?.id).map(d=>d.tile),
    ...p.melds.filter(m=>m.open).flatMap(m=>m.tiles),
  ]));
}

function deckFor(r: Rules) {
  const wall: Tile[] = [];
  for (const type of playableTypes(r)) {
    for (let i = 0; i < 4; i++) wall.push({id:wall.length, type});
  }
  for (let i = 0; i < r.flowers; i++) wall.push({id:wall.length, type:34+i});
  for (let i = wall.length - 1; i > 0; i--) {
    const j = randomInt(i+1);
    [wall[i], wall[j]] = [wall[j], wall[i]];
  }
  return wall;
}

export function jokerAfter(id:"beijing"|"wuhan",type:number){
  if(type<27) return type%9===8?type-8:type+1;
  if(id==="beijing") return [28,29,30,27,33,31,32][type-27];
  return [28,29,30,32,27,31,32][type-27];
}

// Flower and kong replacements are physical tiles from the opposite end.
// Never move the reserved portion into a player's hand.
function deal(s: Table, p: Player, replacement = false) {
  const g = s.game;
  updateVisible(s);
  g.afterFlower = false;
  while (toGo(s)) {
    const tile = (replacement ? g.wall.pop() : g.wall.shift())!;
    if (tile.type < (s.rules.id==="shanghai" ? 31 : 34)) {
      p.hand.push(tile);
      g.lastDrawnId = tile.id;
      return tile;
    }
    (p.flowers ??= []).push(tile);
    g.afterFlower = true;
    if (s.rules.id === "mcr") g.afterKan = false;
    replacement = true;
  }
}

export function startTable(state: RoomState, round: number, dealer: number, honba: number) {
  const r = state.rules!;
  state.status = "playing";
  state.game = {
    handId:crypto.randomUUID(),
    round, dealer, honba, riichiSticks:0, current:dealer, wall:deckFor(r), rinshan:[],
    doraIndicators:[], doraReserve:[], uraIndicators:[], phase:"discard", turn:0,
    claimOptions:{}, claimResponses:{}, wins:[], adjustments:[],
    startScores:state.players.map(p => p.score),
    message:state.players[dealer].name+" 坐莊，請出牌",
  };
  const s = state as Table;
  for (const p of s.players) {
    p.hand = []; p.discards = []; p.melds = []; p.flowers = []; p.wins = 0;
    p.missingSuit = undefined;
    p.knocked=undefined;
    p.missed=undefined;
  }
  for (let i = 0; i < r.cards; i++) for (const p of s.players) deal(s, p);
  deal(s, s.players[dealer]);
  if(r.id==="beijing" || r.id==="wuhan") {
    s.game.indicator=s.game.wall.pop()!;
    r.joker=jokerAfter(r.id,s.game.indicator.type);
  }
  if (sichuan(r)) {
    s.game.phase = "exchange";
    s.game.exchange = {};
    s.game.exchangeStep = 1 + randomInt(3);
    s.game.message = "各家選三張同花色的手牌交換";
  }
  return state;
}

function prepare(s: Table, p: Player, a: Action) {
  const g = s.game;
  if (g.phase === "exchange") {
    if (g.exchange![p.seat]) throw new GameError("已鎖定換牌");
    if (a.type !== "exchange" || !Array.isArray(a.tileIds) || a.tileIds.length !== 3) throw new GameError("請選三張牌");
    const chosen = p.hand.filter(t => a.tileIds.includes(t.id));
    if (chosen.length !== 3 || new Set(chosen.map(suit)).size !== 1) throw new GameError("須選三張同門牌");
    g.exchange![p.seat] = chosen.map(t => t.id);
    if (Object.keys(g.exchange!).length !== 4) return;
    const outgoing = s.players.map(player => {
      const ids = g.exchange![player.seat];
      const tiles = player.hand.filter(t => ids.includes(t.id));
      player.hand = player.hand.filter(t => !ids.includes(t.id));
      return tiles;
    });
    outgoing.forEach((tiles, seat) => s.players[(seat + g.exchangeStep!) % 4].hand.push(...tiles));
    g.lastDrawnId = s.players[g.dealer].hand.at(-1)!.id;
    g.exchange = undefined;
    g.phase = "missing";
    g.choices = {};
    g.message = "已與" + ["","下家","對家","上家"][g.exchangeStep!] + "換牌，請選定缺";
  } else {
    if (g.choices![p.seat] !== undefined) throw new GameError("已鎖定缺門");
    if (a.type !== "missing" || ![0,1,2].includes(a.suit)) throw new GameError("請指定缺門");
    g.choices![p.seat] = a.suit;
    if (Object.keys(g.choices!).length !== 4) return;
    for (const player of s.players) player.missingSuit = g.choices![player.seat];
    g.choices = undefined;
    g.phase = "discard";
    g.message = "定缺完成，" + s.players[g.dealer].name + " 先出牌";
  }
}

function legalDiscards(s: Table, p: Player) {
  if (p.wins || p.knocked) return p.hand.filter(t => t.id === s.game.lastDrawnId);
  if (s.rules.id==="beijing" && p.hand.some(t=>t.type!==s.rules.joker))
    return p.hand.filter(t=>t.type!==s.rules.joker);
  const missing = p.hand.filter(t => suit(t) === p.missingSuit);
  return missing.length ? missing : p.hand;
}

function canKong(s: Table, p: Player, t: Tile) {
  return !p.wins && !p.knocked && s.rules.pon && t.type !== s.rules.joker && suit(t) !== p.missingSuit && toGo(s) > 0;
}

function kongs(s: Table, p: Player) {
  const list: Choice[] = [];
  if (!drawn(s,p)) return list;
  for (const type of new Set(p.hand.map(t => t.type))) {
    const tiles = p.hand.filter(t => t.type === type);
    if (!canKong(s,p,tiles[0])) continue;
    if (tiles.length === 4) list.push({ type:"ankan", tileType:type, label:"暗槓 "+tileText(type) });
    if (p.melds.some(m => m.kind === "pon" && m.tiles[0].type === type)) list.push({ type:"added", tileType:type, label:"補槓 "+tileText(type) });
  }
  return list;
}

export function tableChoices(state: RoomState, seat: number): Choice[] {
  if (!state.game || state.status !== "playing") return [];
  const s = state as Table, g = s.game, p = s.players[seat];
  if (!active(s,p)) return [];
  if (g.proposal) {
    const offer=g.proposal;
    const list:Choice[]=[{type:"reject",label:offer.seat===seat?"撤回":"不同意"}];
    if (offer.seat===seat && !offer.payments.length) list.push({type:"propose",label:"送交確認"});
    if (offer.payments.length && !offer.confirmed.includes(seat)) list.push({type:"agree",label:"同意計分"});
    return list;
  }
  const manual:Choice[]=s.rules.manual && ((!s.rules.selfDraw && g.lastDiscard &&
    g.lastDiscard.from!==seat && (g.phase==="draw" || g.phase==="claim") && !Object.hasOwn(g.claimResponses,seat))
    || (g.phase==="discard" && g.current===seat && drawn(s,p))) ?
      [{type:"declare",label:g.phase==="discard"?"報自摸":"報胡牌"}] : [];
  if (g.phase === "exchange") return g.exchange![seat] ? [] : [{type:"exchange",label:"換三張"}];
  if (g.phase === "missing") return g.choices![seat] !== undefined ? [] : [{type:"missing",label:"定缺"}];
  if (g.phase === "claim") {
    if (Object.hasOwn(g.claimResponses, seat)) return [];
    return [...manual,...(g.claimOptions[seat] ?? []).map(c => ({...c, type:"claim" as const})),
      ...(s.rules.manual && g.claimOptions[seat]?.length===0 ? [{type:"pass" as const,label:"過"}] : [])];
  }
  if (g.current !== seat) return manual;
  if (g.phase === "draw") return [{type:"draw",label:"摸牌"},...manual];
  const options: Choice[] = [{type:"discard",label:"打出",tileIds:legalDiscards(s,p).map(t => t.id)}];
  const tile = drawn(s,p);
  if(s.rules.id==="shanghai" && !p.knocked && toGo(s)){
    const ids=knockDiscards(s.rules,p);
    if(ids.length)options.push({type:"knock",label:"敲聽",tileIds:ids});
  }
  if (!s.rules.manual && tile && scoreWin(s.rules,p,g,tile,true)) options.push({type:"tsumo",label:"自摸"});
  return [...options, ...kongs(s,p),...manual];
}

function clearClaims(g: Game) {
  g.claimOptions = {};
  g.claimResponses = {};
  g.claimDeadline = undefined;
  g.robKan = false;
}

function finish(s: Table, empty: boolean) {
  const g = s.game, wins = g.wins!;
  clearClaims(g);
  if (empty && sichuan(s.rules)) {
    settleWall(s,(p,tile) => {
      const hand = scoreWin(s.rules,p,g,tile,false,true);
      return hand ? sichuanPayment(hand.han,false) : null;
    });
  }
  const repeat = !!g.proposal?.repeat || (s.rules.id === "taiwan" && (!wins.length || wins.some(w => w.seat === g.dealer)));
  const last = !repeat && g.round + 1 >= s.rules.rounds;
  const title = !wins.length ? "流局" : sichuan(s.rules) ? (empty ? "牌牆已盡" : "三家已胡") :
    wins.length > 1 ? "一炮多響" : wins[0].from === undefined ? "自摸" : "胡牌";
  g.message = !wins.length ? "本局無人胡牌" : sichuan(s.rules) ?
    "本局共胡了 " + wins.length + " 次" :
    wins.map(w => s.players[w.seat].name).join("、") + (wins[0].from === undefined ? " 自摸" : " 胡了 " + s.players[wins[0].from].name + " 的牌");
  g.result = {
    kind:!wins.length ? "draw" : wins[0].from === undefined ? "tsumo" : "ron",
    title, message:g.message, winners:wins, dealerContinues:repeat,
    manual:s.rules.manual,
    deltas:s.players.map(p => p.score - g.startScores![p.seat]), adjustments:g.adjustments,
  };
  s.status = g.phase = last ? "game-end" : "round-end";
}

function advance(s: Table, seat: number) {
  const g = s.game;
  clearClaims(g);
  g.afterKan = g.afterFlower = false;
  g.lastDrawnId = undefined;
  if (!toGo(s)) return finish(s,true);
  g.current = order(seat).find(i => active(s,s.players[i])) ?? seat;
  g.phase = "draw";
  g.message = "輪到 " + s.players[g.current].name + " 摸牌";
}

function win(s: Table, seats: number[], tile: Tile, from?: number) {
  const g = s.game, r = s.rules, tsumo = from === undefined;
  const winners = r.multiRon ? seats : seats.slice(0,1);
  const results = winners.map(seat => {
    const player = s.players[seat];
    const value = scoreWin(r,player,g,tile,tsumo);
    if (!value) throw new GameError("未符合本桌胡牌條件");
    return {seat,fu:0,...value,points:0,from,tile,hand:sortTiles(tsumo ? player.hand : [...player.hand,tile])};
  });
  for (const w of results) {
    for (const payer of s.players) {
      if (!active(s,payer)) continue;
      const amount = payment(r,g,w.han,w.seat,payer.seat,from);
      payer.score -= amount;
      w.points += amount;
    }
    s.players[w.seat].score += w.points;
    g.wins!.push(w);
  }
  for (const w of results) {
    const player = s.players[w.seat];
    player.wins = (player.wins ?? 0) + 1;
    if (tsumo && sichuan(r)) player.hand = player.hand.filter(t => t.id !== tile.id);
  }
  if (from !== undefined && g.robKan) {
    const p = s.players[from];
    p.hand = p.hand.filter(t => t.id !== tile.id);
    p.discards.push({tile});
  }
  if (!sichuan(r) || s.players.filter(p => active(s,p)).length <= 1) return finish(s,false);
  advance(s,winners.at(-1)!);
  if (s.status === "playing") g.message = winners.map(i => s.players[i].name).join("、") +
    (tsumo ? " 自摸" : " 胡了 ") + tileText(tile.type) + "，" + g.message;
}

function supplement(s: Table, p: Player, kind: "open"|"closed"|"added", from?: number) {
  const g = s.game;
  if (sichuan(s.rules)) settleKong(s,p.seat,kind,from);
  g.afterKan = true;
  g.lastDiscard = undefined;
  if (!deal(s,p,true)) return finish(s,true);
  g.current = p.seat;
  g.phase = "discard";
  g.message = p.name + " 槓後補牌";
}

function completeAdded(s: Table, p: Player, tile: Tile) {
  const meld = p.melds.find(m => m.kind === "pon" && m.tiles[0].type === tile.type)!;
  p.hand = p.hand.filter(t => t.id !== tile.id);
  meld.kind = "kan";
  meld.tiles.push(tile);
  clearClaims(s.game);
  supplement(s,p,"added");
}

function offer(s: Table, from: number, tile: Tile, rob = false) {
  const r = s.rules, g = s.game;
  clearClaims(g);
  g.robKan = rob;
  g.lastDiscard = {from,tile};
  updateVisible(s,tile);
  for (const seat of order(from)) {
    const p = s.players[seat];
    if (!active(s,p) || p.missingSuit === suit(tile) || tile.type === r.joker) continue;
    const options: ClaimOption[] = [];
    if (!r.manual && scoreWin(r,p,g,tile,false)) options.push({kind:"ron", label:rob ? "搶槓胡" : "胡牌", consumeIds:[]});
    if (!rob && !p.wins && !p.knocked && toGo(s)) {
      const matching = p.hand.filter(t => t.type === tile.type).map(t => t.id);
      if (matching.length === 3 && canKong(s,p,tile)) options.push({kind:"kan", label:"明槓", consumeIds:matching});
      if (matching.length >= 2 && r.pon) options.push({kind:"pon", label:"碰", consumeIds:matching.slice(0,2)});
      if (r.chi && seat === (from+1)%4) options.push(...chiOptions(p.hand.filter(t=>t.type!==r.joker),tile));
    }
    if (options.length || (r.manual && !r.selfDraw)) g.claimOptions[seat] = options;
  }
  if (!Object.keys(g.claimOptions).length) {
    if (rob) completeAdded(s,s.players[from],tile);
    else advance(s,from);
    return;
  }
  g.phase = "claim";
  g.claimDeadline = Date.now() + (r.manual && !Object.values(g.claimOptions).some(opts=>opts.length) ? 7000 : 15000);
  g.message = s.players[from].name + (rob ? " 要補槓 " : " 打出 ") + tileText(tile.type);
}

function resolve(s: Table) {
  const g = s.game, {tile,from} = g.lastDiscard!;
  const bySeat = order(from);
  const winners = bySeat.filter(i => g.claimResponses[i]?.kind === "ron");
  if(s.rules.id==="shanghai") for(const seat of bySeat) {
    if(g.claimOptions[seat]?.some(c=>c.kind==="ron") && !winners.includes(seat)) s.players[seat].missed=true;
  }
  if (winners.length) return win(s,winners,tile,from);
  if (g.robKan) return completeAdded(s,s.players[from],tile);
  const seat = bySeat.find(i => ["kan","pon"].includes(g.claimResponses[i]?.kind ?? "")) ??
    bySeat.find(i => g.claimResponses[i]?.kind === "chi");
  if (seat === undefined) return advance(s,from);
  const p = s.players[seat], option = g.claimResponses[seat]!;
  const ids = option.consumeIds;
  const tiles = sortTiles([...p.hand.filter(t => ids.includes(t.id)),tile]);
  p.hand = p.hand.filter(t => !ids.includes(t.id));
  s.players[from].discards.at(-1)!.called = true;
  p.melds.push({ kind:option.kind as "chi"|"pon"|"kan", from, tiles, open:true });
  clearClaims(g);
  g.afterKan = g.afterFlower = false;
  g.lastDiscard = undefined;
  g.lastDrawnId = undefined;
  g.current = seat;
  if (option.kind === "kan") return supplement(s,p,"open",from);
  g.phase = "discard";
  g.message = p.name + (option.kind === "chi" ? " 吃牌" : " 碰牌") + "，請出牌";
}

function respond(s: Table, p: Player, action: Action) {
  const g = s.game;
  const options = g.claimOptions[p.seat];
  if (!options || Object.hasOwn(g.claimResponses,p.seat)) throw new GameError("沒有等待中的選項");
  if (action.type === "pass") g.claimResponses[p.seat] = null;
  else if (action.type === "claim") {
    const ids = action.consumeIds ?? [];
    const chosen = options.find(c => c.kind === action.kind && Array.isArray(ids) &&
      c.consumeIds.length === ids.length && c.consumeIds.every(id => ids.includes(id)));
    if (!chosen) throw new GameError("這個操作不符合桌規");
    g.claimResponses[p.seat] = chosen;
  } else throw new GameError("請先決定是否要這張牌");
  if (Object.keys(g.claimOptions).every(i => Object.hasOwn(g.claimResponses,i))) resolve(s);
}

function adjudicate(s:Table,p:Player,a:Action) {
  const g=s.game;
  if (!s.rules.manual || !tableChoices(s,p.seat).some(c=>c.type===a.type)) throw new GameError("此時無法裁定胡牌");
  if (a.type==="declare") {
    const own=g.phase==="discard";
    g.proposal={
      seat:p.seat, payments:[], confirmed:[], reason:"", repeat:false,
      from:own ? undefined : g.lastDiscard!.from, tile:own ? drawn(s,p) : g.lastDiscard!.tile,
    };
    g.claimDeadline=undefined;
    g.message=p.name+" 報胡，暫停行牌";
  } else if (a.type==="reject") {
    g.proposal=undefined;
    if (g.phase==="claim") g.claimDeadline=Date.now()+15000;
    g.message="已撤回本次報胡，繼續打牌";
  } else if (a.type==="propose") {
    if (!Array.isArray(a.payments) || a.payments.length!==4 || a.payments[p.seat]!==0 ||
        !a.payments.every(n=>Number.isSafeInteger(n) && n>=0 && n<=100000) ||
        typeof a.repeat!=="boolean" || typeof a.reason!=="string" || !a.reason.trim() || a.reason.length>36)
      throw new GameError("請填寫胡牌說明，每家支付須為 0 到 100,000 的整數");
    Object.assign(g.proposal!,{payments:[...a.payments],reason:a.reason.trim(),confirmed:[p.seat],repeat:a.repeat});
    g.message="請三家核對牌型與分數";
  } else if (a.type==="agree") {
    const proposal=g.proposal!;
    proposal.confirmed.push(p.seat);
    if (proposal.confirmed.length<4) return;
    const winner=s.players[proposal.seat];
    const points=proposal.payments.reduce((sum,n)=>sum+n,0);
    s.players.forEach(q=>q.score-=proposal.payments[q.seat]);
    winner.score+=points;
    const {tile,from,reason}=proposal;
    const hand=from===undefined ? winner.hand : [...winner.hand,tile!];
    g.wins!.push({seat:winner.seat,han:0,fu:0,points,tile,from,hand:sortTiles(hand),yaku:[reason]});
    finish(s,false);
    g.proposal=undefined;
  }
  g.decisionNumber=(g.decisionNumber??0)+1;
}

export function actAtTable(state: RoomState, p: Player, a: Action) {
  const s = state as Table, g = s.game;
  if (a.type === "start") {
    if (s.status !== "lobby" || p.seat !== s.hostSeat || s.players.length !== 4) throw new GameError("四位到齊後由房主開局");
    startTable(s,0,0,0);
    return;
  }
  if (!g) throw new GameError("尚未開局");
  if (g.proposal || ["declare","propose","agree","reject"].includes(a.type)) {
    if (a.type==="tick") return;
    return adjudicate(s,p,a);
  }
  if (a.type === "next-round" || a.type === "rematch") {
    if (p.seat !== s.hostSeat) throw new GameError("只有房主可以開局");
    if (a.type === "rematch") {
      if (s.status !== "game-end") throw new GameError("本場尚未結束");
      s.players.forEach(player => player.score = 0);
      startTable(s,0,0,0);
    } else {
      if (s.status !== "round-end") throw new GameError("本局尚未結束");
      const keep = g.result?.dealerContinues;
      startTable(s,keep ? g.round : g.round+1,keep ? g.dealer : (g.dealer+1)%4,keep ? g.honba+1 : 0);
    }
    return;
  }
  if (s.status !== "playing") throw new GameError("已結算");
  if (a.type === "tick") {
    if (g.phase === "claim" && Date.now() >= g.claimDeadline!) resolve(s);
    return;
  }
  if (g.phase === "exchange" || g.phase === "missing") return prepare(s,p,a);
  if (g.phase === "claim") return respond(s,p,a);
  if (p.seat !== g.current) throw new GameError("還沒輪到你");
  if (g.phase === "draw" && a.type === "draw") {
    g.afterKan = false;
    if (!deal(s,p)) return finish(s,true);
    g.phase = "discard";
    g.message = p.name + (g.afterFlower ? " 已補花，請出牌" : " 摸牌，請出牌");
    return;
  }
  if (g.phase !== "discard") throw new GameError("請先摸牌");
  if (!s.rules.manual && a.type === "tsumo" && drawn(s,p)) return win(s,[p.seat],drawn(s,p)!);
  if (a.type === "ankan" || a.type === "added") {
    if (!kongs(s,p).some(k => k.type === a.type && k.tileType === a.tileType)) throw new GameError("現在不能槓這張牌");
    const tiles = p.hand.filter(t => t.type === a.tileType);
    if (a.type === "added") return offer(s,p.seat,tiles[0],true);
    p.hand = p.hand.filter(t => t.type !== a.tileType);
    p.melds.push({kind:"kan",from:p.seat,open:false,tiles});
    return supplement(s,p,"closed");
  }
  if (a.type !== "discard" || a.riichi) throw new GameError("不適用於本桌的操作");
  const tile = legalDiscards(s,p).find(t => t.id === a.tileId);
  if (!tile) throw new GameError("這張牌現在不能打出");
  if(a.knock) {
    if(s.rules.id!=="shanghai" || p.knocked || !toGo(s) || !knockDiscards(s.rules,p).includes(tile.id)) throw new GameError("此牌打出後不能敲聽");
    p.knocked=true;
  } else if(p.knocked && scoreWin(s.rules,p,g,tile,true)) p.missed=true;
  p.hand = p.hand.filter(t => t.id !== tile.id);
  p.discards.push({tile});
  g.turn++;
  g.lastDrawnId = undefined;
  offer(s,p.seat,tile);
}
