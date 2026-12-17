import {chromium} from "playwright";
import assert from "node:assert/strict";
const browser=await chromium.launch({channel:"chrome",headless:true});
try{
 for(const lang of ["",".en"]){
  const p=await browser.newPage({viewport:{width:1440,height:900}});
  const errors=[];p.on("pageerror",e=>{errors.push(e.message);console.error(e.stack);});
  await p.context().setOffline(true);p.setDefaultTimeout(22000);
  const ev=(fn,arg)=>p.evaluate(fn,arg),click=id=>p.click("#"+id);
  const marks=()=>ev(()=>studio.places.items);
  const preview=()=>ev(()=>$("stMarks").innerHTML);
  const select=(id,value)=>p.selectOption("#"+id,String(value));
  const count=n=>p.fill("#stCount",String(n));
  await p.goto(new URL("../dist/Shanchuan-Atlas-v4.12.0"+lang+".html#settlements",import.meta.url).href);
  await p.waitForSelector("#stPreview",{timeout:90000});
  await ev(()=>{$("autoSave").checked=false;clearTimeout(saveTimer);hint("")});
  const borders=await ev(()=>districts.settings().code);
  assert.equal(await p.inputValue("#stSystem"),"poly");
  await count(40);await click("stPreview");const first=await preview();
  assert.equal(await p.textContent("#stAdded"),"40");
  assert.equal(await ev(()=>collectProject().studio.places.items.length),0);
  await click("stCancel");assert.deepEqual(await marks(),[]);
  await click("stPreview");assert.equal(await preview(),first);
  await click("stOptions");await p.fill("#stSeed","second seed");
  assert.ok(await p.isHidden("#stApply"));
  await click("stPreview");assert.notEqual(await preview(),first);
  await click("stApply");
  const a=await marks();
  assert.equal(a.length,40);assert.equal(a.filter(o=>o.kind==="capital").length,6);
  assert.ok(await ev(()=>studio.places.items.every(o=>mask[Math.floor(o.y)*w+Math.floor(o.x)])));
  assert.equal(new Set(a.map(o=>o.name)).size,40);
  await click("stUndo");assert.deepEqual(await marks(),[]);
  await click("stPreview");await click("stApply");assert.deepEqual(await marks(),a);
  const hit=await ev(()=>{
    const b=canvas.getBoundingClientRect(),o=studio.places.items[0];
    return [b.left+o.x*b.width/w,b.top+o.y*b.height/h];
  });
  await p.mouse.click(...hit);await click("stLock");
  assert.equal((await marks())[0].siteLocked,true);
  await select("stMode","replace");await p.fill("#stSeed","replacement");await click("stPreview");
  assert.equal(await p.textContent("#stRemoved"),"39");
  await click("stApply");const b=await marks();
  assert.equal(b.length,40);assert.deepEqual(b[0],{...a[0],siteLocked:true});
  assert.equal(b.filter(o=>o.kind==="capital").length,6);
  await click("stBack");
  assert.ok(await p.isHidden("#stMarks"));assert.ok(await p.isHidden("#stMap"));
  const doc=await ev(()=>packProject());
  assert.equal(doc.studio.settlements.seed,"replacement");
  await p.click('[data-tab="relief"]');
  await p.setInputFiles("#file",{name:"sites.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(doc))});
  await p.waitForFunction(()=>model&&tab==="population"&&studio.places.items.length===40,null,{timeout:45000});
  assert.deepEqual(await marks(),b);
  await click("stOpen");assert.equal(await p.inputValue("#stSeed"),"replacement");
  await select("stScope",2);await count(18);await click("stPreview");await click("stApply");
  const c=await marks();
  assert.deepEqual(c.slice(0,b.length),b);
  assert.ok(c.length>b.length);
  assert.equal(await ev(()=>{
    const {items,grid}=districts.populationData(),{root}=districtData.graph(items);
    return studio.places.items.filter(o=>root[grid[Math.floor(o.y)*w+Math.floor(o.x)]]===2).length;
  }),18);
  assert.equal(await ev(()=>districts.settings().code),borders);
  await p.keyboard.press("Control+z");assert.deepEqual(await marks(),b);
  await click("stHeat");assert.ok(await p.isHidden("#stMap"));
  await click("stPreview");await p.keyboard.press("Escape");assert.ok(await p.isHidden("#stApply"));
  for(const width of [360,820,1366]){
    await p.setViewportSize({width,height:820});await p.waitForTimeout(90);
    assert.ok(await ev(()=>["panelScroll","settlements","stInspect"].every(id=>$(id).scrollWidth<=$(id).clientWidth+1)));
  }
  await click("stBack");await ev(()=>{placeSheet.layer("settlement").locked=true;});
  await click("stOpen");assert.ok(await p.isDisabled("#stPreview"));
  // Leave the site overlay up while replacing the original map with a wider one.
  const png=await ev(()=>{
    const layer=document.createElement("canvas");layer.width=2048;layer.height=840;
    const c=layer.getContext("2d");c.fillStyle="#fff";c.fillRect(60,60,1740,600);
    return layer.toDataURL().split(",")[1];
  });
  await p.setInputFiles("#file",{name:"different-size.png",mimeType:"image/png",buffer:Buffer.from(png,"base64")});
  await p.waitForFunction(()=>w===2048&&h===840&&tab==="mask"&&!model);
  assert.ok(await ev(()=>!settlements.active()&&!paper.classList.contains("siting")));
  assert.deepEqual(errors,[]);await p.close();
 }
}finally{await browser.close();}
