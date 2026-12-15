import {clickExport,openExports} from "./helpers/exports.mjs";
import {chromium} from 'playwright';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const b=await chromium.launch({channel:"chrome",headless:true});
const p=await b.newPage({viewport:{width:1520,height:960},acceptDownloads:true});
p.setDefaultTimeout(15000);
const errors=[];
p.on("pageerror",e=>{errors.push(e.message);console.log("ERROR",e.message.slice(0,200))});
p.on("console",e=>{if(e.type()==="error")console.log(e.text().slice(0,150));});
const ev=(fn,arg)=>p.evaluate(fn,arg), click=s=>p.click(s), pane=k=>click('[data-pane="'+k+'"]');
const input=(s,v,evt="change")=>p.locator(s).evaluate((el,[v,evt])=>{el.value=v;el.dispatchEvent(new Event(evt,{bubbles:true}));},[v,evt]);
const saveAs=async(s,file)=>{
 const [d]=await Promise.all([p.waitForEvent("download"),clickExport(p,s)]);
 await d.saveAs(file);assert(fs.statSync(file).size>100);
};
const wait=()=>p.waitForFunction(()=>model&&!worker&&!dirtyMap);
const snap=()=>ev(async()=>{
 let out=[];
 for(const k of Object.keys(grids)){
 const buf=k==="locks"?locks:model[k];out.push(Array.from(new Uint32Array(await crypto.subtle.digest("SHA-256",buf))));
 }
 return [out,JSON.stringify(model.rivers).length,JSON.stringify(studio),profile,$("mapKm").value];
});
try {
 await p.goto(new URL("../dist/Shanchuan-Atlas-v4.10.0.html",import.meta.url).href);
 await wait();
 assert(await ev(()=>model.meters instanceof Float32Array&&model.rivers.every(validPath)));
 await click('[data-tab="relief"]'); await pane("sculpt");
 const [ox,oy,k,x,y]=await ev(()=>{
  const rect=canvas.getBoundingClientRect();
  for(let y=280;y<550;y+=15)for(let x=250;x<1000;x+=15){
    let ok=true;for(let v=y-70;v<=y+70;v++)for(let u=x-70;u<=x+70;u++)if(!mask[v*w+u])ok=false;
    if(ok)return [rect.x,rect.y,rect.width/w,x,y];
  }
 });
 const point=(x,y)=>[ox+(x+.5)*k,oy+(y+.5)*k];
 const touch=(x,y)=>p.mouse.click(...point(x,y)),drag=async(a,b,c,d)=>{
  await p.mouse.move(...point(a,b));await p.mouse.down();await p.mouse.move(...point(c,d),{steps:5});await p.mouse.up();
 };
 const getZ=()=>ev(([x,y])=>model.meters[y*w+x],[x,y]);
 const startZ=await getZ(),initial=await snap();
 await touch(x,y);const high=await getZ();assert(high>startZ);
 await click('#sculpt [data-act="undo"]');assert.deepEqual(await snap(),initial);
 await click('#sculpt [data-act="redo"]');assert.equal(await getZ(),high);
 await click('[data-edit="box"]');await drag(x-12,y-12,x+12,y+12);await click("#fixArea");await click("#noBox");
 await click('[data-edit="lower"]');await touch(x,y);assert.equal(await getZ(),high);
 await click('[data-edit="box"]');await drag(x-60,y-60,x+60,y+60);
 await ev(()=>{window.old={m:model.meters.slice(),a:model.elevation.slice(),s:model.shade.slice(),r:JSON.stringify(model.rivers)};});
 await input("#amplitude",95,"input");await click("#regrow");await wait();
 const diff=await ev(()=>{
   let bad=0,changed=0;
   for(let i=0;i<w*h;i++)if(old.m[i]!==model.meters[i]||old.a[i]!==model.elevation[i]||old.s[i]!==model.shade[i]){
     if(!inside(i%w,i/w|0)||locks[i])bad++;changed++;
   }
   return {bad,changed,rivers:old.r===JSON.stringify(model.rivers),box};
 });
 console.log("region",diff);assert(diff.changed>0&&diff.bad===0&&diff.rivers);
 await saveAs("[data-file=float]","test-dem.json");
 await pane("channels");await p.selectOption("#riverList",{index:1});
 const [id,pt,n]=await ev(()=>[activeId,currentChannel().path[currentChannel().path.length>>1],model.rivers.length]);
 await click('[data-river="branch"]');await touch(x-36,y-45);await touch(x-15,y-26);await touch(...pt);await click("#finishRiver");
 assert.deepEqual(await ev(()=>[currentChannel()?.parent,model.rivers.length]),[id,n+1]);
 await input("#riverName","支流测试");await input("#riverFactor",145,"input");await p.dispatchEvent("#riverFactor","change");
 assert.equal(await ev(()=>currentChannel().factor),1.45);
 await click("#removeRiver");assert.equal(await ev(()=>model.rivers.length),n);
 await click('#channels [data-act="undo"]');assert.equal(await ev(()=>model.rivers.at(-1).name),"支流测试");
 const prior=await snap();
 await click("#redrain");await click('#keyPopup button[value="yes"]');
 await p.waitForFunction(()=>!worker&&!model.rivers.some(r=>r.manual));
 assert.equal(await getZ(),high);
 await click('#channels [data-act="undo"]');assert.deepEqual(await snap(),prior);
 console.log("river edit, reroute and undo OK");
 await pane("survey");await input("#mapKm",4500);await click("#trace");
 await touch(120,338);await touch(690,355);await touch(1300,305);
 assert(await ev(()=>profile.length===3&&Math.abs(samples().at(-1)[0]-pathLength(profile)*4500/w)<.0001));
 await saveAs("[data-file=chartExport]","test-profile.svg");await saveAs("[data-file=profileCSV]","test-profile.csv");
 await click("#catchments");await p.waitForFunction(()=>basin&&tab==="basin");
 assert(await ev(()=>basin.ids.every((id,i)=>!!id===!!mask[i])));
 console.log(await ev(()=>[$("waterInfo").textContent,$("traceInfo").textContent]));
 await touch(x,y);assert(await ev(()=>!!chosen));await touch(1,1);
 await saveAs("[data-file=catchPNG]","test-basins.png");await saveAs("[data-file=catchCSV]","test-basins.csv");
 await p.screenshot({path:"test-survey.png"});await click("#backView");
 await pane("atlas");await p.selectOption("#topoBands","custom");
 await click("#addBand");await input("#bands .bandRow:first-child input[type=color]","#93c591");
 assert.equal(await ev(()=>studio.bands.length),12);
 await pane("organize");await click("#mapLayers .layer:first-child input[type=checkbox]");
 await input("#mapLayers .layer:nth-child(2) input[type=range]",65,"input");
 await click("#mapLayers .layer:nth-child(2) button[title=上移]");
 assert(await ev(()=>studio.layers[0].id==="rivers"&&+$("rivers").getAttribute("opacity")===.65&&$("band-0").getAttribute("fill").toLowerCase()==="#93c591"));
 await ev(()=>{save("atlasSVG")});
 for(const bar of [true,false])for(const leg of [true,false]){
 const info=await ev(([bar,leg])=>{
   $("barOn").checked=bar;
   const doc=new DOMParser().parseFromString(atlasSVG(fittedData(),leg),"image/svg+xml");
   return [!!doc.querySelector("parsererror"),!!doc.querySelector("#km-scale"),!!doc.querySelector("#legend-atlas"),doc.querySelector("#rivers")?.getAttribute("opacity")];
 },[bar,leg]);
 assert.deepEqual(info,[false,bar,leg,"0.65"]);
 }
 await p.waitForFunction(async()=>!writing&&(await storeGet("info")).some(v=>v.auto));
 await click("#checkpoint"); await p.waitForFunction(async()=>!writing&&(await storeGet("info")).some(v=>!v.auto));
 const saved=await snap();await saveAs("[data-file=project]","test-project.json");
 await click("#defaultLayers");await pane("survey");await click("#emptyTrace");
 await p.setInputFiles("#file","test-project.json");
 await p.waitForFunction(()=>model&&!worker&&!dirtyMap&&profile.length===3&&model.rivers.at(-1)?.name==="支流测试"&&$("stats").textContent.includes("恢复"));
 assert.deepEqual(await snap(),saved);console.log("SHA-256 of all nine layers identical after project restore");
 await pane("organize");await click("#defaultLayers");
 await click("#previous .version:first-child button:first-of-type");await click('#keyPopup button[value="yes"]');
 await p.waitForFunction(()=>model&&studio.layers[0].id==="rivers"&&model.rivers.at(-1)?.name==="支流测试"&&!dirtyMap);
 assert.deepEqual(await snap(),saved);console.log("local history restored");
 const legacy=JSON.parse(fs.readFileSync("test-project.json","utf-8"));delete legacy.studio;legacy.type="az-relief-3";legacy.topography.topoBands="classic";legacy.label="旧版测试";
 await p.setInputFiles("#file",{name:"old.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(legacy))});
 await p.waitForFunction(()=>label==="旧版测试"&&!worker&&model&&!dirtyMap&&!profile.length);
 assert.deepEqual(errors,[]);console.log("4.0 studio and legacy compatibility passed");
} catch(e) {
 console.log(await ev(()=>[pane,tab,!!worker,dirtyMap,$("hint").textContent,$("stats").textContent]));
 await p.screenshot({path:"studio-failure.png"});throw e;
} finally {await b.close();}
