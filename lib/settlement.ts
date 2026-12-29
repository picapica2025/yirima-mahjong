import type { Game, Player, ResultWinner, RoomState, Tile } from "./riichi.ts";
import { tileText, winds, type Rules } from "./variants.ts";

type Table=RoomState & {game:Game;rules:Rules};
export type KongKind="open"|"added"|"closed";
const sum=(a:number[])=>a.reduce((n,x)=>n+x,0);

// Keep the real payer seats. A refund must reach exactly the seats which
// originally paid, even when someone has left the active blood-battle set.
export function recordKong(g:Game,owner:number,payments:number[]){
  (g.kongLedger??=[]).push({owner,payments});
}

export function refundKongs(s:RoomState,seat:number,reason:string,lastOnly=false){
  const g=s.game!;
  for(const entry of g.kongLedger??[]){
    if(entry.owner!==seat || entry.refunded || entry.moved)continue;
    if(lastOnly && entry!==g.kongLedger?.at(-1))continue;
    const recipients:string[]=[];
    entry.payments.forEach((n,i)=>{
      if(!n)return;
      s.players[i].score+=n;
      s.players[seat].score-=n;
      recipients.push(s.players[i].name+" "+n);
    });
    entry.refunded=true;
    (g.adjustments??=[]).push(reason+"："+s.players[seat].name+" 退還 "+recipients.join("、"));
  }
}

export function transferKong(s:Table,from:number,winners:number[]){
  const g=s.game,entry=g.kongLedger?.at(-1);
  if(!entry || !g.afterKan || g.robKan || entry.owner!==from || entry.refunded || entry.moved)return;
  const cost=sum(entry.payments);
  for(const seat of winners){
    s.players[from].score-=cost;
    s.players[seat].score+=cost;
    g.adjustments!.push("呼叫轉移："+s.players[from].name+" 付 "+s.players[seat].name+" "+cost);
  }
  entry.moved=true;
}

export function localKong(s:Table,p:Player,kind:KongKind,from?:number){
  const id=s.rules.id, g=s.game;
  let each=0, only:number|undefined;
  const closed=kind==="closed",open=kind==="open";
  switch(id){
    case "zhengzhou": case "nanjing":
      if(!closed)only=from;
      each=id==="nanjing"?(closed?3:6):(closed?2:1);
      break;
    case "shaanxi":case "shenzhen":case "guiyang":
      if(open)only=from;
      each=closed?2:(open?id==="shenzhen":id==="guiyang")?3:1;
      break;
    case "chifeng":case "liuzhou":case "kunming":case "tianjin":each=closed?2:1;break;
    default:return;
  }
  const payments=s.players.map(q=>q===p || (only!==undefined && q.seat!==only)?0:each);
  const names=s.players.filter(q=>payments[q.seat]).map(q=>q.name);
  const label={closed:"暗槓",open:"直槓",added:"補槓"}[kind];
  s.players.forEach(q=>q.score-=payments[q.seat]);
  p.score+=sum(payments);
  recordKong(g,p.seat,payments);
  g.adjustments!.push(p.name+" "+label+" +"+sum(payments)+"："+names.join("、")+(names.length===1?" 付 ":" 各付 ")+each);
}

export function localDraw(s:Table){
  if(["shenzhen","zhengzhou","chifeng","guiyang"].includes(s.rules.id))
    for(const p of s.players)refundKongs(s,p.seat,"流局退槓");
}

const position=(t:Tile)=>t.type<27?t.type%9%4:[0,1,2,3,3,2,1][t.type-27];

function reveal(w:ResultWinner,label:string,tiles:Tile[],hits:number[]){
  w.bonusLabel=label;
  w.bonusTiles=tiles;
  w.bonusHits=hits;
}

// Record the rule as it applied to this win (not the final state of a
// blood-flow hand, where the active seats and number of kongs may change).
export function explainPayment(s:Table,w:ResultWinner,extra=0) {
  const {game:g,rules:r}=s;
  const self=w.from===undefined, n=w.han;
  const dealer=w.seat===g.dealer || !!w.payments?.[g.dealer];
  const parts=w.payments?.filter(Boolean)??[];
  switch(r.id){
    case "taiwan":return "底 30 ＋ "+n+" 台 × 10"+(dealer?"；涉莊另加 "+(1+2*g.honba)+" 台":"");
    case "hk":return self?"自摸三家各付 "+parts[0]:"放銃者獨付雙份："+parts[0]/2+" × 2";
    case "singapore":case "filipino":case "american":
      return "每份 "+(r.id==="singapore"?2**(n-1):n)+(self?"，三家各兩份":"，銃家兩份，另兩家各一份");
    case "mcr":return "三家各付底 8，"+(self?"各加":"銃家另加")+n+" 分";
    case "battle":case "river":return "每份 "+2**n+(self?" ＋ 自摸 1":"")+"，共 "+parts.length+" 份";
    case "changsha":return (n?n+" 項 × 6":"底 1")+(dealer?"，涉莊加 1":"")+"；每中一鳥該筆翻倍";
    case "shaanxi":case "vintage":return dealer?"涉莊一筆按 "+n+" × 2 計":"";
    case "chifeng":return self?"每家兩份，涉莊再倍":"點炮方付自己雙份、包另兩份，涉莊逐筆加倍";
    case "wuhu":case "liuzhou":
      return extra && dealer && (r.id!=="liuzhou" || self || g.dealer===w.seat)?"涉莊另加 "+extra+" 分":"";
    case "shenzhen":case "guiyang":case "nanjing":case "suzhou":
      return parts.length===1 && parts[0]===n*3?(self?"供槓者":"被搶槓者")+"包三份："+n+" × 3":"";
    case "beijing":return self?"":"放銃者包三份："+n+" × 3";
    case "tianjin":case "fuzhou":return "三家各付 "+n+" 分";
    case "kunming":return (n?"每份 "+n:"平胡 0 番按 1 付")+(self?"，三家各兩份":"，銃家兩份，未胡旁家各一份");
    case "hainan":return parts.length===1?"責任家包三份："+n+" × 3":self?"三家各付 "+n:"銃家付 "+2*n+"，另兩家各付 "+n;
    case "zungjung":return "總收 "+n+" × 3，按責任分攤";
    case "classic":case "custom":case "wuhan":case "shenyang":case "hangzhou":case "red":case "guangdong":
      return "每份 "+2**n+"，共 "+parts.length+" 份";
  }
}

// Run once for each winning hand. The bonus is a view of the actual wall,
// not another draw or a second roll. Simultaneous wins share the same tiles.
export function bonusPayment(s:Table,w:ResultWinner){
  const {game:g,rules:r}=s;
  let perPayer=(value:number,_seat:number)=>value;
  if(r.id==="zhuanzhuan"){
    const birds=g.wall.slice(-6),hits=birds.filter(t=>position(t)===0).map(t=>t.id);
    const add=hits.length===6?12:hits.length||6;
    reveal(w,"六鳥",birds,hits);
    w.yaku.push((hits.length===0?"全空":hits.length===6?"六鳥全中":"中 "+hits.length+" 鳥")+" +"+add);
    w.han+=add;
  }else if(r.id==="shenzhen"){
    const horses=g.wall.slice(0,2),hits=horses.filter(t=>(position(t)+g.dealer)%4===w.seat).map(t=>t.id);
    reveal(w,"抓馬",horses,hits);
    w.yaku.push("中 "+hits.length+" 馬 +"+2*hits.length);
    w.han+=2*hits.length;
  }else if(r.id==="changsha"){
    const birds=g.wall.length?g.wall.slice(0,2):[w.tile!];
    const landed=birds.map(t=>(position(t)+g.dealer)%4);
    reveal(w,"扎鳥",birds,birds.filter((_,i)=>w.from===undefined || [w.seat,w.from].includes(landed[i])).map(t=>t.id));
    w.yaku.push("鳥落 "+birds.map(t=>winds[position(t)]+"家").join("、"));
    const add=w.from===undefined && !w.han?1:0;
    if(add)w.yaku.push("小胡自摸鳥後加 1");
    perPayer=(value,seat)=>value?value*2**landed.filter(i=>i===w.seat || i===seat).length+add:0;
  }
  return perPayer;
}

export function settleChickens(s:Table,w:ResultWinner){
  const g=s.game,top=g.wall[0];
  const turned=top?(top.type%9===8?top.type-8:top.type+1):-1;
  const burnt=g.afterKan && !g.robKan?w.from:undefined;
  if(burnt!==undefined)refundKongs(s,burnt,"熱炮燒豆");
  reveal(w,"翻雞",top?[top]:[],[]);
  w.yaku.push(turned===18?"金雞一索 ×2":turned<0?"只計一索":"雞：一索、"+tileText(turned));
  for(const p of s.players){
    if(p.seat===burnt)continue;
    // A called discard belongs only to the meld. A won discard remains
    // in the original discarder’s river, never in both players' hands.
    const tiles=[...p.hand,...p.melds.flatMap(m=>m.tiles),...p.discards.filter(d=>!d.called).map(d=>d.tile)];
    let value=0;
    for(const t of tiles) {
      if(t.type===18)value+=(turned===18?2:1)*(g.firstChicken?.id===t.id && g.firstChicken.seat===p.seat?2:1);
      else if(t.type===turned)value++;
    }
    if(value){
      for(const q of s.players)q.score+=q===p?3*value:-value;
      const first=g.firstChicken;
      const rush=first?.seat===p.seat && tiles.some(t=>t.id===first.id);
      g.adjustments!.push(p.name+" 捉雞"+(rush?"（含衝鋒雞）":"")+" +"+value*3+"，三家各付 "+value);
    }
    if(g.firstChicken && p.melds.some(m=>m.tiles.some(t=>t.id===g.firstChicken!.id))){
      const owner=s.players[g.firstChicken.seat];
      owner.score--;
      p.score++;
      g.adjustments!.push("責任雞："+owner.name+" 另付 "+p.name+" 1");
    }
  }
}
