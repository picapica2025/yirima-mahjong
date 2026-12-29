import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import test from "node:test";

// Run the deployed route code against the actual migration. This adapter is
// deliberately small: no Worker, network, remote database or user rooms.
const db = new DatabaseSync(":memory:");
db.exec(readFileSync(new URL("../drizzle/0000_careful_tony_stark.sql",import.meta.url),"utf8"));
let collisions = 0;
globalThis.__mahjongTestDb = {
  prepare(sql) {
    assert.ok(!/CREATE |DROP |ALTER /i.test(sql),"schema owned by migrations");
    const stmt=db.prepare(sql);
    return { bind(...args) {
      return {
        async first() { return stmt.get(...args) ?? null; },
        async run() {
          const {changes}=stmt.run(...args);
          if (sql.startsWith("UPDATE") && !changes) collisions++;
          return {meta:{changes}};
        }
      };
    }};
  }
};
const mock=registerHooks({
  resolve(name,ctx,next) {
    if (name==="cloudflare:workers") return {
      url:"data:text/javascript,export const env={DB:globalThis.__mahjongTestDb}",
      shortCircuit:true
    };
    return next(name,ctx);
  }
});
const {POST:create}=await import("../app/api/rooms/route.ts");
const {GET,POST}=await import("../app/api/rooms/[code]/route.ts");
mock.deregister();
delete globalThis.__mahjongTestDb;
test.after(()=>db.close());
const post=(path,body)=>new Request("https://mahjong.example/api/rooms"+path,{
  method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)
});
async function make(rules,practice=false){
  const res=await create(post("",{name:"東",rules,practice}));
  assert.equal(res.status,201);
  const data=await res.json();
  const code=data.room.code;
  const ctx={params:Promise.resolve({code})};
  const send=async body=>{
    const response=await POST(post("/"+code,body),ctx);
    return {status:response.status,...await response.json()};
  };
  const read=async token=>{
    const res=await GET(new Request("https://mahjong.example/api/rooms/"+code,{
      headers:token?{"X-Mahjong-Seat":token}:{}
    }),ctx);
    assert.equal(res.headers.get("Cache-Control"),"private, no-store");
    return res.json();
  };
  return {...data,send,read};
}
test("Workers: simultaneous admissions do not lose seats; duplicate actions cannot advance twice",async()=>{
  const {send,read,token}=await make({id:"taiwan"});
  const results=await Promise.all(["南","西","北","第五位"].map(name=>send({op:"join",name})));
  assert.equal(results.filter(r=>r.status===201).length,3);
  assert.equal(results.filter(r=>r.status===409).length,1);
  assert.ok(collisions>0,"exercise the revision guard");
  const all=await read(token);
  assert.equal(all.revision,3);
  assert.equal(all.room.players.length,4);
  const start={op:"action",token,action:{type:"start",prompt:all.room.prompt}};
  const attempts=await Promise.all([send(start),send(start)]);
  assert.deepEqual(attempts.map(a=>a.status).sort(),[200,409]);
  assert.equal((await read(token)).revision,4);
  const publicRoom=(await read()).room;
  assert.equal(publicRoom.viewerSeat,null);
  assert.ok(publicRoom.players.every(p=>!p.token && !p.hand));
  assert.equal(publicRoom.game.wall,undefined);
  assert.equal(publicRoom.prompt,undefined);
  assert.deepEqual(publicRoom.players.map(p=>p.handCount),[17,16,16,16]);
  for(const friend of results.filter(r=>r.token)){
    const {room}=await read(friend.token);
    assert.equal(room.players.filter(p=>p.hand).length,1);
    assert.equal(room.players[room.viewerSeat].hand.length,16);
    const retry=await send({op:"join",name:"回來了",token:friend.token});
    assert.equal(retry.room.viewerSeat,friend.room.viewerSeat);
  }
});
test("Workers: malformed rules and action errors are rejected without committing a revision",async()=>{
  assert.equal((await create(post("",{name:"東",rules:{id:"red",joker:25}}))).status,400);
  const {read,send,token}=await make({id:"battle"},true);
  const view=await read(token);
  assert.equal(view.room.game.phase,"exchange");
  assert.equal(view.room.players.filter(p=>p.ready).length,3);
  assert.equal((await send({op:"action",token,action:{type:"exchange",tileIds:[1,1,1]}})).status,400);
  assert.equal((await send({op:"action",token:"wrong",action:{type:"tick"}})).status,403);
  assert.deepEqual(await read(token),view);
});
