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
const select=(id,k)=>p.selectOption("#"+id,String(k));
const preview=async()=>{
 await click("rbStart");
 await p.waitForFunction(()=>$("rbBusy").hidden,null,{timeout:50000});
 assert(await p.isVisible("#rbResults"),await p.innerText("#hint"));
};
const chance=v=>ev(v=>{const r=$("rbChance");r.value=v;r.dispatchEvent(new Event("input"));},v);
const count=()=>p.locator(".rbAutoLine").count();
const open=async()=>{await click("rbOpen");await click("rbNational");await select("rbCountry",1);};
await ev(()=>{
 mask.fill(1);model.mask.fill(1);model.meters.fill(100);model.rivers=[];
 const x=w>>1,y=h>>1,grid=new Uint16Array(w*h);
 for(let i=0;i<grid.length;i++){
   const a=i%w;
   if(a===w-30){mask[i]=model.mask[i]=0;continue;}
   grid[i]=a<x-36?3:a<x?1:a<x+36?5:a<w-30?2:4;
 }
 const items=["A","B","C","D","A-1"].map((name,i)=>({id:i+1,name,parent:i===4?1:0}));
 districts.reset({...districtData.serialize(grid),items});
 studio.places.items=[[-16,-170],[11,174],[191,12]].map(([u,v],i)=>
   placeArt.make({kind:"city",name:"Town"+i,x:x+u,y:y+v,on:true}));
 const line=(id,kind,x0,on=true)=>({...routeArt.fresh(kind,id),smooth:false,on,points:[[x0,y-38],[x0,y+38]]});
 routes.reset({items:[line(1,"road",x+54),line(2,"road",x-50),line(3,"road",w-17),line(4,"rail",x+110,false)]});
 show("political");
});
const before=await net();
await open();
assert.equal(await p.inputValue("#rbChance"),"40");
await select("rbCountry",0);assert(!await p.isVisible("#rbChance"));
await select("rbCountry",1);await select("rbLinks",3);assert(!await p.isVisible("#rbChance"));
await select("rbLinks",0);assert(await p.isVisible("#rbChance"));
await chance(0);await preview();
assert.equal(await count(),0);assert.equal(await p.locator(".rbRow").count(),1);
await click("rbApply");const domestic=await net();assert.deepEqual(domestic.slice(0,4),before);
assert.equal(await ev(()=>routeArt.read(collectProject().studio.routes).neighborChance),0);
await click("rtUndo");await open();assert.equal(await p.inputValue("#rbChance"),"0");
await chance(100);await click("rbRail");await preview();
assert.equal(await count(),0); // A town and a disabled railway do not count.
await click("rbBack");await click("rbRoad");
const thresholds=await ev(()=>[2,3].map(id=>routeBorder.draw($("seed").value,1,id,"road")));
const mid=Math.floor((thresholds[0]+thresholds[1])/2);
assert(thresholds.some(v=>v<mid)&&thresholds.some(v=>v>=mid));
await chance(1);await preview();
assert.equal(await count(),0);
assert((await p.innerText("#rbAutoResult")).includes((Math.floor(Math.min(...thresholds))+1)+"%"));
await click("rbBack");
await chance(mid);await preview();assert.equal(await count(),1);
const expected=thresholds[0]<mid?"B":"C";
assert((await p.innerText(".rbAutoLine")).includes(expected));
await click("rbBack");await preview();assert((await p.innerText(".rbAutoLine")).includes(expected));
await click("rbBack");await chance(100);
// Intercept the first border job so cancellation happens during the second phase.
await ev(()=>{
 const original=roadGrowth.worker;
 roadGrowth.worker=(s,...args)=>{
   if(!s.auto)return original(s,...args);
   roadGrowth.worker=original;
   return {terminate(){document.body.dataset.cancelled="1"}};
 };
});
await click("rbStart");await p.waitForFunction(()=>$("rbProgress").textContent.includes("跨境"));
await click("rbCancel");assert.equal(await p.getAttribute("body","data-cancelled"),"1");
assert.deepEqual(await net(),before);
await ev(()=>{
 const original=roadGrowth.worker;
 roadGrowth.worker=(s,...args)=>{
   if(!s.auto)return original(s,...args);
   roadGrowth.worker=original;
   throw new Error("simulate a worker that cannot start");
 };
});
await preview();assert.equal(await count(),0);assert(await p.isEnabled("#rbApply"));
assert((await p.innerText("#rbAutoResult")).includes("已保留国内路网"));
await click("rbBack");
await preview();assert.equal(await count(),2);assert.deepEqual(await net(),before);
assert.equal(await p.locator(".rbRow").count(),3);
await p.uncheck(".rbRow[data-tier] input");
assert.equal(await p.locator(".rbAutoLine input:disabled").count(),2);
assert(await p.isDisabled("#rbApply"));await click("rbAll");
assert.equal(await p.locator(".rbAutoLine input:checked").count(),2);
await p.locator(".rbAutoLine input").first().uncheck();
await p.locator(".rbAutoLine input").last().uncheck();
await click("rbApply");assert.deepEqual(await net(),domestic);
await click("rtUndo");await open();await preview();
assert.equal(await count(),2);await click("rbApply");
const after=await net();
assert.equal(after.length,7);assert.deepEqual(after[2],before[2]);assert.deepEqual(after[3],before[3]);
assert(after.at(-1).points.length>domestic.at(-1).points.length,"the new domestic curve needs a shared junction");
assert(await ev(()=>{
 const lines=routeArt.read(collectProject().studio.routes).items;
 const q=o=>({id:o.id,pt:o.points[0],pos:0});
 const trip=routePath.shortest(lines,"road",q(lines[0]),q(lines[1]));
 return !!trip&&[5,6].every(id=>trip.legs.some(l=>l.o.id===id));
}));
await click("rtUndo");assert.deepEqual(await net(),before);
await click("rtRedo");assert.deepEqual(await net(),after);
await open();await preview();assert.equal(await count(),0);await click("rbExit");
// All domestic towns already on one line: no first-stage worker is needed.
await ev(()=>{
 const r=routes.settings();
 r.items=r.items.filter(o=>o.id<=4||o.id===7);
 routes.reset(r);routes.refresh();
});
await open();await preview();assert.equal(await count(),2);
assert.equal(await p.locator(".rbRow[data-tier]").count(),0);
await click("rbApply");assert.equal((await net()).length,7);
assert.deepEqual(errs,[]);
}finally{await browser.close()}