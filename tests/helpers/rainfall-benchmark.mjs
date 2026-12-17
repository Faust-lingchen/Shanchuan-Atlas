// Node 24, after node build.mjs. Use a saved snapshot with no painted
// wet/dry overrides. Never overwrite it or regenerate relief / river paths.
import {readFileSync} from "node:fs";
import {gunzipSync} from "node:zlib";
import {pathToFileURL} from "node:url";
import assert from "node:assert/strict";

export function readTerrain(path){
  const doc=JSON.parse(readFileSync(path,"utf8"));
  const snap=doc.studio?.snapshot;
  if(!snap?.fields)throw Error("A saved terrain snapshot is required.");
  if(doc.layers?.wet||doc.layers?.dry)throw Error("Use an unpainted snapshot for this benchmark.");
  const {w,h,fields,climate}=snap,n=w*h;
  assert(Number.isSafeInteger(n)&&n>0&&n<=4096*4096);
  const data=Buffer.from(fields.data,"base64");
  const bytes=fields.gzip?gunzipSync(data,{maxOutputLength:n*23}):data;
  assert(bytes.length>=12*n);
  const mask=new Uint8Array(bytes.buffer,bytes.byteOffset+5*n,n);
  const routing=new Float32Array(bytes.buffer,bytes.byteOffset,n);
  const cfg={...doc.cfg,...doc.sim,...climate};
  assert(Number.isFinite(cfg.rain)&&typeof cfg.seed==="string");
  return {mask,routing,w,h,cfg};
}

export function compare(terrain,src=readFileSync(new URL("../../dist/engine.js",import.meta.url),"utf8")){
  const make=new Function("self","Math",src+";return makeMap;")({postMessage(){}},Object.create(Math));
  const {w,h,mask}=terrain,fields=[],stats=[];
  const land=mask.reduce((s,v)=>s+v,0);
  for(const points of [20000,50000,100000]){
    const cfg={...terrain.cfg,points};
    const {rainfall,rainEstimated}=make({...terrain,cfg,job:"weather"});
    const counts=new Uint32Array(256);
    let total=0,max=0,wet=0,estimated=0;
    for(let p=0;p<mask.length;p++){
      const v=rainfall[p],flag=rainEstimated?.[p>>3]&(1<<(p&7));
      if(!mask[p]){if(v||flag)throw Error("Water pixel tagged as land");continue;}
      total+=v;max=Math.max(max,v);wet+=v>=15;counts[v]++;estimated+=!!flag;
    }
    stats.push({points,mean:total/land,max,percentAt15:100*wet/land,zero:counts[0],estimated});
    fields.push(rainfall);
  }
  const mae=coarse=>{
    let total=0;
    for(let i=0;i<mask.length;i++)if(mask[i])total+=Math.abs(fields[coarse][i]-fields[2][i]);
    return total/land;
  };
  return {fields,metrics:{w,h,land,stats,meanChangePercent:stats[0].mean?100*(stats[2].mean/stats[0].mean-1):null,
    mae20to100:mae(0),mae50to100:mae(1)}};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  if(!process.argv[2])throw Error("Usage: node tests/helpers/rainfall-benchmark.mjs snapshot.json");
  console.log(JSON.stringify(compare(readTerrain(process.argv[2])).metrics,null,2));
}
