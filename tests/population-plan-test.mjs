import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
const src=name=>readFileSync(new URL("../src/ui/population-"+name+".js",import.meta.url),"utf8");
const {M,P}=new Function(src("model")+src("plan")+"\nreturn {M:populationModel,P:populationPlan};")();
const w=8,field=Float32Array.from([1,1,1,1,1,2,2,0,1,1,3,2,2,1,1,0]);
const s={field,land:14,mass:field.reduce((a,b)=>a+b,0)};
const grid=Uint16Array.from([8,8,7,7,2,2,2,0,8,8,7,1,2,2,2,0]);
const records=[{id:1,name:"A"},{id:7,name:"Island",parent:1},{id:8,name:"Delta",parent:1},{id:2,name:"B"}];
const cities=[{kind:"capital",x:1.9,y:0},{kind:"city",x:2,y:0},{kind:"city",x:2,y:1},
  {kind:"city",x:7,y:0,popTarget:500},{kind:"peak",x:0,y:0}];
function start(n=1000,items=records,ids=grid,points=cities){
  const base=M.tally(s,ids,items,n);
  return {base,plan:P.prepare(base,s,items,ids,points,w)};
}
const sum=(list,k)=>[...list].reduce((acc,r)=>acc+r[k],0);
function audit({base,plan},ids=grid){
  const sol=P.solve(plan);
  assert.ok(!sol.error,sol.error);
  const data=P.settle(base,plan,sol,s,ids,w);
  for(const key of ["urban","rural","people"]){
    assert.equal(sum(data.rows.values(),key),data[key]);
    assert.equal(sum(data.leaf,key),data[key]);
    for(const row of data.rows.values())if(row.id)assert.equal(sum(row.parts,key),row[key]);
  }
  for(const r of data.leaf){
    assert.equal(r.people,r.urban+r.rural);assert.ok([r.people,r.urban,r.rural].every(n=>n>=0&&Number.isSafeInteger(n)));
    if(!data.mapped)continue;
    const expected=data.mapped.field.reduce((a,x,i)=>(ids?.[i]||0)===r.id?a+x:a,0);
    assert.ok(Math.abs(expected-r.people)<1e-6*Math.max(1,r.people));
    assert.equal(data.mapped.field[7],0);
  }
  return data;
}
const original=start(),baseline=structuredClone(original.base.leaf);
assert.equal(original.plan.offshore,1);
assert.equal(audit(original).mapped,undefined);
assert.deepEqual(original.base.leaf.map(r=>r.people),baseline.map(r=>r.people));
const sample=start(),[a,b]=sample.plan.countries;
a.target=750;a.rate=60;a.cities[2].target=150;b.rate=12;
const got=audit(sample);
assert.equal(got.urban,480);assert.equal(got.rural,520);assert.equal(b.other,30);
assert.deepEqual(a.cities.map(o=>o.people),[200,100,150]);
assert.equal(got.leaf.find(r=>r.id===7).urban,250);
assert.equal(got.leaf.find(r=>r.id===8).urban,200);
assert.ok(!("popTarget" in records[0])&&!("popTarget" in cities[2]));
for(const [o,k,bad] of [[a,"rate",101],[a,"rate",1.999],[a,"rate",NaN],[a,"rate",1],[a,"target",-1],[a,"target",1001],
  [b,"target",40],[a.cities[0],"target",1.5],[a.cities[0],"target",301],[sample.plan,"total",null]]){
  const prev=o[k];o[k]=bad;assert.ok(P.solve(sample.plan).error);o[k]=prev;
}
b.target=250;assert.ok(!P.solve(sample.plan).error);
a.cities[0].target=0;a.cities[1].target=0;P.solve(sample.plan);assert.equal(a.other,300);
a.rate=null;assert.equal(P.solve(sample.plan).urban,180);
P.save(sample.plan);
assert.equal(cities[0].popTarget,0);assert.equal(cities[2].popTarget,150);
records[0].name="New";cities[2].name="Renamed";
assert.equal(audit(start()).rows.get(1).urban,150);
cities[2].x=4;
const moved=start();assert.equal(P.solve(moved.plan).id,2);
moved.plan.countries[1].rate=null;
assert.equal(audit(moved).rows.get(2).urban,150);
for(const n of [0,1,29,987654321,1e11])for(const rate of [0,0.01,30.38,99.99,100]){
  const items=records.map(({id,parent})=>({id,parent})),points=cities.map(({x,y,kind})=>({x,y,kind}));
  const ids=grid.slice();ids[6]=0;
  const run=start(n,items,ids,points);
  run.plan.countries.find(r=>r.id===1).target=Math.floor(n*.61);
  for(const g of run.plan.countries)if(g.id)g.rate=rate;
  assert.equal(audit(run,ids).people,n);
}
assert.equal(audit(start(999,[],null,[{kind:"city",x:1,y:0,popTarget:123}]),null).urban,123);
