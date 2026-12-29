import { countsFor, type Game, type Player, type Tile } from "./riichi.ts";
import { isWild, type Rules } from "./variants.ts";
import { completes } from "./patterns.ts";
import type { HandValue } from "./district.ts";

// A wildcard can substitute for only one physical tile. Reserve every required
// component (including the winning tile) before testing the residual hand.
function split(r:Rules,hand:Tile[],p:Player,sets:number) {
  if(sets<0 || hand.length!==3*sets+2 || hand.some(t=>t.type<0 || t.type>=(r.id==="fuzhou"?27:34)))return;
  if(countsFor([...hand,...p.melds.flatMap(m=>m.tiles)]).some(n=>n>4))return;
  const counts=countsFor(hand);
  let wild=0;
  for(const type of [r.joker,r.secondJoker]){
    if(type===undefined || type<0)continue;
    wild+=counts[type];counts[type]=0;
  }
  return {counts,wild};
}

export function tianjinScore(r:Rules,p:Player,g:Game,win:Tile):HandValue|null {
  const sets=4-p.melds.length, shape=split(r,p.hand,p,sets);
  if(!shape || !p.hand.some(t=>t.id===win.id && t.type===win.type))return null;
  const {counts,wild}=shape;
  if(!completes(counts,wild,sets,true))return null;
  let best:HandValue={han:0,yaku:[]};
  const winningWild=isWild(r,win.type);
  function check(suit:number,five:boolean,wait:0|1|2) {
    const dragon=suit>=0;
    const remaining=[...counts];
    let left=sets, free=wild;
    if(wait || five){
      if(winningWild)free--;else remaining[win.type]--;
    }
    if(wait){free-=wait;if(wait===2)left--;}
    const use=(type:number)=>{if(remaining[type])remaining[type]--;else free--;};
    const sameRun=five && !wait && suit===0;
    if(dragon){
      left-=3;
      for(let i=suit;i<suit+9;i++)if(!sameRun || i!==4)use(i);
    }
    if(five && !wait && !sameRun){left--;use(3);use(5);}
    if(!completes(remaining,free,left,wait!==1))return;
    const base=(dragon?4:0)+(five?3:0)||1;
    let han=base;
    const yaku=[(dragon?(five?"捉五龍":"龍"):five?"捉五萬":"提溜")+" "+base];
    function twice(label:string){han*=2;yaku.push(label+" ×2");}
    if(!wild)twice("無混");
    if(wait)twice(wait===2?"雙混吊":"單混吊");
    if(dragon && wild && r.joker>=suit && r.joker<suit+9)twice("本混龍");
    if(g.afterKan)twice("槓開");
    if(han>best.han)best={han,yaku};
  }
  for(const suit of [-1,0,9,18]){
    if(suit>=0 && sets<3)break;
    for(const wait of [0,1,2] as const){
      if(wild<wait)continue;
      check(suit,false,wait);
      if(wait!==1 && (win.type===4 || winningWild))check(suit,true,wait);
    }
  }
  return best;
}

export function canGrab(r:Rules,p:Player,hand:Tile[]) {
  const shape=split(r,hand,p,5);
  return !!shape && completes(shape.counts,shape.wild,5,true);
}

export function fuzhouScore(r:Rules,p:Player,g:Game,win:Tile,hand:Tile[],tsumo:boolean):HandValue|null {
  const sets=5-p.melds.length, shape=split(r,hand,p,sets);
  if(!shape)return null;
  const {counts,wild}=shape;
  const regular=completes(counts,wild,sets,true);
  const three=tsumo && !g.grabGold && wild>=3 && (win.type===r.joker || !p.discards.length);
  if(!regular && !three)return null;
  const flowers=p.flowers??[];
  const complete=[27,28,29,30,31,32,33,34,38].filter(type=>
    flowers.filter(t=>type<34?t.type===type:t.type>=type && t.type<type+4).length===4);
  const kongs=p.melds.reduce((n,m)=>n+(m.kind!=="kan"?0:m.open?1:2),0);
  let factor=tsumo?2:1, kind=tsumo?"自摸":"點胡";
  if(three){factor=3;kind="三金倒";}
  if(regular && completes(counts,wild-2,sets,false)){factor=4;kind="金雀";}
  if(g.grabGold){factor=5;kind="搶金";}
  if(regular && completes(counts,wild-3,sets-1,true)){factor=8;kind="金龍";}
  const items:[string,number][]=[["底",3],["金",wild],["花",flowers.length],["成套",2*complete.length],
    ["槓",kongs],["連莊",2*g.honba]];
  const base=items.reduce((n,[,v])=>n+v,0);
  return {han:base*factor,yaku:[kind+" ×"+factor],
    breakdown:[items.filter(([,v])=>v).map(([k,v])=>k+" "+v).join(" ＋ ")+" ＝ "+base,
      "每家 "+base+" × "+factor+" ＝ "+base*factor]};
}
