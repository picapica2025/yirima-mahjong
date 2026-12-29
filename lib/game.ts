import * as riichi from "./riichi.ts";
import { GameError, sortTiles, type HandBalance, type RoomState, type Player } from "./riichi.ts";
import { botMove } from "./bots.ts";
import { actAtTable, tableChoices, type Action, type Choice } from "./table.ts";
import { eightSuit, readRules, preset, suits, tileText, winds, type Rules } from "./variants.ts";
import { suitSizes } from "./patterns.ts";

export { GameError };
export type { RoomState, Choice };
export type ClientAction = Action & { prompt?: string };

// Simultaneous claims, exchanges and missing-suit choices must not invalidate
// one another. The room revision changes during these, the decision does not.
function decision(s: RoomState) {
  const g = s.game;
  if (!g) return "lobby:"+s.players.length;
  return [g.handId ?? s.createdAt,g.round,g.honba,g.turn,g.current,g.phase,
    g.wall.length,g.lastDiscard?.tile.id,g.claimDeadline,g.decisionNumber].join(":");
}

const roomRules = (s: RoomState) => s.rules ?? preset("riichi");
const startingScore = (r: Rules) => r.id === "riichi" ? 25000 : 0;

// Only keep totals. In particular, no hand, win tile, token or free-text
// adjudication is copied to the next hand. The newest hand is first.
function balances(s:RoomState):HandBalance[] {
  const g=s.game, previous=s.ledger??[];
  if(!g?.result?.deltas || g.result.deltas.length!==4)return previous;
  return [{
    round:g.round, dealer:g.dealer, honba:g.honba, title:g.result.title,
    deltas:[...g.result.deltas], scores:s.players.map(p=>p.score), deposits:g.riichiSticks*1000,
  },...previous].slice(0,32);
}

export function createLobby(code: string, name: string, token: string, options?: unknown, practice = false) {
  const rules = readRules(options);
  if (!rules) throw new GameError("這組房規無效，請重新選擇");
  if (typeof practice !== "boolean") throw new GameError("開桌方式無效");
  const s = riichi.createLobby(code,name,token);
  s.rules = rules;
  s.players[0].score = startingScore(rules);
  if (practice) applyAction(s,token,{type:"fill"});
  return s;
}

export function joinLobby(s: RoomState, name: string, token: string) {
  if (s.players.some(p => p.token === token && !p.bot)) return s;
  if (s.players.some(p => p.token === token)) throw new GameError("座位不可使用",403);
  riichi.joinLobby(s,name,token);
  s.players.at(-1)!.score = startingScore(roomRules(s));
  return s;
}

export function choices(s: RoomState, p: Player): Choice[] {
  if (roomRules(s).id !== "riichi") return tableChoices(s,p.seat);
  const list = riichi.availableForSeat(s,p.seat) as Choice[];
  const discard = list.find(c => c.type === "discard");
  if (discard && p.riichi) discard.tileIds = [s.game!.lastDrawnId!];
  return list;
}

function move(s: RoomState, p: Player, action: Action) {
  if (roomRules(s).id === "riichi") {
    if (["missing","exchange","fill"].includes(action.type)) throw new GameError("立直桌不支援這個操作");
    riichi.applyAction(s,p.token,action as riichi.ClientAction);
  } else actAtTable(s,p,action);
}

// Stop as soon as a human decision is required. A bounded batch also permits
// all-bot endgames in blood battle after the last human has already won.
function pendingBot(s: RoomState) {
  const g = s.game;
  if (!g || s.status !== "playing") return undefined;
  if (g.phase === "exchange" || g.phase === "missing" || g.phase === "claim")
    return s.players.find(p => p.bot && choices(s,p).length);
  return s.players[g.current]?.bot ? s.players[g.current] : undefined;
}
function drive(s: RoomState) {
  for (let i = 0; i < 12; i++) {
    const bot = pendingBot(s);
    if (!bot) break;
    const action = botMove(bot,roomRules(s),s.game!,choices(s,bot));
    if (!action) throw new GameError("電腦未找到合法操作");
    move(s,bot,action);
  }
}

export function applyAction(s: RoomState, token: string, a: ClientAction) {
  const p = s.players.find(player => player.token === token && !player.bot);
  if (!p) throw new GameError("找不到你的座位，請重新加入房間",403);
  if (!a || typeof a.type !== "string" || (a.type === "claim" && a.consumeIds !== undefined &&
      (!Array.isArray(a.consumeIds) || a.consumeIds.length > (s.rules?.id==="american"?4:3) || !a.consumeIds.every(Number.isInteger)))) {
    throw new GameError("無效操作");
  }
  if (a.prompt !== undefined && a.prompt !== decision(s)) {
    throw new GameError("牌桌已更新，請按目前的牌面重新選擇",409);
  }
  if (a.type === "fill") {
    if (roomRules(s).manual) throw new GameError("自由桌須四位真人共同裁定，不能補電腦");
    if (p.seat !== s.hostSeat || s.status !== "lobby" || s.players.length >= 4) throw new GameError("只有房主能在開局前補空位");
    while (s.players.length < 4) {
      joinLobby(s,["","阿竹","小梅","老周"][s.players.length],crypto.randomUUID());
      s.players.at(-1)!.bot = true;
    }
    move(s,p,{type:"start"});
  } else {
    const completed=a.type==="next-round" && s.status==="round-end"?balances(s):undefined;
    const oldGame=s.game;
    if (s.game?.phase === "claim" && Date.now() >= (s.game.claimDeadline ?? Infinity) && a.type !== "tick") {
      move(s,p,{type:"tick"});
    } else move(s,p,a);
    if(s.game!==oldGame) {
      if(completed)s.ledger=completed;
      else if(a.type==="rematch")s.ledger=undefined;
    }
  }
  drive(s);
  return s;
}

// Visible to the seat itself only. No future draws, other hands or legal
// responses of the other seats are used to produce these reminders.
function handNote(p:Player,r:Rules){
  const notes:string[]=[];
  if(eightSuit(r)){
    const sizes=suitSizes([...p.hand,...p.melds.flatMap(m=>m.tiles)].map(t=>t.type));
    const most=Math.max(...sizes);
    const main=suits.filter((_,i)=>sizes[i]===most).join("、");
    notes.push((most?main+" "+most+" 張":"無數牌")+(most>=8?"，已滿八張":"，同門還差 "+(8-most)+" 張"));
  }
  if(r.id==="riichi"){
    if(p.furitenUntilDraw)notes.push(p.riichi?"立直後過和，本局只能自摸":"同巡振聽，摸牌前不能榮和");
    else if(riichi.discardFuriten(p))notes.push("捨牌振聽，目前只能自摸");
  }
  if(p.passedRon?.length)notes.push(p.passedRon.includes(-1)?"過胡，出牌後才可再接炮":
    "過胡，摸碰槓前不能接 "+p.passedRon.map(tileText).join("、"));
  if(p.passedValue!==undefined)notes.push("過胡，"+(r.chi?"摸吃碰槓":"摸碰槓")+"前只可接高於 "+p.passedValue+(r.id==="changsha"?" 項大胡":" 番")+" 的牌");
  return notes.join(" · ") || undefined;
}

export function publicView(s: RoomState, token?: string) {
  const viewer = s.players.find(player => player.token === token && !player.bot);
  const r = roomRules(s), g = s.game;
  const setup = g?.phase === "exchange" ? g.exchange : g?.phase === "missing" ? g.choices : undefined;
  const revealed = g?.phase === "round-end" || g?.phase === "game-end";
  const result = g?.result;
  return {
    code:s.code, rules:r, status:s.status, hostSeat:s.hostSeat, viewerSeat:viewer?.seat ?? null,
    ledger:viewer && (revealed || s.ledger?.length) ? balances(s) : undefined,
    prompt:viewer ? decision(s) : undefined,
    handNote:viewer && s.status==="playing" ? g?.current===viewer.seat && g.noSwap?.length ?
      "禁止食替，本次不能打 "+g.noSwap.map(tileText).join("、") : handNote(viewer,r) : undefined,
    players:s.players.map(p => ({
      seat:p.seat, name:p.name, score:p.score, bot:p.bot, wind:winds[(p.seat-(g?.dealer ?? 0)+4)%4],
      hand:p.seat === viewer?.seat ? sortTiles(p.hand) : undefined, handCount:p.hand.length,
      received:p.seat===viewer?.seat ? p.received?.filter(id=>p.hand.some(t=>t.id===id)) : undefined,
      melds:p.melds, discards:p.discards, flowers:p.flowers, riichi:p.riichi, doubleRiichi:p.doubleRiichi,
      wins:p.wins, knocked:p.knocked, missed:p.missed, missingSuit:p.missingSuit, ready:setup ? Object.hasOwn(setup,p.seat) : undefined,
    })),
    game:g && {
      phase:g.phase, dealer:g.dealer, round:g.round, honba:g.honba, riichiSticks:g.riichiSticks,
      current:g.current, wallCount:Math.max(0,g.wall.length - (r.id === "riichi" ? 0 : r.reserve)),
      charleston:g.charleston, grabGold:g.grabGold,
      doraIndicators:g.doraIndicators, indicator:g.indicator, lastDiscard:g.lastDiscard, claimDeadline:g.claimDeadline,
      drawnId:viewer && viewer.seat === g.current && g.phase === "discard" ? g.lastDrawnId : undefined,
      message:g.message, turn:g.turn, needsTick:!!pendingBot(s),
      proposal:viewer && g.proposal ? {
        ...g.proposal, hand:sortTiles(s.players[g.proposal.seat].hand),
      } : undefined,
      wins:!revealed && g.wins?.length ? g.wins.map(({seat,points,tile,from}) => ({seat,points,tile,from})) : undefined,
      result:revealed && result ? {...result, winners:result.winners.map(w => ({
        ...w, hand:viewer ? w.hand : undefined,
      })), shownHands:viewer?result.showSeats?.map(seat=>({seat,hand:sortTiles(s.players[seat].hand)})):undefined} : undefined,
    },
    availableActions:viewer ? choices(s,viewer) : [],
  };
}
export type RoomView = ReturnType<typeof publicView>;
