import type { Pattern } from "./patterns.ts";
import type { Player, Game, Tile } from "./riichi.ts";

// Original implementation of the arithmetic of Alan Kwan's Zung Jung v3.3.
// See docs/RULES.md for references and this table's play conventions.
export function zungJungScore(s:Pattern,p:Player,g:Game,win:Tile,self:boolean) {
  const scores: [string,number][]=[];
  function add(text:string,v:number){if(v) scores.push([text,v]);}
  const {types,triplets:tri,sequences:seq,pair}=s;
  const normal=s.special==="normal";
  const numbered=types.filter(t=>t<27);
  const mixed=numbered.length!==types.length;
  const edge=(t:number)=>t>=27 || t%9===0 || t%9===8;
  const sameSuit=new Set(numbered.map(t=>Math.floor(t/9))).size===1;
  const seatWind=27+(p.seat-g.dealer+4)%4;
  if(normal && seq.length===4) add("平和",5);
  if(normal && !p.melds.some(m=>m.open)) add("門前清",5);
  if(!types.some(edge)) add("斷么九",5);
  if(sameSuit) add(mixed?"混一色":"清一色",mixed?40:80);
  if(!mixed && sameSuit && normal && !p.melds.length){
    const before=types.map(t=>t%9+1);
    before.splice(before.indexOf(win.type%9+1),1);
    if(before.sort().join("")==="1112345678999") add("九蓮寶燈",480);
  }
  const dragons=tri.filter(t=>t>=31).length;
  const windCount=tri.filter(t=>t>=27 && t<=30).length;
  const windEyes=pair>=27 && pair<=30;
  add("番牌",10*(dragons+Number(tri.includes(seatWind))));
  if(dragons===3) add("大三元",130);
  else if(dragons===2 && pair>=31) add("小三元",40);
  if(windCount===4) add("大四喜",400);
  else if(windCount===3) add(windEyes?"小四喜":"大三風",windEyes?320:120);
  else if(windCount===2 && windEyes) add("小三風",30);
  if(!numbered.length) add("字一色",320);
  if(normal && tri.length===4) add("對對和",30);
  const hidden=s.concealedTriplets.length,k=s.kans.length;
  add(["","","二暗刻","三暗刻","四暗刻"][hidden],[0,0,5,30,125][hidden]);
  add(["","一槓","二槓","三槓","四槓"][k],[0,5,20,120,480][k]);
  const runs=Array.from(new Set(seq),t=>seq.filter(x=>x===t).length);
  if(runs.includes(4)) add("一色四同順",480);
  else if(runs.includes(3)) add("一色三同順",120);
  else if(runs.filter(n=>n===2).length===2) add("兩般高",60);
  else if(runs.includes(2)) add("一般高",10);
  const across=(list:number[])=>list.some(t=>t<9 && list.includes(t+9) && list.includes(t+18));
  if(across(seq)) add("三色同順",35);
  if(across(tri)) add("三色同刻",120);
  else if(pair>=0 && pair<27 && across([...tri,pair])) add("三色小同刻",30);
  if([0,9,18].some(t=>[0,3,6].every(i=>seq.includes(t+i)))) add("一氣通貫",40);
  const consecutive=(n:number)=>tri.some(t=>t<27 && t%9+n<=9 &&
    Array.from({length:n},(_,i)=>i).every(i=>tri.includes(t+i)));
  if(consecutive(4)) add("四連刻",200);
  else if(consecutive(3)) add("三連刻",100);
  if(s.special!=="orphans" && types.every(edge)) add(mixed?"混么九":"清么九",mixed?100:400);
  else if(normal && edge(pair) && tri.every(edge) && seq.every(t=>[0,6].includes(t%9)))
    add(mixed?"混全帶么":"純全帶么",mixed?40:50);
  if(g.wall.length===0) add(self?"海底撈月":"河底撈魚",10);
  if(self && g.afterKan) add("嶺上開花",10);
  if(!self && g.robKan) add("搶槓",10);
  if(self && g.turn===0 && p.seat===g.dealer && !p.melds.length) add("天和",155);
  if(!self && g.turn===1 && g.lastDiscard?.from===g.dealer && p.seat!==g.dealer &&
     !g.afterKan && !g.robKan && !p.melds.length) add("地和",155);
  if(s.special==="orphans") add("十三么九",160);
  if(s.special==="pairs") add("七對子",30);
  if(!scores.length) add("雞和",1);
  const top=scores.reduce((a,b)=>a[1]>=b[1]?a:b);
  const list=top[1]>=320?[top]:scores;
  const value=list.reduce((n,item)=>n+item[1],0);
  const yaku=list.map(([name,v])=>name+" "+v+"分");
  if(value>320 && top[1]<320)yaku.push("合計封頂 320");
  return {han:top[1]>=320?top[1]:Math.min(320,value),yaku};
}

export function responsibleSeat(g:Game,winner:number,type:number,from?:number) {
  if(from===undefined || g.robKan)return from;
  const recent=g.sameTurn??[];
  const last=recent.map(d=>d.seat).lastIndexOf(winner);
  const seat=recent.slice(Math.max(0,last)).find(d=>d.type===type)?.seat??from;
  return seat===winner?undefined:seat;
}
