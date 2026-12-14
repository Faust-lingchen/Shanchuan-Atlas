import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const source=["sample","field","climate"].map(n=>readFileSync(new URL("../src/circulation/"+n+".js",import.meta.url),"utf8")).join("\n");
const {applyClimate}=new Function(source+"\nreturn {applyClimate};")();

// A ridge between two coasts. Prescribe wind and current anomalies to isolate effects.
const w=140,h=64,n=w*h,mask=new Uint8Array(n),meters=new Float32Array(n);
const temperature=new Int8Array(n).fill(18),rainfall=new Uint8Array(n).fill(12);
const floats=v=>new Float32Array(n).fill(v);
const wet=new Uint8Array(n);
for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=x+y*w;
  if(x<40||x>=100)wet[i]=1;
  else{mask[i]=1;meters[i]=100+3200*Math.exp(-(((x-70)/4)**2));}
}
const f={nx:w,ny:h,w,h,wet,wx:floats(1),wy:floats(0),heat:floats(0),ux:floats(1),uy:floats(0)};
const spec={season:0,lat:0,current:0,turn:0,terrain:100,monsoon:35,strength:100};
const data={w,h,mask,meters,rainfall,temperature,spec,climate:{season:0}};
const before=structuredClone(data),index=x=>w*32+x;
const sample=(flow,params={})=>applyClimate({...data,spec:{...spec,...params}},flow);
const base=sample(f),warm=sample({...f,heat:floats(4)}),cold=sample({...f,heat:floats(-4)});
for(const key of ["temperature","rainfall"]){
  assert(warm[key][index(43)]>base[key][index(43)],"warm current must raise coastal "+key);
  assert(cold[key][index(43)]<base[key][index(43)],"cold current must lower coastal "+key);
  assert.equal(warm[key][index(15)],data[key][index(15)],"ocean grid must stay intact");
}
const reverse=sample({...f,wx:floats(-1)}),west=index(67),east=index(73);
assert(base.rainfall[west]>base.rainfall[east],"eastbound wind");
assert(reverse.rainfall[west]<reverse.rainfall[east],"westbound wind");
const noHill=sample(f,{terrain:0});
assert(base.rainfall[west]>noHill.rainfall[west],"windward uplift");
assert(base.rainfall[east]<noHill.rainfall[east],"lee drying");
const july=sample(f,{season:1}),jan=sample(f,{season:-1});
for(const key of ["temperature","rainfall"]){
  assert(july[key][8*w+45]>jan[key][8*w+45]);
  assert(july[key][54*w+45]<jan[key][54*w+45]);
}
const zero=sample(f,{strength:0});
assert.deepEqual(zero,{rainfall,temperature});
assert.deepEqual(data,before);
assert.deepEqual(applyClimate(data),applyClimate(data));
console.log("Warm/cold advection, rain shadow, wind reversal, seasonal reversal and reference grids OK.");
