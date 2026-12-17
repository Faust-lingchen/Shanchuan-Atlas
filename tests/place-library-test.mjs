import {clickExport,openExports} from "./helpers/exports.mjs";
// Exercise the offline UI and exported bytes without a server.
import assert from "node:assert/strict";
import {chromium} from "playwright";
import {readFile} from "node:fs/promises";
const browser=await chromium.launch({channel:"chrome",headless:true});
const p=await browser.newPage({viewport:{width:1440,height:900},acceptDownloads:true});
const errors=[];p.on("pageerror",e=>errors.push(e.stack));
const ev=(fn,arg)=>p.evaluate(fn,arg),click=s=>p.click(s,{timeout:6000});
const names=()=>ev(()=>studio.places.items);
const file=async action=>{
  const [d]=await Promise.all([p.waitForEvent("download",{timeout:40000}),action()]);
  return readFile(await d.path());
};
const ready=()=>p.waitForFunction(()=>!!model&&!dirtyMap&&!worker,null,{timeout:45000});
const loc=async(x,y)=>ev(([x,y])=>{
  const b=canvas.getBoundingClientRect();
  return [b.x+b.width*x/w,b.y+b.height*y/h];
},[x,y]);
try{
  await p.goto(new URL("../dist/Shanchuan-Atlas-v4.12.0.html",import.meta.url).href);await ready();
  await ev(()=>{$("autoSave").checked=false;clearTimeout(saveTimer);});
  const terrain=()=>ev(async()=>Promise.all([model.meters,model.elevation,model.rainfall,model.temperature,model.biome,model.depth].map(async a=>
    Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",a))))));
  const before=await terrain();
  await click("[data-pane=places]");await click("#pnGoTowns");
  const city='=港湾, "甲"';
  await p.fill("#pnName",city);await p.fill("#pnFamily","Times New Roman");await p.selectOption("#pnSymbol","port");await click("#pnContrast");
  await click("#pnLibrary summary");await p.fill("#pnPresetName","沿海港口");await click("#pnPresetSave");
  await click("#pnPlace");await p.mouse.click(...await loc(250,420));await click("#pnSave");
  await click("#pnAdd");await p.fill("#pnName","港口乙");await click("#pnPresetApply");
  assert.equal(await p.inputValue("#pnName"),"港口乙");assert.equal(await p.inputValue("#pnSymbol"),"port");
  await click("#pnPlace");await p.mouse.click(...await loc(475,320));
  assert.equal(await p.locator('#place-settlement [data-symbol="port"]').count(),2);
  await click("#pnSave");
  const initial=await names();
  assert.equal(initial[1].family,"Times New Roman");
  assert.equal(await ev(()=>placeArt.make({family:'bad"name'}).family),"");
  const csv=await file(()=>clickExport(p,"[data-file=pnCsv]")),json=await file(()=>clickExport(p,"[data-file=pnJson]"));
  assert(csv.toString().includes("'=港湾"));assert.deepEqual(JSON.parse(json).items,initial);
  const upload=async(name,buffer)=>p.setInputFiles("#pnFile",{name,mimeType:name.endsWith("csv")?"text/csv":"application/json",buffer});
  for(const [name,data] of [["a.csv",csv],["b.json",json]]){
    await upload(name,data);
    await p.waitForFunction(()=>studio.places.items.length===4,null,{timeout:6000});
    assert.deepEqual(await names(),initial.concat(initial));await click("#pnListUndo");assert.deepEqual(await names(),initial);
  }
  const imported=await ev(()=>placeFiles.parse("地名,类型,x,y,w,h\n山城,首都,50,20,100,100",false)[0]);
  assert.equal(imported.kind,"capital");assert.equal(imported.x,757);assert(Math.abs(imported.y-148.8)<1e-5);
  for(const body of ["x,y\n12,18","name,x,y\n甲,1,1\n乙,99999,1",'name,x,y\n"甲,12,12']){
    await assert.rejects(ev(body=>placeFiles.parse(body,false),body));
  }
  const doc=await ev(()=>packProject());
  await ev(d=>{model=null;return openDocument(d,"test.json");},doc);await ready();
  assert.equal(await ev(()=>studio.places.presets[0].title),"沿海港口");assert.deepEqual(await names(),initial);
  await click("[data-pane=districts]");await click("#daExample");
  assert.equal(await ev(()=>districts.settings().items.filter(o=>!o.parent).reduce((n,o)=>n+districts.metrics(o)[5],0)),2);
  assert.deepEqual(await terrain(),before);assert.deepEqual(errors,[]);
}finally{await browser.close();}
