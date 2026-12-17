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
const draft=()=>ev(()=>routes.settings().draft?.points||[]);
const screen=q=>ev(([x,y])=>{const r=canvas.getBoundingClientRect();return [r.left+x*r.width/w,r.top+y*r.height/h]},q);
const selectCity=async name=>{
 const key=await p.locator("#rtBerths option").evaluateAll((options,name)=>options.find(o=>o.textContent.split(" · ")[0]===name)?.value,name);
 assert.ok(key);await p.selectOption("#rtBerths",key);
};
const draw=()=>p.click('[data-route-kind="sea"]');
const sites=original.map(o=>[o.x,o.y]);
await click("fit");
const a=await screen(sites[0]),b=await screen(sites[1]);
await draw();
assert.equal(await p.locator("#rtBerths option").count(),6);
await p.mouse.move(...a);
assert.match(await p.innerText("#rtStatus"),/停靠/);
await p.mouse.click(...a);
assert.equal(await p.innerText("#rtFromSea"),"A");
assert.deepEqual((await draft())[0],[sites[0][0]+4,sites[0][1]]);
const layer=await p.locator("#rtHandles [data-berth]").first().elementHandle();
await p.mouse.move(...b);
assert.ok(await layer.evaluate(n=>n.isConnected));
await p.mouse.click(...b);
await p.waitForFunction(()=>!$("rtFinish").disabled);
assert.ok((await draft()).length>2);
assert.equal(await p.innerText("#rtToSea"),"B");
await click("rtBack");assert.equal((await draft()).length,1);
await selectCity("D");
await p.waitForFunction(()=>!$("rtBerths").disabled);
assert.equal((await draft()).length,1);
assert.match(await p.innerText("#hint"),/连续水路/);
await selectCity("B");
await p.waitForFunction(()=>!$("rtFinish").disabled);
await click("rtFinish");const [first]=await net();
assert.equal(first.name,"A — B");
assert.equal(first.points.at(-1)[0],sites[1][0]-4);
assert.ok(await ev(()=>{
 const o=routes.settings().items[0],water={W:w,H:h,land:mask.map(m=>1-m)};
 const road={...routeArt.fresh("road",2),points:[[1,1],...studio.places.items.slice(0,2).map(o=>[o.x,o.y])]};
 const ctx=routePath.interchanges([road,o],studio.places.items,{W:w,H:h,land:mask});
 return routeSea.valid({water},o,[o.points[0],o.points.at(-1)])&&ctx.links.size===2&&
   !routes.svg().includes("data-berth")&&routeArt.read(routes.settings()).items[0].points.length===o.points.length;
}));
// A drag into the dry island must keep both ports and the original curve.
await p.mouse.move(...await screen(first.points[0]));await p.mouse.down();
await p.mouse.move(...await screen([sites[0][0]+149,sites[0][1]]),{steps:6});await p.mouse.up();
assert.deepEqual(await net(),[first]);assert.match(await p.innerText("#hint"),/已还原/);
await draw();await selectCity("A");
const coast=await draft();assert.deepEqual(coast[0],first.points[0]);
await p.mouse.click(...await screen(sites[5]));
assert.deepEqual(await draft(),coast);
// Waypoints stay exactly where placed across a detour and a single undo.
await p.mouse.click(...await screen([sites[0][0]+45,sites[0][1]+28]));
const via=await draft();assert.equal(via.length,2);
await selectCity("B");await p.waitForFunction(()=>!$("rtBerths").disabled);
assert.ok((await draft()).length>3);assert.deepEqual((await draft()).slice(0,2),via);
await click("rtBack");assert.deepEqual(await draft(),via);
await click("rtCancel");await draw();
await selectCity("D");await selectCity("E");await click("rtFinish");
assert.equal((await net()).length,2);
await click("rtUndo");assert.deepEqual(await net(),[first]);
await draw();await click("rtCoast");
await p.mouse.click(...a);assert.ok(Math.abs((await draft())[0][0]-sites[0][0])<2);
await click("rtCancel");await draw();await click("rtCoast");
await click("rtBrush");await p.mouse.move(...a);await p.mouse.down();
await p.mouse.move(...b,{steps:14});await p.mouse.up();
await p.waitForFunction(()=>routes.settings().items.length===2,null,{timeout:8000});
assert.ok(await ev(()=>routePlanner.safe(routes.settings().items[1],{W:w,H:h,land:mask.map(v=>1-v)})));
assert.deepEqual(await ev(()=>studio.places.items),original);
assert.deepEqual(errs,[]);
}finally{await browser.close()}
