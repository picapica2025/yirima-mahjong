// Photos stay in the browser. Only a fresh, bounded JPEG of the crop is saved.
export type PhotoTarget = "cloth" | "back" | "face";
export interface Crop { x:number; y:number; zoom:number }
export interface OpenPhoto {
  width:number; height:number;
  suggested:Record<PhotoTarget,Crop>;
  draw:(canvas:HTMLCanvasElement,target:PhotoTarget,crop:Crop,preview?:boolean)=>void;
  close:()=>void;
}
export const photoSize = {cloth:[1440,960],back:[360,480],face:[360,480]} as const;
// Count the whole data URL, including the MIME prefix and base64 overhead.
export const photoLimit = {cloth:720*1024,back:180*1024,face:180*1024} as const;
const maxBytes=12*1024*1024;

function invalid():never {throw new Error("請選擇完整的 JPG、PNG 或 WebP 靜態圖片。");}
function animated():never {throw new Error("暫不支援動圖，請先另存為靜態圖片。");}
function dimensions(width:number,height:number){
  if(!width || !height)invalid();
  if(width>12000 || height>12000 || width*height>50_000_000)
    throw new Error("圖片尺寸過大，請縮至 5,000 萬像素以內，單邊不超過 12,000 像素。");
  return {width,height};
}

// Check the declared size before calling a decoder. Chunk boundaries, not
// substring searches, distinguish animation from ordinary compressed data.
export function photoHeader(b:Uint8Array){
  const n=b.byteLength;
  if(n<12 || n>maxBytes)invalid();
  const v=new DataView(b.buffer,b.byteOffset,n);
  const tag=(i:number)=>String.fromCharCode(b[i],b[i+1],b[i+2],b[i+3]);
  if(v.getUint32(0)===0x89504e47 && v.getUint32(4)===0x0d0a1a0a){
    if(n<33 || v.getUint32(8)!==13 || tag(12)!=="IHDR")invalid();
    const size=dimensions(v.getUint32(16),v.getUint32(20));
    let idat=false;
    for(let i=33,count=0;i+12<=n && count<65536;count++){
      const length=v.getUint32(i),type=tag(i+4);
      i+=12+length;
      if(i>n || type==="IHDR")invalid();
      if(type==="acTL" || type==="fcTL" || type==="fdAT")animated();
      if(type==="IDAT" && length)idat=true;
      if(type==="IEND"){
        if(!idat || length!==0 || i!==n)invalid();
        return {mime:"image/png",...size};
      }
    }
    invalid();
  }
  if(v.getUint16(0)===0xffd8){
    // Skip APP/EXIF segments (which may contain their own JPEG thumbnails).
    for(let i=2,count=0;i+4<=n && count<65536;count++){
      if(b[i++]!==0xff)invalid();
      while(i<n && b[i]===0xff)i++;
      const marker=b[i++];
      if(i+2>n || marker===0xda || marker===0xd9)invalid();
      const length=v.getUint16(i);
      if(length<2 || i+length>n)invalid();
      if(marker>=0xc0 && marker<=0xcf && marker!==0xc4 && marker!==0xc8 && marker!==0xcc){
        // Do not skip unsupported frame headers looking for a later, smaller one.
        if(marker>0xc2)invalid();
        if(length<11 || length!==8+3*b[i+7])invalid();
        return {mime:"image/jpeg",...dimensions(v.getUint16(i+5),v.getUint16(i+3))};
      }
      i+=length;
    }
    invalid();
  }
  if(tag(0)==="RIFF" && tag(8)==="WEBP" && v.getUint32(4,true)+8===n){
    const le24=(i:number)=>v.getUint16(i,true)+65536*b[i+2];
    let extended,frame;
    for(let i=12,count=0;i<n;count++){
      if(count>=65536)invalid();
      if(i+8>n)invalid();
      const type=tag(i),len=v.getUint32(i+4,true),p=i+8;
      i=p+len+(len%2);
      if(i>n)invalid();
      if(type==="ANIM" || type==="ANMF")animated();
      if(type==="VP8X"){
        if(len!==10 || p!==20)invalid();
        if(b[p]&2)animated();
        extended=dimensions(1+le24(p+4),1+le24(p+7));
      }
      if(type==="VP8 " || type==="VP8L"){
        if(frame)invalid();
        if(type==="VP8 "){
          if(len<10 || b[p]&1 || le24(p+3)!==0x2a019d)invalid();
          frame=dimensions(v.getUint16(p+6,true)&0x3fff,v.getUint16(p+8,true)&0x3fff);
        }else{
          if(len<5 || b[p]!==0x2f)invalid();
          const bits=v.getUint32(p+1,true);
          frame=dimensions(1+(bits&0x3fff),1+((bits>>>14)&0x3fff));
        }
      }
    }
    if(!frame || (extended && (extended.width!==frame.width || extended.height!==frame.height)))invalid();
    return {mime:"image/webp",...frame};
  }
  invalid();
}

export function photoCrop(w:number,h:number,target:PhotoTarget,crop:Crop){
  const [tw,th]=photoSize[target];
  const zoom=Number.isFinite(crop.zoom)?Math.max(1,Math.min(3,crop.zoom)):1;
  const offset=(x:number)=>Number.isFinite(x)?Math.max(0,Math.min(100,x))/100:0.5;
  const scale=Math.min(w/tw,h/th)/zoom;
  const width=Math.min(w,tw*scale),height=Math.min(h,th*scale);
  return {x:(w-width)*offset(crop.x),y:(h-height)*offset(crop.y),width,height};
}

// Automatic framing is a sliding window over a tiny local thumbnail, not a
// face detector. A mild centre prior makes solid and busy textures stable.
// Only one axis overflows at zoom 1, even for an extreme panorama.
export function suggestCrop(w:number,h:number,target:PhotoTarget,pixels:Uint8ClampedArray,side:number):Crop{
  const center={x:50,y:50,zoom:1};
  const rect=photoCrop(w,h,target,center);
  const horizontal=rect.width/w<rect.height/h;
  const cells=Math.max(1,Math.round(side*(horizontal?rect.width/w:rect.height/h)));
  if(cells>=side || side<4 || side>128 || pixels.length!==side*side*4)return center;
  const bands=new Float64Array(side);
  const diff=(i:number,j:number)=>Math.abs(pixels[i]-pixels[j])+
    Math.abs(pixels[i+1]-pixels[j+1])+Math.abs(pixels[i+2]-pixels[j+2]);
  let sum=0,detail=0;
  for(let y=1;y<side-1;y++)for(let x=1;x<side-1;x++){
    const i=4*(y*side+x);
    const contrast=(diff(i,i-4)+diff(i,i-4*side))/6;
    if(contrast>=12)detail++;
    const chroma=Math.max(pixels[i],pixels[i+1],pixels[i+2])-Math.min(pixels[i],pixels[i+1],pixels[i+2]);
    const weight=Math.min(90,contrast)+chroma*.04;
    bands[horizontal?x:y]+=weight;
    sum+=weight;
  }
  // A small but distinct subject on an otherwise flat field can have
  // low average contrast. Count edges instead of averaging over the sky.
  if(detail<Math.max(2,side/5) || !sum)return center;
  let best=-Infinity,offset=50;
  const span=side-cells;
  for(let start=0;start<=span;start++){
    const position=start/span*100;
    let score=-.09*sum*Math.pow((position-50)/50,2);
    for(let k=0;k<cells;k++){
      const distance=2*(k+.5)/cells-1;
      score+=bands[start+k]*(1-.66*distance*distance);
    }
    if(score>best){best=score;offset=Math.round(position);}
  }
  if(Math.abs(offset-50)<6)return center;
  return {...center,[horizontal?"x":"y"]:offset};
}

function autoFrame(source:CanvasImageSource,w:number,h:number){
  const side=96, canvas=document.createElement("canvas");
  canvas.width=canvas.height=side;
  try{
    const ctx=canvas.getContext("2d");
    if(!ctx)throw new Error();
    ctx.fillStyle="#837b69";
    ctx.fillRect(0,0,side,side);
    ctx.drawImage(source,0,0,side,side);
    const pixels=ctx.getImageData(0,0,side,side).data;
    const cloth=suggestCrop(w,h,"cloth",pixels,side);
    const back=suggestCrop(w,h,"back",pixels,side);
    return {cloth,back,face:{...back}};
  }catch{
    // Some browsers restrict canvas reads. Manual centering still works.
    const middle={x:50,y:50,zoom:1};
    return {cloth:middle,back:middle,face:middle};
  }finally{canvas.width=0;}
}

async function decode(blob:Blob){
  if(typeof createImageBitmap==="function"){
    const source=await createImageBitmap(blob,{imageOrientation:"from-image"});
    return {source,width:source.width,height:source.height,release:()=>source.close()};
  }
  const source=new Image(),url=URL.createObjectURL(blob);
  try{
    source.src=url;
    await source.decode();
    return {source,width:source.naturalWidth,height:source.naturalHeight,release:()=>source.removeAttribute("src")};
  }finally{URL.revokeObjectURL(url);}
}

export async function openPhoto(file:File):Promise<OpenPhoto>{
  if(!file.size)invalid();
  if(file.size>maxBytes)throw new Error("圖片超過 12 MiB，請先縮小檔案。");
  const data=await file.arrayBuffer().catch(()=>{throw new Error("讀取失敗，請重新選擇圖片。");});
  const {mime}=photoHeader(new Uint8Array(data));
  // Decode only the bytes we inspected, never a caller-provided URL or MIME.
  const {source,width,height,release}=await decode(new Blob([data],{type:mime})).catch(invalid);
  try{dimensions(width,height);}catch(e){release();throw e;}
  let closed=false;
  return {
    width,height,suggested:autoFrame(source,width,height),
    draw(canvas,target,crop,preview=false){
      if(closed)throw new Error("圖片已關閉，請重新選擇。");
      const box=photoCrop(width,height,target,crop);
      const [w,h]=photoSize[target].map(value=>preview?value*3/8:value);
      if(canvas.width!==w)canvas.width=w;
      if(canvas.height!==h)canvas.height=h;
      const ctx=canvas.getContext("2d");
      if(!ctx)throw new Error("無法開啟預覽，請重新載入頁面。");
      ctx.fillStyle=target==="face"?"#fff9e7":"#114e46";
      ctx.fillRect(0,0,w,h);
      ctx.imageSmoothingQuality="high";
      ctx.drawImage(source,box.x,box.y,box.width,box.height,0,0,w,h);
    },
    close(){if(!closed){closed=true;release();}},
  };
}

function jpeg(canvas:HTMLCanvasElement,quality:number){
  return new Promise<Blob>((resolve,reject)=>{
    canvas.toBlob(blob=>blob?.size && blob.type==="image/jpeg"?resolve(blob):reject(),"image/jpeg",quality);
  });
}
function dataUrl(blob:Blob){
  return new Promise<string>((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>typeof reader.result==="string"?resolve(reader.result):reject();
    reader.onerror=reader.onabort=()=>reject();
    reader.readAsDataURL(blob);
  });
}

export async function encodePhoto(canvas:HTMLCanvasElement):Promise<string>{
  const {width,height}=canvas;
  const target=width===photoSize.cloth[0]?"cloth":"face";
  if(width!==photoSize[target][0] || height!==photoSize[target][1])invalid();
  const limit=photoLimit[target];
  // Snapshot now so a later slider change cannot change a retry's pixels.
  const snapshot=document.createElement("canvas");
  snapshot.width=width;snapshot.height=height;
  const small=document.createElement("canvas");
  try{
    const ctx=snapshot.getContext("2d");
    if(!ctx)throw new Error();
    ctx.drawImage(canvas,0,0);
    for(const [scale,quality] of [[1,0.89],[1,0.73],[0.75,0.72],[0.5,0.62]]){
      if(scale!==1){
        small.width=width*scale;small.height=height*scale;
        const down=small.getContext("2d");
        if(!down)throw new Error();
        down.imageSmoothingQuality="high";
        down.drawImage(snapshot,0,0,small.width,small.height);
      }
      const result=await jpeg(scale===1?snapshot:small,quality);
      if(Math.ceil(result.size/3)*4+23>limit)continue;
      const url=await dataUrl(result);
      if(url.startsWith("data:image/jpeg;base64,") && url.length<=limit)return url;
    }
  }catch{
    throw new Error("圖片轉換失敗，請換一張較小的圖片。");
  }finally{
    snapshot.width=small.width=0;
  }
  throw new Error("圖片壓縮後仍過大，請改用較小的圖片。");
}
