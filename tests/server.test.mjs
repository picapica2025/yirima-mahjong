import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import test from "node:test";
import { ruleIds } from "../lib/variants.ts";

test("server: every preset, privacy, join, custom options and restart during exchange",async()=>{
  if (process.platform === "win32" && !process.env.MAHJONG_QA_DIR) throw Error("Use the preflighted QA runner");
  process.env.MAHJONG_DATA_DIR = await mkdtemp(resolve(process.env.MAHJONG_QA_DIR || tmpdir(),"mahjong-http-"));
  process.env.HOST="127.0.0.1";
  process.env.PORT="0";
  let service, base;
  async function launch(n) {
    service=await import("../portable/server.mjs?session="+n);
    if (!service.server.listening) await once(service.server,"listening");
    base="http://127.0.0.1:"+service.server.address().port+"/api/rooms";
  }
  const request=async(code="",body,token)=>{
    const r=await fetch(base+(code?"/"+code:""),{
      method:body?"POST":"GET",headers:{"Content-Type":"application/json","X-Mahjong-Seat":token || ""},
      body:body?JSON.stringify(body):undefined,
    });
    assert.match(r.headers.get("cache-control"),/no-store/);
    return {status:r.status, ...await r.json()};
  };
  try {
    await launch(1);
    for(const id of ruleIds) {
      const rules=id==="custom"?{id,rounds:1,cards:16,flowers:8,chi:false,joker:33}: {id};
      const game=await request("",{name:"我",rules,practice:true});
      assert.equal(game.status,201);
      assert.equal(game.room.rules.id,id);
      assert.equal(game.room.players.length,4);
      assert.equal(game.room.players[0].hand.length,["custom","taiwan","filipino","fuzhou"].includes(id)?17:14);
      assert.equal(game.room.players.filter(p=>p.bot).length,3);
      const seen=await request(game.room.code);
      assert.equal(seen.room.viewerSeat,null);
      assert.ok(seen.room.players.every(p=>!p.hand && !p.token));
      assert.equal(seen.room.availableActions.length,0);
      if(id==="custom") assert.equal(seen.room.rules.chi,false);
      const own=await request(game.room.code,undefined,game.token);
      assert.deepEqual(own.room,game.room);
    }
    assert.equal((await request("",{name:"玩家",rules:{id:"bad"}})).status,400);
    const {token,room}=await request("",{name:"房主",rules:{id:"battle"}});
    const code=room.code;
    const friend=await request(code,{op:"join",name:"朋友"});
    assert.equal(friend.status,201);
    assert.equal((await request(code,{op:"action",token:friend.token,action:{type:"fill"}})).status,400);
    const start=await request(code,{op:"action",token,action:{type:"fill"}});
    assert.equal(start.room.game.phase,"exchange");
    const hand=start.room.players[0].hand;
    const ids=[0,1,2].map(s=>hand.filter(t=>Math.floor(t.type/9)===s)).find(g=>g.length>=3).slice(0,3).map(t=>t.id);
    const exchange=await request(code,{op:"action",token,action:{type:"exchange",tileIds:ids}});
    assert.ok(exchange.room.players[0].ready);
    assert.ok(!exchange.room.game.exchange);
    const before=await request(code,undefined,friend.token);
    assert.ok(!before.room.players[0].hand);
    await service.stop();
    await launch(2);
    assert.deepEqual(await request(code,undefined,friend.token),before);
    const after=await request(code,undefined,token);
    assert.deepEqual(after.room,exchange.room);
    assert.equal((await request(code,{op:"action",token,action:{type:"exchange",tileIds:ids}})).status,400);
    assert.equal((await request(code,undefined,token)).revision,exchange.revision);
  }finally{
    if(service?.server.listening) await service.stop();
  }
});
