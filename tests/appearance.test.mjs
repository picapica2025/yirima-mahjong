import assert from "node:assert/strict";
import test from "node:test";
import {albumGroups,albumTile,defaults,faceIndex,readLook,tileNote,visibleMeld,wildRole,riverMatches} from "../app/appearance.ts";
import {preset} from "../lib/variants.ts";

test("river hints include offscreen tiles, group red fives, skip calls and ignore hands",()=>{
  const drops=Array.from({length:13},(_,i)=>({tile:{type:i,id:i}}));
  const seats=[
    {discards:[{tile:{id:33,type:13}},...drops]},
    {discards:[{tile:{id:34,type:13,red:true}},{tile:{id:35,type:13},called:true}]},
    {discards:[],hand:[{id:36,type:13}]},
    {discards:[{tile:{id:40,type:0}}]},
  ];
  assert.equal(riverMatches(seats,13),2);
  assert.equal(riverMatches(seats,0),2);
  assert.equal(riverMatches(seats,22),0);
});

test("regional badges reflect the live wildcard, not a flower's printed name",()=>{
  const two={...preset("tianjin"),joker:8,secondJoker:0};
  assert.deepEqual([8,0,1].map(i=>wildRole(two,i)),["混兒","混兒",undefined]);
  assert.equal(wildRole({...preset("fuzhou"),joker:18},18),"金");
  assert.equal(wildRole(preset("hangzhou"),31),"財神");
  assert.equal(wildRole(preset("red"),33),"賴子");
  assert.equal(wildRole({...preset("beijing"),joker:1},1),"混");
  assert.equal(wildRole({...preset("wuhan"),joker:32},32),"賴子");
  assert.equal(wildRole(preset("american"),46),"百搭");
  for(const type of [31,46,48])assert.equal(wildRole(preset("suzhou"),type),undefined);
  assert.equal(wildRole(preset("wuhu"),33),undefined);
});

test("old, corrupted or unrelated preferences cannot choose arbitrary assets",()=>{
  for(const raw of [null,"","null","{","[]","true",'{"table":"constructor","back":"__proto__","large":1,"motion":0}']){
    assert.deepEqual(readLook(raw),defaults);
  }
  for(const table of ["jade","indigo","plum"])for(const back of ["lotus","star","knot"]){
    const look={table,back,depth:"classic",large:true,motion:false};
    assert.deepEqual(readLook(JSON.stringify({...look,other:"discarded"})),look);
  }
});

test("legacy tables retain their back and motion while depth falls back safely",()=>{
  for(const depth of ["slim","classic","deep",null,"constructor",{},false,undefined]){
    const old={table:"plum",back:"star",motion:false,large:true,depth};
    assert.deepEqual(readLook(JSON.stringify(old)),{...old,depth:typeof depth==="string" && depth!=="constructor"?depth:"classic"});
  }
});

test("the 53 carvings have stable indices and do not depend on the copy id",()=>{
  for(let type=0;type<50;type++)for(const id of [0,57,200]) {
    assert.equal(faceIndex({type,id}),type);
    const red=[4,13,22].indexOf(type);
    assert.equal(faceIndex({type,id,red:true}),red<0?type:50+red);
  }
});

test("the face guide visits all 53 atlas cells exactly once without exposing backs",()=>{
  const ids=albumGroups.flatMap(([,start,n])=>Array.from({length:n},(_,i)=>start+i));
  assert.deepEqual(ids,Array.from({length:53},(_,i)=>i));
  for(const i of ids){
    assert.equal(faceIndex(albumTile(i)),i);
    assert.ok(tileNote(i).length>15);
  }
  for(const i of [-1,1.5,53,54,55,NaN])assert.throws(()=>albumTile(i),RangeError);
  assert.match(tileNote(18),/孔雀/);
  assert.match(tileNote(31),/白板/);
  assert.match(tileNote(46),/美式牌卡.*蘇州桌/);
  assert.match(tileNote(52),/赤五/);
});

test("closed kan covers both ends and preserves every red five and game object",()=>{
  for(let i=0;i<4;i++){
    const tiles=Object.freeze([0,1,2,3].map(id=>Object.freeze({type:4,id,red:id===i})));
    const meld={kind:"kan",tiles,open:false};
    const view=visibleMeld(meld);
    assert.deepEqual([view[0],view[3]],[null,null]);
    assert.equal(view.filter(t=>t?.red).length,1);
    assert.equal(view.filter(Boolean).length,2);
    assert.deepEqual(tiles.map(t=>t.id),[0,1,2,3]);
    assert.deepEqual(visibleMeld({...meld,open:true}),tiles);
  }
});
