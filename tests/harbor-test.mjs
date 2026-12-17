import {chromium} from "playwright";
import assert from "node:assert/strict";
const browser=await chromium.launch({channel:"chrome",headless:true});
try{
 const p=await browser.newPage({viewport:{width:1550,height:985}});
 const errs=[];p.on("pageerror",e=>{errs.push(e.message);console.error(e.stack)});
 await p.context().setOffline(true);
 const ev=(f,a)=>p.evaluate(f,a),click=id=>p.click("#"+id,{timeout:5000});
 const items=()=>ev(()=>studio.places.items),net=()=>ev(()=>routes.settings().items);
 const screen=xy=>ev(([x,y])=>{const r=canvas.getBoundingClientRect();return [r.left+x*r.width/w,r.top+y*r.height/h]},xy);
 const port=async()=> (await items()).find(o=>o.kind==="port");
 const edit=async()=>{
   if(await ev(()=>pane!=="routes"))await p.click("[data-pane=routes]");
   await click("rtPorts");
   await p.selectOption("#hpList","2");
 };
 try{
 await p.goto(new URL("../dist/Shanchuan-Atlas-v4.12.0.html",import.meta.url).href);
 await p.waitForFunction(()=>model&&!worker&&!dirtyMap,null,{timeout:75000});
 const [X,Y]=await ev(()=>{
   $("autoSave").checked=false;clearTimeout(saveTimer);
   const ids=new Uint16Array(w*h),x=w>>1,y=h>>1;
   for(let i=0;i<ids.length;i++){
     const u=i%w-x,v=Math.floor(i/w)-y;
     const sea=Math.abs(u)<110,lake=u>=-151&&u<=-140&&Math.abs(v)<17;
     mask[i]=model.mask[i]=sea||lake?0:1;
     if(mask[i])ids[i]=u<0?1:2;
   }
   model.rivers=[];model.meters.fill(35);
   districts.reset({...districtData.serialize(ids),items:[{id:1,name:"West"},{id:2,name:"East"}]});
   studio.places.items=[-132,116].map((a,i)=>placeArt.make({kind:"city",name:i?"East":"West",x:x+a+.5,y:y+.5}));
   routes.reset({items:[]});show("political");return [x,y];
 });
 await p.click("[data-pane=routes]");await click("rtPorts");
 await p.selectOption("#hpOwner","0");await click("hpFind");
 assert.equal(await p.locator("#hpChoices button").count(),3);
 assert.equal(await p.locator("[data-harbor]").count(),3);
 await p.click('[data-harbor="1"] text');
 assert.equal(await p.getAttribute("#hpChoices button:nth-child(2)","aria-pressed"),"true");
 await p.click('[data-harbor="0"] text');
 assert.equal(await ev(()=>placeSheet.political().includes("data-harbor")),false);
 await click("hpApply");
 const base=await port();assert.equal(base.x,X-109.5);assert.equal(base.dock[0],X-108.5);
 assert.equal((await items())[0].townKey,base.portOf);assert.ok(base.portOf);
 assert.equal(await ev(()=>harbors.owner(studio.places.items[2]).name),"West");
 assert.equal(await ev(()=>placeSheet.political().includes("data-harbor")),false);
 await click("pnUndo");assert.equal((await items()).length,2);
 await click("pnRedo");assert.deepEqual(await port(),base);
 for(const [btn,kind] of [["hpRoad","road"],["hpRail","rail"]]){
   await click(btn);await p.waitForFunction(()=>!$("rbApply").disabled&&!$("rbApply").hidden&&$("rbApply").offsetWidth,null,{timeout:12000});
   await click("rbApply");
   const last=(await net()).at(-1);
   assert.equal(last.kind,kind);assert.ok(last.points.some(q=>q[0]===base.x&&q[1]===base.y));
   await edit();
 }
 await click("hpSea");
 assert.deepEqual(await ev(()=>routes.settings().draft.points),[base.dock]);
 const ends=await ev(()=>[...$("rtBerths").options].map(o=>o.textContent));
 assert.ok(ends.includes("East")&&!ends.includes("West"));
 await p.selectOption("#rtBerths",String(ends.indexOf("East")-1));await click("rtFinish");
 const before=await net();assert.equal(before.length,3);
 const links=()=>ev(()=>{
   const l=routes.settings().items,t=studio.places.items;
   const ctx=routePath.interchanges(l,t,{W:w,H:h,land:mask});
   return [ctx.links.get(t[2].dock.join())?.k,...l.slice(0,2).map(o=>routePath.shortest(l,"mixed",
     {id:o.id,pos:o.points.findIndex(q=>q[0]===t[0].x)},{id:l[2].id,pos:1},{ctx,policy:"few"})?.changes)];
 });
 assert.deepEqual(await links(),[[base.x,base.y].join(),1,1]);
 await edit();await click("fit");
 await click("pnMove");await p.mouse.click(...await screen([X-110,Y+9]));
 const moved=await port();assert.notEqual(moved.y,base.y);
 assert.deepEqual(await links(),[[moved.x,moved.y].join(),1,1]);
 assert.deepEqual((await net())[2].points[0],moved.dock);
 await click("pnUndo");assert.deepEqual(await net(),before);assert.deepEqual(await port(),base);
 await click("pnRedo");assert.deepEqual(await port(),moved);
 await p.click("[data-pane=routes]");await click("rtUndo");assert.deepEqual(await port(),base);assert.deepEqual(await net(),before);
 await click("rtRedo");assert.deepEqual(await port(),moved);
 await edit();
 await p.mouse.move(...await screen([moved.x,moved.y]));await p.mouse.down();
 await p.mouse.move(...await screen([X-110,Y+18]),{steps:6});await p.mouse.up();
 const dragged=await port();assert.notEqual(dragged.y,moved.y);
 assert.deepEqual((await net())[2].points[0],dragged.dock);
 await click("pnMove");await p.mouse.click(...await screen([X,Y]));
 assert.deepEqual(await port(),dragged);await p.keyboard.press("Escape");
 const after=await net();
 assert.deepEqual(await ev(()=>{
   const json=JSON.stringify(collectProject().studio);
   const doc=JSON.parse(json);places.reset(doc.places);routes.reset(doc.routes);
   const o=studio.places.items[2];
   return [harbors.owner(o)?.name,harbors.valid(o),o.dock];
 }),["West",true,dragged.dock]);
 assert.deepEqual(await net(),after);
 await edit();await p.selectOption("#hpOwner","");assert.equal((await port()).portOf,undefined);
 await click("pnUndo");assert.equal((await port()).portOf,base.portOf);
 assert.deepEqual(errs,[]);
 }catch(e){
   console.error(await ev(()=>[pane,$("hint").textContent,$("hpStatus").textContent,$("pnHint").textContent,routes.settings().items.length]));
   await p.screenshot({path:"harbor-failure.png"});throw e;
 }
}finally{await browser.close()}
