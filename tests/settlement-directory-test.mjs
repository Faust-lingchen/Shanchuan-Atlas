// Exercise both directories through the same offline editor and project.
import {chromium} from "playwright";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";

const browser=await chromium.launch({channel:"chrome",headless:true});
try{
 for(const lang of ["",".en"]){
  const p=await browser.newPage({viewport:{width:1500,height:970}});
  await p.context().setOffline(true);
  const errors=[];p.on("pageerror",e=>{errors.push(e.message);console.error(e.stack);});
  const ev=(fn,v)=>p.evaluate(fn,v),click=selector=>p.click(selector,{timeout:9000});
  const items=()=>ev(()=>studio.places.items);
  const types=()=>ev(()=>[...$("pnKinds").children].map(b=>b.dataset.kind));
  const marker=async({x,y})=>{
    const pt=await ev(([x,y])=>{const b=canvas.getBoundingClientRect();return [b.x+b.width*x/w,b.y+b.height*y/h];},[x,y]);
    await p.mouse.click(...pt);
  };
  const place=async(kind,name,x,y)=>{
    await click("[data-kind="+kind+"]");await p.fill("#pnName",name);
    if(kind==="port")await p.uncheck("#hpSnap"); // Free marker compatibility, including inland labels.
    await click("#pnPlace");
    await marker({x,y});await click("#pnSave");
  };
  await p.goto(new URL("../dist/Shanchuan-Atlas-v4.12.0"+lang+".html",import.meta.url).href);
  await p.waitForFunction(()=>model&&!worker&&!dirtyMap,null,{timeout:70000});
  await ev(()=>{$("autoSave").checked=false;clearTimeout(saveTimer);});
  await click("[data-pane=places]");
  const natural=await types();
  assert.deepEqual(natural,["landmark","port","airport","ruin","peak","island","range","river","sea","lake","strait","region"]);
  for(const [i,kind] of natural.slice(0,4).entries()){
    if(i)await click("#pnAdd");
    await place(kind,"Site "+i,300+i*105,418);
    assert.equal(await p.locator("#place-facility [data-symbol="+kind+"]").count(),1);
  }
  const facilities=await items();
  assert.equal(facilities[1].symbol,"port");
  assert(facilities.every(o=>!o.siteRole&&o.popTarget==null));
  await click("#pnAdd");await p.fill("#pnName","Unplaced");
  await click("#pnGoTowns");
  assert.deepEqual(await types(),["city","capital"]);
  const addText=await p.textContent("#stManual");
  assert.equal(await p.inputValue("#pnName"),"");
  assert(await p.isHidden("#stMarks"));
  await marker(facilities[0]);assert.equal(await ev(()=>places.focused()),-1);
  await place("capital","Haven",741,194);
  assert.equal(await p.locator(".pnItem").count(),1);
  assert.equal((await items())[4].kind,"capital");
  const [csv]=await Promise.all([p.waitForEvent("download"),ev(()=>population.cityCsv())]);
  const table=await readFile(await csv.path(),"utf8");
  assert(table.includes("Haven")&&!table.includes("Site "));
  await click("#stAuto");await p.fill("#stCount","8");await click("#stPreview");
  assert.equal((await items()).length,5);
  await click("#stDirectory");await click('#keyPopup [value="no"]');
  assert(await p.isVisible("#stApply"));
  await click("#stApply");
  const generated=await items();
  assert.equal(generated.length,12);assert.deepEqual(generated.slice(0,4),facilities);
  const site=generated.find(o=>o.siteRole);
  await marker(site);await click("#stEditCity");
  assert.equal(await p.inputValue("#pnName"),site.name);
  await click("#stAuto");assert.equal(await p.textContent("#stManual"),addText);
  await marker(site);await click("#stEditCity");
  await p.fill("#pnName","Renamed");await p.keyboard.press("Control+s");
  assert((await items()).find(o=>o.name==="Renamed").siteLocked);
  assert.equal(await p.locator(".pnItem").count(),8);
  await click("[data-pane=places]");
  assert.equal(await p.inputValue("#pnName"),"Unplaced");
  assert.deepEqual(await types(),natural);
  await marker(site);assert.equal(await ev(()=>places.focused()),-1);
  await click("[data-place-view=index]");assert.equal(await p.locator(".pnItem").count(),4);
  await click("#pnAll");await click("#pnRemove");await click('#keyPopup [value="yes"]');
  await p.waitForFunction(()=>studio.places.items.length===8);
  assert((await items()).every(o=>["city","capital"].includes(o.kind)));
  await click("[data-pane=population]");await click("#stOpen");await click("#stDirectory");
  await click("#pnListUndo");assert.deepEqual(await items(),generated.slice(4));
  await click("[data-pane=places]");await click("#pnListUndo");assert.deepEqual(await items(),generated);
  await click("[data-pane=population]");await click("#stOpen");await click("#stUndo");
  assert.deepEqual(await items(),generated.slice(0,5));
  await click("#stDirectory");await click("#pnListRedo");assert.deepEqual(await items(),generated);
  await click("#stBack");assert(await p.isVisible("#popStats"));
  await click("[data-pane=places]");
  // An explicit kind always wins. Only unnamed categories depend on the active editor.
  await p.setInputFiles("#pnFile",{name:"mixed.csv",mimeType:"text/csv",buffer:Buffer.from("name,x,y,kind\nUnspecified,248,422,\nTown,304,425,city\nBerth,446,425,港口")});
  await p.waitForFunction(()=>studio.places.items.length===15);
  assert.deepEqual((await items()).slice(-3).map(o=>o.kind),["landmark","city","port"]);
  await click("#pnListUndo");assert.equal((await items()).at(-1).name,"Town");
  await click("[data-pane=population]");await click("#stOpen");await click("#stDirectory");
  await click("#pnListUndo");assert.deepEqual(await items(),generated);
  await click("#stManual");
  for(const width of [360,820,1400]){
    await p.setViewportSize({width,height:850});await p.waitForTimeout(120);
    assert(await ev(()=>["panelScroll","stModes","pnKinds","pnWorkspace"].every(id=>$(id).scrollWidth<=$(id).clientWidth+1)));
  }
  const legacy=await ev(()=>{
    const stack=studio.places.stack.filter(l=>l.id!=="facility").reverse();
    Object.assign(stack[0],{locked:true,opacity:45,blend:"multiply"});
    const migrated=placeArt.newStack(stack);
    return [stack,migrated.filter(l=>l.id!=="facility"),migrated.length];
  });
  assert.deepEqual(legacy[0],legacy[1]);assert.equal(legacy[2],8);
  const doc=await ev(()=>packProject());
  await ev(d=>{model=null;return openDocument(d,"roundtrip.json");},doc);
  await p.waitForFunction(()=>!!model&&!worker,null,{timeout:50000});
  assert.deepEqual(await items(),generated);assert.deepEqual(errors,[]);
  await p.close();
 }
}finally{await browser.close();}
