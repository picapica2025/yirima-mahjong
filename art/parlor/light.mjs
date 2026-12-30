/*! Agent Sprite Forge 1.1.3 FX math adapted for the mahjong table.
 * Copyright (c) 2026 0x0funky. MIT — see public/parlor/NOTICE.txt. */
import jade from "./jade.fx.json" with {type:"json"};
import flash from "./flash.fx.json" with {type:"json"};

// A small, stateless reader for our two local vector scores. No network,
// GPU-specific API, bitmap dependency or ambient random state.
export const cues=Object.fromEntries([jade,flash].flatMap(spec=>spec.effects.map(e=>
  [e.id,{...e,size:spec.canvas[0],palette:spec.palette}])));
const rad=Math.PI/180;
const out=t=>1-(1-Math.min(1,Math.max(0,t)))**3;
function noise(seed,index){
  let h=seed^Math.imul(index+1,0x9e3779b1);
  h=Math.imul(h^(h>>>16),0x85ebca6b);
  h=Math.imul(h^(h>>>13),0xc2b2ae35);
  return ((h^(h>>>16))>>>0)/4294967296;
}

function arc(path,p,time,end,colors){
  const start=p.startMs??0;
  if(time<start)return;
  const head=out((time-start)/(end-start));
  const fade=Math.min(1,Math.max(0,(time-end)/p.fadeMs))**3;
  const tail=Math.max(0,head-p.trail)+fade*p.trail;
  if(head-tail<=.002)return;
  const a=p.from*rad+(p.to-p.from)*rad*tail;
  const span=(p.to-p.from)*rad*(head-tail);
  const steps=Math.max(6,Math.ceil(Math.abs(span)*p.radius/1.5));
  const [x,y]=p.center;
  const half=p.width*(1-.7*fade)/2;
  for(let layer=3;layer>0;layer--){
    const points=new Array(2*steps+2);
    for(let i=0;i<=steps;i++){
      const f=i/steps,angle=a+span*f;
      const c=Math.cos(angle),s=Math.sin(angle)*p.squash;
      const r=half*layer/3*Math.sin(Math.PI*f*f);
      points[i]=[x+c*(p.radius+r),y+s*(p.radius+r)];
      points[points.length-1-i]=[x+c*(p.radius-r),y+s*(p.radius-r)];
    }
    path.polygon(colors[layer-1+(fade>=.5?1:0)],points);
  }
}

function shower(path,p,ms,colors,seed){
  const [x,y]=p.origin;
  const fall=.5*p.gravity*(ms/1000)**2;
  for(let k=0;k<p.count;k++){
    const life=p.lifeMs*(.6+.4*noise(seed^Math.imul(2,0x165667b1),k));
    const f=ms/life;
    if(f>=1)continue;
    const a=rad*(p.angle+(noise(seed,k)-.5)*p.spread);
    const length=p.speed*(.5+.5*noise(seed^0x165667b1,k))*life*out(f)/1000;
    const c=Math.cos(a),s=Math.sin(a);
    const dx=x+length*c,dy=y+length*s+fall;
    const tail=p.length*(1-f);
    path.line(colors[Math.floor(f*4)],dx-tail*c,dy-tail*s,dx,dy,p.width);
  }
}

export function drawFrame(path,id,frame){
  const cue=cues[id];
  if(!cue || !Number.isInteger(frame) || frame<0 || frame*cue.frameMs>=cue.durationMs)return;
  const t=(frame+.5)*cue.frameMs;
  cue.primitives.forEach((p,index)=>{
    const colors=p.colors.map(name=>cue.palette[name]);
    if(p.type==="slash")return arc(path,p,t,cue.impactMs,colors);
    const elapsed=t-(p.atMs??cue.impactMs);
    if(elapsed<0 || elapsed>=p.lifeMs)return;
    if(p.type==="sparks")return shower(path,p,elapsed,colors,cue.seed^Math.imul(index+1,0x27d4eb2d));
    const [x,y]=p.origin, f=elapsed/p.lifeMs, pigment=colors[Math.floor(f*4)];
    if(p.type==="ring"){
      const r=p.radius[0]+(p.radius[1]-p.radius[0])*out(f);
      const h=(p.width[0]+(p.width[1]-p.width[0])*f)/2;
      const inner=Math.max(0,r-h);
      path.ring(pigment,x,y,r+h,(r+h)*p.squash,inner,inner*p.squash);
    }else if(p.type==="flash"){
      const r=p.radius*(1-f);
      const star=Array.from({length:p.rays*2},(_,i)=>{
        const a=(p.rotation+i*180/p.rays)*rad;
        const d=i%2?Math.max(.75,r/2):p.rayLength*(1-f/2);
        return [x+d*Math.cos(a),y+d*Math.sin(a)];
      });
      path.polygon(colors[1+Math.floor(f*3)],star);
      if(r>=.5)path.dot(pigment,x,y,r);
    }
  });
}

export function canvasPen(ctx){
  ctx.lineCap="round";
  return {
    line(color,x1,y1,x2,y2,width){
      ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);
      ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke();
    },
    dot(color,x,y,r){
      ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);ctx.fillStyle=color;ctx.fill();
    },
    ring(color,x,y,rx,ry,ix,iy){
      ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,2*Math.PI);
      if(ix>0 && iy>0){ctx.moveTo(x+ix,y);ctx.ellipse(x,y,ix,iy,0,0,2*Math.PI);}
      ctx.fillStyle=color;ctx.fill("evenodd");
    },
    polygon(color,points){
      ctx.beginPath();ctx.moveTo(...points[0]);
      for(let i=1;i<points.length;i++)ctx.lineTo(...points[i]);
      ctx.closePath();ctx.fillStyle=color;ctx.fill();
    }
  };
}
