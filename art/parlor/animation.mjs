// Normalize the Aseprite page exported by Agent Sprite Forge and generate
// CSS stops. The game needs only the unchanged PNG and this small stylesheet.
import {readFile} from "node:fs/promises";
import spec from "./gilt.fx.json" with {type:"json"};
import assert from "node:assert/strict";

export function styleFor(page) {
  const size=spec.canvas[0]*2;
  const {w,h}=page.meta.size;
  assert(w>size && h>size);
  const p=n=>Number((100*n).toFixed(6))+"%";
  let css="/* Generated from the verified Aseprite frame map. */\n"+
      ".table-fx {display:none}\n"+
      "@media (prefers-reduced-motion:no-preference) and (forced-colors:none) {\n"+
      "  [data-motion=on] .table-fx {\n"+
      "    position:absolute;display:block;pointer-events:none;z-index:2;left:50%;top:50%;\n"+
      "    width:var(--burst,112px);aspect-ratio:1;transform:translate(-50%,-50%);\n"+
      "    background:url(/parlor/gilt.png?v=5) no-repeat;background-size:"+p(w/size)+" "+p(h/size)+";\n"+
      "    animation-timing-function:step-end;animation-fill-mode:both;opacity:0\n  }\n"+
      "  .cast-tile {--burst:108px}\n"+
      "  .stage-set+.stage-set {position:relative}\n"+
      "  .style-stage {--burst:182px}\n"+
      "  .score-title {--burst:103px}\n"+
      "  .hand-dock {--burst:142px}\n"+
      "  @media(max-width:660px) {.hand-dock {--burst:118px}}\n";
  assert.equal(page.meta.frameTags.length,spec.effects.length);
  for(const {id,durationMs,impactMs} of spec.effects){
    assert.equal(impactMs,0);
    const {from,to}=page.meta.frameTags.find(t=>t.name===id);
    let time=0;
    css+="  .fx-"+id+" {animation-name:gilt-"+id+";animation-duration:"+durationMs+"ms}\n";
    css+="  @keyframes gilt-"+id+" {\n";
    for(const {frame,duration,rotated,trimmed} of page.frames.slice(from,to+1)) {
      assert(!rotated && !trimmed && frame.w===size && frame.h===size);
      assert(frame.x>=0 && frame.x+size<=w && frame.y>=0 && frame.y+size<=h && duration>0);
      css+="    "+p(time/durationMs)+" {opacity:1;background-position:"+p(frame.x/(w-size))+" "+p(frame.y/(h-size))+"}\n";
      time+=duration;
    }
    assert.equal(time,durationMs);
    css+="    100% {opacity:0}\n  }\n";
  }
  return css+"}\n";
}

if(process.argv[1] && import.meta.url===(await import("node:url")).pathToFileURL(process.argv[1]).href) {
  const page=JSON.parse(await readFile(process.argv[2],"utf8"));
  process.stdout.write(styleFor(page));
}
