import type { RoomView } from "../lib/game.ts";
import type { ResultWinner, Tile } from "../lib/riichi.ts";
import { visibleMeld } from "./appearance.ts";

export type CallEvent = {
  kind:"chi"|"pon"|"kan"|"riichi"|"win";
  seat:number;
  label:string;
  tiles:(Tile|null)[];
  key:string;
};

type GameView = NonNullable<RoomView["game"]>;

// The first prompt field is the hand ID (creation time in legacy games).
// The rest changes during play, including while a claim is still pending.
function handKey(room:RoomView,g:GameView) {
  return [room.code,room.rules.id,room.prompt?.split(":",1)[0],g.round,g.honba,g.dealer].join(":");
}

function declaration(room:RoomView,seat:number) {
  const p=room.players[seat], g=room.game;
  if(!p?.riichi || !g)return;
  const tile=p.discards.find(d=>d.riichi)?.tile;
  // The engine provisionally debits 1,000 points on discard and rolls it
  // back on ron. Do not celebrate that discard until responses are resolved.
  if(g.phase==="claim" && g.lastDiscard?.from===seat && g.lastDiscard.tile.id===tile?.id)return;
  return tile;
}

// Public in-play Sichuan wins move into the result, in the same order,
// when the hand ends. Do not replay them when the hands are revealed.
type PublicWin = Pick<ResultWinner,"seat"|"tile"|"from"|"nagashi"|"flowerWin"|"goldWin">;
const wins=(g:GameView):PublicWin[]=>g.result?.winners ?? g.wins ?? [];

export function sameCallHand(previous:RoomView|undefined,current:RoomView) {
  const old=previous?.game, g=current.game;
  return !!previous && !!old && !!g && previous.viewerSeat===current.viewerSeat &&
    g.turn>=old.turn && handKey(previous,old)===handKey(current,g);
}

/** Compare successive accepted snapshots, never button presses or ticker text.
 * A fresh connection starts without a previous snapshot. A single server tick
 * may contain several bot turns; keep meld order per seat and winner order,
 * without trying to reconstruct unobserved hands or exact timestamps. */
export function compareCalls(previous:RoomView|undefined,current:RoomView):CallEvent[] {
  const old=previous?.game, g=current.game;
  if(!previous || !old || !g || old.result || !sameCallHand(previous,current))return [];
  const key=handKey(current,g);
  const events:CallEvent[]=[];
  const mode=current.rules.id;
  if(mode==="riichi"){
    for(const p of current.players){
      const seat=p.seat, tile=declaration(current,seat);
      if(tile && !declaration(previous,seat)){
        events.push({kind:"riichi",seat,label:p.doubleRiichi?"雙立直":"立直",tiles:[tile],
          key:key+":riichi:"+seat+":"+tile.id});
      }
    }
  }
  // Melds are appended, except pon → added kan in place. A robbing window
  // does not alter a meld. Redeeming an American joker changes only its tiles.
  for(const p of current.players){
    const seat=p.seat, before=previous.players[seat];
    if(!before)continue;
    p.melds.forEach((meld,i)=>{
      const prior=before.melds[i], kind=meld.kind;
      const added=prior?.kind==="pon" && kind==="kan";
      if(prior && !added)return;
      const label=mode==="american"?"叫"+meld.tiles.length+"張":kind==="chi"?"吃":
        kind==="pon"?"碰":!meld.open?"暗槓":added?"加槓":"明槓";
      events.push({kind,seat,label,tiles:visibleMeld(meld),key:[key,kind,seat,i].join(":")});
    });
  }
  if(g.result?.kind!=="draw"){
    const entries=wins(g);
    for(let i=wins(old).length;i<entries.length;i++){
      const w=entries[i];
      if(w.nagashi)continue;
      const label=w.goldWin?"搶金":w.flowerWin?(w.from===undefined?"八仙過海":"七搶一"):
        w.from===undefined?"自摸":mode==="riichi"?"榮和":"胡";
      events.push({kind:"win",seat:w.seat,label,tiles:w.tile?[w.tile]:[],key:[key,"win",w.seat,i].join(":")});
    }
  }
  return events;
}
