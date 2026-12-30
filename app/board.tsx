"use client";

import { useEffect, useRef, useState } from "react";
import type { RoomView } from "../lib/game";
import type { Tile, ResultWinner } from "../lib/riichi";
import { editions, repeats, suits, tileText, units, winds } from "../lib/variants";
import { wildRole, riverMatches } from "./appearance";
import { Brand, RulesSummary, Notice } from "./hall";
import { MeldView, TileBack, TileFace, tileName } from "./tiles";
import { StylePicker, TableFinish, appearance, useLook } from "./parlor";
import { CallNotice, useCalls } from "./call-scene";
import type { CallEvent } from "./call-events";
import { cardPaths, passes } from "../lib/american";

type Seat = RoomView["players"][number];
type Props = {
  room:RoomView; copied:boolean; busy:boolean; error:string; connection:string;
  copy:()=>void; send:(action:Record<string,unknown>)=>Promise<boolean|undefined>;
};
const signed = (n: number) => (n>0?"+":"")+n.toLocaleString("zh-TW");

function Exposed({p,brief=false}:{p:Seat;brief?:boolean}) {
  if (!p.melds.length && !p.flowers?.length) return null;
  return <div className="exposed">
    {p.melds.map((m,i)=><MeldView meld={m} key={i}/>)}
    {!!p.flowers?.length && <span className="bouquet">{(brief?p.flowers.slice(0,4):p.flowers).map(t=><TileFace tile={t} key={t.id} compact/>)}
        {brief && p.flowers.length>4 && <small>另 {p.flowers.length-4} 張花牌</small>}</span>}
  </div>;
}

function Player({p,active}:{p:Seat;active:boolean}) {
  return <div className={"player-label"+(active?" active":"")}>
    <span className="wind-badge">{p.wind}{p.wind===winds[0] && <span className="dealer-stamp" title="莊家">莊</span>}</span>
    <div><strong>{p.name}{p.bot && <small>電腦</small>}</strong>
      <span>{p.score.toLocaleString("zh-TW")} 點
        {p.riichi && (p.doubleRiichi?"・雙立直":"・立直")}
        {p.knocked && (p.missed?"・停胡":"・敲聽")}
        {p.ready && "・已選"}
        {p.missingSuit!==undefined && "・缺"+suits[p.missingSuit]}
        {!!p.wins && "・胡"+p.wins}
      </span>
    </div>
  </div>;
}

function Pool({p,side,current,highlight,match,expanded=false}:{
  p:Seat; side:string; current:boolean; highlight?:number; match?:number; expanded?:boolean;
}) {
  const visible=p.discards.filter(d=>expanded || !d.called);
  const cut=expanded ? 0 : Math.max(0,visible.length-12);
  return <section className={"pool "+side} aria-label={p.wind+"家牌河"}>
    {!expanded && side!=="south" && <div className="closed-rack" aria-label={p.handCount+" 張暗牌"} role="img">
      {Array.from({length:p.handCount},(_,i)=><TileBack key={i}/>)}
    </div>}
    <Player p={p} active={current}/>
    {(expanded || side!=="south") && <Exposed p={p} brief={!expanded}/>}
    <div className="discards">
      {cut>0 && <small>另 {cut} 張</small>}
      {visible.slice(cut).map(d=><span key={d.tile.id}
        className={[d.tile.id===highlight && "latest",match===d.tile.type && !d.called && "matched",d.riichi && "declared",d.called && "taken"].filter(Boolean).join(" ")}>
        <TileFace tile={d.tile} compact/>
      </span>)}
      {!visible.length && <small>{expanded?"尚未出牌":side==="south"?"尚未出牌":p.handCount+" 張暗牌"}</small>}
    </div>
  </section>;
}

function Clock({until}:{until:number}) {
  const [now,setNow]=useState(Date.now);
  useEffect(()=>{
    const timer=window.setInterval(()=>setNow(Date.now()),250);
    return ()=>window.clearInterval(timer);
  },[]);
  return <span className="timer">{Math.max(0,Math.ceil((until-now)/1000))} 秒</span>;
}

function Adjudication({room,send,busy,error,connection}:Props) {
  const proposal=room.game!.proposal!, winner=room.players[proposal.seat];
  const self=proposal.seat===room.viewerSeat;
  const [reason,explain]=useState("");
  const [repeat,keepDealer]=useState(false);
  const [payments,edit]=useState(["","","",""]);
  const draft=!proposal.payments.length;
  const valid=reason.trim() && payments.every((v,i)=>i===winner.seat || (/^\d+$/.test(v) && Number(v)<=100000));
  const total=(draft?payments.map(Number):proposal.payments).reduce((sum,n)=>sum+n,0);
  return <div className="veil"><section className="score-card" role="dialog" aria-modal="true" aria-label="自由桌核分">
    <h2>{winner.name} {proposal.from===undefined?"報自摸":"胡 "+room.players[proposal.from].name+" 的牌"}</h2>
    <p>自由桌 · {proposal.tile && (proposal.from===undefined?"自摸 ":"胡牌 ")+tileName(proposal.tile)}</p>
    <div className="tiles-line">{proposal.hand.map(t=><TileFace tile={t} compact key={t.id}/>)}
      {proposal.from!==undefined && proposal.tile && <TileFace tile={proposal.tile} compact selected/>}
    </div>
    <Exposed p={winner}/>
    {draft && !self ? <p>等候報胡者填寫分數，暫停行牌。</p> : <div className="settlement">
      {draft?<label>胡牌說明<input maxLength={36} value={reason} placeholder="例如：清一色，自摸各付 8 點" onChange={e=>explain(e.target.value)}/></label>:<p>{proposal.reason}</p>}
      {room.players.filter(q=>q.seat!==winner.seat).map(q=>
        <label key={q.seat}>{q.wind}家 {q.name} 支付
          {draft?<input type="number" min="0" max="100000" inputMode="numeric" placeholder="0" value={payments[q.seat]}
            onChange={e=>edit(payments.map((v,i)=>q.seat===i?e.target.value:v))}/>:<b>{proposal.payments[q.seat]} 點</b>}
        </label>)}
      <p>{winner.name} 合計 +{total} 點</p>
      {draft?<label><input type="checkbox" checked={repeat} onChange={e=>keepDealer(e.target.checked)}/>本局連莊</label>:
        <p>{proposal.repeat?"連莊":"輪莊"} · 已確認 {proposal.confirmed.length} / 4</p>}
    </div>}
    <Notice error={error} connection={connection}/>
    <div className="entry-actions">
      {room.availableActions.map(a=><button key={a.type} className={a.type==="reject"?"quiet-button":"primary-button"}
        disabled={busy || (a.type==="propose" && !valid)}
        onClick={()=>send(a.type==="propose"?{type:a.type,reason,repeat,payments:payments.map(Number)}:{type:a.type})}>
        {a.label}
      </button>)}
    </div>
  </section></div>;
}

function ScoreDetail({room,w}:{room:RoomView;w:ResultWinner}) {
  const r=room.rules;
  const unit=r.manual?"四家確認":w.nagashi?"滿貫":r.id==="riichi" && !w.fu?"役滿":r.id==="changsha" && !w.han?"小胡":
    w.han+units(r)+(w.fu>0?" "+w.fu+"符":"");
  const source=w.nagashi?"牌河成立":w.goldWin?"搶金":w.from===undefined?"自摸":room.players[w.from].name+(w.flowerWin?" 付花":" 放銃");
  const paidStick=r.id==="riichi" && room.players[w.seat].riichi &&
    room.game!.result?.deltas?.[w.seat]===w.points-1000;
  return <article>
    <div className="win-title"><strong>{room.players[w.seat].name} · {unit}</strong><b>+{w.points.toLocaleString("zh-TW")} 點</b></div>
    <p>{source}{w.tile?" "+tileName(w.tile):""}　{w.yaku.join("、")}</p>
    {w.receipt && <p>{w.receipt}</p>}
    {paidStick && <p>本局立直已付 1,000 點，扣除後淨增 {signed(w.points-1000)} 點。</p>}
    {!!w.breakdown?.length && <details className="score-formula">
      <summary>{r.id==="riichi"?"番符與基本點":"計分明細"}</summary>
      {w.breakdown.map((line,i)=><p key={i}>{line}</p>)}
    </details>}
    {!!w.bonusTiles?.length && <div className="award-strip">
      <b>{w.bonusLabel}</b>
      {w.bonusTiles.map(t=><span key={t.id} className={w.bonusHits?.includes(t.id)?"hit":""}>
        <TileFace compact tile={t}/></span>)}
    </div>}
    {w.payments && <div className="payments" aria-label="這次胡牌收付">
      {w.payments.map((n,i)=>n>0?<span key={i}>
        <span>{room.players[i].wind}家 {room.players[i].name}</span><b>付 {n.toLocaleString("zh-TW")}</b>
      </span>:null)}
      {!!w.sticks && <span><span>立直供託</span><b>{w.sticks.toLocaleString("zh-TW")}</b></span>}
    </div>}
    {w.hand && <div className="tiles-line">{w.hand.map(t=><TileFace tile={t} key={t.id} wildcard={wildRole(r,t.type)} compact/>)}</div>}
    {!w.flowerWin && <Exposed p={room.players[w.seat]}/>}
  </article>;
}

function Ledger({room}:{room:RoomView}){
  if(!room.ledger?.length)return null;
  return <details className="ledger">
    <summary>本場分帳（最近 {room.ledger.length} 局）</summary>
    <p>新局在上，數字為該局淨增減。點開一局看結束時的總分。</p>
    {room.ledger.map((row,i)=><details className="ledger-row" key={i}>
      <summary>第 {row.round+1} 局{row.honba && room.rules.id==="riichi"?"・"+row.honba+" 本場":""}
        {" · "+row.title+" · 莊 "+room.players[row.dealer].name}
        <span className="ledger-grid">
          {room.players.map(p=><span key={p.seat}><small>{p.name}</small>
            <b>{signed(row.deltas[p.seat])}</b></span>)}
        </span>
      </summary>
      <div className="payments">
        {room.players.map(p=><span key={p.seat}>
          <span>{winds[(p.seat-row.dealer+4)%4]}家 {p.name}</span>
          <b>{row.scores[p.seat].toLocaleString("zh-TW")} 點</b>
        </span>)}
        {!!row.deposits && <span><span>剩餘供託</span><b>{row.deposits.toLocaleString("zh-TW")} 點</b></span>}
      </div>
    </details>)}
  </details>;
}

function Result({room,send,busy,error,connection,event}:Props & {event?:CallEvent}) {
  const g=room.game!, result=g.result!;
  const wins=result.winners.filter(w=>!w.nagashi);
  const end=room.status==="game-end", host=room.viewerSeat===room.hostSeat;
  const card=useRef<HTMLElement>(null);
  useEffect(()=>{ card.current?.focus({preventScroll:true}); },[end]);
  return <div className="veil"><section ref={card} tabIndex={-1} className="score-card" role="dialog" aria-modal="true" aria-label="結算">
    <div className="score-title"><span className="brand-seal">{result.kind==="draw"?"流":"和"}</span>
      <div><p>{room.rules.manual?"自由桌":editions[room.rules.id].label} / 第 {g.round+1} 局</p>
      <h2>{end?"全場結束":result.title}</h2></div></div>
    {wins.length>0 && <div className="style-stage winning-stage">
      <TableFinish/>
      <div className="winning-tiles" aria-label="本局胡牌">
        {wins.slice(-3).map((w,i)=><div key={i}>
          <b>{room.players[w.seat].wind}家</b>
          {w.tile && <TileFace tile={w.tile} wildcard={wildRole(room.rules,w.tile.type)}/>}
        </div>)}
        {wins.length>3 && <small>共 {wins.length} 次</small>}
      </div>
      {event?.kind==="win" && <CallNotice event={event} room={room}/>}
    </div>}
    <p>{result.message}</p>
    {!end && result.dealerContinues && <p>莊家繼續坐莊</p>}
    <div className="ranking">
      <div className="rank-labels"><span/><span>牌友</span><span>本局</span><span>總分</span></div>
      {[...room.players].sort((a,b)=>b.score-a.score).map((p,i)=>
        <div key={p.seat}><i>{i+1}</i><strong>{p.name}{room.viewerSeat===p.seat?"（你）":""}</strong>
          <span>{result.deltas && signed(result.deltas[p.seat])}</span>
          <b>{p.score.toLocaleString("zh-TW")} 點</b>
        </div>)}
    </div>
    {!!result.shownHands?.length && <details open><summary>流局亮牌</summary>
      {result.shownHands.map(({seat,hand})=><article key={seat}>
        <strong>{room.players[seat].name}</strong>
        <div className="tiles-line">{hand.map(t=><TileFace key={t.id} tile={t} compact/>)}</div>
      </article>)}
    </details>}
    {!!result.winners.length && <details open={result.winners.length<=3}><summary>胡牌明細（{result.winners.length}）</summary>
      {!!g.doraIndicators.length && <div className="award-strip"><b>表寶牌指示</b>
        {g.doraIndicators.map(t=><TileFace key={t.id} compact tile={t}/>)}</div>}
      {!!result.ura?.length && <div className="award-strip"><b>裏寶牌指示</b>
        {result.ura.map(t=><TileFace key={t.id} compact tile={t}/>)}</div>}
      {result.winners.map((w,i)=><ScoreDetail key={i} room={room} w={w}/>)}
    </details>}
    {!!result.adjustments?.length && <details><summary>{room.rules.id==="vintage"?"三家牌值與差額":"其他收付與結算紀錄"}</summary>
      {result.adjustments.map((item,i)=><p key={i}>{item}</p>)}</details>}
    <Ledger room={room}/>
    <Notice error={error} connection={connection}/>
    <div className="entry-actions">
      <button className="primary-button" disabled={!host||busy}
        onClick={()=>send({type:end?"rematch":"next-round"})}>
        {host?(end?"原房再開一場":"下一局"):"等待房主"}
      </button>
      <a className="quiet-button" href="/">返回大廳</a>
    </div>
  </section></div>;
}

export function Board(props:Props) {
  const style=useLook();
  const {room,send,busy,error,connection,copy,copied}=props;
  const event=useCalls(room,connection);
  const g=room.game!, r=room.rules, actions=room.availableActions, me=room.players[room.viewerSeat!];
  const [selection,select]=useState<number[]>([]);
  const [panel,setPanel]=useState<"rules"|"rivers">("rules");
  const dialog=useRef<HTMLDialogElement>(null);
  const actionRow=useRef<HTMLDivElement>(null);
  const pending=actions.filter(c=>c.type==="claim");
  const declare=actions.find(c=>c.type==="declare");
  const nine=actions.find(c=>c.type==="nine");
  const [confirmPrompt,confirm]=useState<string>();
  const showing=!!confirmPrompt && confirmPrompt===room.prompt;
  const responding=g.phase==="claim" && actions.length>0;
  useEffect(()=>{
    if (g.proposal || g.result || responding) dialog.current?.close();
  },[g.proposal,g.result,responding]);
  useEffect(()=>{
    if (!responding || g.proposal || g.result) return;
    // Restore the urgent controls after nested modal focus has been released.
    // Do not pull the player back down on every poll or countdown update.
    const frame=window.requestAnimationFrame(()=>{
      const row=actionRow.current;
      if(!row)return;
      const {top,bottom}=row.getBoundingClientRect();
      if(top<0 || bottom>window.innerHeight-12)row.scrollIntoView({block:"nearest",behavior:"instant"});
    });
    return ()=>window.cancelAnimationFrame(frame);
  },[responding,g.claimDeadline,g.proposal,g.result]);
  const discard=actions.find(c=>c.type==="discard");
  const riichi=actions.find(c=>c.type==="riichi");
  const knock=actions.find(c=>c.type==="knock");
  const exchange=actions.some(c=>c.type==="exchange");
  const missing=actions.some(c=>c.type==="missing");
  const setup=g.phase==="exchange" || g.phase==="missing";
  const hand=me.hand ?? [];
  const handLabel=(tile:Tile)=>{
    const role=wildRole(r,tile.type);
    return tileName(tile)+(role && tile.type!==46?"（"+role+"）":"");
  };
  const recent=me.received??[];
  const newDraw=recent.includes(g.drawnId??-1)?undefined:g.drawnId;
  const american=r.id==="american";
  const path=american && !g.result?cardPaths(hand,me.melds):[];
  const direction=passes[g.charleston??0];
  const picked=hand.filter(t=>selection.includes(t.id));
  const selected=picked[0];
  const match=exchange?undefined:selected?.type;
  const swapGold=g.grabGold && me.seat===g.dealer && pending.length>0;
  const goldOffer=(t?:Tile)=>t && pending.find(c=>c.consumeIds?.includes(t.id));
  const swap=swapGold?goldOffer(selected):undefined;
  const hasMissing=me.missingSuit!==undefined && hand.some(t=>Math.floor(t.type/9)===me.missingSuit);
  const isDealerTurn=g.current===me.seat && !setup && g.phase!=="claim";
  const playable=(t:Tile)=>{
    if(swapGold)return !!goldOffer(t);
    if (exchange && american) return r.joker!==t.type && (selection.includes(t.id) || selection.length<3);
    if (exchange) return !selected || selection.includes(t.id) ||
      (selection.length<3 && Math.floor(selected.type/9)===Math.floor(t.type/9));
    return !!discard && (!discard.tileIds || discard.tileIds.includes(t.id));
  };
  const play=async (action:Record<string,unknown>)=>{
    const ok=await send(action);
    if (ok) select([]);
  };
  const rotate=(n:number)=>room.players[(me.seat+n)%4];
  const inPlay=g.phase==="draw" || g.phase==="discard";
  const open=(p:"rules"|"rivers")=>{setPanel(p);dialog.current?.showModal();};
  const round=r.id==="hainan"?winds[Math.floor(g.round/4)]+"令 "+(g.round%4+1)+"局":
    r.id==="riichi" || r.id==="mcr" ? winds[Math.floor(g.round/4)]+(g.round%4+1)+"局" : "第 "+(g.round+1)+" 局";
  const message=nine && showing?"確定要流局嗎？":exchange ? american?direction+"傳三張":"請選同門三張" : missing ? "選一門定缺" : setup ? "已鎖定，等待其他人" :
    swapGold?"選一張牌換金，或按過":g.grabGold && pending.length?"要搶金嗎？":
    pending.length || (declare && g.phase==="claim") ? "要這張牌嗎？" : g.phase==="claim" ? "等待其他人回應" :
    r.id==="battle" && me.wins ? "已胡，觀戰中" : isDealerTurn ?
      g.phase==="draw"?"輪到你摸牌":hasMissing?"先打缺門的牌":me.missed?"本局停胡，只可摸切":me.wins||me.riichi||me.knocked?"只可摸切或胡牌":knock?"可敲聽，請選牌":"請選一張牌" :
      "等待 "+room.players[g.current].name;
  return <main className="game-shell" {...appearance(style.look)} style={style.surfaces}>
    <header className="mast game-nav" inert={!!g.proposal || !!g.result}><Brand/><div className="nav-actions">
      <StylePicker {...style} locked={!!g.proposal || !!g.result || responding}/>
      <button className="text-button" onClick={()=>open("rules")}>{r.manual?"自由桌":r.id==="custom"?"自訂":editions[r.id].label}房規</button>
      <button className="quiet-button" onClick={copy}>{copied?"已分享":room.code}</button>
    </div></header>
    <div className="table-wrap" inert={!!g.proposal || !!g.result}>
      <section className="felt" aria-label="四人麻將桌">
        <TableFinish/>
        {event && !g.result && !g.proposal && <CallNotice event={event} room={room}/>}
        {["south","east","north","west"].map((side,offset)=>
          <Pool p={rotate(offset)} key={side} side={side} current={inPlay && g.current===rotate(offset).seat}
            highlight={g.lastDiscard?.tile.id} match={match}/>
        )}
        <section className="table-center">
          <div className="wind-dial" aria-hidden="true">{["bottom","right","top","left"].map((side,offset)=>
            <i key={side} className={side+(inPlay && g.current===rotate(offset).seat?" lit":"")}>{rotate(offset).wind}</i>
          )}</div>
          <h2>{round}</h2>
          <span>剩 <b>{g.wallCount}</b> 張</span>
          {!!g.doraIndicators.length &&
            <><small>{g.honba} 本場　供託 {g.riichiSticks}</small>
            <div className="dora-row"><small>寶牌指示</small>{g.doraIndicators.map(t=><TileFace tile={t} key={t.id} compact/>)}</div></>}
          {r.id==="zhuanzhuan" && <small>另留六鳥</small>}
          {["hefei","chifeng","pingdu"].includes(r.id) && <small>末四張自動分張</small>}
          {repeats(r) && <small>連莊 {g.honba} 次</small>}
          {g.indicator && <div className="dora-row"><small>{r.id==="fuzhou"?"開金":r.id==="tianjin"?"雙混":"翻牌"}</small>
            <TileFace tile={g.indicator} compact/>
            {r.secondJoker!==undefined?<TileFace tile={{id:-1,type:r.secondJoker}} compact/>:
              r.id!=="fuzhou" && <><small>{wildRole(r,r.joker)}</small><TileFace tile={{id:-1,type:r.joker}} compact/></>}</div>}
          {g.lastDiscard && <div className="last-tile" key={g.lastDiscard.tile.id}>
            <span>{room.players[g.lastDiscard.from].wind}家<br/>{tileName(g.lastDiscard.tile)}</span>
            <div className="cast-tile"><TileFace tile={g.lastDiscard.tile}/><span aria-hidden="true" className="table-fx fx-cast"/></div>
          </div>}
          {setup && <p>{american?direction+"傳牌":g.phase==="exchange"?"換三張":"定缺"}　{room.players.filter(p=>p.ready).length}/4</p>}
        </section>
        <div className="ticker"><span>{g.message}</span>
          <button onClick={()=>open("rivers")}>{room.ledger?.length?"牌河與分帳":"看完整牌河"}</button>
        </div>
      </section>
      <section className="hand-dock">
        <div className="hand-info">
          <strong aria-live="polite">{message}</strong>
          <span aria-live="polite">{selected && match!==undefined ? "已選 "+handLabel(selected)+" · 牌河同牌 "+riverMatches(room.players,match)+" 張" :
            exchange ? picked.length+" / 3" : newDraw!==undefined && hand.some(t=>t.id===newDraw) ?
            "摸到 "+handLabel(hand.find(t=>t.id===newDraw)!) : me.wind+"家　"+me.handCount+" 張"}</span>
          {!!recent.length && <span className="received-caption">換入 {hand.filter(t=>recent.includes(t.id)).map(tileName).join("、")}</span>}
          {g.phase==="claim" && g.claimDeadline && <Clock until={g.claimDeadline}/>}
        </div>
        {room.handNote && <p className="hand-note">{room.handNote}</p>}
        <Exposed p={me}/>
        {!!path.length && <details className="path-hint">
          <summary>{path[0].line.name} · 還缺 {path[0].short} 張　看牌型建議</summary>
          {path.map(c=><div key={c.line.name}>
            <b>{c.line.name} · {c.line.points} 分 {c.line.closed?"門清":""}</b>
            <p>{c.shape}</p>
            <p>{c.short?"缺 "+c.missing.join("、"):"已湊齊"}{c.spare.length?"；可換出 "+c.spare.map(tileName).join("、"):""}</p>
          </div>)}
        </details>}
        <div className={"hand-row"+(hand.length>14?" long-hand":"")}>
          {[...hand].sort((a,b)=>Number(a.id===newDraw)-Number(b.id===newDraw)).map((t,i)=>{
            const chosen=selection.includes(t.id);
            return <button key={t.id} className={"tile-button"+(t.id===newDraw?" drawn":"")+(recent.includes(t.id)?" incoming":"")+(hasMissing && me.missingSuit===Math.floor(t.type/9)?" to-clear":"")}
              aria-label={"第"+(i+1)+"張，"+handLabel(t)+(t.id===newDraw?"，剛摸到":recent.includes(t.id)?"，剛換入":"")}
              disabled={busy || !playable(t)} aria-pressed={chosen}
              onClick={()=>select(chosen ? selection.filter(id=>id!==t.id) : exchange ? [...selection,t.id] : [t.id])}>
              <TileFace tile={t} selected={chosen} wildcard={wildRole(r,t.type)}/>
              {t.id===newDraw && <span aria-hidden="true" className="table-fx fx-draw"/>}
            </button>;
          })}
        </div>
        <div className="action-bar" ref={actionRow}>
          {exchange && <><button className="quiet-button" disabled={busy||!picked.length} onClick={()=>select([])}>重選</button>
            <button className="primary-button" disabled={busy||picked.length!==3} onClick={()=>play({type:"exchange",tileIds:selection})}>{american?"確認"+direction+"傳牌":"確認換牌"}</button></>}
          {actions.filter(c=>c.type==="redeem").map(c=>
            <button key={c.jokerId} className="action-button" disabled={busy}
              onClick={()=>play({type:"redeem",tileId:c.tileId,jokerId:c.jokerId})}>{c.label}</button>)}
          {missing && suits.map((suit,i)=><button className="action-button" key={suit} disabled={busy}
            onClick={()=>play({type:"missing",suit:i})}>缺{ suit }（{hand.filter(t=>Math.floor(t.type/9)===i).length}）</button>)}
          {swapGold?<button className="gold-button" disabled={busy || !swap}
            onClick={()=>swap && play({type:"claim",kind:swap.kind,consumeIds:swap.consumeIds})}>{swap?.label??"搶金"}</button>:
          pending.map((c,i)=><button className={c.kind==="ron"?"gold-button":"action-button"} key={i}
            disabled={busy} onClick={()=>play({type:"claim",kind:c.kind,consumeIds:c.consumeIds})}>{c.label}</button>)}
          {(!!pending.length || actions.some(c=>c.type==="pass")) && <button className="quiet-button" disabled={busy} onClick={()=>play({type:"pass"})}>過</button>}
          {declare && <button className="gold-button" disabled={busy}
            onClick={()=>showing ? play({type:"declare"}) : confirm(room.prompt)}>{showing?"確認亮牌":declare.label}</button>}
          {declare && showing && <><button className="quiet-button" onClick={()=>confirm(undefined)}>取消</button><span>亮牌後，另外三家會看到你的手牌。</span></>}
          {nine && <button className="quiet-button" disabled={busy}
            onClick={()=>showing?play({type:"nine"}):confirm(room.prompt)}>{showing?"確認亮牌流局":nine.label}</button>}
          {nine && showing && <><button className="quiet-button" disabled={busy} onClick={()=>confirm(undefined)}>取消</button>
            <span>向三位牌友亮牌，本局結束，莊家連莊。</span></>}
          {actions.filter(c=>["draw","tsumo","ankan","added"].includes(c.type)).map(c=>
            <button className={c.type==="tsumo"?"gold-button":c.type==="draw"?"primary-button":"action-button"}
              key={c.type+":"+c.tileType} disabled={busy} onClick={()=>play({type:c.type,tileType:c.tileType})}>
              {c.label}{c.type==="ankan" && r.id==="riichi" && c.tileType!==undefined ? " "+tileText(c.tileType) : ""}
            </button>)}
          {riichi?.tileIds?.includes(selected?.id ?? -1) &&
            <button className="gold-button" disabled={busy} onClick={()=>play({type:"discard",tileId:selected.id,riichi:true})}>立直打出</button>}
          {knock?.tileIds?.includes(selected?.id ?? -1) &&
            <button className="gold-button" disabled={busy} onClick={()=>play({type:"discard",tileId:selected.id,knock:true})}>敲聽打出</button>}
          {discard && <button className="primary-button" disabled={!selected || !playable(selected) || busy}
            onClick={()=>play({type:"discard",tileId:selected.id})}>{selected?"打出 "+tileName(selected):"打出"}</button>}
          {!actions.length && <span>{g.needsTick?"電腦出牌中…":setup?"四家選好後自動繼續":"牌局會自動同步"}</span>}
        </div>
        <Notice error={error} connection={connection}/>
      </section>
    </div>
    <dialog className="table-dialog" ref={dialog}>
      <div className="dialog-heading"><h2>{panel==="rules"?editions[r.id].label:"四家牌河"}</h2>
        <button className="quiet-button" onClick={()=>dialog.current?.close()}>返回牌桌</button>
      </div>
      {panel==="rules"? <RulesSummary rules={r} full/> :
        <><Ledger room={room}/><p>淡色是已被吃碰槓的牌，金框是最近一張。</p>
        {match!==undefined && <p>已選 {tileName(selected)}，亮起的是仍在牌河裡的同牌。</p>}
        {room.players.map(p=><Pool p={p} key={p.seat} current={false} expanded side="history" match={match} highlight={g.lastDiscard?.tile.id}/>)}
        {g.wins?.map((w,i)=><p key={i}>{room.players[w.seat].name}　
          {w.from===undefined?"自摸":"胡 "+room.players[w.from].name} {w.tile && tileName(w.tile)}　+{w.points}</p>)}</>}
    </dialog>
    {g.proposal && <Adjudication {...props}/>}
    {g.result && <Result {...props} event={event}/>}
  </main>;
}
