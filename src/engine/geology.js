// Elevation in FMG units above local sea level. Geology is a procedural
// approximation: coherent folds, older uplands and subsiding foreland basins.
const sat3 = x => Math.max(0, Math.min(1, x));
function ease3(x) { x = sat3(x); return x*x*(3-2*x); }
function bell3(x) { return Math.exp(-x*x); }
function districts(land) {
  const c=grid.cells, seen=new Uint8Array(c.i.length), groups=[];
  for(const start of land) {
    if(seen[start]) continue;
    const group=[start]; seen[start]=1;
    for(const i of group) for(const j of c.c[i]) if(!seen[j] && c.h[j]>=20) {
      seen[j]=1; group.push(j);
    }
    groups.push(group);
  }
  return groups.sort((a,b)=>b.length-a.length);
}
// The principal axes are computed independently on each land mass.
// The active margin bends with a long wavelength warp. Secondary folds
// diverge from it. The opposite block is rounded and much more eroded.
function buildProvinces(cfg, land, noise, pix, oceanDist, scale, fields) {
  const {cells:c,points:p,spacing}=grid, groups=districts(land);
  const height=new Float32Array(c.h.length);
  const old=cfg.age/100, coast=cfg.margin/100, folds=cfg.branches/100;
  for(let rank=0;rank<groups.length;rank++){
    const group=groups[rank], n=group.length, rand=seededRandom(cfg.seed+'-crust-'+rank);
    let cx=0,cy=0,xx=0,yy=0,xy=0;
    for(const i of group) { cx+=p[i][0];cy+=p[i][1]; }
    cx/=n; cy/=n;
    for(const i of group) {
      const x=p[i][0]-cx,y=p[i][1]-cy;
      xx+=x*x;yy+=y*y;xy+=x*y;
    }
    const axis=Math.atan2(2*xy,xx-yy)*0.5+(rand()-.5)*.85;
    const ux=Math.cos(axis),uy=Math.sin(axis),side=rand()<.5?-1:1;
    const R=Math.max(26,Math.sqrt(n/Math.PI)*spacing);
    const L=Math.max(28,Math.sqrt((xx*ux*ux+yy*uy*uy+2*xy*ux*uy)/n)*1.95);
    const B=Math.max(22,Math.sqrt((xx*uy*uy+yy*ux*ux-2*xy*ux*uy)/n)*1.92);
    const phase=rand()*6.28, shift=.19+rand()*.23+coast*.23;
    const rate=.82+rand()*.34, buoyancy=.38+.62*ease3(R/145);
    const polarity=rand()<.5?-1:1, bend=.13+rand()*.14;
    for(const i of group) {
      const [x,y]=p[i], u=(x-cx)*ux+(y-cy)*uy,v=side*((x-cx)*uy-(y-cy)*ux);
      const a=u/L, b=v/B, d=oceanDist[pix[i]]*scale;
      const regional=noise(x/226+11,y/226+3), local=noise(y/83+9,x/83+4);
      const main=shift + bend*Math.sin(3.5*a+phase) + .09*Math.sin(a*6-phase)
          + .12*noise(u/130,v/142)+.047*noise(v/47,u/51)+.02*noise(x/19,y/20);
      const D=(b-main)*B, W=Math.max(12,Math.min(71,B*.21))*(.81+.33*local+.2*old);
      const t=D/W, spine=bell3(t*(D>0?1.13:.68));
      const arc=ease3((1.34-Math.abs(a+.1*polarity))*(1.55+cfg.continuity*.027));
      const segments=.5+.5*noise(u/100+6,phase);
      const thrust=arc*(.38+.62*ease3(segments*1.9+cfg.continuity*.009-.5));
      const fork=t+1.4+.85*Math.sin(a*4+phase)+.4*local;
      const subsidiary=bell3(fork*1.6)*(.5+.5*noise(u/87+9,2))
        +.65*bell3((t-1.32+.52*Math.sin(6*a))*1.7);
      const wrinkles=1-Math.abs(noise((u+v*.35)/27+4,D/14+1));
      const crags=.59+.25*local+.42*wrinkles+.17*noise(x/22,y/22);
      const uplift=(42*spine+31*folds*subsidiary)*thrust*rate*crags
        * (cfg.plates/55)**.76*(1.23-.69*old);
      const highTable=ease3((b-main+.19)*3)*ease3((1.19-Math.abs(a-.19))*2.4)
        *cfg.plateau*.29*(.97+.19*regional);
      const shield=bell3((b+.82-.26*Math.sin(a*3+phase))/.42)
        *(.65+.35*Math.sin(4*a+phase))*(14+8*regional+4*local);
      const floor=9+3.8*polarity*a+4.4*regional+2.5*local+Math.min(2.2,d*.05);
      const rugged=1.7*noise(x/31+23,y/31)+.9*noise(y/15,x/15);
      let h=Math.max(2.5,floor)+buoyancy*(uplift+highTable+shield)+rugged*(.58+spine);
      const rim=1-Math.exp(-d/(10+8*(1-coast)));
      h*=.27+.73*rim+.46*coast*(1-rim)*spine;
      height[i]=Math.max(0,h*cfg.amplitude/100);
    }
    if(n>=110 && cfg.basin>0) gradeBasin(group,height,pix,oceanDist,scale,cfg,noise);
  }
  for(const i of land) c.h[i]=minmax(20+Math.round(height[i]),20,97);
}
// Shortest paths traverse land only. A source in the interior seeks a low
// sill on the ocean, not just the closest shoreline. Lateral tributaries
// grade into its valley. Routing is recalculated afterwards from elevation.
function gradeBasin(group,z,pix,sea,scale,cfg,noise) {
  const {cells:c,points:p,spacing}=grid;
  const R=Math.sqrt(group.length/Math.PI)*spacing;
  let root=group[0], high=-Infinity;
  for(const i of group){
    const [x,y]=p[i],score=Math.min(1.4,sea[pix[i]]*scale/R*2.4)+noise(x/139+13,y/139)*.27
      -.022*Math.abs(z[i]-16);
    if(score>high){root=i;high=score;}
  }
  const heap=[], dist=new Map(), prev=new Map();
  function push(i,cost,parent){
    if((dist.get(i)??Infinity)<=cost) return;
    dist.set(i,cost); prev.set(i,parent);
    let k=heap.length;
    while(k && heap[(k-1)>>1][0]>cost){heap[k]=heap[(k-1)>>1]; k=(k-1)>>1;}
    heap[k]=[cost,i];
  }
  function pop(){
    const item=heap[0], last=heap.pop();
    if(heap.length){
      let k=0;
      while(2*k+1<heap.length){
        let j=2*k+1;
        if(j+1<heap.length && heap[j+1][0]<heap[j][0]) j++;
        if(heap[j][0]>=last[0])break;
        heap[k]=heap[j]; k=j;
      }
      heap[k]=last;
    }
    return item;
  }
  push(root,0,-1);
  let out=-1,best=Infinity;
  while(heap.length){
    const [d,i]=pop();if(d!==dist.get(i))continue;
    const [x,y]=p[i];
    const ds=Math.hypot(x-p[root][0],y-p[root][1]);
    if(sea[pix[i]]*scale<spacing*1.65 && c.c[i].some(j=>c.h[j]<20)){
      const score=d/R+2.35*Math.abs(ds/R-.98)+z[i]*.061;
      if(score<best){best=score;out=i;}
    }
    for(const j of c.c[i]) if(c.h[j]>=20){
      const length=Math.hypot(p[j][0]-x,p[j][1]-y);
      push(j,d+length*(1+(.062*z[j])**2+.45*bell3(sea[pix[j]]*scale/(R*.15))),i);
    }
  }
  if(out<0)return;
  const path=[];
  for(let k=out;k!==-1;k=prev.get(k))path.push(k);
  if(path.length<4)return;
  dist.clear();prev.clear();
  const bed=new Map(), strength=cfg.basin/100;
  for(let k=0;k<path.length;k++){
    const i=path[k];push(i,0,-1);
    bed.set(i,1.1+6.6*(k/path.length)**.81);
  }
  const radius=R*(.2+.58*strength);
  while(heap.length){
    const [d,i]=pop();if(d!==dist.get(i)||d>radius)continue;
    const [x,y]=p[i],floor=bed.get(i);
    const q=d/radius;
    const weight=ease3((1-q)*1.68)*Math.min(1,strength*1.48)*ease3((43-z[i])/18+.38);
    const target=floor+6*q+7*q*q+q*(2.5*noise(x/89,y/82)+noise(x/24,y/24));
    z[i]=lerp(z[i],target,weight);
    for(const j of c.c[i])if(c.h[j]>=20){
      const cost=d+Math.hypot(p[j][0]-x,p[j][1]-y)*(1+.00083*z[j]*z[j]);
      if(cost<(dist.get(j)??Infinity)){push(j,cost,i);bed.set(j,floor);}
    }
  }
}
