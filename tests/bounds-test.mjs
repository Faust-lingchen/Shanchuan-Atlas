import {chromium} from "playwright";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const source=["sample","field"].map(n=>readFileSync(new URL("../src/circulation/"+n+".js",import.meta.url),"utf8")).join("\n");
const {solveFlow,sampleFlow,flowLatitude}=new Function(source+"\nreturn {solveFlow,sampleFlow,flowLatitude}")();
// The full vertical extent of these regional maps lies inside one wind belt.
for(const [latN,latS,dir] of [[52,35,1],[23,8,-1],[-35,-52,1],[-71,-88,-1]]){
  const w=90,h=58,mask=new Uint8Array(w*h),meters=new Float32Array(w*h);
  const f=solveFlow({w,h,mask,meters,latN,latS,lat:(latN+latS)/2});
  for(const y of [1,h/2,h-1]){
    assert.equal(flowLatitude(f,y,h),latN-(latN-latS)*y/h);
    for(const x of [1,w/2,w-1])for(const wind of [true,false])
      assert(dir*sampleFlow(f,x,y,wind).u>0,"flow must follow the specified latitude belt");
  }
}

const browser=await chromium.launch({channel:"chrome",headless:true});
try{
  const page=await browser.newPage({viewport:{width:1350,height:915}});
  const errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  const check=fn=>page.evaluate(fn);
  const click=s=>page.click(s);
  const idle=()=>page.waitForFunction(()=>!!model&&!worker&&!dirtyMap,null,{timeout:50000});
  async function fill(id,n){
    await page.fill("#"+id,String(n));
    await page.locator("#"+id).blur();
  }
  async function open(doc){
    await check(()=>window.lastMap=model);
    await page.setInputFiles("#file",{name:"bounds.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(doc))});
    await page.waitForFunction(()=>!!model&&!worker&&model!==window.lastMap);
  }
  const edges=()=>check(()=>["latN","latS","lonW","lonE"].map(k=>$(k).valueAsNumber));
  await page.goto(new URL("../dist/Shanchuan-Atlas-v4.10.0.html",import.meta.url).href);
  await idle();
  await check(()=>{
    $("autoSave").checked=false;
    window.original={z:model.meters.slice(),rivers:JSON.stringify(model.rivers),
      temp:model.temperature.slice(),rain:model.rainfall.slice(),eco:model.biome.slice()};
  });
  await click('[data-tab="temp"]');
  await click('[data-pane="setup"]');
  assert(await page.isHidden("#lat"));
  await click("#gridToggle");
  await fill("lonW",170);await fill("lonE",-170);
  assert.deepEqual(await check(()=>[mapGuides.point(-.5,-.5),mapGuides.point(w/2-.5,h/2-.5),
    mapGuides.point(w-.5,h-.5),dirtyMap]),[{lat:64,lon:170},{lat:22,lon:-180},{lat:-20,lon:-170},false]);
  assert.match(await page.textContent("#boundsStatus"),/跨 180/);
  assert(await check(()=>model.temperature.every((v,i)=>v===original.temp[i])));
  await fill("lonE",170);
  assert(await page.locator("#boundsStatus.invalid").count());
  assert.equal(await check(()=>mapGuides.settings().lonE),-170);
  await fill("lonE",-170);
  await fill("latN",91);
  assert(await page.isDisabled("#applyLatitude"));
  await fill("latN",-21);
  assert.match(await page.textContent("#boundsStatus"),/北界必须/);
  // Narrow the map around exactly the old midpoint. Comparing just lat would
  // miss this change and leave the wind cache and seasons stale.
  await fill("latN",31.25);await fill("latS",12.75);
  assert.deepEqual(await check(()=>[dirtyMap,settings().lat,settings().latN,model.climate.latN]),[true,22,31.25,64]);
  await click('[data-pane="survey"]');
  assert.deepEqual(await edges(),[31.25,12.75,170,-170]);
  await click("#applyLatitude");await idle();
  assert.deepEqual(await check(()=>[model.climate.latN,model.climate.latS,model.climate.lat,tab,
    model.temperature.some((v,i)=>v!==original.temp[i]),model.rainfall.some((v,i)=>v!==original.rain[i]),
    model.biome.some((v,i)=>v!==original.eco[i]),model.meters.every((v,i)=>v===original.z[i]),
    JSON.stringify(model.rivers)===original.rivers]),[31.25,12.75,22,"temp",true,true,true,true,true]);
  assert(await check(()=>[circulation.parameters(model.climate),climateUI.config(),climateUI.ecoClimateFor(model)]
    .every(c=>c.latN===31.25&&c.latS===12.75)));
  assert.match(await page.textContent("#gridOverlay"),/180°/);
  assert(!/°S/.test(await page.textContent("#gridOverlay")));
  await check(()=>historyStep(false));
  assert.deepEqual(await check(()=>[model.climate.latN,dirtyMap,mapGuides.point(-.5,-.5).lat]),[64,true,64]);
  await check(()=>historyStep(true));await idle();
  assert.equal(await check(()=>model.climate.latS),12.75);
  const doc=await check(()=>packProject());
  await click("#worldExtent");
  assert.deepEqual(await edges(),[90,-90,-180,180]);
  await click("#applyLatitude");await idle();
  assert.deepEqual(await check(()=>[mapGuides.point(-.5,-.5).lat,mapGuides.point(w-.5,h-.5).lat,settings().lat]),[90,-90,0]);
  await open(doc);await idle();
  assert.deepEqual(await edges(),[31.25,12.75,170,-170]);
  await click('[data-pane="survey"]');
  await fill("latN",-65);await fill("latS",-82);
  await fill("lonW",11.01);await fill("lonE",11.05);
  await click("#applyLatitude");await idle();
  assert.deepEqual(await check(()=>[model.climate.lat,model.climate.latN,settings().latS]),[-73.5,-65,-82]);
  assert.match(await page.textContent("#gridOverlay"),/11\.0\d+°E/);
  assert(!/NaN|Infinity/.test(await page.innerHTML("#gridOverlay")));
  await check(()=>climateUI.request());await idle();
  assert.deepEqual(await check(()=>[model.link.spec.latN,model.link.spec.latS]),[-65,-82]);
  const polar=await check(()=>packProject());
  await open(polar);await idle();
  assert.deepEqual(await edges(),[-65,-82,11.01,11.05]);
  assert.deepEqual(await check(()=>[model.climate.lat,model.link.spec.latN,model.link.spec.latS]),[-73.5,-65,-82]);
  // A genuine old-style coordinate block only contains a centre and span.
  const old=structuredClone(doc);
  for(const obj of [old.cfg,old.studio.snapshot.climate]){
    delete obj.latN;delete obj.latS;obj.lat=-15;
  }
  delete old.studio.geography.lonW;delete old.studio.geography.lonE;
  Object.assign(old.studio.geography,{longitude:175,lonSpan:40});
  await open(old);await idle();
  assert.deepEqual(await edges(),[27,-57,155,-165]);
  assert.deepEqual(errors,[]);
  console.log("Custom coordinate limits, same-centre resize, date line, climate, undo, global and polar grids OK");
}finally{await browser.close();}
