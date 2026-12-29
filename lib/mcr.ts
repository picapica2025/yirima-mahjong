import type { Pattern } from "./patterns.ts";
import type { Game, Player, Tile } from "./riichi.ts";

// 國標友局，依世界麻將組織《麻將競賽規則》3.8、3.9。
// https://www.mindmahjong.com/adobe/MCR2021.pdf
// 特殊和型由 patterns.ts 拆解，和絕張只計和牌前已明示的牌。
type Fan = [name: string, points: number];
const suit = (t: number) => Math.floor(t / 9);
const rank = (t: number) => t % 9 + 1;
const edge = (t: number) => t >= 27 || rank(t) === 1 || rank(t) === 9;
const wind = (t: number) => t >= 27 && t < 31;
const dragon = (t: number) => t >= 31 && t < 34;
const green = new Set([19, 20, 21, 23, 25, 32]);
const reversible = new Set([9, 10, 11, 12, 13, 16, 17, 19, 21, 22, 23, 25, 26, 31]);
const total = (fans: Fan[]) => fans.reduce((sum, [, points]) => sum + points, 0);

function pairFan(a: number, b: number, chow: boolean): Fan | null {
  if (!chow) return rank(a) === rank(b) ? ["雙同刻", 2] : null;
  if (a === b) return ["一般高", 1];
  if (rank(a) === rank(b)) return ["喜相逢", 1];
  if (suit(a) !== suit(b)) return null;
  if (Math.abs(a - b) === 3) return ["連六", 1];
  if (Math.abs(a - b) === 6) return ["老少副", 1];
  return null;
}

function largeFan(groups: number[], chow: boolean): Fan | null {
  const colors = new Set(groups.map(suit)).size;
  const ranks = groups.map(rank).sort((a, b) => a - b);
  const step = (n: number) => ranks.every((r, i) => r === ranks[0] + i * n);
  if (groups.length === 4 && colors === 1) {
    if (chow && step(0)) return ["一色四同順", 48];
    if (chow && (step(1) || step(2))) return ["一色四步高", 32];
    if (!chow && step(1)) return ["一色四節高", 48];
  }
  if (groups.length !== 3) return null;
  if (colors === 1) {
    if (chow && step(0)) return ["一色三同順", 24];
    if (chow && (step(1) || step(2))) return ["一色三步高", 16];
    if (chow && step(3)) return ["清龍", 16];
    if (!chow && step(1)) return ["一色三節高", 24];
  }
  if (colors === 3) {
    if (step(0)) return chow ? ["三色三同順", 8] : ["三同刻", 16];
    if (step(1)) return chow ? ["三色三步高", 6] : ["三色三節高", 8];
    if (chow && step(3)) return ["花龍", 8];
  }
  return null;
}

// 不拆移：三副組合確定後，餘下一副僅能套算一次。兩副的小番
// 不得以同一組牌重算同種番；四副牌至多有三項相互關聯的小番。
function groupFans(groups: number[], chow: boolean): Fan[] {
  const main = largeFan(groups, chow);
  if (main) return [main];
  let best: Fan[] = [];
  if (groups.length === 4) {
    groups.forEach((extra, i) => {
      const three = groups.filter((_, j) => j !== i);
      const triple = largeFan(three, chow);
      if (!triple) return;
      const bonus = three.map(t => pairFan(t, extra, chow)).find(Boolean);
      const choice = bonus ? [triple, bonus] : [triple];
      if (total(choice) > total(best)) best = choice;
    });
    if (best.length) return best;
  }
  const used = groups.map(() => new Set<string>());
  for (let i = 0; i < groups.length; i++) {
    for (let j = i + 1; j < groups.length; j++) {
      const fan = pairFan(groups[i], groups[j], chow);
      if (!fan || used[i].has(fan[0]) || used[j].has(fan[0])) continue;
      used[i].add(fan[0]);
      used[j].add(fan[0]);
      best.push(fan);
      if (best.length === groups.length - 1) return best;
    }
  }
  return best;
}

export function mcrScore(shape: Pattern, player: Player, game: Game, tsumo: boolean,
  winningTile: Tile): { han: number; yaku: string[] } | null {
  const { types, pair, sequences, triplets, kans, special } = shape;
  if (special === "four-red" || !types.length || types.some(t => t < 0 || t >= 34)) return null;
  const fans: Fan[] = [];
  const add = (name: string, points: number, count = 1) => {
    if (count > 0) fans.push([count === 1 ? name : name + "×" + count, points * count]);
  };
  const normal = special === "normal";
  const disconnected = special === "seven-knitted" || special === "unconnected";
  const knitted = special === "knitted";
  const open = player.melds.filter(m => m.open);
  const closed = !open.length;
  const numeric = types.filter(t => t < 27);
  const suits = new Set(numeric.map(suit)).size;
  const noHonors = numeric.length === types.length;
  const pure = suits === 1 && noHonors;
  const counts = Array<number>(34).fill(0);
  for (const t of types) counts[t]++;
  const win = winningTile.type;
  const gates = pure && normal && !player.melds.length && counts.every((n, t) =>
    suit(t) !== suit(win) || n - Number(t === win) === (edge(t) ? 3 : 1));
  const linked = special === "pairs" && pure && Math.max(...types) - Math.min(...types) === 6
    && types.every(t => counts[t] === 2);
  const winds = triplets.filter(wind).length;
  const arrows = triplets.filter(dragon).length;
  const concealed = shape.concealedTriplets.length;
  const hiddenKans = player.melds.filter(m => m.kind === "kan" && !m.open).length;
  const allOpen = !tsumo && open.length === 4;
  // This table allows tile-composition fans on seven pairs, including
  // seven different honor pairs. Thirteen orphans never scores them twice.
  const allEdges = (normal || special === "pairs") && types.every(edge);
  const allEven = normal && noHonors && numeric.every(t => rank(t) % 2 === 0);
  const allFive = normal && noHonors && rank(pair) === 5 && triplets.every(t => rank(t) === 5)
    && sequences.every(t => rank(t) >= 3 && rank(t) <= 5);
  const twoDragons = sequences.length === 4 && pair < 27 && rank(pair) === 5
    && sequences.filter(t => rank(t) === 1).length === 2
    && sequences.filter(t => rank(t) === 7).length === 2;
  const pureDragons = twoDragons && pure;
  const mixedDragons = twoDragons && suits === 3 && !sequences.some(t => suit(t) === suit(pair))
    && new Set(sequences).size === 4;
  const sameChows = sequences.length === 4 && new Set(sequences).size === 1;
  if (special === "orphans") add("十三幺", 88);
  if (special === "seven-knitted") add("七星不靠",24);
  if (special === "unconnected") add("全不靠",12);
  if (shape.fullKnitted) add("組合龍",12);
  if (special === "pairs") add(linked ? "連七對" : "七對", linked ? 88 : 24);
  if (gates) add("九蓮寶燈", 88);
  if (types.every(t => green.has(t))) add("綠一色", 88);
  if (winds === 4) add("大四喜", 88);
  else if (winds === 3) add(wind(pair) ? "小四喜" : "三風刻", wind(pair) ? 64 : 12);
  if (arrows === 3) add("大三元", 88);
  else if (arrows === 2) add(dragon(pair) ? "小三元" : "雙箭刻", dragon(pair) ? 64 : 6);
  else if (arrows === 1) add("箭刻", 2);

  if (pureDragons) add("一色雙龍會", 64);
  else if (mixedDragons) add("三色雙龍會", 16);
  else fans.push(...groupFans(sequences, true));
  const pungFans = groupFans(triplets.filter(t => t < 27), false);
  fans.push(...pungFans);
  if (concealed === 4) add("四暗刻", 64);
  else if (concealed === 3) add("三暗刻", 16);
  else if (concealed === 2 && hiddenKans !== 2) add("雙暗刻", 2);
  if (kans.length >= 3) {
    add(kans.length === 4 ? "四槓" : "三槓", kans.length === 4 ? 88 : 32);
    add("暗槓", 2, hiddenKans);
  } else if (kans.length === 2) {
    if (hiddenKans === 2) add("雙暗槓", 8);
    else if (hiddenKans === 1) add("明暗槓", 6);
    else add("雙明槓", 4);
  } else if (kans.length === 1) add(hiddenKans ? "暗槓" : "明槓", hiddenKans ? 2 : 1);
  if (!sameChows) add("四歸一", 2, counts.filter((n, t) => n === 4 && !kans.includes(t)).length);

  if (allEdges) {
    if (!numeric.length) add("字一色", 64);
    else if (noHonors) add("清幺九", 64);
    else add("混幺九", 32);
  } else if (normal && edge(pair) && triplets.every(edge)
    && sequences.every(t => rank(t) === 1 || rank(t) === 7)) add("全帶幺", 4);
  if (allEven) add("全雙刻", 24);
  if (allFive) add("全帶五", 16);
  if (triplets.length === 4 && !allEdges && !allEven && winds !== 4 && concealed !== 4
    && kans.length !== 4 && !pungFans.some(([name]) => name === "一色四節高")) add("碰碰和", 6);
  const roundWind = 27 + Math.floor(game.round / 4) % 4;
  const seatWind = 27 + (player.seat - game.dealer + 4) % 4;
  if (winds < 4) {
    if (triplets.includes(roundWind)) add("圈風刻", 2);
    if (triplets.includes(seatWind)) add("門風刻", 2);
  }
  if (!allEdges && !gates) {
    add("幺九刻", 1, triplets.filter(t => edge(t) && !dragon(t)
      && (!wind(t) || (winds < 3 && t !== roundWind && t !== seatWind))).length);
  }
  const upsideDown = types.every(t => reversible.has(t));
  if (upsideDown) add("推不倒", 8);
  if (pure && !pureDragons && !linked && !gates) add("清一色", 24);
  if (suits === 1 && !noHonors) add("混一色", 6);
  if (suits === 2 && !upsideDown) add("缺一門", 1);
  if (suits === 3 && types.some(wind) && types.some(dragon) && special !== "orphans" && !disconnected) add("五門齊", 6);
  if (noHonors) {
    const min = Math.min(...numeric.map(rank));
    const max = Math.max(...numeric.map(rank));
    const middle = min >= 4 && max <= 6;
    if (min >= 7) add("全大", 24);
    else if (max <= 3) add("全小", 24);
    else if (middle) add("全中", 24);
    else if (min > 5) add("大於五", 12);
    else if (max < 5) add("小於五", 12);
    if ((sequences.length === 4 && !pureDragons && !mixedDragons) || (knitted && sequences.length===1)) add("平和", 2);
    const simple = min > 1 && max < 9;
    if (simple && !middle && !allFive && !allEven) add("斷幺", 2);
    if (!simple && !pure && !allEdges && sequences.length < 4 && !(knitted && sequences.length) && min <= 5 && max >= 5) add("無字", 1);
  }

  // 僅能單聽才計聽張，並先排除固定的明順。
  if ((normal || knitted) && !shape.multiWait && !shape.twoSided && !allOpen && kans.length !== 4) {
    const concealedChows = [...sequences];
    for (const meld of open) {
      if (meld.kind !== "chi") continue;
      const index = concealedChows.indexOf(Math.min(...meld.tiles.map(t => t.type)));
      if (index >= 0) concealedChows.splice(index, 1);
    }
    if (pair === win) add("單調將", 1);
    else if (concealedChows.includes(win - 1)) add("坎張", 1);
    else if (concealedChows.some(t => (rank(t) === 1 && t + 2 === win) ||
      (rank(t) === 7 && t === win))) add("邊張", 1);
  }
  const last = game.wall.length === 0;
  if (last) add(tsumo ? "妙手回春" : "海底撈月", 8);
  if (tsumo && game.afterKan) add("槓上開花", 8);
  if (!tsumo && game.robKan) add("搶槓和", 8);
  if (game.visibleCounts?.[win]===3 && !game.robKan) add("和絕張",4);
  if (allOpen) add("全求人", 6);
  if (closed && tsumo) add("不求人", 4);
  else if (closed && (normal || knitted) && !gates && concealed !== 4) add("門前清", 2);
  else if (tsumo && !last && !game.afterKan) add("自摸", 1);

  // 無番和恰好要求零分。花牌只在通過起和門檻後加入結算。
  if (!fans.length) add("無番和", 8);
  if (total(fans) < 8) return null;
  add("花牌", 1, player.flowers?.length ?? 0);
  fans.sort((a, b) => b[1] - a[1]);
  return { han: total(fans), yaku: fans.map(([name, points]) => name + " " + points + "分") };
}
