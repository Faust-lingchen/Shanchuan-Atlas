import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
import assert from "node:assert/strict";
const imp=runInNewContext(readFileSync(new URL("../src/ui/district-import.js",import.meta.url),"utf8")+"\ndistrictImport");
function test(input,expected,range=Infinity){
  const a=input.join("").split(""),width=input[0].length;
  const grid=Uint16Array.from(a,v=>Number(v)||0),land=Uint8Array.from(a,v=>+(v!=="~"));
  const old=grid.slice(),mask=land.slice(),out=imp.extend(grid,land,width,range);
  assert.deepEqual(grid,old);assert.deepEqual(land,mask);
  assert.equal(Array.from(out.grid,(v,i)=>land[i]?String(v):"~").join(""),expected.join(""));
  assert.equal(out.filled,old.filter((v,i)=>!v&&out.grid[i]).length);
  assert.equal(out.left,old.filter((v,i)=>land[i]&&!out.grid[i]).length);
}
test(["100002"],["111222"]);
test(["10002"],["11122"]);
test(["20001"],["22111"]);
test(["1000002"],["1100022"],1);
test(["1000002"],["1000002"],0);
test(["1~0","~00","000"],["1~0","~00","000"]);
test(["001~2","0~~~0","000~0"],["111~2","1~~~2","111~2"]);
test(["~2~","102","~2~"],["~2~","122","~2~"]);
test(["1~~~","000~","~~00"],["1~~~","110~","~~00"],2);
test(["00~1","00~~"],["00~1","00~~"]);
// Independent distance oracle on randomized coastlines. At equal distances
// several nearest owners are legal, but the choice must be deterministic.
let seed=139;
const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
for(let trial=0;trial<90;trial++){
 const w=13,h=11,n=w*h,land=Uint8Array.from({length:n},()=>+(rnd()>.25));
 const grid=Uint16Array.from(land,v=>v&&rnd()<.13?[1,2,3,512][Math.floor(rnd()*4)]:0);
 const lim=[1,4,12,Infinity][trial%4],out=imp.extend(grid,land,w,lim);
 assert.deepEqual(out.grid,imp.extend(grid,land,w,lim).grid);
 for(let i=0;i<n;i++){
  if(!land[i]||grid[i]){assert.equal(out.grid[i],grid[i]);continue;}
  const q=[i],dist=new Map([[i,0]]),allowed=new Set();let nearest=lim;
  for(const k of q){
   const d=dist.get(k);if(d>nearest)break;
   if(grid[k]){allowed.add(grid[k]);nearest=d;continue;}
   for(const j of [k+1,k-1,k+w,k-w]){
    if(land[j]&&!dist.has(j)&&Math.abs(j%w-k%w)<=1){q.push(j);dist.set(j,d+1);}
   }
  }
  if(allowed.size)assert.ok(allowed.has(out.grid[i]));else assert.equal(out.grid[i],0);
 }
}
console.log("Verified four-neighbor land distances, ties, island barriers and 90 random maps");
