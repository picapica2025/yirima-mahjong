"use client";

import {useCallback,useEffect,useMemo,useRef,useState,type CSSProperties} from "react";
import {encodePhoto,openPhoto,photoCrop,type Crop,type OpenPhoto,type PhotoTarget} from "./photo-process";
import {locations,places,suggested,maxInk,imageVars,type Skins} from "./photo-skins";
import {TileFace,TileBack,TableFinish} from "./tiles";

const home:Crop={x:50,y:50,zoom:1};
const fresh=()=>({cloth:home,face:home,back:home});
type Mode=PhotoTarget|"set";
type Props={skins:Skins;commit:(next:Skins)=>boolean;persisted:boolean};

function Sample({target,style}:{target:PhotoTarget;style:CSSProperties}){
  return <div className="style-stage photo-stage" style={style} data-target={target}>
    <TableFinish/>
    <div className="photo-set"><TileBack/><TileBack/>
      {[4,18,33].map((type,i)=><TileFace tile={{type,id:i,red:!i}} key={i}/>)}
    </div>
  </div>;
}

function thumbnail(source:OpenPhoto,target:PhotoTarget,crop:Crop){
  const sheet=document.createElement("canvas");
  try {
    source.draw(sheet,target,crop,true);
    const url=sheet.toDataURL("image/jpeg",.86);
    if(!url.startsWith("data:image/jpeg;base64,"))throw new Error("無法讀取預覽。");
    return url;
  }finally{sheet.width=0;}
}

export function PhotoStudio({skins,commit,persisted}:Props){
  const input=useRef<HTMLInputElement>(null);
  const [mode,setMode]=useState<Mode>("set");
  const [focus,choose]=useState<PhotoTarget>("cloth");
  const [crops,setCrops]=useState(fresh);
  const [strengths,setStrengths]=useState({...suggested});
  const [framed,setFrame]=useState(false);
  const photo=useRef<OpenPhoto|null>(null);
  const [source,show]=useState<OpenPhoto|null>(null);
  const [previews,preview]=useState<Partial<Record<PhotoTarget,string>>>({});
  const ticket=useRef(0);
  const [busy,setBusy]=useState<"reading"|"saving"|"">("");
  const [note,report]=useState("");
  const [error,warn]=useState("");
  const [remove,askRemove]=useState<PhotoTarget|"all">();
  const [tune,tuning]=useState<PhotoTarget>();
  const target=mode==="set"?focus:mode;
  const crop=crops[target];
  const box=source && photoCrop(source.width,source.height,target,crop);
  const drag=useRef<{id:number;x:number;y:number;crop:Crop}|null>(null);

  useEffect(()=>()=>{ticket.current++;photo.current?.close();photo.current=null;},[]);
  const reset=useCallback(()=>{
    ticket.current++;
    photo.current?.close();
    photo.current=null;
    drag.current=null;
    setBusy("");show(null);setCrops(fresh());preview({});setStrengths({...suggested});setFrame(false);
    warn("");report("");askRemove(undefined);tuning(undefined);
  },[]);
  const pick=useCallback(async(file:File)=>{
    if(busy)return;
    reset();
    const req=ticket.current;
    setBusy("reading");
    try{
      const image=await openPhoto(file);
      if(ticket.current!==req){image.close();return;}
      photo.current=image;
      setCrops(image.suggested);
      show(image);
    }catch(e){if(ticket.current===req)warn(e instanceof Error?e.message:"無法載入這張圖片。");}
    finally{if(ticket.current===req)setBusy("");}
  },[busy,reset]);
  useEffect(()=>{
    // The tab button stays focused when opening this panel. Listen only
    // while this tab is mounted, and only to a user's actual paste event.
    const paste=(e:ClipboardEvent)=>{
      const file=e.clipboardData?.files[0];
      if(!file || e.defaultPrevented || !file.type.startsWith("image/"))return;
      e.preventDefault();
      void pick(file);
    };
    window.addEventListener("paste",paste);
    return ()=>window.removeEventListener("paste",paste);
  },[pick]);
  async function sample(){
    if(busy)return;
    reset();
    const req=ticket.current;
    setBusy("reading");
    try{
      // Fixed same-origin game artwork only, never a user-defined URL.
      const response=await fetch("/mahjong-hall.jpg",{redirect:"error",credentials:"omit"});
      if(!response.ok)throw new Error();
      const image=await response.blob();
      if(req===ticket.current)await pick(new File([image],"hall.jpg",{type:"image/jpeg"}));
    }catch{
      if(req===ticket.current){setBusy("");warn("大廳插畫暫時無法讀取，請改選本機圖片。");}
    }
  }
  useEffect(()=>{
    if(!source || crop===source.suggested[target])return;
    const frame=requestAnimationFrame(()=>{
      try {
        // Recompute only the crop being adjusted. No per-pointer JPEG is saved.
        const url=thumbnail(source,target,crop);
        preview(current=>({...current,[target]:url}));
      }catch{warn("無法產生預覽，請試試看較小的圖片。");}
    });
    return ()=>cancelAnimationFrame(frame);
  },[source,target,crop]);
  useEffect(()=>{
    if(!source)return;
    // Fill all three previews once, independently of the first destination.
    try{
      const first:Partial<Record<PhotoTarget,string>>={};
      for(const p of places)first[p]=thumbnail(source,p,source.suggested[p]);
      preview(first);
    }catch{warn("圖片太大，無法產生預覽。");}
  },[source]);

  const draft=useMemo(()=>{
    const next={...skins};
    for(const p of places){
      if((mode==="set"||p===mode) && source && previews[p])
        next[p]={src:previews[p],enabled:true,strength:strengths[p],framed:p==="cloth" && framed};
    }
    return imageVars(next) as CSSProperties;
  },[source,skins,mode,previews,strengths,framed]);

  async function apply(){
    if(busy || !source)return;
    const req=ticket.current;
    const next={...skins};
    setBusy("saving");warn("");report("");
    const sheet=document.createElement("canvas");
    try {
      for(const p of places){
        if(mode!=="set" && mode!==p)continue;
        source.draw(sheet,p,crops[p]);
        const src=await encodePhoto(sheet);
        if(req!==ticket.current)return;
        next[p]={src,strength:strengths[p],enabled:true,framed:p==="cloth" && framed};
      }
      const saved=commit(next);
      reset();
      report((mode==="set"?"整套圖片":locations[mode]+"圖片")+"已套用"+(saved?"並儲存。":"，僅這次有效。"));
    }catch(e){
      if(req===ticket.current){setBusy("");warn(e instanceof Error?e.message:"套用失敗，請換一張圖片。");}
    }finally{sheet.width=0;}
  }
  function dropPhoto(){
    if(!remove)return;
    const next={...skins};
    for(const p of places)if(remove==="all" || remove===p)delete next[p];
    const ok=commit(next);
    askRemove(undefined);
    report(ok?"已移除選取的圖片。":"已在此分頁停用，無法清除瀏覽器儲存的圖片。");
  }
  const adjust=(values:Partial<Crop>)=>setCrops(all=>({...all,[target]:{...all[target],...values}}));
  const status=busy==="reading"?"正在讀取圖片…":busy==="saving"?"正在套用圖片…":note;
  return <section className="photo-studio" aria-label="自訂圖片"
    onDragOver={e=>{e.preventDefault();e.dataTransfer.dropEffect="copy";}}
    onDrop={e=>{e.preventDefault();const file=e.dataTransfer.files[0];if(file)void pick(file);}}>
    {!tune && <fieldset disabled={!!busy}><legend>套用位置</legend>
      <div className="photo-tabs">
        {(["set",...places] as Mode[]).map(p=><button key={p} type="button" aria-pressed={mode===p}
          onClick={()=>{setMode(p);if(p!=="set")choose(p);report("");askRemove(undefined);}}>
          {p==="set"?"整套":locations[p]}</button>)}
      </div>
    </fieldset>}
    <input hidden type="file" aria-label="選擇本機圖片" ref={input} accept="image/jpeg,image/png,image/webp"
      onChange={e=>{const file=e.target.files?.[0];e.target.value="";if(file)void pick(file);}}/>
    {!source && !tune && <button type="button" className="photo-pick" disabled={!!busy} onClick={()=>input.current?.click()}>
      <svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
        <rect x="3" y="5" width="26" height="22" rx="4"/><circle cx="11" cy="12" r="2.5"/>
        <path d="m4 23 7-5 4 3 7-9 7 9"/></svg>
      <strong>選擇圖片</strong><span>也能拖入或貼上 · JPG、PNG、WebP · 12 MiB 內</span>
    </button>}
    {!source && !tune && <button className="art-sample" type="button" disabled={!!busy} onClick={sample}>
      <img src="/mahjong-hall.jpg" width="68" height="33" alt=""/>試用大廳插畫
    </button>}
    {source && box && <>
      <Sample style={draft} target={target}/>
      <fieldset disabled={!!busy} className="photo-tuning">
        <legend>{mode==="set"?"分別調整裁切":locations[target]+"裁切"}</legend>
        {mode==="set" && <div className="photo-tabs">
          {places.map(p=><button key={p} type="button" aria-pressed={target===p} onClick={()=>choose(p)}>調整{locations[p]}</button>)}
        </div>}
        <div className="crop-row">
          <div className={"crop-window crop-"+target}
            style={{backgroundImage:previews[target]?'url("'+previews[target]+'")':undefined}}
            onPointerDown={e=>{
              if(busy||!e.isPrimary)return;
              e.currentTarget.setPointerCapture(e.pointerId);
              drag.current={id:e.pointerId,x:e.clientX,y:e.clientY,crop};
            }}
            onLostPointerCapture={()=>{drag.current=null;}}
            onPointerMove={e=>{
              const d=drag.current;
              if(!d||d.id!==e.pointerId||busy)return;
              const limit=(v:number)=>Math.round(Math.min(100,Math.max(0,v)));
              const dx=(e.clientX-d.x)/e.currentTarget.clientWidth;
              const dy=(e.clientY-d.y)/e.currentTarget.clientHeight;
              adjust({
                x:source.width-box.width>1?limit(d.crop.x-dx*100*box.width/(source.width-box.width)):50,
                y:source.height-box.height>1?limit(d.crop.y-dy*100*box.height/(source.height-box.height)):50,
              });
            }}/>
          <div className="sliders">
            <label>縮放<input type="range" min={1} max={3} step={.05} value={crop.zoom}
              onChange={e=>adjust({zoom:e.target.valueAsNumber})}/><span>{Math.round(crop.zoom*100)}%</span></label>
            <label>水平<input type="range" min={0} max={100} value={crop.x} disabled={source.width-box.width<=1}
              onChange={e=>adjust({x:e.target.valueAsNumber})}/><span>{crop.x}%</span></label>
            <label>垂直<input type="range" min={0} max={100} value={crop.y} disabled={source.height-box.height<=1}
              onChange={e=>adjust({y:e.target.valueAsNumber})}/><span>{crop.y}%</span></label>
            <label>濃度<input type="range" min={1} max={maxInk[target]} value={strengths[target]}
              onChange={e=>setStrengths({...strengths,[target]:e.target.valueAsNumber})}/><span>{strengths[target]}%</span></label>
          </div>
        </div>
        {target==="cloth" && <label className="photo-frame"><input type="checkbox" checked={framed}
          onChange={e=>setFrame(e.target.checked)}/>保留竹紋與桌心圖案</label>}
        <p className="hint">已按畫面細節自動取景。拖動小圖能微調位置，放大後可移動更多。牌面只加淡紋，保留原牌值。</p>
        <div className="photo-actions">
          <button type="button" className="text-button" onClick={()=>input.current?.click()}>換一張</button>
          <button type="button" className="text-button" onClick={()=>adjust(home)}>置中</button>
          <button type="button" className="text-button" onClick={()=>{adjust(source.suggested[target]);setStrengths({...strengths,[target]:suggested[target]});}}>自動取景</button>
        </div>
      </fieldset>
      <div className="photo-actions apply-photo">
        <button type="button" className="quiet-button" onClick={reset}>取消</button>
        <button type="button" className="primary-button" disabled={!!busy||!previews[target]} onClick={apply}>
          {mode==="set"?"套用整套":"套用到"+locations[mode]}
        </button>
      </div>
    </>}
    {error && <p role="alert">{error}</p>}
    <p role="status">{status}</p>
    {!source && !busy && places.some(p=>skins[p]) && <div className="saved-photos">
      <h3>我的圖片</h3>
      {places.map(p=>{
        const f=skins[p];if(!f)return null;
        if(p===tune){
          const next={...skins,[p]:{...f,enabled:true,strength:strengths[p],framed:p==="cloth" && framed}};
          return <fieldset className="tune-photo" key={p}>
            <legend>調整已存{locations[p]}</legend>
            <Sample target={p} style={imageVars(next) as CSSProperties}/>
            <div className="sliders">
              <label>濃度<input type="range" min={1} max={maxInk[p]} value={strengths[p]}
                onChange={e=>setStrengths({...strengths,[p]:e.target.valueAsNumber})}/><span>{strengths[p]}%</span></label>
            </div>
            {p==="cloth" && <label className="photo-frame"><input type="checkbox" checked={framed}
              onChange={e=>setFrame(e.target.checked)}/>保留竹紋與桌心圖案</label>}
            <div className="photo-actions">
              <button type="button" className="text-button" onClick={reset}>取消</button>
              <button type="button" className="quiet-button" onClick={()=>{
                const ok=commit(next);
                reset();report(ok?"已更新"+locations[p]+"。":"已套用，僅這次有效。");
              }}>套用變更</button>
            </div>
          </fieldset>;
        }
        if(tune)return null;
        return <div className="saved-photo" key={p}>
          <i aria-hidden="true" style={{backgroundImage:'url("'+f.src+'")'}}/>
          <label><input type="checkbox" checked={f.enabled} onChange={()=>{
            commit({...skins,[p]:{...f,enabled:!f.enabled}});report("");askRemove(undefined);
          }}/>{locations[p]}</label>
          <button type="button" className="text-button" aria-label={"微調"+locations[p]+"圖片"} onClick={()=>{
            tuning(p);setStrengths({...suggested,[p]:f.strength});setFrame(!!f.framed);
            report("");askRemove(undefined);
          }}>微調</button>
          <button type="button" className="text-button" aria-label={"移除"+locations[p]+"圖片"} onClick={()=>askRemove(p)}>移除</button>
        </div>;
      })}
      {!tune && (remove?<div className="photo-actions">
        <span>移除{remove==="all"?"全部":locations[remove]}圖片？</span>
        <button type="button" className="text-button" onClick={()=>askRemove(undefined)}>取消</button>
        <button type="button" className="quiet-button" onClick={dropPhoto}>確認移除</button>
      </div>:<button type="button" className="text-button" onClick={()=>askRemove("all")}>移除全部圖片</button>)}
    </div>}
    <p className="hint">{persisted?"只在此瀏覽器儲存裁切後的圖片，不上傳原圖，也不分享給同桌。":"瀏覽器無法儲存變更，重新整理可能回到先前設定。"}</p>
  </section>;
}
