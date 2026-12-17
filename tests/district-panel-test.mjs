import {chromium} from "playwright";
import assert from "node:assert/strict";
const browser=await chromium.launch({channel:"chrome",headless:true});
try{
 for(const language of ["",".en"]){
  const p=await browser.newPage({viewport:{width:1280,height:720}});
  const errors=[];p.on("pageerror",e=>errors.push(e.message));p.setDefaultTimeout(12000);
  await p.context().setOffline(true);
  await p.goto(new URL("../dist/Shanchuan-Atlas-v4.12.0"+language+".html#districts",import.meta.url).href);
  await p.waitForSelector("#daPresets button",{timeout:90000});
  await p.evaluate(()=>{$("autoSave").checked=false;clearTimeout(saveTimer);hint("")});
  await p.click("[data-dview=edit]");await p.selectOption("#daTarget","5");
  await p.click("#daQuickRiver");
  assert.equal(await p.isChecked("#daRiverFill"),true);
  assert.equal(await p.getAttribute("[data-dtool=fill]","aria-pressed"),"true");
  const fit=await p.evaluate(()=>{
    const box=$("panelScroll").getBoundingClientRect();
    return ["daTarget","daGrid","daGapCheck","daFillReview"].every(k=>{
      const r=$(k).getBoundingClientRect();
      return r.top>=box.top&&r.bottom<=box.bottom+1&&r.left>=box.left&&r.right<=box.right;
    });
  });
  assert.ok(fit);
  const before=await p.inputValue("#daName");
  await p.click("#daToProps");assert.ok(await p.evaluate(()=>document.activeElement===$("daName")));
  await p.fill("#daName",before+" 2");await p.click("#daToTools");
  assert.equal(await p.inputValue("#daName"),before+" 2");assert.ok(await p.isChecked("#daRiverFill"));
  if(!language){
    const state=()=>p.evaluate(()=>districts.settings().code);
    const original=await state();
    const xy=await p.evaluate(()=>{
      const k=3.15;zoom=k/lastFitScale;left=(w/2-831)*k;topY=(h/2-209)*k;applyZoom();
      const r=canvas.getBoundingClientRect();return [r.x+834.5*r.width/w,r.y+188.5*r.height/h]
    });
    await p.mouse.click(...xy);const changed=await state();assert.ok(changed!==original);
    await p.click("#daToProps");await p.fill("#daName",before+" 3");await p.click("#daToTools");
    await p.click("#daUndo");assert.equal(await p.inputValue("#daName"),before+" 2");assert.ok(await state()===changed);
    await p.click("#daUndo");assert.ok(await state()===original);
    await p.click("#daUndo");assert.equal(await p.inputValue("#daName"),before);
    for(let j=0;j<3;j++)await p.click("#daRedo");
    assert.ok(await state()===changed);assert.equal(await p.inputValue("#daName"),before+" 3");
  }
  await p.click("#daNew");assert.ok(await p.isVisible("#daName"));
  assert.ok(await p.evaluate(()=>$("daProps").nextElementSibling===$("daTools")));
  await p.click("#daCancel");assert.ok(await p.evaluate(()=>$("daProps").previousElementSibling===$("daTools")));
  assert.deepEqual(errors,[]);await p.close();
 }
 console.log("Bilingual drawing panel, creation, jump links and mixed fill history passed");
}finally{await browser.close()}
