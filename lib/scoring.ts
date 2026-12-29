import { coastalPayment, coastalScore } from "./coastal.ts";
import { sichuanPayment, sichuanScore } from "./sichuan.ts";
import { mcrScore } from "./mcr.ts";
import { zungJungScore, responsibleSeat } from "./zungjung.ts";
import { americanScore } from "./american.ts";
import { classicalScore, filipinoScore } from "./world.ts";
import { explosivePair, patterns, type Pattern } from "./patterns.ts";
import type { Game, Player, Tile } from "./riichi.ts";
import type { Rules } from "./variants.ts";
import { districtScore, type HandValue } from "./district.ts";
import { fuzhouScore, tianjinScore } from "./local-special.ts";

type Score = HandValue;

function score(r: Rules, p: Player, g: Game, s: Pattern, win: Tile, tsumo: boolean, theoretical: boolean, explain:boolean): Score | null {
  switch (r.id) {
    case "hk": case "taiwan": case "singapore": case "guangdong":
      return coastalScore(r.id, s, p, g, tsumo, explain);
    case "battle": case "river": return sichuanScore(s, p, g, tsumo, theoretical, explain);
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
    case "changsha": {
      const all258=s.types.every(t=>[1,4,7].includes(t%9));
      if (pure) yaku.push("清一色");
      if (pung) yaku.push("碰碰胡");
      if (pairs) yaku.push("七巧對");
      if (all258) yaku.push("將將胡");
      if(p.melds.filter(m=>m.open).length===4)yaku.push("全求人");
      if(g.firstCycle && g.turn===0 && tsumo && p.seat===g.dealer)yaku.push("天胡");
      if(g.firstCycle && g.turn===1 && !tsumo && g.lastDiscard?.from===g.dealer)yaku.push("地胡");
      if (!yaku.length && ![1,4,7].includes(s.pair % 9)) return null;
      if(g.robKan&&!tsumo)yaku.push("搶槓胡");
      else if(g.afterKan)yaku.push(tsumo?"槓上開花":"槓上炮");
      else if(!g.wall.length)yaku.push(tsumo?"海底撈月":"海底炮");
      return {han:yaku.length,yaku:yaku.length?yaku:["二五八將小胡"]};
    }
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
    default: return districtScore(r.id,s,p,g,win,tsumo);
  }
  if (!han) yaku.push("平胡");
  if (han > 6) yaku.push("六番封頂");
  return {han:Math.min(han, 6), yaku};
}

export function scoreWin(r: Rules, p: Player, g: Game, win: Tile, tsumo: boolean, theoretical = false, explain=false):Score|null {
  if (r.id==="american") return americanScore(p,win,tsumo);
  if (!tsumo && (r.selfDraw || win.type === r.joker)) return null;
  const hand = tsumo ? p.hand : [...p.hand, win];
  if(r.id==="tianjin")return tsumo?tianjinScore(r,p,g,win):null;
  if(r.id==="fuzhou")return fuzhouScore(r,p,g,win,hand,tsumo);
  if (p.missingSuit !== undefined && hand.some(t => Math.floor(t.type / 9) === p.missingSuit)) return null;
  if (r.id === "hangzhou" && hand.some(t => t.type === 31) && !explosivePair(hand, win, p.melds.length)) return null;
  let best: Score | null = null;
  for (const shape of patterns(r, p, hand, win, tsumo)) {
    const candidate = score(r, p, g, shape, win, tsumo, theoretical, explain);
    if (candidate && (!best || candidate.han > best.han)) best = candidate;
  }
  if(!theoretical && !tsumo && (p.passedRon?.includes(win.type) || p.passedRon?.includes(-1) ||
    (p.passedValue!==undefined && best && best.han<=p.passedValue)))return null;
  return best;
}

export function payment(r: Rules, g: Game, han: number, winner: number, payer: number, from?: number, extra=0) {
  if (winner === payer) return 0;
  const dealer=winner===g.dealer || payer===g.dealer;
  const self=from===undefined;
  const owes=self || from===payer;
  switch (r.id) {
    case "changsha": return owes ? han ? han*6+Number(dealer) : 1+Number(dealer) : 0;
    case "shaanxi":return owes ? han*(dealer?2:1):0;
    case "fuzhou":case "tianjin":return han;
    case "kunming":return Math.max(1,han)*(owes?2:1);
    case "hainan":return han*(!self && owes?2:1);
    case "chifeng":{
      if(!owes)return 0;
      if(self)return han*(dealer?4:2);
      const others=winner===g.dealer?6:4;
      return han*(others+(dealer?2:1));
    }
    case "liuzhou":return owes?han+(winner===g.dealer || (self && dealer)?extra:0):0;
    case "wuhu":return owes?han+(dealer?extra:0):0;
    case "shenzhen":case "nanjing":case "suzhou":case "guiyang":{
      if(!self && g.robKan && r.id!=="suzhou")return owes?3*han:0;
      const last=g.lastKong;
      if(self && g.afterKan && last?.owner===winner && last.from!==undefined &&
        (last.kind==="open" && r.id!=="guiyang" || last.kind==="added" && r.id==="nanjing"))
        return payer===last.from?3*han:0;
      return owes?han:0;
    }
    case "zhengzhou":case "pingdu":case "hefei":case "zhuanzhuan":return owes?han:0;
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
