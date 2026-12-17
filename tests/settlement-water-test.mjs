// Water is an exclusion for generated sites only. Verify distance from footprint
// edges independently of the chamfer field, plus the old-project repair path.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const code=["population-model","population-plan","settlement-model"].map(name=>
  readFileSync(new URL("../src/ui/"+name+".js",import.meta.url),"utf8")).join("\n");
const [M,P]=new Function(code+"\nreturn [settlementModel,populationModel]")();
const w=720,h=200,n=w*h,at=(x,y)=>y*w+x;
const flat=v=>new Uint8Array(n).fill(v);
const mask=flat(1),grid=new Uint16Array(n),channels=flat(0);
const map={w,h,mask,meters:new Float32Array(n).fill(30),rainfall:flat(20),temperature:flat(16),biome:flat(4),
  rivers:[{path:[[145,170],[145,10]],sink:"ocean"},{path:[[230,100],[145,100]],sink:"tributary"}]};
const areas=[{id:1,name:"A"},{id:2,name:"B"},{id:3,parent:1,name:"East"},{id:4,parent:1,name:"West"}];
for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=at(x,y);
  if(y<10||x<40||x>=680||y>180||(x>=350&&x<=399&&y>=60&&y<=120)){mask[i]=0;continue;}
  grid[i]=x<260?3:x<500?4:2;
  if((x>=141&&x<=149&&y<=170)||(x>=145&&x<=230&&y>=99&&y<=101))channels[i]=255;
}
const cfg=P.settings(),data=M.field(map,cfg,grid,areas,[],channels);
for(const [x,y,kind] of [[148,33,1],[385,100,2],[15,45,3],[150,75,1],[349,80,2],[40,45,3]]){
  assert.equal(data.bank[at(x,y)],kind);
  assert.equal(data.score[at(x,y)],0);
}
assert.equal(data.factors[1][at(148,33)],0);
assert.equal(data.factors[4][at(346,80)],0);
assert.ok(data.factors[1][at(346,80)]>data.factors[1][at(335,80)]);
assert.ok(data.factors[4][at(43,50)]>data.factors[4][at(65,50)]);
assert.ok(data.score[at(153,75)]>data.score[at(170,75)]);
assert.ok(data.bonus[at(140-3,14)]&1);
assert.ok(data.bonus[at(137,100)]&2);
assert.ok(data.score[at(137,100)]>0);
assert.ok(data.limits.capital>data.limits.centre&&data.limits.centre>data.limits.city);
function check(o){
  const r=(o.siteRole==="capital"?19*10.5/22+1.25:o.siteRole==="centre"?15*8/22:13*5/22+1.25)*w/1440;
  const i=at(Math.floor(o.x),Math.floor(o.y));
  assert.ok(mask[i]&&!channels[i]);
  for(let y=Math.max(0,Math.floor(o.y-r-1));y<=Math.min(h-1,o.y+r+1);y++){
    for(let x=Math.max(0,Math.floor(o.x-r-1));x<=Math.min(w-1,o.x+r+1);x++){
      if(!mask[at(x,y)]||channels[at(x,y)]){
        const d=Math.hypot(Math.max(0,Math.abs(x+.5-o.x)-.5),Math.max(0,Math.abs(y+.5-o.y)-.5));
        assert.ok(d>r,"marker intersects water at "+[x,y]);
      }
    }
  }
}
for(const system of ["mono","poly","even"]){
  for(const seed of ["delta","lake","beach","spring"]){
    const opt=M.settings({count:115,system,seed,density:74});
    const generated=M.generate(data,[],opt);
    assert.equal(generated.batch.length,115);
    assert.equal(generated.batch.filter(p=>p.kind==="capital").length,2);
    generated.batch.forEach(check);
    assert.deepEqual(M.generate(data,[],opt),generated);
  }
}
const city=(name,x,y,props={})=>({name,x:x+.5,y:y+.5,kind:"city",size:13,width:2.5,symbol:"auto",siteRole:"city",...props});
const cities=[city("River",145,87),city("Lake",349,78),city("Coast",40,38),city("Safe",58,57),
 city("Manual",145,41,{manual:true}),city("Locked",145,57,{siteLocked:true}),
 city("Fixed",145,71,{popTarget:0}),city("Authored",145,139,{siteRole:undefined}),
 city("Other state",679,150),city("Large capital",153,126,{size:19,kind:"capital",siteRole:"capital"})];
const copy=structuredClone(cities);
const repair=M.repair(data,cities,1);
assert.deepEqual(repair.batch.map(o=>o.name),["River","Lake","Coast","Large capital"]);
assert.equal(repair.protectedCount,4);
assert.equal(repair.missing,0);
assert.deepEqual(cities,copy);
for(const [a,b] of repair.moves){
  check(b);
  assert.equal(grid[at(a.x-.5,a.y-.5)],grid[at(b.x-.5,b.y-.5)]);
  assert.deepEqual({...b,x:a.x,y:a.y},a);
}
assert.equal(M.repair(data,cities.map(o=>repair.moves.get(o)||o),1).batch.length,0);
const speck=flat(0);speck[at(57,78)]=1;
for(let y=25;y<165;y++)for(let x=60;x<150;x++)speck[at(x,y)]=1;
const islands=M.field({...map,mask:speck,rivers:[]},cfg,null,[]);
const stranded=city("Islet",57,78);
const fix=M.repair(islands,[stranded]);
assert.equal(fix.missing,1);assert.deepEqual(fix.kept,[stranded]);
assert.ok(M.generate(islands,[],M.settings({count:14})).batch.every(o=>o.x>60));
const tiny=flat(0);tiny[at(100,100)]=1;
const d=M.field({...map,mask:tiny,rivers:[]},cfg,null,[]);
assert.equal(d.eligible,0);assert.equal(M.generate(d,[],M.settings({count:1})).missing,1);
