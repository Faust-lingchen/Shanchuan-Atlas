import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
const code=readFileSync(new URL("../src/ui/district-delta.js",import.meta.url),"utf8");
const {scan,apply}=runInNewContext(readFileSync(new URL("../src/ui/district-country-match.js",import.meta.url),"utf8")+"\n"+code+"\n({scan:districtDelta,apply:districtDeltaApply})");
const oldItems=[{id:6,color:"#FFFFFF"},{id:2,color:"#cfeace"},{id:8,color:"#000abc",parent:6}];
const items=[{id:1,color:"#CFEACE"},{id:2,color:"#ffffff"},{id:3,color:"#000abc"}];
const previous=Uint16Array.from([6,8,6,6,0, 8,8,2,2,0, 6,2,2,6,6]);
const next=Uint16Array.from(    [1,1,2,0,2, 2,1,2,1,0, 1,1,3,0,2]);
const land=new Uint8Array(15).fill(1);land[13]=0;
const base=next.slice();base[1]=0;
const input={previous,next,base,land,items,oldItems,W:5};
const a=scan(input);
assert.deepEqual([...a.counts],[8,5,1,1,1]);
assert.equal(a.regions[1].n,3);assert.equal(a.regions[1].filled,1);
assert.equal(a.regions[1].keep,2);
assert.notEqual(a.labels[10],a.labels[6]); // diagonal
assert.notEqual(a.labels[6],a.labels[7]); // reverse transfer
assert.equal(a.labels[13],0);assert.equal(a.labels[14],0);
assert.equal(a.regions[a.labels[12]].kind,4);
const confirmed=scan({...input,created:[3]});
assert.equal(confirmed.regions[confirmed.labels[12]].kind,1);
assert.deepEqual([...confirmed.counts],[8,6,1,1,0]);
const b=apply(next,a,new Map([[1,2],[a.labels[4],0]]),items);
assert.deepEqual([...b],[2,2,2,0,0,2,2,2,1,0,1,1,3,0,2]);
assert.equal(next[1],1);assert.equal(previous[1],8);assert.equal(base[1],0);
assert.throws(()=>apply(next,a,new Map([[1,99]]),items));
const dup=scan({...input,oldItems:[...oldItems,{id:9,color:"#ffffff"}]});
assert.equal(dup.regions[dup.labels[14]].kind,4);
assert.equal(dup.regions[dup.labels[14]].keep,null);
const same=scan({...input,next:previous.map(x=>x===2?1:x?2:0)});
assert.equal(same.counts[0],0);
const rows=scan({...input,W:3,land:new Uint8Array(6).fill(1),previous:Uint16Array.of(0,0,6,6,0,0),
  next:Uint16Array.of(0,0,1,1,0,0),base:new Uint16Array(6)});
assert.equal(rows.regions.length,3);
console.log("Transfers, provinces, duplicates, gaps, 4-connectivity and edits passed");
