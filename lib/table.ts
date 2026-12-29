import { type Game, type RoomState, type Player, type Tile, type ClaimOption, type ClientAction,
  GameError, chiOptions, countsFor, randomInt, sortTiles } from "./riichi.ts";
import { knockDiscards, playableTypes, replacesTile } from "./patterns.ts";
import { localDraw, localKong, transferKong, bonusPayment, settleChickens, explainPayment, refundKongs } from "./settlement.ts";
import { canGrab } from "./local-special.ts";
import type {ResultWinner} from "./riichi.ts";
import { payment, scoreWin } from "./scoring.ts";
import { responsibleSeat } from "./zungjung.ts";
import { settleOtherHands } from "./world.ts";
import { americanCalls, joker, flower, passes } from "./american.ts";
import { settleKong, settleWall, sichuanPayment } from "./sichuan.ts";
import { isWild, repeats, sichuan, tileText, type Rules } from "./variants.ts";

export type Action = ClientAction | { type:"exchange"; tileIds:number[] } |
  { type:"missing"; suit:number } |
  { type:"declare" } | { type:"agree" } | { type:"reject" } |
  { type:"redeem"; tileId:number; jokerId:number } |
  { type:"propose"; payments:number[]; reason:string; repeat:boolean } |
  { type:"fill" };
export type Choice = {
  type: Action["type"] | "riichi" | "knock";
  label:string;
  tileIds?:number[];
  tileType?:number;
  tileId?:number;
  jokerId?:number;
  consumeIds?:number[];
  kind?:ClaimOption["kind"];
};
type Table = RoomState & { rules:Rules; game:Game };
const suit = (t: Tile) => Math.floor(t.type / 9);
const active = (s: Table, p: Player) => s.rules.id !== "battle" || !p.wins;
const toGo = (s: Table) => Math.max(0, s.game.wall.length - s.rules.reserve);
const splitEnd = (s:Table)=>["chifeng","hefei","pingdu"].includes(s.rules.id) && toGo(s)<=4;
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
  if(r.id==="american") {
    for(const type of [joker,flower])for(let i=0;i<8;i++)wall.push({id:wall.length,type});
  } else for (let i = 0; i < r.flowers; i++) wall.push({id:wall.length, type:34+i});
  if(r.id==="suzhou")for(const type of [46,46,46,46,42,43,48,49])wall.push({id:wall.length,type});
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
    const tile = (replacement ? g.wall.splice(g.wall.length-1-(s.rules.id==="zhuanzhuan"?6:0),1)[0] : g.wall.shift())!;
    if (!replacesTile(s.rules,tile.type)) {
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
    firstCycle:true,
    startScores:state.players.map(p => p.score),
    message:state.players[dealer].name+" 坐莊，請出牌",
  };
  const s = state as Table;
  for (const p of s.players) {
    p.hand = []; p.discards = []; p.melds = []; p.flowers = []; p.wins = 0;
    p.missingSuit = undefined;
    p.received = undefined;
    p.knocked=undefined;
    p.missed=undefined;
    p.passedRon=p.passedValue=undefined;
  }
  for (let i = 0; i < r.cards; i++) for (const p of s.players) deal(s, p);
  deal(s, s.players[dealer]);
  if(taiwanFlowers(s))return state;
  if(r.id==="tianjin"){
    s.game.indicator=s.game.wall.pop()!;
    r.joker=s.game.indicator.type;
    r.secondJoker=jokerAfter("beijing",r.joker);
  }
  if(r.id==="fuzhou"){
    let indicator=s.game.wall.pop()!;
    while(replacesTile(r,indicator.type)){
      s.players[dealer].flowers!.push(indicator);
      indicator=s.game.wall.pop()!;
    }
    s.game.indicator=indicator;
    r.joker=indicator.type;
    offerGold(s);
  }
  if(r.id==="beijing" || r.id==="wuhan") {
    s.game.indicator=s.game.wall.pop()!;
    r.joker=jokerAfter(r.id,s.game.indicator.type);
  }
  if (r.id==="american") {
    s.game.phase="exchange";
    s.game.charleston=0;
    s.game.exchange={};
    s.game.exchangeStep=1;
    s.game.message="第一傳，向右傳三張，不能傳百搭";
  } else if (sichuan(r)) {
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
    if (s.rules.id==="american"){
      if(chosen.length!==3 || chosen.some(t=>t.type===joker))throw new GameError("傳三張不同的實體牌，不可傳百搭");
    }else if (chosen.length !== 3 || new Set(chosen.map(suit)).size !== 1) throw new GameError("須選三張同門牌");
    g.exchange![p.seat] = chosen.map(t => t.id);
    if (Object.keys(g.exchange!).length !== 4) return;
    const outgoing = s.players.map(player => {
      const ids = g.exchange![player.seat];
      const tiles = player.hand.filter(t => ids.includes(t.id));
      player.hand = player.hand.filter(t => !ids.includes(t.id));
      return tiles;
    });
    outgoing.forEach((tiles, seat) => {
      const recipient=s.players[(seat + g.exchangeStep!) % 4];
      recipient.hand.push(...tiles);
      recipient.received=tiles.map(t=>t.id);
    });
    g.lastDrawnId = s.players[g.dealer].hand.at(-1)!.id;
    g.exchange = undefined;
    if(s.rules.id==="american") {
      g.decisionNumber=(g.decisionNumber??0)+1;
      if(g.charleston!<2){
        const step=g.charleston!+1;
        g.exchange={};
        g.charleston=step;
        g.exchangeStep=step+1;
        g.message="第 "+(step+1)+" 傳，"+passes[step]+"傳三張";
      }else{
        g.charleston=undefined;
        g.phase="discard";
        g.message="三傳結束，"+s.players[g.dealer].name+" 先出牌";
      }
      return;
    }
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

const lockedWild=(r:Rules)=>r.id==="fuzhou" || r.id==="tianjin";
function legalDiscards(s: Table, p: Player) {
  if (p.wins || p.knocked) return p.hand.filter(t => t.id === s.game.lastDrawnId);
  if(lockedWild(s.rules))return p.hand.filter(t=>!isWild(s.rules,t.type));
  if (s.rules.id==="beijing" && p.hand.some(t=>t.type!==s.rules.joker))
    return p.hand.filter(t=>t.type!==s.rules.joker);
  const missing = p.hand.filter(t => suit(t) === p.missingSuit);
  return missing.length ? missing : p.hand;
}

function canKong(s: Table, p: Player, t: Tile) {
  return !p.wins && !p.knocked && !splitEnd(s) && (s.rules.pon || s.rules.id==="hefei")
    && !isWild(s.rules,t.type) && suit(t) !== p.missingSuit && toGo(s) > 0;
}

function redeemChoices(s:Table,p:Player) {
  const list:Choice[]=[];
  for(const owner of s.players)for(const meld of owner.melds){
    const wild=meld.tiles.find(t=>t.type===joker);
    if(!wild)continue;
    const type=meld.tiles.find(t=>t.type!==joker)?.type;
    const own=p.hand.find(t=>t.type===type);
    if(own)list.push({type:"redeem",tileId:own.id,jokerId:wild.id,
      label:tileText(own.type)+" 換"+(owner.seat===p.seat?"自己":owner.name)+"的百搭"});
  }
  return list;
}
function kongs(s: Table, p: Player) {
  const list: Choice[] = [];
  if(s.rules.id==="american") return list;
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
  const tileIds=legalDiscards(s,p).map(t=>t.id);
  const options: Choice[] = tileIds.length?[{type:"discard",label:"打出",tileIds}]:[];
  const tile = drawn(s,p);
  if(s.rules.id==="shanghai" && !p.knocked && toGo(s)){
    const ids=knockDiscards(s.rules,p);
    if(ids.length)options.push({type:"knock",label:"敲聽",tileIds:ids});
  }
  if (!s.rules.manual && tile && scoreWin(s.rules,p,g,tile,true)) options.push({type:"tsumo",label:"自摸"});
  return [...options, ...(s.rules.id==="american"?redeemChoices(s,p):kongs(s,p)),...manual];
}

function clearClaims(g: Game) {
  g.claimOptions = {};
  g.claimResponses = {};
  g.claimDeadline = undefined;
  g.robKan = false;
}

function taiwanFlowers(s:Table) {
  if(s.rules.id!=="taiwan")return false;
  const winner=s.players.find(p=>(p.flowers?.length??0)>=7);
  if(!winner)return false;
  const eight=winner.flowers!.length===8;
  const other=s.players.find(p=>p!==winner && p.flowers?.length);
  if(!eight && !other)return false;
  const payments=s.players.map(q=>payment(s.rules,s.game,8,winner.seat,q.seat,other?.seat));
  const points=payments.reduce((a,b)=>a+b,0);
  for(const p of s.players)p.score-=payments[p.seat];
  winner.score+=points;
  const entry:ResultWinner={seat:winner.seat,from:other?.seat,han:8,fu:0,points,payments,flowerWin:true,
    yaku:[eight?"八仙過海 8台":"七搶一 8台"],bonusLabel:"八花齊",
    bonusTiles:[...winner.flowers!,...(other?.flowers??[])],bonusHits:other?.flowers?.map(t=>t.id)??[]};
  entry.receipt=explainPayment(s,entry);
  s.game.wins!.push(entry);
  finish(s,false);
  const result=s.game.result!;
  result.title=eight?"八仙過海":"七搶一";
  s.game.message=result.message=winner.name+" "+result.title+"，"+(eight?"三家付款":other!.name+" 付一份");
  return true;
}

// Every final tile is dealt only once. No discarding it back to the table,
// and no declining the draw to gain a different seat in the final rotation.
function splitDraws(s:Table,from:number){
  const g=s.game;
  g.lastSplit=true;
  g.lastDiscard=undefined;
  for(const seat of [...order(from),from]){
    const p=s.players[seat];
    if(!toGo(s))break;
    g.current=seat;
    p.passedRon=p.passedValue=undefined;
    const tile=deal(s,p);
    if(tile && scoreWin(s.rules,p,g,tile,true)){
      g.adjustments!.push("末四張分張："+p.name+" 自摸 "+tileText(tile.type));
      return win(s,[seat],tile);
    }
  }
  g.adjustments!.push("末四張分張完畢，無人自摸");
  finish(s,true);
}

function finish(s: Table, empty: boolean) {
  const g = s.game, wins = g.wins!;
  clearClaims(g);
  if(empty && !wins.length)localDraw(s);
  if (empty && sichuan(s.rules)) {
    settleWall(s,(p,tile) => {
      const hand = scoreWin(s.rules,p,g,tile,false,true);
      return hand ? sichuanPayment(hand.han,false) : null;
    });
  }
  const repeat = !!g.proposal?.repeat || (repeats(s.rules)
    && (!wins.length || wins.some(w => w.seat === g.dealer)));
  const last = !repeat && g.round + 1 >= s.rules.rounds;
  const title = !wins.length ? "流局" : g.grabGold?"搶金":sichuan(s.rules) ? (empty ? "牌牆已盡" : "三家已胡") :
    wins.length > 1 ? "一炮多響" : wins[0].from === undefined ? "自摸" : "胡牌";
  g.message = !wins.length ? "本局無人胡牌" : g.grabGold?s.players[wins[0].seat].name+" 搶金":sichuan(s.rules) ?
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
  if (splitEnd(s)) return splitDraws(s,seat);
  g.current = order(seat).find(i => active(s,s.players[i])) ?? seat;
  g.phase = "draw";
  g.message = "輪到 " + s.players[g.current].name + " 摸牌";
}

function win(s: Table, seats: number[], tile: Tile, from?: number) {
  const g = s.game, r = s.rules, tsumo = from === undefined;
  const winners = r.multiRon ? seats : seats.slice(0,1);
  const results = winners.map(seat => {
    const player = s.players[seat];
    const value = scoreWin(r,player,g,tile,tsumo,false,true);
    if (!value) throw new GameError("未符合本桌胡牌條件");
    if(r.id==="zungjung" && !tsumo && value.han>25) {
      const seat=responsibleSeat(g,player.seat,tile.type,from);
      if(seat!==from)value.yaku.push(seat===undefined?"同巡均付":"同巡首打："+s.players[seat].name+" 負責");
    }
    const entry:ResultWinner={seat,fu:0,han:value.han,yaku:value.yaku,points:0,from,tile,payments:[0,0,0,0],
      breakdown:value.breakdown,hand:sortTiles(tsumo ? player.hand : [...player.hand,tile])};
    if(g.grabGold)entry.goldWin=true;
    let bao=false;
    if(r.id==="hainan" && from!==undefined){
      const three=(a:Player,b:number)=>a.melds.filter(m=>m.open && m.from===b).length>=3;
      bao=!!value.liability || three(player,from) || three(s.players[from],seat);
      if(bao)entry.yaku.push(value.liability?"無番搶槓包三家":"三道包牌");
    }
    return {entry,extra:value.dealerExtra,bao};
  });
  if(sichuan(r) && from!==undefined)transferKong(s,from,winners);
  if(r.id==="kunming" && from!==undefined && g.afterKan && !g.robKan)refundKongs(s,from,"槓炮退槓",true);
  for (const {entry:w,extra,bao} of results) {
    const adjust=bonusPayment(s,w);
    for (const payer of s.players) {
      if (!active(s,payer) || r.id==="kunming" && winners.includes(payer.seat)) continue;
      const amount = bao?(from===payer.seat?w.han*3:0):adjust(payment(r,g,w.han,w.seat,payer.seat,from,extra),payer.seat);
      w.payments![payer.seat]=amount;
      payer.score -= amount;
      w.points += amount;
    }
    w.receipt=explainPayment(s,w,extra)||undefined;
    s.players[w.seat].score += w.points;
    if(r.id==="vintage")settleOtherHands(s.players,w.seat,g);
    g.wins!.push(w);
  }
  for (const {entry:w} of results) {
    const player = s.players[w.seat];
    player.wins = (player.wins ?? 0) + 1;
    if (tsumo && sichuan(r)) player.hand = player.hand.filter(t => t.id !== tile.id);
  }
  if (from !== undefined && g.robKan) {
    const p = s.players[from];
    p.hand = p.hand.filter(t => t.id !== tile.id);
    p.discards.push({tile});
  }
  if(r.id==="guiyang")settleChickens(s,results[0].entry);
  if (!sichuan(r) || s.players.filter(p => active(s,p)).length <= 1) return finish(s,false);
  advance(s,winners.at(-1)!);
  if (s.status === "playing") g.message = winners.map(i => s.players[i].name).join("、") +
    (tsumo ? " 自摸" : " 胡了 ") + tileText(tile.type) + "，" + g.message;
}

function supplement(s: Table, p: Player, kind: "open"|"closed"|"added", from?: number) {
  const g = s.game;
  g.firstCycle=false;
  p.passedRon=p.passedValue=undefined;
  g.lastKong={kind,owner:p.seat,from};
  localKong(s,p,kind,from);
  if (sichuan(s.rules)) settleKong(s,p.seat,kind,from);
  if(s.rules.id==="filipino" && kind==="closed"){
    for(const q of s.players)q.score+=q===p?3:-1;
    g.adjustments!.push(p.name+" 暗槓，其他三家各付 1 點");
  }
  g.afterKan = true;
  g.lastDiscard = undefined;
  const tile=deal(s,p,true);
  if(taiwanFlowers(s))return;
  if (!tile) return finish(s,true);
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
  supplement(s,p,"added",meld.from);
}

function offer(s: Table, from: number, tile: Tile, rob = false) {
  const r = s.rules, g = s.game;
  clearClaims(g);
  g.robKan = rob;
  g.lastDiscard = {from,tile};
  updateVisible(s,tile);
  for (const seat of order(from)) {
    const p = s.players[seat];
    if (!active(s,p) || p.missingSuit === suit(tile) || isWild(r,tile.type)) continue;
    const options: ClaimOption[] = [];
    if (!r.manual && scoreWin(r,p,g,tile,false)) options.push({kind:"ron", label:rob ? "搶槓胡" : "胡牌", consumeIds:[]});
    if(r.id==="american" && toGo(s)) {
      options.push(...americanCalls(p,tile));
    } else if (!rob && !p.wins && !p.knocked && toGo(s) && !splitEnd(s)) {
      const matching = p.hand.filter(t => t.type === tile.type).map(t => t.id);
      if (r.pon && matching.length === 3 && canKong(s,p,tile)) options.push({kind:"kan", label:"明槓", consumeIds:matching});
      const natural=p.hand.filter(t=>!isWild(r,t.type));
      if (!lockedWild(r) || natural.length>2){
        if (matching.length >= 2 && r.pon) options.push({kind:"pon", label:"碰", consumeIds:matching.slice(0,2)});
        if (r.chi && seat === (from+1)%4) options.push(...chiOptions(natural,tile));
      }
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

// The exposed gold tile is not a discard. Until the responses resolve it
// stays with the indicator, including across a saved/reopened room.
export function offerGold(s:Table){
  const g=s.game, gold=g.indicator!;
  for(const p of s.players){
    const options:ClaimOption[]=[];
    if(p.seat===g.dealer){
      for(const t of sortTiles(p.hand)){
        if(isWild(s.rules,t.type))continue;
        if(canGrab(s.rules,p,[...p.hand.filter(v=>v.id!==t.id),gold]))
          options.push({kind:"ron",label:"打"+tileText(t.type)+"搶金",consumeIds:[t.id]});
      }
    }else if(canGrab(s.rules,p,[...p.hand,gold])){
      options.push({kind:"ron",label:"搶金",consumeIds:[]});
    }
    if(options.length)g.claimOptions[p.seat]=options;
  }
  if(!Object.keys(g.claimOptions).length)return;
  g.grabGold=true;
  g.phase="claim";
  g.claimDeadline=Date.now()+25000;
  g.message="開金 "+tileText(gold.type)+"，等候搶金";
}

function resolveGold(s:Table){
  const g=s.game, gold=g.indicator!;
  const seat=[g.dealer,...order(g.dealer)].find(i=>g.claimResponses[i]?.kind==="ron");
  if(seat===undefined){
    clearClaims(g);
    g.grabGold=undefined;
    g.phase="discard";
    g.message="無人搶金，"+s.players[g.dealer].name+" 請出牌";
    return;
  }
  const p=s.players[seat];
  if(seat===g.dealer){
    const id=g.claimResponses[seat]!.consumeIds[0];
    const out=p.hand.find(t=>t.id===id);
    if(!out || isWild(s.rules,out.type))throw new GameError("請選一張非金手牌");
    p.hand=p.hand.filter(t=>t.id!==id);
    p.discards.push({tile:out});
  }
  p.hand.push(gold);
  g.indicator=undefined;
  g.current=seat;
  g.lastDrawnId=gold.id;
  win(s,[seat],gold);
  g.grabGold=undefined;
}

function resolve(s: Table) {
  if(s.game.grabGold)return resolveGold(s);
  const g = s.game, {tile,from} = g.lastDiscard!;
  const bySeat = order(from);
  const winners = bySeat.filter(i => g.claimResponses[i]?.kind === "ron");
  for(const seat of bySeat) {
    if(!g.claimOptions[seat]?.some(c=>c.kind==="ron") || winners.includes(seat))continue;
    const p=s.players[seat],id=s.rules.id;
    if(id==="shanghai")p.missed=true;
    if(id==="shaanxi")(p.passedRon??=[]).push(tile.type);
    if(id==="pingdu" || id==="chifeng")p.passedRon=[-1];
    if(id==="changsha" || id==="kunming" || sichuan(s.rules))p.passedValue=scoreWin(s.rules,p,g,tile,false)?.han;
  }
  if (winners.length) return win(s,winners,tile,from);
  if (g.robKan) return completeAdded(s,s.players[from],tile);
  const seat = bySeat.find(i => ["kan","pon"].includes(g.claimResponses[i]?.kind ?? "")) ??
    bySeat.find(i => g.claimResponses[i]?.kind === "chi");
  if (seat === undefined) return advance(s,from);
  const p = s.players[seat], option = g.claimResponses[seat]!;
  g.firstCycle=false;
  if(s.rules.id==="shaanxi")p.passedRon=undefined;
  p.passedValue=undefined;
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
  g.message = p.name + (s.rules.id==="american"?" 叫了 "+tiles.length+" 張":option.kind === "chi" ? " 吃牌" : " 碰牌") + "，請出牌";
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
    g.wins!.push({seat:winner.seat,han:0,fu:0,points,tile,from,hand:sortTiles(hand),yaku:[reason],payments:proposal.payments});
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
      const takeSeat=["changsha","shenzhen","suzhou"].includes(s.rules.id);
      const dealer=s.rules.id==="kunming" && g.wins?.length?(g.wins.length>1?g.wins[0].from!:g.wins[0].seat):
        takeSeat?(g.wins?.[0]?.seat??g.dealer):keep?g.dealer:(g.dealer+1)%4;
      startTable(s,keep ? g.round : g.round+1,dealer,dealer===g.dealer ? g.honba+1 : 0);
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
    if(s.rules.id==="shaanxi")p.passedRon=undefined;
    p.passedValue=undefined;
    const tile=deal(s,p);
    if(taiwanFlowers(s))return;
    if (!tile) return finish(s,true);
    g.phase = "discard";
    g.message = p.name + (g.afterFlower ? " 已補花，請出牌" : " 摸牌，請出牌");
    return;
  }
  if (g.phase !== "discard") throw new GameError("請先摸牌");
  if(a.type==="redeem") {
    if(s.rules.id!=="american" || !redeemChoices(s,p).some(c=>c.tileId===a.tileId && c.jokerId===a.jokerId))
      throw new GameError("這張牌不能換百搭");
    const group=s.players.flatMap(q=>q.melds).find(m=>m.tiles.some(t=>t.id===a.jokerId))!;
    const i=group.tiles.findIndex(t=>t.id===a.jokerId), j=p.hand.findIndex(t=>t.id===a.tileId);
    [group.tiles[i],p.hand[j]]=[p.hand[j],group.tiles[i]];
    g.lastDrawnId=a.jokerId;
    g.decisionNumber=(g.decisionNumber??0)+1;
    g.message=p.name+" 換回百搭，請出牌或胡牌";
    return;
  }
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
  p.received=undefined;
  p.passedRon=undefined;
  if(s.rules.id==="guiyang" && tile.type===18)g.firstChicken??={seat:p.seat,id:tile.id};
  p.discards.push({tile});
  g.turn++;
  if(s.rules.id==="shenzhen" && g.firstCycle && g.turn===4 &&
    s.players.every(q=>q.discards.length===1 && q.discards[0].tile.type===tile.type)){
    for(const q of s.players)q.score+=q.seat===g.dealer?-3:1;
    g.adjustments!.push("跟莊：首巡同打 "+tileText(tile.type)+"，莊家付三家各 1");
  }
  if(s.rules.id==="zungjung")(g.sameTurn??=[]).push({seat:p.seat,type:tile.type});
  g.lastDrawnId = undefined;
  offer(s,p.seat,tile);
}
