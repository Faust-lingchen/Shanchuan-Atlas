import {chromium} from "playwright";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";

const b=await chromium.launch({channel:"chrome",headless:true});
try{
 for(const lang of ["",".en"]){
  const p=await b.newPage({viewport:{width:1440,height:900},acceptDownloads:true});
  const errors=[];p.on("pageerror",e=>{errors.push(e.message);console.error(e.stack)});
  await p.context().setOffline(true);p.setDefaultTimeout(18000);
  const ev=(fn,arg)=>p.evaluate(fn,arg);
  const click=k=>p.click("#"+k);
  const rows=()=>ev(()=>[...$("popRows").children].map(b=>[+b.dataset.id,+b.children[1].innerText.replaceAll(",","")]));
  const sum=list=>list.reduce((n,r)=>n+r[1],0);
  const save=async key=>{
    await click("save");
    const [file]=await Promise.all([p.waitForEvent("download",{timeout:45000}),p.click('[data-file="'+key+'"]')]);
    return readFile(await file.path());
  };
  await p.goto(new URL("../dist/Shanchuan-Atlas-v4.12.0"+lang+".html"+(lang?"#population":""),import.meta.url).href);
  await p.waitForFunction(()=>!!model&&!dirtyMap&&!worker,null,{timeout:90000});
  await ev(()=>{$("autoSave").checked=false;clearTimeout(saveTimer);hint("")});
  if(!lang){
    await p.click('[data-pane="population"]');
    assert.ok(await p.isVisible("#popInfo"));
    assert.equal((await save("popCsv")).toString().trim().split(/\r?\n/).length,2);
    await click("popExample");
  }
  await p.waitForSelector("#popRows button");
  assert.deepEqual(await ev(()=>[pane,tab]),["population","population"]);
  const before=await rows();assert.equal(before.length,6);assert.equal(sum(before),30000000);
  const doc=await ev(()=>districts.settings().code.length);
  await p.fill("#popTotal","13456789");await p.press("#popTotal","Enter");
  await p.selectOption("#popPreset","coast");
  await p.click("#popAdjust summary");await p.focus("#popRiver");await p.keyboard.press("ArrowRight");
  assert.equal(await p.inputValue("#popPreset"),"custom");
  await p.uncheck("#popBorders");
  const adjusted=await rows();assert.equal(sum(adjusted),13456789);
  const expected=await ev(()=>population.settings());
  assert.equal(expected.river,13);assert.equal(expected.borders,false);
  const country=adjusted.find(([k])=>k===2);
  await p.click('#popRows [data-id="2"]');
  const parts=await rows();assert.equal(sum(parts),country[1]);assert.ok(parts.length>=8);
  await p.locator("#popRows button").first().click();
  assert.equal(await p.locator('#popRows [aria-pressed="true"]').count(),1);
  await click("popWorld");assert.deepEqual(await rows(),adjusted);
  const coords=await ev(()=>{
    const {items,grid}=districts.populationData(),{root}=districtData.graph(items);
    const i=grid.findIndex((v,i)=>root[v]===2&&[1,-1,w,-w].every(d=>root[grid[i+d]]===2));
    const r=canvas.getBoundingClientRect();
    return [r.x+(i%w+.5)*r.width/w,r.y+(Math.floor(i/w)+.5)*r.height/h];
  });
  await p.mouse.click(...coords);
  assert.equal(await p.inputValue("#popScope"),"2");
  await click("popWorld");
  const csv=(await save("popCsv")).toString().trim().split(/\r?\n/);
  assert.ok(csv.length>20);assert.equal(csv.slice(1).reduce((s,l)=>s+Number(l.split(",")[4]),0),13456789);
  const png=await save("view");assert.equal(png.subarray(1,4).toString(),"PNG");
  const saved=JSON.parse((await save("project")).toString());
  assert.equal(saved.studio.tab,"population");assert.deepEqual(saved.studio.population,expected);
  assert.equal(saved.studio.districts.code.length,doc);
  await click("popReset");assert.deepEqual(await rows(),before);
  await p.click('[data-tab="relief"]');
  assert.equal(await ev(()=>tab),"relief");
  await p.setInputFiles("#file",{name:"world.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(saved))});
  await p.waitForFunction(()=>!!model&&tab==="population"&&population.settings().total===13456789,null,{timeout:45000});
  assert.deepEqual(await rows(),adjusted);
  assert.deepEqual(await ev(()=>population.settings()),expected);
  await p.fill("#popTotal","0");await p.press("#popTotal","Enter");assert.equal(sum(await rows()),0);
  await p.fill("#popTotal","-1");await p.press("#popTotal","Enter");assert.equal(await p.inputValue("#popTotal"),"0");
  for(const width of [360,565,820,1024,1440]){
    await p.setViewportSize({width,height:width===565?320:790});await p.waitForTimeout(150);
    assert.ok(await ev(()=>{
      const box=s=>document.querySelector(s).getBoundingClientRect();
      const tabs=box("#tabs"),identity=box(".identity"),actions=box(".utilities");
      return $("panelScroll").scrollWidth<=$("panelScroll").clientWidth+1&&
        document.documentElement.scrollWidth<=innerWidth+1&&
        (tabs.top>=identity.bottom-1||(tabs.left>=identity.right-1&&tabs.right<=actions.left+1));
    }),lang+" overflow "+width);
  }
  assert.deepEqual(errors,[]);
  await p.close();
 }
}finally{await b.close()}
