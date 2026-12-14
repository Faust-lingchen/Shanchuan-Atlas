import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const src=readFileSync(new URL('../dist/engine.js',import.meta.url),'utf8');
function generate(w,h,mask,extra,layers={}){
 const cfg={points:20000, seed:"314159",lat:22,rain:110,density:95,amplitude:100,lakes:0,...extra};
 const core=new Function('self','Math',src+';return {makeMap,distanceField}')( {postMessage(){}}, Object.create(Math));
 const r=core.makeMap({w,h,mask:mask.slice(),cfg,dem:null,layers});
 if(!cfg.lakes)assert.deepEqual(r.mask,mask);
 assert(r.elevation.every((z,i)=>!!z===!!r.mask[i]));
 for(const river of r.rivers){
   assert(river.path.length>=2&&river.path.flat().every(Number.isFinite));
   assert(Number.isFinite(river.discharge));
   assert(river.flux.every((v,k,a)=>Number.isFinite(v)&&(!k||v>=a[k-1])));
 }
 const hash=createHash('sha256').update(r.elevation).digest('hex').slice(0,16);
 console.log(cfg.points, cfg.seed, 'rivers',r.rivers.length,'lakes',r.created,'hash',hash);
 return {hash,r};
}
const w=620,h=414,mask=Uint8Array.from({length:w*h},(_,i)=>{
 const x=i%w,y=i/w|0;
 return Math.hypot((x-310)/283,(y-200)/170)<1 && Math.hypot(x-235,y-186)>25;
});
const fault=Uint8Array.from(mask,(v,i)=>v&&Math.abs(i%w-370)<5?255:0);
const base=generate(w,h,mask,{});
assert.equal(generate(w,h,mask,{}).hash,base.hash);
assert.notEqual(generate(w,h,mask,{seed:"271828"}).hash,base.hash);
const a=generate(w,h,mask,{bearing:90},{collision:fault});
assert.notEqual(a.hash,base.hash);
assert.notEqual(generate(w,h,mask,{bearing:270},{collision:fault}).hash,a.hash);
assert.notEqual(generate(w,h,mask,{bearing:270},{rift:fault}).hash,a.hash);
assert(generate(w,h,mask,{density:190}).r.rivers.length>generate(w,h,mask,{density:30}).r.rivers.length);
generate(w,h,mask,{points:50000,lakes:5,season:1,seed:"161803"});
generate(w,h,mask,{points:100000,seed:"141421",season:-1});
const noOcean=Uint8Array.from(mask,(_,i)=>Math.hypot(i%w-320,(i/w|0)-200)>88);
generate(w,h,noOcean,{lakes:0});
console.log('All grid checks passed.');