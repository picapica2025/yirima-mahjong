import {photoLimit,type PhotoTarget} from "./photo-process.ts";

export const photoKey="yique:images:1";
export const locations={cloth:"桌布",back:"牌背",face:"牌面"};
export const places=Object.keys(locations) as PhotoTarget[];
export const suggested={cloth:56,back:100,face:20};
export const maxInk={cloth:78,back:100,face:31};
export interface Finish { src:string; strength:number; enabled:boolean; framed?:boolean }
export type Skins=Partial<Record<PhotoTarget,Finish>>;

// Only our own recompressed raster can become a CSS background. Never use a
// URL, CSS string, filename or MIME supplied by the storage layer directly.
export function validPhoto(value:unknown,target:PhotoTarget): value is string {
  if(typeof value!=="string" || value.length>photoLimit[target] ||
      !value.startsWith("data:image/jpeg;base64,/9j/") || value.length<64)return false;
  const base64=value.slice(23);
  if(base64.length%4 || /[^A-Za-z0-9+/]/.test(base64.replace(/={1,2}$/,"")))return false;
  try {
    const tail=atob(base64.slice(-8));
    return tail.endsWith("\xff\xd9");
  } catch {return false;}
}

export function readSkins(raw:string|null):Skins {
  const result:Skins={};
  if(!raw || raw.length>1_110_000)return result;
  try {
    const items=JSON.parse(raw);
    for(const p of places){
      const f=items?.[p];
      if(!validPhoto(f?.src,p))continue;
      result[p]={src:f.src,enabled:f.enabled===true,...(p==="cloth" && f.framed===true?{framed:true}:{}),strength:Number.isInteger(f.strength)?
        Math.min(maxInk[p],Math.max(1,f.strength)):suggested[p]};
    }
  } catch {return {};}
  return result;
}

// The three images do not share storage with the much smaller table settings
// or seat credentials. Swapping colours never serializes these JPEGs.
export function storeSkins(next:Skins):boolean {
  try {
    if(places.some(p=>next[p]))localStorage.setItem(photoKey,JSON.stringify(next));
    else localStorage.removeItem(photoKey);
    return true;
  }catch{return false;}
}

export function imageVars(skins:Skins) {
  const vars:Record<string,string>={};
  vars["--inlay"]=skins.cloth?.enabled && !skins.cloth.framed?"0":"1";
  for(const p of places){
    const f=skins[p];
    vars["--skin-"+p]=f?.enabled?'url("'+f.src+'")':"none";
    vars["--ink-"+p]=f?.enabled?String(f.strength/100):"0";
  }
  return vars;
}
