import {clickExport,openExports} from "./helpers/exports.mjs";
import {chromium} from "playwright";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const browser=await chromium.launch({channel:"chrome",headless:true});
try{
  const page=await browser.newPage({viewport:{width:1440,height:920}});
  const errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  page.setDefaultTimeout(45000);
  const click=selector=>page.click(selector);
  const ready=()=>page.waitForFunction(()=>!$("flowOverlay").hidden&&!!circulation.pngLayer());
  const open=async file=>{
    const old=await page.evaluate(()=>readID);
    await page.setInputFiles("#file",file);
    await page.waitForFunction(id=>readID>id&&!!model&&!worker&&$("stats").textContent.includes("恢复"),old);
  };
  const download=async selector=>{
    const [file]=await Promise.all([page.waitForEvent("download"),clickExport(page,selector)]);
    return readFileSync(await file.path());
  };
  const digest=()=>page.evaluate(async()=>{
    const data=Object.keys(grids).map(k=>k==="locks"?locks:model[k]);
    if(model.habitat)data.push(model.habitat);
    data.push(JSON.stringify(model.rivers));
    return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",await new Blob(data).arrayBuffer())));
  });
  const layer=()=>page.locator("#flowOverlay").innerHTML();
  await page.goto(new URL("../dist/Shanchuan-Atlas-v4.12.0.html",import.meta.url).href);
  await page.waitForFunction(()=>!!model&&!worker&&!dirtyMap&&!svgBox.hidden);
  if(process.argv[2])await open(process.argv[2]);
  const initial=await digest(),size=await page.evaluate(()=>[w,h]);
  assert(await page.locator("#flowOverlay").isHidden());
  await click("[data-tab=relief]");
  await click("#flowOpen");await ready();
  const first=await layer();
  assert.match(first,/surface-currents/);
  assert.match(first,/wind-vectors/);
  assert.match(first,/flow-warm/);
  assert.match(first,/flow-cold/);
  const box=await page.locator("#paper").boundingBox();
  await page.mouse.move(box.x+box.width*.54,box.y+box.height*.54);
  await page.waitForFunction(()=>$("flowPoint").textContent.includes("相对强度"));
  await click("#flowPlay");
  assert(await page.evaluate(()=>$("flowOverlay").classList.contains("playing")));
  await click("#flowWind");assert.doesNotMatch(await layer(),/wind-vectors/);
  await click("#flowWind");await click("#flowOcean");
  assert.doesNotMatch(await layer(),/surface-currents/);
  await click("#flowOcean");
  for(const value of ["1","-1","1"])await page.selectOption("#flowSeason",value);
  await page.locator("#flowTurn").press("ArrowRight");
  await ready();
  assert.match(await page.locator("#flowState").innerText(),/七月/);
  const changed=await layer();
  assert.notEqual(first===changed,true);
  await click("#flowRefresh");await ready();
  assert.equal(changed===await layer(),true);
  await click("[data-tab=mask]");
  assert(await page.locator("#flowOverlay").isHidden());
  await click("[data-tab=relief]");await ready();
  const svg=(await download("[data-file=flowSvg]")).toString();
  assert.match(svg,/id="wind-vectors"/);
  assert.match(svg,/clip-path="url\(#flow-sea\)"/);
  assert.doesNotMatch(svg,/flowPulse|<script|<image/);
  // Check the actual exported V-shaped heads, independently of trace metadata.
  const arrowAudit=await page.evaluate(code=>{
    const doc=new DOMParser().parseFromString(code,"image/svg+xml");
    const result={warm:0,cold:0,inverted:0};
    for(const group of doc.querySelectorAll("#surface-currents g[id]")){
      const kind=group.id.split("-")[1];
      if(kind==="neutral")continue;
      const heads=group.children[1].getAttribute("d");
      for(const d of heads.split("M").filter(Boolean)){
        const [,ay,,y,,by]=d.split(/[L ]/).map(Number);
        if(![ay,y,by].every(Number.isFinite))throw Error("Malformed SVG arrow");
        const phi=model.climate.lat+42-84*y/h;
        const poleward=Math.sign(phi)*((ay+by)/2-y);
        if((kind==="warm"?poleward:-poleward)<-.01)result.inverted++;
        result[kind]++;
      }
    }
    return result;
  },svg);
  assert(arrowAudit.warm>0&&arrowAudit.cold>0);
  assert.equal(arrowAudit.inverted,0);
  const png=await download("[data-file=flowPng]");
  assert.equal(png.toString("ascii",1,4),"PNG");
  assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],size);
  assert.deepEqual(await digest(),initial);
  await click("#save");
  const json=await download("[data-file=project]");
  const snapshot=JSON.parse(json.toString());
  assert.equal(snapshot.type,"az-relief-4.2");
  assert.deepEqual(snapshot.studio.circulation,{ocean:true,wind:true,play:true,season:"1",turn:5,terrain:85,density:100});
  await click("#flowOpen");
  assert(await page.locator("#flowOverlay").isHidden());
  await open({name:"reopen.json",mimeType:"application/json",buffer:json});await ready();
  assert.deepEqual(await digest(),initial);
  assert.equal(changed===await layer(),true,"project should rebuild identical circulation");
  await click("[data-tab=topo]");await page.waitForFunction(()=>!svgBox.hidden);await ready();
  await click("#save");
  const atlas=await download("[data-file=view]");
  assert.deepEqual([atlas.readUInt32BE(16),atlas.readUInt32BE(20)],size);
  await page.setViewportSize({width:360,height:780});
  await click("#flowOpen");await click("#flowOpen");await ready();
  assert(await page.locator("#flowPanel").isVisible());
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.deepEqual(errors,[]);
  console.log("Layer visibility, diagnostics, export, snapshot and mobile view OK.");
}finally{await browser.close();}
