import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
import assert from "node:assert/strict";
const load=(path,expr)=>runInNewContext(readFileSync(new URL("../src/ui/"+path+".js",import.meta.url),"utf8")+"\n"+expr,{Math,Uint8Array,Float64Array,Number});
const fit=load("district-coast","districtCoastFit"),F=load("district-fit","districtFit");
const W=480,H=330,start=F.identity();
function make(test){
  const grid=new Uint8Array(W*H);
  for(let j=0;j<H;j++)for(let i=0;i<W;i++)grid[j*W+i]=+!!test(i+.5,j+.5);
  return grid;
}
function terrain(x,y){
  const oval=(a,b,r,q)=>((x-a)/r)**2+((y-b)/q)**2<1;
  return (oval(195,150,108,78)||oval(260,210,45,57)||oval(336,118,58,36)||oval(123,235,24,13))&&
    !oval(148,108,46,45)&&!oval(212,172,18,21)&&!oval(280,111,53,20);
}
const target=make(terrain);
const run=(source,options={})=>fit({source,target,W,H,start,...options});
const original=target.slice();
for(const [dx,dy,angle,s] of [[12,-8,0,1],[-16,12,-4,1.08],[8,16,12,.81],[0,0,95,.79],[12,-4,-148,.81],[-8,-6,26,.97]]){
  const t={dx,dy,angle,sx:s,sy:s};
  const m=F.inverse(F.matrix(t,W,H));
  const source=make((x,y)=>{const v=F.map(m,{x,y});return terrain(v.x,v.y)});
  const result=run(source);
  console.log(angle,result.state,result.before,result.after);
  assert.equal(result.state,"ready");
  assert.ok(result.after>.978);
  if(!angle)assert.equal(result.after,1);
  const out=F.matrix(result.t,W,H);
  for(const [x,y] of [[95,136],[405,150],[147,238]]){
    assert.ok(F.error(out,{from:{x,y},to:F.map(m,{x,y})})<1.25);
  }
}
assert.deepEqual(target,original);
assert.equal(run(target).state,"same");
assert.equal(run(make(()=>true)).state,"opaque");
assert.equal(run(make(()=>false)).state,"sparse");
assert.equal(run(make((x,y)=>x<70)).state,"weak");
const circle=(x,y)=>(x-W/2)**2+(y-H/2)**2<90**2;
const sym=run(make((x,y)=>circle(x-10,y+4)),{target:make(circle)});
assert.equal(sym.state,"ambiguous");
assert.equal(sym.t,undefined);
console.log("Degenerate, opaque, partial and ambiguous cases passed");
