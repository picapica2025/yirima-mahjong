import assert from "node:assert/strict";
import test from "node:test";
import { createLobby, joinLobby, publicView, applyAction, choices } from "../lib/game.ts";
import { scoreWin } from "../lib/scoring.ts";
import { botMove } from "../lib/bots.ts";
import { deckSize, preset, ruleIds, readRules, sichuan } from "../lib/variants.ts";

const token = seat => "seat-"+seat;
const tiles = (types, start=300) => types.map((type,i)=>({type,id:start+i}));
function friends(id, rules={id}) {
  const s = createLobby("ABCDE2", "東家", token(0), rules);
  for (let seat=1; seat<4; seat++) joinLobby(s,"P"+seat,token(seat));
  applyAction(s,token(0),{type:"start"});
  return s;
}
function conservation(s) {
  const g = s.game;
  assert.equal(s.players.reduce((sum,p) => sum+p.score,0)+g.riichiSticks*1000, s.rules.id==="riichi" ? 100000 : 0);
  if (s.rules.id==="riichi") return;
  const all = [
    ...g.wall,...(g.indicator?[g.indicator]:[]), ...s.players.flatMap(p=>[...p.hand,...p.flowers,...p.melds.flatMap(m=>m.tiles),
      ...p.discards.filter(d=>!d.called).map(d=>d.tile)]),
    ...(sichuan(s.rules) ? g.wins.filter(w=>w.from===undefined).map(w=>w.tile) : []),
  ];
  assert.equal(new Set(all.map(t=>t.id)).size, all.length,"duplicate physical tile");
  assert.equal(all.length,deckSize(s.rules),"lost tile");
  for (const p of s.players) {
    assert.ok(p.hand.every(t=>t.type<34 || (s.rules.id==="american" && [46,47].includes(t.type))));
    const threshold=["filipino","fuzhou"].includes(s.rules.id)?27:["shanghai","nanjing","suzhou"].includes(s.rules.id)?31:34;
    assert.ok(p.flowers.every(t=>t.type>=threshold));
    if(s.rules.id!=="american")assert.ok(p.hand.every(t=>t.type<threshold));
    if(s.rules.id==="filipino")assert.ok(p.hand.every(t=>t.type<27));
  }
  for(const win of g.wins??[]){
    assert.ok(win.payments.every(n=>Number.isSafeInteger(n)&&n>=0));
    assert.equal(win.payments[win.seat],0);
    assert.equal(win.payments.reduce((a,b)=>a+b,0),win.points);
  }
}

test("legacy room IDs, zero trust in client rule flags and four seats",()=>{
  const old=createLobby("ABCD23","東","host");
  delete old.rules;
  assert.equal(publicView(old).rules.id,"riichi");
  for (const rules of [null,"riichi",{}, {id:"wat"}, {id:"__proto__"},{id:"classic",min:4},{id:"custom",rounds:100000},{id:"custom",joker:31,honors:"none"},{id:"custom",cards:17},{id:"custom",pon:2}]) {
    assert.throws(()=>createLobby("ABCDEF","玩家","t",rules),/房規/);
  }
  assert.equal(readRules({id:"custom",cards:16,pairs:true}).pairs,false);
  const s=createLobby("ABCD23","東","host",{id:"hk"});
  joinLobby(s,"南","guest");
  assert.throws(()=>applyAction(s,"guest",{type:"fill"}),/房主/);
  assert.equal(s.players.length,2);
  applyAction(s,"host",{type:"fill"});
  assert.equal(s.players.filter(p=>p.bot).length,2);
  assert.equal(publicView(s,s.players[2].token).viewerSeat,null);
  assert.throws(()=>applyAction(s,s.players[2].token,{type:"tick"}),/座位/);
  assert.equal(joinLobby(s,"重入","guest").players.length,4);
  assert.throws(()=>joinLobby(s,"太晚","new"),/開始/);
});

for (const id of ruleIds) {
  test(id+" 4 human seats: deal, public privacy, play one whole hand and continue",()=>{
    const s=friends(id);
    assert.deepEqual(s.players.map(p=>p.hand.length),[s.rules.cards+1,s.rules.cards,s.rules.cards,s.rules.cards]);
    assert.deepEqual(s.players.map(p=>p.score),Array(4).fill(id==="riichi" ? 25000 : 0));
    for (const seat of [null,0,1,2,3]) {
      const view=JSON.parse(JSON.stringify(publicView(s,seat===null ? undefined : token(seat))));
      assert.equal(view.viewerSeat,seat);
      assert.equal(view.players.filter(p=>p.hand).length,seat===null ? 0 : 1);
      assert.ok(view.players.every(p=>!p.token));
      assert.ok(!view.game.wall && !view.game.exchange && !view.game.choices && !view.game.claimOptions);
      if (seat===null) assert.equal(view.availableActions.length,0);
    }
    for (let i=0; i<450 && s.status==="playing"; i++) {
      conservation(s);
      const p=s.players.find(p=>choices(s,p).length);
      assert.ok(p,id+" no legal player in "+s.game.phase);
      const action=botMove(p,s.rules,s.game,choices(s,p));
      assert.ok(action);
      applyAction(s,p.token,action);
    }
    assert.notEqual(s.status,"playing",id+" cannot stall");
    assert.ok(s.game.result);
    conservation(s);
    assert.throws(()=>applyAction(s,token(1),{type:"next-round"}),/房主/);
    applyAction(s,token(0),{type:"next-round"});
    assert.equal(s.status,"playing");
    conservation(s);
  });

  test(id+" single player: bot control always returns to the human",()=>{
    const s=createLobby("GUEST2","房主","host",{id},true);
    assert.equal(s.players.filter(p=>p.bot).length,3);
    let actions=0;
    while (s.status==="playing" && actions++<200) {
      const view=publicView(s,"host");
      const a=botMove(s.players[0],s.rules,s.game,view.availableActions);
      assert.ok(a || view.game.needsTick, "not a human decision nor a pending bot");
      applyAction(s,"host",a ?? {type:"tick"});
      conservation(s);
    }
    assert.notEqual(s.status,"playing");
  });
}

test("同一副牌換二五八將、開門、白板財神及紅中規則",()=>{
  const check=(id,types,opts={})=>{
    const hand=tiles(types);
    return scoreWin(preset(id),{hand,melds:[],seat:1,...opts},{wall:[{}],dealer:0,round:0},hand.at(-1),true);
  };
  const hand=[0,1,2,3,4,5,24,25,26,11,12,13,23,23];
  assert.ok(check("classic",hand));
  assert.equal(check("changsha",hand),null);
  assert.ok(check("changsha",[...hand.slice(0,12),22,22]));
  const open={melds:[{kind:"chi",tiles:tiles([0,1,2],600),open:true}]};
  assert.equal(check("shenyang",[...hand.slice(3,12),27,27],open),null);
  assert.ok(check("shenyang",[...hand.slice(3,12),33,33],open));
  assert.equal(check("shenyang",[...hand.slice(0,12),33,33]),null);
  assert.ok(check("hangzhou",[...hand.slice(0,12),31,8]));
  assert.equal(check("hangzhou",[31,...hand.slice(1)]),null);
  assert.ok(check("red",[33,...hand.slice(1)]));
  assert.ok(check("red",[33,33,8, ...hand.slice(3)]));
  assert.ok(check("red",[33,33,33,33,0,2,4,6,8,9,12,15,18,19]));
});

test("換三張須同門、暗選後才交換，定缺同時揭露且強制先打",()=>{
  const s=friends("battle");
  s.game.exchangeStep=1;
  const before=s.players.map(p=>p.hand.map(t=>t.id));
  const exchanges=s.players.map(p=>botMove(p,s.rules,s.game,choices(s,p)));
  const first=exchanges[0].tileIds[0];
  assert.throws(()=>applyAction(s,token(0),{type:"exchange",tileIds:[first,first,first]}),/同門/);
  for(let i=0;i<4;i++){
    applyAction(s,token(i),exchanges[i]);
    if (i<3){
      assert.deepEqual(s.players.map(p=>p.hand.map(t=>t.id)),before);
      assert.equal(publicView(s,token(i)).availableActions.length,0);
      assert.throws(()=>applyAction(s,token(i),exchanges[i]),/鎖定/);
    }
  }
  conservation(s);
  for (let i=0;i<4;i++) {
    const received=s.players[(i+1)%4].hand.map(t=>t.id);
    assert.ok(exchanges[i].tileIds.every(id=>received.includes(id)));
    applyAction(s,token(i),{type:"missing",suit:Math.floor(s.players[i].hand[0].type/9)});
    if(i<3) assert.ok(publicView(s,token(0)).players.every(p=>p.missingSuit===undefined));
  }
  const p=s.players[0], list=choices(s,p).find(c=>c.type==="discard").tileIds;
  assert.ok(list.length>0);
  assert.deepEqual(list,p.hand.filter(t=>Math.floor(t.type/9)===p.missingSuit).map(t=>t.id));
  const illegal=p.hand.find(t=>!list.includes(t.id));
  if(illegal) assert.throws(()=>applyAction(s,p.token,{type:"discard",tileId:illegal.id}),/不能打/);
});

function scenario(id) {
  const s=friends(id);
  s.game.phase="discard";
  s.game.exchange=undefined;
  s.game.wall=tiles([13,13,7,7,8,9],700);
  for(const p of s.players) {
    p.hand=[]; p.melds=[]; p.discards=[]; p.flowers=[];
    if(sichuan(s.rules)) p.missingSuit=2;
  }
  return s;
}
function claim(s,seat,kind) {
  const choice=choices(s,s.players[seat]).find(c=>c.kind===kind);
  assert.ok(choice,"no claim for "+seat+" "+kind);
  applyAction(s,token(seat),{type:"claim",kind,consumeIds:choice.consumeIds});
}

test("一炮雙響優先於碰，血戰第三人胡即結束，退出者不付",()=>{
  const s=scenario("battle");
  s.players[0].hand=tiles([10],80);
  s.players[1].hand=tiles([0,1,2,3,4,5,4,4,11,12,15,16,17]);
  s.players[2].hand=tiles([9,10,11,12,13,14,15,16,17,11,12,13,13],400);
  s.players[3].hand=tiles([10,10],500);
  applyAction(s,token(0),{type:"discard",tileId:80});
  claim(s,3,"pon");
  claim(s,2,"ron");
  claim(s,1,"ron");
  assert.deepEqual(s.players.map(p=>p.score),[-5,1,4,0]);
  assert.equal(s.players[3].melds.length,0);
  assert.equal(s.game.current,3);
  assert.equal(s.game.phase,"draw");
  assert.equal(publicView(s,token(1)).availableActions.length,0);
  s.players[3].hand=tiles([0,1,2,3,4,5,4,4,11,12,15,16,17],500);
  applyAction(s,token(3),{type:"draw"});
  applyAction(s,token(3),{type:"tsumo"});
  assert.equal(s.status,"round-end");
  assert.deepEqual(s.players.map(p=>p.score),[-7,1,4,2]);
  assert.equal(s.game.result.winners.length,3);
});

test("血流自摸後原聽口保留，能再和相同牌面，不能改手",()=>{
  const s=scenario("river");
  const p=s.players[0];
  const base=tiles([0,1,2,3,4,5,4,4,11,12,15,16,17]);
  p.hand=[...base,{id:88,type:13}];
  s.game.lastDrawnId=88;
  applyAction(s,p.token,{type:"tsumo"});
  assert.equal(s.game.phase,"draw");
  assert.deepEqual(p.hand,base);
  assert.equal(p.score,6);
  assert.throws(()=>applyAction(s,p.token,{type:"tsumo"}));
  s.game.current=0;
  applyAction(s,p.token,{type:"draw"});
  assert.throws(()=>applyAction(s,p.token,{type:"discard",tileId:base[0].id}));
  applyAction(s,p.token,{type:"tsumo"});
  assert.equal(p.wins,2);
  assert.equal(p.score,12);
  assert.deepEqual(p.hand,base);
  assert.ok(!publicView(s,token(2)).game.wins[0].hand);
});

test("搶補槓成功保留碰牌，不補摸、不收槓錢；過牌則補槓",()=>{
  for(const take of [true,false]) {
    const s=scenario("battle");
    const p=s.players[0];
    p.melds=[{kind:"pon",open:true,from:3,tiles:tiles([10,10,10],50)}];
    p.hand=tiles([10,13],80);
    s.game.lastDrawnId=81;
    s.players[1].hand=tiles([0,1,2,3,4,5,4,4,11,12,15,16,17]);
    applyAction(s,p.token,{type:"added",tileType:10});
    assert.equal(s.game.phase,"claim");
    assert.equal(p.melds[0].kind,"pon");
    assert.equal(p.score,0);
    if (take) claim(s,1,"ron");
    else applyAction(s,token(1),{type:"pass"});
    assert.equal(p.melds[0].kind,take?"pon":"kan");
    assert.equal(p.score,take?-2:3);
    assert.equal(s.game.wall.length,take?6:5);
    assert.equal(s.game.adjustments.length,take?0:1);
  }
});

test("prompts reject delayed decisions without blocking simultaneous exchanges",()=>{
  const s=friends("battle");
  const prompt=publicView(s,token(0)).prompt;
  assert.equal(publicView(s).prompt,undefined);
  const moves=s.players.map(p=>({...botMove(p,s.rules,s.game,choices(s,p)),prompt}));
  for (const p of s.players) applyAction(s,p.token,moves[p.seat]);
  assert.equal(s.game.phase,"missing");
  const next=publicView(s,token(0)).prompt;
  assert.notEqual(next,prompt);
  const before=structuredClone(s);
  assert.throws(()=>applyAction(s,token(0),{type:"missing",suit:1,prompt}),err=>err.status===409);
  assert.deepEqual(s,before);
  for (const p of s.players) applyAction(s,p.token,{type:"missing",suit:p.seat%3,prompt:next});
  assert.equal(s.game.phase,"discard");
});

test("one-hand custom games finish, preserve seats, and reject the previous hand on rematch",()=>{
  const s=friends("custom",{id:"custom",rounds:1,cards:16,flowers:8,selfDraw:true,pon:false,chi:false,joker:31});
  const prompt=publicView(s,token(0)).prompt;
  for (let i=0; i<300 && s.status==="playing"; i++) {
    const p=s.players[s.game.current];
    const opts=choices(s,p);
    assert.ok(opts.every(o=>!["ankan","added","claim"].includes(o.type)));
    applyAction(s,p.token,botMove(p,s.rules,s.game,opts));
    conservation(s);
  }
  assert.equal(s.status,"game-end");
  assert.throws(()=>applyAction(s,token(1),{type:"rematch"}),/房主/);
  applyAction(s,token(0),{type:"rematch"});
  assert.equal(s.game.phase,"discard");
  assert.equal(s.players[0].hand.length,17);
  assert.deepEqual(s.players.map(p=>p.score),[0,0,0,0]);
  assert.notEqual(publicView(s,token(0)).prompt,prompt);
  assert.throws(()=>applyAction(s,token(0),{type:"discard",tileId:s.players[0].hand[0].id,prompt}),/更新/);
  conservation(s);
});

test("自由桌只准四位真人，亮牌只給同桌，三家確認後才結算",()=>{
  const rules={id:"custom",manual:true,rounds:1};
  assert.throws(()=>createLobby("ABC234","東","guest",rules,true),/真人/);
  const s=friends("custom",rules);
  const play=(seat,type,fields={})=>applyAction(s,token(seat),{type,...fields});
  const before=structuredClone(s.players);
  play(0,"declare");
  assert.equal(publicView(s).game.proposal,undefined);
  assert.equal(publicView(s,token(1)).game.proposal.hand.length,14);
  assert.throws(()=>play(1,"agree"),/裁定/);
  assert.throws(()=>play(1,"propose",{payments:[1,0,1,0]}),/裁定/);
  assert.throws(()=>play(0,"propose",{payments:[0,-1,2,2],reason:"小胡",repeat:false}),/支付/);
  play(0,"propose",{payments:[0,12,13,14],reason:"自摸",repeat:false});
  const prompt=publicView(s,token(1)).prompt;
  play(1,"agree",{prompt});
  assert.throws(()=>play(1,"agree",{prompt}),/裁定/);
  play(2,"agree",{prompt});
  assert.deepEqual(s.players,before);
  play(3,"agree",{prompt});
  assert.equal(s.status,"game-end");
  assert.equal(s.game.proposal,undefined);
  assert.deepEqual(s.game.result.deltas,[39,-12,-13,-14]);
  assert.equal(s.game.result.winners[0].points,39);
  conservation(s);
});

test("自由桌否決後可繼續出牌，報胡暫停逾時，點炮連莊可延局",()=>{
  const s=friends("custom",{id:"custom",manual:true,rounds:1});
  const play=(seat,type,fields={})=>applyAction(s,token(seat),{type,...fields});
  const t=s.players[0].hand[0];
  play(0,"discard",{tileId:t.id});
  play(1,"declare");
  assert.equal(s.game.claimDeadline,undefined);
  play(2,"tick");
  assert.throws(()=>play(3,"pass"));
  play(3,"reject");
  assert.ok(s.game.claimDeadline>Date.now());
  assert.equal(s.game.lastDiscard.tile.id,t.id);
  assert.equal(s.game.phase,"claim");
  play(2,"declare");
  play(2,"propose",{payments:[40,0,0,0],reason:"胡牌",repeat:true});
  for(const i of [0,1,3]) play(i,"agree");
  assert.equal(s.status,"round-end");
  assert.equal(s.game.result.winners[0].from,0);
  assert.deepEqual(s.players.map(p=>p.score),[-40,0,40,0]);
  play(0,"next-round");
  assert.equal(s.game.dealer,0);
  assert.equal(s.game.honba,1);
  conservation(s);
});

import {jokerAfter} from "../lib/table.ts";
test("北京混牌、武漢賴子依翻牌決定，百搭不可吃碰，指示牌不重複",()=>{
  assert.equal(jokerAfter("beijing",8),0);
  assert.equal(jokerAfter("beijing",30),27);
  assert.equal(jokerAfter("beijing",31),33);
  assert.equal(jokerAfter("wuhan",30),32);
  assert.equal(jokerAfter("wuhan",33),32);
  for(const id of ["beijing","wuhan"]){
    const s=friends(id);
    assert.equal(s.rules.joker,jokerAfter(id,s.game.indicator.type));
    conservation(s);
    s.rules.joker=4;
    s.players[0].hand=tiles([3,4]);
    s.players[1].hand=tiles([4,5],400);
    if(id==="beijing")assert.throws(()=>applyAction(s,token(0),{type:"discard",tileId:301}),/不能/);
    applyAction(s,token(0),{type:"discard",tileId:300});
    assert.ok(!choices(s,s.players[1]).some(o=>o.kind==="chi"));
  }
});
test("上海敲聽鎖定摸切，過胡本局停胡，風刻與補花計分",()=>{
  const s=friends("shanghai");
  const p=s.players[0];
  p.hand=tiles([0,1,2,9,10,11,18,19,20,27,27,27,28,8]);
  p.flowers=tiles([32,34],500);
  assert.ok(choices(s,p).some(c=>c.type==="knock"&&c.tileIds.includes(313)));
  applyAction(s,token(0),{type:"discard",tileId:313,knock:true});
  assert.ok(p.knocked);
  s.game.current=0;
  s.game.phase="draw";
  s.game.wall.unshift({type:28,id:600});
  applyAction(s,token(0),{type:"draw"});
  assert.ok(choices(s,p).some(c=>c.type==="tsumo"));
  const score=scoreWin(s.rules,p,s.game,p.hand.at(-1),true);
  assert.equal(score.han,8);
  assert.deepEqual(choices(s,p).find(c=>c.type==="discard").tileIds,[600]);
  applyAction(s,token(0),{type:"discard",tileId:600});
  assert.ok(p.missed);
  assert.equal(scoreWin(s.rules,p,s.game,{type:28,id:601},false),null);
});

import { card, lines, joker, flower, americanCalls, americanScore, cardPaths } from "../lib/american.ts";
import { payment } from "../lib/scoring.ts";
import { responsibleSeat } from "../lib/zungjung.ts";

test("中庸：無番雞和、同系列取高、列明封頂和兼容多種拆法",()=>{
  const score=(types,melds=[],opts={},self=true)=>{
    const hand=tiles(types),win=hand.at(-1);
    return scoreWin(preset("zungjung"),{hand:self?hand:hand.slice(0,-1),seat:2,melds},
      {dealer:0,turn:20,wall:[{}],...opts},win,self);
  };
  const chow={kind:"chi",tiles:tiles([0,1,2],500),open:true};
  const chicken=score([3,4,5,12,12,12,24,25,26,28,28],[chow]);
  assert.deepEqual(chicken,{han:1,yaku:["雞和 1分"]});
  const four=score([0,0,0,3,3,3,14,14,14,23,23,23,27,27]);
  assert.equal(four.han,160);
  assert.deepEqual(four.yaku,["門前清 5分","對對和 30分","四暗刻 125分"]);
  const gates=score([0,0,0,1,2,3,4,5,6,7,8,8,8,1]);
  assert.deepEqual(gates,{han:480,yaku:["九蓮寶燈 480分"]});
  assert.equal(score([0,0,0,0,1,1,1,1,2,2,2,2,27,27]).han,480);
  assert.equal(score([31,31,31,32,32,32,33,33,33,0,0,0,1,1]).han,320);
  const seven=score([0,0,0,0,14,14,19,19,25,25,32,32,33,33]);
  assert.equal(seven.han,30);
  const orphan=score([0,8,9,17,18,26,27,28,29,30,31,32,33,31]);
  assert.equal(orphan.han,160);
  const many=score([0,1,2,3,4,5,6,7,8,9,10,11,21,21]);
  assert.equal(many.han,50);
  assert.equal(score([3,4,5,12,12,12,24,25,26,28,28],[chow],{wall:[],afterKan:true}).han,20);
});
test("中庸：同巡跟打免責，自己曾打則均付，過巡不追溯",()=>{
  const g={sameTurn:[],lastDiscard:{from:3,tile:{type:5}}};
  const split=(han,from)=>[0,1,2,3].map(p=>payment(preset("zungjung"),g,0+han,0,p,from));
  assert.deepEqual(split(70,3),[0,25,25,160]);
  assert.deepEqual(split(25,3),[0,25,25,25]);
  assert.deepEqual(split(70),[0,70,70,70]);
  g.sameTurn=[{seat:0,type:3},{seat:1,type:5},{seat:2,type:5},{seat:3,type:5}];
  assert.deepEqual(split(70,3),[0,160,25,25]);
  g.sameTurn[0].type=5;
  assert.deepEqual(split(70,3),[0,70,70,70]);
  g.sameTurn.push({seat:0,type:4},{seat:3,type:5});
  assert.equal(responsibleSeat(g,0,5,3),3);
});
test("美式：牌卡任一指定門色均能胡，缺單或對不可用百搭",()=>{
  assert.equal(lines.length,13);
  for(const line of card) {
    const types=line.sets.flatMap(([t,n])=>[...Array(Math.min(4,n)).fill(t),...Array(Math.max(0,n-4)).fill(joker)]);
    assert.equal(types.length,14);
    const hand=tiles(types);
    assert.ok(americanScore({hand,melds:[]},hand.at(-1),true),line.name);
    assert.ok(cardPaths(hand,[],1)[0].short===0);
  }
  const win=types=>{
    const hand=tiles(types);
    return americanScore({hand,melds:[]},hand.at(-1),true);
  };
  const base=[0,0,0,0,9,9,9,9,18,18,18,18];
  assert.equal(win([...base,flower,joker]),null);
  assert.ok(win([...base.slice(0,-1),joker,flower,flower]));
  assert.equal(win([0,1,2,3,4,5,6,7,joker,flower,flower,flower,flower,flower]),null);
  assert.ok(!americanScore({hand:tiles([...base,flower]),melds:[]},{id:401,type:joker},false));
  assert.deepEqual(americanCalls({hand:tiles([0,0,0,0]),melds:[]},{type:joker,id:401}),[]);
});
test("美式三傳：八百搭八花、傳向、禁止傳百搭、阻擋上輪殘留請求",()=>{
  const s=friends("american");
  const deck=[...s.game.wall,...s.players.flatMap(p=>p.hand)];
  assert.equal(deck.length,152);
  for(const type of [joker,flower])assert.equal(deck.filter(t=>t.type===type).length,8);
  const withWild=s.players.find(p=>p.hand.some(t=>t.type===joker));
  if(withWild) {
    const bad=[withWild.hand.find(t=>t.type===joker),...withWild.hand.filter(t=>t.type!==joker).slice(0,2)];
    assert.throws(()=>applyAction(s,withWild.token,{type:"exchange",tileIds:bad.map(t=>t.id)}),/百搭/);
  }
  for(let step=1;step<=3;step++){
    const prompt=publicView(s,token(0)).prompt;
    const give=s.players.map(p=>p.hand.filter(t=>t.type!==joker).slice(0,3).map(t=>t.id));
    for(const p of s.players)applyAction(s,p.token,{type:"exchange",tileIds:give[p.seat],prompt});
    for(const p of s.players)assert.ok(give[p.seat].every(id=>s.players[(p.seat+step)%4].hand.some(t=>id===t.id)));
    const own=publicView(s,token(0));
    assert.deepEqual(own.players[0].received.slice().sort(),give[4-step].slice().sort());
    assert.ok(own.players.slice(1).every(p=>!p.received));
    assert.ok(publicView(s).players.every(p=>!p.received));
    assert.throws(()=>applyAction(s,token(0),{type:"exchange",tileIds:give[0],prompt}),e=>e.status===409);
    conservation(s);
  }
  assert.equal(s.game.phase,"discard");
  assert.equal(s.game.wall.length,99);
});
test("美式五張明組不補牌，打前換回百搭，過期換牌無效",()=>{
  const s=friends("american");
  const [p,q]=s.players;
  s.game.phase="discard";s.game.exchange=undefined;s.game.charleston=undefined;
  p.hand=tiles([0,1,2,3,4,5,6,7,8,9,10,11,12,13]);
  q.hand=tiles([0,0,0,joker,1,1,1,1,2,2,2,joker,22],500);
  s.game.lastDrawnId=p.hand.at(-1).id;
  const n=s.game.wall.length;
  applyAction(s,p.token,{type:"discard",tileId:p.hand[0].id});
  const call=choices(s,q).find(c=>c.consumeIds?.length===4);
  assert.ok(call);
  applyAction(s,q.token,{type:"claim",kind:"pon",consumeIds:call.consumeIds});
  for(const next of s.players.slice(2))if(s.game.phase==="claim" && choices(s,next).length)applyAction(s,next.token,{type:"pass"});
  assert.equal(q.melds[0].tiles.length,5);
  assert.equal(q.hand.length,9);
  assert.equal(s.game.wall.length,n);
  assert.equal(s.game.current,1);
  assert.ok(!choices(s,q).some(a=>a.type==="ankan" || a.type==="added"));
  // A separate existing exposure may be redeemed, with no extra draw.
  s.players[2].melds=[{kind:"pon",open:true,from:0,tiles:tiles([22,22,joker],600)}];
  const action=choices(s,q).find(c=>c.type==="redeem");
  assert.ok(action);
  const prompt=publicView(s,q.token).prompt;
  applyAction(s,q.token,{...action,prompt});
  assert.ok(q.hand.some(t=>t.id===602));
  assert.equal(s.players[2].melds[0].tiles[2].type,22);
  assert.throws(()=>applyAction(s,q.token,{...action,prompt}),e=>e.status===409);
  assert.ok(choices(s,q).some(a=>a.type==="tsumo"));
  applyAction(s,q.token,{type:"tsumo"});
  assert.deepEqual(s.game.result.deltas,[-80,240,-80,-80]);
});

import { settleOtherHands } from "../lib/world.ts";

test("菲律賓：七對加一組分順、刻，未成組、過界順不能胡",()=>{
  const r=preset("filipino");
  const score=types=>{
    const hand=tiles(types);
    return scoreWin(r,{hand,melds:[],seat:0,flowers:[{id:501,type:33}]},{dealer:0,wall:[{}],turn:4},hand.at(-1),true);
  };
  const pairs=[0,0,2,2,6,6,9,9,15,15,22,22,26,26];
  assert.ok(score([...pairs,10,11,12]).yaku.includes("七對加一組 2倍"));
  assert.ok(score([...pairs,13,13,13]).yaku.includes("七對加一組 2倍"));
  assert.equal(score([...pairs,12,14,17]),null);
  assert.equal(score([...pairs,7,8,9]),null);
  assert.ok(score([0,0,0,0,3,3,7,7,12,12,19,19,24,24,10,11,12]));
  assert.deepEqual([0,1,2,3].map(i=>payment(r,{},4,1,i,3)),[4,0,4,8]);
});
test("菲律賓：暗槓即付，字牌與花連續後補摸也只計一次",()=>{
  const s=friends("filipino");
  const p=s.players[0];
  p.hand=tiles([0,0,0,0,4,5,7,7,8,11,12,13,15,16,17,24,24]);
  s.game.lastDrawnId=p.hand.at(-1).id;
  s.game.wall=tiles([2,3,32,36,27],600);
  const before=p.flowers.length;
  applyAction(s,p.token,{type:"ankan",tileType:0});
  assert.deepEqual(s.players.map(p=>p.score),[3,-1,-1,-1]);
  assert.equal(p.flowers.length,before+3);
  assert.equal(p.hand.at(-1).type,3);
  assert.equal(s.game.wall.length,1);
});
test("古典：未胡三家彼此補差額，莊家雙收付，總分守恆",()=>{
  const s=friends("vintage");
  const [east,south,west,north]=s.players;
  for(const p of s.players)p.flowers=[];
  east.hand=tiles([2,2,2]); // 暗刻 4
  south.hand=tiles([0,0,0]); // 幺九暗刻 8
  west.hand=tiles([28,28]); // 非自風非圈風 0
  north.hand=tiles([13,14,15]);
  settleOtherHands(s.players,north.seat,s.game);
  // 東 -8 +8；南 +8 +8；西 -8 -8
  assert.deepEqual(s.players.map(p=>p.score),[0,16,-16,0]);
  assert.equal(s.game.adjustments.length,6);
  const pay=(winner,payer)=>payment(s.rules,s.game,48,winner,payer,1);
  assert.deepEqual([0,1,2,3].map(i=>pay(3,i)),[96,48,48,0]);
  assert.deepEqual([0,1,2,3].map(i=>pay(0,i)),[0,96,96,96]);
  const hand=tiles([0,8,9,17,18,26,27,28,29,30,31,32,33,33]);
  assert.equal(scoreWin(s.rules,{...east,hand},s.game,hand.at(-1),true).han,500);
});
