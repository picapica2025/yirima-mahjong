import type { Game, Player, Tile } from "./riichi.ts";
import { countsFor } from "./riichi.ts";
import type { Action, Choice } from "./table.ts";
import type { Rules } from "./variants.ts";
import { cardPaths, joker } from "./american.ts";

// The bot only receives its own hand, legal options and public table facts.
// It does not inspect opponents, future draws, dora reserves or exchange inputs.
export function botMove(p: Player, r: Rules, turn: Pick<Game,"lastDrawnId"|"turn"|"lastDiscard">, actions: Choice[]): Action | null {
  if(r.id==="american") {
    const first=actions[0];
    if(!first)return null;
    if(first.type==="draw")return {type:"draw"};
    if(actions.some(c=>c.type==="tsumo"))return {type:"tsumo"};
    if(actions.some(c=>c.kind==="ron"))return {type:"claim",kind:"ron"};
    const redeem=actions.find(c=>c.type==="redeem");
    const path=cardPaths(p.hand,p.melds,1)[0];
    if(first.type==="exchange"){
      const order=Array.from(new Set([...path.spare,...p.hand])).filter(t=>t.type!==joker);
      return {type:"exchange",tileIds:order.slice(0,3).map(t=>t.id)};
    }
    if(first.type==="claim"){
      const type=turn.lastDiscard?.tile.type;
      const call=actions.find(c=>path.line.sets.some(([t,n])=>!path.line.closed && type===t && n===c.consumeIds!.length+1));
      return call?{type:"claim",kind:"pon",consumeIds:call.consumeIds}:{type:"pass"};
    }
    if(redeem && path.spare.some(t=>t.id===redeem.tileId))return {type:"redeem",tileId:redeem.tileId!,jokerId:redeem.jokerId!};
    const tile=path.spare.find(t=>t.type!==joker)??path.spare[0]??p.hand[0];
    return {type:"discard",tileId:tile.id};
  }
  const suit = (t: Tile) => Math.floor(t.type/9);
  const counts = countsFor(p.hand);
  const affinity = (t: Tile) => {
    if (t.type === r.joker) return 100;
    const same = counts[t.type];
    let value = same >= 3 ? 14 : same === 2 ? 6 : 0;
    if (t.type < 27) {
      const rank = t.type % 9;
      for (const delta of [-2,-1,1,2]) {
        if (rank+delta >= 0 && rank+delta <= 8 && counts[t.type+delta]) value += Math.abs(delta) === 1 ? 3 : 1;
      }
      if (r.id === "changsha" && [1,4,7].includes(rank) && same > 1) value += 2;
    }
    return value + Number(!!t.red)*4;
  };
  const weakest = (tiles: Tile[]) => [...tiles].sort((a,b) => affinity(a)-affinity(b) || b.id-a.id);
  const first = actions[0];
  if (!first) return null;
  if (first.type === "exchange" || first.type === "missing") {
    const groups = [0,1,2].map(n => p.hand.filter(t => suit(t) === n));
    const fewest = [0,1,2].sort((a,b) => groups[a].length - groups[b].length);
    if (first.type === "missing") return { type:"missing", suit:fewest[0] };
    return { type:"exchange", tileIds:weakest(groups[fewest.find(n => groups[n].length >= 3)!]).slice(0,3).map(t => t.id) };
  }
  if (first.type === "draw") return {type:"draw"};
  if (first.type === "claim") {
    const win = actions.find(c => c.kind === "ron");
    const pung = actions.find(c => c.kind === "kan") ?? actions.find(c => c.kind === "pon");
    const call = win ?? (r.id === "riichi" ? null : pung ?? actions.find(c => c.kind === "chi" && (!p.melds.length || r.id === "shenyang")));
    return call?.kind ? {type:"claim",kind:call.kind,consumeIds:call.consumeIds} : {type:"pass"};
  }
  if (actions.some(c => c.type === "tsumo")) return { type:"tsumo" };
  const kong = actions.find(c => c.type === "ankan" || c.type === "added");
  if (kong && kong.tileType !== undefined) return { type:kong.type as "ankan"|"added", tileType:kong.tileType };
  if (p.riichi && turn.lastDrawnId !== undefined) return {type:"discard",tileId:turn.lastDrawnId};
  const ready = actions.find(c => c.type === "riichi" || c.type==="knock");
  const ids = ready?.tileIds ?? actions.find(c => c.type === "discard")?.tileIds;
  const tile = weakest(p.hand.filter(t => !ids || ids.includes(t.id)))[0];
  return tile ? { type:"discard", tileId:tile.id, riichi:ready?.type==="riichi",knock:ready?.type==="knock" } : null;
}
