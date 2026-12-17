import {chromium} from "playwright";
import assert from "node:assert/strict";
const browser=await chromium.launch({channel:"chrome",headless:true});
try{
const p=await browser.newPage({viewport:{width:1580,height:930}});
await p.context().setOffline(true);
const ev=(f,a)=>p.evaluate(f,a),click=id=>p.click("#"+id,{timeout:9000}),net=()=>ev(()=>routes.settings().items);
const errs=[];p.on("pageerror",e=>{errs.push(e.message);console.error(e.stack)});
await p.goto(new URL("../dist/Shanchuan-Atlas-v4.12.0.html#trunk",import.meta.url).href);
await p.waitForSelector("#rbStart",{timeout:85000});
await ev(()=>{$("autoSave").checked=false;clearTimeout(saveTimer);hint("")});
await click("rbExit");

const fixture=async(count,style)=>ev(({count,style})=>{
  routes.reset({items:[]});
  const {items,grid}=districts.populationData(),{root}=districtData.graph(items);
  const rows=new Int32Array(w);let best=0,center,prev=0;
  for(let y=1;y<h;y++)for(let x=1;x<w;x++){
    const a=grid[w*y+x],c=root[a],i=y*w+x;
    if(x===1)prev=0;const before=rows[x];
    rows[x]=!mask[i]||!c?0:root[grid[i-1]]===c&&root[grid[i-w]]===c&&root[grid[i-w-1]]===c?
      1+Math.min(rows[x-1],before,prev||0):1;
    prev=before;
    if(rows[x]>best){best=rows[x];center=[x-best/2,y-best/2,c];}
  }
  const [X,Y,country]=center,r=best*.42,points=[];
  for(let i=0;i<count;i++){
    const angle=i*2*Math.PI/count;
    const [x,y]=style==="loop"?[X+r*Math.cos(angle),Y+r*Math.sin(angle)]:
      style==="trunk"?[X-r+2*r*i/(count-1),Y+4*Math.sin(i/4)]:
      [X-r+2*r*(i%Math.ceil(Math.sqrt(count)))/(Math.ceil(Math.sqrt(count))-1)+Math.sin(i*7),
       Y-r+2*r*Math.floor(i/Math.ceil(Math.sqrt(count)))/(Math.ceil(Math.sqrt(count))-1)+Math.sin(i*3)];
    points.push(routeArt.point(x,y));
  }
  studio.places.items=points.map(([x,y],i)=>placeArt.make({kind:i?"city":"capital",name:"City "+(i+1),x,y,size:10,autoHalo:true,
    siteRole:!i?"capital":i%11?"city":"centre",symbol:i%17?"auto":"port",popTarget:i<5?(5-i)*10000:100}));
  studio.places.visible=true;placeSheet.refresh();routes.refresh();
  return {country,best,points};
},{count,style});
const status=()=>ev(()=>["rbCount","rbGroups","rbTiers","rbSpine","rbNotice","rbProgress","hint"].map(id=>$(id).textContent.slice(0,110)));
const run=async()=>{
 const start=Date.now();await click("rbStart");await p.waitForFunction(()=>$("rbBusy").hidden,null,{timeout:130000});
 console.log(Date.now()-start,await status());assert(await p.isVisible("#rbResults"));assert(await p.isEnabled("#rbApply"));
};
const check=async({points,country},kind,national)=>ev(({points,country,kind,national})=>{
 const lines=routes.settings().items.filter(o=>o.kind===kind),pts=points.map(xy=>routePath.candidates(lines,xy)[0]);
 const {items,grid}=districts.populationData(),{root}=districtData.graph(items);
 const domain=mask.map((v,i)=>v&&(!national||root[grid[i]]===country)?1:0);
 return {count:lines.length,safe:lines.every(o=>routePlanner.safe(o,{land:domain,W:w,H:h})),
  served:pts.filter(t=>t?.d<.002&&routePath.shortest(lines,kind,pts[0],t)!=null).length,
  types:[...new Set(lines.map(o=>o.grade))],maxNodes:Math.max(...lines.map(o=>o.points.length))};
},{points,country,kind,national});

for(const [count,style,kind] of [[128,"nation","road"],[24,"loop","rail"],[32,"trunk","rail"],[64,"tree","road"]]){
 const f=await fixture(count,style);console.log(count,style,f.best,f.country);
 await click("rbOpen");if(kind==="rail")await click("rbRail");
 if(style==="nation"){
   await click("rbNational");await p.selectOption("#rbCountry",String(f.country));
   for(const size of [24,64,128]){
     await p.selectOption("#rbCoverage",String(size));assert.equal(await p.locator("#rbPins button").count(),size);
   }
   await p.locator("#rbPins button").first().click();assert.equal(await p.locator("#rbPins button").count(),127);
   await click("rbRestore");
   await ev(()=>{$("rbStart").click();$("rbCancel").click()});
   assert.deepEqual(await net(),[]);assert(await p.isVisible("#rbSetup"));
 }
 else{
   if(style==="loop")await click("rbRegional");
   await ev(()=>{for(let i=0;i<30&&!$("rbNearby").hidden;i++)$("rbNearby").click()});
 }
 console.log("selected",await p.locator("#rbPins button").count(),await p.textContent("#rbMethod"));
 assert.equal(await p.locator("#rbPins button").count(),count);
 if(style==="tree"){
   await p.selectOption("#rbStrategy","trunk");assert(await p.isDisabled("#rbStart"));
   await p.selectOption("#rbStrategy","cost");assert.equal(await p.locator("#rbPins button").count(),64);
 }
 if(style==="trunk"){
   await p.click("#rbEndpoints summary");await p.selectOption("#rbFrom","0");await p.selectOption("#rbTo","31");
   await p.locator("#rbVia button").nth(13).click();
 }
 await run();
 if(style==="nation"){
   const toggles=p.locator("#rbTiers button");assert.equal(await toggles.count(),3);
   await toggles.last().click();assert(await ev(()=>$("rbNotice").textContent.includes("未接入")));
   await toggles.last().click();
 }
 if(style==="loop")assert.equal(await p.locator("#rbItinerary b").count(),25);
 if(style==="trunk")assert.equal(await p.locator("#rbItinerary b").count(),32);
 await click("rbApply");const result=await check(f,kind,style==="nation");console.log(result);
 assert(result.safe&&result.served===count);
 await click("rtUndo");assert.equal((await net()).length,0);
}
assert.deepEqual(errs,[]);
}finally{await browser.close()}
