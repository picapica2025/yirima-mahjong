import {test} from "node:test";
import assert from "node:assert/strict";
import {applyAction, createLobby, joinLobby, publicView} from "../lib/game.ts";
import {payment,scoreWin} from "../lib/scoring.ts";
import {deckSize, editions, preset, readRules, ruleIds} from "../lib/variants.ts";
import {localMatches,regions} from "../lib/regions.ts";
import {localKong,localDraw,settleChickens} from "../lib/settlement.ts";
import {botMove} from "../lib/bots.ts";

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
  Object.assign(s.game,{firstCycle:false,turn:12,wall:tiles(wall),phase:"discard"});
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
