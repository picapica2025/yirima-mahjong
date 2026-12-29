import type { Game, Player, Tile } from "./riichi.ts";
import { patterns, type Pattern } from "./patterns.ts";
import { preset, winds, tileText } from "./variants.ts";

// Friendly east-only game: one yakuman limit, a minimum of one actual
// yaku, and the highest-paying interpretation of ambiguous hands.
const rules=preset("riichi");
const terminal=(t:number)=>t<27 && (t%9===0 || t%9===8);
const outside=(t:number)=>t>=27 || terminal(t);
const suit=(t:number)=>Math.floor(t/9);
const green=new Set([19,20,21,23,25,32]);
function dora(t:number) {
  return t<27 ? suit(t)*9+(t+1)%9 : t<31 ? 27+(t-26)%4 : 31+(t-30)%3;
}
function basic(han:number,fu:number) {
  if (han>=13) return 8000;
  if (han>=11) return 6000;
  if (han>=8) return 4000;
  if (han>=6) return 3000;
  return Math.min(2000,fu*2**(han+2));
}
type Placement="two"|"single"|"triplet"|"special";
function waitKinds(shape:Pattern,p:Player,win:number) {
  const waits=new Set<Placement>();
  if(shape.special!=="normal") return waits.add("special");
  if(shape.pair===win) waits.add("single");
  // patterns() stores exposed sets before sets in the concealed hand.
  const openChows=p.melds.filter(m=>m.kind==="chi").length;
  for(const t of shape.sequences.slice(openChows)){
    if(win<t || win>t+2) continue;
    waits.add(win===t+1 || (t%9===0 && win===t+2) || (t%9===6 && win===t) ? "single" : "two");
  }
  if(shape.triplets.slice(p.melds.length-openChows).includes(win)) waits.add("triplet");
  return waits;
}
type Score={han:number;fu:number;basic:number;yaku:string[];breakdown?:string[]};
const limitName=(han:number,base:number)=>han>=13?"累計役滿":han>=11?"三倍滿":han>=8?"倍滿":
  han>=6?"跳滿":base===2000?"滿貫":"";
export function scoreHand(p:Player,concealed:Tile[],game:Game,
  {tsumo,explain=false}:{tsumo:boolean;explain?:boolean}):Score|null {
  const win=tsumo ? concealed.find(t=>t.id===game.lastDrawnId) : concealed.at(-1);
  if(!win) return null;
  const tiles=[...concealed,...p.melds.flatMap(m=>m.tiles)];
  const menzen=p.melds.every(m=>!m.open);
  const seat=27+(p.seat-game.dealer+4)%4;
  const countDora=(indicators:Tile[])=>indicators.reduce((n,f)=>n+tiles.filter(t=>dora(f.type)===t.type).length,0);
  const visible=countDora(game.doraIndicators);
  const red=tiles.filter(t=>t.red).length;
  const hidden=p.riichi?countDora(game.uraIndicators.slice(0,game.doraIndicators.length)):0;
  const concealedKans=p.melds.filter(m=>m.kind==="kan"&&!m.open).length;
  const numbered=tiles.filter(t=>t.type<27);
  const suits=new Set(numbered.map(t=>suit(t.type)));
  const mixed=numbered.length!==tiles.length;
  let best:Score|null=null;
  for(const shape of patterns(rules,p,concealed,win,tsumo)) {
    const {types,triplets,sequences,pair,special,kans}=shape;
    const pairs=special==="pairs";
    if(pairs && new Set(types).size!==7) continue;
    const dragons=triplets.filter(t=>t>=31).length;
    const windCount=triplets.filter(t=>t>=27&&t<31).length;
    const closedTriplets=triplets.slice(p.melds.filter(m=>m.kind!=="chi").length);
    for(const wait of waitKinds(shape,p,win.type)) {
      const ronPung=wait==="triplet"&&!tsumo;
      const concealedSets=concealedKans+closedTriplets.length-Number(ronPung);
      const yakuman:string[]=[];
      if(game.firstCycle && tsumo && !p.discards.length && !p.melds.length)
        yakuman.push(p.seat===game.dealer?"天和":"地和");
      if(special==="orphans") yakuman.push("國士無雙");
      if(dragons===3) yakuman.push("大三元");
      if(windCount===4) yakuman.push("大四喜");
      if(windCount===3 && pair>=27 && pair<31) yakuman.push("小四喜");
      if(!numbered.length) yakuman.push("字一色");
      if(types.every(terminal)) yakuman.push("清老頭");
      if(types.every(t=>green.has(t))) yakuman.push("綠一色");
      if(kans.length===4) yakuman.push("四槓子");
      if(concealedSets===4) yakuman.push("四暗刻");
      if(!p.melds.length && suits.size===1 && !mixed && [3,1,1,1,1,1,1,1,3].every((n,i)=>
          types.filter(t=>t%9===i).length>=n)) yakuman.push("九蓮寶燈");
      if(yakuman.length) return {han:13,fu:0,basic:8000,yaku:yakuman,
        ...(explain?{breakdown:["單倍役滿，基本點 8,000；不另加寶牌或符。"]}:{})};
      const yaku:string[]=[];
      const awards:string[]=[],fuNotes:string[]=[];
      let han=0;
      function add(name:string,n=1){
        han+=n;yaku.push(name);
        if(explain)awards.push(name+" "+n);
      }
      if(p.riichi) p.doubleRiichi?add("雙立直",2):add("立直");
      if(p.riichi && p.ippatsu) add("一發");
      if(menzen && tsumo) add("門前清自摸和");
      if(game.afterKan && tsumo) add("嶺上開花");
      else if(!game.wall.length && !game.robKan) add(tsumo?"海底摸月":"河底撈魚");
      if(game.robKan && !tsumo) add("搶槓");
      if(types.every(t=>!outside(t))) add("斷么九");
      if(pairs) add("七對子",2);
      if(types.every(outside)) add("混老頭",2);
      if(triplets.length===4) add("對對和",2);
      if(concealedSets===3) add("三暗刻",2);
      if(kans.length===3) add("三槓子",2);
      if(dragons===2 && pair>=31) add("小三元",2);
      for(const t of triplets){
        if(t===27) add("場風 東");
        if(t===seat) add("自風 "+winds[t-27]);
        if(t>=31) add("役牌 "+tileText(t));
      }
      const valuePair=Number(pair===27)+Number(pair===seat)+Number(pair>=31);
      const pinfu=menzen && sequences.length===4 && wait==="two" && !valuePair;
      if(pinfu) add("平和");
      if(menzen){
        const duplicate=[...new Set(sequences)].reduce((count,t)=>count+Math.floor(sequences.filter(t2=>t===t2).length/2),0);
        if(duplicate===2) add("二盃口",3);
        else if(duplicate===1) add("一盃口");
      }
      const threeColors=(groups:number[])=>groups.some(t=>t<9 && groups.includes(t+9)&&groups.includes(t+18));
      if(threeColors(sequences)) add("三色同順",menzen?2:1);
      if(threeColors(triplets)) add("三色同刻",2);
      if(sequences.some(t=>t%9===0 && sequences.includes(t+3) && sequences.includes(t+6))) add("一氣通貫",menzen?2:1);
      if(suits.size===1) add(mixed?"混一色":"清一色",(mixed?2:5)+Number(menzen));
      if(sequences.length && outside(pair) && sequences.every(t=>t%9===0 || t%9===6) && triplets.every(outside))
        add(mixed?"混全帶么九":"純全帶么九",(mixed?1:2)+Number(menzen));
      if(!han) continue;
      if(visible)add("表寶牌",visible);
      if(red)add("赤寶牌",red);
      if(hidden)add("裏寶牌",hidden);
      let fu=0;
      function addFu(label:string,n:number) {
        fu+=n;
        if(explain)fuNotes.push(label+" "+n);
      }
      if(pairs) addFu("七對子固定",25);
      else {
        addFu(pinfu && tsumo?"平和自摸":"底符",20);
        if(tsumo && !pinfu)addFu("自摸",2);
        if(!tsumo && menzen)addFu("門清榮和",10);
        if(valuePair)addFu(valuePair===2?"連風雀頭":"役牌雀頭",2*valuePair);
        if(wait==="single")addFu("單騎、嵌張或邊張",2);
        for(const t of closedTriplets){
          const open=ronPung && t===win.type;
          addFu((open?"榮和刻 ":"暗刻 ")+tileText(t),(outside(t)?4:2)*(open?1:2));
        }
        for(const m of p.melds) if(m.kind!=="chi"){
          const t=m.tiles[0].type;
          addFu((m.kind==="kan"?(m.open?"明槓 ":"暗槓 "):"明刻 ")+tileText(t),
            (outside(t)?4:2)*(m.open?1:2)*(m.kind==="kan"?4:1));
        }
        if(fu===20 && !menzen)addFu("副露無符加算",2);
      }
      const raw=fu;
      if(!pairs)fu=Math.ceil(raw/10)*10;
      const points=basic(han,fu);
      if(!best || points>best.basic || (points===best.basic && han>best.han)) {
        best={han,fu,basic:points,yaku};
        if(explain)best.breakdown=[
          awards.join(" ＋ ")+" ＝ "+han+" 番",
          fuNotes.join(" ＋ ")+" ＝ "+raw+" 符"+(raw===fu?"":"，進位至 "+fu+" 符"),
          (limitName(han,points) || fu+" × 2^("+han+"＋2)")+"，基本點 "+points.toLocaleString("zh-TW"),
        ];
      }
    }
  }
  return best;
}
