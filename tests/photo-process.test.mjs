import assert from "node:assert/strict";
import {test} from "node:test";
import {openPhoto,photoHeader,photoCrop,photoSize,photoLimit,suggestCrop} from "../app/photo-process.ts";

// Header-only fixtures: the browser, not this size/format preflight, verifies
// the compressed image data. Keep these tests runnable without a DOM or codecs.
const concat=(...items)=>Buffer.concat(items.map(item=>Buffer.from(item)));
const u32=(n,little=false)=>{
  const b=Buffer.alloc(4);
  if(little)b.writeUInt32LE(n);else b.writeUInt32BE(n);
  return b;
};
const chunk=(tag,data=[])=>concat(u32(data.length),tag,data,u32(0));
const png=(width,height,...parts)=>concat(
  [137,80,78,71,13,10,26,10],
  chunk("IHDR",concat(u32(width),u32(height),[8,6,0,0,0])),
  ...parts,chunk("IDAT","acTL"),chunk("IEND"));
const riff=(tag,data)=>concat(tag,u32(data.length,true),data,data.length%2?[0]:[]);
const webp=(...chunks)=>{
  const data=concat("WEBP",...chunks);
  return concat("RIFF",u32(data.length,true),data);
};
const vp8x=(flags=0,w=40)=>riff("VP8X",[flags,0,0,0,w-1,0,0,29,0,0]);
const vp8=riff("VP8 ",[0,0,0,0x9d,1,0x2a,40,0,30,0]);
const jpeg=(sof=0xc0)=>concat(
  [0xff,0xd8,0xff,0xe1,0,6,0xff,0xc0,0,1],
  [0xff,0xff,sof,0,11,8,0x0b,0xb8,0x0f,0xa0,1,1,0x11,0]);

test("local auto framing keeps offset subjects in landscape and portrait crops",()=>{
  const side=96;
  const scene=(cx,cy)=>{
    const rgba=new Uint8ClampedArray(side*side*4);
    for(let y=cy-5;y<cy+5;y++)for(let x=cx-5;x<cx+5;x++){
      rgba.set((x+y)%2?[255,51,120,255]:[255,253,33,255],4*(y*side+x));
    }
    return rgba;
  };
  for(const [cx,cy] of [[9,48],[85,48],[48,10],[48,84]]){
    const [w,h]=cx===48?[900,2400]:[2400,900];
    for(const target of ["cloth","back","face"]){
      const next=suggestCrop(w,h,target,scene(cx,cy),side);
      const rect=photoCrop(w,h,target,next);
      const x=w*cx/side,y=h*cy/side;
      assert.ok(rect.x<=x && x<rect.x+rect.width,JSON.stringify({cx,cy,next,target}));
      assert.ok(rect.y<=y && y<rect.y+rect.height);
      assert.equal(next.zoom,1);
    }
  }
});

test("automatic placement remains neutral on flat or uncropped backgrounds",()=>{
  const center={x:50,y:50,zoom:1},blank=new Uint8ClampedArray(96*96*4);
  for(const target of ["cloth","back","face"]){
    assert.deepEqual(suggestCrop(12000,2,target,blank,96),center);
    assert.deepEqual(suggestCrop(12,256,target,blank,96),center);
    const [w,h]=photoSize[target];
    assert.deepEqual(suggestCrop(w,h,target,blank,96),center);
  }
});

test("recognizes static raster headers without trusting extension or MIME",()=>{
  assert.deepEqual(photoHeader(png(8064,6048)),{mime:"image/png",width:8064,height:6048});
  for(const marker of [0xc0,0xc1,0xc2]){
    assert.deepEqual(photoHeader(jpeg(marker)),{mime:"image/jpeg",width:4000,height:3000});
  }
  const vp8l=riff("VP8L",concat([0x2f],u32((29<<14)+39,true)));
  for(const file of [webp(vp8),webp(vp8l),webp(vp8x(),riff("JUNK","ANIM!"),vp8l)]){
    assert.deepEqual(photoHeader(file),{mime:"image/webp",width:40,height:30});
  }
});

test("declines animated PNG and WebP even with a plausible static frame",()=>{
  for(const tag of ["acTL","fcTL","fdAT"])assert.throws(()=>photoHeader(png(100,100,chunk(tag))),/動圖/);
  for(const file of [webp(vp8x(2),vp8),webp(vp8,riff("ANMF",[])),webp(riff("ANIM",[]),vp8)]){
    assert.throws(()=>photoHeader(file),/動圖/);
  }
});

test("refuses malformed, truncated, unexpected and contradictory headers",()=>{
  const broken=jpeg();
  broken.writeUInt16BE(1,4);
  for(const file of [
    Buffer.from("<svg width='8'/>"),Buffer.from("GIF89a........"),Buffer.alloc(0),
    broken,jpeg().subarray(0,-1),png(0,12),png(1,1).subarray(0,-1),
    webp(vp8x(),vp8).subarray(0,-2),webp(vp8x(0,39),vp8),webp(vp8x()),webp(vp8,vp8),
    webp(riff("VP8L",[0x2f])),webp(riff("VP8 ",[0,0,0,0,1,0x2a,40,0,30,0])),
  ])assert.throws(()=>photoHeader(file),/靜態圖片/);
});

test("checks file and pixel ceilings before asking the browser to decode",async()=>{
  await assert.rejects(openPhoto({size:12*1024*1024+1}),/12 MiB/);
  await assert.rejects(openPhoto(new File(["<svg>not a raster</svg>"],"photo.png",{type:"image/png"})),/靜態圖片/);
  await assert.rejects(openPhoto(new File([png(10000,5100)],"photo.png")),/圖片尺寸過大/);
  for(const source of [png(12001,1),png(0xffffffff,0xffffffff),webp(riff("VP8L",[47,255,255,255,15]))])
    assert.throws(()=>photoHeader(source),/圖片尺寸過大/);
});

test("image crops cover the whole target, stay in bounds and preserve proportions",()=>{
  const center={x:50,y:50,zoom:1};
  assert.deepEqual(photoCrop(1200,1200,"cloth",center),{x:0,y:200,width:1200,height:800});
  assert.deepEqual(photoCrop(1200,1200,"face",center),{x:150,y:0,width:900,height:1200});
  assert.deepEqual(photoCrop(1200,1200,"back",{x:-1,y:101,zoom:9}),{x:0,y:800,width:300,height:400});
  for(const target of ["face","back","cloth"]){
    const [tw,th]=photoSize[target];
    for(const [w,h] of [[1,1],[1,12000],[4032,3024],[2160,3840],[12000,12]]){
      for(const v of [-10,0,50,100,123,NaN]){
        const rect=photoCrop(w,h,target,{x:v,y:v,zoom:v/30});
        assert.ok(rect.x>=0 && rect.y>=0 && rect.width>0 && rect.height>0);
        assert.ok(rect.x+rect.width<=w+1e-7 && rect.y+rect.height<=h+1e-7);
        assert.ok(Math.abs(rect.width/rect.height-tw/th)<1e-7);
      }
    }
  }
  assert.ok(Object.values(photoLimit).reduce((a,b)=>a+b,0)<1.1*1024*1024);
});
