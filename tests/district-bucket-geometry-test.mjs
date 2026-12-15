import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
import assert from "node:assert/strict";
const B=runInNewContext(readFileSync(new URL("../src/ui/district-bucket.js",import.meta.url),"utf8")+"\ndistrictBucket");
const w=20,h=20,n=w*h,grid=new Uint16Array(n).fill(2),land=new Uint8Array(n).fill(1);
const walls=(...lines)=>B.barriers(lines,w,h,q=>q);
const solve=(barrier,start=0)=>B.finish(B.region(grid,land,w,start,barrier));
const down=[[10,0],[10,20]],across=[[0,8],[20,8]];
assert.equal(solve(walls(down)).count,200);
assert.equal(solve(walls(across)).count,160);
assert.equal(solve(walls(down,across)).count,80);
const tributary=walls(down,[[0,13],[10,13]]);
assert.equal(solve(tributary).count,130);
assert.equal(solve(tributary,310).count,200);
assert.equal(solve(tributary,300).count,70);
const gap=solve(walls([[10,0],[10,19]]));
assert.equal(gap.count,n);assert.equal(gap.cut,false);
for(const [line,count] of [[[[0,0],[20,20]],210],[[[20,0],[0,20]],190],[[[0,0],[3,5],[18,11],[20,20]],242]]){
  const side=solve(walls(line),w*18+10);
  assert.ok(side.cut);assert.equal(side.count,count);
  assert.deepEqual(side.seen,solve(walls(line.slice().reverse()),w*18+10).seen);
}
const ring=walls([[5,5],[15,5],[15,15],[5,15],[5,5]]);
assert.equal(solve(ring,207).count,100);assert.equal(solve(ring).count,300);
for(let y=0;y<h;y++)grid.fill(1,w*y+10,w*y+20);
assert.equal(solve(walls(down)).cut,false);
for(let y=0;y<h;y++)land[w*y+6]=0;
assert.equal(solve(walls([[2,1],[2,19]])).cut,false);
grid.fill(0);land.fill(1);
assert.equal(solve(walls(down)).cut,true);
// Independent pixel BFS on randomized owner, land and wall arrays.
let seed=123;
function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
for(let sample=0;sample<200;sample++){
  const start=Math.floor(random()*n),wall=new Uint8Array(n);
  for(let i=0;i<n;i++){
    land[i]=+(random()>.1);grid[i]=+(random()<.85);
    if(i%w&&random()<.18)wall[i]|=1;
    if(i>=w&&random()<.18)wall[i]|=2;
  }
  land[start]=1;
  const q=[start],seen=new Set(q),acrossWall=new Set();
  for(const i of q){
    for(const off of [-1,1,-w,w]){
      const j=i+off;
      if(!land[j]||grid[j]!==grid[start]||Math.abs(j%w-i%w)>1)continue;
      if(wall[Math.max(i,j)]&(Math.abs(off)===1?1:2)){acrossWall.add(j);continue;}
      if(!seen.has(j)){seen.add(j);q.push(j);}
    }
  }
  const got=solve(wall,start);
  assert.equal(got.count,q.length);
  assert.equal(got.cut,[...acrossWall].some(i=>!seen.has(i)));
  const copy=grid.slice();B.apply(copy,got,7);
  for(let i=0;i<n;i++)assert.equal(copy[i],seen.has(i)?7:grid[i]);
}
console.log("Grid walls, confluences, open gaps and 200 randomized flood checks passed");
