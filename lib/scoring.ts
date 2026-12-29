import { coastalPayment, coastalScore } from "./coastal.ts";
import { sichuanPayment, sichuanScore } from "./sichuan.ts";
import { mcrScore } from "./mcr.ts";
import { zungJungScore, responsibleSeat } from "./zungjung.ts";
import { americanScore } from "./american.ts";
import { classicalScore, filipinoScore } from "./world.ts";
import { explosivePair, patterns, type Pattern } from "./patterns.ts";
import type { Game, Player, Tile } from "./riichi.ts";
import type { Rules } from "./variants.ts";

type Score = { han: number; yaku: string[] };

function score(r: Rules, p: Player, g: Game, s: Pattern, win: Tile, tsumo: boolean, theoretical: boolean): Score | null {
  switch (r.id) {
    case "hk": case "taiwan": case "singapore": case "guangdong":
      return coastalScore(r.id, s, p, g, tsumo);
    case "battle": case "river": return sichuanScore(s, p, g, tsumo, theoretical);
    case "mcr": return mcrScore(s, p, g, tsumo, win);
    case "zungjung": return zungJungScore(s,p,g,win,tsumo);
    case "vintage": return classicalScore(s,p,g,win,tsumo);
    case "filipino": return filipinoScore(s,p,g,tsumo);
  }
  let han = 0;
  const yaku: string[] = [];
  const add = (name: string, count = 1) => { han += count; yaku.push(name + " " + count + "番"); };
  const natural = s.types.filter(t => t !== r.joker);
  const suits = new Set(natural.filter(t => t < 27).map(t => Math.floor(t / 9)));
  const honors = natural.some(t => t >= 27);
  const pure = suits.size === 1 && !honors;
  const pung = s.special === "normal" && !s.sequences.length;
  const pairs = s.special === "pairs";
  switch (r.id) {
    case "shanghai": {
      if(!p.knocked || p.missed || s.special!=="normal") return null;
      const hua=(p.flowers?.length??0)+s.triplets.filter(t=>t>=27).length+
        p.melds.reduce((n,m)=>n+(m.kind==="kan"?(m.open?1:2):0),0);
      const base=hua?1+hua:10;
      yaku.push(hua?"底花共 "+base+" 花":"無花果 10 花");
      if(!p.melds.some(m=>m.open)) add("門清");
      if((g.afterKan||g.afterFlower)&&tsumo) add("槓花開");
      if(tsumo && p.melds.length===4) add("大挑車");
      if(pung) add("碰碰胡");
      if(suits.size===1) add(pure?"清一色":"混一色",pure?2:1);
      if(g.robKan) yaku.push("搶槓三倍");
      const points=base*2**han*(g.robKan?3:1);
      if(points>128)yaku.push("封頂 128");
      return {han:Math.min(128,points),yaku};
    }
    case "beijing": {
      const open=p.melds.some(m=>m.open);
      if(!tsumo && (open || s.types.length-natural.length>=3)) return null;
      if(s.special==="four-red") return {han:20,yaku:["四混自摸"]};
      if(!open)add("門清");
      if(pung)add("碰碰胡");
      if(pairs)add("七對");
      if(pure)add("清一色",2);
      if(tsumo && g.afterKan)add("槓開",2);
      if(!han)yaku.push("小胡");
      return {han:2**han,yaku};
    }
    case "wuhan": {
      if(!p.melds.some(m=>m.open)) return null;
      if(pure) add("清一色",2);
      if(pung) add("碰碰胡",2);
      if(p.melds.filter(m=>m.open).length===4) add("全求人",2);
      if(!han && (s.pair>=27 || ![1,4,7].includes(s.pair%9) || s.types.length-natural.length>1)) return null;
      if(natural.length===s.types.length)add("硬胡");
      add("開口與槓",p.melds.length+s.kans.length);
      break;
    }
    case "hangzhou":
      if (s.types.includes(31)) add("財神爆頭");
      if (g.afterKan) add("槓上開花");
      break;
    case "red":
      if (s.special === "four-red") add("四紅中", 4);
      if (!s.types.includes(33)) add("無賴子");
      if (pairs) add("七對", 2);
      break;
    case "shenyang":
      if (!p.melds.some(m => m.open) || suits.size !== 3 ||
          !natural.some(t => t >= 27 || t % 9 === 0 || t % 9 === 8) ||
          (!s.triplets.length && s.pair < 31)) return null;
      if (pung) add("碰碰胡");
      if (tsumo) add("自摸");
      break;
    case "changsha":
      if (pure) add("清一色", 2);
      if (pung) add("碰碰胡", 2);
      if (pairs) add("七對", 2);
      if (!han && ![1,4,7].includes(s.pair % 9)) return null;
      break;
    case "classic": case "custom":
      if (s.special === "orphans") add("十三么", 6);
      if (pairs) add("七對", 2);
      if (pung) add("碰碰胡", 2);
      if (!suits.size) add("字一色", 6);
      if (suits.size === 1) add(pure ? "清一色" : "混一色", pure ? 4 : 2);
      if (!p.melds.some(m => m.open)) add("門清");
      if (tsumo) add("自摸");
      if (han < r.min) return null;
      if (p.flowers?.length) add("花牌", p.flowers.length);
      break;
    default: return null;
  }
  if (!han) yaku.push("平胡");
  if (han > 6) yaku.push("六番封頂");
  return {han:Math.min(han, 6), yaku};
}

export function scoreWin(r: Rules, p: Player, g: Game, win: Tile, tsumo: boolean, theoretical = false) {
  if (r.id==="american") return americanScore(p,win,tsumo);
  if (!tsumo && (r.selfDraw || win.type === r.joker)) return null;
  const hand = tsumo ? p.hand : [...p.hand, win];
  if (p.missingSuit !== undefined && hand.some(t => Math.floor(t.type / 9) === p.missingSuit)) return null;
  if (r.id === "hangzhou" && hand.some(t => t.type === 31) && !explosivePair(hand, win, p.melds.length)) return null;
  let best: Score | null = null;
  for (const shape of patterns(r, p, hand, win, tsumo)) {
    const candidate = score(r, p, g, shape, win, tsumo, theoretical);
    if (candidate && (!best || candidate.han > best.han)) best = candidate;
  }
  return best;
}

export function payment(r: Rules, g: Game, han: number, winner: number, payer: number, from?: number) {
  if (winner === payer) return 0;
  switch (r.id) {
    case "filipino": case "american": return from===undefined || payer===from ? han*2 : han;
    case "vintage": return winner===g.dealer || payer===g.dealer ? han*2 : han;
    case "hk": case "taiwan": case "singapore": case "guangdong":
      return coastalPayment(r.id, han, winner, payer, from, g);
    case "mcr": return 8 + (from === undefined || payer === from ? han : 0);
    case "zungjung": {
      const seat=responsibleSeat(g,winner,g.lastDiscard?.tile.type??-1,from);
      if(han<=25 || seat===undefined)return han;
      return payer===seat?3*han-50:25;
    }
    case "shanghai": case "beijing":
      return from===undefined ? han : payer===from ? han*(r.id==="beijing"?3:1) : 0;
    case "battle": case "river":
      return from !== undefined && from !== payer ? 0 : sichuanPayment(han, from === undefined);
    default: return from !== undefined && from !== payer ? 0 : 2 ** han;
  }
}
