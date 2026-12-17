import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const source=["population-model","population-plan","settlement-model"].map(name=>
  readFileSync(new URL("../src/ui/"+name+".js",import.meta.url),"utf8")).join("\n");
const [M,P]=new Function(source+"\nreturn [settlementModel,populationModel]")();
const w=240,h=120,at=(x,y)=>y*w+x,n=w*h;
const flat=v=>new Uint8Array(n).fill(v),mask=flat(1),grid=new Uint16Array(n);
const m={w,h,mask,meters:new Float32Array(n).fill(90),rainfall:flat(17),temperature:new Int8Array(n).fill(15),
  biome:flat(4),rivers:[{path:[[60,60],[60,0]],sink:"ocean"},{path:[[90,30],[60,30]],sink:"tributary"}]};
const items=[{id:1,name:"A",popTarget:20000000},{id:2,name:"B"},...([3,4,5,6].map(id=>({id,name:"Region"+id,parent:id<5?1:2})))];
for(let x=0;x<w;x++)for(let y=0;y<h;y++){
  if(!y||!x||x===w-1||y===h-1){mask[at(x,y)]=0;continue;}
  grid[at(x,y)]=3+Math.floor(x/60);
}
m.meters[at(10,10)]=5200;m.biome[at(30,70)]=11;
mask[at(90,50)]=0;
const data=M.field(m,P.settings(),grid,items,[[[20,100],[220,100]]]);
assert.deepEqual(M.weights,[25,20,20,15,10,10]);
assert.equal(data.factors[3][at(120,100)],255);
assert.equal(data.factors[3][at(120,90)],0);
assert.equal(data.factors[4][at(90,51)],0);
assert.ok(data.factors[1][at(90,51)]>0);
assert.ok(data.bonus[at(60,1)]&1);
assert.ok(data.bonus[at(60,30)]&2);
assert.equal(data.score[at(10,10)],0);
assert.equal(data.score[at(30,70)],0);
assert.equal(data.score[at(90,50)],0);
assert.equal(data.groups.get(1).people,20000000);
const points=[{x:18,y:20,kind:"capital"},{x:30,y:20,kind:"city",siteRole:"city",siteLocked:true},
  {x:46,y:40,kind:"city",siteRole:"city",popTarget:0},{x:72,y:34,kind:"city",siteRole:"city"},
  {x:81,y:80,kind:"city",manual:true,siteRole:"centre"},{x:200,y:30,kind:"city",siteRole:"city"},{x:3,y:4,kind:"sea"}];
const before=structuredClone(points),cfg=M.settings({seed:"repeatable",count:35});
const make=(options=cfg,scope=-1,repl=false)=>M.generate(data,points,options,scope,repl);
const a=make();
assert.equal(a.batch.length,29);
assert.equal(a.batch.filter(p=>p.kind==="capital").length,1);
assert.deepEqual(a.removed,[]);
assert.equal(a.batch.find(p=>p.kind==="capital").id,2);
assert.deepEqual(a,make());
assert.notDeepEqual(a,make({...cfg,seed:"alternative"}));
for(const system of ["mono","even"])assert.notDeepEqual(a.batch,make({...cfg,system}).batch);
const retry=make(cfg,1,true);
assert.deepEqual(retry.removed,[points[3]]);
assert.deepEqual(retry.kept,points.filter(p=>p!==points[3]));
assert.ok(retry.batch.every(o=>o.id===1&&o.kind!=="capital"));
assert.equal(retry.batch.length,31);
assert.deepEqual(points,before);
assert.equal(make({...cfg,count:2}).batch.length,0);
assert.equal(M.generate(data,new Array(1499).fill({kind:"sea"}),cfg).batch.length,1);
assert.equal(M.generate(data,new Array(1500).fill({kind:"sea"}),cfg).batch.length,0);
const none=M.field(m,P.settings(),null,[]);
const noBorders=M.generate(none,[],cfg);
assert.equal(noBorders.batch.length,35);
assert.ok(noBorders.batch.every(o=>o.siteRole==="city"));
assert.deepEqual(M.settings(null),M.settings({count:1501,seed:99,system:"bad"}));
const tiny=M.field({...m,mask:flat(0)},P.settings(),null,[]);
assert.equal(M.generate(tiny,[],cfg).batch.length,0);
for(let trial=0;trial<40;trial++){
  const opt=M.settings({count:trial*5+1,density:trial*7%101,seed:String(trial),system:["mono","poly","even"][trial%3]});
  const r=make(opt,trial%2?1:-1,!!(trial%3));
  const used=new Set(r.kept.map(p=>at(p.x,p.y)));
  for(const p of r.batch){
    assert.ok(mask[p.index]&&data.score[p.index]>0);
    assert.ok(!used.has(p.index));used.add(p.index);
    assert.equal(data.root[grid[p.index]],p.id);
    if(trial%2)assert.equal(p.id,1);
  }
  assert.ok(r.batch.length<=Math.max(0,opt.count-r.existing));
}

