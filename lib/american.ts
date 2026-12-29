import type { Player, Tile, Meld, ClaimOption } from "./riichi.ts";
import { tileText } from "./variants.ts";

// Eight interchangeable flowers plus eight dedicated jokers. The card here is
// designed for this game, not an annual card issued by any association.
export const joker=46,flower=47;
export const passes=["向右","向對家","向左"];
export type CardLine={ name:string; text:string; points:number; closed:boolean; sets:[number,number][] };
export const card:CardLine[]=[];
function line(name:string,text:string,points:number,closed:boolean,...sets:[number,number][]) {
  card.push({name,text,points,closed,sets});
}
for(let rank=0;rank<9;rank++) {
  const a=rank,b=9+rank,c=18+rank;
  line("三城燈會","同數萬筒索各四張，加一對花",25,false,[a,4],[b,4],[c,4],[flower,2]);
  for(const d of [31,32,33]){
    line("春風到站","同數萬筒索各三張，三張同三元，加一對花",25,false,[a,3],[b,3],[c,3],[d,3],[flower,2]);
  }
  for(const base of [0,9,18]){
    const t=base+rank;
    line("風向標","四風各三張，任一對數牌",35,false,[27,3],[28,3],[29,3],[30,3],[t,2]);
    line("燕歸巢","花四張，中發白各兩張，同種數牌四張",35,false,[flower,4],[31,2],[32,2],[33,2],[t,4]);
    if(rank<=5) {
      line("階前聽雨","同門連四數，張數依序為三、四、四、三",25,false,[t,3],[t+1,4],[t+2,4],[t+3,3]);
      for(const w of [27,28,29,30]) {
        line("風過長街","同門連四數各三張，加任一對風牌",30,false,[t,3],[t+1,3],[t+2,3],[t+3,3],[w,2]);
      }
    }
    if(rank<=4) {
      line("梅花客","花三張，同門連五數依序為一、二、三、四、一",35,false,[flower,3],[t,1],[t+1,2],[t+2,3],[t+3,4],[t+4,1]);
      line("清晨茶館","同門連五數各一對，花、白板各一對",55,true,[flower,2],[31,2],[t,2],[t+1,2],[t+2,2],[t+3,2],[t+4,2]);
    }
    if(rank<=6){
      line("三重奏","同門連三數，兩端各五張、中間四張",40,false,[t,5],[t+1,4],[t+2,5]);
      const u=(base+9)%27+rank,v=(base+18)%27+rank;
      line("十字路口","同數三門各一對，任選一門再接兩個數各四張",35,false,[t,2],[u,2],[v,2],[t+1,4],[t+2,4]);
    }
    for(const d of [31,32,33]) {
      const u=(base+9)%27+rank,v=(base+18)%27+rank;
      line("月下三友","同數三門，一門四張另兩門三張，四張相同三元",25,false,[t,4],[u,3],[v,3],[d,4]);
    }
  }
}
for(const base of [0,9,18]){
  line("九曲橋","同門一至九各一張，加五張花",45,true,[flower,5],...Array.from({length:9},(_,i):[number,number]=>[i+base,1]));
  line("點點紅","同門一三五七九，各三、三、二、三、三張",30,false,[base,3],[base+2,3],[base+4,2],[base+6,3],[base+8,3]);
}
export const lines=Array.from(new Map(card.map(c=>[c.name,c])).values());
const anchors=(melds:Meld[])=>new Map(melds.map(m=>[m.tiles.find(t=>t.type!==joker)?.type,m.tiles.length]));
function countTiles(hand:Tile[]) {
  const counts=new Array<number>(48).fill(0);
  for(const t of hand)counts[t.type]++;
  return counts;
}
function compatible(line:CardLine,shown:ReturnType<typeof anchors>) {
  if(!shown.size)return true;
  if(line.closed)return false;
  for(const [t,n] of shown)if(!line.sets.some(pair=>pair[0]===t && pair[1]===n))return false;
  return true;
}
function gap(line:CardLine,counts:number[],shown:ReturnType<typeof anchors>) {
  let short=0,wild=counts[joker];
  for(const [type,n] of line.sets){
    if(shown.has(type))continue;
    let lack=Math.max(0,n-counts[type]);
    if(n>=3 && wild) {
      const use=Math.min(wild,lack);
      lack-=use;
      wild-=use;
    }
    short+=lack;
  }
  return short;
}
export function americanScore(p:Pick<Player,"hand"|"melds">,tile:Tile,self:boolean) {
  const hand=self?p.hand:[...p.hand,tile];
  if(!self && tile.type===joker)return null;
  if(hand.length+p.melds.reduce((sum,m)=>sum+m.tiles.length,0)!==14)return null;
  const shown=anchors(p.melds),counts=countTiles(hand);
  let best:CardLine|undefined;
  for(const line of card){
    if((best && best.points>=line.points) || !compatible(line,shown))continue;
    if(gap(line,counts,shown)===0)best=line;
  }
  return best?{han:best.points,yaku:[best.name+" "+best.points+"分",best.text]}:null;
}
// Exposures must leave at least one legal card line. Identical copies are
// equivalent, but we let a player choose the number of jokers to commit.
export function americanCalls(p:Pick<Player,"hand"|"melds">,discard:Tile) {
  const calls:ClaimOption[]=[];
  if(discard.type===joker)return calls;
  const shown=anchors(p.melds);
  if(shown.has(discard.type))return calls;
  const naturals=p.hand.filter(t=>t.type===discard.type), wild=p.hand.filter(t=>t.type===joker);
  const sizes=new Set<number>();
  for(const line of card) {
    if(line.closed || !compatible(line,shown))continue;
    const size=line.sets.find(([t])=>t===discard.type)?.[1]??0;
    if(size>=3)sizes.add(size);
  }
  for(const size of sizes){
    for(let w=0;w<=Math.min(wild.length,size-1);w++){
      const need=size-1-w;
      if(naturals.length<need || p.hand.length<=size-1)continue;
      const consumeIds=[...naturals.slice(0,need),...wild.slice(0,w)].map(t=>t.id);
      calls.push({kind:"pon",label:"叫 "+size+" 張"+(w?"（用 "+w+" 百搭）":""),consumeIds});
    }
  }
  return calls;
}

type Path={line:CardLine; short:number; spare:Tile[]; missing:string[]; shape:string};
function describe(line:CardLine,hand:Tile[],counts:number[],shown:ReturnType<typeof anchors>):Path{
  const needs=new Map(line.sets);
  let wild=counts[joker];
  let short=0;
  const missing:string[]=[];
  const shape=line.sets.map(([t,n])=>tileText(t)+"×"+n).join("　");
  for(const [t,n] of line.sets){
    if(shown.has(t)){needs.delete(t);continue;}
    let amount=Math.max(0,n-counts[t]);
    if(n>=3 && wild){
      const use=Math.min(wild,amount);
      amount-=use;wild-=use;
    }
    if(amount){
      short+=amount;
      missing.push(tileText(t)+"×"+amount);
    }
  }
  needs.set(joker,counts[joker]-wild);
  const spare=hand.filter(t=>{
    const n=needs.get(t.type)??0;
    if(n===0)return true;
    needs.set(t.type,n-1);return false;
  });
  return {line,short,spare,missing,shape};
}

export function cardPaths(hand:Tile[],melds:Meld[],limit=3) {
  const counts=countTiles(hand),shown=anchors(melds);
  const best=new Map<string,{line:CardLine;short:number}>();
  for(const line of card) {
    if(!compatible(line,shown))continue;
    const short=gap(line,counts,shown);
    if(!best.has(line.name) || best.get(line.name)!.short>short)best.set(line.name,{line,short});
  }
  return [...best.values()].sort((a,b)=>a.short-b.short||b.line.points-a.line.points)
    .slice(0,limit).map(c=>describe(c.line,hand,counts,shown));
}
