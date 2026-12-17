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
const run=async()=>{
 await click("rbStart");await p.waitForFunction(()=>$("rbBusy").hidden,null,{timeout:120000});
 console.log(await ev(()=>["rbBorderInfo","rbGroups","rbNotice","rbInfo","rbProgress","hint"].map(id=>$(id).textContent.slice(0,170))));
 assert(await p.isVisible("#rbResults"));assert(await p.isEnabled("#rbApply"));
};

await ev(()=>{
 // The only land border of A is its province's boundary with B. A wet
 // channel separates B from C. Keep this synthetic fixture in memory.
 mask.fill(1);model.mask.fill(1);model.meters.fill(100);model.rivers=[];
 const x=w>>1,y=h>>1,ids=new Uint16Array(w*h);
 for(let i=0;i<ids.length;i++){
   const a=i%w;
   if(a===w-18){mask[i]=model.mask[i]=0;continue;}
   ids[i]=a<x-80?1:a<x?4:a<w-18?2:3;
 }
 const items=["A","B","C","A-1"].map((name,i)=>({id:i+1,name,parent:i===3?1:0}));
 districts.reset({...districtData.serialize(ids),items});
 studio.places.items=[placeArt.make({kind:"city",name:"B1",x:x+35,y:y-2,on:true})];
 const fresh=(id,kind,points)=>({...routeArt.fresh(kind,id),smooth:false,points});
 const road=fresh(1,"road",[[x-25,y-132],[x-25,y+130]]);
 const other=fresh(2,"road",[[x+35,y-2],[x+112,y-2]]);
 const railway=fresh(3,"rail",[[x-110,y+60],[x-22,y+60]]);
 routes.reset({items:[road,other,railway]});show("political");
});
const select=(id,k)=>p.selectOption("#"+id,String(k));
const open=async()=>{await click("rbOpen");await click("rbBorder");await select("rbHome",1)};
await open();
assert.deepEqual(await ev(()=>[...$("rbPeer").options].map(o=>o.value)),["2"]);
await select("rbHome",3);assert(await p.isDisabled("#rbStart"));
await select("rbHome",1);await click("rbRail");
await click("rbTowns");assert(await p.isDisabled("#rbStart"));await click("rbTowns");
await run();assert.match(await p.innerText("#rbInfo"),/接入城镇/);
await click("rbBack");await click("rbRoad");
const before=await net();
await run();assert.deepEqual(before,await net());
await click("rbApply");
const after=await net();
assert.equal(after.length,4);
assert.deepEqual(after[2],before[2]);assert.equal(after[0].points.length,3);
assert.deepEqual(after[3].points[0],after[0].points[1]);
assert.deepEqual(after[3].points.at(-1),after[1].points[0]);
const trip=await ev(()=>{
 const routesInFile=routeArt.read(collectProject().studio.routes).items;
 const q=(o,i)=>({id:o.id,pt:o.points[i],pos:i});
 return routePath.shortest(routesInFile,"road",q(routesInFile[0],0),q(routesInFile[1],1)).legs.map(l=>l.o.id);
});
assert.deepEqual(trip,[1,4,2]);
await click("rtUndo");assert.deepEqual(await net(),before);
await click("rtRedo");assert.deepEqual(await net(),after);
await open();assert(await p.isDisabled("#rbStart"));await select("rbHome",2);await select("rbPeer",1);
assert(await p.isDisabled("#rbStart"));
await click("rbNational");await click("rbNetwork");
assert(await p.isVisible("#rbPlaces"));await click("rbExit");
assert.deepEqual(await ev(()=>{
 const field={land:new Uint8Array(50).fill(1),W:10,H:5},grid=field.land.map((v,i)=>i%10<5?1:2);
 const s={field,pair:{home:{id:1},peer:{id:2}},owners:{grid,root:[0,1,2,3]}};
 const pass=points=>!!routeBorder.crossing(s,{...routeArt.fresh("road",9),smooth:false,points});
 const p=[[2,2],[8,2]];
 const single=pass(p),weave=pass([[2,1],[7,1],[2,2],[8,3]]);
 grid[24]=3;const third=pass(p);grid[24]=1;field.land[23]=0;
 return [single,weave,third,pass(p)];
}),[true,false,false,false]);
// Exclude projections inside bridge/tunnel spans, even for the closest portal.
assert(await ev(()=>{
  const s={field:{W:w,H:h,land:mask},items:routes.settings().items.slice(0,2).map((o,i)=>({
    ...o,works:[{from:0,to:o.points.length-1,kind:i?"bridge":"tunnel"}]
  })),kind:"road",pins:[]};
  routeBorder.choose(s,true);
  const candidates=routeBorder.prepare(s);
  return candidates.length>0&&candidates.every(e=>e.contacts.every(c=>c.pos===0||c.pos===s.items[c.id-1].points.length-1));
}));
assert.deepEqual(errs,[]);
}finally{await browser.close()}
