import assert from "node:assert/strict";
import {runInNewContext} from "node:vm";
import {readFileSync} from "node:fs";
const code=readFileSync(new URL("../src/ui/district-split.js",import.meta.url),"utf8");
const {scan,propose,build}=runInNewContext(code+"\n({scan:districtSplitScan,propose:districtSplitProposal,build:districtSplitBuild})",
  {districtData:{entry:(o,id)=>({...o,id})}});
const country=(id,color,parent=0)=>({id,color,parent});
const items=[country(1,"#aaaaaa"),country(2,"#bbbbbb")];
const old=[country(9,"#aaaaaa"),country(7,"#cdef01"),country(4,"#ef1234",7)];
const grid=Uint16Array.from([1,1,0,0,1, 1,2,1,0,0, 0,1,1,0,1]);
const previous=Uint16Array.from([9,9,0,0,7, 9,7,4,0,0, 0,7,4,0,0]);
const raw={grid,items},orig=grid.slice(),a=scan(5,grid,previous,old);
assert.equal(a.rows.length,5);
assert.notEqual(a.labels[4],a.labels[5]);
assert.notEqual(a.labels[1],a.labels[7]);
assert.equal(a.labels[7],a.labels[11]);
assert.equal(a.rows[a.labels[7]-1].owner,7);
assert.equal(a.rows[a.labels[7]-1].share,1);
assert.equal(scan(5,grid).rows[0].owner,0);
const next=build(raw,a,new Map([[4,"#cdef01"],[7,"#cdef01"]]));
assert.equal(next.items.length,3);
assert.deepEqual([...next.grid],[1,1,0,0,3, 1,2,3,0,0, 0,3,3,0,1]);
assert.equal(build(raw,a,new Map()),raw);
assert.deepEqual(grid,orig);assert.equal(items.length,2);
for(const draft of [
  [[4,"#aaaaaa"]],[[7,"#bbbbbb"]],[[8,"#333333"]],[[7,"red"]],
  [[4,"#333333"],[6,"#333333"]],[[0,"#123456"],[4,"#123456"],[7,"#123456"],[14,"#123456"]]
])assert.throws(()=>build(raw,a,new Map(draft)));
const full=Array.from({length:512},(_,i)=>country(i+1,"#"+i.toString(16).padStart(6,"0")));
assert.throws(()=>build({items:full,grid},a,new Map([[4,"#cdef01"]])),/limit/);
const p=[{at:0,n:15,owner:9,share:1},{at:16,n:10,owner:7,share:.8},{at:27,n:2,owner:7,share:1},{at:31,n:8,owner:7,share:.79}];
const by=new Map(old.map(t=>[t.id,t]));
assert.deepEqual([...propose(p,9,by,[]).keys()],[16,27]);
assert.equal(propose(p,9,by,["#cdef01"]).size,0);
assert.equal(propose(p.slice(0,2).map(o=>({...o,n:7})),0,by,[]).size,0);
assert.equal(propose(p,4,by,[]).size,0);
assert.equal(scan(500,Uint16Array.from({length:125000},(_,i)=>1+(i+Math.floor(i/500))%2)).fragmented,true);
const big=scan(250,new Uint16Array(25000).fill(1));
assert.equal(big.rows[0].n,25000);
console.log("Same-colour grouping, four neighbours, province roots, limits, ambiguous land and sparse islands passed");
