import type { Tile, Meld } from "../lib/riichi";
import { honors, tileText } from "../lib/variants";

const ideograms = "一二三四五六七八九";
const spots = [
  [], [4], [1,7], [0,4,8], [0,2,6,8], [0,2,4,6,8],
  [0,2,3,5,6,8], [0,1,2,3,5,6,8], [0,1,2,3,5,6,7,8], [0,1,2,3,4,5,6,7,8],
];

export const tileName = (t:Tile) => (t.red ? "赤" : "") + (({45:"蜈蚣",46:"百搭",48:"財神",49:"聚寶盆"} as Record<number,string>)[t.type] ?? tileText(t.type));

export function TileFace({tile, selected, compact, wildcard}:{
  tile:Tile; selected?:boolean; compact?:boolean; wildcard?:boolean;
}) {
  const t = tile.type, n = t%9+1;
  const kind = t<9 ? "man" : t<18 ? "pin" : t<27 ? "sou" : t<34 ? "honor" : "flower";
  const label = tileName(tile) + (wildcard ? " 百搭" : "");
  return <span className={["tile-face","tile-"+kind,"face-"+t,selected&&"is-selected",
     tile.red&&"is-red",compact&&"tile-compact",wildcard&&"is-wild"].filter(Boolean).join(" ")}
    role="img" aria-label={label} title={label}>
    {t<9 ? <><b>{ideograms[n-1]}</b><strong>萬</strong></>
      : t<27 ? <>
        <b className="rank">{n}</b>
        <span className={"pips count-"+n}>{spots[n].map((pos,i)=>
          <i key={pos} className={"mark-"+((n===5 && pos===4) || (n===3 && i===1) || (n===1 && kind==="pin") ? "red" : i%2===0?"a":"b")}
            style={{gridArea:(1+Math.floor(pos/3))+" / "+(1+pos%3)}}/>
        )}</span>
        <strong className="suit-label">{kind==="pin" ? "筒" : "索"}</strong>
      </> : <><b>{honors[t-27]}</b>{t>=34 && <small>{t===46?"搭":t===47?"✿":t===48?"神":t===49?"寶":t>=42 ? "獸" : (t-34)%4+1}</small>}</>}
    {wildcard && t!==46 && <i className="wild-mark">百</i>}
  </span>;
}

export function MeldView({meld}:{meld:Meld}) {
  return <span className="meld" title={meld.kind === "chi" ? "吃" : meld.kind === "pon" ? "碰" : meld.open ? "明槓" : "暗槓"}>
    {meld.tiles.map(t => <TileFace key={t.id} tile={t} compact/>)}
  </span>;
}
