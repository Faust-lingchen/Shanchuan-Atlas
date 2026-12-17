import {clickExport,openExports} from "./helpers/exports.mjs";
import {chromium} from "playwright";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const b=await chromium.launch({channel:"chrome",headless:true});
const p=await b.newPage({viewport:{width:1480,height:925}});
p.setDefaultTimeout(60000);
const errors=[];
p.on("pageerror",e=>errors.push(e.message));
p.on("console",m=>{if(m.type()==="error")errors.push(m.text())});
const click=selector=>p.click(selector);
const ready=()=>p.waitForFunction(()=>model&&!worker&&!dirtyMap);
const state=()=>p.evaluate(async()=>{
  const hash=async list=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",await new Blob(list).arrayBuffer()))).join(".");
  return {
    ground:await hash([model.mask,model.meters,model.depth,model.elevation,model.shade,locks,JSON.stringify(model.rivers)]),
    rain:await hash([model.rainfall]),temp:await hash([model.temperature]),
    eco:await hash([model.biome,model.habitat,JSON.stringify(model.ecoSpec)])
  };
});
async function open(file){
  const old=await p.evaluate(()=>readID);
  await p.setInputFiles("#file",file);
  await p.waitForFunction(id=>readID>id&&!!model&&!worker&&$("stats").textContent.includes("已恢复"),old);
}
async function save(button){
  const [d]=await Promise.all([p.waitForEvent("download"),clickExport(p,button)]);
  return readFileSync(await d.path());
}
try{
  await p.goto(new URL("../dist/Shanchuan-Atlas-v4.12.0.html",import.meta.url).href);
  await ready();
  if(process.argv[2])await open(process.argv[2]);
  const base=await state();
  await click("[data-pane=simulation]");
  assert.equal(await p.isChecked("#climateLink"),false);
  await click("#climateLink");await ready();
  const linked=await state();
  assert.equal(linked.ground,base.ground);
  for(const name of ["rain","temp","eco"])assert.notEqual(linked[name],base[name]);
  assert.equal(await p.evaluate(()=>tab),"climate");
  for(const key of ["rain","temp","eco"]){
    await click('[data-climate="'+key+'"]');
    const maps=new Set();
    for(const mode of ["base","linked","change"]){
      await click('[data-compare="'+mode+'"]');
      maps.add(await p.evaluate(()=>canvas.toDataURL().length));
    }
    assert.equal(maps.size,3);
  }
  const plate=await save("[data-file=comparison]");
  assert.equal(plate.toString("ascii",1,4),"PNG");
  assert.equal(plate.readUInt32BE(16),1600);
  await click("#climateRefresh");await ready();
  assert.deepEqual(await state(),linked,"updates must not accumulate");
  await p.selectOption("#flowSeason","1");
  assert(await p.evaluate(()=>$("climateState").classList.contains("stale")));
  await click("#climateRefresh");await ready();
  const july=await state();assert.notEqual(july.temp,linked.temp);
  await p.selectOption("#flowSeason","-1");
  await click("#climateRefresh");await ready();
  const january=await state();assert.notEqual(july.rain,january.rain);
  assert.equal(january.ground,base.ground);
  await click("#save");
  const json=await save("[data-file=project]");
  assert.equal(JSON.parse(json).studio.snapshot.link.version,1);
  await click("#climateLink");
  assert.deepEqual(await state(),base,"switch off must restore original grids");
  await p.evaluate(()=>historyStep(false));assert.deepEqual(await state(),january);
  await p.evaluate(()=>historyStep(true));assert.deepEqual(await state(),base);
  await open({name:"linked.json",mimeType:"application/json",buffer:json});
  assert.deepEqual(await state(),january);
  assert(await p.isChecked("#climateLink"));
  assert.equal(await p.evaluate(()=>tab),"climate");
  await click("[data-tab=biome]");await click("#ecoApply");await ready();
  assert.deepEqual(await state(),january,"ecology reapply must use effective season");
  await click("[data-pane=simulation]");await click("#climateLink");
  assert.deepEqual(await state(),base,"saved reference must round trip");
  await p.evaluate(()=>{$("climateLink").click();cancel();});
  assert.deepEqual(await state(),base);assert.equal(await p.isChecked("#climateLink"),false);
  await p.setViewportSize({width:360,height:800});await click("#climateLink");await ready();
  assert(await p.evaluate(()=>$("climatePanel").scrollWidth<=$("climatePanel").clientWidth+1));
  assert.deepEqual(errors,[]);
  console.log("Climate comparisons, seasons, original grids, reapply, undo, save, restore and mobile OK.");
}finally{await b.close();}

