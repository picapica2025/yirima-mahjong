import type { Pattern } from "./patterns.ts";
import type { Game, Player } from "./riichi.ts";

type Mode = "hk" | "guangdong" | "taiwan" | "singapore";
type Score = { han: number; yaku: string[]; breakdown?:string[] };
type Add = (name: string, value: number) => void;

const HK_BASE = [0, 0, 0, 8, 16, 24, 32, 48, 64, 96, 128];
const WINDS = ["東", "南", "西", "北"];
const FLOWERS = ["春", "夏", "秋", "冬", "梅", "蘭", "菊", "竹"];
const ANIMALS = ["貓", "鼠", "雞", "蜈蚣"];

function fixed(name: string, han: number): Score {
  return { han, yaku: [name] };
}

// 花色按牌上的座位號碼計。整組的兩番／台已包含其中一張正花。
function flowerPoints(mode: Mode, flowers: number[], seat: number, add: Add) {
  if (mode === "guangdong") return;
  if (mode === "hk" && !flowers.length) add("無花", 1);
  for (const start of [34, 38]) {
    if ([0, 1, 2, 3].every((index) => flowers.includes(start + index))) {
      add((mode === "taiwan" ? "花槓 " : "一台花 ") + (start === 34 ? "四季" : "四君子"), 2);
    } else if (flowers.includes(start + seat)) {
      add("正花 " + FLOWERS[start + seat - 34], 1);
    }
  }
  if (mode !== "singapore") return;
  const animals = flowers.filter((type) => type >= 42 && type <= 45);
  if (animals.length === 4) add("四獸齊", 5);
  else for (const type of animals) add("動物 " + ANIMALS[type - 42], 1);
}

function handFacts(shape: Pattern) {
  const { types, triplets, sequences, pair } = shape;
  const suits = new Set(types.filter((type) => type < 27).map((type) => Math.floor(type / 9)));
  const honors = types.some((type) => type >= 27);
  const dragons = triplets.filter((type) => type >= 31);
  const winds = triplets.filter((type) => type >= 27 && type < 31);
  const pure = suits.size === 1 && !honors;
  const terminalOnly = types.every((type) => type >= 27 || type % 9 === 0 || type % 9 === 8);
  return {
    pure, honors, dragons, winds,
    mixed: suits.size === 1 && honors,
    allHonors: suits.size === 0,
    allTerminals: terminalOnly && !honors,
    mixedTerminals: terminalOnly && honors && suits.size > 0,
    allSequences: triplets.length === 0,
    allTriplets: sequences.length === 0,
    littleDragons: dragons.length === 2 && pair >= 31,
    littleWinds: winds.length === 3 && pair >= 27 && pair < 31,
  };
}

// 廣東「三番滿、六番爆」的大牌獨立定價，先取最高的一項。
function guangdongLarge(hand: ReturnType<typeof handFacts>) {
  if (hand.winds.length === 4) return fixed("大四喜", 6);
  if (hand.dragons.length === 3) return fixed("大三元", 6);
  if (hand.allHonors) return fixed("字一色", 6);
  if (hand.allTerminals) return fixed("清么九", 6);
  if (hand.littleWinds) return fixed("小四喜", 5);
  if (hand.littleDragons) return fixed("小三元", 5);
  if (hand.mixedTerminals) return fixed("混么九", 5);
  if (hand.pure && hand.allTriplets) return fixed("清碰", 5);
  if (hand.pure) return fixed("清一色", 4);
  return null;
}

function taiwanPoints(shape: Pattern, player: Player, tsumo: boolean, add: Add) {
  const closed = player.melds.every((meld) => !meld.open);
  if (closed && tsumo) add("門清一摸三", 3);
  else if (closed) add("門清", 1);
  else if (tsumo) add("自摸", 1);

  const exposed = player.melds.filter((meld) => meld.open).length;
  if (exposed === 5 && !tsumo) add("全求人", 2);
  else if (!shape.multiWait) add("獨聽", 1);

  const concealed = shape.concealedTriplets.length;
  if (concealed === 5) add("五暗刻", 8);
  else if (concealed === 4) add("四暗刻", 5);
  else if (concealed === 3) add("三暗刻", 2);
}

function nineGates(types: number[]) {
  const counts = Array<number>(9).fill(0);
  for (const type of types) counts[type % 9]++;
  return counts[0] >= 3 && counts[8] >= 3 && counts.every((count) => count > 0);
}

export function coastalScore(
  mode: Mode, shape: Pattern, player: Player, game: Game, tsumo: boolean, explain=false,
): Score | null {
  const hk = mode === "hk";
  const gd = mode === "guangdong";
  const tw = mode === "taiwan";
  const sg = mode === "singapore";
  const limit = hk ? 10 : gd ? 6 : sg ? 5 : Infinity;
  if (shape.special === "orphans" && !tw) return fixed("十三么", limit);
  if (shape.special !== "normal" || shape.sequences.length + shape.triplets.length !== (tw ? 5 : 4)) return null;

  const hand = handFacts(shape);
  if (!tw && hand.pure && !player.melds.length && nineGates(shape.types)) return fixed("九子連環", limit);
  if (gd) {
    const large = guangdongLarge(hand);
    if (large) return large;
  }
  if (hk || sg) {
    if (hand.winds.length === 4) return fixed("大四喜", limit);
    if (hk && hand.littleWinds) return fixed("小四喜", limit);
    if (sg && hand.dragons.length === 3) return fixed("大三元", limit);
    if (hand.allHonors) return fixed("字一色", limit);
    if (hand.allTerminals) return fixed("清么九", limit);
    if (hk && hand.mixedTerminals) return fixed("花么九", limit);
    if (hk && shape.kans.length === 4) return fixed("十八羅漢", limit);
    if (shape.concealedTriplets.length === 4 && (hk ? !shape.kans.length : tsumo)) {
      return fixed(hk ? "坎坎糊" : "四暗刻", limit);
    }
  }

  const seat = (player.seat - game.dealer + 4) % 4;
  const round = Math.floor(game.round / 4) % 4;
  const flowers = (player.flowers ?? []).map((tile) => tile.type);
  const yaku: string[] = [];
  const items:string[]=[];
  let han = 0;
  const add: Add = (name, value) => {
    yaku.push(name);
    if(explain)items.push(name+" "+value);
    han += value;
  };

  flowerPoints(mode, flowers, seat, add);
  if (hand.allHonors) add("字一色", 16);
  else if (hand.pure) add("清一色", hk ? 7 : tw ? 8 : 4);
  else if (hand.mixed) add("混一色", hk ? 3 : tw ? 4 : 2);

  if (hand.allTriplets && !hand.allHonors) {
    add(hk ? "對對糊" : "碰碰胡", hk ? 3 : tw ? 4 : 2);
    if (sg && hand.mixedTerminals) add("混么九", 2);
  }
  if (hand.allSequences) {
    if (hk || gd) add(hk ? "平糊" : "平胡", 1);
    if (tw && !hand.honors && !flowers.length && shape.twoSided && shape.multiWait && !tsumo) add("平胡", 2);
    const valuePair = shape.pair >= 31 || shape.pair === 27 + seat || shape.pair === 27 + round;
    if (sg && !valuePair && (shape.multiWait || tsumo)) {
      if (flowers.length) add("臭平胡", 1);
      else add("平胡", 4);
    }
  }

  // 三元的整項已包含所有箭刻；台灣大四喜也包含相應風刻。
  if (hand.dragons.length === 3) add("大三元", 8);
  else if (hand.littleDragons) add("小三元", hk ? 5 : tw ? 4 : 3);
  else for (const type of hand.dragons) add(["白板", "發財", "紅中"][type - 31], 1);
  if (hand.winds.length === 4) add("大四喜", 16);
  else {
    if (hand.littleWinds) add("小四喜", tw ? 8 : 2);
    if (hand.winds.includes(27 + seat)) add("門風 " + WINDS[seat], 1);
    if (hand.winds.includes(27 + round)) add("圈風 " + WINDS[round], 1);
  }

  if (tw) taiwanPoints(shape, player, tsumo, add);
  if (hk && tsumo) add("自摸", 1);
  const last = game.wall.length <= (tw ? 16 : 0);
  if (tsumo && game.afterFlower) {
    if (sg || tw) add("補花胡", 1);
  } else if (tsumo && game.afterKan) {
    add("槓上開花", gd ? 3 : 1);
  } else if (!tsumo && game.robKan) {
    add("搶槓", gd ? 3 : 1);
  } else if (last && tsumo) {
    add("海底撈月", gd ? 3 : 1);
  } else if (last && tw) {
    add("河底撈魚", 1);
  }

  if ((hk && han < 3) || (sg && han < 1)) return null;
  if (!han) return fixed(tw ? "屁胡" : "雞胡", 0);
  const result:Score={han: Math.min(han, gd ? 3 : limit), yaku};
  if(explain){
    const unit=tw || sg?" 台":" 番";
    result.breakdown=[items.join(" ＋ ")+" ＝ "+han+unit+
      (result.han<han?"，封頂計 "+result.han+unit:"")];
  }
  return result;
}

export function coastalPayment(
  mode: Mode, han: number, winner: number, payer: number, from: number | undefined, game: Game,
): number {
  if (payer === winner || (from !== undefined && payer !== from && mode !== "singapore")) return 0;
  switch (mode) {
    case "hk":
      return HK_BASE[Math.min(han, 10)] * (from === undefined ? 1 : 2);
    case "guangdong":
      return 2 ** Math.min(han, 6);
    case "taiwan": {
      // 連莊只影響莊家有參與的這一筆，不是整手牌的台數。
      const extra = game.dealer === winner || game.dealer === payer ? 1 + 2 * game.honba : 0;
      return 30 + 10 * (han + extra);
    }
    case "singapore":
      if (han < 1) return 0;
      return 2 ** (Math.min(han, 5) - 1) * (from === undefined || payer === from ? 2 : 1);
  }
}
