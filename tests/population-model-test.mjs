import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const api=new Function(readFileSync(new URL("../src/ui/population-model.js",import.meta.url),"utf8")+"\nreturn populationModel;")();
const cfg=api.settings({river:100,coast:100,city:100});
const w=201,h=61,n=w*h;
const index=(x,y)=>y*w+x,flat=v=>new Uint8Array(n).fill(v);
const m={w,h,mask:flat(1),meters:new Float32Array(n).fill(100),biome:flat(4),
  temperature:new Int8Array(n).fill(15),rainfall:flat(20),rivers:[{path:[[65,0],[65,60]]}]};
const city={kind:"city",x:128.6,y:20.8};
for(let y=0;y<h;y++)m.mask[index(0,y)]=0;
m.meters[index(80,20)]=4000;
m.biome[index(94,20)]=11;
m.temperature[index(94,20)]=-35;
const a=api.surface(m,[city,{kind:"capital",x:0,y:5},{kind:"peak",x:99,y:20}],cfg);
assert.equal(a.land,n-h);
assert.equal(a.cities,1);
const at=(x,y=20)=>a.field[index(x,y)];
assert.equal(at(0),0);
assert.ok(at(1)>at(10)&&at(65)>at(68)&&at(128)>at(139));
assert.ok(at(80)<at(84)&&at(94)<at(100)&&at(99)===at(100));
assert.equal(at(200),at(100),"distance pass must not wrap into next row");
const neutral=api.surface(m,[city],api.settings({coast:0,river:0,city:0}));
assert.equal(neutral.field[index(1,20)],neutral.field[index(65,20)]);
assert.equal(neutral.field[index(128,20)],neutral.field[index(65,20)]);
assert.deepEqual(api.surface(m,[city],cfg).field,a.field);
const items=[{id:70,parent:8,name:"A"},{id:4,parent:0,name:"East"},{id:8,parent:0,name:"West"},{id:9,parent:8,name:"B"}];
const grid=Uint16Array.from(m.mask,(_,i)=>[70,8,4,9,0][i%5]);
const sum=(list,k)=>[...list].reduce((s,r)=>s+r[k],0);
for(const total of [0,1,39,123456789,1e11]){
  const t=api.tally(a,grid,items,total);
  assert.equal(t.people,total);
  assert.equal(sum(t.rows.values(),"people"),total);
  assert.equal(sum(t.leaf,"people"),total);
  assert.equal(sum(t.leaf,"cells"),a.land);
  assert.equal(t.rows.get(8).parts.length,3);
  assert.equal(sum(t.rows.get(8).parts,"people"),t.rows.get(8).people);
  assert.ok(t.rows.get(0).cells>0);
  assert.ok(t.leaf.every(r=>Number.isSafeInteger(r.people)&&r.people>=0));
  assert.equal(api.tally(a,null,[],total).rows.get(0).people,total);
  const moved=api.tally(a,grid,items.map(r=>r.id===9?{...r,parent:4}:r),total);
  assert.equal(t.rows.get(8).people-moved.rows.get(8).people,t.leaf.find(r=>r.id===9).people);
  assert.equal(t.rows.get(0).people,moved.rows.get(0).people);
}
assert.equal(api.tally(api.surface({...m,mask:flat(0)},[],cfg),null,[],5).people,0);
assert.deepEqual(api.settings({total:Infinity,coast:"1",river:-9,focus:899,borders:false}),
  {total:30000000,coast:35,river:0,focus:100,city:65,borders:false});
console.log("Conservation, geography, reassignment and sparse IDs OK");
