import {chromium} from "playwright";
import assert from "node:assert/strict";
import {fileURLToPath} from "node:url";
const browser=await chromium.launch({channel:"chrome",headless:true});
try{
 for(const lang of ["",".en"]){
  const p=await browser.newPage({viewport:{width:1440,height:900}});
  const errors=[];p.on("pageerror",e=>errors.push(e.message));
  await p.context().setOffline(true);p.setDefaultTimeout(18000);
  await p.goto(new URL("../dist/Shanchuan-Atlas-v4.12.0"+lang+".html#districts",import.meta.url).href);
  await p.waitForSelector("#daPresets button",{timeout:90000});
  await p.evaluate(()=>{$("autoSave").checked=false;clearTimeout(saveTimer);hint("")});
  await p.click("[data-dview=edit]");
  const click=k=>p.click("#"+k),step=()=>p.getAttribute("#dwNav [aria-current]","data-step");
  const open=k=>p.click('#dwNav [data-step="'+k+'"]');
  const load=async name=>{
    await p.setInputFiles("#daFile",fileURLToPath(new URL("../assets/"+name+".png",import.meta.url)));
    await p.waitForSelector("#daReview");
    console.log(name,await step(),await p.textContent("#dwHint"),await p.textContent("#dwChanges"));
  };
  const initial=await p.evaluate(()=>districts.settings().code);
  const unchanged=async()=>assert.ok(await p.evaluate(before=>districts.settings().code===before,initial));
  assert.ok(!await p.isChecked("#daAllSteps"));
  await load("split-example");
  assert.equal(await step(),"1");
  assert.ok(await p.isHidden("#daAccept"));
  await click("daSplit");await click("spAuto");await click("spApply");
  assert.equal(await p.textContent("#dwCountries"),"6 → 6");
  await click("dwNext");assert.equal(await step(),"3");
  assert.match(await p.textContent("#daProvinceSummary"),/20 \/ 20/);
  await click("dwBack");assert.equal(await step(),"1");
  await p.check("#daAllSteps");assert.equal(await p.locator(".dwPanel:visible").count(),4);
  await p.uncheck("#daAllSteps");assert.equal(await step(),"1");await unchanged();
  await click("dwNext");await click("daReject");await unchanged();
  await load("country-match-example");assert.equal(await step(),"2");
  await click("dwNext");assert.ok(await p.isVisible("#dwRecheck"));
  await click("dwRecheck");assert.equal(await step(),"2");
  await click("daMatch");await click("cmBatch");await click("cmApply");
  await click("dwNext");assert.ok(await p.isHidden("#dwRecheck"));
  await unchanged();await click("daAccept");await unchanged();await click("daUndo");await unchanged();
  await load("registration-white");assert.equal(await step(),"0");
  assert.ok(await p.isVisible("#daSeaGuess"));await click("daSeaGuess");await p.waitForSelector("#daReview");
  assert.equal(await p.inputValue("#daBlank"),"#ffffff");
  await click("dwNext");assert.equal(await step(),"1");
  await click("daReject");await unchanged();
  await load("border-example");assert.equal(await step(),"2");
  for(const [width,height] of [[1440,900],[1024,720],[390,844],[360,740]]){
    await p.setViewportSize({width,height});
    for(const i of [0,1,2,3]){
      await open(i);assert.equal(await step(),String(i));
      assert.equal(await p.locator(".dwPanel:visible").count(),1);
      const overflows=await p.evaluate(()=>[...document.querySelectorAll("#daReview, #dwNav, #dwActions, .dwPanel, .dwStats, #daReview button")].filter(el=>el.clientWidth&&el.scrollWidth>el.clientWidth+2).map(el=>el.id||el.textContent));
      assert.deepEqual(overflows,[],lang+" "+width+" "+i+" "+overflows);
    }
  }
  await p.setViewportSize({width:1366,height:768});await click("daReject");await unchanged();
  await p.evaluate(()=>{districts.reset();districts.enter()});
  await load("split-example");assert.equal(await step(),"3");
  assert.ok(await p.isHidden('#dwNav [data-step="2"]'));
  assert.ok(await p.isHidden("#daProvincePanel"));await open(1);
  await click("daSplit");await p.locator("#spList button[data-id]").nth(1).click();
  await click("spAssign");await click("spApply");await click("dwNext");
  assert.equal(await step(),"3");await click("daAccept");
  assert.equal(await p.evaluate(()=>districts.settings().items.length),6);
  await click("daUndo");assert.equal(await p.evaluate(()=>districts.settings().items.length),0);
  assert.deepEqual(errors,[]);await p.close();
 }
}finally{await browser.close()}
