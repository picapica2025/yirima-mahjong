"use client";

import { useState } from "react";
import type { RoomView } from "../lib/game";
import { customChoices, deckSize, editions, preset, readRules, repeats, ruleIds, tileText, units, winds, type Rules, type RuleId } from "../lib/variants";
import { TileFace } from "./tiles";
import { StylePicker, appearance, useLook } from "./parlor";
import { lines } from "../lib/american";

import { regions, localMatches } from "../lib/regions";

function ruleFact(r:Rules){
  if(r.manual)return "四人裁定";
  if(r.id==="riichi")return "至少一役";
  if(r.min)return r.min+units(r)+"起胡";
  const gate:Partial<Record<RuleId,string>>={
    hefei:"八枝起胡",pingdu:"同門八張",wuhu:"同門八支",shaanxi:"二五八硬將",
    fuzhou:"三十六花",tianjin:"雙混兒",kunming:"可胡軟爛",hainan:"有番接炮",
    suzhou:"三摸四銃",nanjing:"開門看花",shenyang:"須開門",wuhan:"須開口",
    shanghai:"先敲再胡",american:"按牌卡",shenzhen:"自摸或搶槓",guiyang:"平胡看豆",
    changsha:"小胡二五八",battle:"換三張、定缺",river:"換三張、定缺",
  };
  return gate[r.id]??"依牌型胡牌";
}

export function Brand() {
  return <a className="brand" href="/" aria-label="返回麻將館">
    <span className="brand-seal">雀</span><strong>谐不压怔！一日麻！</strong>
  </a>;
}

export function Notice({error,connection}:{error?:string;connection?:string}) {
  return <>
    {error && <p className="form-error" role="alert">{error}</p>}
    {connection && <p className="connection-notice" role="status">{connection}
      <button className="quiet-button" onClick={()=>window.location.reload()}>重新連線</button>
    </p>}
  </>;
}

export function RulesSummary({rules:r,full=false}:{rules:Rules;full?:boolean}) {
  const edition=editions[r.id];
  const notes=[
    r.cards+" 張手牌", deckSize(r)+" 張牌", r.id==="riichi" ? "東風戰" : r.rounds+" 局",
    ruleFact(r),
    r.selfDraw ? "只自摸" : r.multiRon ? "可多響" : "單響",
  ];
  const detail=r.manual ? <div className="rules-detail">
    <p>自由桌只限四位真人。牌組和吃碰槓照設定，胡牌由牌友判定。請先約好番種、起胡、連莊與計分。</p>
    <p>在下一家摸牌前報胡，或摸牌後報自摸。亮牌並填寫三家各付幾點，由另外三家確認才結算。有人不同意就回到牌桌，已亮的牌無法收回保密。</p>
  </div> : <div className="rules-detail">
    <p>{edition.guide}</p>
    <p>{edition.pay}</p>
    {r.id==="riichi" && <>
      <p>未鳴首巡可選九種九牌。四風連打、四家立直、多人四槓後打出的牌，無人榮和才流局。途中流局連莊、留供託、不收未聽罰符。</p>
      <p>荒牌時門清、只打么九且沒被鳴，按流局滿貫自摸。可多家成立，供託歸莊起首位。大三元或大四喜全明，由最後供牌家包牌：自摸獨付；榮和與放銃家平分，放銃家另付本場。</p>
    </>}
    {r.id==="american" && <div className="card-lines">
      <h3>本館牌卡 · {lines.length} 種</h3>
      {lines.map(l=><p key={l.name}><b>{l.name} · {l.points} 分{l.closed?" · 門清":""}</b><br/>{l.text}</p>)}
    </div>}
    {r.id !== "riichi" && <p>{repeats(r)?"莊胡或流局連莊。":r.id==="kunming"?"胡家接莊，多響由放炮家接莊，流局輪莊。":["shenzhen","changsha","suzhou"].includes(r.id)?"胡家接莊，多響取近家，流局原莊。":"每局輪莊。"}友局採本站列出的牌例，分數只作遊戲紀錄。</p>}
  </div>;
  return <div className="rule-summary">
    <div className="facts">{notes.map(text=><span key={text}>{text}</span>)}</div>
    {r.id==="custom" && <p className="choices-text">{[
      r.honors==="all"?"風牌與三元牌":r.honors==="red"?"只加紅中":"無字牌",r.flowers?"補八花":"無花",
      r.joker!==-1 ? tileText(r.joker)+"百搭":"無百搭", r.chi?"可吃":"不吃",r.pon?"可碰槓":"不碰槓",
      r.pairs&&"可七對",r.orphans&&"可十三么",
    ].filter(Boolean).join("、")}</p>}
    {full ? detail : <details><summary>查看本桌打法與計分</summary>{detail}</details>}
  </div>;
}

type Input = Pick<Rules,keyof typeof customChoices>;
type Field = keyof typeof customChoices;
type PickerProps = { options:Rules; change:(r:Rules)=>void };
const labels: Record<Field,string> = {
  cards:"手牌",honors:"字牌",flowers:"花牌",joker:"百搭",min:"起胡",rounds:"局數",
  chi:"可吃",pon:"可碰槓",selfDraw:"只自摸",multiRon:"一炮多響",pairs:"七對",orphans:"十三么",manual:"自由桌",
};
const choiceLabels: Partial<Record<Field,string[]>> = {
  honors:["全字牌","只加紅中","無字牌"], flowers:["無花","八花"], joker:["無","白板","紅中"],
  cards:["十三張","十六張"], min:["不限","一番","二番","三番"],rounds:["一局","四局","八局","十六局"],
};

export function customPayload(r:Rules) {
  return {id:"custom", ...Object.fromEntries(Object.keys(customChoices).map(k=>[k,r[k as keyof Input]]))};
}

function CustomRules({options:r,change}:PickerProps) {
  function update(key:Field,value:unknown) {
    const input:Record<string,unknown> = {...customPayload(r),[key]:value};
    if (key==="honors" && (value==="none" || (value==="red" && r.joker===31))) input.joker = -1;
    const next=readRules(input);
    if (next) change(next);
  }
  return <div className="custom-rules">
    <label className="manual-mode"><input type="checkbox" checked={r.manual} onChange={e=>update("manual",e.target.checked)}/>自由桌 · 四位真人自行判胡、共同確認分數</label>
    <div className="selects">{(Object.keys(choiceLabels) as Field[]).map(k=>
      <label key={k}>{labels[k]}
        <select disabled={r.manual && k==="min"} value={String(r[k])} onChange={e=>update(k,customChoices[k][e.target.selectedIndex])}>
          {customChoices[k].map((value,i)=><option key={String(value)} value={String(value)}
            disabled={k==="joker"&& ((value===31 && r.honors!=="all") || (value===33 && r.honors==="none"))}>
            {choiceLabels[k]![i]}
          </option>)}
        </select>
      </label>
    )}</div>
    <div className="checks">{(["chi","pon","selfDraw","multiRon","pairs","orphans"] as const).map(k=>
      <label key={k}><input type="checkbox" checked={r[k]} onChange={e=>update(k,e.target.checked)}
        disabled={(r.manual && ["multiRon","pairs","orphans"].includes(k)) || (k==="multiRon" && r.selfDraw) || (k==="pairs" && r.cards===16) ||
          (k==="orphans" && (r.cards===16 || r.joker!==-1 || r.honors!=="all"))}/>{labels[k]}</label>
    )}</div>
  </div>;
}

type EntryProps={
  name:string;
  onName:(name:string)=>void;
  busy:boolean;
  error:string;
};

export function Hall({name,onName,busy,error,options:r,change,create,ready}:EntryProps & PickerProps & {create:(practice:boolean)=>void;ready:boolean}) {
  const [filter,setFilter]=useState<(typeof editions)[RuleId]["group"]>(editions[r.id].group);
  const [code,setCode]=useState("");
  const [joining,setJoining]=useState(false);
  const [saved,setSaved]=useState(r.id==="custom"?r:preset("custom"));
  const select=(id:RuleId)=>{
    if (r.id==="custom") setSaved(r);
    change(id==="custom" ? saved : preset(id));
    setFilter(editions[id].group);
  };
  const current=editions[r.id];
  const [region,setRegion]=useState(Object.keys(regions)[0]);
  const [keyword,setKeyword]=useState("");
  const listed=filter==="地方"?localMatches(keyword,region):ruleIds.filter(id=>editions[id].group===filter);
  const noChoices=filter==="地方" && !listed.length;
  const local=(value:string,area=region)=>{
    setRegion(area);
    setKeyword(value);
    const ids=localMatches(value,area);
    if(ids.length && !ids.includes(r.id))select(ids[0]);
  };
  const style=useLook();
  return <main className="landing-shell" {...appearance(style.look)} style={style.surfaces}>
    <header className="mast"><Brand/><div className="nav-actions">
      <span className="nav-note">免登入，連結入座</span>
      <StylePicker {...style}/>
      <button className="quiet-button" disabled={!ready} onClick={()=>setJoining(!joining)} aria-expanded={joining}>
        {joining?"收起":"輸入房號"}
      </button>
    </div></header>
    {joining && <form className="by-code" onSubmit={e=>{
      e.preventDefault();
      if (code.length===6) window.location.assign("?room="+code);
    }}>
      <label htmlFor="room-lookup">朋友的六位房號</label>
      <input id="room-lookup" autoFocus autoComplete="off" spellCheck={false} maxLength={6} placeholder="例如 A8PN25"
        value={code} onChange={e=>setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g,""))}/>
      <button className="primary-button" disabled={code.length!==6}>進房</button>
    </form>}
    <div className="hall">
      <section className="hall-cover">
        <img alt="" src="/mahjong-hall.jpg" fetchPriority="high" width="1942" height="809"/>
        <div><h1>谐不压怔！<br/>一日麻！</h1><p>杨振山快来，就等你来玩了！</p></div>
      </section>
      <div className="hall-content">
        <section className="library" aria-label="選擇玩法">
          <div className="hall-tabs">
            {(["經典","地方","國際","自訂"] as const).map(group=>
              <button key={group} disabled={!ready} aria-pressed={filter===group}
                onClick={()=>{if(filter===group)return; if(group==="地方")local("");else select(ruleIds.find(id=>editions[id].group===group)!);}}>
                {group==="自訂"?"自訂房規":group+"玩法"}
              </button>)}
          </div>
          {filter==="地方" && <div className="local-picker">
            <div className="local-search">
              <input aria-label="搜尋地方玩法" type="search" value={keyword} autoComplete="off" maxLength={24}
                placeholder="找地名或玩法，例如貴陽、抓馬" onChange={e=>local(e.target.value)}/>
              <span aria-live="polite">{keyword.trim()?listed.length:ruleIds.filter(id=>editions[id].group==="地方").length} 種</span>
            </div>
            {!keyword.trim()?<div className="region-choices" aria-label="地區">
              {Object.keys(regions).map(area=><button key={area} aria-pressed={area===region}
                onClick={()=>local("",area)}>{area}</button>)}
            </div>:<div className="search-result">
              <span>{noChoices?"沒有相符桌規，可試自訂房規。":"已搜尋所有地區"}</span>
              <button onClick={()=>local("")}>清除搜尋</button>
            </div>}
          </div>}
          {filter==="自訂" ? <CustomRules options={r} change={change}/> :
            <div className="rule-list">{listed.map(id=>
              <button className="edition" disabled={!ready} key={id} aria-pressed={r.id===id} onClick={()=>select(id)}>
                <TileFace tile={{id:1,type:editions[id].sample[0]}}/>
                <span><strong>{editions[id].label}</strong><small>{editions[id].brief}</small></span>
              </button>
            )}</div>}
        </section>
        <section className="entry" hidden={noChoices}>
          <div className="selected-rule" aria-live="polite">
            <h2>{r.manual?"自由桌":current.label}</h2>
            <div className="sample" aria-hidden="true">{current.sample.slice(-3).map((type,i)=>
              <TileFace tile={{id:i,type,red:r.id==="riichi" && type===13}} key={i}/>
            )}</div>
          </div>
          {filter==="地方" && <p className="local-brief">{current.brief}</p>}
          <RulesSummary key={r.id} rules={r}/>
          <form onSubmit={e=>{e.preventDefault();create(false);}}>
            <label htmlFor="host-name">你的暱稱</label>
            <input id="host-name" disabled={!ready} autoComplete="nickname" placeholder="和朋友打牌用的名字" maxLength={16} value={name} onChange={e=>onName(e.target.value)}/>
            <div className="entry-actions">
              <button className="primary-button" disabled={busy||!ready}>{!ready?"載入牌桌中…":busy?"開桌中…":"建立四人房"}</button>
              {!r.manual && <button className="quiet-button" type="button" disabled={busy||!ready} onClick={()=>create(true)}>單人練習</button>}
            </div>
            <Notice error={error}/>
          </form>
          <p className="hint">{r.manual?"邀請三位朋友入座。亮牌後，三家確認才會結算。":"開房後分享連結，缺人可補電腦。練習直接配三位電腦。"}</p>
        </section>
      </div>
    </div>
    <footer className="hall-footer"><span>Fin 的四人麻將館</span>
      <a className="downloads" href="https://github.com/picapica2025/yirima-mahjong/releases/tag/v0.1.2" target="_blank" rel="noreferrer">舊版日麻下載 v0.1.2</a>
    </footer>
  </main>;
}

export function Lobby({name,onName,busy,error,room,copy,copied,join,send,connection}:EntryProps & {
  room:RoomView; copy:()=>void; copied:boolean; join:()=>void; send:(action:Record<string,unknown>)=>void; connection:string;
}) {
  const host=room.viewerSeat===room.hostSeat, guest=room.viewerSeat===null;
  const full=room.players.length===4;
  const style=useLook();
  return <main className="lobby-shell" {...appearance(style.look)} style={style.surfaces}>
    <header className="mast"><Brand/><div className="nav-actions"><span className="nav-note">免登入</span><StylePicker {...style}/></div></header>
    <section className="waiting">
      <h1>{guest ? "朋友邀你打" : "已入座"}　{room.rules.manual?"自由桌":editions[room.rules.id].label}</h1>
      <p className="invitation">杨振山快来，就等你来玩了！</p>
      <button className="room-code" onClick={copy}><span>房號</span><strong>{room.code}</strong><span>{copied?"已分享":"分享連結"}</span></button>
      <RulesSummary rules={room.rules}/>
      <div className="seat-list">{winds.map((wind,i)=>{
        const p=room.players[i];
        return <div key={wind} className={"seat-slot "+(p?"filled":"")}>
          <span>{wind}</span><strong>{p?.name ?? "等待入座"}</strong>
          <small>{p ? p.bot?"電腦":p.seat===room.hostSeat?"房主":p.seat===room.viewerSeat?"你":"已入座" : "空位"}</small>
        </div>;
      })}</div>
      {guest ? room.status!=="lobby" || full ? <p>這桌已滿或已開局。請用原本入座的瀏覽器重連，或<a href="/">另開一桌</a>。</p> :
        <form className="join-form" onSubmit={e=>{e.preventDefault();join();}}>
          <label htmlFor="guest-name">輸入暱稱後入座</label>
          <div><input id="guest-name" autoComplete="nickname" placeholder="你的暱稱" value={name} maxLength={16} onChange={e=>onName(e.target.value)}/>
            <button className="primary-button" disabled={busy}>加入牌桌</button></div>
        </form> :
        <div className="lobby-actions">
          <p>{room.players.length} / 4 人已入座<br/><small>{!host?"等房主開局":full?"四人到齊":room.rules.manual?"自由桌等待四位真人入座":"繼續等朋友，或讓電腦補空位"}</small></p>
          {host && (full || !room.rules.manual) && <button className="primary-button" disabled={busy} onClick={()=>send({type:full?"start":"fill"})}>
            {full?"開始對局":"補 "+(4-room.players.length)+" 位電腦開局"}
          </button>}
        </div>}
      <Notice error={error} connection={connection}/>
    </section>
  </main>;
}
