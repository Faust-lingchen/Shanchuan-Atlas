// Offline end-to-end test for hierarchical artwork and presentation-only controls.
import {chromium} from "playwright";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {clickExport} from "./helpers/exports.mjs";
const browser=await chromium.launch({channel:"chrome",headless:true});
const p=await browser.newPage({viewport:{width:1460,height:872},acceptDownloads:true});
const errors=[];
p.on("pageerror",e=>errors.push(e.message));
const ev=(f,a)=>p.evaluate(f,a),click=s=>p.click(s,{timeout:7500}),mode=k=>click('[data-map-mode="'+k+'"]');
const light=k=>click('[data-layer="'+k+'"]'),count=s=>p.locator(s).count();
const ready=()=>p.waitForFunction(()=>!!model&&!worker&&!dirtyMap,null,{timeout:90000});
const zoomTo=n=>ev(n=>{zoom=n;applyZoom()},n);
const layers=()=>ev(()=>["country-fills","province-fills","country-labels","province-labels"].map(id=>$(id).children.length));
async function file(id){
  const [d]=await Promise.all([p.waitForEvent("download"),clickExport(p,'[data-file="'+id+'"]')]);
  return readFile(await d.path());
}
try{
  await p.context().setOffline(true);
  await p.goto(new URL("../dist/Shanchuan-Atlas-v4.11.0.html",import.meta.url).href);
  await ready();await ev(()=>{$("autoSave").checked=false;clearTimeout(saveTimer)});
  await click("[data-pane=districts]");await click("#daLayerExample");
  const old=await ev(()=>districts.settings());
  // A town and a secondary road must stay out of a regional-scale map.
  assert.deepEqual(await ev(()=>{
    const s=districtData.style();s.layers.auto=true;
    return [1,1.6,3,6].map(z=>{
      const l=districtLayers.resolve(s,z);
      return [districtLayers.place({kind:"capital"},l),districtLayers.place({kind:"city"},l),
        districtLayers.place({kind:"city",symbol:"town"},l),...["trunk","road","local"].map(grade=>districtLayers.route({kind:"road",grade},l))];
    });
  }),[[true,false,false,false,false,false],[true,true,false,true,false,false],[true,true,false,true,true,false],[true,true,true,true,true,true]]);
  assert(await ev(()=>[...$("daStack").querySelectorAll('input[type="checkbox"]')].every(el=>el.getBoundingClientRect().width>=30)));
  assert.equal(old.style.layers.mode,"atlas");
  assert.deepEqual(await layers(),[6,20,6,20]);
  const raw=await file("daMask");
  const color=()=>ev(()=>Array.from($("province-fills").children,n=>n.getAttribute("fill")));
  const tinted=await color();
  assert.equal(await ev(()=>{
    const {items,grid}=districtData.read(districts.settings()),c=document.createElement("canvas");
    c.width=w;c.height=h;const g=c.getContext("2d");districts.paintNative(g);
    const pixels=g.getImageData(0,0,w,h).data;
    return items.every(o=>{
      const i=grid.indexOf(o.id);if(i<0)return true;
      const rgb="rgb("+pixels.slice(4*i,4*i+3).join(",")+")";
      return document.querySelector('#daSurface [data-district="'+o.id+'"]').getAttribute("fill")===rgb;
    });
  }),true);
  await mode("world");assert.deepEqual(await layers(),[6,0,6,0]);
  assert.equal(await count('[data-boundary="province"]'),0);
  await mode("local");assert.notDeepEqual(await color(),tinted);
  await mode("outline");assert.equal(await count("#province-fills path"),0);
  assert(await ev(()=>[...$("country-fills").children].every(p=>p.getAttribute("fill")==="rgb(255,255,255)")));
  await mode("atlas");assert.deepEqual(await color(),tinted);
  await light("provinceLine");assert.equal(await count('[data-boundary="province"]'),0);
  assert.equal(await count("#province-fills path"),20);
  await light("provinceLine");await light("countryLine");assert.equal(await count('[data-boundary="country"]'),0);
  assert(await count('[data-boundary="province"]'));await light("countryLine");
  await light("provinceText");assert.deepEqual(await layers(),[6,20,6,0]);await light("provinceText");
  await light("provinceFill");assert.deepEqual(await layers(),[6,0,6,20]);await light("provinceFill");
  await click("#daType summary");await p.locator('[data-layer="country.angle"]').fill("15");
  assert(await count('#country-labels text[transform^="rotate(15"]'));
  await p.locator('[data-layer="country.angle"]').fill("0");await click("#daType summary");
  await click("[data-pane=routes]");await click("#rtExample");
  await click("[data-pane=districts]");await click('[data-dview=style]');
  const baseRoutes=await ev(()=>routes.settings());
  await light("roads");assert.equal(await count("#rtLayer [data-kind=road]"),0);
  assert.equal(await count("#rtLayer [data-kind=rail]"),1);
  const sheet=(await file("rtSheet")).toString();
  assert(!sheet.includes('data-kind="road"'));assert(sheet.includes('data-kind="rail"'));
  await light("roads");await click("#daAutoLevel");
  await zoomTo(1);assert.deepEqual(await layers(),[6,0,6,0]);
  assert.equal(await count('#rtLayer [data-route]'),0);
  await zoomTo(1.6);assert.deepEqual(await layers(),[6,20,6,0]);
  assert.equal(await count('#rtLayer [data-route]'),4);
  await zoomTo(3);assert.deepEqual(await layers(),[6,20,6,20]);
  await zoomTo(6);assert.equal(await p.textContent("#daTier"),"局部");
  await zoomTo(1);await click("#daAutoLevel");
  const before=await ev(()=>[zoom,left,topY]);
  await p.selectOption("#daNation","2");
  assert.equal(await ev(()=>districts.focused()),2);
  assert.equal(await count('#province-labels text'),8);
  assert.equal(await count('#country-fills [fill="rgb(222,225,224)"]'),5);
  const xml=(await file("daCountry")).toString();
  const summary=await ev(xml=>{
    const doc=new DOMParser().parseFromString(xml,"image/svg+xml");
    return [!!doc.querySelector("parsererror"),doc.querySelector("title")?.textContent,
      doc.querySelectorAll("#province-fills path").length,doc.querySelectorAll("#country-fills path").length,
      doc.documentElement.viewBox.baseVal.width<w,!!doc.querySelector("#nation-crop"),
      [...doc.querySelectorAll("use")].every(t=>!!doc.querySelector(t.getAttribute("href")))];
  },xml);
  assert.deepEqual(summary,[false,"云脊王国",8,1,true,true,true]);
  assert.deepEqual(await file("daMask"),raw);
  assert(await ev(async xml=>{
    const img=await pngVector(xml,650,630),c=document.createElement("canvas");
    c.width=650;c.height=630;
    const g=c.getContext("2d");g.drawImage(img,0,0,650,630);
    const pixels=g.getImageData(0,0,650,630).data;
    let wet=0,opaque=0;
    for(let i=3;i<pixels.length;i+=4){if(!pixels[i])wet++;else if(pixels[i]===255)opaque++;}
    return wet>50000&&opaque>10000&&!pixels[3];
  },xml));
  await click("#daUnfocus");
  assert.deepEqual(await ev(()=>[zoom,left,topY]),before);
  assert.deepEqual(await color(),tinted);
  await p.locator("#daProvAlpha").fill("55");await light("ships");
  const doc=await ev(()=>packProject());
  assert.equal(doc.studio.districts.code,old.code);assert.deepEqual(doc.studio.districts.items,old.items);
  assert.deepEqual(doc.studio.routes,baseRoutes);
  const saved=doc.studio.districts.style;
  await ev(d=>{model=null;return openDocument(d,"layers.json")},doc);await ready();
  assert.deepEqual(await ev(()=>districts.settings().style),saved);
  assert.equal(await ev(()=>districts.focused()),0);
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
