// Original portable SVG masters, in 96 x 128 logical units. No fonts, external
// resources or pre-existing tile images. Rendered with ASF codeart2d / resvg.
const round = n => Math.round(n * 100) / 100;
const at = (x,y,body,s=1,a=0) => '<g transform="translate('+round(x)+' '+round(y)+') rotate('+round(a)+') scale('+round(s)+')">'+body+'</g>';
const group = (attr,body) => '<g '+attr+'>'+body+'</g>';
const rep = (n,fn) => Array.from({length:n},(_,i)=>fn(i)).join('');
const ink='#152b3b',deep='#082e43', jade='#00785d', green='#075542', blue='#194c85', scarlet='#c32726', wine='#8c171a', gold='#c99339', wheat='#ffe297', pearl='#fffae9', leaf='#719447';
const path = (d,c,attrs='')=>'<path d="'+d+'" fill="'+c+'" '+attrs+'/>';
const line = (d,c,w=2,attrs='')=>path(d,'none','stroke="'+c+'" stroke-width="'+w+'" stroke-linecap="round" stroke-linejoin="round" '+attrs);
const rect = (x,y,w,h,r,fill,stroke='none',sw=0)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+r+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+sw+'"/>';
const dot = (x,y,r,c,stroke='none',sw=0)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+c+'" stroke="'+stroke+'" stroke-width="'+sw+'"/>';
const oval=(x,y,rx,ry,c)=>'<ellipse cx="'+x+'" cy="'+y+'" rx="'+rx+'" ry="'+ry+'" fill="'+c+'"/>';
const turn=(n,fn)=>rep(n,i=>at(0,0,fn(i),1,360*i/n));
function svg(w,h,body,defs=''){
 return '<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'" viewBox="0 0 '+w+' '+h+'">'+(defs?'<defs>'+defs+'</defs>':'')+body+'</svg>';
}
const flower=(size,c,heart,blush=pearl)=>{
  const petal=path('M0 0 C-3 -2 -7 -6 -4 -10 Q-3 -12 -1 -11 L0 -10 L1 -11 Q3 -12 4 -10 C7 -6 3 -2 0 0Z',c);
  return at(0,0,turn(5,()=>petal)+dot(0,0,3.3,heart)+turn(5,()=>dot(0,-4,0.68,blush)),size/12);
};
function rosette(){
 const layers=dot(0,0,39,green)+dot(0,0,36.3,wheat)+dot(0,0,34.8,jade)
  +turn(16,()=>path('M0 -33 Q7 -27 0 -21 Q-7 -27 0 -33',pearl)+path('M0 -31 Q3 -27 0 -24 Q-3 -27 0 -31',blue))
  +dot(0,0,22,pearl)+dot(0,0,19.6,wine)+dot(0,0,17.7,scarlet)
  +turn(8,()=>path('M0 -16 Q6 -9 0 -5 Q-6 -9 0 -16',wheat))+dot(0,0,5,deep,pearl,1.6);
 return layers;
}
function pin(n,red){
 if(n===1)return rosette();
 const layouts=[[],[],[[0,-22],[0,22]],[[-20,-27],[0,0],[20,27]],
  [[-19,-21],[19,-21],[-19,21],[19,21]],
  [[-21,-25],[21,-25],[0,0],[-21,25],[21,25]],
  [-28,0,28].flatMap(y=>[[-15,y],[15,y]]),
  [[-23,-36],[0,-26],[23,-16],[-15,10],[15,10],[-15,36],[15,36]],
  [-36,-12,12,36].flatMap(y=>[[-14,y],[14,y]]),
  [-27,0,27].flatMap(y=>[[-26,y],[0,y],[26,y]])];
 const colors=[[],[],[jade,blue],[blue,scarlet,jade],[blue,jade,jade,blue],[blue,blue,scarlet,blue,blue],[jade,jade,scarlet,scarlet,scarlet,scarlet],[jade,jade,jade,scarlet,scarlet,scarlet,scarlet],Array(8).fill(blue),[jade,jade,jade,scarlet,scarlet,scarlet,blue,blue,blue]];
 const r=[0,0,19,14.5,17.3,14.4,13,11.5,11,11.8][n];
 return layouts[n].map(([x,y],i)=>{
   const c=red?scarlet:colors[n][i];
   return at(x,y,dot(0,0,14,c)+dot(0,0,9,pearl)+dot(0,0,6.6,c)+dot(0,0,2.5,pearl)+line('M-10 -4 Q-7 -11 0 -11',pearl,1.2,'opacity=".65"'),r/14)
 }).join('');
}
function bamboo(c){
 return rect(-7.5,-16,15,32,4,c)+rect(-9,-13,18,5,2,c)+rect(-9,8,18,5,2,c)
  +line('M-6 -7 H6 M-6 7 H6',pearl,1.7)+line('M-3 -4 V4 M-3 -13 V-10 M-3 10 V13',pearl,1.6,'opacity=".63"');
}
const stemRows=[[],[],[1,1],[1,2],[2,2],[2,1,2],[3,3],[1,3,3],[],[3,3,3]];
function sou(n,red){
 if(n===1)return bird();
 if(n===8)return [-1,1].map(sign=>group('transform="scale('+sign+' 1)"',[-1,1].map(row=>at(11,23*row,bamboo(blue),1.16,row*-25)+at(29,23*row,bamboo(green),1.16,row*25)).join(''))).join('');
 const rows=stemRows[n];
 return rows.map((qty,y)=>rep(qty,x=>{
   const color=red?scarlet:(n===5&&y===1)||(n===7&&!y)||(n===3&&!y)?scarlet:(y===1&&n===9 || n===6 && y===0)?blue:jade;
   return at((x-(qty-1)/2)*(qty===3?26:36),(y-(rows.length-1)/2)*(rows.length===3?33:47),bamboo(color),rows.length===3?.92:1.24);
 })).join('');
}
function bird(){
 // Folded peafowl, a vermilion crown and three graduated eyes in the train.
 return line('M7 14 L5 32 L-2 35 M14 16 L16 30 L23 30 M-30 36 Q-6 29 29 35',gold,3)
 +[[-3,0,38],[-2,-4,20],[4,-6,4]].map(([x,y,a],i)=>at(x,y,
   path('M0 0 Q-18 13 -12 45 Q-9 55 0 56 Q14 53 11 37 Q10 13 0 0',i===1?jade:green,'stroke="'+pearl+'" stroke-width="1.4"')+
   path('M0 5 Q-5 14 0 34 Q5 17 0 5',leaf)+oval(0,41,7,10,gold)+oval(0,40,5,7,blue)+dot(0,38,2.7,pearl),.92,a)).join('')
 +path('M-18 7 Q-17 -12 7 -15 C13 -19 2 -28 7 -36 C12 -44 26 -38 25 -31 Q25 -27 18 -25 Q14 -19 22 -8 Q33 13 13 21 Q-3 24 -18 7',blue)
 +path('M22 -35 L36 -31 L23 -28',gold)+dot(18,-33,3.3,pearl)+dot(18.4,-33.4,2,deep)
 +line('M12 -37 L6 -45 M14 -38 L14 -47 M17 -37 L22 -45',wine,1.9)+[6,14,22].map(x=>dot(x,x===14?-48:-45,3,scarlet)).join('')
 +path('M14 -23 Q12 -12 19 -7 Q28 6 14 13 Q17 1 2 -5 L6 -13',jade)
 +path('M-32 17 Q-22 -13 1 -10 Q18 -7 10 4 Q4 15 -32 17',jade,'stroke="'+pearl+'" stroke-width="2.1"')
 +line('M-22 10 Q-10 -4 4 -4 M-13 10 Q-3 3 5 2',wheat,2.8);
}
// Hand-drawn brush paths, including the four winds, without font dependencies.
const ranks=[
 'M-37 -2 Q-8 -3 23 -6 L34 -9 L41 -1 L28 2 Q-3 0 -31 7 Z',
 'M-26 -18 L17 -22 L28 -18 L24 -13 L-22 -10 Z M-37 13 L25 9 L33 7 L41 14 L31 19 Q-8 17 -31 23 Z',
 'M-30 -25 L19 -29 L30 -24 L22 -20 L-25 -16 Z M-22 -6 L16 -10 L24 -4 L16 -1 L-17 3 Z M-37 16 L25 12 L31 10 L41 18 L33 22 Q1 20 -31 26 Z',
];
const digits=[
 '', '', '',
 'M-32 -24 L-30 21 M-32 -23 L30 -26 L29 20 M-29 17 L28 16 M-10 -22 Q-9 -4 -22 5 M8 -23 V0 Q10 4 22 0',
 'M-27 -24 H28 M-4 -24 L-14 20 M-24 -4 H19 L16 20 M-33 22 H32',
 'M-4 -30 L4 -20 M-33 -10 L33 -12 M-12 1 Q-17 13 -30 23 M9 0 Q24 12 29 22',
 'M-34 -3 L32 -15 M-10 -27 L-10 12 Q-10 26 16 21 Q28 20 28 6',
 'M-13 -13 Q-15 6 -34 22 M4 -25 Q11 9 34 22',
 'M-30 -8 L16 -16 L11 13 Q12 25 28 20 L33 9 M-6 -29 Q-6 14 -32 25',
];
const wan='M-34 -23 L34 -24 M-15 -31 V-17 M15 -31 V-17 M-22 -11 L-22 7 M-22 -12 L22 -13 V6 H-22 M-20 -3 L22 -4 M0 -11 V21 M-31 31 V14 L31 13 V31 L22 29 M-15 24 L13 21 M12 19 L16 25';
function man(n,red){
 const c=red?scarlet:ink;
 return group('transform="translate(0 -28) scale(.98 .76)"',n<=3?path(ranks[n-1],c):line(digits[n-1],c,8))
 +group('transform="translate(0 24) scale(1.04 .9)"',line(wan,scarlet,5.8));
}
const winds=[
 'M-33 -27 L32 -29 M-24 -17 L-24 10 M-24 -17 L24 -18 V8 L-24 9 M-23 -4 H24 M0 -41 V41 M-4 10 Q-16 27 -36 33 M4 10 Q16 23 35 30',
 'M-32 -28 H31 M0 -40 V-15 M-29 39 V-14 L30 -15 V38 L18 35 M-12 -9 L-7 -1 M12 -9 L7 -1 M-17 5 H17 M-17 19 H17 M0 6 V34',
 'M-33 -32 H33 M-29 32 V-11 H30 V32 M-9 -30 Q-6 5 -21 11 M8 -30 V4 Q10 10 22 6 M-27 30 L30 29',
 'M-35 -10 L-11 -11 M-10 -35 L-10 36 M-34 22 L-11 11 M11 -35 V20 Q11 36 30 29 L35 15 M11 -4 Q24 -12 33 -25',
 '',
 'M-26 -33 H-4 Q-10 -15 -34 -9 M-32 -26 L-26 -21 M3 -37 Q13 -19 34 -12 M20 -35 L12 -28 M30 -28 L22 -20 M-29 -6 H-9 V6 H-26 L-28 19 H-9 L-13 36 L-23 35 M4 4 Q10 0 10 -8 H22 V0 L31 0 M3 11 L25 10 Q22 28 0 38 M7 15 Q17 30 33 36',
 'M-30 -22 L-30 17 M-30 -21 L30 -22 L29 15 L-29 16 M0 -40 V41'];
function honor(n){
 if(n===4)return rect(-30,-40,60,80,3,'none',blue,6)+rect(-22,-32,44,64,2,'none',blue,2.8)+turn(2,()=>path('M-29 -37 H-10 L-29 -19 Z',blue)+path('M26 -38 H14 L26 -25 Z',blue));
 const c=n===5?jade:n===6?scarlet:ink;
 return line(winds[n],c,n===5?6.1:n===6?9.5:7.6);
}
function leafPair(c=jade){
 return path('M0 0 Q-19 -21 -34 -10 Q-24 2 0 0 M0 0 Q14 -26 33 -22 Q28 -6 0 0',c);
}
function plant(n){
 const branch=line('M-21 35 Q7 13 8 -32',green,3.7)+line('M-8 19 Q-4 -4 -20 -16 M1 4 Q16 -12 27 -7',green,2.8);
 if(n===0){
  // A fork-tailed swallow above willow buds, distinct from the plum blossom.
  return dot(21,-23,15,'#df6452')+
    path('M-13 -6 Q-3 -12 11 -4 L29 -11 L21 -2 L35 2 Q18 4 9 3 Q3 3 -5 8 L-12 9 Q-24 11 -28 4 L-39 1 L-28 -2 Q-23 -11 -13 -6',deep)
    +path('M-14 -3 Q-5 -22 -22 -37 Q1 -32 7 -19 L9 -5 M-9 4 Q-4 20 26 23 Q9 10 10 -4',blue)
    +path('M-28 4 Q-17 9 -3 1 Q-14 14 -28 4',pearl)+dot(-22,-3,2.1,wheat)
    +line('M-30 34 Q3 33 32 17 M-12 31 Q-24 26 -28 18',green,2.6)
    +path('M-18 29 Q-32 29 -37 15 Q-20 17 -18 29 M-12 31 Q-14 19 2 16 Q-2 27 -12 31 M5 28 Q13 37 35 28 Q17 24 5 28',jade);
 }
 if(n===4){
  const c=scarlet;
  return branch+at(-15,28,leafPair(),.67,15)+at(7,-27,flower(19,c,wheat))+
    at(-18,-9,flower(15,c,gold),1,-28)+at(24,1,flower(13,c,wheat),1,20)+dot(-25,-23,5,c);
 }
 if(n===1){
  return oval(-10,27,28,9,jade)+oval(20,19,16,7,green)+line('M-5 24 L3 -7',green,4)
   +rep(7,i=>at(3,4,path('M0 -2 Q-15 -18 0 -39 Q15 -18 0 -2',i%2?'#b71b3d':'#eb6070','stroke="'+pearl+'" stroke-width="1.7"'),1-Math.abs(i-3)*.025,(i-3)*25))+oval(3,2,12,5,gold)
 }
 if(n===2)return line('M-12 33 L4 4 M1 6 L-26 10 M0 6 L33 20',wine,3.6)+at(1,9,
   path('M0 0 L-28 9 L-22 1 L-39 -10 L-24 -11 L-29 -30 L-14 -24 L-14 -36 L-6 -29 L1 -48 L9 -27 L18 -33 L17 -18 L32 -25 L25 -9 L39 -10 L25 2 L29 9 Z',scarlet)+
  line('M-5 8 L1 -34 M-4 5 L-23 -18 M-2 4 L21 -12',wheat,2.4),.9,13);
 if(n===3)return line('M-29 32 L23 -35 M-3 0 L-21 -12 M2 -6 L24 0',green,4)
  +[[-21,-17],[15,-25],[24,7],[-9,11]].map(([x,y],i)=>at(x,y,flower(i===1?18:13,blue,wheat))).join('')
  +at(-21,26,leafPair(),.65,-5);
 if(n===5)return path('M-20 35 Q-33 12 -24 -20 Q-27 15 -9 25 Q-2 -3 34 -23 Q6 9 -1 34 Q18 10 39 12 Q10 21 1 37 Z',jade)
  +line('M-9 28 Q-5 -12 -16 -19',green,3)
  +at(-12,-17,turn(5,()=>path('M0 0 Q-10 -24 0 -24 Q12 -18 0 0','#8050a0'))+dot(0,0,6,gold));
 if(n===6)return line('M0 36 Q-8 16 3 -8',green,4)+at(-3,25,leafPair(),1,12)
   +at(1,-13,turn(14,()=>oval(0,-16,5,15,'#cf6519'))+turn(10,()=>oval(0,-11,4,10,'#ffb533'))+dot(0,0,9,wine)+dot(0,0,5,wheat));
 return at(-8,1,rep(3,i=>at(0,28-i*28,bamboo(jade),.81)),1,15)
   +at(-7,-8,leafPair(green),1.05,12)+at(1,-22,leafPair(leaf),.87,-11)+at(-11,24,leafPair(jade),.95,10);
}
function animal(n){
 if(n===0)return path('M-31 -1 L-29 -34 L-9 -20 Q0 -23 9 -20 L29 -34 L31 -1 C44 41 -44 41 -31 -1',ink)
  +path('M-26 -26 L-24 -12 L-16 -16 M26 -26 L24 -12 L16 -16',scarlet)
  +oval(-14,-1,7,5,wheat)+oval(14,-1,7,5,wheat)+oval(-13,-1,2,4,ink)+oval(13,-1,2,4,ink)
  +path('M0 12 Q-10 3 -14 12 Q-20 24 0 20 Q20 24 14 12 Q10 3 0 12',pearl)+dot(0,10,4,scarlet)
  +line('M-17 9 L-38 4 M-16 14 L-37 16 M17 9 L38 4 M16 14 L37 16',gold,3);
 if(n===1)return line('M-18 8 C-57 32 15 47 19 24',scarlet,4)+oval(-6,4,26,21,blue)
  +dot(2,-15,15,ink)+dot(2,-15,9,'#cf8081')+dot(20,-19,13,ink)+dot(20,-19,7,'#cf8081')
  +path('M-5 -3 Q14 -28 33 6 L24 14 L-6 17',blue)
  +dot(18,0,4,pearl)+dot(19,0,2.3,ink)+dot(33,6,4,wine)+line('M-10 19 L-4 24 M9 14 L16 20',wine,4);
 if(n===2)return line('M-6 11 L-8 30 L-18 34 M7 12 L10 30 L0 35',gold,4)+
  path('M2 12 Q24 -52 36 -7 Q23 -22 21 10 Q35 -18 40 8 Q32 3 24 17 Z',green)+
  oval(0,7,22,16,jade)+path('M-28 -14 L-39 -10 L-23 -4',gold)
  +dot(-15,-19,14,scarlet)+dot(-24,-30,6,scarlet)+dot(-15,-34,6,scarlet)+dot(-7,-30,5,scarlet)
  +path('M-28 -12 Q-23 -34 -6 -21 Q-1 -2 6 3 L-14 15 L-24 6',gold)
  +dot(-18,-16,4,pearl)+dot(-18,-16,2.6,ink)+oval(5,6,15,9,blue)+line('M-4 8 L11 4',pearl,2.4);
 return line('M-23 -20 Q-39 -28 -33 -39 M-18 -23 Q-26 -40 -17 -43',ink,2.8)+
  rep(9,i=>{
   const a=(i-4)*.59,x=17*Math.sin(a),y=8*i-25;
   return at(x,y,line('M-14 -6 L-11 0 L11 0 L14 -6',wine,2.8)+oval(0,0,8,5,i===0?scarlet:ink)+dot(-2,-1,1.5,gold),1,-42*Math.cos(a));
  });
}
function coin(r,c=gold){
 return dot(0,0,r,c,wine,2)+dot(0,0,r*.76,'none',wheat,1.8)+rect(-r/4,-r/4,r/2,r/2,.8,wine,wheat,1.7);
}
function special(t){
 if(t<42)return plant(t-34);
 if(t<46)return animal(t-42);
 if(t===46)return turn(8,()=>path('M0 -38 Q14 -21 0 -4 Q-14 -21 0 -38','#683389'))+turn(8,()=>dot(0,-23,3.6,wheat))+dot(0,0,12,scarlet,pearl,3)+dot(0,0,5,gold);
 if(t===47)return turn(7,()=>path('M0 -37 Q16 -26 0 -7 Q-16 -26 0 -37',jade))+flower(23,scarlet,wheat);
 if(t===48)return at(0,-3,coin(30))+at(0,-4,group('transform="rotate(45)"',rect(-12,-12,24,24,1,wine,wheat,2)))+
  line('M-5 29 V37 M0 28 V39 M5 29 V36',scarlet,3);
 return [[-15,-12],[-2,-23],[13,-14],[24,-6]].map(([x,y])=>at(x,y,coin(13))).join('')+
  path('M-32 -1 Q-32 24 0 26 Q32 24 32 -1',scarlet)+rect(-37,-7,74,10,5,gold,wine,2)+rect(-22,24,44,8,3,wine)+at(0,10,flower(9,wheat,scarlet));
}
function face(id){
 const red=id>=50;
 const t=red?4+9*(id-50):id;
 const n=t%9+1;
 const m=t<9?man(n,red):t<18?pin(n,red):t<27?sou(n,red):t<34?honor(t-27):special(t);
 if(t>=34)return at(48,49,m,.91);
 if(t>=9&&t<27)return group('transform="translate(48 77) scale(.92 .83)"',m);
 return at(48,64,m,1.01);
}
// The optional close-up displays one original cell at native device scale.
export function detailSvg(index){
 if(!Number.isInteger(index) || index<0 || index>=53)throw Error("Unknown carving");
 return svg(96,128,face(index));
}
// Gilt inlay on the concealed backs, identical for every seat and face.
const backs=[
 ['#053f39','#087563','#67b691','#ffd789'],
 ['#11294b','#255792','#789cc1','#ffe5a3'],
 ['#6c171f','#ac3640','#e17864','#ffdf91'],
];
function back(i){
 const [dark,mid,high,metal]=backs[i];
 const bg='enamel'+i,leafM='M0 -23 Q10 -15 0 -4 Q-10 -15 0 -23';
 const stamp=[
   turn(8,()=>path(leafM,metal)+path('M0 -19 Q4 -14 0 -9 Q-4 -14 0 -19',mid))+dot(0,0,6,metal,dark,1.4)+dot(0,0,2.5,dark),
   turn(4,()=>path('M0 -25 L6 -10 L16 -15 L9 -4 L0 -1 L-8 -6 Z',metal))+at(0,0,rect(-8,-8,16,16,1,mid,metal,2),1,45)+dot(0,0,3,metal),
   turn(4,()=>at(0,-10,rect(-10,-10,20,20,4,'none',metal,3),1,45))+dot(0,0,6,dark,metal,2)+dot(0,0,3,metal)
 ][i];
 const corner=path('M9 29 V10 H28 Q25 15 18 15 V20 H14 Q14 26 9 29',metal)+dot(21,22,2.3,metal);
 return rect(0,0,96,128,10,dark)+rect(2,2,92,122,9,'url(#'+bg+')',high,2)
  +rect(7,7,82,112,5,'none',metal,2.6)+rect(11,11,74,104,3,'none',high,1.3)
  +rep(4,j=>group('transform="translate('+(j%2?96:0)+' '+(j>1?128:0)+') scale('+(j%2?-1:1)+' '+(j>1?-1:1)+')"',corner))
  +at(48,64,turn(2,()=>line('M-27 -23 L0 -38 L27 -23',metal,1.8)+path('M0 -48 L6 -42 L0 -36 L-6 -42Z',metal)+dot(0,-42,2,mid))
    +dot(0,0,31,dark,metal,2.1)+dot(0,0,26,mid,high,1.4)+stamp);
}
const backsDefs=backs.map(([dark,mid,high],i)=>'<linearGradient id="enamel'+i+'" x1="0" y1="0" x2="1" y2="1"><stop stop-color="'+high+'"/><stop offset=".25" stop-color="'+mid+'"/><stop offset=".76" stop-color="'+mid+'"/><stop offset="1" stop-color="'+dark+'"/></linearGradient>').join('');
// Leave a transparent guard band around the last three cells as well as
// the faces. Adjacent glyphs must not sample enamel when scaled down.
export const faces=()=>svg(8*96,7*128,rep(56,id=>at(id%8*96,Math.floor(id/8)*128,
 id<53?face(id):group('transform="translate(4.8 6.4) scale(.9)"',back(id-53)))),backsDefs);
// Corners of the table cloth: the print has negative space at centre for the
// north rack, discards and the dealer marker. Draw once, mirror at runtime.
function leafSpray(x,y,rotation,s=1) {
 const shape=path('M0 0 Q16 -16 50 -11 Q31 -2 0 0 M-3 0 Q14 -22 35 -26 Q22 -4 -3 0 M8 3 Q30 1 55 19 Q29 18 8 3 M0 0 Q10 1 28 28 Q10 19 0 0',wheat);
 return at(x,y,shape,s,rotation);
}
export const cornerArt=()=>svg(310,198,
  line('M9 166 V30 Q9 10 29 10 H302 M13 107 V35 Q13 14 35 14 H226',gold,1.5)
  +path('M9 19 V9 H20 Q8 11 9 19',wheat)
  +line('M14 67 H22 V44 H36 V22 H74 M13 60 H30 V32 H51 V14 M29 15 V28 H14',wheat,2.4)
  +path('M93 10 L109 6 L125 10 L109 14 Z M10 101 L6 86 L10 71 L14 86 Z',gold)
  +rep(5,i=>dot(140+i*10,10,2-i*.26,wheat))
  +group('opacity=".52"',line('M27 39 Q79 37 135 84 Q173 114 239 103 M47 38 Q73 20 121 35 M86 53 Q70 66 73 114 M100 61 Q151 61 188 37 M24 95 Q52 123 53 184',wheat,2.5)+
  leafSpray(116,34,5,1.4)+leafSpray(186,38,-9,1.32)+leafSpray(228,103,8,1.16)+leafSpray(147,91,32,1.55)+
  leafSpray(76,98,54,1.4)+leafSpray(30,105,81,1.14)+leafSpray(44,127,70,1.02)+leafSpray(107,70,34,.97))
);
export const medallion=()=>svg(248,248,at(124,124,
 dot(0,0,121,'none',wheat,1.4)+dot(0,0,113,'none',wheat,2.5)+dot(0,0,89,'none',wheat,1.5)
 +turn(32,()=>path('M0 -110 L6 -101 L0 -91 L-6 -101 Z',wheat)+dot(0,-101,2.5,green))
 +turn(8,()=>path('M0 -82 Q48 -51 0 -20 Q-48 -51 0 -82',wheat)+path('M0 -73 Q24 -51 0 -31 Q-24 -51 0 -73',green))
 +dot(0,0,18,wheat)+dot(0,0,11,green)+dot(0,0,7,wheat)
));
export const cloth=()=>{
 let state=838692;
 const rnd=()=>((state=Math.imul(state,1664525)+1013904223)>>>0)/4294967296;
 return svg(128,128,rep(2,index=>group('opacity=".68"',path(rep(1450,()=> 'M'+Math.floor(rnd()*128)+' '+Math.floor(rnd()*128)+'l2 -1v1l-2 1Z'),index?'#fafffc':'#000909'))));
};
