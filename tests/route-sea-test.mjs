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
const original=await ev(()=>{
 // Ports on opposite sides of an island, plus a landlocked lake.
 const ids=new Uint16Array(w*h),x=w>>1,y=h>>1;
 for(let i=0;i<ids.length;i++){
   const u=i%w-x,v=Math.floor(i/w)-y;
   const sea=Math.abs(u)<=145&&!(Math.abs(u)<51&&Math.abs(v)<87),lake=u>=-310&&u<=-250&&Math.abs(v)<=40;
   mask[i]=model.mask[i]=sea||lake?0:1;
   if(mask[i])ids[i]=u<0?1:2;
 }
 model.rivers=[];model.meters.fill(120);
 districts.reset({...districtData.serialize(ids),items:[{id:1,name:"West"},{id:2,name:"East"}]});
 studio.places.items=[[-149,0,"A"],[149,0,"B"],[148,160,"C"],[-314,0,"D"],[-246,0,"E"],[-420,0,"F"]].map(
   ([a,b,name])=>placeArt.make({kind:name==="A"?"port":"city",symbol:["A","C"].includes(name)?"auto":"port",name,x:x+a+.5,y:y+b+.5,on:true}));
 routes.reset({items:[]});show("political");routes.refresh();
 return studio.places.items;
});
const open=async()=>{await click("rbOpen");await click("rbSea")};
await open();assert.equal(await num(),3);
await select("rbSeaCountry",1);assert.equal(await num(),1);assert(await p.isDisabled("#rbStart"));
await select("rbSeaCountry",0);await select("rbSeaSource","ports");assert.equal(await num(),2);
await click("rbRail");assert(await p.isVisible("#rbClass"));await click("rbSea");
await select("rbSeaSource","ports");await start();
assert.match(await p.innerText("#rbInfo"),/跨国/);
assert.equal(await p.locator(".rbRow").count(),1);
await click("rbNone");assert(await p.isDisabled("#rbApply"));await click("rbAll");
assert.deepEqual(await net(),[]);
await click("rbApply");
const first=await net();
assert.equal(first.length,1);assert.equal(first[0].kind,"sea");
assert(first[0].points.length>2);assert(first[0].points.some(q=>Math.abs(q[1]-(original[0].y-.5))>=87));
assert.deepEqual(await ev(()=>studio.places.items),original);
assert(await ev(()=>{
 const l=routes.settings().items[0],water=mask.map(v=>1-v);
 const raw={...l,points:[l.points[0],l.points.at(-1)]};
 const f={W:w,H:h,land:water};
 return routePlanner.safe(l,f)&&!routeSea.valid({water:f},raw,raw.points)&&
   !seaSegment([.5,.5],[1.5,1.5],{W:2,H:2,land:[1,0,0,1]},routePlanner.visitCells);
}));
await click("rtUndo");assert.equal((await net()).length,0);
await click("rtRedo");assert.deepEqual(await net(),first);
await open();await select("rbSeaSource","ports");await start();
assert.equal(await p.locator(".rbRow").count(),0);assert.match(await p.innerText("#rbNotice"),/无需新建/);
await click("rbExit");await click("rtUndo");await open();
await click("rbSeaLake");assert.equal(await num(),5);
await select("rbSeaPlan","order");await start();
assert.match(await p.innerText("#rbGroups"),/分为 2 组/);
assert.equal(await p.locator(".rbRow").count(),3);
await click("rbApply");
const all=await net();assert.deepEqual(all.map(o=>o.name),["A — B","B — C","D — E"]);
assert.equal(all[2].grade,"ferry");
assert.deepEqual(all[0].points.at(-1),all[1].points[0]);
assert(await ev(()=>{
 const lines=routeArt.read(collectProject().studio.routes).items;
 const pin=(o,pos)=>({id:o.id,pos,pt:o.points[pos]});
 const [a,b,c]=lines,d=pin(a,0),end=pin(b,b.points.length-1);
 const path=routePath.shortest(lines,"sea",d,end);
 return path?.legs.length===2&&!routePath.shortest(lines,"sea",d,pin(c,0))&&
  lines.every(o=>routePlanner.safe(o,{W:w,H:h,land:mask.map(v=>1-v)}));
}));
await click("rqOpen");assert.equal(await p.getAttribute("[data-travel=sea]","aria-pressed"),"true");
const choose=async name=>{
 if(!await p.isVisible("#rqSearch"))await p.click("#rqPlaces summary");
 await p.fill("#rqSearch",name);await p.locator("#rqCities button").first().click();
};
await choose("A");await choose("C");assert(await p.isVisible("#rqResult"));
await click("rqB");await choose("E");assert(await p.isVisible("#rqBad"));assert(!await p.isVisible("#rqInspect"));
await click("rqExit");
await open();await select("rbSeaSource","manual");assert.equal(await num(),0);
const pick=async name=>{
 const [x,y]=await ev(name=>{
   const p=studio.places.items.find(o=>o.name===name),r=canvas.getBoundingClientRect();
   return [r.left+p.x*r.width/w,r.top+p.y*r.height/h];
 },name);
 await p.mouse.click(x,y);
};
await pick("C");await pick("A");assert.equal(await num(),2);
await click("rbSeaLake");assert.equal(await num(),2);
await select("rbSeaPlan","order");await start();
assert.match(await p.innerText("#rbRows"),/C港 — A/);
assert.ok(await ev(()=>studio.places.items.some(o=>o.name==="C港"&&harbors.owner(o)?.name==="C")));
await click("rbBack");await pick("A");assert.equal(await num(),1);
await click("rbRoad");assert(await p.isVisible("#rbNetwork"));
await click("rbSea");await select("rbSeaPlan","mesh");await select("rbSeaMargin",2);
await ev(()=>{$("rbStart").click();$("rbCancel").click()});
assert(await p.isVisible("#rbSetup"));assert.deepEqual(await net(),all);
assert.deepEqual(errs,[]);
}finally{await browser.close()}