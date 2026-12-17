// Exercise the built worker rather than a second copy of the formula.
// All runs use the identical coast and altitude raster, without rerolling relief.
import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
const src=readFileSync(new URL("../dist/engine.js",import.meta.url),"utf8");
const core=new Function("self","Math",src+`
  return {makeMap,completeClimate,climateLandIds,rainWarmth,rainLatitude,rainWind,
    flatPass:(steps,ds,reverse)=>{
      const saved=grid;
      try{
        grid={cellsX:steps,cellsY:1,sampling:"square",spacing:ds*RAIN_STEP};
        const t=new RainTransport(new Uint8Array(steps).fill(30),new Int8Array(steps).fill(18));
        const rates=new Float64Array(steps);
        t.pass(true,reverse,Float64Array.of(100),(i,rate)=>rates[i]=rate);
        return rates;
      }finally{grid=saved;}
    },
    probe:()=>Precipitation.compute(grid.cells.h,grid.cells.temp),
    land:()=>grid.cells.h,grid:()=>grid};
`)({postMessage(){}},Object.create(Math));
const w=800,h=400,mask=new Uint8Array(w*h),routing=new Float32Array(w*h);
for(let y=40;y<360;y++)for(let x=80;x<720;x++){
  const i=y*w+x;mask[i]=1;routing[i]=120;
}
// A single-pixel islet is smaller than the grid spacing at all test settings.
const island=16*w+23;
mask[island]=1;routing[island]=100;
const cfg={points:20000,seed:"1234",latN:29,latS:18,season:0,rain:110,density:95,monsoon:35,runoff:92};
function calc(extra={},z=routing,layers={}){
 const {rainfall,temperature}=core.makeMap({job:"weather",w,h,mask,routing:z,layers,cfg:{...cfg,...extra}});
 assert(rainfall instanceof Uint8Array&&temperature instanceof Int8Array);
 assert(rainfall.every((q,i)=>mask[i]||(!q&&!temperature[i])));
 assert(!temperature.includes(-128));
 return rainfall;
}
function mean(a,x0=80,x1=720,y0=40,y1=360){
 let total=0;
 for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++)total+=a[y*w+x];
 return total/((x1-x0)*(y1-y0));
}
const base=calc(),mid=calc({points:50000}),fine=calc({points:100000});
assert(base[island]>0&&mid[island]>0&&fine[island]>0,"island fallback");
assert(Math.abs(mean(base)-mean(fine))<0.5&&Math.abs(mean(base)-mean(mid))<0.5);
assert(mean(Float32Array.from(fine,(v,i)=>Math.abs(v-base[i])))<1.2,"drift after grid refinement");
assert.deepEqual(calc(),base);
assert(mean(calc({rain:50}))<mean(base));
assert(mean(calc({rain:185}))>mean(base));
assert(mean(calc({runoff:0}),300,500)<mean(base,300,500));
assert(mean(calc({current:-70}),667,720)<mean(calc({current:70}),667,720));
const humid=calc({season:1,monsoon:100}),dry=calc({season:-1,monsoon:100});
assert(mean(humid,80,105)>mean(dry,80,105),"Northern summer monsoon");
assert(mean(humid,695,720)<mean(dry,695,720),"winter reversal");
const painted=mask.map(v=>255*v);
assert(mean(calc({},routing,{dry:painted}))<mean(base)*.1);
assert(mean(calc({},routing,{wet:painted}))>mean(base)*2);
const ridge=routing.slice();
for(let y=40;y<360;y++)for(let x=640;x<657;x++)ridge[y*w+x]=4450;
const mtn=calc({points:50000},ridge);
const windward=mean(mtn,658,673,113,306),lee=mean(mtn,620,635,113,306);
assert(windward>lee+1&&windward>mean(mid,658,673,113,306),"windward uplift");
assert(lee>0&&lee<mean(mid,620,635,113,306),"partial shadow");
assert(Math.max(...mtn.subarray(140*w,230*w))<42,"no cliff dump");
calc({latN:85,latS:72,monsoon:0,runoff:0});
const cold=core.probe(),land=core.land();
assert(cold instanceof Float32Array&&cold.some((v,i)=>land[i]>=20&&v>0&&v<1));
assert(core.rainWarmth(-6)>0&&core.rainWarmth(-6)<core.rainWarmth(-4));
for(let phi=5;phi<90;phi+=5)assert(Math.abs(core.rainLatitude(phi+.001)-core.rainLatitude(phi-.001))<.01);
// The same atmospheric path, with and without subdivision. Integrated
// intensity must equal the analytic loss. A true zero is a valid source.
const warm=core.rainWarmth(18),expected=23*warm*(1-Math.exp(-(.55+.45*warm)*40/22));
for(const ds of [.5,1,2]){
  const rates=core.flatPass(40/ds,ds,false);
  assert.deepEqual(core.flatPass(40/ds,ds,true).reverse(),rates);
  assert(Math.abs(rates.reduce((a,v)=>a+v*ds,0)-expected)<.00001);
}
for(const edge of [-60,-30,0,30,60])for(const reverse of [true,false]){
  const weight=phi=>core.rainWind(phi,[225,45,225,315,135,315],"x",reverse);
  assert(Math.abs(weight(edge+.0001)-weight(edge-.0001))<.0001);
}
const south={latN:-18,latS:-29,monsoon:100};
assert(mean(calc({...south,season:-1}),80,105)>mean(calc({...south,season:1}),80,105));
const tropical={latN:14,latS:9,season:1,monsoon:100,runoff:0};
const low=calc({...tropical,rain:25}),normal=calc({...tropical,rain:110});
assert(mean(low,80,100)<.5*mean(normal,80,100),"dry slider must also limit the monsoon");
assert(calc({...tropical,rain:0}).every(v=>v===0),"no water from an empty reservoir");

// An unsampled one-pixel island within interpolation range of the mainland
// must not inherit rainfall from across the strait, even at a wet coast.
const sampled=new Set(core.grid().points.map(([x,y])=>Math.floor(y*w/1800)*w+Math.floor(x*w/1800)));
let p=120*w+78;
while(sampled.has(p))p+=w;
assert(p<300*w);
const archipelago=mask.slice(),heights=routing.slice();
archipelago[p]=1;heights[p]=1300;
const runIsland=layers=>core.makeMap({job:"weather",w,h,mask:archipelago,routing:heights,cfg,layers});
const coast=runIsland({}),dryInk=new Uint8Array(w*h);
dryInk[p]=255;
const arid=runIsland({dry:dryInk});
assert(coast.rainEstimated[p>>3]&(1<<(p&7)));
assert(coast.rainfall[p]>0&&arid.rainfall[p]===0);
assert(!(coast.rainEstimated[(p+2)>>3]&(1<<((p+2)&7))));
const temp=Int8Array.of(10,-128,-128,-128,-128,21),rain=Uint8Array.of(0,0,0,0,0,25);
assert.equal(core.completeClimate([1,2,3,4],6,1,new Uint8Array(6).fill(1),temp,rain,{cfg,layers:{}}),null);
assert.deepEqual([...rain],[0,0,0,25,25,25]);
assert.deepEqual([...temp],[10,10,10,21,21,21]);
const mosaic=Uint8Array.of(1,0,1,0,1, 1,1,1,0,0, 0,0,0,1,1);
const ids=core.climateLandIds(mosaic,5,new Float32Array(mosaic.length));
assert.deepEqual([...ids],[1,0,1,0,5, 1,1,1,0,0, 0,0,0,14,14]);
console.log("Rainfall, monsoon, cold transport, islands and refinement OK",mean(base),mean(fine),windward,lee);
