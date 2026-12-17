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
const drag=async(a,b)=>{
  await p.mouse.move(...a);await p.mouse.down();await p.mouse.move(...b,{steps:4});await p.mouse.up();
};
try{
  await p.goto(new URL("../dist/Shanchuan-Atlas-v4.12.0.html",import.meta.url).href);await ready();
  await ev(()=>{$("autoSave").checked=false;clearTimeout(saveTimer);});
  const terrain=()=>ev(async()=>Promise.all([model.meters,model.elevation,model.rainfall,model.temperature,model.biome,model.depth].map(async a=>
    Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",a))))));
  const before=await terrain();
  await click("[data-pane=population]");await click("#stOpen");await click("#stManual");
  await click('[data-kind="capital"]');
  const city='港湾<&"甲">';
  await p.fill("#pnName",city);await p.fill("#pnAlias","Haven");
  await click("#pnPlace");await p.mouse.click(...await loc(745,195));
  assert.equal((await names()).length,1);
  assert.equal(await p.locator("#place-settlement text").first().textContent(),city);
  const center=await ev(()=>{const b=placeSheet.boxes()[0];return [b.cx,b.cy]});
  const from=await loc(...center),to=[from[0]+61,from[1]+31];
  await drag(from,to);
  assert.equal((await names())[0].manual,true);
  await click("#pnUndo");assert.equal((await names())[0].manual,false);
  await click("#pnRedo");assert.equal((await names())[0].manual,true);
  await click("[data-pane=places]");await click('[data-kind=river]');await p.fill("#pnName","河道");
  await click("#pnPlace");
  const river=await ev(()=>model.rivers.find(r=>r.path.length>75).path[25]);
  await p.mouse.click(...await loc(...river));
  assert.equal((await names())[1].kind,"river");
  assert(Math.abs((await names())[1].angle)>0);
  await p.locator('#pn_bend').fill("38");
  assert.equal(await p.locator('#place-water textPath').count(),1);
  await p.selectOption("#pnMin","1.5");
  assert.equal(await p.locator('#place-water textPath').count(),0);
  await ev(()=>scaleBy(1.8));
  assert.equal(await p.locator('#place-water textPath').count(),1);
  await p.selectOption("#pnMin","0");await click("#fit");
  const code=(await file(()=>clickExport(p,"[data-file=pnSvg]"))).toString();
  assert(code.includes("&lt;")&&code.includes("&amp;")&&!code.includes("pnHandles"));
  assert.deepEqual(await ev(xml=>{
    const d=new DOMParser().parseFromString(xml,"image/svg+xml");
    return [!!d.querySelector("parsererror"),d.querySelectorAll("[data-place]").length,d.querySelector("textPath")?.textContent];
  },code),[false,2,"河道"]);
  await click("[data-pane=population]");await click("#stOpen");await click("#stDirectory");await p.fill("#pnQuery","Haven");
  assert.equal(await p.locator(".pnItem").count(),1);
  await click("#pnAll");await click("#pnHide");
  assert.equal(await p.locator("#place-settlement text").count(),0);
  await click("#pnShow");await click("#pnNone");
  await click("[data-pane=places]");await click('[data-place-view=stack]');
  const first='#pnLayers [data-key="settlement"]';
  await click(first+' .pnLayerName');await p.locator(first+' input[type=range]').fill("65");
  await p.selectOption(first+" select","multiply");
  await click(first+' button[title="下移"]');
  await click(first+' button[title="锁定"]');
  assert(await p.isDisabled(first+' input[type=checkbox]'));
  assert.deepEqual(await ev(()=>[studio.places.stack[1].id,$("place-settlement").style.opacity,$("place-settlement").style.mixBlendMode]),["settlement","0.65","multiply"]);
  assert.deepEqual(await ev(()=>[true,false].flatMap(bar=>[true,false].map(legend=>{
    $("barOn").checked=bar;const doc=new DOMParser().parseFromString(atlasSVG(fittedData(),legend),"image/svg+xml");
    return !doc.querySelector("parsererror")&&doc.querySelectorAll("#map-sheet #place-names [data-place]").length===2&&
      doc.querySelector("#names-settlement")?.getAttribute("opacity")==="0.65"&&!doc.querySelector("#pnHandles");
  }))),[true,true,true,true]);
  await click("[data-tab=temp]");await click("[data-pane=places]");
  assert.equal(await p.locator(".placeOverlay [data-place]").count(),2);
  const doc=await ev(()=>packProject());const state=doc.studio.places;
  assert.equal(doc.version,"4.12.0");
  await ev(d=>openDocument(d,"test.json"),doc);
  await p.waitForFunction(()=>model&&!worker&&$("stats").textContent.includes("恢复"));
  assert.deepEqual(await ev(()=>studio.places),state);assert.deepEqual(await terrain(),before);
  await click("[data-tab=relief]");await click("[data-pane=places]");
  // Compare two 2x PNGs. Only the visible labels should change.
  await ev(()=>{$("pngScale").value="2";});
  const png=async()=>file(()=>clickExport(p,"[data-file=view]"));
  const withNames=await png();await click("#pnVisible");const without=await png();
  assert.equal(withNames.readUInt32BE(16),3028);
  assert(!withNames.equals(without));
  await click("#pnVisible");await click("[data-tab=mask]");
  assert.equal(await p.locator(".placeOverlay [data-place]").count(),0);
  await click("[data-tab=relief]");
  assert.equal(await p.locator(".placeOverlay [data-place]").count(),2);
  delete doc.studio.places;doc.version="4.3.4";
  for(const layer of doc.studio.layers){delete layer.locked;delete layer.blend;}
  await ev(d=>{model=null;return openDocument(d,"old.json");},doc);
  await ready();assert.equal((await names()).length,0);assert.deepEqual(await terrain(),before);
  await click("[data-pane=places]");
  await click("[data-place-view=stack]");
  const handle=async key=>{
    const b=await p.locator('#pnLayers [data-key="'+key+'"] .pnGrip').boundingBox();
    return [b.x+b.width/2,b.y+b.height/2];
  };
  await drag(await handle("settlement"),await handle("water"));
  assert.equal(await ev(()=>studio.places.stack[3].id),"settlement");
  await click('#pnLayers [data-key="gridOverlay"] .pnActivate');
  assert(await p.isVisible("#gridOverlay"));
  await click("#pnLayersReset");
  await click("[data-place-view=edit]");
  await click("[data-kind=lake]");await p.fill("#pnName","镜湖");await click("#pnPlace");
  await p.mouse.click(...await loc(520,342));
  const lake=(await names())[0];
  assert.equal(await ev(o=>mask[Math.floor(o.y)*w+Math.floor(o.x)],lake),0);
  assert(Math.hypot(lake.x-520,lake.y-342)>1);
  await click("#pnNew");await click("[data-kind=range]");await p.fill("#pnName","山脉");await click("#pnPlace");
  await p.mouse.click(...await loc(301,437));
  assert.equal((await names()).length,2);
  await ev(()=>{model.rivers[0].name="测试河";});
  await click("[data-place-view=index]");await click("#pnImport");await click("#pnImport");
  assert.equal((await names()).filter(o=>o.name==="测试河").length,1);
  await click("#pnListUndo");assert.equal((await names()).length,2);
  await click("#pnListRedo");assert.equal((await names()).length,3);
  // Finish editing A without creating B, triggering a download or switching
  // to a different project. The existing undo chain still owns the changes.
  let downloads=0;p.on("download",()=>downloads++);
  const count=(await names()).length;
  await p.fill("#pnQuery","测试河");
  await click(".pnItem button:nth-child(2)");
  await p.fill("#pnName","地名 A");
  assert(await p.isVisible("#pnSave"));
  assert(await ev(()=>$("pnHandles").childElementCount>0));
  await click("#pnSave");
  const savedNames=await names();
  assert.equal(savedNames.length,count);
  assert.equal(savedNames.at(-1).name,"地名 A");
  assert(await p.isVisible("#pnIndex"));
  assert(await p.isHidden("#pnSave"));
  assert.match(await p.innerText("#pnSaved"),/已保存「地名 A」/);
  assert.equal(await p.locator(".pnSavedRow").count(),1);
  assert.equal(await ev(()=>$("pnHandles").childElementCount),0);
  assert.equal(await ev(()=>collectProject().studio.places.items.at(-1).name),"地名 A");
  await click(".pnSavedRow button:nth-child(2)");
  await p.fill("#pnAlias","Updated");
  await p.keyboard.press("Control+s");
  assert.equal((await names()).at(-1).alias,"Updated");
  assert.equal((await names()).length,count);
  assert(await p.isVisible("#pnIndex"));
  await click(".pnSavedRow button:nth-child(2)");
  await p.setViewportSize({width:390,height:844});
  await p.fill("#pnName","地名 A（修订）");
  await p.locator("#pnVisible").scrollIntoViewIfNeeded();
  assert(await ev(()=>{
    const r=$("pnSave").getBoundingClientRect();
    return r.top>=0&&r.bottom<=innerHeight&&r.width>0&&r.right<=innerWidth;
  }));
  await click("#pnSave");
  assert.equal((await names()).at(-1).name,"地名 A（修订）");
  assert.equal((await names()).length,count);
  assert.equal(downloads,0);
  await click("#pnAdd");
  assert.equal(await p.inputValue("#pnName"),"");
  assert.equal((await names()).length,count);
  assert.deepEqual(errors,[]);
  console.log("Bilingual names, dragging, undo, paths, zoom, layer styles, SVG, 2x PNG and legacy JSON OK");
}finally{await browser.close()}
