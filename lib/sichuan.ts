import type { Pattern } from "./patterns.ts";
import type { Game, Player, RoomState, Tile } from "./riichi.ts";
import { recordKong, refundKongs } from "./settlement.ts";

const CAP = 4;
const suit = (type: number) => Math.floor(type / 9);
const terminal = (type: number) => type % 9 === 0 || type % 9 === 8;

export function sichuanPayment(han: number, tsumo: boolean): number {
  // 自摸加底，並非加番；封頂後自摸仍多收一分。
  return 2 ** Math.min(han, CAP) + (tsumo ? 1 : 0);
}

export function sichuanScore(
  shape: Pattern, player: Player, game: Game, tsumo: boolean, theoretical = false, explain=false,
): { han: number; yaku: string[]; breakdown?:string[] } | null {
  if (shape.special !== "normal" && shape.special !== "pairs") return null;
  if (player.missingSuit === undefined || ![0, 1, 2].includes(player.missingSuit)) return null;
  if (player.melds.some((meld) => meld.kind === "chi")) return null;
  if (shape.special === "pairs" && player.melds.length) return null;

  const counts = Array<number>(27).fill(0);
  for (const type of shape.types) {
    if (!Number.isInteger(type) || type < 0 || type >= 27 || suit(type) === player.missingSuit) return null;
    counts[type]++;
    if (counts[type] > 4) return null;
  }

  let han = 0;
  const yaku: string[] = [];
  const items:string[]=[];
  function add(name: string, value = 1) {
    yaku.push(name);
    if(explain && (value || name==="平胡"))items.push(name+" "+value);
    han += value;
  }
  if (shape.special === "pairs") {
    add("七對", 2);
  } else {
    if (!shape.sequences.length) {
      if (player.melds.length === 4) add("金鉤釣", 2);
      else add("對對胡");
    }
    if (terminal(shape.pair) && shape.triplets.every(terminal) && shape.kans.every(terminal)
      && shape.sequences.every((start) => start % 9 === 0 || start % 9 === 6)) {
      add("帶么九", 2);
    }
  }
  if (shape.types.every((type) => suit(type) === suit(shape.types[0]))) add("清一色", 2);
  if (shape.types.every(t=>[1,4,7].includes(t%9))) add(shape.special==="pairs"?"將七對":"將對",2);
  const roots = counts.filter((count) => count === 4).length;
  if (roots) add(roots === 1 ? "根" : `根 × ${roots}`, roots);
  if (!han) add("平胡", 0);

  // 查叫只算牌型，不能因牆已摸完而把每一種假設胡張都算成海底。
  if (!theoretical) {
    if (game.robKan && !tsumo) add("搶槓胡");
    else if (game.afterKan) add(tsumo ? "槓上開花" : "槓上炮");
    if (!game.wall.length) add(tsumo ? "海底撈月" : "海底炮");
    if (tsumo) add("自摸加底", 0);
  }
  if(han>CAP)yaku.push("四番封頂");
  return {han:Math.min(han,CAP),yaku,...(explain?{breakdown:[items.join(" ＋ ")+" ＝ "+han+" 番"+
    (han>CAP?"，封頂計 "+CAP+" 番":"")]}:{})};
}

function activePlayers(state: RoomState) {
  if (state.rules?.id === "river") return state.players;
  if (state.rules?.id === "battle") return state.players.filter((player) => !player.wins);
  return [];
}

function collect(game: Game, recipient: Player, payers: Player[], amount: number, reason: string) {
  if (!payers.length) return;
  for (const payer of payers) payer.score -= amount;
  const total = amount * payers.length;
  recipient.score += total;
  (game.adjustments ??= []).push(
    `${reason}：${payers.map((payer) => payer.name).join("、")} → ${recipient.name} +${total}`,
  );
}

export function settleKong(
  state: RoomState, seat: number, kind: "open" | "closed" | "added", from?: number,
): void {
  const players = activePlayers(state);
  const owner = players.find((player) => player.seat === seat);
  if (!state.game || !owner) return;
  const payers = players.filter((player) => player !== owner && (kind !== "open" || player.seat === from));
  const label = { open: "直槓", closed: "暗槓", added: "補槓" }[kind];
  collect(state.game, owner, payers, kind === "added" ? 1 : 2, label);
  recordKong(state.game,seat,state.players.map(p=>payers.includes(p)?kind==="added"?1:2:0));
}

export function settleWall(
  state: RoomState, probe: (player: Player, tile: Tile) => number | null,
): void {
  const game = state.game;
  const players = activePlayers(state);
  if (!game || players.length < 2) return;
  const pigs: Player[] = [];
  const waiting: { player: Player; amount: number }[] = [];
  const notWaiting: Player[] = [];
  for (const player of players) {
    const owned = [...player.hand, ...player.melds.flatMap((meld) => meld.tiles)];
    if (owned.some((tile) => suit(tile.type) === player.missingSuit)) {
      pigs.push(player);
      continue;
    }
    // 只看本家牌型，不扣牌河、別家手牌或以往的胡張。不可假設第五張同牌。
    const counts = Array<number>(27).fill(0);
    for (const tile of owned) counts[tile.type]++;
    let best = 0;
    for (let type = 0; type < 27; type++) {
      if (suit(type) === player.missingSuit || counts[type] === 4) continue;
      best = Math.max(best, probe(player, { id: -1000 - type, type }) ?? 0);
    }
    if (best) waiting.push({ player, amount: best });
    else if (!player.wins) notWaiting.push(player);
  }

  // 退稅只回滾本人仍留存的槓款，呼叫轉移過的那筆不重退。
  for(const p of [...pigs,...notWaiting])refundKongs(state,p.seat,"無叫退稅");
  for (const player of players) {
    if (!pigs.includes(player)) collect(game, player, pigs, sichuanPayment(CAP, false), "查花豬");
  }
  for (const { player, amount } of waiting) collect(game, player, notWaiting, amount, "查大叫");
}
