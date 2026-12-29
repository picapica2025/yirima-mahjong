"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { TileBack, TileFace, tileName } from "./tiles";

import { albumGroups, albumTile, tileNote, backs, tables, readLook, defaults, type Look } from "./appearance";

const key="yique:parlor:1";
const artwork="/parlor/tiles.png?v=5";
let preparing:Promise<void>|undefined;
async function decodeSheet(src:string){
  const sheet=new Image();
  await new Promise<void>((ok,fail)=>{
    sheet.onload=()=>ok();
    sheet.onerror=()=>fail(new Error("Missing tile sheet"));
    sheet.src=src;
  });
  if(sheet.naturalWidth!==768 || sheet.naturalHeight!==896)throw Error("Unexpected tile sheet");
  await sheet.decode?.();
}

async function installVectorArt(root:HTMLElement){
  const {faces,cornerArt,cloth,medallion}=await import("../art/parlor/masters.mjs");
  const data=(svg:string)=>"data:image/svg+xml,"+encodeURIComponent(svg);
  const image=data(faces());
  await decodeSheet(image);
  root.style.setProperty("--table-art",'url("'+image+'")');
  root.style.setProperty("--table-corner",'url("'+data(cornerArt())+'")');
  root.style.setProperty("--table-crest",'url("'+data(medallion())+'")');
  root.style.setProperty("--table-felt",'url("'+data(cloth())+'")');
}

async function prepareArt(){
  const root=document.documentElement;
  if(root.dataset.tiles==="ready")return;
  // The smallest page for a high-DPI device is the compact SVG generator.
  // The other source is an independent fallback. Only hide the text after
  // the selected sheet has successfully decoded.
  const vector=()=>installVectorArt(root);
  const raster=()=>decodeSheet(artwork);
  if(window.devicePixelRatio>=2)await vector().catch(raster);
  else await raster().catch(vector);
  root.dataset.tiles="ready";
}

// A denied write must not lose the chosen colours when a lobby becomes a
// Board or the next hand mounts. This value is written only by browser events.
let temporary:Look|undefined;
export function useLook() {
  const [look,setLook]=useState<Look>({...defaults,motion:false});
  const [saved,canSave]=useState(true);
  useEffect(()=>{
    // Avoid a flash of blank tiles if the image is still loading or unavailable.
    preparing??=prepareArt().catch(()=>{preparing=undefined;});
    if(temporary){setLook(temporary);canSave(false);return;}
    try {setLook(readLook(localStorage.getItem(key)));}catch {setLook(defaults);canSave(false);}
  },[]);
  function change(next:Look){
    setLook(next);
    try{localStorage.setItem(key,JSON.stringify(next));temporary=undefined;canSave(true);}
    catch{temporary=next;canSave(false);}
  }
  return {look,change,saved};
}
export function appearance(look:Look){
  return {"data-cloth":look.table,"data-back":look.back,"data-face":look.large?"large":"carved","data-motion":look.motion?"on":"off"};
}

export function TableFinish(){
  return <div aria-hidden="true" className="table-finish"><i/><i/><i/><i/></div>;
}

export function StylePicker({look,change,saved,locked=false}:ReturnType<typeof useLook> & {locked?:boolean}) {
  const panel=useRef<HTMLDialogElement>(null);
  const [burst,again]=useState(0);
  const [atlas,showAtlas]=useState(false);
  useEffect(()=>{if(locked)panel.current?.close();},[locked]);
  return <>
    <button type="button" className="look-trigger" disabled={locked} title={locked?"請先回應牌局":"牌桌外觀"} aria-label="牌桌外觀" aria-haspopup="dialog"
      onClick={()=>{showAtlas(false);again(0);panel.current?.showModal();panel.current?.scrollTo(0,0);}}>
      <span aria-hidden="true" className="look-icon"><TileBack/><TileBack/></span>
      <span>外觀</span>
    </button>
    <dialog className="table-dialog style-picker" aria-labelledby="style-label" ref={panel}
      onClose={e=>{if(e.target===e.currentTarget)showAtlas(false);}}>
      <div className="dialog-heading"><h2 id="style-label">牌桌外觀</h2>
        <button className="quiet-button" type="button" onClick={()=>panel.current?.close()}>完成</button>
      </div>
      <div className="style-stage">
        <TableFinish/>
        <div className="stage-set"><TileBack/><TileBack/><TileBack/></div>
        <div className="stage-set">
          {[4,9,18,31,33,38].map((type,i)=><TileFace tile={{type,id:i,red:i===0}} key={i}/>)}
        </div>
        {burst>0 && look.motion && <span aria-hidden="true" key={burst} className="table-fx fx-bloom"/>}
      </div>
      <fieldset><legend>桌布</legend><div className="finish-grid">
        {(Object.keys(tables) as Look["table"][]).map(table=><button type="button" key={table}
          data-cloth={table} aria-pressed={look.table===table} onClick={()=>change({...look,table})}>
          <i className="cloth-chip"/>{tables[table]}</button>)}
      </div></fieldset>
      <fieldset><legend>牌背</legend><div className="finish-grid">
        {(Object.keys(backs) as Look["back"][]).map(back=><button type="button" key={back}
          data-back={back} aria-pressed={look.back===back} onClick={()=>change({...look,back})}>
          <TileBack/>{backs[back]}</button>)}
      </div></fieldset>
      <div className="look-prefs">
        <label><input type="checkbox" checked={look.large} onChange={e=>change({...look,large:e.target.checked})}/>大字牌面</label>
        <label><input type="checkbox" checked={look.motion} onChange={e=>change({...look,motion:e.target.checked})}/>摸打與胡牌動效</label>
        <button type="button" className="text-button preview-fx" disabled={!look.motion} onClick={()=>again(n=>n+1)}>試播</button>
      </div>
      <p className="hint">{saved?"只在這個瀏覽器保存，不改變朋友的畫面。":"瀏覽器未允許儲存，僅這次有效。"}</p>
      <p className="hint reduce-tip">系統已啟用減少動態效果，動效暫停。</p>
      <button type="button" className="text-button album-trigger" onClick={()=>showAtlas(!atlas)} aria-expanded={atlas}>
        {atlas?"收起圖鑑":"查看全部 53 款牌面"}</button>
      {atlas && <FaceAlbum locked={locked}/>}
    </dialog>
  </>;
}

function FaceAlbum({locked}:{locked:boolean}){
  const inspector=useRef<HTMLDialogElement>(null);
  const [index,change]=useState(0);
  const tile=albumTile(index);
  const turn=(step:1|-1)=>change(i=>(i+53+step)%53);
  const [detail,loadDetail]=useState<typeof import("../art/parlor/masters.mjs").detailSvg>();
  useEffect(()=>{
    let current=true;
    // The normal sheet remains usable if the optional detail chunk is unavailable.
    void import("../art/parlor/masters.mjs").then(({detailSvg})=>{
      if(current)loadDetail(()=>detailSvg);
    }).catch(()=>{});
    return ()=>{current=false;};
  },[]);
  const image=detail?{"--detail-art":'url("data:image/svg+xml,'+encodeURIComponent(detail(index))+'")'} as CSSProperties:undefined;
  useEffect(()=>{if(locked)inspector.current?.close();},[locked]);
  return <div className="face-album">
    <p className="hint">點任一張放大，查看牌名與本館牌例。</p>
    {albumGroups.map(([name,start,count])=>
      <section key={name}><h3>{name}</h3><div>{Array.from({length:count},(_,j)=>{
        const t=albumTile(start+j);
        return <button type="button" key={t.id} aria-label={"放大"+tileName(t)} aria-haspopup="dialog"
          onClick={()=>{change(t.id);inspector.current?.showModal();}}>
          <TileFace tile={t}/><small>{tileName(t)}</small>
        </button>;
      })}</div></section>
    )}
    <dialog className="table-dialog tile-inspector" ref={inspector} aria-label="牌面特寫" aria-describedby="tile-tips"
      onKeyDown={e=>{
        if(e.ctrlKey || e.altKey || e.metaKey || e.shiftKey || e.nativeEvent.isComposing)return;
        if(e.key==="ArrowLeft" || e.key==="ArrowRight"){
          e.preventDefault();
          turn(e.key==="ArrowLeft"?-1:1);
        }
      }}>
      <div className="dialog-heading">
        <h2>牌面特寫</h2>
        <button className="quiet-button" type="button" onClick={()=>inspector.current?.close()}>返回圖鑑</button>
      </div>
      <div className="style-stage" data-face="carved" style={image} data-detail={!!image}><TableFinish/><TileFace tile={tile}/></div>
      <div aria-live="polite" aria-atomic="true">
        <h3>{tileName(tile)} <small>{index+1} / 53</small></h3>
        <p id="tile-tips">{tileNote(index)}</p>
      </div>
      <div className="pager">
        <button type="button" className="quiet-button" aria-keyshortcuts="ArrowLeft" onClick={()=>turn(-1)}>上一張</button>
        <button type="button" className="quiet-button" aria-keyshortcuts="ArrowRight" onClick={()=>turn(1)}>下一張</button>
      </div>
    </dialog>
  </div>;
}
