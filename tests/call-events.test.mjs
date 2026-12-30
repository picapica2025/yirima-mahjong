import assert from "node:assert/strict";
import test from "node:test";
import { compareCalls } from "../app/call-events.ts";
import { applyAction, choices, createLobby, joinLobby, publicView } from "../lib/game.ts";

// Take actual wire snapshots. publicView references the mutable in-memory
// game until serialized; holding those arrays here would mask transitions.
const snapshot=s=>JSON.parse(JSON.stringify(publicView(s,"p3")));
const play=(s,seat,type,params={})=>applyAction(s,"p"+seat,{type,...params});
const claim=(s,seat,kind)=>play(s,seat,"claim",choices(s,s.players[seat]).find(c=>c.kind===kind));
const tiles=(types,start=100)=>types.map((type,i)=>({type,id:start+i}));
const waiting=[0,1,2,12,13,14,23,24,25,4,4,5,6];
const bambooWait=[0,1,2,3,4,5,4,4,11,12,15,16,17];

function desk(id="riichi"){
  const s=createLobby("TEST23","東","p0",id==="custom"?{id,manual:true,rounds:1}:{id});
  for(let i=1;i<4;i++)joinLobby(s,"P"+i,"p"+i);
  play(s,0,"start");
  for(const p of s.players){
    p.hand=[];p.flowers=[];
    if(id==="battle" || id==="river")p.missingSuit=2;
  }
  Object.assign(s.game,{phase:"discard",exchange:undefined,wall:tiles([13,13,7,7,8,9],800)});
  return s;
}

function put(s,seat,types){
  const hand=s.players[seat].hand=tiles(types,200+seat*100);
  if(seat===s.game.current)s.game.lastDrawnId=hand.at(-1).id;
  return hand.at(-1);
}

test("吃碰明槓：只播已成副露及原有牌色，同一批快照重算的索引不漂移",()=>{
  for(const [kind,hand,label] of [["chi",[2,3,11],"吃"],["pon",[4,4,11],"碰"],["kan",[4,4,4,11],"明槓"]]){
    const s=desk(), t=put(s,0,[4]);
    t.red=true;
    put(s,1,hand);
    const before=snapshot(s);
    play(s,0,"discard",{tileId:t.id});
    const offered=snapshot(s);
    assert.deepEqual(compareCalls(before,offered),[]);
    claim(s,1,kind);
    const after=snapshot(s), events=compareCalls(offered,after);
    assert.equal(events.length,1);
    assert.deepEqual(events[0],{kind,seat:1,label,tiles:after.players[1].melds[0].tiles,key:events[0].key});
    assert.ok(events[0].tiles.some(x=>x.red));
    assert.deepEqual(compareCalls(before,after),events);
    assert.deepEqual(compareCalls(after,snapshot(s)),[]);
  }
});

test("暗槓遮住兩端，紅五可見，不顯示補摸牌或私人手牌",()=>{
  const s=desk();
  put(s,0,[4,4,4,4,29]);
  s.players[0].hand[3].red=true;
  const before=snapshot(s);
  play(s,0,"ankan",{tileType:4});
  const [event]=compareCalls(before,snapshot(s));
  assert.equal(event.label,"暗槓");
  assert.deepEqual(event.tiles.map(t=>t?.type??null),[null,4,4,null]);
  assert.ok(event.tiles.some(t=>t?.red));
});

test("加槓等待搶槓結束；被搶只播榮和，通過才由原碰改為加槓",()=>{
  for(const rob of [true,false]){
    const s=desk();
    const tile=put(s,0,[1,2,3,9,9,14,16,20,22,23,7]);
    s.players[0].melds=[{kind:"pon",open:true,from:2,tiles:tiles([7,7,7])}];
    put(s,1,waiting);
    const before=snapshot(s);
    play(s,0,"added",{tileType:7});
    const offered=snapshot(s);
    assert.deepEqual(compareCalls(before,offered),[]);
    if(rob)claim(s,1,"ron");else play(s,1,"pass");
    const after=snapshot(s), events=compareCalls(offered,after);
    assert.equal(events.length,1);
    const [e]=events;
    assert.deepEqual([e.kind,e.seat,e.label],rob?["win",1,"榮和"]:["kan",0,"加槓"]);
    assert.deepEqual(e.tiles,rob?[tile]:after.players[0].melds[0].tiles);
  }
});

test("日麻：宣言牌放銃不成立，放過才播放立直，跳過等待畫面也只播一次",()=>{
  for(const ron of [true,false]){
    const s=desk();
    s.game.firstCycle=false;
    const t=put(s,0,[0,1,2,9,10,11,18,19,20,30,30,5,6,7]);
    put(s,1,waiting);
    const before=snapshot(s);
    play(s,0,"discard",{tileId:t.id,riichi:true});
    const pending=snapshot(s);
    assert.equal(pending.players[0].riichi,true);
    assert.deepEqual(compareCalls(before,pending),[]);
    if(ron)claim(s,1,"ron");else play(s,1,"pass");
    const done=snapshot(s), events=compareCalls(pending,done);
    assert.deepEqual(events.map(e=>[e.label,e.seat,e.tiles]),[[ron?"榮和":"立直",ron?1:0,[t]]]);
    assert.deepEqual(compareCalls(before,done),events);
    assert.deepEqual(compareCalls(done,snapshot(s)),[]);
  }
});

test("雙立直宣言牌被碰也成立；牌河的 called 記號不丟失宣言牌",()=>{
  const s=desk(), t=put(s,0,[...waiting,30]);
  put(s,1,[30,30,4]);
  const before=snapshot(s);
  play(s,0,"discard",{tileId:t.id,riichi:true});
  claim(s,1,"pon");
  const after=snapshot(s), events=compareCalls(before,after);
  assert.deepEqual(events.map(e=>e.label),["雙立直","碰"]);
  assert.deepEqual(events[0].tiles,[t]);
  assert.equal(new Set(events.map(e=>e.key)).size,2);
});

test("血戰：一炮雙響優先於碰；第三家胡到結算頁不再播放前兩家的動作",()=>{
  const s=desk("battle"), t=put(s,0,[10]);
  put(s,1,bambooWait);
  put(s,2,[9,10,11,12,13,14,15,16,17,11,12,13,13]);
  put(s,3,[10,10]);
  play(s,0,"discard",{tileId:t.id});
  const before=snapshot(s);
  claim(s,3,"pon");
  claim(s,2,"ron");
  assert.deepEqual(compareCalls(before,snapshot(s)),[]);
  claim(s,1,"ron");
  const live=snapshot(s);
  assert.deepEqual(compareCalls(before,live).map(e=>[e.seat,e.label,e.tiles]),[[1,"胡",[t]],[2,"胡",[t]]]);
  put(s,3,bambooWait);
  play(s,3,"draw");
  play(s,3,"tsumo");
  const done=snapshot(s);
  assert.equal(done.game.result.winners.length,3);
  assert.deepEqual(compareCalls(live,done).map(e=>[e.seat,e.label]),[[3,"自摸"]]);
  assert.deepEqual(compareCalls(done,snapshot(s)),[]);
});

test("血流：同家連胡同種牌，事件不合併，也不帶出胡家的整副牌",()=>{
  const s=desk("river");
  put(s,0,[...bambooWait,13]);
  const before=snapshot(s);
  play(s,0,"tsumo");
  const live=snapshot(s);
  s.game.current=0;
  play(s,0,"draw");
  play(s,0,"tsumo");
  const after=snapshot(s);
  const first=compareCalls(before,live), second=compareCalls(live,after);
  assert.equal(first.length,1);
  assert.equal(second.length,1);
  assert.notEqual(first[0].key,second[0].key);
  assert.deepEqual(compareCalls(before,after),[...first,...second]);
  for(const event of [...first,...second]){
    assert.deepEqual(event.tiles.map(t=>t.type),[13]);
    assert.ok(!("hand" in event));
  }
});

test("美式叫牌可有五張，換回百搭不重播叫牌或誤報槓",()=>{
  const s=desk("american"), tile=put(s,0,[2]);
  const before=snapshot(s);
  const meld={kind:"pon",open:true,from:2,tiles:tiles([2,2,2,46,46])};
  s.players[1].melds.push(meld);
  const opened=snapshot(s);
  const [event]=compareCalls(before,opened);
  assert.equal(event.label,"叫5張");
  assert.deepEqual(event.tiles,meld.tiles);
  play(s,0,"redeem",{tileId:tile.id,jokerId:meld.tiles[3].id});
  assert.deepEqual(compareCalls(opened,snapshot(s)),[]);
});

test("自由桌：報胡、否決及待核分不播；全員確認後只讀取胡牌",()=>{
  const s=desk("custom"), t=put(s,0,[...waiting,7]);
  const before=snapshot(s);
  play(s,0,"declare");
  assert.deepEqual(compareCalls(before,snapshot(s)),[]);
  play(s,1,"reject");
  assert.deepEqual(compareCalls(before,snapshot(s)),[]);
  play(s,0,"declare");
  play(s,0,"propose",{payments:[0,2,2,2],repeat:false,reason:"試報"});
  play(s,1,"agree");
  play(s,2,"agree");
  const pending=snapshot(s);
  assert.deepEqual(compareCalls(before,pending),[]);
  play(s,3,"agree");
  const [event]=compareCalls(pending,snapshot(s));
  assert.deepEqual([event.seat,event.label,event.tiles],[0,"自摸",[t]]);
});

test("流局滿貫不是自摸；搶金和八花牌型不假造一枚胡牌",()=>{
  const before=snapshot(desk());
  function result(kind,winner){
    const after=structuredClone(before);
    after.game.result={kind,winners:winner?[winner]:[]};
    return compareCalls(before,after);
  }
  assert.deepEqual(result("draw"),[]);
  assert.deepEqual(result("tsumo",{seat:2,nagashi:true}),[]);
  const gold={id:170,type:19};
  for(const [w,label,shown] of [
    [{goldWin:true,tile:gold},"搶金",[gold]],
    [{flowerWin:true,from:0},"七搶一",[]],
    [{flowerWin:true},"八仙過海",[]],
  ]){
    const [e]=result(w.from===undefined?"tsumo":"ron",{seat:1,...w});
    assert.deepEqual([e.label,e.tiles],[label,shown]);
  }
});

test("首次連入、換座、換房、連莊、同局號重賽及過期快照不補播",()=>{
  const s=desk();
  const before=snapshot(s);
  s.players[1].melds.push({kind:"pon",open:true,from:2,tiles:tiles([7,7,7])});
  const after=snapshot(s);
  assert.equal(compareCalls(before,after).length,1);
  assert.deepEqual(compareCalls(undefined,after),[]);
  for(const previous of [
    {...before,viewerSeat:1},
    {...before,code:"OTHER2"},
    {...before,game:undefined},
    {...before,game:{...before.game,honba:1}},
    {...before,game:{...before.game,round:1}},
    {...before,game:{...before.game,turn:12}},
    {...before,prompt:"old-hand:0:0:0"},
  ])assert.deepEqual(compareCalls(previous,after),[]);
  after.game.message="P1 自摸、加槓、立直";
  assert.deepEqual(compareCalls(snapshot(s),after),[]);
});
