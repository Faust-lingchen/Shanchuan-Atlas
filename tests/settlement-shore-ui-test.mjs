import {chromium} from "playwright";
import assert from "node:assert/strict";
const browser=await chromium.launch({channel:"chrome",headless:true});
try{
 for(const lang of ["",".en"]){
   const p=await browser.newPage({viewport:{width:1560,height:950}});
   await p.context().setOffline(true);
   const errors=[];p.on("pageerror",e=>errors.push(e.stack));
   const ev=fn=>p.evaluate(fn),click=id=>p.click("#"+id,{timeout:9000});
   await p.goto(new URL("../dist/Shanchuan-Atlas-v4.12.0"+lang+".html#settlements",import.meta.url).href);
   await p.waitForSelector("#stPreview",{timeout:90000});
   await ev(()=>{$("autoSave").checked=false;clearTimeout(saveTimer);hint("");});
   await p.fill("#stCount","45");await click("stPreview");await click("stApply");
   const wet=await ev(()=>{
     const c=document.createElement("canvas").getContext("2d"),paths=model.rivers.map(r=>new Path2D(ribbon(r)));
     const check=o=>paths.some(path=>c.isPointInPath(path,o.x,o.y));
     const out=studio.places.items.filter(o=>check(o)||!mask[Math.floor(o.y)*w+Math.floor(o.x)]);
     return [paths.length,studio.places.items.length,out.length];
   });
   assert.ok(wet[0]>0);assert.deepEqual(wet.slice(1),[45,0]);
   await click("stUndo");await click("stBack");
   // Seed a city on a real rendered river and confirm a protected neighbour stays put.
   const before=await ev(()=>{
     const {grid,items}=districts.populationData(),water=channelPixels();
     const data=settlementModel.field(model,population.settings(),grid,items,[],water);
     for(let i=0;i<water.length;i++){
       if(!mask[i]||water[i]<200||!grid[i])continue;
       const o=placeArt.make({x:i%w+.5,y:Math.floor(i/w)+.5,name:"Saved name",kind:"city",siteRole:"city",size:13,alias:"A"});
       const locked=placeArt.make({...o,name:"Fixed name",siteLocked:true});
       const test=settlementModel.repair(data,[o,locked]);
       if(test.batch.length!==1)continue;
       studio.places.items=[o,locked];placeSheet.refresh();
       return {list:structuredClone(studio.places.items),region:grid[i]};
     }
     throw Error("No usable river fixture");
   });
   await click("stOpen");await p.selectOption("#stMode","repair");
   assert.ok(await p.isHidden("#stGeneration"));
   await click("stPreview");
   assert.equal(await p.textContent("#stAdded"),"1");assert.equal(await p.textContent("#stKept"),"1");
   assert.equal(await p.textContent("#stRemoved"),"0");
   assert.deepEqual(await ev(()=>collectProject().studio.places.items),before.list);
   assert.ok(await p.locator("#stMarks [stroke-dasharray]").count()>0);
   await click("stCancel");assert.deepEqual(await ev(()=>studio.places.items),before.list);
   await click("stPreview");await click("stApply");
   const after=await ev(()=>{
     const list=studio.places.items,o=list[0],i=Math.floor(o.y)*w+Math.floor(o.x);
     return {list,region:districts.populationData().grid[i],safe:!!mask[i]&&!channelPixels()[i]};
   });
   assert.equal(after.region,before.region);assert.equal(after.safe,true);
   assert.deepEqual(after.list[1],before.list[1]);
   assert.notDeepEqual(after.list[0],before.list[0]);
   assert.deepEqual({...after.list[0],x:before.list[0].x,y:before.list[0].y},before.list[0]);
   await click("stUndo");assert.deepEqual(await ev(()=>studio.places.items),before.list);
   for(const width of [360,830,1600]){
     await p.setViewportSize({width,height:840});await p.waitForTimeout(80);
     assert.ok(await ev(()=>["settlements","panelScroll","stInspect"].every(id=>$(id).scrollWidth<=$(id).clientWidth+1)));
   }
   await p.selectOption("#stMode","fill");assert.ok(await p.isVisible("#stGeneration"));
   assert.deepEqual(errors,[]);await p.close();
 }
}finally{await browser.close();}
