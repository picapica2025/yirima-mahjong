"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { RoomView } from "../lib/game";
import { compareCalls, sameCallHand, type CallEvent } from "./call-events";
import { TableFinish, TileBack, TileFace, tileName } from "./tiles";
import { canvasPen, cues, drawFrame } from "../art/parlor/light.mjs";

type Kind=CallEvent["kind"];
const labels={chi:"吃",pon:"碰",kan:"槓",riichi:"立直",win:"胡牌"};
const examples:Record<Kind,number[]>={chi:[11,12,13],pon:[33,33,33],kan:[22,22,22,22],riichi:[9],win:[18]};
const notes={
  chi:"上家的牌與手中兩張牌，依序排成順子。",
  pon:"左右兩張合攏，組成三張相同的牌。",
  kan:"第四張落下成槓。暗槓時，最外側兩張會蓋起來。",
  riichi:"宣言成立，橫放打出的牌，放上一支千點棒。",
  win:"胡牌時亮出和牌，自摸、榮和或多人同胡會分別標示。",
};
const timings={chi:1100,pon:1100,kan:1200,riichi:1350,win:1550};

// Use the playhead of the CSS animation, not a parallel setInterval. A
// missed repaint skips to the correct frame instead of delaying a claim.
function Light({kind}:{kind:Kind}){
  const ref=useRef<HTMLCanvasElement>(null);
  const {size,durationMs,frameMs}=cues[kind];
  useEffect(()=>{
    const canvas=ref.current;
    if(!canvas || !canvas.getAnimations)return;
    const animation=canvas.getAnimations()[0];
    if(!animation)return; // motion disabled, reduced motion or forced colours
    const ctx=canvas.getContext("2d");
    if(!ctx)return;
    const scale=Math.max(1,Math.min(4,Math.ceil(canvas.clientWidth*window.devicePixelRatio/size)));
    canvas.width=canvas.height=size*scale;
    ctx.scale(scale,scale);
    const pen=canvasPen(ctx);
    let previous=-1,scheduled=0;
    const paint=()=>{
      const phase=animation.effect?.getComputedTiming().progress;
      if(phase==null || phase>=1 || animation.playState==="idle" || animation.playState==="finished"){
        ctx.clearRect(0,0,size,size);
        return;
      }
      const frame=Math.floor(phase*durationMs/frameMs);
      if(previous!==frame){
        ctx.clearRect(0,0,size,size);
        drawFrame(pen,kind,frame);
        previous=frame;
      }
      scheduled=requestAnimationFrame(paint);
    };
    paint();
    return ()=>{cancelAnimationFrame(scheduled);ctx.clearRect(0,0,size,size);};
  },[kind,durationMs,size,frameMs]);
  return <canvas className={"call-light light-"+kind} width={size} height={size} ref={ref}
    style={{"--length":durationMs+"ms"} as CSSProperties} aria-hidden="true"/>;
}

function Tableau({event,wind,play=true}:{event:CallEvent;wind:string;play?:boolean}){
  const {kind,label,tiles}=event;
  return <div className={"call-scene call-"+kind+(play?" playing":"")} data-size={tiles.length}>
    <div className="call-title">
      <span>{wind}家</span>
      <b className={label.length>2?"wide":""}>{label}</b>
    </div>
    <div className="call-tiles">
      {play && <Light kind={kind}/>}
      {tiles.map((tile,i)=><span className="call-piece" key={i} style={{"--order":i} as CSSProperties}>
        {tile?<TileFace tile={tile}/>:<TileBack/>}
      </span>)}
      {kind==="riichi" && <span className="deposit-stick" aria-label="千點棒" role="img"/>}
    </div>
  </div>;
}

export function CallPreview({enabled,setEnabled}:{enabled:boolean;setEnabled:(v:boolean)=>void}) {
  const [kind,pick]=useState<Kind>("chi");
  const [round,replay]=useState(0);
  const [slow,slower]=useState(false);
  const event:CallEvent={kind,seat:0,key:"demo",label:kind==="win"?"自摸":labels[kind],
    tiles:examples[kind].map((type,id)=>({type,id}))};
  return <section className="showcase" aria-label="動效試播">
    <div className={"style-stage scene-stage"+(slow?" slow":"")}>
      <TableFinish/>
      <Tableau key={kind+round} event={event} wind="東" play={enabled}/>
    </div>
    <div className="photo-tabs" role="group" aria-label="選擇試播動效">
      {(Object.keys(labels) as Kind[]).map(id=>
        <button type="button" key={id} aria-pressed={id===kind}
          onClick={()=>{pick(id);replay(n=>n+1);}}>{labels[id]}</button>)}
    </div>
    <p aria-live="polite">{notes[kind]}</p>
    <div className="look-prefs">
      <label><input type="checkbox" checked={enabled} onChange={e=>setEnabled(e.target.checked)}/>牌局動效</label>
      <label className="can-animate"><input type="checkbox" disabled={!enabled} checked={slow}
        onChange={e=>{slower(e.target.checked);replay(n=>n+1);}}/>慢放試播</label>
      <button type="button" className="quiet-button can-animate" disabled={!enabled} onClick={()=>replay(n=>n+1)}>再播一次</button>
    </div>
    <p className="hint reduce-tip">依系統顯示設定，改以靜態牌組展示。</p>
    <p className="hint can-animate">{enabled?"點選動作即可試看。慢放只用於試播，不影響牌局。":"已關閉動效，仍保留牌組和動作提示。"}</p>
  </section>;
}

// Derive the cue at the display boundary, not from an action button. Tick
// responses can arrive while we are playing the previous clip. Never restart
// its timer on a poll and never queue obsolete moves over a new claim.
export function useCalls(room:RoomView,connection:string){
  const previous=useRef<RoomView|undefined>(undefined);
  const [queue,set]=useState<CallEvent[]>([]);
  const first=queue[0];
  const blocked=!!connection || !!room.game?.proposal ||
    (room.game?.phase==="claim" && room.availableActions.length>0);
  useEffect(()=>{
    const reset=()=>{previous.current=undefined;set([]);};
    document.addEventListener("visibilitychange",reset);
    return ()=>document.removeEventListener("visibilitychange",reset);
  },[]);
  useEffect(()=>{
    if(connection||document.hidden){previous.current=undefined;set([]);return;}
    const prior=previous.current;
    previous.current=room;
    if(blocked || !sameCallHand(prior,room)){set([]);return;}
    const events=compareCalls(prior,room);
    if(room.game?.result){
      if(!prior?.game?.result)set(events.filter(e=>e.kind==="win"));
      return;
    }
    if(!events.length)return;
    set(old=>{
      const fresh=events.filter(e=>!old.some(x=>x.key===e.key));
      if(!fresh.length)return old;
      const wins=fresh.filter(e=>e.kind==="win");
      return wins.length?wins:old.concat(fresh).slice(-3);
    });
  },[room,connection,blocked]);
  useEffect(()=>{
    if(!first)return;
    const timer=window.setTimeout(()=>set(q=>q[0]===first?q.slice(1):q),timings[first.kind]);
    return ()=>window.clearTimeout(timer);
  },[first]);
  return !blocked && sameCallHand(previous.current,room) &&
    (!room.game?.result || previous.current?.game?.result)?first:undefined;
}

export function CallNotice({event,room}:{event:CallEvent;room:RoomView}){
  const wind=room.players[event.seat].wind;
  const description=wind+"家"+event.label+" "+event.tiles.map(t=>t?tileName(t):"暗牌").join("、");
  return <div key={event.key} className="call-notice" role="status" aria-label={description}>
    <div aria-hidden="true"><Tableau event={event} wind={wind}/></div>
  </div>;
}
