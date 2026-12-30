import type { Tile, Meld, Discard } from "../lib/riichi";
import { isWild, type Rules } from "../lib/variants.ts";
export const tables={jade:"竹影綠",indigo:"夜海藍",plum:"梅子紫"};
export const backs={lotus:"翡翠蓮瓣",star:"靛藍星紋",knot:"朱砂方勝"};
export const depths={slim:"薄牌",classic:"標準",deep:"厚牌"};
export type Look={table:keyof typeof tables;back:keyof typeof backs;depth:keyof typeof depths;large:boolean;motion:boolean};
export const defaults:Look={table:"jade",back:"lotus",depth:"classic",large:false,motion:true};

export function readLook(raw:string|null):Look {
  try {
    const a=JSON.parse(raw || "{}");
    return {
      table:typeof a?.table==="string" && Object.hasOwn(tables,a.table)?a.table:defaults.table,
      back:typeof a?.back==="string" && Object.hasOwn(backs,a.back)?a.back:defaults.back,
      depth:typeof a?.depth==="string" && Object.hasOwn(depths,a.depth)?a.depth:defaults.depth,
      large:a?.large===true, motion:a?.motion!==false,
    };
  } catch {return defaults;}
}

// The 8 × 7 sheet has 50 ordinary faces, red 5m/5p/5s, then 3 backs.
// The physical id is never used to determine the artwork of a tile.
export function faceIndex({type,red}:Tile) {
  return red && (type===4 || type===13 || type===22) ? 50+Math.floor(type/9) : type;
}

// Ask the same rule as the engine, including Tianjin's second indicator.
// A Suzhou flower can say 財神 or 百搭 without actually being a joker.
export function wildRole(r:Rules,type:number) {
  if(!isWild(r,type))return undefined;
  switch(r.id){
    case "fuzhou":return "金";
    case "tianjin":return "混兒";
    case "beijing":return "混";
    case "hangzhou":return "財神";
    case "wuhan":
    case "red":return "賴子";
    default:return "百搭";
  }
}

// Count the entire public river, not just the last 12 discards rendered in
// the compact layout. Taken discards are part of a meld, not of the river.
export function riverMatches(players:readonly {discards:readonly Discard[]}[],type:number) {
  let count=0;
  for(const p of players)for(const d of p.discards)if(!d.called && d.tile.type===type)count++;
  return count;
}

// Do not change the order or identity of any tiles in the underlying game.
export function visibleMeld(meld:Meld):Array<Tile|null> {
  if(meld.kind!=="kan" || meld.open || meld.tiles.length!==4)return meld.tiles;
  const tiles=[...meld.tiles].sort((a,b)=>Number(!!b.red)-Number(!!a.red));
  return [null,tiles[0],tiles[1],null];
}

// The illustration and contextual label have a single shared order. The
// gallery does not depend on the user's live hand, seat or active table.
export const albumGroups=[
  ["萬子",0,9],["筒子",9,9],["索子",18,9],["風牌與三元牌",27,7],
  ["四季與花卉",34,8],["動物與特殊牌",42,8],["赤五",50,3],
] as const;

export function albumTile(index:number):Tile {
  if(!Number.isInteger(index)||index<0||index>=53)throw new RangeError("Unknown gallery tile");
  return {id:index,type:index>=50?4+(index-50)*9:index,red:index>=50};
}

export function tileNote(index:number) {
  const {type,red}=albumTile(index);
  if(red)return "右上紅菱是赤五。日麻中和普通五組牌方式相同，胡牌時另加赤寶牌；赤寶牌本身不算役。";
  if(type<9)return "上方是漢字點數，下方是紅色「萬」。一般數牌桌可用同門連續三張組順子。";
  if(type===9)return "一筒是整朵圓花，中心的紅點不是另一筒。左上角也有點數。";
  if(type<18)return "數一數圓圈就是筒子的點數。左上角數字可幫你在小牌河裡快速讀牌。";
  if(type===18)return "這隻孔雀代表一索，也叫么雞。它是數牌，和動物花牌裡的雞不同。";
  if(type<27)return "一節竹子代表一索。斜排的竹節也計入點數，左上角有數字提示。";
  if(type<31)return "東南西北是四風。看桌上的風位確認座次；本館的紅色「莊」印標在東家。";
  if(type===31)return "藍色空框代表白板，是三元牌之一。杭州桌用白板作財神，不是蘇州桌的銅錢花牌。";
  if(type<34)return "白、發、中合稱三元牌。日麻可以組刻子或槓；本館菲律賓桌會當花牌亮出補摸。";
  if(type<42)return (type<38?"春夏秋冬":"梅蘭菊竹")+"各有一張，數字一到四依次對應東南西北。是否按座位加分要看本桌房規。";
  if(type<46)return "新加坡桌的四獸是貓、鼠、雞和蜈蚣。每獸一台，集齊四獸共五台，仍須組成胡牌。";
  if(type===46)return "美式牌卡中，百搭只能補三張以上的同牌組，不能補單張或對子。蘇州桌的百搭則當花牌補摸。";
  if(type===47)return "美式牌卡的八張花可以互代，留在手中湊牌型，不用補摸。";
  return "蘇州桌的鼠、財、貓、盆是特殊花牌，摸到就亮出再補一張。財神花牌不能替代其他牌。";
}
