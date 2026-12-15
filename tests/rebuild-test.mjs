import {clickExport,openExports} from "./helpers/exports.mjs";
import {chromium} from "playwright";
import assert from "node:assert/strict";
import {gzipSync,gunzipSync} from "node:zlib";
import {readFileSync} from "node:fs";
const browser=await chromium.launch({channel:"chrome",headless:true});
const errors=[];
try{
  const p=await browser.newPage({viewport:{width:1440,height:870}});
  p.on("pageerror",e=>errors.push(e.message));
  p.on("console",m=>{if(m.type()==="error")errors.push(m.text().slice(0,240));});
  const wait=()=>p.waitForFunction(()=>!!model&&!worker,null,{timeout:40000});
  const open=async doc=>{
    await p.evaluate(()=>window.prev=model);
    await p.setInputFiles("#file",{name:"test.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(doc))});
    await p.waitForFunction(()=>!!model&&model!==window.prev&&!worker);
  };
  const download=async button=>{
    const [f]=await Promise.all([p.waitForEvent("download"),clickExport(p,button)]);
    return readFileSync(await f.path(),"utf8");
  };
  const refresh=async k=>{
    await p.evaluate(k=>requestRebuild(k),k);await wait();
    assert.equal(await p.evaluate(()=>changes.at(-1)?.kind),"rebuild");
    assert.deepEqual(errors,[]);
  };
  const fingerprint=()=>p.evaluate(()=>{
    const hash=field=>{
      let h=2166136261;
      for(const b of new Uint8Array(field.buffer,field.byteOffset,field.byteLength))h=Math.imul(h^b,16777619);
      return h;
    };
    const sum=(src,keys)=>keys.map(k=>src[k]&&hash(src[k]));
    return {
      geometry:[...sum(model,["meters","mask","elevation"]),hash(locks),JSON.stringify(model.rivers),JSON.stringify(markEdits),JSON.stringify(profile)],
      rain:hash(model.rainfall),temp:hash(model.temperature),shade:hash(model.shade),depth:hash(model.depth),
      eco:sum(model,["biome","habitat"]),base:model.link?sum(model.link.base,["rainfall","temperature","biome","habitat"]):null
    };
  });
  await p.goto(new URL("../dist/Shanchuan-Atlas-v4.10.0.html",import.meta.url).href);
  await wait();
  const legacy=await p.evaluate(()=>{
    $("autoSave").checked=false;
    $("weight").value=222;$("monsoon").value=88;$("diam").value=297;
    const c=document.createElement("canvas");c.width=320;c.height=208;
    const b=c.getContext("2d");b.fillStyle="#000";b.fillRect(0,0,320,208);
    b.fillStyle="#fff";b.fillRect(65,40,190,128);b.fillStyle="#000";b.fillRect(120,85,40,24);
    return {type:"az-relief-2",label:"旧地图",png:c.toDataURL(),
      cfg:{points:20000,seed:"0005",rain:154,lat:0,threshold:0,mode:"luma",density:80,current:-35},
      sim:{season:-1,erosion:0,plates:0},streams:false,invert:false};
  });
  await open(legacy);
  assert.deepEqual(await p.evaluate(()=>[
    settings().seed,settings().lat,settings().rain,settings().threshold,settings().weight,simConfig().season,
    simConfig().monsoon,simConfig().current,simConfig().plates,$("streams").checked,$("rain").previousElementSibling.value,
    $("diam").value,$("weightReadout").value,!!model.mask[95*w+130]
  ]),["0005",0,154,0,94,-1,35,-35,0,false,"154%","62","94%",false]);
  await p.click("#configDetails summary");
  await p.waitForSelector("#configList details[open] div");
  assert.match(await p.innerText("#configList"),/降水量\s*154%/);
  assert.match(await p.innerText("#configList"),/补齐/);
  await p.click('[data-pane="atlas"]');
  await p.selectOption("#oceanBands","7");await p.selectOption("#oceanPalette","teal");
  const svg=await download("[data-file=atlasSVG]");
  assert(!/<image|base64|NaN|undefined|Infinity/.test(svg));
  assert(svg.includes('id="bathymetry"')&&svg.includes('data-relative-depth="7"'));
  assert.equal(await p.evaluate(()=>new Set([...$("bathymetry").children].map(path=>path.getAttribute("fill"))).size),7);
  await p.selectOption("#topoMode","raster");
  const water=await p.evaluate(()=>{
    const data=ctx(canvas).getImageData(0,0,w,h).data;
    const color=i=>Array.from(data.slice(4*i,4*i+3));
    return [color(95*w+130),rgb(topoThemes.classic.water[1]),oceanReadout(95*w+130),oceanReadout(0)];
  });
  assert.deepEqual(water[0],water[1]);assert.equal(water[2],"内陆湖");assert.match(water[3],/相对水深/);
  await p.selectOption("#topoMode","vector");await p.selectOption("#oceanBands","0");
  assert.equal(await p.locator("#bathymetry").count(),0);
  await p.selectOption("#oceanBands","7");
  await p.evaluate(()=>{
    const i=w*55+90;locks[i]=1;model.meters[i]=3030.375;
    model.rivers[0].name="手绘河";model.rivers[0].factor=1.55;
    markEdits.pins.push({x:90,y:55,iso:3030,type:"spot"});modified=true;
    profile=[[90,55],[155,75]];
    selectTool("dry");$("power").value=65;$("brush").value=71;$("erase").checked=true;
    $("areaCut").value=0;$("showDivides").checked=false;$("diam").value=110;
    $("flowTurn").value=-40;$("climateStrength").value=65;$("ecoBanks").value=0;
    $("markCurve").checked=false;$("topoMinorWidth").value=45;$("mapKm").value=7750;
    $("weight").value=121;$("seed").value="旧档 A";
    switchPane("organize");
  });
  const saved=JSON.parse(await download("[data-file=project]"));
  assert.equal(saved.type,"az-relief-4.2");
  const before=await fingerprint();
  await p.evaluate(()=>{$("diam").value=90;$("seed").value="0000";$("flowTurn").value=80;});
  await open(saved);
  assert.deepEqual(await fingerprint(),before);
  const restored=await p.evaluate(()=>{
    const a=collectProject();
    return [a.cfg,a.sim,a.topography,a.studio.tools,a.studio.ecology,a.studio.circulation,a.studio.climateView,a.studio.km];
  });
  const {cfg,sim,topography,studio}=saved;
  assert.deepEqual(restored,[cfg,sim,topography,studio.tools,studio.ecology,studio.circulation,studio.climateView,studio.km]);
  // A pre-habitat snapshot with empty weather and water fields. Never
  // discard its edited float values, pins, locks or channel geometry.
  const old=structuredClone(saved),s=old.studio.snapshot,n=s.w*s.h;
  old.type="az-relief-3.5";delete s.ecoVersion;delete s.ecoSpec;delete s.climate;
  delete old.cfg.rain;delete old.sim.current;delete old.topography.oceanBands;
  const bytes=gunzipSync(Buffer.from(s.fields.data,"base64")).subarray(0,12*n);
  bytes.fill(0,8*n,11*n);s.fields.data=gzipSync(bytes).toString("base64");
  await open(old);
  const blank=await fingerprint();assert.deepEqual(blank.geometry,before.geometry);
  assert.match(await p.textContent("#layerHealth"),/降水/);
  await p.evaluate(()=>{switchPane("setup");$("rain").value=205;$("rain").dispatchEvent(new Event("input"));});
  await p.click("#newRain");await wait();
  const wet=await fingerprint();
  assert.notEqual(wet.rain,blank.rain);assert.deepEqual({...wet,rain:blank.rain},blank);
  await openExports(p);assert.deepEqual(await p.evaluate(()=>[tab,dirtyMap,document.querySelector("[data-file=atlasSVG]").disabled]),["rain",false,false]);await p.keyboard.press("Escape");
  await p.click("#openRebuild");await p.click('#rebuildPanel [data-act="undo"]');
  assert.deepEqual(await fingerprint(),blank);
  await p.click('#rebuildPanel [data-act="redo"]');assert.deepEqual(await fingerprint(),wet);
  await refresh("temp");const warm=await fingerprint();
  assert.equal(await p.evaluate(()=>tab),"temp");
  assert.notEqual(warm.temp,wet.temp);assert.deepEqual({...warm,temp:wet.temp},wet);
  await refresh("depth");const marine=await fingerprint();
  assert.notEqual(marine.depth,warm.depth);assert.deepEqual({...marine,depth:warm.depth},warm);
  await refresh("shade");await refresh("eco");
  assert((await fingerprint()).eco[1]);
  await p.evaluate(()=>{requestRebuild("all");cancel();});
  assert.equal(await p.evaluate(()=>worker===null&&basin===null),true);
  await p.selectOption("#rebuildTarget","all");await p.click("#rebuildNow");await wait();
  assert.deepEqual(await p.evaluate(()=>[!!basin,!!model.habitat,!!$("bathymetry"),dirtyMap]),[true,true,true,false]);
  assert.deepEqual((await fingerprint()).geometry,before.geometry);
  await p.evaluate(()=>climateUI.request());await wait();
  await refresh("all");const linked=await fingerprint();
  await refresh("all");assert.deepEqual(await fingerprint(),linked);
  await refresh("rain");assert.deepEqual(await fingerprint(),linked);
  await p.evaluate(()=>{requestRebuild("route");$("keyPopup").close("no");});
  assert.deepEqual(await fingerprint(),linked);
  const doc=await p.evaluate(()=>packProject());await open(doc);
  assert.deepEqual(await fingerprint(),linked);
  await p.evaluate(()=>{$("climateLink").click();});
  const unlinked=await fingerprint();assert.equal(unlinked.base,null);
  assert.deepEqual([unlinked.rain,unlinked.temp,...unlinked.eco],linked.base);
  assert.deepEqual(unlinked.geometry,before.geometry);
  // Standalone F32 files from earlier versions have no configuration.
  await p.evaluate(()=>switchPane("sculpt"));
  const grid=JSON.parse(await download("[data-file=float]"));
  delete grid.cfg;delete grid.sim;delete grid.topography;
  await open(grid);
  assert.deepEqual((await fingerprint()).geometry.slice(0,2),before.geometry.slice(0,2));
  assert.deepEqual(await p.evaluate(()=>[$("mode").value,+$("mapKm").value,!!fixedInput(),!!model.habitat]),["dem",7750,true,true]);
  await open(await p.evaluate(()=>packProject()));
  assert.equal(await p.evaluate(()=>fixedInput().every((z,i)=>z===model.meters[i])),true);
  // Image only: inspect the mask before any new terrain is synthesised.
  await p.setInputFiles("#file",{name:"legacy.png",mimeType:"image/png",buffer:Buffer.from(legacy.png.split(",")[1],"base64")});
  await p.waitForFunction(()=>!model&&tab==="mask"&&label==="legacy.png");
  await p.evaluate(()=>switchPane("organize"));await p.click("#rebuildNow");await wait();
  assert(await p.evaluate(()=>model.rainfall.some(Boolean)&&model.depth.some(Boolean)&&!!model.habitat));
  assert.deepEqual(errors,[]);
  console.log("Legacy projects, controls, ocean bands, selective rebuilds, linked baseline and PNG import passed");
}finally{await browser.close();}


