import { suitSizes, type Pattern } from "./patterns.ts";
import type { Game, Player, Tile } from "./riichi.ts";
import type { RuleId } from "./variants.ts";

// Form value and dealer surcharge are separate. All random bonuses are read
// only after the claim has won priority, never while probing a legal move.
export type HandValue = {han:number; yaku:string[]; dealerExtra?:number; breakdown?:string[]; liability?:boolean};
const rank=(t:number)=>t%9+1;
const copies=(ts:number[],type:number)=>ts.filter(t=>t===type).length;
const straight=(starts:number[])=>[0,9,18].some(s=>[s,s+3,s+6].every(n=>starts.includes(n)));
const namePair=(roots:number)=>["七對","豪華七對","雙豪七對","三豪七對"][roots];

export function districtScore(id:RuleId,s:Pattern,p:Player,g:Game,win:Tile,tsumo:boolean):HandValue|null {
  const {types,pair,sequences:seq,triplets:tri,kans}=s;
  const pairs=s.special==="pairs", pung=s.special==="normal" && !seq.length;
  const sizes=suitSizes(types), max=Math.max(...sizes), colors=sizes.filter(Boolean).length;
  const pure=max===types.length, mixed=colors===1 && !pure;
  const hard=p.flowers?.length??0, closed=p.melds.every(m=>!m.open);
  const roots=[...new Set(types)].filter(t=>copies(types,t)===4 && !kans.includes(t)).length;
  const sky=tsumo && g.firstCycle && !p.discards.length && !p.melds.length;
  const rob=!tsumo && !!g.robKan, kongDraw=tsumo && !!g.afterKan, cannon=!tsumo && !rob && !!g.afterKan;
  const yaku:string[]=[];
  let han=0;
  function add(label:string,n:number){ if(n){han+=n;yaku.push(label+" "+n);} }
  function twice(label:string){han*=2;yaku.push(label+" ×2");}
  const fixed=(label:string,value:number)=>({han:value,yaku:[label+" "+value]});
  switch(id){
    case "kunming":{
      if(sky && g.dealer===p.seat && !g.turn)return fixed("天胡",12);
      if(pairs && roots>=2)return fixed("雙龍七對",8);
      if(pairs && roots)return fixed("龍七對",4);
      if(pure)return fixed("清一色",4);
      if(kongDraw)return fixed("槓上花",4);
      if(tsumo && !g.wall.length)return fixed("海底撈月",4);
      if(pairs)return fixed("七對",2);
      if(s.special==="scattered")return types.filter(t=>t>=27).length===7?fixed("七星",2):fixed("軟爛",1);
      return s.special==="terminals"?fixed("么牌",1):fixed("平胡",0);
    }
    case "hainan":{
      const seat=(p.seat-g.dealer+4)%4, prevailing=Math.floor(g.round/4)%4;
      const gate=s.special==="orphans"?"十三幺":pairs?"七對":pure?"清一色":pung?"碰碰胡":
        closed?"門清":pair>=0 && pair<27 && [2,5,8].includes(rank(pair))?"二五八將":
        seq.length===4?"四順":p.flowers?.some(t=>t.type===34+seat || t.type===38+seat)?"正花":
        tri.includes(27+seat)?"門風刻":tri.includes(27+prevailing)?"令風刻":
        tri.some(t=>t>=31)?"三元刻":mixed?"混一色":"";
      if(!gate && !tsumo && !rob)return null;
      const value=s.special==="orphans"?13:kongDraw?3:tsumo || pairs || pure || pung?2:1;
      return {han:value,yaku:[(gate||"無番")+(kongDraw?"槓開":rob?"搶槓":tsumo?"自摸":"")+" "+value],liability:rob && !gate};
    }
    case "shaanxi":
      if(pair<0 || pair>=27 || ![2,5,8].includes(rank(pair)))return null;
      return fixed("二五八硬將"+(tsumo?"自摸":rob?"搶槓":"點胡"),tsumo?2:1);
    case "zhengzhou":
      return tsumo ? fixed(pairs?"七對自摸":"自摸",pairs?4:2):null;
    case "chifeng":
      if(pairs)add(namePair(roots),4*2**Math.min(roots,2));
      else if(s.special==="orphans")add("十三幺",8);
      else add(pung?"飄胡":"平胡",pung?2:1);
      if(kongDraw || cannon)twice(kongDraw?"槓開":"槓上炮");
      break;
    case "pingdu":{
      if(max<8)return null;
      const base=pairs?2*2**Math.min(roots,2):pure||pung?2:1;
      if(sky && base<5)add(p.seat===g.dealer?"天胡":"地胡",5);
      else add(pairs?namePair(roots):pure?"清一色":pung?"碰碰胡":"平胡",base);
      if(straight(seq))twice("一條龍");
      if(p.melds.length===4)twice("手把一");
      if(kongDraw)twice("槓上開花");
      if(tsumo && !g.lastSplit && g.wall.length===4)twice("海底撈");
      add("胡家槓分",p.melds.reduce((n,m)=>n+(m.kind==="kan"?(m.open?1:2):0),0));
      break;
    }
    case "hefei":{
      if(max<8)return null;
      add("底",15);
      add("超八枝",max-8);
      if(colors<3)add("缺門",2);
      if(sizes.filter(n=>n>=8).length===2)add("雙八枝",50);
      const meetings=[2,3,4,5,6,7,8].map(n=>types.filter(t=>rank(t)===n).length);
      add("會",meetings.reduce((sum,n)=>sum+(n>=10?100:Math.max(0,n-4)),0));
      add("暗刻",s.concealedTriplets.length);
      add("活",4*tri.filter(t=>!kans.includes(t) && seq.some(n=>n<=t && t<=n+2)).length);
      if(pairs)add(namePair(roots),roots>=2?100:roots?50:10);
      if(pure)add("清一色",100);
      if(tri.some(t=>rank(t)<=6 && tri.includes(t+1) && tri.includes(t+2)))add("三連坎",100);
      if(tsumo && s.concealedTriplets.length===4)add("四暗刻",100);
      const twins=[...new Set(seq)].filter(t=>copies(seq,t)>=2);
      if(tsumo && twins.length===2)add("雙暗雙龍子",100);
      else for(const t of twins)add("雙龍子",tsumo && t<=win.type && win.type<=t+2?10:4);
      if(g.lastSplit && tsumo)add("海底",15);
      if(sky)add(p.seat===g.dealer?"天胡":"地胡",p.seat===g.dealer?200:150);
      if(kongDraw)twice("槓開");
      break;
    }
    case "wuhu":{
      if(max<8 || s.special!=="normal")return null;
      const middle=!s.multiWait && seq.includes(win.type-1);
      const base=(tsumo?8:4)+(middle?2:0);
      const count=max+(middle?rank(win.type):0);
      const nuclei=tri.filter(t=>!kans.includes(t) && seq.some(n=>n<=t && t<=n+2)).length;
      const mouths=[mixed&&"混一色",pung&&"對對胡",straight(seq)&&"通天",!!nuclei&&"四核",kongDraw&&"槓開"].filter(Boolean);
      const direct=pure?"清一色":sky&&p.seat===g.dealer?"天胡":nuclei>=2?"雙四核":
        sizes.filter(n=>n>=8).length===2?"雙八支":"";
      const full=!!direct || mouths.length>=2;
      if(full){
        add((direct||mouths.join("、"))+"交牌",100);
        if(mouths.length>(direct?0:2))add("另有嘴子",50);
      }else{
        add((tsumo?"自摸":"點胡")+(middle?"壓檔":"")+"底",base);
        add("支番",tsumo?count:Math.ceil(count/2));
        if(mouths.length)add(String(mouths[0]),tsumo && !kongDraw?40:20);
      }
      add("槓分",p.melds.reduce((n,m)=>n+(m.kind==="kan"?(m.open?2:4):0),0));
      if(rob){han*=3;yaku.push("搶槓 ×3");}
      return {han,yaku,dealerExtra:full?0:base*(rob?3:1)};
    }
    case "nanjing":{
      if(sky && !g.turn && p.seat===g.dealer)return fixed("天胡",320);
      if(!tsumo && g.firstCycle && g.turn===1 && g.lastDiscard?.from===g.dealer)return fixed("地胡",280);
      const single=!s.multiWait && (pair===win.type || seq.includes(win.type-1) ||
        seq.some(t=>(rank(t)===1 && win.type===t+2)||(rank(t)===7 && win.type===t)));
      const soft=tri.filter(t=>t>=27 && !kans.includes(t)).length+Number(colors===2)+Number(single);
      const full=p.melds.length===4;
      if(hard<4 && p.melds.length && !pure && !mixed && !pung && !full && !kongDraw)return null;
      add("成牌",20);
      add("硬花",hard*2);
      add("軟花",soft*2);
      if(pairs)add(namePair(roots),(roots+1)*80);
      else if(!p.melds.length)add("門清",20);
      if(pure)add("清一色",60);
      if(mixed)add("混一色",40);
      if(pung)add("對對胡",40);
      if(full)add("全球獨釣",60);
      if(!hard && !soft)add("無花果",40);
      if(kongDraw)add("槓開",g.lastKong?.kind==="closed"?20:40);
      break;
    }
    case "suzhou":{
      const bonus=2*tri.filter(t=>t>=27).length+p.melds.reduce((n,m)=>n+(m.kind==="kan"?(m.open?1:2):0),0);
      const bare=!hard && !bonus;
      if(!closed && !bare && hard+bonus<(tsumo?3:4))return null;
      add("成牌",5);
      add("風刻及槓花",bonus);
      add(pairs?"七對硬花加倍":"硬花",hard*(pairs?2:1));
      if(bare)add("大門清",10);
      else if(closed && !pairs)add("小門清",5);
      if(pairs)add("七小對",15);
      if(pure)add("清一色",10);
      if(mixed)add("混一色",5);
      if(pung)add("對對胡",5);
      if(tsumo && (g.afterKan || g.afterFlower))add("槓花開",5);
      if(p.melds.length===4)twice("大吊車");
      break;
    }
    case "liuzhou":{
      const scattered=s.special==="scattered";
      const stars=scattered && types.filter(t=>t>=27).length===7;
      const high=(pure && (pairs || pung)) || !colors;
      const big=high || pure || stars || pairs || pung;
      const name=stars?"七星爛":scattered?"散牌十三幺":
        (!colors?"字一色":pure?"清一色":"")+(pairs?"七對":pung?"碰碰和":pure?"":"平和");
      const base=big?(high?2:1)*(tsumo?15:35):scattered?(tsumo?3:8):(tsumo?2:5);
      add(name,base);
      if(rob || kongDraw || cannon)twice(rob?"搶槓":kongDraw?"槓開":"槓炮");
      return {han,yaku,dealerExtra:big?0:han===base?2:4};
    }
    case "guiyang":{
      const value=pairs?(roots?10:7):pung?5:0;
      if(!tsumo && !rob && !cannon && !value && !pure && !kans.length)return null;
      add((pure?"清":"")+(pairs?(roots?"龍七對":"七對"):pung?"大對":pure?"一色":"平胡"),
        (pure?10:0)+value || 1);
      if(rob)yaku.push("搶豆包三份");
      if(cannon)yaku.push("熱炮");
      break;
    }
    case "shenzhen":
      return tsumo || rob?fixed((pairs?"七對":"推倒胡")+(rob?"搶槓":"自摸"),2):null;
    case "zhuanzhuan":
      add(tsumo?"自摸":rob?"搶槓":"點胡",tsumo?2:1);
      if(tsumo)add("一根筋",kans.length);
      break;
    default:return null;
  }
  return {han,yaku};
}
