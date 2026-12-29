import type { Pattern } from "./patterns.ts";
import type { Player, Game, Tile } from "./riichi.ts";

export function filipinoScore(s:Pattern,p:Player,g:Game,self:boolean) {
  let han=1;
  const yaku=["底 1倍"];
  const add=(name:string,n=1)=>{han+=n;yaku.push(name+" "+n+"倍");};
  if(!p.melds.some(m=>m.open))add("門清");
  if(!p.flowers?.length)add("無花");
  if(s.special==="siete")add("七對加一組",2);
  if(s.triplets.length===5)add("全刻");
  if(new Set(s.types.map(t=>Math.floor(t/9))).size===1)add("清一色");
  if([0,9,18].some(base=>Array.from({length:9},(_,i)=>base+i).every(t=>s.types.includes(t))))add("一條龍");
  if(self && g.wall.length===0)add("海底自摸");
  return {han,yaku};
}

const major=(type:number)=>type>=27 || type%9===0 || type%9===8;
const limit=500;
// Only the completed sets, value pairs and flowers of a non-winner count.
// A concealed four of a kind that was not declared is a pung, not a kong.
function tally(p:Player,g:Game,win?:{shape:Pattern;tile:Tile;self:boolean}){
  const s=win?.shape;
  const seat=(p.seat-g.dealer+4)%4, prevailing=27+Math.floor(g.round/4);
  const weight=(t:number)=>Number(t>=31)+Number(t===27+seat)+Number(t===prevailing);
  const count=Array<number>(34).fill(0);
  for(const t of p.hand)count[t.type]++;
  const pair=s?[s.pair]:count.flatMap((n,t)=>n===2?[t]:[]);
  const melded=p.melds.filter(m=>m.kind!=="chi");
  const hidden=count.flatMap((n,t)=>n>=3?[t]:[]);
  const tri=s?.triplets??[...hidden,...melded.map(m=>m.tiles[0].type)];
  const closed=s?.concealedTriplets??[...hidden,...melded.filter(m=>!m.open).map(m=>m.tiles[0].type)];
  const kans=s?.kans??melded.filter(m=>m.kind==="kan").map(m=>m.tiles[0].type);
  const flowers=p.flowers?.map(t=>t.type)??[];
  const yaku:string[]=[];
  let raw=0, doubles=0;
  const add=(key:string,n:number)=>{if(n){raw+=n;yaku.push(key+" "+n+"底");}};
  const twice=(key:string,n=1)=>{if(n){doubles+=n;yaku.push(key+" "+n+"翻");}};
  if(win) add("和牌",10);
  add("花牌",flowers.length*4);
  add("刻槓",tri.reduce((a,t)=>a+(major(t)?4:2)*(closed.includes(t)?2:1)*(kans.includes(t)?4:1),0));
  add("字對",pair.reduce((a,t)=>a+2*weight(t),0));
  const dragons=tri.filter(t=>t>=31).length;
  const winds=tri.filter(t=>t>=27 && t<31).length;
  if(dragons===3)twice("大三元",5);
  else if(dragons===2 && pair.some(t=>t>=31))twice("小三元",3);
  else twice("三元刻槓",dragons);
  if(winds===4)twice("四喜",4);
  else {
    twice("風刻槓",tri.reduce((n,t)=>n+(t<31?weight(t):0),0));
    if(winds===3 && pair.some(t=>t>=27 && t<31))twice("小四喜");
  }
  if(closed.length>=3)twice("三暗刻");
  if(flowers.includes(34+seat)&&flowers.includes(38+seat))twice("正花正季");
  if(flowers.filter(t=>t<38).length===4)twice("四季");
  if(flowers.filter(t=>t>=38).length===4)twice("四花");
  if(win && s) {
    const suits=new Set(s.types.filter(t=>t<27).map(t=>Math.floor(t/9)));
    const last=g.wall.length===14;
    const special=s.special==="orphans"?"十三么":!suits.size?"字一色":winds===4?"大四喜":
      s.types.every(major)&&s.types.every(t=>t<27)?"清么九":kans.length===4?"四槓":
      s.types.every(t=>[19,20,21,23,25,32].includes(t))?"綠一色":null;
    if(special)return {han:limit,yaku:[special+" 限分 "+limit]};
    if(win.self && !last)add("自摸",2);
    if(s.pair===win.tile.type)add("單釣",major(s.pair)?4:2);
    if(!s.multiWait)add("獨聽",2);
    if(win.self && !p.melds.some(m=>m.open))twice("門清自摸");
    if(s.sequences.length===4 && weight(s.pair)===0)twice("平和");
    if(tri.length===4)twice("對對和");
    if(s.types.every(major))twice("混么九");
    if(suits.size===1){
      const mix=s.types.some(t=>t>=27);
      twice(mix?"混一色":"清一色",mix?1:3);
    }
    if(last)twice(win.self?"海底":"河底");
    if(g.robKan)twice("搶槓");
    if(g.afterKan && win.self && !g.afterFlower)twice("槓上開花");
  }
  const points=raw*2**doubles;
  yaku.push(raw+" 底 × 2 的 "+doubles+" 次方"+(points>limit?"，封頂 "+limit:""));
  return {han:Math.min(points,limit),yaku};
}
export function classicalScore(s:Pattern,p:Player,g:Game,tile:Tile,self:boolean){
  return tally(p,g,{shape:s,tile,self});
}
export function settleOtherHands(players:Player[],winner:number,g:Game){
  const rest=players.filter(p=>p.seat!==winner).map(p=>({p,score:tally(p,g)}));
  const log=g.adjustments??=[];
  for(const {p,score} of rest)log.push(p.name+" 牌值 "+score.han+"："+score.yaku.join("、"));
  for(let i=0;i<rest.length;i++)for(let j=i+1;j<rest.length;j++){
    const a=rest[i],b=rest[j];
    const factor=a.p.seat===g.dealer || b.p.seat===g.dealer?2:1;
    const net=(a.score.han-b.score.han)*factor;
    if(!net)continue;
    a.p.score+=net;b.p.score-=net;
    const [low,high]=net>0?[b.p,a.p]:[a.p,b.p];
    log.push(low.name+" 補 "+high.name+" "+Math.abs(net)+" 點"+(factor===2?"（含莊家加倍）":""));
  }
}
