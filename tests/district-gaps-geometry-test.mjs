import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
import assert from "node:assert/strict";
const src=n=>readFileSync(new URL("../src/ui/district-"+n+".js",import.meta.url),"utf8");
const {B,G}=runInNewContext(src("bucket")+src("gaps")+"\n;({B:districtBucket,G:districtGaps})");
const w=80,h=80,n=w*h,land=new Uint8Array(n).fill(1),grid=new Uint16Array(n).fill(1);
function solve(lines,start=20*w+20){
  const rivers=lines?.map(path=>({path}));
  const walls=lines?B.barriers(rivers,w,h,r=>r.path):null;
  const part=B.finish(B.region(grid,land,w,start,walls));
  const old=grid.slice(),oldSeen=part.seen.slice(),oldWalls=walls?.slice();
  const found=B.finish(G.inspect(part,start,land,w,walls,rivers));
  assert.deepEqual(grid,old);assert.deepEqual(part.seen,oldSeen);
  if(walls)assert.deepEqual(walls,oldWalls);
  return Array.from(found,g=>[g.kind,g.x,g.y,g.width]);
}
const full=[[40,0],[40,h]];
assert.deepEqual(solve([full]),[]);
assert.deepEqual(solve([[[40,7],[40,h]]]),[["bank",40,3.5,7]]);
assert.deepEqual(solve([[[40,7],[40,h-3]]]),[["bank",40,3.5,7],["bank",40,78.5,3]]);
assert.deepEqual(solve([[[40,0],[40,31]],[[40,37],[40,h]]]),[["join",40,34,6]]);
assert.deepEqual(solve([[[40,0],[40,31]],[[40,37],[40,h]],[[40,26],[28,26]]]),[["join",40,34,6]]);
assert.deepEqual(solve([[[5,22],[30,22]]]),[]); // Free inland reach.
assert.deepEqual(solve([[[40,13],[40,h]]]),[]); // Outside the inspection range.
assert.deepEqual(solve([full,[[18,28],[40,28]]]),[]); // A connected tributary.
assert.deepEqual(solve([full,[[0,28],[37,28]]]),[["bank",38.5,28,3]]);
assert.deepEqual(solve([full,[[0,28],[37,28]]],20*w+60),[]); // Never inspect the far bank.
// A long U-turn approaches its own unbranched course from 8 cells away.
// Closing it would invent a loop. Independently digitized reaches still match.
const bend=[[40,30],[40,60],[60,60],[60,22],[30,22],[30,0]];
assert.deepEqual(solve([bend]),[]);
assert.deepEqual(solve([bend.slice().reverse()]),[]);
assert.deepEqual(solve([[[40,30],[40,h]],[[0,22],[70,22],[70,13]]]),[["join",40,26,8]]);
grid.fill(2,0,10*w);
assert.deepEqual(solve([[[40,13],[40,h]]]),[["bank",40,11.5,3]]);
grid.fill(0);
for(let y=10;y<70;y++)for(let x=10;x<70;x++)if(x<14||x>=66||y<14||y>=66)grid[y*w+x]=1;
assert.deepEqual(solve(null),[]);
for(let y=10;y<14;y++)grid.fill(0,y*w+38,y*w+42);
let found=solve(null);
assert.equal(found.length,1);assert.equal(found[0][0],"neck");assert.equal(found[0][3],4);
for(let y=38;y<40;y++)grid.fill(0,y*w+66,y*w+70);
found=solve(null);
assert.equal(found.length,2);assert.deepEqual(found.map(a=>a[3]),[4,2]);
grid.fill(0);assert.deepEqual(solve(null),[]);
for(let j=0;j<n;j++)if(j%w>=38&&j%w<42&&Math.floor(j/w)!==40)land[j]=0;
assert.deepEqual(solve(null),[]); // Narrow isthmus between sea cells.
console.log("Verified gaps at boundaries, river ends and broken brush strokes");
