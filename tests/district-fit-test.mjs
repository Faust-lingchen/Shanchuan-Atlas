import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
import assert from "node:assert/strict";
const F=runInNewContext(readFileSync(new URL("../src/ui/district-fit.js",import.meta.url),"utf8")+"\ndistrictFit");
const W=4096,H=1898;
const from={x:1240,y:725},to={x:1193,y:580},base={dx:4,dy:2,sx:1.15,sy:.86,angle:-7};
const one=F.solve([{from,to}],base,W,H);
assert.equal(one.angle,base.angle);
assert.equal(one.sx,base.sx);
assert.ok(F.error(F.matrix(one,W,H),{from,to})<1e-9);
assert.throws(()=>F.solve([],base,W,H));
assert.throws(()=>F.solve([{from,to},{from,to}],base,W,H));
assert.throws(()=>F.solve([{from,to},{from:to,to}],base,W,H));
assert.throws(()=>F.solve([{from,to:{x:1e6,y:0}}],base,W,H));
assert.throws(()=>F.inverse([1,1,1,1,0,0]));
// Known transformations, including non-square pixels and 90 degree rotations.
let seed=46117;
const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);
for(let n=0;n<120;n++){
  const scale=.64+rand()*.65;
  const t={sx:base.sx*scale,sy:base.sy*scale,dx:rand()*200-100,dy:rand()*100-50,angle:n<4?90*(n-2):rand()*360-180};
  const m=F.matrix(t,W,H),q=F.inverse(m);
  const pairs=Array.from({length:n%7+2},()=>{
    const from={x:rand()*W,y:rand()*H},to=F.map(m,from);
    assert.ok(F.error(q,{from:to,to:from})<1e-8);return {from,to};
  });
  const result=F.matrix(F.solve(pairs,base,W,H),W,H);
  for(let i=0;i<6;i++)assert.ok(Math.abs(result[i]-m[i])<1e-8);
  // A new solution is absolute even if the current view was already aligned.
  const again=F.matrix(F.solve(pairs,t,W,H),W,H);
  assert.ok(pairs.every(p=>F.error(again,p)<1e-8));
}
console.log("120 transforms, inverse maps, aspect ratio, single and invalid pairs passed");
