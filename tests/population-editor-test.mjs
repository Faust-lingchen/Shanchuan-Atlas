import {chromium} from "playwright";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const browser=await chromium.launch({channel:"chrome",headless:true});
try{
 for(const lang of ["",".en"]){
  const p=await browser.newPage({viewport:{width:1400,height:900},acceptDownloads:true});
  const errors=[];p.on("pageerror",e=>{errors.push(e.message);console.error(e.stack)});
  await p.context().setOffline(true);p.setDefaultTimeout(17000);
  const click=id=>p.click("#"+id),enter=(id,n)=>p.fill("#"+id,String(n)),get=id=>p.textContent("#"+id);
  const file=async id=>{
    await click("save");
    const [f]=await Promise.all([p.waitForEvent("download",{timeout:45000}),p.click('[data-file="'+id+'"]')]);
    return readFile(await f.path());
  };
  const csv=async id=>(await file(id)).toString().trim().split(/\r?\n/).slice(1).map(row=>row.split(","));
  const sum=(rows,i)=>rows.reduce((v,r)=>v+Number(r[i]),0);
  const select=id=>p.click('#ceList [data-id="'+id+'"]');
  const number=id=>get(id).then(s=>Number(s.replaceAll(",","")));
  await p.goto(new URL("../dist/Shanchuan-Atlas-v4.12.0"+lang+".html#population",import.meta.url).href);
  await p.waitForSelector("#popRows button",{timeout:90000});
  await p.evaluate(()=>{$("autoSave").checked=false;clearTimeout(saveTimer);hint("")});
  await click("popEdit");await select(1);await enter("ceTotal",13456789);
  const preview=await number("ceAllocated");
  await click("ceApply");
  assert.equal(await number('popRows [data-id="1"] span:nth-child(2)'),preview);
  await click("popUndo");assert.equal(await p.inputValue("#popTotal"),"30000000");
  await click("popEdit");await select(1);await enter("cePeople",1000000);await enter("ceRate",55);
  assert.equal(await number("ceOther strong"),550000);await click("ceCancel");
  await click("popSampleCities");assert.equal(await p.inputValue("#cePeople"),"");
  await select(2);assert.equal(await p.locator("#ceCities input").count(),3);
  await enter("cePeople",12000000);await enter("ceRate",62.5);await enter("ceCity1",7900000);
  assert.ok(await p.isDisabled("#ceApply"));
  await enter("ceCity1",1500000);assert.equal(await number("ceUrban"),7500000);
  assert.equal(await number("ceRural"),4500000);
  assert.deepEqual(await p.locator("#ceCities strong").allTextContents(),["4,000,000","1,500,000","2,000,000"]);
  await select(1);await enter("cePeople",20000000);assert.ok(await p.isDisabled("#ceApply"));
  await enter("cePeople",0);await select(2);
  assert.equal(await p.inputValue("#ceRate"),"62.5");
  for(const width of [360,565,820,1400]){
    await p.setViewportSize({width,height:width===565?320:800});await p.waitForTimeout(80);
    assert.ok(await p.evaluate(()=>["#censusDialog",".ceBody",".ceMain"].every(q=>{
      const el=document.querySelector(q);return el.scrollWidth<=el.clientWidth+1;
    })),lang+" overflow "+width);
  }
  await click("ceApply");
  assert.match(await get("popRate"),/25%/);
  await enter("popTotal",1000000);await p.press("#popTotal","Enter");
  assert.equal(await p.inputValue("#popTotal"),"30000000");
  await click("popUndo");assert.doesNotMatch(await get("popRate"),/25%/);
  await click("popEdit");await select(2);
  assert.equal(await p.inputValue("#ceRate"),"");
  await enter("cePeople",12000000);await enter("ceRate",62.5);await enter("ceCity1",1500000);
  await click("ceApply");await p.selectOption("#popPreset","river");
  await p.click('#popRows [data-id="2"]');assert.match(await get("popRate"),/62\.5%/);
  const regions=await csv("popCsv"),cities=await csv("popCitiesCsv");
  const province=regions.find(r=>r[0]==="2"&&Number(r[7])>0&&r[2]!=="" );
  const target='#popRows [data-id="'+province[2]+'"]';
  await p.click(target);
  assert.ok((await get("popUrban")).includes(Number(province[7]).toLocaleString("en-US")));
  await p.click(target);
  assert.equal(cities.length,18);assert.equal(sum(cities,5),7500000);
  assert.equal(sum(regions,4),30000000);assert.equal(sum(regions,7),7500000);
  assert.equal(sum(regions,8),22500000);assert.equal(sum(regions.filter(r=>r[0]==="2"),4),12000000);
  const saved=await file("project");
  await click("popEdit");await click("ceReset");await click("ceApply");
  assert.doesNotMatch(await get("popRate"),/62\.5%/);
  await p.click('[data-tab="relief"]');
  await p.setInputFiles("#file",{name:"test.json",mimeType:"application/json",buffer:saved});
  await p.waitForFunction(()=>!!model&&tab==="population"&&$("popRate").textContent.includes("25%"),null,{timeout:45000});
  assert.deepEqual(await csv("popCitiesCsv"),cities);assert.deepEqual(await csv("popCsv"),regions);
  await p.click('[data-tab="relief"]');assert.deepEqual(await csv("popCitiesCsv"),cities);
  assert.deepEqual(errors,[]);await p.close();
 }
}finally{await browser.close()}
