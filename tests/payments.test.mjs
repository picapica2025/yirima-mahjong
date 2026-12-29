import {test} from "node:test";
import assert from "node:assert/strict";
import {applyAction, createLobby, joinLobby, publicView} from "../lib/game.ts";
import {scoreWin} from "../lib/scoring.ts";
import {scoreHand} from "../lib/riichi-score.ts";
import {settleKong, settleWall} from "../lib/sichuan.ts";

let serial=200;
const tiles=types=>types.map(type=>({type,id:serial++}));
const block=(type,open=true,kind="pon",from=2)=>({kind,open,from,tiles:tiles(Array(kind==="kan"?4:3).fill(type))});
const doIt=(s,i,type,rest={})=>applyAction(s,s.players[i].token,{type,...rest});
function desk(id="riichi"){
  const s=createLobby("TEST23","東","s0",{id});
  for(let i=1;i<4;i++)joinLobby(s,"P"+i,"s"+i);
  doIt(s,0,"start");
  for(const p of s.players){p.hand=[];p.flowers=[];p.melds=[];p.discards=[];}
  Object.assign(s.game,{turn:12,wall:tiles([8,12,17,19,21,22,23]),phase:"discard",
    doraIndicators:tiles([29]),doraReserve:tiles([15]),uraIndicators:tiles([23,7]),rinshan:tiles([20,24,21,14])});
  return s;
}
function put(s,seat,types){
  const p=s.players[seat];
  p.hand=tiles(types);
  Object.assign(s.game,{current:seat,lastDrawnId:p.hand.at(-1).id});
  return p;
}
const opts=(s,i)=>publicView(s,"s"+i).availableActions;
const act=(s,i,action)=>opts(s,i).some(c=>c.type===action);
const total=s=>s.players.reduce((n,p)=>n+p.score,0)+s.game.riichiSticks*1000;
const ready=[0,1,2,12,13,14,23,24,25,4,4,5,6];
test("日麻：赤五同時是表寶與裏寶，逐項相加；未立直不計裏寶",()=>{
  const s=desk(),g=s.game,p=put(s,1,[...ready,7]);
  g.firstCycle=false;
  p.hand.find(t=>t.type===4).red=true;
  g.doraIndicators=tiles([3]);
  g.uraIndicators=tiles([3,3]);
  const ordinary=scoreHand(p,p.hand,g,{tsumo:true,explain:true});
  assert.equal(ordinary.han,5);
  assert.ok(!ordinary.yaku.includes("裏寶牌"));
  p.riichi=true;
  p.score-=1000;
  g.riichiSticks=1;
  doIt(s,1,"tsumo");
  const w=g.result.winners[0];
  assert.equal(w.han,8);
  assert.equal(w.fu,20);
  assert.equal(w.points,17000);
  assert.equal(g.result.deltas[1],16000);
  assert.equal(w.sticks,1000);
  assert.match(g.result.adjustments[0],/本局立直供託：P1 −1,000/);
  assert.equal(total(s),100000);
  assert.match(w.breakdown[0],/表寶牌 2 ＋ 赤寶牌 1 ＋ 裏寶牌 2 ＝ 8 番/);
  assert.match(w.breakdown[1],/平和自摸 20/);
  assert.match(w.breakdown[2],/倍滿，基本點 4,000/);
  assert.equal(g.result.ura.length,1);
});
test("日麻：七對不進位；連風雀頭計 4 符，榮和刻用明刻符",()=>{
  const s=desk(),g=s.game;
  g.firstCycle=false;
  g.doraIndicators=[];
  const check=xs=>{
    const p=put(s,0,xs);
    return scoreHand(p,p.hand,g,{tsumo:false,explain:true});
  };
  const seven=check([0,0,3,3,6,6,10,10,12,12,24,24,27,27]);
  assert.equal(seven.fu,25);
  assert.equal(seven.basic,400);
  assert.match(seven.breakdown[1],/^七對子固定 25 ＝ 25 符$/);
  const hand=check([0,1,2,11,12,13,19,20,21,27,27,31,31,31]);
  assert.equal(hand.fu,40);
  assert.match(hand.breakdown[1],/連風雀頭 4 ＋ 榮和刻 白 4 ＝ 38 符，進位至 40/);
});
test("本人看到捨牌、同巡及立直振聽提示；旁家不會收到",()=>{
  const s=desk(),p=s.players[1];
  p.hand=tiles(ready);
  p.discards=[{tile:tiles([7])[0],called:true}];
  assert.match(publicView(s,"s1").handNote,/捨牌振聽/);
  p.furitenUntilDraw=true;
  assert.match(publicView(s,"s1").handNote,/同巡振聽/);
  p.riichi=true;
  assert.match(publicView(s,"s1").handNote,/立直後過和/);
  assert.equal(publicView(s,"s2").handNote,undefined);
  assert.equal(publicView(s).handNote,undefined);
});
function added(){
  const s=desk(),p=put(s,0,[1,2,3,9,9,14,16,20,22,23,7]);
  p.melds=[block(7)];
  s.players[1].hand=tiles(ready);
  return s;
}
test("沿海桌：四獸與臭平胡原六台封五；台灣連莊加台只算莊家",()=>{
  const s=desk("singapore"),g=s.game,p=put(s,1,[...ready,7]);
  p.flowers=tiles([42,43,44,45]);
  doIt(s,1,"tsumo");
  const a=g.result.winners[0];
  assert.equal(a.han,5);
  assert.match(a.breakdown[0],/四獸齊 5 ＋ 臭平胡 1 ＝ 6 台，封頂計 5 台/);
  assert.deepEqual(a.payments,[32,0,32,32]);
  const t=desk("taiwan");
  Object.assign(t.game,{honba:1,wall:tiles(Array(24).fill(5))});
  put(t,1,[0,1,2,3,4,5,9,10,11,13,13,18,19,20,23,24,25]);
  doIt(t,1,"tsumo");
  const b=t.game.result.winners[0];
  assert.match(b.breakdown[0],/門清一摸三 3/);
  assert.match(b.receipt,/涉莊另加 3 台/);
  assert.equal(b.payments[0]-b.payments[2],30);
  assert.equal(b.payments[2],b.payments[3]);
  assert.equal(total(t),0);
});
test("四川血流封頂後自摸每家 17，四番封頂和自摸加底各列一次",()=>{
  const s=desk("river"),g=s.game;
  g.exchange=undefined;
  s.players.forEach(p=>p.missingSuit=2);
  put(s,1,[0,0,0,0,1,1,3,3,4,4,7,7,8,8]);
  doIt(s,1,"tsumo");
  const w=g.wins[0];
  assert.equal(w.han,4);
  assert.match(w.breakdown[0],/七對 2 ＋ 清一色 2 ＋ 根 1 ＝ 5 番，封頂計 4 番/);
  assert.match(w.receipt,/每份 16 ＋ 自摸 1/);
  assert.deepEqual(w.payments,[17,0,17,17]);
  assert.equal(total(s),0);
});
test("日麻：加槓先供榮和；搶槓成功不減牌山、不翻寶牌，原碰保留",()=>{
  const s=added(),g=s.game;
  assert.ok(act(s,0,"added"));
  const tile=g.lastDrawnId;
  doIt(s,0,"added",{tileType:7});
  assert.equal(g.phase,"claim");
  assert.deepEqual(opts(s,1).map(c=>c.kind),["ron"]);
  assert.equal(g.rinshan.length,4);
  doIt(s,1,"claim",{kind:"ron"});
  assert.equal(s.players[0].melds[0].kind,"pon");
  assert.ok(!s.players[0].hand.some(t=>t.id===tile));
  assert.equal(g.doraIndicators.length,1);
  assert.equal(g.wall.length,7);
  assert.ok(g.result.winners[0].yaku.includes("搶槓"));
  assert.equal(g.result.winners[0].payments[0],g.result.winners[0].points);
  assert.equal(total(s),100000);
});
test("日麻：放過搶槓後振聽、加槓補摸只翻一次，舊提示不能重播",()=>{
  const s=added(),g=s.game;
  s.players[1].ippatsu=true;
  doIt(s,0,"added",{tileType:7});
  const prompt=publicView(s,"s1").prompt;
  doIt(s,1,"pass",{prompt});
  assert.equal(s.players[1].furitenUntilDraw,true);
  assert.equal(s.players[1].ippatsu,false);
  assert.equal(s.players[0].melds[0].kind,"kan");
  assert.equal(g.wall.length,6);
  assert.equal(g.rinshan.length,3);
  assert.equal(g.doraIndicators.length,2);
  assert.equal(g.robKan,false);
  assert.throws(()=>doIt(s,1,"pass",{prompt}),/更新/);
});
test("日麻：最後一張不能立直，最後一打只能榮和",()=>{
  const s=desk(),p=put(s,0,[...ready,31]);
  s.game.wall=[];
  s.players[1].hand=tiles([31,31,2,4,6,8,9,10,11,12,13,14,15]);
  assert.equal(act(s,0,"riichi"),false);
  assert.throws(()=>doIt(s,0,"discard",{tileId:p.hand.at(-1).id,riichi:true}),/立直/);
  doIt(s,0,"discard",{tileId:p.hand.at(-1).id});
  assert.equal(opts(s,1).some(c=>c.kind==="pon"),false);
});
test("日麻：流局莊家未聽也加一本場",()=>{
  const s=desk();
  Object.assign(s.game,{phase:"draw",wall:[],honba:2});
  doIt(s,0,"draw");
  doIt(s,0,"next-round");
  assert.equal(s.game.dealer,1);
  assert.equal(s.game.honba,3);
});
test("日麻東四流局先結聽牌罰符，再處理終局供託；同分按原座次分餘點",()=>{
  const s=desk(),g=s.game;
  Object.assign(g,{round:3,dealer:3,phase:"draw",wall:[],riichiSticks:1});
  s.players[3].score-=1000;
  for(const p of s.players.slice(0,3))p.hand=tiles(ready);
  doIt(s,0,"draw");
  assert.equal(s.status,"game-end");
  assert.equal(g.riichiSticks,0);
  assert.deepEqual(g.result.deltas,[1334,1333,1333,-4000]);
  assert.deepEqual(publicView(s,"s1").ledger[0].deltas,g.result.deltas);
  assert.equal(publicView(s,"s1").ledger[0].deposits,0);
  assert.match(g.result.adjustments.at(-1),/終局供託/);
  assert.throws(()=>doIt(s,0,"next-round"));
  assert.equal(total(s),100000);
  doIt(s,0,"rematch");
  assert.equal(publicView(s,"s0").ledger,undefined);
  assert.equal(s.game.round,0);
  assert.equal(total(s),100000);
});
test("日麻東四莊家聽牌連莊，供託保留；本場與立直棒各列一次",()=>{
  const s=desk(),g=s.game;
  Object.assign(g,{round:3,dealer:3,phase:"draw",wall:[],riichiSticks:1});
  s.players[3].score-=1000;
  s.players[3].hand=tiles(ready);
  doIt(s,0,"draw");
  assert.equal(s.status,"round-end");
  const afterFirst=publicView(s,"s0").ledger;
  assert.equal(afterFirst.length,1);
  assert.equal(afterFirst[0].deposits,1000);
  assert.equal(publicView(s).ledger,undefined);
  assert.throws(()=>doIt(s,1,"next-round"));
  assert.deepEqual(publicView(s,"s0").ledger,afterFirst);
  doIt(s,0,"next-round");
  assert.deepEqual(publicView(JSON.parse(JSON.stringify(s)),"s2").ledger,afterFirst);
  assert.equal(s.game.honba,1);
  assert.equal(s.game.riichiSticks,1);
  s.game.firstCycle=false;
  put(s,1,[...ready,7]);
  doIt(s,1,"tsumo");
  const w=s.game.result.winners[0];
  assert.equal(s.status,"game-end");
  assert.equal(w.sticks,1000);
  assert.match(w.receipt,/莊家付 .*每家另付 1 本場 × 100/);
  assert.equal(w.points,w.payments.reduce((a,b)=>a+b)+1000);
  assert.deepEqual(publicView(s,"s1").ledger.slice(1),afterFirst);
  assert.equal(publicView(s,"s1").ledger[0].deposits,0);
  assert.equal(total(s),100000);
});
test("台灣連莊分帳只留 32 局與數字，不複製暗手、座位憑證或自由說明",()=>{
  const s=desk("taiwan");
  for(let i=0;i<34;i++){
    put(s,0,[0,1,2,3,4,5,9,10,11,13,13,18,19,20,23,24,25]);
    doIt(s,0,"tsumo");
    const v=publicView(s,"s2");
    assert.equal(v.ledger.length,Math.min(32,i+1));
    const row=v.ledger[0];
    assert.deepEqual(Object.keys(row).sort(),["dealer","deltas","deposits","honba","round","scores","title"]);
    assert.equal(row.honba,i);
    assert.deepEqual(row.scores,s.players.map(p=>p.score));
    assert.deepEqual(row.deltas,s.game.result.deltas);
    assert.equal(publicView(s).ledger,undefined);
    doIt(s,0,"next-round");
  }
  assert.equal(s.ledger.length,32);
  assert.equal(s.ledger.at(-1).honba,2);
});
test("立直宣言牌放銃：當次立直無效，先前供託仍由胡家取得",()=>{
  const s=desk(),g=s.game;
  g.firstCycle=false;
  g.riichiSticks=1;
  s.players[3].score-=1000;
  const p=put(s,0,[0,1,2,9,10,11,18,19,20,30,30,5,6,7]);
  s.players[1].hand=tiles(ready);
  doIt(s,0,"discard",{tileId:p.hand.at(-1).id,riichi:true});
  doIt(s,1,"claim",{kind:"ron"});
  const w=g.result.winners[0];
  assert.equal(p.riichi,false);
  assert.equal(w.sticks,1000);
  assert.equal(25000-p.score,w.payments[0]);
  assert.equal(w.points,w.payments[0]+1000);
  assert.equal(total(s),100000);
});
test("國士無雙可搶暗槓，普通暗槓不供其他牌型搶槓",()=>{
  const s=desk();
  const p=put(s,0,[1,2,3,9,10,11,12,13,14,15,33,33,33,33]);
  s.players[1].hand=tiles([0,8,9,17,18,26,27,28,29,30,31,32,32]);
  doIt(s,0,"ankan",{tileType:33});
  assert.equal(s.game.phase,"claim");
  doIt(s,1,"claim",{kind:"ron"});
  assert.equal(p.hand.length,13);
  assert.equal(p.melds.length,0);
  assert.ok(s.game.result.winners[0].yaku.includes("國士無雙"));
  const t=desk();
  put(t,0,[1,2,3,9,10,11,12,13,14,15,7,7,7,7]);
  t.players[1].hand=tiles(ready);
  doIt(t,0,"ankan",{tileType:7});
  assert.equal(t.game.phase,"discard");
  assert.equal(t.game.doraIndicators.length,2);
});
test("雙立直一發與裏寶、第一巡天和地和，鳴牌打斷",()=>{
  for(const i of [0,1]){
    const s=desk(),g=s.game;
    g.turn=i;
    put(s,i,[...ready,7]);
    doIt(s,i,"tsumo");
    assert.deepEqual(g.result.winners[0].yaku,[i?"地和":"天和"]);
    assert.equal(g.result.winners[0].points,i?32000:48000);
  }
  const s=desk(),p=put(s,0,[...ready,30]);
  doIt(s,0,"discard",{tileId:p.hand.at(-1).id,riichi:true});
  assert.equal(p.doubleRiichi,true);
  const q=put(s,1,[7]);
  s.game.phase="discard";
  doIt(s,1,"discard",{tileId:q.hand.at(-1).id});
  doIt(s,0,"claim",{kind:"ron"});
  const r=s.game.result;
  assert.ok(r.winners[0].yaku.includes("雙立直"));
  assert.ok(r.winners[0].yaku.includes("一發"));
  assert.equal(r.ura.length,1);
  assert.equal(total(s),100000);
});
test("台灣：第八花出現即結算，七搶一向單花家、八仙向三家收，不洩漏暗手",()=>{
  for(const giver of [0,1,2]){
    const s=desk("taiwan"),g=s.game;
    s.players[1].flowers=tiles([34,35,36,37,38,39,40]);
    g.current=giver;g.phase="draw";g.wall=tiles([41,...Array(17).fill(4)]);
    doIt(s,giver,"draw");
    const w=g.result.winners[0];
    assert.equal(w.han,8);
    assert.equal(w.points,giver===1?340:giver===0?120:110);
    assert.equal(g.result.title,giver===1?"八仙過海":"七搶一");
    assert.equal(w.bonusTiles.length,8);
    assert.equal(w.hand,undefined);
    assert.equal(total(s),0);
  }
});
test("四川：無叫退稅按原始付款人分拆，含已退出座位；重試不重退",()=>{
  for(const id of ["battle","river"]){
    const s=desk(id);
    s.players.forEach(p=>p.missingSuit=2);
    settleKong(s,0,"open",2);
    settleKong(s,0,"closed");
    s.players[3].wins=1;
    settleKong(s,0,"added");
    settleWall(s,()=>null);
    assert.deepEqual(s.players.map(p=>p.score),[0,0,0,0]);
    assert.equal(s.game.adjustments.filter(x=>x.includes("退稅")).length,3);
    settleWall(s,()=>null);
    assert.equal(s.game.adjustments.filter(x=>x.includes("退稅")).length,3);
    assert.equal(total(s),0);
  }
});
test("四川：槓上炮一炮雙響只轉最近一筆；查叫時不重退這筆",()=>{
  const s=desk("battle"),g=s.game;
  g.exchange=undefined;
  s.players.forEach(p=>p.missingSuit=2);
  settleKong(s,0,"open",2);
  settleKong(s,0,"closed");
  g.afterKan=true;
  const p=put(s,0,[10]);
  s.players[1].hand=tiles([0,1,2,3,4,5,4,4,11,12,15,16,17]);
  s.players[2].hand=tiles([9,10,11,12,13,14,15,16,17,11,12,13,13]);
  doIt(s,0,"discard",{tileId:p.hand.at(-1).id});
  doIt(s,1,"claim",{kind:"ron"});
  doIt(s,2,"claim",{kind:"ron"});
  assert.equal(g.adjustments.filter(v=>v.includes("呼叫轉移")).length,2);
  assert.equal(s.players[0].score,8-6*2-2-8);
  settleWall(s,()=>null);
  assert.equal(s.players[0].score,8-6*2-2-8-2);
  assert.equal(total(s),0);
});

test("長沙：將將胡不強制拆成四組，普通小胡先算鳥後加自摸",()=>{
  const s=desk("changsha"),g=s.game;
  g.wall=tiles([0,4,18,10]);
  const types=[1,4,7,10,13,16,19,22,25,1,1,4,4,7];
  const p=put(s,0,types);
  assert.ok(scoreWin(s.rules,p,g,p.hand.at(-1),true).yaku.includes("將將胡"));
  put(s,0,[0,1,2,3,4,5,24,25,26,11,12,13,22,22]);
  doIt(s,0,"tsumo");
  const w=g.result.winners[0];
  assert.equal(w.han,0);
  assert.deepEqual(w.payments,[0,9,9,9]);
  assert.equal(w.points,27);
  assert.equal(total(s),0);
});
