import { scoreHand } from "./riichi-score.ts";
import { tileText } from "./variants.ts";

export type Tile = { id: number; type: number; red?: boolean };
export type Meld = {
  kind: "chi" | "pon" | "kan";
  tiles: Tile[];
  from: number;
  open: boolean;
};
export type Discard = { tile: Tile; riichi?: boolean; called?: boolean };
export type Player = {
  seat: number;
  bot?: boolean;
  flowers?: Tile[];
  received?: number[];
  missingSuit?: number;
  wins?: number;
  knocked?: boolean;
  missed?: boolean;
  name: string;
  token: string;
  score: number;
  hand: Tile[];
  melds: Meld[];
  discards: Discard[];
  riichi: boolean;
  doubleRiichi?: boolean;
  passedRon?: number[];
  passedValue?: number;
  ippatsu: boolean;
  riichiTurn?: number;
  furitenUntilDraw: boolean;
};
export type ClaimOption = {
  kind: "ron" | "chi" | "pon" | "kan";
  label: string;
  consumeIds: number[];
};
export type ResultWinner = {
  seat: number;
  han: number;
  fu: number;
  points: number;
  yaku: string[];
  tile?: Tile;
  from?: number;
  hand?: Tile[];
  payments?: number[];
  sticks?: number;
  bonusTiles?: Tile[];
  bonusLabel?: string;
  bonusHits?: number[];
  receipt?: string;
  breakdown?: string[];
  flowerWin?: boolean;
  goldWin?: boolean;
  nagashi?: boolean;
};
export type RoundResult = {
  kind: "ron" | "tsumo" | "draw";
  title: string;
  message: string;
  winners: ResultWinner[];
  tenpaiSeats?: number[];
  showSeats?: number[];
  dealerContinues: boolean;
  deltas?: number[];
  adjustments?: string[];
  manual?: boolean;
  ura?: Tile[];
};
export type Game = {
  handId?: string;
  indicator?: Tile;
  decisionNumber?: number;
  charleston?: number;
  sameTurn?: {seat:number; type:number}[];
  proposal?: {
    seat:number; payments:number[]; reason:string; confirmed:number[];
    from?:number; tile?:Tile; repeat:boolean;
  };
  round: number;
  dealer: number;
  honba: number;
  riichiSticks: number;
  wall: Tile[];
  rinshan: Tile[];
  doraIndicators: Tile[];
  doraReserve: Tile[];
  uraIndicators: Tile[];
  current: number;
  phase: "exchange" | "missing" | "draw" | "discard" | "claim" | "round-end" | "game-end";
  turn: number;
  lastDrawnId?: number;
  lastDiscard?: { tile: Tile; from: number };
  claimOptions: Record<string, ClaimOption[]>;
  claimResponses: Record<string, ClaimOption | null>;
  claimDeadline?: number;
  message: string;
  exchange?: Record<string, number[]>;
  exchangeStep?: number;
  choices?: Record<string, number>;
  wins?: ResultWinner[];
  startScores?: number[];
  adjustments?: string[];
  afterKan?: boolean;
  afterFlower?: boolean;
  robKan?: boolean;
  pendingKan?: "added" | "ankan";
  grabGold?: boolean;
  noSwap?: number[];
  firstCycle?: boolean;
  riichiExtras?: boolean;
  abortReason?: string;
  declaredSeat?: number;
  lastKong?: {kind:"open"|"added"|"closed"; owner:number; from?:number};
  kongLedger?: {owner:number; payments:number[]; moved?:boolean; refunded?:boolean}[];
  lastSplit?: boolean;
  firstChicken?: {seat:number; id:number};
  visibleCounts?: number[];
  completed?: number;
  result?: RoundResult;
};
export type RoomState = {
  rules?: import("./variants.ts").Rules;
  ledger?: HandBalance[];
  code: string;
  status: "lobby" | "playing" | "round-end" | "game-end";
  hostSeat: number;
  players: Player[];
  game?: Game;
  createdAt: number;
};
export type HandBalance = {
  round:number; dealer:number; honba:number; title:string;
  deltas:number[]; scores:number[]; deposits:number;
};
export type ClientAction =
  | { type: "start" }
  | { type: "draw" }
  | { type: "discard"; tileId: number; riichi?: boolean; knock?:boolean }
  | { type: "claim"; kind: ClaimOption["kind"]; consumeIds?: number[] }
  | { type: "pass" }
  | { type: "tsumo" }
  | { type: "nine" }
  | { type: "ankan"; tileType: number }
  | { type: "added"; tileType: number }
  | { type: "next-round" }
  | { type: "rematch" }
  | { type: "tick" };

export class GameError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

const WINDS = ["東", "南", "西", "北"];

export function randomInt(max: number) {
  const value = new Uint32Array(1);
  crypto.getRandomValues(value);
  return value[0] % max;
}

function makeDeck() {
  const deck: Tile[] = [];
  let id = 0;
  for (let type = 0; type < 34; type += 1) {
    for (let copy = 0; copy < 4; copy += 1) {
      deck.push({
        id: id++,
        type,
        red: copy === 0 && (type === 4 || type === 13 || type === 22),
      });
    }
  }
  for (let i = deck.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1);
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

export function sortTiles(tiles: Tile[]) {
  return [...tiles].sort((a, b) => a.type - b.type || Number(b.red) - Number(a.red) || a.id - b.id);
}

export function countsFor(tiles: Tile[]) {
  const counts = Array.from({ length: 34 }, () => 0);
  tiles.forEach((tile) => {
    counts[tile.type] += 1;
  });
  return counts;
}

type ClosedGroup = { kind: "sequence" | "triplet"; type: number };

function findGroups(counts: number[], groupsLeft: number, forbiddenTriplet?: number): ClosedGroup[] | null {
  if (groupsLeft === 0) return counts.every((count) => count === 0) ? [] : null;
  const first = counts.findIndex((count) => count > 0);
  if (first < 0) return null;
  if (counts[first] >= 3 && first !== forbiddenTriplet) {
    counts[first] -= 3;
    const rest = findGroups(counts, groupsLeft - 1, forbiddenTriplet);
    counts[first] += 3;
    if (rest) return [{ kind: "triplet", type: first }, ...rest];
  }
  if (first < 27 && first % 9 <= 6 && counts[first + 1] && counts[first + 2]) {
    counts[first] -= 1;
    counts[first + 1] -= 1;
    counts[first + 2] -= 1;
    const rest = findGroups(counts, groupsLeft - 1, forbiddenTriplet);
    counts[first] += 1;
    counts[first + 1] += 1;
    counts[first + 2] += 1;
    if (rest) return [{ kind: "sequence", type: first }, ...rest];
  }
  return null;
}

function standardShape(tiles: Tile[], openMelds: number, forbiddenTriplet?: number) {
  const groupsNeeded = 4 - openMelds;
  if (tiles.length !== groupsNeeded * 3 + 2) return null;
  const counts = countsFor(tiles);
  for (let pair = 0; pair < 34; pair += 1) {
    if (counts[pair] < 2) continue;
    counts[pair] -= 2;
    const groups = findGroups(counts, groupsNeeded, forbiddenTriplet);
    counts[pair] += 2;
    if (groups) return { pair, groups };
  }
  return null;
}

function isChiitoitsu(tiles: Tile[], openMelds: number) {
  if (openMelds || tiles.length !== 14) return false;
  const counts = countsFor(tiles);
  return counts.filter((count) => count === 2).length === 7;
}

export function isKokushi(tiles: Tile[], openMelds: number) {
  if (openMelds || tiles.length !== 14) return false;
  const terminals = [0, 8, 9, 17, 18, 26, 27, 28, 29, 30, 31, 32, 33];
  const counts = countsFor(tiles);
  return terminals.every((type) => counts[type] > 0) && terminals.some((type) => counts[type] > 1);
}

export function isWinning(tiles: Tile[], melds: Meld[]) {
  return Boolean(standardShape(tiles, melds.length)) || isChiitoitsu(tiles, melds.length) || isKokushi(tiles, melds.length);
}

function winningTileTypes(tiles: Tile[], melds: Meld[]) {
  const counts = countsFor([...tiles, ...melds.flatMap((meld) => meld.tiles)]);
  const waits: number[] = [];
  for (let type = 0; type < 34; type += 1) {
    if (counts[type] >= 4) continue;
    if (isWinning([...tiles, { id: -1000 - type, type }], melds)) waits.push(type);
  }
  return waits;
}

function isTenpai(tiles: Tile[], melds: Meld[]) {
  return winningTileTypes(tiles, melds).length > 0;
}

function canKan(state: RoomState) {
  const game = state.game as Game;
  return game.wall.length > 0 && game.rinshan.length > 0
    && state.players.reduce((total, player) => total + player.melds.filter((meld) => meld.kind === "kan").length, 0) < 4;
}

function canAnkan(state: RoomState, player: Player, tileType: number) {
  const game = state.game as Game;
  if (game.phase !== "discard" || game.current !== player.seat || !canKan(state)) return false;
  const drawn = player.hand.find((tile) => tile.id === game.lastDrawnId);
  const tiles = player.hand.filter((tile) => tile.type === tileType);
  if (!drawn || tiles.length !== 4) return false;
  if (!player.riichi) return true;
  if (drawn.type !== tileType) return false;
  const before = player.hand.filter((tile) => tile.id !== drawn.id);
  const after = player.hand.filter((tile) => tile.type !== tileType);
  const melds: Meld[] = [...player.melds, { kind: "kan", tiles, from: player.seat, open: false }];
  const originalWaits = winningTileTypes(before, player.melds);
  const nextWaits = winningTileTypes(after, melds);
  return originalWaits.length > 0 && originalWaits.length === nextWaits.length && originalWaits.every((type, index) => (
    type === nextWaits[index]
    // Every original completion must use the three held tiles as a triplet.
    && !standardShape([...before, { id: -1000 - type, type }], player.melds.length, tileType)
  ));
}

function ceil100(value: number) {
  return Math.ceil(value / 100) * 100;
}

export function chiOptions(hand: Tile[], tile: Tile) {
  if (tile.type >= 27) return [] as ClaimOption[];
  const rank = tile.type % 9;
  const base = Math.floor(tile.type / 9) * 9;
  const patterns = [
    [rank - 2, rank - 1],
    [rank - 1, rank + 1],
    [rank + 1, rank + 2],
  ];
  return patterns.flatMap((pattern) => {
    if (pattern[0] < 0 || pattern[1] > 8) return [];
    const first = hand.find((candidate) => candidate.type === base + pattern[0]);
    const second = hand.find((candidate) => candidate.type === base + pattern[1] && candidate.id !== first?.id);
    if (!first || !second) return [];
    return [{ kind: "chi" as const, label: `吃 ${pattern.map((value) => value + 1).concat(rank + 1).sort().join("·")}`, consumeIds: [first.id, second.id] }];
  });
}

export function discardFuriten(player: Player) {
  if (!player.discards.length || player.hand.length + 3 * player.melds.length !== 13) return false;
  const own=countsFor([...player.hand,...player.melds.flatMap(m=>m.tiles)]);
  const seen=new Set<number>();
  return player.discards.some(({tile})=>{
    if (seen.has(tile.type) || own[tile.type]>=4) return false;
    seen.add(tile.type);
    return isWinning([...player.hand,tile],player.melds);
  });
}

// Kuikae applies only to the single discard immediately after chi or pon.
// A middle wait has no opposite end; a suji cannot cross a suit boundary.
function noSwapTypes(hand:Tile[],tile:Tile,option:ClaimOption){
  if(option.kind==="pon")return [tile.type];
  if(option.kind!=="chi")return [];
  const [a,b]=hand.filter(t=>option.consumeIds.includes(t.id)).map(t=>t.type).sort((x,y)=>x-y);
  const other=tile.type<a?tile.type+3:tile.type>b?tile.type-3:-1;
  return Math.floor(other/9)===Math.floor(tile.type/9)?[tile.type,other]:[tile.type];
}

function riichiCalls(hand:Tile[],tile:Tile,call:ClaimOption):ClaimOption[]{
  const forbidden=noSwapTypes(hand,tile,call);
  if(!hand.some(t=>!call.consumeIds.includes(t.id) && !forbidden.includes(t.type)))return [];
  // Distinguish physical fives only when the choice changes the red count.
  const used=hand.filter(t=>call.consumeIds.includes(t.id));
  for(const t of used){
    const alt=hand.find(u=>u.type===t.type && !!u.red!==!!t.red && !call.consumeIds.includes(u.id));
    if(!alt)continue;
    const label=call.label;
    return [ {...call,label:label+(t.red?" 用赤五":" 用普通五")},
      {...call,label:label+(alt.red?" 用赤五":" 用普通五"),consumeIds:call.consumeIds.map(id=>id===t.id?alt.id:id)} ];
  }
  return [call];
}

function claimOptionsFor(state: RoomState, from: number, tile: Tile) {
  const game = state.game as Game;
  const options: Record<string, ClaimOption[]> = {};
  state.players.forEach((player) => {
    if (player.seat === from) return;
    const playerOptions: ClaimOption[] = [];
    const winningTiles = [...player.hand, tile];
    if (
      !player.furitenUntilDraw &&
      isWinning(winningTiles, player.melds) &&
      !discardFuriten(player) &&
      scoreHand(player, winningTiles, game, { tsumo: false })
    ) {
      playerOptions.push({ kind: "ron", label: "榮和", consumeIds: [] });
    }
    if (!player.riichi && game.wall.length && !game.robKan && !game.abortReason) {
      const matches = player.hand.filter((candidate) => candidate.type === tile.type);
      if (matches.length >= 3 && canKan(state)) playerOptions.push({ kind: "kan", label: "大明槓", consumeIds: matches.slice(0, 3).map((match) => match.id) });
      if (matches.length >= 2) playerOptions.push(...riichiCalls(player.hand,tile,
        { kind: "pon", label: "碰", consumeIds: matches.slice(0, 2).map((match) => match.id) }));
      if ((from + 1) % 4 === player.seat) playerOptions.push(...chiOptions(player.hand, tile).flatMap(c=>riichiCalls(player.hand,tile,c)));
    }
    if (playerOptions.length) options[String(player.seat)] = playerOptions;
  });
  return options;
}

function startRound(state: RoomState, round: number, dealer: number, honba: number, riichiSticks: number) {
  const deck = makeDeck();
  const deadWall = deck.splice(-14);
  state.players.forEach((player) => {
    player.hand = [];
    player.melds = [];
    player.discards = [];
    player.riichi = false;
    player.doubleRiichi = undefined;
    player.ippatsu = false;
    player.riichiTurn = undefined;
    player.furitenUntilDraw = false;
  });
  for (let i = 0; i < 13; i += 1) {
    state.players.forEach((player) => player.hand.push(deck.shift() as Tile));
  }
  const dealerDraw = deck.shift() as Tile;
  state.players[dealer].hand.push(dealerDraw);
  state.players.forEach((player) => {
    player.hand = sortTiles(player.hand);
  });
  state.status = "playing";
  state.game = {
    handId: crypto.randomUUID(),
    startScores: state.players.map(player => player.score),
    firstCycle: true,
    riichiExtras: true,
    round,
    dealer,
    honba,
    riichiSticks,
    wall: deck,
    rinshan: deadWall.slice(10),
    doraIndicators: [deadWall[0]],
    doraReserve: [deadWall[2], deadWall[4], deadWall[6], deadWall[8]],
    uraIndicators: [deadWall[1], deadWall[3], deadWall[5], deadWall[7], deadWall[9]],
    current: dealer,
    phase: "discard",
    turn: 0,
    lastDrawnId: dealerDraw.id,
    claimOptions: {},
    claimResponses: {},
    message: `東${round + 1}局，${state.players[dealer].name}是莊家`,
  };
  return state;
}

export function createLobby(code: string, hostName: string, token: string): RoomState {
  return {
    code,
    status: "lobby",
    hostSeat: 0,
    players: [{
      seat: 0,
      name: hostName,
      token,
      score: 25000,
      hand: [],
      melds: [],
      discards: [],
      riichi: false,
      ippatsu: false,
      furitenUntilDraw: false,
    }],
    createdAt: Date.now(),
  };
}

export function joinLobby(state: RoomState, name: string, token: string) {
  if (state.players.some((player) => player.token === token)) return state;
  if (state.status !== "lobby") throw new GameError("牌局已經開始，不能再加入", 409);
  if (state.players.length >= 4) throw new GameError("房間已滿", 409);
  state.players.push({
    seat: state.players.length,
    name,
    token,
    score: 25000,
    hand: [],
    melds: [],
    discards: [],
    riichi: false,
    ippatsu: false,
    furitenUntilDraw: false,
  });
  return state;
}

function nextSeatAfterDiscard(state: RoomState, from: number) {
  const game = state.game as Game;
  if(game.abortReason)return abortHand(state,game.abortReason);
  game.current = (from + 1) % 4;
  game.phase = "draw";
  game.claimOptions = {};
  game.claimResponses = {};
  game.claimDeadline = undefined;
  game.lastDrawnId = undefined;
  if (!game.wall.length) return finishDraw(state);
  game.message = `輪到 ${state.players[game.current].name} 摸牌`;
}

function revealKanDora(game: Game) {
  const next = game.doraReserve.shift();
  if (next) game.doraIndicators.push(next);
}

// Close East 4 immediately. Leftover deposits belong to first place after
// the noten transfer. Preserve the entire pool even for a three-way tie.
function closeHand(state: RoomState) {
  const g=state.game!, result=g.result!;
  const declarations=state.players.filter(p=>p.riichi);
  if(declarations.length){
    (result.adjustments??=[]).unshift("本局立直供託："+declarations.map(p=>p.name+" −1,000").join("、"));
  }
  const last=g.round>=3 && !result.dealerContinues;
  if(last && g.riichiSticks){
    const high=Math.max(...state.players.map(p=>p.score));
    const leaders=state.players.filter(p=>p.score===high);
    const pool=g.riichiSticks*1000;
    const payouts=leaders.map((p,i)=>{
      const amount=Math.floor(pool/leaders.length)+Number(i<pool%leaders.length);
      p.score+=amount;
      return p.name+" +"+amount;
    });
    g.riichiSticks=0;
    (result.adjustments??=[]).push("終局供託："+payouts.join("、"));
  }
  result.deltas=g.startScores?.map((score,i)=>state.players[i].score-score) ?? result.deltas;
  g.message=result.message;
  state.status=g.phase=last?"game-end":"round-end";
}

function canDeclareNine(g:Game,p:Player){
  if(!g.riichiExtras || !g.firstCycle || g.turn>3 || g.phase!=="discard" || g.current!==p.seat ||
    p.discards.length || p.melds.length || p.hand.length!==14 || !p.hand.some(t=>t.id===g.lastDrawnId))return false;
  return new Set(p.hand.map(t=>t.type).filter(t=>t>=27 || t%9===0 || t%9===8)).size>=9;
}

// Only check after the fourth kan has actually completed (not while it
// can still be robbed). The rinshan and the following ron window come first.
function abortOnDiscard(s:RoomState,afterKan:boolean){
  const g=s.game!;
  if(!g.riichiExtras)return;
  if(afterKan){
    const counts=s.players.map(p=>p.melds.filter(m=>m.kind==="kan").length);
    if(counts.reduce((a,b)=>a+b)===4 && !counts.includes(4))return "四槓散了";
  }
  const type=g.lastDiscard!.tile.type;
  if(g.firstCycle && g.turn===4 && type>=27 && type<=30 &&
    s.players.every(p=>!p.melds.length && p.discards.length===1 && p.discards[0].tile.type===type))return "四風連打";
  if(g.declaredSeat!==undefined && s.players.every(p=>p.riichi))return "四家立直";
}

function abortHand(s:RoomState,title:string,seat?:number){
  const g=s.game!;
  g.claimDeadline=undefined;
  g.claimOptions={}; g.claimResponses={};
  g.abortReason=undefined;
  g.result={
    kind:"draw",title,winners:[],dealerContinues:true,
    message:(seat!==undefined?s.players[seat].name+" 宣告":"")+title+"，不收未聽罰符。下局 "+(g.honba+1)+" 本場"+
      (g.riichiSticks?"，保留 "+g.riichiSticks+" 根供託":"")+"。",
    showSeats:seat!==undefined?[seat]:title==="四家立直"?[0,1,2,3]:undefined,
  };
  closeHand(s);
}

// Melds preserve call order; a later added kan retains its original pon's
// source. Only three/four visible groups create a responsibility payment.
function yakumanLiability(g:Game,p:Player,yaku:string[]){
  if(!g.riichiExtras)return;
  const dragons=yaku.includes("大三元"),winds=yaku.includes("大四喜");
  if(!dragons && !winds)return;
  const visible=p.melds.filter(m=>m.open && m.kind!=="chi" &&
    (dragons?m.tiles[0].type>=31:m.tiles[0].type>=27 && m.tiles[0].type<=30));
  if(visible.length===(dragons?3:4))return visible.at(-1)!.from;
}

function finishNagashi(s:RoomState) {
  const g=s.game!;
  if(!g.riichiExtras)return false;
  const qualified=[0,1,2,3].map(i=>s.players[(g.dealer+i)%4]).filter(p=>
    p.discards.length && !p.melds.some(m=>m.open) && p.discards.every(d=>
      !d.called && (d.tile.type>=27 || d.tile.type%9===0 || d.tile.type%9===8)));
  if(!qualified.length)return false;
  const winners:ResultWinner[]=qualified.map(p=>{
    const seat=p.seat;
    const payments=s.players.map(q=>q===p?0:(seat===g.dealer || q.seat===g.dealer?4000:2000)+g.honba*100);
    const sticks=g.riichiSticks*1000;
    g.riichiSticks=0;
    const points=payments.reduce((a,b)=>a+b,sticks);
    p.score+=points;
    for(const q of s.players)q.score-=payments[q.seat];
    return {seat,fu:0,han:5,yaku:["流局滿貫"],nagashi:true,points,payments,sticks,
      receipt:(seat===g.dealer?"三家各付 4,000":"莊家付 4,000，閒家各付 2,000")+
        (g.honba?"；每家另付 "+g.honba+" 本場 × 100":""),
      bonusLabel:"未被鳴走的么九牌",bonusTiles:p.discards.map(d=>d.tile)};
  });
  g.result={kind:"tsumo",title:"流局滿貫",winners,dealerContinues:qualified[0].seat===g.dealer,
    message:qualified.map(p=>p.name).join("、")+" 達成流局滿貫，不收未聽罰符。"};
  closeHand(s);
  return true;
}

function finishDraw(state: RoomState) {
  if(finishNagashi(state))return;
  const game = state.game as Game;
  const tenpaiSeats = state.players.filter((player) => isTenpai(player.hand, player.melds)).map((player) => player.seat);
  if (tenpaiSeats.length > 0 && tenpaiSeats.length < 4) {
    const gain = 3000 / tenpaiSeats.length;
    const loss = 3000 / (4 - tenpaiSeats.length);
    state.players.forEach((player) => {
      player.score += tenpaiSeats.includes(player.seat) ? gain : -loss;
    });
  }
  const dealerContinues = tenpaiSeats.includes(game.dealer);
  game.result = {
    kind: "draw",
    title: "荒牌流局",
    adjustments:tenpaiSeats.length && tenpaiSeats.length<4 ?
      ["流局聽牌各收 "+3000/tenpaiSeats.length+"，未聽各付 "+3000/(4-tenpaiSeats.length)] : [],
    message: tenpaiSeats.length ? `聽牌：${tenpaiSeats.map((seat) => state.players[seat].name).join("、")}` : "四家皆未聽牌",
    winners: [],
    tenpaiSeats,
    dealerContinues,
  };
  closeHand(state);
}

function finishRon(state: RoomState, winnerSeats: number[], discarder: number) {
  const game = state.game as Game;
  game.abortReason=undefined;
  const tile = game.lastDiscard?.tile as Tile;
  const winners: ResultWinner[] = [];
  const adjustments: string[] = [];
  if (game.declaredSeat === discarder) {
    const declarer = state.players[discarder];
    declarer.score += 1000;
    declarer.riichi = declarer.ippatsu = declarer.doubleRiichi = false;
    declarer.riichiTurn = undefined;
    declarer.discards.at(-1)!.riichi = false;
    game.riichiSticks--;
    adjustments.push(declarer.name + " 宣言牌被榮和，立直不成立，退回 1,000 點");
  }
  if (game.robKan) {
    const actor=state.players[discarder];
    actor.hand=actor.hand.filter(t=>t.id!==tile.id);
    actor.discards.push({tile});
  }
  winnerSeats.forEach((seat) => {
    const player = state.players[seat];
    const score = scoreHand(player, [...player.hand, tile], game, { tsumo: false, explain:true });
    if (!score) throw new GameError("這副牌沒有役，不能榮和");
    const points = ceil100(score.basic * (seat === game.dealer ? 6 : 4));
    const payment = points + game.honba * 300;
    player.score += payment;
    const liable=yakumanLiability(game,player,score.yaku);
    const split=liable!==undefined && liable!==discarder;
    const payments=state.players.map(p=>p.seat===discarder?payment:0);
    if(split){payments[liable]+=points/2;payments[discarder]-=points/2;}
    for(const p of state.players)p.score-=payments[p.seat];
    const note=liable===undefined?"":split?"；"+state.players[liable].name+" 包牌，與放銃家平分役滿，本場由放銃家付":"；放銃家也是包牌家";
    winners.push({ seat, han: score.han, fu: score.fu, points: payment, yaku: score.yaku,
      breakdown:score.breakdown,
      receipt:(seat===game.dealer?"莊家":"閒家")+"榮和 "+points+(game.honba?" ＋ "+game.honba+" 本場 × 300":"")+note,
      payments,
      tile, from: discarder, hand: sortTiles([...player.hand, tile]) });
  });
  if (game.riichiSticks) {
    for (const w of winners) {
      if (!state.players[w.seat].riichi || !game.riichiSticks) continue;
      w.sticks=1000;
      game.riichiSticks--;
    }
    winners[0].sticks=(winners[0].sticks??0)+game.riichiSticks*1000;
    for(const w of winners){
      state.players[w.seat].score+=w.sticks??0;
      w.points+=w.sticks??0;
    }
    game.riichiSticks=0;
  }
  const dealerContinues = winnerSeats.includes(game.dealer);
  game.result = {
    kind: "ron",
    title: winnerSeats.length > 1 ? "多人榮和" : "榮和",
    message: `${winnerSeats.map((seat) => state.players[seat].name).join("、")} 和了 ${state.players[discarder].name} 的牌`,
    winners,
    adjustments,
    ura:winnerSeats.some(i=>state.players[i].riichi) ? game.uraIndicators.slice(0,game.doraIndicators.length) : undefined,
    dealerContinues,
  };
  game.pendingKan=game.declaredSeat=game.claimDeadline=undefined;
  game.robKan=false;
  closeHand(state);
}

function finishTsumo(state: RoomState, seat: number) {
  const game = state.game as Game;
  const winner = state.players[seat];
  const score = scoreHand(winner, winner.hand, game, { tsumo: true, explain:true });
  if (!score) throw new GameError("這副牌沒有役，不能自摸");
  let total = 0;
  const payments=state.players.map(()=>0);
  const sticks=game.riichiSticks*1000;
  const liable=yakumanLiability(game,winner,score.yaku);
  state.players.forEach((player) => {
    if (player.seat === seat) return;
    const multiplier = seat === game.dealer || player.seat === game.dealer ? 2 : 1;
    const payment = ceil100(score.basic * multiplier) + game.honba * 100;
    payments[player.seat]=payment;
    total += payment;
  });
  if(liable!==undefined){
    payments.fill(0);
    payments[liable]=total;
  }
  for(const q of state.players)q.score-=payments[q.seat];
  total += game.riichiSticks * 1000;
  winner.score += total;
  game.riichiSticks = 0;
  game.result = {
    kind: "tsumo",
    title: "自摸",
    message: winner.name+" 自摸，"+(score.fu?score.han+"番 "+score.fu+"符":"役滿"),
    ura:winner.riichi ? game.uraIndicators.slice(0,game.doraIndicators.length) : undefined,
    winners: [{ seat, han: score.han, fu: score.fu, points: total, yaku: score.yaku, payments, sticks,
      breakdown:score.breakdown,
      receipt:liable!==undefined?state.players[liable].name+" 包牌，獨付 "+(total-sticks)+" 點（含本場）":
        (seat===game.dealer?"三家各付 "+ceil100(score.basic*2):
        "莊家付 "+ceil100(score.basic*2)+"，閒家各付 "+ceil100(score.basic))+
        (game.honba?"；每家另付 "+game.honba+" 本場 × 100":""),
      tile: winner.hand.find(t => t.id === game.lastDrawnId), hand: sortTiles(winner.hand) }],
    dealerContinues: seat === game.dealer,
  };
  closeHand(state);
}

function canAdd(state: RoomState, player: Player, type: number) {
  const g = state.game!;
  return g.phase === "discard" && g.current === player.seat && !player.riichi && canKan(state)
    && player.hand.some(t=>t.id===g.lastDrawnId) && player.hand.some(t=>t.type===type)
    && player.melds.some(m=>m.kind==="pon" && m.open && m.tiles[0].type===type);
}

function drawReplacement(s:RoomState, p:Player, name:string) {
  const g=s.game!;
  const next=g.rinshan.pop()!;
  g.wall.pop();
  g.current=p.seat;
  g.phase="discard";
  g.afterKan=true;
  g.firstCycle=false;
  g.robKan=false;
  g.pendingKan=undefined;
  g.claimDeadline=g.lastDiscard=undefined;
  g.claimOptions={};
  g.claimResponses={};
  p.hand=sortTiles([...p.hand,next]);
  if(!p.riichi)p.furitenUntilDraw=false;
  g.lastDrawnId=next.id;
  revealKanDora(g);
  for(const q of s.players)q.ippatsu=false;
  g.message=p.name+" "+name+"，已補摸嶺上牌";
}

function completeQuad(s:RoomState) {
  const g=s.game!, {tile,from}=g.lastDiscard!;
  const p=s.players[from], added=g.pendingKan==="added";
  if(added){
    const group=p.melds.find(m=>m.kind==="pon"&&m.tiles[0].type===tile.type)!;
    group.kind="kan";
    group.tiles.push(tile);
    p.hand=p.hand.filter(t=>t.id!==tile.id);
  } else {
    const tiles=p.hand.filter(t=>t.type===tile.type);
    p.hand=p.hand.filter(t=>t.type!==tile.type);
    p.melds.push({kind:"kan",tiles,from,open:false});
  }
  drawReplacement(s,p,added?"加槓":"暗槓");
}

// Retain the original hand and the pon until the entire robbing window closes.
function offerQuad(s:RoomState,p:Player,kind:"added"|"ankan",type:number){
  const g=s.game!;
  const tile=p.hand.find(t=>t.type===type && t.id===g.lastDrawnId) ?? p.hand.find(t=>t.type===type)!;
  g.pendingKan=kind;
  g.robKan=true;
  g.lastDiscard={tile,from:p.seat};
  g.claimOptions=claimOptionsFor(s,p.seat,tile);
  if(kind==="ankan"){
    for(const q of s.players)if(!isKokushi([...q.hand,tile],q.melds.length))delete g.claimOptions[q.seat];
  }
  if(!Object.keys(g.claimOptions).length)return completeQuad(s);
  for(const opts of Object.values(g.claimOptions))for(const option of opts)option.label="搶槓榮和";
  g.phase="claim";
  g.claimResponses={};
  g.claimDeadline=Date.now()+12000;
  g.message=p.name+(kind==="added"?" 要加槓 ":" 要暗槓 ")+tileText(type);
}

function resolveClaims(state: RoomState) {
  const game = state.game as Game;
  const last = game.lastDiscard as { tile: Tile; from: number };
  const orderedSeats = [1, 2, 3].map((offset) => (last.from + offset) % 4);
  const ronSeats = orderedSeats.filter(seat => game.claimResponses[seat]?.kind==="ron");
  if (ronSeats.length) {
    finishRon(state, ronSeats, last.from);
    return;
  }
  if (game.pendingKan) return completeQuad(state);
  let chosenSeat: number | undefined;
  let chosen: ClaimOption | undefined;
  for (const kind of ["kan", "pon", "chi"] as const) {
    for (const seat of orderedSeats) {
      const response = game.claimResponses[String(seat)];
      if (response?.kind === kind) {
        chosenSeat = seat;
        chosen = response;
        break;
      }
    }
    if (chosen) break;
  }
  if (chosenSeat === undefined || !chosen) {
    nextSeatAfterDiscard(state, last.from);
    return;
  }
  if (chosen.kind === "kan" && !canKan(state)) throw new GameError("牌山或嶺上牌不足，或已達四槓，現在不能槓");
  game.firstCycle = false;
  const player = state.players[chosenSeat];
  game.noSwap = noSwapTypes(player.hand,last.tile,chosen);
  const consumed = player.hand.filter((tile) => chosen?.consumeIds.includes(tile.id));
  player.hand = sortTiles(player.hand.filter((tile) => !chosen?.consumeIds.includes(tile.id)));
  player.melds.push({ kind: chosen.kind as "chi" | "pon" | "kan", tiles: sortTiles([...consumed, last.tile]), from: last.from, open: true });
  const claimedDiscard = state.players[last.from].discards.at(-1);
  if (claimedDiscard) claimedDiscard.called = true;
  state.players.forEach((candidate) => {
    candidate.ippatsu = false;
  });
  game.current = chosenSeat;
  game.lastDiscard = undefined;
  game.claimOptions = {};
  game.claimResponses = {};
  game.claimDeadline = undefined;
  game.lastDrawnId = undefined;
  if (chosen.kind === "kan") {
    drawReplacement(state,player,"大明槓");
  } else {
    game.phase = "discard";
    game.message = `${player.name} ${chosen.kind === "chi" ? "吃" : "碰"}牌，請打出一張`;
  }
}

function allClaimsAnswered(game: Game) {
  return Object.keys(game.claimOptions).every((seat) => Object.prototype.hasOwnProperty.call(game.claimResponses, seat));
}

function recordClaimResponse(state: RoomState, seat: number, response: ClaimOption | null) {
  const game = state.game as Game;
  if (response?.kind !== "ron" && game.claimOptions[String(seat)].some((option) => option.kind === "ron")) {
    state.players[seat].furitenUntilDraw = true;
  }
  game.claimResponses[String(seat)] = response;
}

export function availableForSeat(state: RoomState, seat: number) {
  const game = state.game;
  if (!game) return [] as Array<Record<string, unknown>>;
  if (game.phase === "claim") {
    if (Object.prototype.hasOwnProperty.call(game.claimResponses, String(seat))) return [];
    return (game.claimOptions[String(seat)] ?? []).map((option) => ({ ...option, type: "claim" }));
  }
  if (game.current !== seat) return [];
  const player = state.players[seat];
  if (game.phase === "draw") return [{ type: "draw", label: "摸牌" }];
  if (game.phase !== "discard") return [];
  const tileIds=game.noSwap?.length ? player.hand.filter(t=>!game.noSwap!.includes(t.type)).map(t=>t.id) : undefined;
  const actions: Array<Record<string, unknown>> = [{ type: "discard", label: "打出", tileIds }];
  if(canDeclareNine(game,player))actions.push({type:"nine",label:"九種九牌流局"});
  if (game.lastDrawnId!==undefined && isWinning(player.hand, player.melds) && scoreHand(player, player.hand, game, { tsumo: true })) actions.push({ type: "tsumo", label: "自摸" });
  if (game.wall.length && !player.riichi && player.melds.every((meld) => !meld.open) && player.score >= 1000) {
    const riichiTileIds = player.hand.filter((tile) => isTenpai(player.hand.filter((candidate) => candidate.id !== tile.id), player.melds)).map((tile) => tile.id);
    if (riichiTileIds.length) actions.push({ type: "riichi", label: "立直", tileIds: riichiTileIds });
  }
  const counts = countsFor(player.hand);
  counts.forEach((count, tileType) => {
    if (count && canAdd(state,player,tileType)) actions.push({type:"added",label:"加槓 "+tileText(tileType),tileType});
    if (count === 4 && canAnkan(state, player, tileType)) actions.push({ type: "ankan", label: "暗槓", tileType });
  });
  return actions;
}

export function applyAction(state: RoomState, token: string, action: ClientAction) {
  const player = state.players.find((candidate) => candidate.token === token);
  if (!player) throw new GameError("找不到你的座位，請重新加入房間", 403);
  if (action.type === "start") {
    if (state.status !== "lobby") throw new GameError("牌局已經開始");
    if (player.seat !== state.hostSeat) throw new GameError("只有房主可以開始");
    if (state.players.length !== 4) throw new GameError("需要四位玩家到齊");
    return startRound(state, 0, 0, 0, 0);
  }
  const game = state.game;
  if (!game) throw new GameError("牌局尚未開始");
  if (action.type === "tick") {
    if (game.phase === "claim" && game.claimDeadline && Date.now() >= game.claimDeadline) {
      Object.keys(game.claimOptions).forEach((seat) => {
        if (!Object.prototype.hasOwnProperty.call(game.claimResponses, seat)) recordClaimResponse(state, Number(seat), null);
      });
      resolveClaims(state);
    }
    return state;
  }
  if (action.type === "next-round") {
    if (game.phase !== "round-end") throw new GameError("本局尚未結束");
    if (player.seat !== state.hostSeat) throw new GameError("只有房主可以開始下一局");
    const dealerContinues = Boolean(game.result?.dealerContinues);
    const nextRound = dealerContinues ? game.round : game.round + 1;
    const nextDealer = dealerContinues ? game.dealer : (game.dealer + 1) % 4;
    const nextHonba = dealerContinues || game.result?.kind==="draw" ? game.honba + 1 : 0;
    if (nextRound >= 4) {
      // Legacy saved rooms can still have a separate final confirmation.
      closeHand(state);
      return state;
    }
    return startRound(state, nextRound, nextDealer, nextHonba, game.riichiSticks);
  }
  if (action.type === "rematch") {
    if (state.status !== "game-end" || game.phase !== "game-end") throw new GameError("东风战尚未结束");
    if (player.seat !== state.hostSeat) throw new GameError("只有房主可以原房再开一场");
    state.players.forEach((candidate) => {
      candidate.score = 25000;
    });
    return startRound(state, 0, 0, 0, 0);
  }
  if (game.phase === "claim") {
    const options = game.claimOptions[String(player.seat)] ?? [];
    if (!options.length) throw new GameError("你目前沒有可鳴的牌");
    if (Object.prototype.hasOwnProperty.call(game.claimResponses, String(player.seat))) throw new GameError("你已經回應過了");
    if (action.type === "pass") {
      recordClaimResponse(state, player.seat, null);
    } else if (action.type === "claim") {
      const selected = options.find((option) => option.kind === action.kind && (action.consumeIds?.length ? option.consumeIds.every((id) => action.consumeIds?.includes(id)) : true));
      if (!selected) throw new GameError("這個鳴牌選項已失效");
      if (selected.kind === "kan" && !canKan(state)) throw new GameError("牌山或嶺上牌不足，或已達四槓，現在不能槓");
      recordClaimResponse(state, player.seat, selected);
    } else throw new GameError("請先處理鳴牌選項");
    if (allClaimsAnswered(game)) resolveClaims(state);
    return state;
  }
  if (game.current !== player.seat) throw new GameError("現在不是你的回合");
  if (action.type==="nine"){
    if(!canDeclareNine(game,player))throw new GameError("須在未鳴牌的首巡摸牌後，持九種以上么九牌");
    abortHand(state,"九種九牌",player.seat);
    return state;
  }
  if (action.type === "draw") {
    if (game.phase !== "draw") throw new GameError("現在不能摸牌");
    game.afterKan=false;
    if (!game.wall.length) {
      finishDraw(state);
      return state;
    }
    const tile = game.wall.shift() as Tile;
    player.hand = sortTiles([...player.hand, tile]);
    if (!player.riichi) player.furitenUntilDraw = false;
    game.lastDrawnId = tile.id;
    game.phase = "discard";
    game.message = `${player.name} 摸了一張牌`;
    return state;
  }
  if (action.type === "tsumo") {
    if (game.phase !== "discard" || !isWinning(player.hand, player.melds)) throw new GameError("目前不能自摸");
    finishTsumo(state, player.seat);
    return state;
  }
  if (action.type === "ankan" || action.type === "added") {
    if (action.type === "ankan" ? !canAnkan(state, player, action.tileType) : !canAdd(state,player,action.tileType))
      throw new GameError("目前不能槓：需要摸牌後、保留立直聽牌與拆法，且牌山仍可補牌");
    offerQuad(state,player,action.type,action.tileType);
    return state;
  }
  if (action.type === "discard") {
    if (game.phase !== "discard") throw new GameError("現在不能打牌");
    const tile = player.hand.find((candidate) => candidate.id === action.tileId);
    if (!tile) throw new GameError("找不到這張手牌");
    if (game.noSwap?.includes(tile.type)) throw new GameError("禁止食替，請打出其他牌");
    if (player.riichi && tile.id !== game.lastDrawnId) throw new GameError("立直後只能摸切");
    if (action.riichi) {
      if (!game.wall.length || player.riichi || !player.melds.every((meld) => !meld.open) || player.score < 1000) throw new GameError("目前不能立直");
      const after = player.hand.filter((candidate) => candidate.id !== tile.id);
      if (!isTenpai(after, player.melds)) throw new GameError("打出這張牌後沒有聽牌");
      player.score -= 1000;
      player.doubleRiichi = !!game.firstCycle && !player.discards.length;
      player.riichi = true;
      player.ippatsu = true;
      player.riichiTurn = game.turn;
      game.riichiSticks += 1;
    } else if (player.riichi && player.riichiTurn !== undefined && game.turn > player.riichiTurn) {
      player.ippatsu = false;
    }
    player.hand = player.hand.filter((candidate) => candidate.id !== tile.id);
    game.declaredSeat = action.riichi ? player.seat : undefined;
    game.noSwap = undefined;
    player.discards.push({ tile, riichi: Boolean(action.riichi) });
    game.turn += 1;
    const afterKan=!!game.afterKan;
    game.afterKan=false;
    game.lastDrawnId = undefined;
    game.lastDiscard = { tile, from: player.seat };
    game.abortReason=abortOnDiscard(state,afterKan);
    game.claimOptions = claimOptionsFor(state, player.seat, tile);
    game.claimResponses = {};
    if (Object.keys(game.claimOptions).length) {
      game.phase = "claim";
      game.claimDeadline = Date.now() + 12000;
      game.message = `${player.name} 打出一張牌，等待鳴牌`;
    } else {
      nextSeatAfterDiscard(state, player.seat);
    }
    return state;
  }
  throw new GameError("不支援這個操作");
}

export function publicView(state: RoomState, token?: string) {
  const viewer = state.players.find((player) => player.token === token);
  const game = state.game;
  return {
    code: state.code,
    status: state.status,
    hostSeat: state.hostSeat,
    viewerSeat: viewer?.seat ?? null,
    players: state.players.map((player) => ({
      seat: player.seat,
      name: player.name,
      score: player.score,
      hand: player.seat === viewer?.seat ? sortTiles(player.hand) : undefined,
      handCount: player.hand.length,
      melds: player.melds,
      discards: player.discards,
      riichi: player.riichi,
      wind: game ? WINDS[(player.seat - game.dealer + 4) % 4] : WINDS[player.seat],
    })),
    game: game
      ? {
          round: game.round,
          dealer: game.dealer,
          honba: game.honba,
          riichiSticks: game.riichiSticks,
          current: game.current,
          phase: game.phase,
          wallCount: game.wall.length,
          doraIndicators: game.doraIndicators,
          lastDiscard: game.lastDiscard,
          claimDeadline: game.claimDeadline,
          message: game.message,
          result: game.result,
        }
      : undefined,
    availableActions: viewer ? availableForSeat(state, viewer.seat) : [],
  };
}
