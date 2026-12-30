import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {validPhoto,storeSkins,readSkins,photoKey,imageVars,maxInk,places} from "../app/photo-skins.ts";

const jpeg="data:image/jpeg;base64,"+(await readFile(new URL("../public/mahjong-hall.jpg",import.meta.url))).toString("base64");
const sample="data:image/jpeg;base64,"+Buffer.from([255,216,255,224,...Array(46).fill(0),255,217]).toString("base64");

test("local crop schema rejects external URLs, CSS injection and non-JPEG data",()=>{
  for(const invalid of [null,[],{},"","url(a)","https://example.org/","data:image/svg+xml,xxx",
      sample+'");color:red',sample.slice(0,-8),sample.replace("jpeg","png"),sample.replace("/9j/","0000"),
      sample.slice(0,40)+" "+sample.slice(41),sample+"AAAA"]){
    assert.equal(validPhoto(invalid,"cloth"),false);
    assert.deepEqual(readSkins(JSON.stringify({cloth:{src:invalid,enabled:true}})),{});
  }
  for(const raw of [null,"null","[","{}","1","false"])assert.deepEqual(readSkins(raw),{});
  assert.equal(validPhoto(jpeg,"cloth"),true);
  assert.equal(validPhoto(jpeg,"back"),false);
});

test("three independent crops remain bounded, omit unknown keys, and can be toggled without losing the art",()=>{
  const result=readSkins(JSON.stringify({face:{src:sample,enabled:true,strength:9999,extra:true},
    back:{src:sample,enabled:false,strength:0},cloth:{src:jpeg,enabled:1,strength:50},
    key:"not part of the appearance"}));
  assert.deepEqual(Object.keys(result).sort(),places.slice().sort());
  assert.deepEqual(result.face,{src:sample,enabled:true,strength:maxInk.face});
  assert.equal(result.back.strength,1);
  assert.equal(result.cloth.enabled,false);
  const vars=imageVars(result);
  assert.equal(vars["--ink-face"],"0.31");
  assert.equal(vars["--skin-face"],'url("'+sample+'")');
  assert.equal(vars["--skin-back"],"none");
  assert.equal(vars["--ink-cloth"],"0");
  assert.deepEqual(readSkins(JSON.stringify(result)),result);
});

test("storage failures do not throw, clear unrelated settings or overwrite a seat",()=>{
  const old=Object.getOwnPropertyDescriptor(globalThis,"localStorage");
  const saved=new Map([["yique-riichi:ABC123","seat"],["yique:parlor:1","look"]]);
  try{
    Object.defineProperty(globalThis,"localStorage",{configurable:true,value:{
      setItem:(k,v)=>saved.set(k,v),removeItem:k=>saved.delete(k)}});
    const crop={back:{src:sample,enabled:true,strength:80}};
    assert.ok(storeSkins(crop));
    assert.deepEqual(readSkins(saved.get(photoKey)),crop);
    assert.ok(storeSkins({}));
    assert.deepEqual(Array.from(saved.values()),["seat","look"]);
    Object.defineProperty(globalThis,"localStorage",{configurable:true,get(){throw new Error("denied");}});
    assert.equal(storeSkins(crop),false);
    assert.equal(storeSkins({}),false);
  }finally{
    if(old)Object.defineProperty(globalThis,"localStorage",old);
    else delete globalThis.localStorage;
  }
});
