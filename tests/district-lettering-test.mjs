// Offline UI check. Dragging never writes ownership pixels or partial strokes.
import {chromium} from "playwright";
import {readFile} from "node:fs/promises";
import assert from "node:assert/strict";
import {clickExport} from "./helpers/exports.mjs";
const b=await chromium.launch({channel:"chrome",headless:true});
try{
  const p=await b.newPage({viewport:{width:1600,height:960},acceptDownloads:true});
  const errors=[];p.on("pageerror",e=>errors.push(e.message));
  p.setDefaultTimeout(15000);
  const ev=(f,a)=>p.evaluate(f,a),click=s=>p.click(s),press=k=>p.keyboard.press(k);
  const point=xy=>ev(([x,y])=>{const r=canvas.getBoundingClientRect();return [r.x+x*r.width/w,r.y+y*r.height/h]},xy);
  const center=async sel=>{const r=await p.locator(sel).boundingBox();return [r.x+r.width/2,r.y+r.height/2]};
  const marks=(id=3)=>ev(id=>districts.settings().items.find(o=>o.id===id).captionLayouts?.atlas,id);
  const view=k=>click('[data-dview="'+k+'"]');
  const file=async id=>{
    const [d]=await Promise.all([p.waitForEvent("download",{timeout:35000}),clickExport(p,'[data-file="'+id+'"]')]);
    return readFile(await d.path());
  };
  const drag=async (sel,dx,dy,cancel=false)=>{
    const [x,y]=await center(sel);
    await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x+dx,y+dy,{steps:6});
    if(cancel)await press("Escape");
    await p.mouse.up();
  };
  await p.context().setOffline(true);
  await p.goto(new URL("../dist/Shanchuan-Atlas-v4.12.0.html#districts",import.meta.url).href);
  await p.waitForSelector("#daPresets button",{timeout:85000});
  await ev(()=>{$("autoSave").checked=false;clearTimeout(saveTimer);hint("");});
  const orig=await ev(()=>districts.settings()),raw=await file("daMask");
  await view("letter");
  const name="#daArt #da-type-3-0";
  await drag(name,-15,8,true);assert.equal(await marks(),undefined);
  await drag(name,-15,8);assert.equal(await p.inputValue("#dlTarget"),"3");
  const moved=await marks();assert(moved?.length===1);
  await press("Control+z");assert.equal(await marks(),undefined);
  await press("Control+y");assert.deepEqual(await marks(),moved);
  await drag('#daLetterOverlay [data-handle=turn]',-6,16);assert((await marks())[0].angle>6);
  await drag('#daLetterOverlay [data-handle=curve]',0,-10);assert((await marks())[0].bend>2);
  await click("#dlSketch");
  for(let i=20;i>=0;i--){
    await p.mouse.move(...await point([565+i*13,262-48*Math.sin(i*Math.PI/20)+i*.6]));
    if(i===20)await p.mouse.down();
  }
  await p.mouse.up();
  const arc=await marks();assert(arc[0].bend>15&&arc[0].angle>1&&arc[0].angle<5);
  assert.equal(await p.textContent(name+" textPath"),"海岬联邦");
  await click("#dlLock");const pinned=await marks();
  assert(pinned[0].locked);assert(await p.isDisabled("#dlSketch"));
  await press("ArrowRight");assert.deepEqual(await marks(),pinned);
  await click("#dlAdd");await p.mouse.click(...await point([1070,445]));
  const pair=await marks();assert.equal(pair.length,2);assert(!pair[1].locked);
  await click("#dlFlat");await p.locator('[data-typo=size]').fill("14");
  await p.locator('[data-typo=gap]').fill("10");await p.locator('[data-typo=angle]').fill("0");
  const resized=await marks();assert.deepEqual(resized[0],pinned[0]);
  assert.equal(resized[1].bend,0);assert.equal(resized[1].size,14);
  assert(await p.isDisabled("#dlReset"));
  await click("#dlDelete");assert.deepEqual(await marks(),pinned);
  await click("#dlUndo");assert.deepEqual(await marks(),resized);
  await view("edit");await p.fill("#daName","岬湾共和国");await click("#daSave");
  assert.deepEqual(await marks(),resized);
  assert.deepEqual(await p.locator('#daArt text[data-owner="3"]').allTextContents(),["岬湾共和国","岬湾共和国"]);
  await view("letter");
  const province=await ev(()=>document.querySelector("#province-labels text").dataset.owner);
  await p.selectOption("#dlTarget",province);await p.locator('[data-typo=bend]').fill("-15");
  assert.equal((await marks(+province))[0].bend,-15);
  await view("style");await click('[data-layer="provinceText"]');await view("letter");
  assert(await p.isVisible("#dlReveal"));await click("#dlReveal");
  assert(await p.isVisible("#dlAdjust"));
  const xml=(await file("daSVG")).toString();
  assert(!/dl-ghost|dl-mini|data-handle|daLetterOverlay/.test(xml));
  assert.deepEqual(await ev(xml=>{
    const doc=new DOMParser().parseFromString(xml,"image/svg+xml");
    return [!!doc.querySelector("parsererror"),doc.querySelectorAll("textPath").length,
       [...doc.querySelectorAll("textPath")].every(t=>!!doc.querySelector(t.getAttribute("href"))),
       doc.querySelectorAll('text[data-owner="3"]').length];
  },xml),[false,2,true,2]);
  const png=await file("view");assert.equal(png.toString("ascii",1,4),"PNG");
  assert.deepEqual(raw,await file("daMask"));
  await view("style");await p.selectOption("#daNation","3");
  // The domestic preset starts with country names hidden.
  assert.equal(await p.locator("#country-labels text").count(),0);
  await click('[data-layer="countryText"]');
  const untouched=(await file("daCountry")).toString();
  assert(!untouched.includes('id="da-type-3-1"'));
  await view("letter");await p.selectOption("#dlFrom","atlas");await click("#dlPaste");
  const nation=(await file("daCountry")).toString();
  assert(nation.includes('id="da-type-3-1"')&&nation.includes("textPath"));
  await click("#daUnfocus");
  const doc=await ev(()=>packProject());
  assert.equal(doc.studio.districts.code,orig.code);
  await ev(d=>{model=null;return openDocument(d,"letter.json")},doc);
  await p.waitForFunction(()=>!!model&&!worker&&!dirtyMap,null,{timeout:90000});
  assert.deepEqual(await marks(),resized);
  assert.equal((await marks(+province))[0].bend,-15);
  if(await ev(()=>pane!=="districts"||$("propertyPanel").inert))await click("[data-pane=districts]");
  await view("letter");await p.selectOption("#dlTarget","3");
  await click("#dlLock");await click("#dlReset");assert.equal(await marks(),undefined);
  await click("#dlUndo");assert.equal((await marks()).length,2);
  assert.deepEqual(await ev(()=>districtType.read([null,{}, {x:NaN,y:4},{x:-1,y:10,size:99,bend:70,angle:100,locked:"no"}])),
     [{x:0,y:10,size:80,gap:10,bend:45,angle:90,locked:false}]);
  await view("edit");
  await p.fill("#daName","岬&<岛>");await click("#daMeta summary");
  await p.fill("#daAlias","Federation of Coastal States");await click("#daSave");
  assert.deepEqual(await p.locator(name+" textPath").allTextContents(),["岬&<岛>","Federation of Coastal States"]);
  assert(await ev(()=>{
    const [primary,alias]=document.querySelectorAll("#da-type-3-0 text");
    const length=document.querySelector("#da-type-3-0 path").getTotalLength();
    const main=primary.getComputedTextLength(),translation=alias.getComputedTextLength();
    return Number(alias.getAttribute("letter-spacing"))<2&&translation>0&&
      translation<main*1.15&&length<main*1.3&&length>=translation;
  }));
  assert.deepEqual(errors,[]);
}finally{await b.close()}
