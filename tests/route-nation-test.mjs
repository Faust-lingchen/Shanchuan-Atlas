import {chromium} from "playwright";
import assert from "node:assert/strict";
const browser=await chromium.launch({channel:"chrome",headless:true});
try{
const p=await browser.newPage({viewport:{width:1580,height:930}});
await p.context().setOffline(true);
const ev=(f,a)=>p.evaluate(f,a),click=id=>p.click("#"+id,{timeout:9000}),net=()=>ev(()=>routes.settings().items);
const errs=[];p.on("pageerror",e=>{errs.push(e.message);console.error(e.stack)});
await p.goto(new URL("../dist/Shanchuan-Atlas-v4.12.0.html#national",import.meta.url).href);
await p.waitForSelector("#rbStart",{timeout:85000});
await ev(()=>{$("autoSave").checked=false;clearTimeout(saveTimer);hint("")});
await click("rbExit");

const status=()=>ev(()=>["rbCount","rbGroups","rbTiers","rbSpine","rbNotice","rbProgress","hint"].map(id=>$(id).textContent.slice(0,110)));
const run=async()=>{
 const start=Date.now();await click("rbStart");await p.waitForFunction(()=>$("rbBusy").hidden,null,{timeout:130000});
 console.log(Date.now()-start,await status());assert(await p.isVisible("#rbResults"));assert(await p.isEnabled("#rbApply"));
};
const check=async({points,country},kind,national)=>ev(({points,country,kind,national})=>{
 const lines=routes.settings().items.filter(o=>o.kind===kind),pts=points.map(xy=>routePath.candidates(lines,xy)[0]);
 const {items,grid}=districts.populationData(),{root}=districtData.graph(items);
 const domain=mask.map((v,i)=>v&&(!national||root[grid[i]]===country)?1:0);
 return {count:lines.length,safe:lines.every(o=>routePlanner.safe({...o,works:[]},{land:domain,W:w,H:h})),
  served:pts.filter(t=>t?.d<.002&&routePath.shortest(lines,kind,pts[0],t)!=null).length,
  types:[...new Set(lines.map(o=>o.grade))],maxNodes:Math.max(...lines.map(o=>o.points.length))};
},{points,country,kind,national});

const stations=()=>p.locator("#rbPins button").count();
await click("rbOpen");await click("rbNational");
assert.equal(await stations(),32);
const points=await ev(()=>studio.places.items.map(o=>[o.x,o.y]));
await run();await click("rbApply");const first=await net();
const report=await check({points,country:3},"road",true);
assert(report.safe&&report.served===32,JSON.stringify(report));
assert.deepEqual([...new Set(first.map(o=>o.netTier))].sort(),[0,1,2]);
assert.deepEqual(report.types.sort(),["express","local","regional","road","trunk"]);
assert(first.length<31);
await click("rbOpen");await click("rbNational");assert(await p.isChecked("#rbReuse"));
await click("rbStart");await p.waitForFunction(()=>$("rbBusy").hidden);
assert(await p.isVisible("#rbResults"));assert.equal(await p.locator("#rbRows .rbRow").count(),0);
assert.match(await p.textContent("#rbGroups"),/已全部连通/);await click("rbExit");
assert.deepEqual(await net(),first);
// A detached island must remain a separate group until water is explicitly enabled.
await ev(()=>{routes.reset({items:[]});routes.refresh()});
const island=await ev(({country,count})=>{
  const {grid,items}=districts.populationData(),M=settlementModel;
  const field=M.field(model,population.settings(),grid,items,[],model.rivers?.length?channelPixels():null);
  const {batch}=M.generate(field,[],M.settings({count,seed:"Atlas-five",density:78}),country);
  studio.places.items=batch.map((p,i)=>placeArt.make({...p,...M.symbols[p.siteRole],name:"城镇 "+(i+1),autoHalo:true,size:p.kind==="capital"?15:10,popTarget:i<5?(5-i)*160000:8000+((i*5032)%14000)}));
  studio.places.visible=true;placeSheet.refresh();routes.refresh();
  return batch.map(o=>[o.x,o.y]);
},{count:128,country:4});
assert.equal(island.length,128);
await click("rbOpen");await click("rbRail");await click("rbNational");await p.selectOption("#rbCountry","4");await p.selectOption("#rbStations","all");
// Rain and biome changes alter settlement rankings. Independently flood
// the domestic land from the capital and verify the actual detached towns.
const isolated=await ev(()=>{
  const {grid,items}=districts.populationData(),{root}=districtData.graph(items);
  const idx=p=>Math.floor(p.y)*w+Math.floor(p.x),towns=studio.places.items;
  const seen=new Uint8Array(w*h),queue=[];
  function visit(i){
    if(mask[i]&&!seen[i]&&root[grid[i]]===4){seen[i]=1;queue.push(i);}
  }
  visit(idx(towns.find(p=>p.kind==="capital")));
  for(const i of queue){
    if(i%w)visit(i-1);
    if(i%w<w-1)visit(i+1);
    visit(i-w);visit(i+w);
  }
  return towns.filter(p=>!seen[idx(p)]).map(p=>p.name).sort();
});
assert(isolated.length>0&&isolated.length<island.length/2);
await run();assert.match(await p.textContent("#rbGroups"),/分为 2 组/);
assert.deepEqual((await p.textContent("#rbNotice")).match(/城镇 [0-9]+/g)?.sort(),isolated);
await click("rbBack");await p.check("#rbWet");await run();assert.match(await p.textContent("#rbGroups"),/已全部连通/);
await click("rbApply");
const wet=await check({points:island,country:4},"rail",true);
assert.equal(wet.served,128);assert.equal(wet.safe,false);
assert(await ev(()=>{
 const {grid,items}=districts.populationData(),{root}=districtData.graph(items);
 const domain=mask.map((m,i)=>!m||root[grid[i]]===4?1:0);
 return routes.settings().items.every(o=>routePlanner.safe({...o,works:[]},{W:w,H:h,land:domain}));
}));
await click("rtUndo");assert.equal((await net()).length,0);
await click("rbOpen");await click("rbNational");await p.selectOption("#rbCountry","2");assert(await p.isDisabled("#rbStart"));
await click("rbCreateCities");await p.waitForSelector("#stScope");assert.equal(await p.inputValue("#stScope"),"2");
assert.deepEqual(errs,[]);
console.log("Domestic routes, province ownership, islands, reuse and settlement handoff OK");
}finally{await browser.close()}
