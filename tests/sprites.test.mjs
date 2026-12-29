import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {createHash} from "node:crypto";
import {faces,cornerArt,medallion,cloth,detailSvg} from "../art/parlor/masters.mjs";
import {verifyAtlas} from "../art/parlor/verify-atlas.mjs";
import {styleFor} from "../art/parlor/animation.mjs";
const read=path=>readFile(new URL("../"+path,import.meta.url));
const sha=bytes=>createHash("sha256").update(bytes).digest("hex");

test("the printed pips and bamboo stems match their ranks, including red fives",()=>{
  const pips=svg=>svg.match(/<circle cx="0" cy="0" r="14"/g)?.length??0;
  const stems=svg=>svg.match(/<rect x="-7.5" y="-16" width="15" height="32"/g)?.length??0;
  // One circle is the large rosette and one bamboo is the peacock.
  assert.match(detailSvg(9),/<circle cx="0" cy="0" r="39"/);
  assert.match(detailSvg(18),/<ellipse cx="0" cy="41"/);
  for(let rank=2;rank<=9;rank++){
    assert.equal(pips(detailSvg(8+rank)),rank);
    assert.equal(stems(detailSvg(17+rank)),rank);
  }
  assert.equal(pips(detailSvg(51)),5);
  assert.equal(stems(detailSvg(52)),5);
  for(const [normal,red] of [[4,50],[13,51],[22,52]]){
    const pigments=svg=>svg.replaceAll(/#[\da-f]{6}/gi,"#");
    assert.equal(pigments(detailSvg(normal)),pigments(detailSvg(red)));
    assert.match(detailSvg(red),/#c32726/);
    assert.doesNotMatch(detailSvg(red),/#152b3b|#00785d|#194c85/);
  }
});

test("magnified artwork uses the same geometry as its corresponding sheet cell",()=>{
 const sheet=faces(), seen=new Set();
 for(let i=0;i<53;i++) {
   const svg=detailSvg(i);
   assert.match(svg,/viewBox="0 0 96 128"/);
   const art=svg.replace(/^<svg[^>]*>/,"").replace(/<\/svg>$/,"");
   const position="translate("+i%8*96+" "+Math.floor(i/8)*128+") rotate(0) scale(1)";
   assert.ok(sheet.includes('<g transform="'+position+'">'+art+'</g>'),"wrong slot "+i);
   seen.add(art);
 }
 assert.equal(seen.size,53);
 assert.throws(()=>detailSvg(53));
});

test("all 53 faces and 3 opaque backs are distinct, nonempty and isolated",async()=>{
 const cells=verifyAtlas(await read("public/parlor/tiles.png"));
 assert.equal(cells.length,53);
 for(const {n,x0,x1,y0,y1} of cells){
   if((n>=9 && n<27)||n===51||n===52)assert(y0>=33,"rank overlap on "+n);
   if(n>=34 && n<50)assert(y1<=95,"flower caption overlap on "+n);
   assert(x0>=2 && x1<=93 && y0>=2 && y1<=125,"ink is touching the edge of face "+n);
 }
});

test("original SVGs and shipped Forge sheets match the approved output",async()=>{
 const assets=JSON.parse(await read("art/parlor/checksums.json"));
 for(const [id,make] of Object.entries({tiles:faces,crest:medallion,bamboo:cornerArt,velvet:cloth})) {
   const svg=make();
   assert.doesNotMatch(svg,/<(?:image|script|text|foreignObject)|https:\/\/|NaN|undefined/);
   assert.equal(sha(svg),assets[id].vector,id+" source");
 }
 for(const id of ["tiles","crest","bamboo","velvet","gilt"]){
   const png=await read("public/parlor/"+id+".png");
   assert.equal(sha(png),assets[id].sha256,id+" raster");
   assert.equal(png.byteLength,assets[id].size);
 }
});

test("draw, discard and win timelines follow the verified Forge frame map",async()=>{
 const frames=JSON.parse(await read("art/parlor/gilt.map.json"));
 const css=await read("app/gilt.css");
 assert.equal(styleFor(frames),String(css).replaceAll("\r\n","\n"));
 assert.equal(frames.frames.length,26);
 assert.equal(frames.meta.frameTags.length,3);
 const png=await read("public/parlor/gilt.png");
 assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[frames.meta.size.w,frames.meta.size.h]);
});
