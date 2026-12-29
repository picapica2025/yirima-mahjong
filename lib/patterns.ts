import { countsFor, isKokushi, type Player, type Tile } from "./riichi.ts";
import { eightSuit, type Rules } from "./variants.ts";

export type Pattern = {
  special: "normal" | "pairs" | "orphans" | "four-red" | "seven-knitted" | "unconnected" | "knitted" | "siete" | "scattered" | "all-258" | "terminals";
  pair: number;
  sequences: number[];
  triplets: number[];
  concealedTriplets: number[];
  kans: number[];
  types: number[];
  twoSided: boolean;
  multiWait: boolean;
  fullKnitted?: boolean;
  knittedTypes?: number[];
};

// Three disjoint step-three sequences, each in a different suit.
const knitted = [[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]]
  .map(order=>order.flatMap((offset,i)=>[0,3,6].map(rank=>i*9+offset+rank)));

export function playableTypes(r: Rules) {
  const types = Array.from({ length: r.honors === "all" ? 34 : 27 }, (_, i) => i);
  if (r.honors === "red") types.push(33);
  if (r.id==="hefei") return types.filter(t=>t%9!==0 && t%9!==8);
  return types;
}

export function replacesTile(r:Rules,type:number) {
  if(r.id==="american")return false;
  if(r.id==="filipino" || r.id==="fuzhou")return type>=27;
  return type>=(["shanghai","nanjing","suzhou"].includes(r.id)?31:34);
}

export function suitSizes(types:number[]) {
  const sizes=[0,0,0];
  for(const t of types)if(t>=0 && t<27)sizes[Math.floor(t/9)]++;
  return sizes;
}

// Always take the lowest remaining natural tile. A joker can stand on either
// side of it, including the first two positions of a sequence ending in 9.
function decompositions(counts: number[], wild: number, sets: number, needsPair: boolean,
                        emit: (pair: number, sequences: number[], triplets: number[]) => boolean) {
  const sequences: number[] = [], triplets: number[] = [];
  function visit(left: number, jokers: number, pair: number): boolean {
    const type = counts.findIndex(n => n > 0);
    if (type === -1) {
      if (left * 3 + (pair === -1 ? 2 : 0) !== jokers) return false;
      return emit(pair, sequences, left ? [...triplets, ...Array<number>(left).fill(-1)] : triplets);
    }
    if (left < 0) return false;
    if (pair === -1) {
      for (let use = Math.min(2, counts[type]); use > 0 && use + jokers >= 2; use--) {
        counts[type] -= use;
        const done = visit(left, jokers - 2 + use, type);
        counts[type] += use;
        if (done) return true;
      }
    }
    if (left === 0) return false;
    for (let use = Math.min(3, counts[type]); use > 0 && use + jokers >= 3; use--) {
      counts[type] -= use;
      triplets.push(type);
      const done = visit(left - 1, jokers - 3 + use, pair);
      counts[type] += use;
      triplets.pop();
      if (done) return true;
    }
    if (type >= 27) return false;
    for (let start = type - Math.min(type % 9, jokers, 2); start <= type && start % 9 <= 6; start++) {
      const used = [start, start + 1, start + 2].filter(t => counts[t]);
      if (used.length + jokers < 3) continue;
      for (const t of used) counts[t]--;
      sequences.push(start);
      const done = visit(left - 1, jokers - 3 + used.length, pair);
      sequences.pop();
      for (const t of used) counts[t]++;
      if (done) return true;
    }
    return false;
  }
  return visit(sets, wild, needsPair ? -1 : -2);
}

// Input is the remaining physical counts after reserving any compulsory sets.
export function completes(counts:number[],wild:number,sets:number,pair:boolean) {
  return sets>=0 && wild>=0 && decompositions(counts,wild,sets,pair,()=>true);
}

export function explosivePair(hand: Tile[], win: Tile, melds: number) {
  const before = hand.filter(t => t.id !== win.id);
  const counts = countsFor(before);
  const wild = counts[31];
  if (!wild || before.length !== 13 - melds * 3) return false;
  counts[31] = 0;
  return decompositions(counts, wild - 1, 4 - melds, false, () => true);
}

function groupings(r: Rules, player: Player, hand: Tile[], win: Tile, tsumo: boolean, firstOnly: boolean): Pattern[] {
  const sets = (r.cards - 1) / 3 - player.melds.length;
  const result: Pattern[] = [];
  if (sets < 0 || hand.length !== sets * 3 + 2) return result;
  const all = [...hand, ...player.melds.flatMap(m => m.tiles)];
  if (countsFor(all).some(n => n > 4)) return result;
  const types = all.map(t => t.type);
  if(eightSuit(r) && Math.max(...suitSizes(types))<8) return result;
  if(r.id==="hefei" && (types.some(t=>t>=27 || t%9===0 || t%9===8) || player.melds.some(m=>m.open)))return result;
  if(["suzhou","nanjing"].includes(r.id) && types.some(t=>t>=31))return result;
  const counts = countsFor(hand);
  const wild = r.joker === -1 ? 0 : counts[r.joker];
  if (wild) counts[r.joker] = 0;
  const kans = player.melds.filter(m => m.kind === "kan").map(m => m.tiles[0].type);
  const triplets = player.melds.filter(m => m.kind !== "chi").map(m => m.tiles[0].type);
  const concealedTriplets = player.melds.filter(m => !m.open).map(m => m.tiles[0].type);
  const sequences = player.melds.filter(m => m.kind === "chi").map(m => Math.min(...m.tiles.map(t => t.type)));
  const base = { types, pair: -1, triplets, concealedTriplets, sequences, kans, twoSided: false, multiWait: false };
  if(r.id==="kunming" && !player.melds.length && types.every(t=>t>=27 || t%9===0 || t%9===8))
    result.push({...base,special:"terminals"});
  if((r.id==="liuzhou" || r.id==="kunming") && !player.melds.length && new Set(types).size===14 && suitSizes(types).every(Boolean)
    && types.every(t=>t>=27 || types.every(other=>Math.floor(t/9)!==Math.floor(other/9) || t===other || Math.abs(t-other)>=3)))
    result.push({...base,special:"scattered"});
  if(r.id==="changsha" && types.every(t=>t<27 && [1,4,7].includes(t%9))) result.push({...base,special:"all-258"});
  if(r.id==="filipino" && !player.melds.length) {
    const odd=counts.flatMap((n,i)=>n%2?[i]:[]);
    const triple=odd.length===1 && counts[odd[0]]===3;
    const run=odd.length===3 && odd[0]%9<=6 && odd[1]===odd[0]+1 && odd[2]===odd[0]+2;
    if(triple || run)result.push({...base,special:"siete"});
  }
  if ((r.id === "red" || r.id==="beijing") && wild === 4) return [{ ...base, special:"four-red" }];
  if (r.pairs && !player.melds.length && hand.length === 14 && counts.filter(n => n % 2).length <= wild) {
    result.push({ ...base, special:"pairs" });
  }
  if (r.orphans && isKokushi(hand, player.melds.length)) result.push({ ...base, special:"orphans" });
  if (r.id==="mcr" && player.melds.length<=1) {
    const numbered=types.filter(t=>t<27);
    const distinct=player.melds.length===0 && new Set(types).size===14;
    for (const line of knitted) {
      if (distinct && numbered.every(t=>line.includes(t))) {
        result.push({...base,special:numbered.length===7 ? "seven-knitted" : "unconnected",
          fullKnitted:numbered.length===9});
        break;
      }
      if (!line.every(t=>counts[t])) continue;
      const rest=counts.slice();
      for(const t of line) rest[t]--;
      decompositions(rest,0,sets-3,true,(pair,seq,tri)=>{
        result.push({...base,special:"knitted",pair,sequences:[...sequences,...seq],triplets:[...triplets,...tri],
          knittedTypes:line,fullKnitted:true,
          concealedTriplets:[...concealedTriplets,...tri.filter(t=>tsumo || t!==win.type || line.includes(t))],
          twoSided:seq.some(t=>(win.type===t && t%9<6)||(win.type===t+2 && t%9>0)),
        });
        return firstOnly;
      });
    }
  }
  if (firstOnly && result.length) return result;
  const seen = new Set<string>();
  decompositions(counts, wild, sets, true, (pair, seq, tri) => {
    const signature = [pair, ...seq, -2, ...tri].join(",");
    if (seen.has(signature)) return false;
    seen.add(signature);
    const ronTriplet = !tsumo && tri.includes(win.type) && pair !== win.type &&
      !seq.some(start => win.type >= start && win.type <= start + 2);
    result.push({
      ...base, special:"normal", pair, sequences:[...sequences, ...seq], triplets:[...triplets, ...tri],
      concealedTriplets:[...concealedTriplets, ...tri.filter(t => !ronTriplet || t !== win.type)],
      twoSided:seq.some(t => (win.type === t && t % 9 < 6) || (win.type === t + 2 && t % 9 > 0)),
    });
    return firstOnly;
  });
  return result;
}

// Wait count is structural, not the number of currently unclaimed tiles.
// Only evaluate alternate wins after a complete shape is found.
export function patterns(r: Rules, player: Player, hand: Tile[], win: Tile, tsumo: boolean) {
  const found = groupings(r, player, hand, win, tsumo, false);
  if (found.length && ["taiwan", "mcr", "singapore","vintage","nanjing","wuhu"].includes(r.id)) {
    const before = hand.filter(t => t.id !== win.id);
    const multi = playableTypes(r).some(type => {
      if (type === win.type || replacesTile(r,type)) return false;
      const other = {id:-1, type};
      return groupings(r, player, [...before, other], other, tsumo, true).length > 0;
    });
    for (const pattern of found) pattern.multiWait = multi;
  }
  return found;
}

export function knockDiscards(r:Rules,player:Player) {
  const candidates=new Map<number,boolean>();
  return player.hand.filter(t=>{
    if (!candidates.has(t.type)) {
      const before=player.hand.filter(u=>u.id!==t.id);
      candidates.set(t.type,playableTypes(r).some(type=>{
        if(type>=31) return false;
        const win={type,id:-1};
        return groupings(r,player,[...before,win],win,true,true).length>0;
      }));
    }
    return candidates.get(t.type);
  }).map(t=>t.id);
}
