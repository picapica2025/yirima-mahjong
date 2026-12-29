import {test} from "node:test";
import assert from "node:assert/strict";
import {applyAction, createLobby, joinLobby, publicView} from "../lib/game.ts";
import {payment,scoreWin} from "../lib/scoring.ts";
import {deckSize, editions, preset, readRules, ruleIds} from "../lib/variants.ts";
import {localMatches,regions} from "../lib/regions.ts";
import {localKong,localDraw,settleChickens} from "../lib/settlement.ts";
import {botMove} from "../lib/bots.ts";
import {offerGold,jokerAfter} from "../lib/table.ts";
import {completes} from "../lib/patterns.ts";

let serial=1000;
test("每種地方桌恰有一個分類，繁簡、空格、麻將字尾均可搜尋",()=>{
  const listed=Object.values(regions).flat(),local=ruleIds.filter(id=>editions[id].group==="地方");
  assert.deepEqual([...listed].sort(),local.sort());
  for(const id of local)assert.ok(localMatches(editions[id].label,"華東").includes(id));
  assert.deepEqual(localMatches(" 贵阳 捉鸡麻将 ","華東"),["guiyang"]);
  assert.deepEqual(localMatches("合肥斬幺九","北方"),["hefei"]);
  assert.deepEqual(localMatches("安徽麻將","北方"),["hefei","wuhu"]);
  assert.deepEqual(localMatches("青岛平度","中西部"),["pingdu"]);
  assert.deepEqual(localMatches("無此城市","北方"),[]);
});
const tiles=arr=>arr.map(type=>({type,id:serial++}));
const meld=(type,kind="pon",open=true,from=2)=>({kind,open,from,tiles:tiles(Array(kind==="kan"?4:3).fill(type))});
const act=(s,i,type,rest={})=>applyAction(s,"s"+i,{type,...rest});
function desk(id){
  const s=createLobby("TEST23","東","s0",{id});
  for(let i=1;i<4;i++)joinLobby(s,"P"+i,"s"+i);
  act(s,0,"start");
  return s;
}
function fixture(id,wall=[6,10,14,18,19,22,24,26]){
  const s=desk(id);
  for(const p of s.players){p.hand=[];p.flowers=[];p.melds=[];p.discards=[];}
  Object.assign(s.game,{firstCycle:false,turn:12,wall:tiles(wall),phase:"discard",
    grabGold:undefined,claimOptions:{},claimResponses:{},claimDeadline:undefined});
  return s;
}
function set(s,i,hand){
  const p=s.players[i];
  p.hand=tiles(hand);
  s.game.current=i;
  s.game.lastDrawnId=p.hand.at(-1).id;
  return p;
}
const self=(s,i,h)=>{set(s,i,h);act(s,i,"tsumo");return s.game.result.winners[0];};
const discard=(s,i)=>act(s,i,"discard",{tileId:s.players[i].hand.at(-1).id});
const scores=s=>s.players.map(p=>p.score);
function score(id,types,{tsumo=true,melds=[],flowers=[],game={},player={}}={}){
  const hand=tiles(types),win=hand.at(-1);
  const p={hand:tsumo?hand:hand.slice(0,-1),seat:1,melds,discards:[],flowers:tiles(flowers),...player};
  const g={dealer:0,round:0,wall:tiles([13,4,21,18,11]),...game};
  return scoreWin(preset(id),p,g,win,tsumo);
}
const sample=[1,2,3,4,5,6,7,7,10,11,12,23,24,25];
const allSuits=[0,1,2,3,4,5,24,25,26,11,12,13,22,22];
test("八張提示含槓的第四張；不向其他座位與未入座者洩漏過胡資料",()=>{
  const s=fixture("pingdu"),p=set(s,0,[0,1,2,3,9,10,11,22,23,24,29]);
  p.melds=[meld(7,"kan")];
  p.passedRon=[-1];
  assert.match(publicView(s,"s0").handNote,/萬 8 張，已滿八張.*過胡/);
  assert.doesNotMatch(publicView(s,"s2").handNote,/萬 8|過胡/);
  assert.equal(publicView(s).handNote,undefined);
  assert.equal(publicView(s,"s2").players[0].passedRon,undefined);
  const action=botMove(p,s.rules,s.game,[{type:"discard",tileIds:[p.hand[0].id,p.hand.at(-1).id]}]);
  assert.equal(action.tileId,p.hand.at(-1).id);
});
test("練習桌保留唯一的二五八硬將，但胡牌仍應優先",()=>{
  const s=fixture("shaanxi"),p=set(s,1,[1,1,2,3,4,5,6,7,12,13,14,24,25]);
  const turn={lastDiscard:{tile:tiles([1])[0]}};
  const pon={type:"claim",kind:"pon",consumeIds:p.hand.slice(0,2).map(t=>t.id)};
  assert.equal(botMove(p,s.rules,turn,[pon]).type,"pass");
  assert.equal(botMove(p,s.rules,turn,[pon,{type:"claim",kind:"ron"}]).kind,"ron");
});
const pairs=[0,0,3,3,6,6,10,10,14,14,20,20,25,25];
const flowers=[34,35,36,37,38];
const small=[0,1,2,9,10,11,18,19,20,5,5];

test("十二種地方桌：總張數、花種、特殊門檻、不可用客戶端覆寫",()=>{
  for(const [id,count] of Object.entries({shaanxi:108,zhengzhou:108,pingdu:136,chifeng:136,hefei:84,wuhu:112,nanjing:144,suzhou:152,zhuanzhuan:108,shenzhen:136,liuzhou:136,guiyang:108})){
    const s=desk(id),pool=[...s.game.wall,...s.players.flatMap(p=>[...p.hand,...p.flowers])];
    assert.equal(deckSize(s.rules),count);
    assert.equal(new Set(pool.map(t=>t.id)).size,count);
    assert.equal(readRules({id,chi:true}),null);
    if(id==="hefei")assert.ok(pool.every(t=>t.type<27 && t.type%9!==0 && t.type%9!==8));
    if(id==="wuhu")assert.equal(pool.filter(t=>t.type===33).length,4);
    if(["suzhou","nanjing"].includes(id))assert.equal(pool.filter(t=>t.type>=31).length,id==="suzhou"?28:20);
  }
});
test("同一副牌達八張／未達，合肥、蕪湖、平度三種收付",()=>{
  for(const [id,n] of [["hefei",15],["wuhu",16],["pingdu",1]]){
    assert.equal(score(id,sample).han,n);
    assert.equal(score(id,[...sample.slice(0,6),16,16,...sample.slice(8)]),null);
  }
  assert.equal(score("hefei",[0,1,2,...sample.slice(3)]),null);
  assert.equal(score("hefei",sample,{game:{afterKan:true}}).han,30);
  assert.equal(score("hefei",sample,{game:{lastSplit:true}}).han,30);
  assert.equal(score("pingdu",sample,{game:{afterKan:true}}).han,2);
});
test("陝西硬將所有牌型都要二五八；自摸逐筆涉莊翻倍",()=>{
  const s=fixture("shaanxi");
  assert.equal(score("shaanxi",pairs),null);
  assert.equal(score("shaanxi",[...allSuits.slice(0,12),23,23]),null);
  assert.equal(score("shaanxi",[0,0,0,1,1,1,2,2,2,7,7,7,5,5]),null);
  assert.deepEqual(self(s,1,allSuits).payments,[4,0,2,2]);
  assert.deepEqual(scores(s),[-4,8,-2,-2]);
});

test("鄭州自摸：拒絕接炮及搶槓、七對翻倍，補槓退給原供牌者",()=>{
  const s=fixture("zhengzhou");
  assert.equal(score("zhengzhou",pairs,{tsumo:false,game:{robKan:true}}),null);
  const p=set(s,0,[11,23,19,15,4,6,1,9,11,18,20]);
  p.melds=[meld(20)];
  act(s,0,"added",{tileType:20});
  assert.deepEqual(scores(s),[1,0,-1,0]);
  localDraw(s);
  assert.deepEqual(scores(s),[0,0,0,0]);
  assert.equal(self(fixture("zhengzhou"),1,pairs).points,12);
});
test("赤峰炮家包付：莊放、閒放與自摸分別核對",()=>{
  const pay=(from,i)=>payment(preset("chifeng"),{dealer:0},1,1,i,from);
  assert.equal(pay(2,2),5);
  assert.equal(pay(0,0),6);
  assert.equal(pay(2,0),0);
  assert.equal(pay(undefined,0),4);
  assert.equal(pay(undefined,3),2);
  assert.equal(score("chifeng",[0,0,0,0,5,5,5,5,8,8,18,18,21,21]).han,16);
  assert.equal(score("chifeng",[0,8,9,17,18,26,27,28,29,30,31,32,33,33]).han,8);
});
test("蕪湖嵌五：支番有奇數進位，涉莊另加底番",()=>{
  const cards=[0,1,2,5,6,7,4,4,10,11,12,21,23,22];
  const s=fixture("wuhu");
  assert.equal(score("wuhu",cards,{tsumo:false}).han,13);
  assert.deepEqual(self(s,1,cards).payments,[33,0,23,23]);
});

test("南京：軟花不能湊起胡門檻；四硬花門清混一色單釣為90",()=>{
  assert.equal(score("nanjing",small,{melds:[meld(7)],flowers:flowers.slice(0,3)}),null);
  assert.equal(score("nanjing",small,{melds:[meld(7)],flowers:flowers.slice(0,4)}).han,30);
  const mixed=[0,1,2,2,3,4,3,4,5,5,6,7,27,27];
  assert.equal(score("nanjing",mixed,{flowers:flowers.slice(0,4)}).han,90);
  assert.equal(payment(preset("nanjing"),{robKan:true},90,1,2,2),270);
});
test("蘇州：三花自摸、四花放銃；清七對五硬花、每家40",()=>{
  const open={melds:[meld(7)],flowers:flowers.slice(0,3)};
  assert.equal(score("suzhou",small,open).han,8);
  assert.equal(score("suzhou",small,{...open,tsumo:false}),null);
  assert.equal(score("suzhou",small,{...open,flowers:flowers.slice(0,4),tsumo:false}).han,9);
  assert.equal(score("suzhou",[0,0,1,1,3,3,4,4,5,5,7,7,8,8],{flowers}).han,40);
});
test("合肥：禁吃碰明槓，仍允許暗槓；最後四張只自摸",()=>{
  const s=fixture("hefei");
  set(s,0,[19,19,19,19,4,4,6,11,7,13,10,14,21,15]);
  const opts=()=>publicView(s,"s0").availableActions;
  assert.ok(opts().some(c=>c.type==="ankan"));
  s.game.wall=tiles([25,6,7,24]);
  assert.ok(!opts().some(c=>c.type==="ankan"));
  s.players[1].hand=tiles(sample.slice(0,13));
  discard(s,0);
  assert.equal(s.status,"round-end");
  assert.equal(s.game.result.winners[0].seat,1);
  assert.equal(s.game.result.winners[0].han,30);
  assert.equal(s.game.wall.length,3);
  assert.equal(s.players[1].discards.length,0);
});

test("湖南轉轉：六鳥全空、全中、兩鳥加槓，亮牌必為原牆尾六張",()=>{
  for(const [birdTypes,points] of [[[1,2,3,5,6,7],8],[[0,4,8,9,13,17],14]]){
    const s=fixture("zhuanzhuan",[4,22,...birdTypes]);
    const ids=s.game.wall.slice(-6).map(t=>t.id);
    const w=self(s,0,allSuits);
    assert.equal(w.points,3*points);
    assert.deepEqual(w.bonusTiles.map(t=>t.id),ids);
  }
  const s=fixture("zhuanzhuan",[15,5,0,4,1,2,3,5]);
  const p=set(s,0,[23,23,23,23,...small.slice(0,10)]);
  const last=s.game.wall.slice(-6);
  act(s,0,"ankan",{tileType:23});
  assert.deepEqual(s.game.wall.slice(-6),last);
  assert.equal(p.hand.at(-1).type,5);
  act(s,0,"tsumo");
  assert.equal(s.game.result.winners[0].points,15);
});
test("深圳：馬隨莊位轉，搶槓可胡，普通接銃不可，直槓開花包付",()=>{
  const s=fixture("shenzhen",[33,4,9,19,11]);
  s.game.dealer=2;
  assert.equal(score("shenzhen",pairs,{tsumo:false}),null);
  assert.ok(score("shenzhen",pairs,{tsumo:false,game:{robKan:true}}));
  assert.deepEqual(self(s,3,pairs).payments,[4,4,4,0]);
  const open=fixture("shenzhen",[27,0,9,19,11]);
  Object.assign(open.game,{lastKong:{owner:0,kind:"open",from:2},afterKan:true});
  assert.deepEqual(self(open,0,allSuits).payments,[0,0,18,0]);
});
test("柳州：散牌十三幺不是國標十三幺，七星爛和清七對分列",()=>{
  const spread=[0,3,7,10,14,17,20,24,27,28,29,30,31,32];
  assert.equal(score("liuzhou",spread).han,3);
  assert.equal(score("liuzhou",spread,{tsumo:false}).han,8);
  assert.equal(score("liuzhou",[...spread.slice(0,7),33,...spread.slice(8)]).han,15);
  assert.equal(score("liuzhou",[0,8,9,17,18,26,27,28,29,30,31,32,33,33]),null);
  assert.deepEqual(self(fixture("liuzhou"),1,spread).payments,[5,0,3,3]);
  assert.equal(score("liuzhou",[0,0,1,1,3,3,4,4,5,5,7,7,8,8],{tsumo:false}).han,70);
});

test("貴陽：無豆平胡須自摸，熱炮燒豆，翻九索金雞翻倍不重複算",()=>{
  assert.equal(score("guiyang",allSuits,{tsumo:false}),null);
  assert.equal(score("guiyang",allSuits,{tsumo:false,game:{afterKan:true}}).han,1);
  assert.equal(score("guiyang",pairs).han,7);
  const s=fixture("guiyang",[26,7]);
  localKong(s,s.players[0],"closed");
  s.game.afterKan=true;
  s.players[1].hand=tiles([18]);
  s.players[0].hand=tiles([18]);
  settleChickens(s,{seat:3,from:0,yaku:[]});
  assert.deepEqual(scores(s),[-2,6,-2,-2]);
});
test("貴陽：被碰的頭一索只算副露，責任雞另補一分",()=>{
  const s=fixture("guiyang",[9,13]);
  const pon=meld(18);
  s.game.firstChicken={seat:0,id:pon.tiles[0].id};
  s.players[0].discards.push({tile:pon.tiles[0],called:true});
  s.players[1].melds.push(pon);
  settleChickens(s,{seat:2,from:3,yaku:[]});
  assert.deepEqual(scores(s),[-4,10,-3,-3]);
});
test("陝西同張過胡，青島全過，解除前都不影響自摸",()=>{
  for(const [id,passed] of [["shaanxi",[1]],["pingdu",[-1]]]){
    const player={passedRon:passed};
    assert.equal(score(id,sample,{tsumo:false,player})!==null,id==="shaanxi");
    assert.equal(score(id,sample,{tsumo:false,player:{passedRon:[25]}}),null);
    assert.ok(score(id,sample,{player}));
  }
});
test("南京與長沙：莊家起手天胡、接第一打地胡，碰槓後不再算",()=>{
  const hand=[...allSuits.slice(0,12),23,23];
  for(const [id,heaven,earth] of [["changsha",1,1],["nanjing",320,280]]){
    const first={turn:0,firstCycle:true};
    assert.equal(score(id,hand,{player:{seat:0},game:first}).han,heaven);
    const game={...first,turn:1,lastDiscard:{from:0}};
    assert.equal(score(id,hand,{tsumo:false,game}).han,earth);
    const later=score(id,hand,{tsumo:false,game:{...game,firstCycle:false}});
    assert.ok(!later || !later.yaku.join("、").includes("地胡"));
  }
});
test("蘇州大門清例外：只有數牌碰且無花、風刻、槓才行",()=>{
  assert.equal(score("suzhou",small,{melds:[meld(7)]}).han,15);
  assert.equal(score("suzhou",small,{melds:[meld(7)],flowers:[34]}),null);
  assert.equal(score("suzhou",small,{melds:[meld(27)]}),null);
  assert.equal(score("suzhou",small,{melds:[meld(7,"kan")]}),null);
});
test("深圳首巡四人跟莊只付一次，流局退槓不退跟莊，碰槓打斷",()=>{
  for(const allowed of [true,false]){
    const s=fixture("shenzhen",[1,1,1,2]);
    Object.assign(s.game,{turn:0,firstCycle:allowed});
    set(s,0,[1]);
    for(let i=0;i<4;i++){
      if(i)act(s,i,"draw");
      discard(s,i);
    }
    act(s,0,"draw");
    discard(s,0);
    assert.deepEqual(scores(s),allowed?[-3,1,1,1]:[0,0,0,0]);
    assert.equal(s.game.result.adjustments.length,Number(allowed));
  }
});
test("湖南轉轉：雙響共用同六鳥，四家分差含每筆鳥分",()=>{
  const s=fixture("zhuanzhuan",[18,0,4,2,3,5,6]);
  set(s,0,[22]);
  s.players[1].hand=tiles(allSuits.slice(0,-1));
  s.players[2].hand=tiles([1,2,3,4,5,6,9,10,11,19,20,21,22]);
  discard(s,0);
  act(s,2,"claim",{kind:"ron"});
  act(s,1,"claim",{kind:"ron"});
  const [a,b]=s.game.result.winners;
  assert.equal(a.seat,1);
  assert.deepEqual(a.bonusTiles,b.bonusTiles);
  assert.deepEqual(scores(s),[-6,3,3,0]);
});
test("長沙：尾張自摸用胡張作一鳥，不能把摸完後的空牆當兩鳥",()=>{
  const s=fixture("changsha",[]);
  const w=self(s,1,allSuits);
  assert.deepEqual(w.bonusTiles,[w.tile]);
  assert.ok(w.yaku.includes("海底撈月"));
  assert.deepEqual(w.payments,[14,0,6,6]);
});

function tjValue(types,first=31,game={}){
  const hand=tiles(types);
  const r={...preset("tianjin"),joker:first,secondJoker:jokerAfter("beijing",first)};
  return scoreWin(r,{hand,melds:[],seat:1,discards:[]},game,hand.at(-1),true);
}

test("天津雙混：本混、下混都不打不槓，九、北、白和發的循環",()=>{
  const s=desk("tianjin");
  assert.equal(s.rules.joker,s.game.indicator.type);
  assert.equal(s.rules.secondJoker,jokerAfter("beijing",s.rules.joker));
  assert.deepEqual([8,17,26,30,31,33,32].map(t=>jokerAfter("beijing",t)),[0,9,18,27,33,32,31]);
  Object.assign(s.rules,{joker:31,secondJoker:33});
  const p=set(s,0,[31,31,31,33,33,33,33,3,4,9,10,18,20,26]);
  const options=publicView(s,"s0").availableActions;
  assert.equal(options.find(o=>o.type==="discard").tileIds.length,7);
  assert.ok(!options.some(o=>o.type==="ankan"));
  for(const t of [p.hand[0],p.hand[3]])assert.throws(()=>act(s,0,"discard",{tileId:t.id}),/不能打/);
  assert.equal(scoreWin(s.rules,p,s.game,p.hand.at(-1),false),null);
  assert.equal(tjValue(pairs),null);
});

test("天津：捉五龍、槓開、混吊和混龍不重用同一張混",()=>{
  const dragon=[0,1,2,3,5,6,7,8,9,10,11,20,20,4];
  assert.equal(tjValue(dragon).han,14); // 無混 ×2
  assert.equal(tjValue(dragon,31,{afterKan:true}).han,28);
  assert.equal(tjValue(dragon,0).han,14); // 本混龍，兩混已用在龍中
  assert.equal(tjValue([0,1,2,3,5,6,7,8,9,10,11,20,31,4]).han,7);
  assert.equal(tjValue([0,1,2,3,4,5,6,7,8,9,10,11,31,20]).han,8);
  const dbl=tjValue([0,1,2,3,4,5,6,7,8,20,20,31,33,4]);
  assert.equal(dbl.han,14);
  assert.match(dbl.yaku.join(),/雙混吊/);
  const edge=Array(34).fill(0);
  edge[8]=edge[30]=1;
  assert.equal(completes(edge,3,1,true),true);
  assert.equal(completes(edge,2,1,true),false);
  assert.deepEqual(edge.filter(Boolean),[1,1]);
});

test("天津：碰後不可只餘混；摸到全混可直接自摸，禁止空出牌",()=>{
  const s=fixture("tianjin");
  Object.assign(s.rules,{joker:31,secondJoker:33});
  const p=set(s,1,[31,33,7,7]);
  p.melds=[meld(11),meld(15),meld(17)];
  set(s,0,[7]);discard(s,0);
  assert.equal(s.game.phase,"draw");
  p.melds.push(meld(20));p.hand=tiles([31]);s.game.wall.unshift(...tiles([33]));
  act(s,1,"draw");
  assert.deepEqual(publicView(s,"s1").availableActions.map(a=>a.type),["tsumo"]);
  act(s,1,"tsumo");
  assert.deepEqual(scores(s),[-2,6,-2,-2]);
});

// Keep a real 144-tile inventory. Start with two simultaneous claimants.
function goldDesk(){
  const s=fixture("fuzhou");
  const g=s.game;
  const full=tiles([...Array.from({length:136},(_,i)=>i>>2),34,35,36,37,38,39,40,41]);
  const take=t=>{
    const i=full.findIndex(v=>v.type===t);
    assert.ok(i>=0);
    return full.splice(i,1)[0];
  };
  g.indicator=take(26);s.rules.joker=26;
  s.players[0].hand=[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,24].map(take);
  s.players[1].hand=[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,16].map(take);
  s.players[2].hand=[0,0,1,2,3,4,4,9,9,10,15,17,19,20,22,23].map(take);
  s.players[3].hand=[1,2,3,5,5,6,7,8,10,11,16,18,18,20,24,25].map(take);
  Object.assign(g,{firstCycle:true,turn:0,wall:full,lastDrawnId:s.players[0].hand.at(-1).id,current:0});
  offerGold(s);
  assert.deepEqual(Object.keys(g.claimOptions),["0","1"]);
  return s;
}
function conservedGold(s){
  const list=[...s.game.wall,...(s.game.indicator?[s.game.indicator]:[]),
    ...s.players.flatMap(p=>[...p.hand,...p.discards.map(d=>d.tile),...p.flowers])];
  assert.equal(list.length,144);
  assert.equal(new Set(list.map(t=>t.id)).size,144);
  assert.equal(scores(s).reduce((a,b)=>a+b),0);
}

test("福州：開金可搶，莊優先；回應暫存、實體牌、四家收付與連莊",()=>{
  let s=goldDesk();
  const g=s.game,out=s.players[0].hand.at(-1),gold=g.indicator;
  assert.ok(!g.lastDiscard);
  assert.equal(publicView(s,"s2").availableActions.length,0);
  assert.ok(!publicView(s,"s2").game.claimOptions);
  assert.throws(()=>act(s,0,"claim",{kind:"ron",consumeIds:[gold.id]}),/不符合/);
  act(s,1,"claim",{kind:"ron"});
  conservedGold(s);
  s=JSON.parse(JSON.stringify(s));
  assert.equal(publicView(s,"s1").availableActions.length,0);
  act(s,0,"claim",{kind:"ron",consumeIds:[out.id]});
  conservedGold(s);
  const w=s.game.result.winners[0];
  assert.equal(s.game.result.title,"搶金");
  assert.ok(w.goldWin && w.seat===0);
  assert.equal(w.tile.id,gold.id);
  assert.equal(s.players[0].discards[0].tile.id,out.id);
  assert.ok(!s.game.indicator);
  assert.deepEqual(scores(s),[60,-20,-20,-20]);
  assert.equal(s.game.result.dealerContinues,true);
  act(s,0,"next-round");
  assert.equal(s.game.honba,1);
  assert.equal(s.game.dealer,0);
  conservedGold(s);
});

test("福州：閒家搶金不碰莊手；全過、逾時均保留開金與莊家摸牌",()=>{
  const s=goldDesk();
  const dealer=s.players[0].hand.map(t=>t.id);
  act(s,0,"pass");act(s,1,"claim",{kind:"ron"});
  assert.deepEqual(s.players[0].hand.map(t=>t.id),dealer);
  assert.equal(s.players[1].hand.length,17);
  assert.deepEqual(scores(s),[-20,60,-20,-20]);
  conservedGold(s);
  for(const timeout of [true,false]){
    const d=goldDesk(),g=d.game;
    const before=g.lastDrawnId,old=publicView(d,"s0").prompt;
    if(timeout){g.claimDeadline=1;act(d,1,"tick");}
    else {act(d,0,"pass");act(d,1,"pass");}
    assert.equal(g.phase,"discard");
    assert.equal(g.indicator.type,26);
    assert.equal(g.lastDrawnId,before);
    assert.equal(g.current,0);
    assert.throws(()=>act(d,0,"claim",{kind:"ron",prompt:old}),/已更新/);
    conservedGold(d);
  }
});
test("福州：三金倒無需牌型，金雀、金龍、花套、槓分及連莊逐項計入",()=>{
  const s=fixture("fuzhou"),g=s.game;
  s.rules.joker=26;
  const p=set(s,0,[0,0,2,2,4,8,10,11,12,14,16,17,23,24,26,26,26]);
  const check=()=>scoreWin(s.rules,p,g,p.hand.at(-1),true);
  assert.equal(check().han,18);
  assert.match(check().yaku.join(),/三金倒/);
  p.hand=tiles([0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,26,26]);
  assert.equal(check().han,20);
  assert.match(check().yaku.join(),/金雀/);
  p.hand=tiles([0,1,2,3,4,5,6,7,8,9,10,11,14,14,26,26,26]);
  assert.equal(check().han,48);
  assert.match(check().yaku.join(),/金龍/);
  p.hand=tiles([0,1,2,3,4,5,6,7,8,14,14]);
  p.melds=[meld(11,"kan"),meld(19,"kan",false)];
  p.flowers=tiles([27,27,27,27,28,28,34,35,36,37,38,39,40,41]);
  g.honba=2;
  assert.equal(check().han,(3+14+6+3+4)*2);
  assert.match(check().breakdown.join(),/成套 6/);
});

test("昆明：軟爛、七星、么牌、龍七與天胡只取最高番",()=>{
  const a=[0,3,7,9,12,17,18,22,26,27,28,29,30,31];
  assert.equal(score("kunming",a).han,1);
  assert.equal(score("kunming",[0,3,7,9,12,17,26,27,28,29,30,31,32,33]).han,2);
  assert.equal(score("kunming",[0,0,8,9,17,18,26,27,27,28,29,30,31,32]).han,1);
  assert.equal(score("kunming",[0,1,...a.slice(2)]),null);
  assert.equal(score("kunming",[0,0,8,9,17,18,26,27,27,28,29],{melds:[meld(32)]}),null);
  assert.equal(score("kunming",sample).han,0);
  assert.equal(score("kunming",sample,{game:{wall:[]}}).han,4);
  assert.equal(score("kunming",sample,{tsumo:false,game:{wall:[]}}).han,0);
  const dbl=[0,0,0,0,1,1,1,1,4,4,6,6,8,8];
  assert.equal(score("kunming",dbl,{game:{afterKan:true}}).han,8);
  assert.equal(score("kunming",dbl,{game:{dealer:1,firstCycle:true,turn:0}}).han,12);
  assert.equal(score("kunming",dbl,{game:{dealer:1,firstCycle:true,turn:4}}).han,8);
});
test("昆明：點炮雙份，兩胡家不互付，多響砲家接莊，單響胡家接莊",()=>{
  for(const multi of [true,false]){
    const s=fixture("kunming");
    set(s,1,sample.slice(0,-1));
    if(multi)set(s,2,[0,0,3,3,6,6,10,10,14,14,20,20,25]);
    set(s,3,[25]);discard(s,3);
    if(multi)act(s,2,"claim",{kind:"ron"});
    act(s,1,"claim",{kind:"ron"});
    assert.deepEqual(scores(s),multi?[-3,3,6,-6]:[-1,4,-1,-2]);
    assert.match(s.game.wins[0].receipt,/按 1 付/);
    if(multi)assert.deepEqual(s.game.wins[1].payments,[2,0,0,4]);
    act(s,0,"next-round");
    assert.equal(s.game.dealer,multi?3:1);
  }
});
test("昆明：過 0 番須加番，吃碰重置；槓後放炮只退最後一槓，流局保留",()=>{
  const s=fixture("kunming");
  const p=set(s,1,sample.slice(0,-1));
  set(s,3,[25]);discard(s,3);
  act(s,1,"pass");
  assert.equal(p.passedValue,0);
  assert.equal(scoreWin(s.rules,p,s.game,tiles([25])[0],false),null);
  p.hand=tiles(pairs.slice(0,-1));
  assert.equal(scoreWin(s.rules,p,s.game,tiles([25])[0],false).han,2);
  s.game.wall.unshift(...tiles([3]));
  act(s,0,"draw");discard(s,0);
  const pon=publicView(s,"s1").availableActions.find(a=>a.kind==="pon");
  act(s,1,"claim",{kind:"pon",consumeIds:pon.consumeIds});
  assert.equal(p.passedValue,undefined);
  const k=fixture("kunming");
  localKong(k,k.players[0],"open",3);localKong(k,k.players[0],"closed");
  assert.deepEqual(scores(k),[9,-3,-3,-3]);
  k.game.afterKan=true;
  set(k,1,sample.slice(0,-1));set(k,0,[25]);discard(k,0);
  act(k,1,"claim",{kind:"ron"});
  assert.deepEqual(scores(k),[1,3,-2,-2]);
  assert.deepEqual(k.game.kongLedger.map(e=>!!e.refunded),[false,true]);
  const d=fixture("kunming");
  localKong(d,d.players[1],"closed");localDraw(d);
  assert.deepEqual(scores(d),[-2,6,-2,-2]);
});

const noGate=[0,1,2,9,10,11,18,19,20,3,3];
test("海南：番只開放接炮，正花隨座次、令風依局數，不重複倍增",()=>{
  const value=(t,flowers=[],game={})=>score("hainan",noGate,{tsumo:false,melds:[meld(t)],flowers,game});
  assert.equal(value(12),null);
  assert.equal(value(12,[34,38]),null);
  assert.equal(value(12,[35]).han,1);
  assert.equal(value(12,[39]).han,1);
  assert.equal(value(12,[39],{dealer:1}),null);
  assert.equal(value(27,[],{round:0}).han,1);
  assert.equal(value(27,[],{round:4}),null);
  assert.equal(value(28,[],{round:4}).han,1);
  assert.equal(value(29,[],{round:8}).han,1);
  assert.equal(value(31,[35,39]).han,1);
  assert.equal(score("hainan",noGate,{melds:[meld(12)]}).han,2);
  assert.equal(score("hainan",[...noGate.slice(0,9),4,4],{melds:[meld(12)],tsumo:false}).han,1);
  assert.equal(score("hainan",pairs,{game:{afterKan:true}}).han,3);
  assert.equal(score("hainan",[0,8,9,17,18,26,27,28,29,30,31,32,33,33]).han,13);
});
test("海南：無番搶補槓時單家包付，有番按點炮付，搶走第四張仍保留碰",()=>{
  for(const gate of [false,true]){
    const s=fixture("hainan",Array(18).fill(16));
    const p=set(s,1,[0,1,2,9,10,11,18,19,6,6]);
    p.melds=[meld(14)];p.flowers=gate?tiles([35]):[];
    const q=set(s,0,[20]);q.melds=[meld(20)];
    act(s,0,"added",{tileType:20});
    act(s,1,"claim",{kind:"ron"});
    assert.deepEqual(scores(s),gate?[-2,4,-1,-1]:[-3,3,0,0]);
    assert.equal(q.melds[0].kind,"pon");
    assert.equal(q.discards[0].tile.type,20);
    assert.equal(q.hand.length,0);
  }
});
test("海南：同家三道雙向包牌，兩道不包，流局不跳令",()=>{
  for(const side of [0,1,2]){
    const s=fixture("hainan",Array(18).fill(16));
    if(side===1){
      const p=set(s,1,[18,19,4,4]);
      p.melds=[meld(7,"pon",true,0),meld(9,"pon",true,0),meld(14,"pon",true,0)];
    }else set(s,1,[0,1,2,9,10,11,18,19,4,4,7,7,7]);
    const q=set(s,0,[20]);
    if(side!==1)q.melds=[meld(15,"pon",true,1),meld(21,"pon",true,1),meld(13,"pon",true,side===2?2:1)];
    discard(s,0);act(s,1,"claim",{kind:"ron"});
    assert.deepEqual(scores(s),side===2?[-2,4,-1,-1]:[-3,3,0,0]);
  }
  const s=fixture("hainan",Array(15).fill(16));
  s.game.round=15;set(s,3,[5]);discard(s,3);
  assert.equal(s.status,"round-end");
  act(s,0,"next-round");
  assert.equal(s.game.round,15);assert.equal(s.game.honba,1);
});
