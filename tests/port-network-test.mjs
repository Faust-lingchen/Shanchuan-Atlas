import {chromium} from "playwright";
import assert from "node:assert/strict";
const browser=await chromium.launch({channel:"chrome",headless:true});
try{
const p=await browser.newPage({viewport:{width:1580,height:1010}});
await p.context().setOffline(true);
const ev=(f,a)=>p.evaluate(f,a),click=id=>p.click("#"+id,{timeout:9000}),net=()=>ev(()=>routes.settings().items);
const errs=[];p.on("pageerror",e=>{errs.push(e.message);console.error(e.stack)});
await p.goto(new URL("../dist/Shanchuan-Atlas-v4.12.0.html#trunk",import.meta.url).href);
await p.waitForSelector("#rbStart",{timeout:85000});
await ev(()=>{$("autoSave").checked=false;clearTimeout(saveTimer);hint("")});
await click("rbExit");
const select=(id,k)=>p.selectOption("#"+id,String(k)),num=()=>p.locator("#rbSeaPins button").count();
const start=async()=>{
 await click("rbStart");await p.waitForFunction(()=>$("rbBusy").hidden,null,{timeout:60000});
 assert(await p.isVisible("#rbResults"),await p.innerText("#hint"));
};
p.on("console",m=>{if(m.type()==="error")console.log(m.text().slice(0,200))});
const reset=async()=>ev(()=>{
 const x=w>>1,y=h>>1,ids=new Uint16Array(w*h);
 // Two towns on each bank. One existing port and an inland city.
 for(let i=0;i<ids.length;i++){
   const a=i%w-x,b=Math.floor(i/w)-y;
   mask[i]=model.mask[i]=Math.abs(a)>74?1:0;
   if(mask[i])ids[i]=a<0?1:2;
 }
 model.meters.fill(45);model.rivers=[];
 districts.reset({...districtData.serialize(ids),items:[{id:1,name:"West"},{id:2,name:"East"}]});
 const town=(name,u,v)=>placeArt.make({kind:"city",name,x:x+u+.5,y:y+v+.5});
 const towns=[town("A",-81,-56),town("B",-81,49),town("C",81,-50),town("D",81,57),town("Far",250,30)];
 towns[3].townKey="city-D";
 towns.push(placeArt.make({kind:"port",name:"D Quay",x:x+75.5,y:y+57.5,dock:[x+74.5,y+57.5],portOf:"city-D"}));
 studio.places.items=towns;
 const make=(id,kind,u)=>({...routeArt.fresh(kind,id),smooth:false,points:[[x+u+.5,y-120.5],[x+u+.5,y+120.5]]});
 // Multiple projected junctions on the same segment. Hidden rail on the east.
 const lines=[make(1,"road",-94),make(2,"rail",-99),make(3,"road",95),{...make(4,"rail",92),on:false}];
 routes.reset({items:lines});show("political");routes.refresh();
});
const state=()=>ev(()=>JSON.stringify([studio.places.items,routes.settings().items]));
const preview=async()=>{await click("rbOpen");await click("rbSea");await start()};
const stats=()=>p.innerText("#rbPortTotal");
await reset();const initial=await state();
await preview();assert.equal(await state(),initial);
assert.equal(await p.locator("#rbPortList input").count(),4);
assert.equal(await p.locator("#rtHandles [data-port-preview]").count(),3);
assert.match(await stats(),/建港 3 · 复用 1 · 新公路 4 · 新铁路 2/);
await click("rbNone");assert(await p.isDisabled("#rbApply"));assert.equal(await p.locator("#rbPortList input").count(),0);
await click("rbAll");
await p.click("#rbPortDetails summary");
const camera=await ev(()=>[zoom,left,topY]);
await p.locator("#rbPortList button").first().click();
assert.notDeepEqual(await ev(()=>[zoom,left,topY]),camera);
await click("rbFit");
await p.locator("#rbPortList label").filter({hasText:"A港"}).locator("input").uncheck();
assert.match(await stats(),/建港 2/);
await click("rbExit");assert.equal(await state(),initial);
await preview();await click("rbApply");
const built=await state();
const check=await ev(()=>{
 const places=studio.places.items,ports=places.filter(o=>o.kind==="port");
 const lines=routes.settings().items,roads=lines.filter(o=>o.kind!=="sea"),sea=lines.filter(o=>o.kind==="sea");
 const ctx=routePath.interchanges(lines,places,{W:w,H:h,land:mask});
 const links=ports.map(o=>ctx.links.get(o.dock.join())?.k===harbors.xy(o).join());
 const spurs=roads.slice(4);
 const good=spurs.every(o=>routePlanner.safe(o,{W:w,H:h,land:mask})&&
   roads.slice(0,4).some(t=>t.on&&t.kind===o.kind&&t.points.some(p=>routeArt.same(p,o.points.at(-1)))));
 const p=ports.find(t=>harbors.owner(t).name==="A");
 const [tripRoad,tripRail]=roads.slice(0,2).map(l=>{
   const ship=sea.find(o=>routeArt.same(p.dock,o.points[0])||routeArt.same(p.dock,o.points.at(-1)));
   const dest=routeArt.same(p.dock,ship.points[0])?ship.points.length-1:0;
   return routePath.shortest(lines,"mixed",{id:l.id,pos:0},{id:ship.id,pos:dest},{ctx,policy:"few"})?.changes;
 });
 return [ports.length,sea.length,spurs.length,links.every(Boolean),good,roads.slice(0,4).map(o=>o.points.length),
   ports.every(o=>harbors.valid(o)&&harbors.owner(o)),tripRoad,tripRail];
});
assert.deepEqual(check,[4,3,6,true,true,[4,4,4,2],true,1,1]);
await click("rtUndo");assert.equal(await state(),initial);
await click("rtRedo");assert.equal(await state(),built);
await preview();assert.match(await stats(),/建港 0 · 复用 4 · 新公路 0 · 新铁路 0/);
assert.ok(await p.isHidden("#rbApply")||await p.isDisabled("#rbApply"));await click("rbExit");
await click("rtUndo");assert.equal(await state(),initial);
// A sea-only run can later gain land connections without new sailings.
await click("rbOpen");await click("rbSea");await click("rbSeaPorts");
await start();await click("rbApply");assert.equal((await net()).length,7);
const old=await state();assert.deepEqual(JSON.parse(old)[0],JSON.parse(initial)[0]);
await click("rbOpen");await click("rbSea");await click("rbSeaPorts");await click("rbSeaRail");
await start();assert.equal(await p.locator("#rbRows .rbRow").count(),0);assert.match(await stats(),/新公路 4 · 新铁路 0/);
await click("rbApply");assert.equal((await net()).length,11);
assert.deepEqual((await net()).slice(4,7),JSON.parse(old)[1].slice(4));
await click("rtUndo");assert.equal(await state(),old);
await ev(()=>{placeSheet.layer("facility").locked=true;});
await preview();assert.match(await p.innerText("#rbPortNote"),/图层锁定/);
await click("rbExit");assert.equal(await state(),old);
assert.deepEqual(errs,[]);
}finally{await browser.close()}
