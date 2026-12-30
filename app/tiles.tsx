import { faceIndex, visibleMeld } from "./appearance";
import type { Tile, Meld } from "../lib/riichi";
import { honors, tileText } from "../lib/variants";
import type { CSSProperties } from "react";

const ideograms = "一二三四五六七八九";
export function TableFinish(){
  return <div aria-hidden="true" className="table-finish"><span className="custom-felt"/><i/><i/><i/><i/></div>;
}
export const tileName = (t:Tile) => (t.red ? "赤" : "") + (({45:"蜈蚣",46:"百搭",48:"財神",49:"聚寶盆"} as Record<number,string>)[t.type] ?? tileText(t.type));

export function TileBack() {
  return <span className="tile-back" aria-hidden="true"><span className="lacquer"/></span>;
}

export function TileFace({tile, selected, compact, wildcard}:{
  tile:Tile; selected?:boolean; compact?:boolean; wildcard?:string;
}) {
  const t=tile.type, n=t%9+1, index=faceIndex(tile);
  const kind=t<9?"man":t<18?"pin":t<27?"sou":t<34?"honor":"flower";
  const label=tileName(tile)+(wildcard && t!==46?" "+wildcard:"");
  const mark=t<9?ideograms[n-1]:t<27?n:t===49?"寶":honors[t-27];
  const foot=t<9?"萬":t<18?"筒":t<27?"索":t<34?"":t<42?(t-34)%4+1:
    ["","","","蚣","搭","牌","神","盆"][t-42];
  return <span className={["tile-face","tile-"+kind,"face-"+t,selected&&"is-selected",
      tile.red&&"is-red",compact&&"tile-compact",wildcard&&"is-wild"].filter(Boolean).join(" ")}
    role="img" aria-label={label} title={label}
    style={{"--atlas-x":(index%8)*100/7+"%","--atlas-y":Math.floor(index/8)*100/6+"%"} as CSSProperties}>
    <span className="tile-shell" aria-hidden="true"/>
    <span className="engraving" aria-hidden="true"/>
    <span className="face-legend" aria-hidden="true"><b>{mark}</b>{foot!=="" && <strong>{foot}</strong>}</span>
    {tile.red && <i className="red-mark" aria-hidden="true"/>}
    {wildcard && t!==46 && <i className="wild-mark" aria-hidden="true">{wildcard[0]}</i>}
  </span>;
}

export function MeldView({meld}:{meld:Meld}) {
  return <span className="meld" title={meld.kind === "chi" ? "吃" : meld.kind === "pon" ? "碰" : meld.open ? "明槓" : "暗槓"}>
    {visibleMeld(meld).map((t,i)=>t===null?
      <span className="covered" key={"cover"+i} role="img" aria-label="暗槓背面"><TileBack/></span>:
      <TileFace key={t.id} tile={t} compact/>)}
  </span>;
}
