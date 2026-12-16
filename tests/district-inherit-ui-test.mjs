import assert from "node:assert/strict";
import {chromium} from "playwright";
import {readFile} from "node:fs/promises";
import {fileURLToPath} from "node:url";
import {clickExport} from "./helpers/exports.mjs";
const browser=await chromium.launch({channel:"chrome",headless:true});
try{
 for(const lang of ["",".en"]){
  const p=await browser.newPage({viewport:{width:1366,height:768},acceptDownloads:true});
  const errors=[];p.on("pageerror",e=>{errors.push(e.message);console.error(e.stack)});
  p.setDefaultTimeout(18000);await p.context().setOffline(true);
  const ev=(fn,arg)=>p.evaluate(fn,arg),click=s=>p.click("#"+s);
  await p.goto(new URL("../dist/Shanchuan-Atlas-v4.11.0"+lang+".html#districts",import.meta.url).href);
  await p.waitForSelector("#daPresets button",{timeout:90000});
  await ev(()=>{$("autoSave").checked=false;clearTimeout(saveTimer);hint("")});
  await p.click("[data-dview=edit]");
  const original=await ev(()=>districts.settings());
  assert.equal(original.items.length,26);
  const upload=async()=>{
    await p.setInputFiles("#daFile",fileURLToPath(new URL("../assets/border-example.png",import.meta.url)));
    await p.check("#daAllSteps");
    await p.waitForSelector("#daAccept");
  };
  const open=async()=>{await click("daProvinceOpen");await p.waitForSelector("#ihMap svg")};
  const counts=()=>p.locator("#ihStats strong").allTextContents();
  const verify=async code=>assert.ok(await ev(c=>districts.settings().code===c,code));
  await upload();assert.ok(await p.isChecked("#daInherit"));assert.ok(!await p.isChecked("#daGrow"));
  await open();assert.deepEqual(await counts(),["12","8","0","0"]);
  assert.equal(await p.locator("#ihList button").count(),20);
  await p.selectOption("#ihFilter","adjusted");assert.equal(await p.locator("#ihList button").count(),8);
  await p.fill("#ihSearch",original.items.find(t=>t.id===1).name);
  assert.equal(await p.locator("#ihList button").count(),2);
  await p.locator("#ihList button").first().click();assert.notEqual(await p.textContent("#ihFit"),"100%");
  const view=await p.getAttribute("#ihMap svg","viewBox");
  await click("ihBefore");assert.equal(await p.getAttribute("#ihMap svg","viewBox"),view);
  await click("ihAfter");await click("ihGrow");assert.deepEqual(await counts(),["9","11","0","0"]);
  await p.keyboard.press("Escape");await p.waitForSelector("#daInheritance[open]",{state:"hidden"});
  assert.ok(!await p.isChecked("#daGrow"));await verify(original.code);
  await click("daLock");await click("daAccept");await verify(original.code);
  assert.ok(await p.isVisible("#daReview"));await click("daLock");
  await click("daAccept");const direct=await ev(()=>districts.settings());
  assert.equal(direct.items.length,26);
  const check=async()=>ev(before=>{
    const a=districtData.read(before),b=districtData.read(districts.settings());
    const {root}=districtData.graph(a.items),owners=districtData.graph(b.items).root;
    const parents=new Set(a.items.filter(o=>o.parent).map(o=>o.parent));
    let crossed=0,wrong=0,acquired=0,split=0,water=0;
    for(let i=0;i<a.grid.length;i++){
      const from=root[a.grid[i]],to=owners[b.grid[i]];
      if(!mask[i]&&b.grid[i])water++;
      if(from===to){if(a.grid[i]!==b.grid[i])wrong++;continue;}
      crossed++;
      if(parents.has(to)){acquired++;if(b.grid[i]!==to)split++;}
    }
    return [crossed,wrong,acquired,split,water];
  },original);
  assert.deepEqual(await check(),[5801,0,3827,0,0]);
  await click("daUndo");await verify(original.code);
  await ev(()=>{$("daFile").value=""});await upload();await open();await click("ihGrow");await click("ihApply");
  await verify(original.code);assert.ok(await p.isChecked("#daGrow"));
  await click("daAccept");assert.deepEqual(await check(),[5801,0,3827,3827,0]);
  const result=await ev(()=>districts.settings());
  assert.deepEqual(result.items.filter(o=>o.parent),original.items.filter(o=>o.parent));
  await click("daUndo");await verify(original.code);await click("daRedo");await verify(result.code);
  const [dl]=await Promise.all([p.waitForEvent("download"),clickExport(p,'[data-file="project"]')]);
  const doc=JSON.parse(await readFile(await dl.path(),"utf8"));
  await ev(d=>{model=null;return openDocument(d,"province-test.json")},doc);
  await p.waitForFunction(()=>!!model&&!worker&&!dirtyMap,null,{timeout:90000});
  await verify(result.code);assert.deepEqual(await ev(()=>districts.settings().items),result.items);
  assert.deepEqual(errors,[]);await p.close();
  console.log(lang||"zh","Province preview, direct rule, assignment, locks, undo, redo and JSON round-trip passed");
 }
}finally{await browser.close()}
