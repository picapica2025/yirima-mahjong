// Read-only QA: PNG scanline reconstruction (no editing or resampling).
import {inflateSync} from "node:zlib";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
const digest=b=>createHash("sha256").update(b).digest("hex");
export function verifyAtlas(bytes){
  assert.equal(bytes.readUInt32BE(0),0x89504e47);
  const w=bytes.readUInt32BE(16),h=bytes.readUInt32BE(20);
  assert.deepEqual([w,h,bytes[24],bytes[25],bytes[28]],[768,896,8,6,0]);
  const packed=[];
  for(let i=8;i<bytes.length;) {
    const len=bytes.readUInt32BE(i);
    if(bytes.toString("ascii",i+4,i+8)==="IDAT")packed.push(bytes.subarray(i+8,i+8+len));
    i+=len+12;
  }
  const raw=inflateSync(Buffer.concat(packed),{maxOutputLength:(w*4+1)*h});
  const pixels=Buffer.alloc(w*h*4);
  for(let y=0;y<h;y++) {
    const start=(4*w+1)*y,mode=raw[start];
    assert(mode<=4);
    for(let x=0;x<w*4;x++){
      const i=4*w*y+x;
      const a=x>=4?pixels[i-4]:0,b=y?pixels[i-4*w]:0,c=y&&x>=4?pixels[i-4*w-4]:0;
      const p=a+b-c,u=Math.abs(p-a),v=Math.abs(p-b),t=Math.abs(p-c);
      const paeth=u<=v&&u<=t?a:v<=t?b:c;
      pixels[i]=(raw[start+1+x]+[0,a,b,(a+b)>>1,paeth][mode])&255;
    }
  }
  const seen=new Set(),bounds=[];
  for(let n=0;n<56;n++){
    const left=n%8*96,top=Math.floor(n/8)*128,rows=[];
    let x0=96,x1=0,y0=128,y1=0,ink=0;
    for(let y=0;y<128;y++){
      const start=4*((top+y)*w+left);
      const row=pixels.subarray(start,start+4*96);
      rows.push(row);
      for(let x=0;x<96;x++)if(row[4*x+3]>8){
        ink++;x0=Math.min(x0,x);x1=Math.max(x1,x);
        y0=Math.min(y0,y);y1=Math.max(y1,y);
      }
    }
    assert(ink>300,"blank cell "+n);
    const hash=digest(Buffer.concat(rows));
    assert(!seen.has(hash),"duplicate cell "+n);
    seen.add(hash);
    if(n<53)bounds.push({n,x0,x1,y0,y1,ink});
    else assert(ink>=9700 && x0>=4 && y0>=6 && x1<=91 && y1<=121,"tile back edge or fill");
  }
  return bounds;
}
