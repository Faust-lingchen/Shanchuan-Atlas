// Label layouts are independent of one another, their shared text and the mask.
import {chromium} from "playwright";
import {readFile} from "node:fs/promises";
import assert from "node:assert/strict";
import {clickExport} from "./helpers/exports.mjs";
const browser=await chromium.launch({channel:"chrome",headless:true});
try{
  const p=await browser.newPage({viewport:{width:1520,height:950},acceptDownloads:true});
  p.setDefaultTimeout(12000);
  const errors=[];p.on("pageerror",e=>{console.error(e.stack);errors.push(e.message)});
  const ev=(f,a)=>p.evaluate(f,a),click=s=>p.click(s),press=k=>p.keyboard.press(k);
  const mode=k=>click('[data-layout="'+k+'"]'),select=id=>p.selectOption("#dlTarget",String(id));
  const view=k=>click('[data-dview="'+k+'"]');
  const adjust=(key,n)=>p.locator('[data-typo="'+key+'"]').fill(String(n));
  const value=key=>p.inputValue('[data-typo="'+key+'"]');
  const read=()=>ev(()=>districts.settings());
  const district=(id=3)=>ev(id=>districts.settings().items.find(o=>o.id===id),id);
  const xml=async key=>{
    const [dl]=await Promise.all([p.waitForEvent("download"),clickExport(p,'[data-file="'+key+'"]')]);
    return readFile(await dl.path(),"utf8");
  };
  const open=async doc=>{
    await ev(d=>{model=null;return openDocument(d,"layouts.json")},doc);
    await p.waitForFunction(()=>!!model&&!worker&&!dirtyMap,null,{timeout:90000});
    if(await ev(()=>pane!=="districts"||$("propertyPanel").inert))await click("[data-pane=districts]");
    await view("letter");
  };
  const paste=async key=>{await p.selectOption("#dlFrom",key);await click("#dlPaste");};
  const mark="#daArt #da-type-3-0";
  const attr=()=>p.getAttribute(mark,"transform");
  const layout=()=>p.getAttribute('#dlModes [aria-pressed="true"]',"data-layout");
  await p.context().setOffline(true);
  await p.goto(new URL("../dist/Shanchuan-Atlas-v4.12.0.html#districts",import.meta.url).href);
  await p.waitForSelector("#daPresets button",{timeout:90000});
  await ev(()=>{$("autoSave").checked=false;clearTimeout(saveTimer);hint("")});
  const orig=await read();
  await view("letter");await select(3);
  // Style switching itself never creates placements.
  for(const k of ["world","local","outline","atlas"])await mode(k);
  assert.deepEqual((await read()).items,orig.items);
  await adjust("angle",17);await adjust("bend",9);
  const atlas=await attr();assert.match(atlas,/rotate\(17\)/);
  await mode("world");assert.equal(await attr(),null);
  assert.equal(await p.locator("#dlModes .has-layout").count(),1);
  assert.equal(await p.getAttribute("#dlModes .has-layout","data-layout"),"atlas");
  assert.equal(await p.locator("#province-labels text").count(),0);
  await paste("atlas");assert.equal(await attr(),atlas);
  await paste("atlas");await press("Control+z");assert.equal(await attr(),null);
  await press("Control+y");assert.equal(await attr(),atlas);
  await adjust("angle",-12);const world=await attr();
  assert.match(world,/rotate\(-12\)/);
  await click("#dlLock");assert(await p.isDisabled("#dlPaste"));
  await mode("atlas");assert.equal(await attr(),atlas);
  assert.equal(await p.getAttribute("#dlLock","aria-pressed"),"false");
  // Undo and redo from Atlas must target the original World slot.
  await press("Control+z");assert.equal(await layout(),"atlas");assert.equal(await attr(),atlas);
  assert.equal((await district()).captionLayouts.world[0].locked,false);
  await press("Control+y");assert.equal((await district()).captionLayouts.world[0].locked,true);
  await mode("outline");await paste("atlas");await adjust("angle",6);
  await mode("local");await select(7);await adjust("angle",23);
  await mode("focus");assert.equal(await layout(),"focus");
  assert.equal(await p.inputValue("#dlTarget"),"7");
  assert.equal(await ev(()=>districts.focused()),3);
  assert.equal(await value("angle"),"0");await paste("local");await adjust("angle",-27);
  await select(3);await click("#dlReveal");await paste("atlas");await adjust("angle",-33);
  const focused=await attr();assert.match(focused,/rotate\(-33\)/);
  const nation=await xml("daCountry");
  assert(nation.includes(focused)&&nation.includes("rotate(-27)")&&!nation.includes(atlas));
  const doc=JSON.parse(await xml("project"));
  assert.equal(doc.studio.districts.style.layers.mode,"local");
  assert.equal(doc.studio.districts.code,orig.code);
  await mode("focus");assert.equal(await layout(),"local");await select(7);
  assert.equal(await value("angle"),"23");
  await mode("focus");assert.equal(await attr(),focused);assert.equal(await value("angle"),"-27");
  await mode("world");assert.equal(await ev(()=>districts.focused()),0);
  assert.equal(await attr(),world);assert.equal(await p.getAttribute("#dlLock","aria-pressed"),"true");
  const svg=await xml("daSVG");assert(svg.includes(world)&&!svg.includes(atlas));
  await mode("atlas");const sheet=await xml("rtSheet");assert(sheet.includes(atlas)&&!sheet.includes(world));
  // Reload the project, rename a country, then restore just one map to auto.
  await open(doc);await mode("atlas");await select(3);assert.equal(await attr(),atlas);
  await view("edit");await p.fill("#daName","云海联邦");await click("#daSave");
  await view("letter");await mode("outline");assert.equal(await value("angle"),"6");
  await click("#dlReset");assert.equal(await attr(),null);await press("Control+z");
  assert.equal(await value("angle"),"6");
  await mode("world");assert.equal(await attr(),world);
  assert.equal(await p.textContent(mark+" textPath"),"云海联邦");
  await mode("focus");assert.equal(await attr(),focused);
  await select(7);assert.equal(await value("angle"),"-27");
  await mode("atlas");await select(3);assert.equal(await attr(),atlas);
  // Pre-Beta 5 manual entries are the immutable fallback until explicitly replaced.
  const old=doc.studio.districts.items.find(o=>o.id===3);
  old.captions=old.captionLayouts.atlas;
  delete old.captionLayouts;
  doc.studio.districts.style.layers.mode="atlas";doc.studio.districts.style.layers.countryText=true;
  await open(doc);await select(3);assert.equal(await attr(),atlas);
  await mode("world");assert.equal(await attr(),atlas);
  await click("#dlReset");assert.equal(await attr(),null);
  assert.deepEqual((await district()).captionLayouts.world,[]);
  const saved=await ev(()=>packProject());await open(saved);await select(3);
  assert.equal(await attr(),null);await mode("atlas");assert.equal(await attr(),atlas);
  await adjust("angle",2);await mode("world");await paste("original");
  assert.equal(await attr(),atlas);await mode("atlas");assert.equal(await value("angle"),"2");
  assert.deepEqual((await district()).captions,old.captions);
  assert.equal((await read()).code,orig.code);
  assert.deepEqual(await ev(()=>districtLayouts.read({nope:[],world:[{}],focus:"",outline:[],local:[{x:5,y:6,size:99}]})),
    {local:[{x:5,y:6,size:80,gap:10,angle:0,bend:0,locked:false}],outline:[]});
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
