import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const source=["sample","field"].map(n=>readFileSync(new URL("../src/circulation/"+n+".js",import.meta.url),"utf8")).join("\n");
const {connectedSea,solveFlow,traceFlow,sampleFlow,splitCurrent,sourceLatitude}=new Function(source+"\nreturn {connectedSea,solveFlow,traceFlow,sampleFlow,splitCurrent,sourceLatitude};")();

// Only four-way connections count. A single open pixel joins a strait to the sea.
const edge=new Uint8Array(15*15).fill(1);
for(let i=0;i<8;i++)edge[i*15+7]=0;
edge[8*15+8]=0;
assert.equal(connectedSea(edge,15,15)[8*15+8],0);
edge[8*15+7]=0;
assert.equal(connectedSea(edge,15,15)[8*15+8],1);

const w=240,h=162,mask=new Uint8Array(w*h),meters=new Float32Array(w*h);
const base={w,h,mask,meters,lat:5,season:0,monsoon:60,current:0,turn:0,terrain:85};
const blue=solveFlow(base);
assert(sampleFlow(blue,120,5,true).u>0,"westerlies");
assert(sampleFlow(blue,120,74,true).u<0,"trades");
assert(sampleFlow(blue,120,155,true).u>0,"southern westerlies");
assert.equal(sampleFlow(blue,-1,10,true),null);
const turned=solveFlow({...base,turn:90});
const a=sampleFlow(blue,100,90,true),b=sampleFlow(turned,100,90,true);
assert(Math.hypot(a.u-b.v,a.v+b.u)<1e-5);

for(let y=18;y<130;y++)for(let x=65;x<150;x++){
  if(x>85&&x<110&&y>48&&y<80)continue;
  const i=y*w+x;
  mask[i]=1;meters[i]=500+4200*Math.exp(-(((x-124)/6)**2));
}
for(let y=70;y<112;y++)mask[y*w+186]=1;
const before=[mask.slice(),meters.slice()];
const f=solveFlow(base),ocean=traceFlow(f,false,150),wind=traceFlow(f,true,150);
assert.deepEqual([mask,meters],before);
assert.equal(f.sea[60*w+100],0);
assert.equal(sampleFlow(f,100,60,false),null,"no flow in a lake");
assert.equal(sampleFlow(f,140,60,false),null,"no flow over land");
assert(sampleFlow(f,100,60,true)&&sampleFlow(f,140,60,true));
for(const field of [f.wx,f.wy,f.ux,f.uy,f.heat])assert(field.every(Number.isFinite));
assert(ocean.length>10&&wind.length>10);
assert(ocean.some(p=>p.heat>1)&&ocean.some(p=>p.heat< -1));
for(const {points} of ocean)for(const [x,y] of points)assert.equal(f.sea[Math.floor(y)*w+Math.floor(x)],1);
assert.deepEqual(ocean,traceFlow(solveFlow(base),false,150),"repeatable traces");
assert.notDeepEqual(solveFlow({...base,terrain:0}).wx,f.wx);
const july=solveFlow({...base,season:1}),january=solveFlow({...base,season:-1});
assert.notDeepEqual(july.wx,january.wx);
assert.notDeepEqual(july.uy,january.uy);
assert.notDeepEqual(july.heat,january.heat);
assert.notDeepEqual(july.wy,solveFlow({...base,season:1,monsoon:0}).wy);
assert(traceFlow(f,true,40).length<traceFlow(f,true,200).length);
mask.fill(1);
const dry=solveFlow(base);
assert.deepEqual(traceFlow(dry,false,100),[]);
assert(traceFlow(dry,true,100).length>0);
console.log("Connected water, wind belts, current paths, season, terrain and determinism OK.");

// Controlled regional charts. Angles use north-positive latitude and y south.
function chart(sign,rectangles=[],extra={}){
  const w=196,h=128,lat=30*sign;
  const mask=new Uint8Array(w*h),meters=new Float32Array(w*h);
  for(let y=0;y<h;y++){
    const phi=sign*(lat+42-84*(y+.5)/h);
    if(phi<10||phi>50)continue;
    for(const [x0,x1] of rectangles)for(let x=x0;x<=x1;x++){
      mask[y*w+x]=1;meters[y*w+x]=100+5000*Math.abs(Math.sin(.23*x+.7*y));
    }
  }
  return solveFlow({...base,w,h,lat,mask,meters,...extra});
}
const rowAt=(f,phi)=>Math.floor((f.lat+42-phi)*f.ny/84);
const phiAt=(f,y)=>f.lat+42-84*y/f.h;
function convergence(f){
  assert(f.convergence.coarse.residual<5e-5,"coarse residual");
  assert(f.convergence.fine.residual<1e-5,"fine residual");
}
function noInversions(f,density){
  convergence(f);
  let warm=0,cold=0;
  for(let i=0;i<f.wet.length;i++){
    const x=i%f.nx,y=Math.floor(i/f.nx);
    if(!f.wet[i])continue;
    const speed=Math.hypot(f.ux[i],f.uy[i]);
    const poleward=-f.uy[i]*Math.sign(f.lat+42-84*(y+.5)/f.ny);
    if(poleward<-.25*speed)assert(f.heat[i]<=1,"equatorward warm grid cell");
    if(poleward>.25*speed)assert(f.heat[i]>=-1,"poleward cold grid cell");
    if((x&&!f.wet[i-1])||(x<f.nx-1&&!f.wet[i+1]))assert.equal(f.ux[i],0,"cross-shore velocity");
    if((y&&!f.wet[i-f.nx])||(y<f.ny-1&&!f.wet[i+f.nx]))assert.equal(f.uy[i],0,"cross-shore velocity");
  }
  const paths=traceFlow(f,false,density);
  let joints=0;
  for(const [k,{points,kind,heat}] of paths.entries()){
    assert.equal(kind,heat>1?"warm":heat< -1?"cold":"neutral");
    if(k&&paths[k-1].points.at(-1)===points[0]){
      assert.notEqual(paths[k-1].kind,kind);
      joints++;
    }
    const direction=kind==="warm"?1:kind==="cold"?-1:0;
    const dist=p=>Math.abs(phiAt(f,p[1]));
    if(direction){
      if(direction===1)warm++;else cold++;
      assert(direction*(dist(points.at(-1))-dist(points[0]))>0,"wrong net direction");
    }
    for(let i=1;i<points.length;i++){
      const p=points[i-1],q=points[i];
      if(direction)assert(direction*(dist(q)-dist(p))>0,"inverted tangent within coloured segment");
      assert(f.sea[Math.floor(q[1])*f.w+Math.floor(q[0])]);
    }
  }
  assert(warm&&cold&&joints,"exercise warm and cold split segments with shared vertices");
}

for(const sign of [1,-1]){
  const sea=chart(sign);
  convergence(sea);
  let belts=0;
  for(let y=0;y<sea.ny;y++){
    const phi=sign*(sea.lat+42-84*(y+.5)/sea.ny);
    const direction=phi>=30&&phi<=55?1:phi>=5&&phi<=25?-1:phi>=68?-1:0;
    if(!direction)continue;
    belts++;
    for(let x=0;x<sea.nx;x++){
      const i=x+y*sea.nx;
      assert(direction*sea.ux[i]>.1,"zonal direction including both open edges");
      assert(Math.abs(sea.uy[i])<1e-6,"no frame-parallel return current");
      assert(Math.abs(sea.heat[i])<=1,"undisturbed zonal transport is neutral");
    }
  }
  assert(belts>60);
  const continent=chart(sign,[[66,129]]);
  noInversions(continent,100);
  const flat=chart(sign,[[66,129]],{terrain:0});
  assert.notDeepEqual(continent.wx,flat.wx);
  assert.deepEqual(continent.ux,flat.ux,"mountains must not pollute the ocean curl");
  assert.deepEqual(continent.uy,flat.uy);
  let peakEast=0,peakWest=0,wholeEast=0,wholeWest=0;
  for(let y=0;y<continent.ny;y++){
    if(continent.wet[y*continent.nx+66])continue;
    for(let offset=0;offset<6;offset++){
      const l=y*continent.nx+65-offset,r=y*continent.nx+130+offset;
      wholeWest=Math.max(wholeWest,Math.hypot(continent.ux[l],continent.uy[l]));
      wholeEast=Math.max(wholeEast,Math.hypot(continent.ux[r],continent.uy[r]));
    }
  }
  assert(wholeEast>wholeWest,"peak speed across the entire east coast must exceed the west coast");
  // Sample the body of the gyre separately from its turning branches at the capes.
  for(const phi of [20,23,26,29,32,35]){
    const index=rowAt(continent,sign*phi)*continent.nx;
    for(let k=0;k<4;k++){
      const east=index+130+k,west=index+65-k;
      assert(-sign*continent.uy[east]>.08&&continent.heat[east]>1,"east coast poleward warm");
      assert(sign*continent.uy[west]>.06&&continent.heat[west]<-1,"west coast equatorward cold");
      peakEast=Math.max(peakEast,Math.abs(continent.uy[east]));
      peakWest=Math.max(peakWest,Math.abs(continent.uy[west]));
    }
  }
  assert(peakEast>2*peakWest,"western boundary intensification");
  const basin=chart(sign,[[37,69],[126,158]]);
  noInversions(basin,125);
  const at=(phi,x)=>rowAt(basin,sign*phi)*basin.nx+x;
  for(const x of [87,98,110]){
    assert(basin.ux[at(41,x)]>.2&&basin.ux[at(16,x)]<-.2,"opposite zonal branches");
  }
  for(const phi of [22,27,32,35]){
    const west=at(phi,71),east=at(phi,124);
    assert(-sign*basin.uy[west]>.1&&basin.heat[west]>1,"warm western boundary");
    assert(sign*basin.uy[east]>.08&&basin.heat[east]<-1,"cold eastern boundary");
    assert(Math.abs(basin.uy[west])>Math.abs(basin.uy[east]));
  }
  for(const season of [1,-1]){
    const seasonal=chart(sign,[[37,69],[126,158]],{season,current:100*season,monsoon:100});
    noInversions(seasonal,180);
  }
}
noInversions(f,150);
console.log("Open margins, mirrored gyres, both coasts, beta intensification, convergence and zero inverted segments OK.");

// A controlled bend must split into contiguous warm, neutral and cold pieces.
{
  const f=chart(1),points=[];
  f.uy.fill(-1);f.heat.fill(4);
  for(let i=0;i<f.wet.length;i++){
    const x=i%f.nx;
    if(x>=80&&x<110){f.uy[i]=0;f.heat[i]=0;}
    if(x>=110){f.uy[i]=1;f.heat[i]=-4;}
  }
  for(let x=55;x<=135;x++)points.push([x,45+Math.max(80-x,0,x-110)]);
  const parts=splitCurrent(f,points);
  assert.deepEqual(parts.map(p=>p.kind),["warm","neutral","cold"]);
  assert.deepEqual(parts.flatMap((p,i)=>p.points.slice(i?1:0)),points);
  // A water parcel immediately upstream of the first column is outside the
  // image. Its meridional motion decays gradually rather than stopping at x=0.
  f.ux.fill(1);f.uy.fill(-1);
  const entry=sourceLatitude(f,f.nx*64,new Float64Array(f.ny).fill(1),1);
  const local=phiAt(f,64.5);
  assert(entry<local-.65&&entry>local-5,"upstream extrapolation across an open margin");
}
