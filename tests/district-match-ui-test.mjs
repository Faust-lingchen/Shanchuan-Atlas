import assert from "node:assert/strict";
import {chromium} from "playwright";
import {fileURLToPath} from "node:url";
const browser=await chromium.launch({channel:"chrome",headless:true});
try{
 for(const lang of ["",".en"]){
  const p=await browser.newPage({viewport:{width:1366,height:768},acceptDownloads:true});
  const errors=[];p.on("pageerror",e=>{errors.push(e.message);console.error(e.stack)});
  p.setDefaultTimeout(18000);await p.context().setOffline(true);
  const ev=(fn,arg)=>p.evaluate(fn,arg),click=s=>p.click("#"+s);
  await p.goto(new URL("../dist/Shanchuan-Atlas-v4.12.0"+lang+".html#districts",import.meta.url).href);
  await p.waitForSelector("#daPresets button",{timeout:90000});
  await ev(()=>{$("autoSave").checked=false;clearTimeout(saveTimer);hint("")});
  await p.click("[data-dview=edit]");
  const original=await ev(()=>districts.settings());
  assert.equal(original.items.length,26);
  const upload=async()=>{
    await p.setInputFiles("#daFile",fileURLToPath(new URL("../assets/country-match-example.png",import.meta.url)));
    await p.check("#daAllSteps");
    await p.waitForSelector("#daAccept");
  };
  const open=async()=>{await click("daMatch");await p.waitForSelector("#cmNewMap svg")};
  const borders=async()=>{await click("daCheckImport");await p.waitForSelector("#ddApply:enabled")};
  const value=()=>p.inputValue("#cmPick");
  const map=(which,id)=>p.locator("#cm"+which+"Map path[data-ih='"+id+"']").dispatchEvent("click");
  const summary=()=>p.textContent("#daMatchInfo");
  const apply=async()=>{await click("cmApply");await p.waitForSelector("#daCountries[open]",{state:"hidden"})};
  const inspect=()=>ev(()=>districts.settings());
  await upload();assert.match(await summary(),/5 \/ 6/);
  await borders();await click("ddK1");await click("ddKeepAll");await click("ddApply");
  assert.ok(await p.isVisible("#daDecisions"));
  await open();assert.match(await p.textContent("#cmBatch"),/\(3\)/);
  const view=which=>p.getAttribute("#cm"+which+"Map svg","viewBox");
  const overview=await view("New");
  await click("cmIn");assert.notEqual(await view("Old"),overview);
  assert.equal(await view("New"),await view("Old"));
  const focus=await view("New");
  const point=await ev(()=>{
    const b=$("cmOldMap").getBoundingClientRect();
    for(let x=b.x+.36*b.width;x<b.x+.62*b.width;x+=12)for(let y=b.y+.25*b.height;y<b.y+.76*b.height;y+=12){
      const t=document.elementFromPoint(x,y).closest("[data-ih]");
      if(t)return [x,y,t.dataset.ih];
    }
  });
  const [x,y,oldId]=point;
  await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x+28,y+15,{steps:4});await p.mouse.up();
  assert.notEqual(await view("New"),focus);assert.equal(await view("Old"),await view("New"));
  assert.equal(await value(),"-1"); // dragging must not claim a country
  await p.mouse.click(x+28,y+15);assert.equal(await value(),oldId);
  await click("cmReset");await click("cmFit");assert.equal(await view("Old"),overview);
  await p.selectOption("#cmScope","check");assert.equal(await p.locator("#cmList button").count(),3);
  await p.fill("#cmSearch","7459bd");assert.equal(await p.locator("#cmList button").count(),1);
  await click("cmSuggest");assert.equal(await value(),"3");
  await map("New",3);await map("Old",3);assert.equal(await value(),"-1");
  assert.ok(await p.isDisabled("#cmPick option[value='3']"));
  assert.equal(await p.getAttribute("#cmStatus","data-alert"),"true");
  await map("Old",1);assert.equal(await value(),"1");
  assert.equal(await p.textContent("#cmScore strong"),"100%");
  await p.selectOption("#cmPick","0");await click("cmBatch");assert.equal(await value(),"0");
  await click("cmReset");assert.equal(await value(),"-1");
  await click("cmBatch");assert.equal(await p.getAttribute("#cmStatus","data-alert"),"true");
  await p.keyboard.press("Escape");assert.ok(await p.isVisible("#daDecisions"));
  await open();await apply();assert.ok(await p.isVisible("#daDecisions"));
  await open();await click("cmBatch");await apply();
  assert.ok(!await p.isVisible("#daDecisions"));assert.match(await summary(),/6 \/ 6/);
  await click("daAlign");await p.waitForSelector("#daRegister[open]");await click("rgApply");
  await p.waitForSelector("#daRegister[open]",{state:"hidden"});await p.waitForSelector("#daAccept");
  assert.match(await summary(),/6 \/ 6/);
  await borders();assert.equal(await p.textContent("#ddK1 b"),"0");
  assert.equal(await p.textContent("#ddK4 b"),"0");await click("ddCancel");
  await click("daProvinceOpen");await p.waitForSelector("#ihList button");
  assert.deepEqual(await p.locator("#ihStats strong").allTextContents(),["20","0","0","0"]);
  await click("ihCancel");assert.deepEqual((await inspect()).items,original.items);
  await click("daAccept");
  const expected=original.items.map(t=>({...t,color:({1:"#88c3af",2:"#e8bd79",3:"#7459bd"})[t.id]||t.color}));
  const ordered=list=>list.slice().sort((a,b)=>a.id-b.id);
  const replaced=await inspect();
  assert.deepEqual(ordered(replaced.items),ordered(expected));
  assert.ok(replaced.code===original.code);
  await click("daUndo");assert.deepEqual((await inspect()).items,original.items);
  await click("daRedo");assert.deepEqual(ordered((await inspect()).items),ordered(expected));
  await click("daUndo");await upload();assert.match(await summary(),/5 \/ 6/);
  await open();await click("cmBatch");await map("New",1);await p.selectOption("#cmPick","0");await apply();
  assert.match(await summary(),/5 \/ 6/);
  await click("daAccept");
  const fresh=await inspect();
  assert.ok(!fresh.items.some(o=>o.parent===3||o.name===original.items.find(t=>t.id===3).name));
  assert.ok(fresh.items.some(t=>!t.parent&&t.color==="#7459bd"&&t.id!==3));
  await click("daUndo");await upload();
  await open();await click("cmBatch");await apply();await click("daInherit");await click("daAccept");
  const reduced=await inspect();assert.equal(reduced.items.length,6);
  for(const t of reduced.items)assert.equal(t.name,expected.find(o=>o.color===t.color).name);
  await click("daUndo");
  await ev(()=>{
    const d=districts.settings();d.items.find(t=>t.id===1).color=d.items.find(t=>t.id===2).color;
    districts.reset(d);districts.enter();
  });
  await upload();await open();await map("New",3);
  assert.equal(await p.locator("#cmPick option").count(),8);
  await map("Old",1);await click("cmBatch");await apply();await click("daAccept");
  assert.deepEqual(ordered((await inspect()).items),ordered(expected));
  assert.deepEqual(errors,[]);await p.close();
 }
 console.log("Matched country colours, review edits, manual overrides, duplicate colours, realignment, inheritance and undo passed");
}finally{await browser.close()}
