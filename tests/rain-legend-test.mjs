import {chromium} from "playwright";
import assert from "node:assert/strict";
const browser=await chromium.launch({channel:"chrome",headless:true});
try{
 for(const en of [false,true]){
  const errors=[],p=await browser.newPage({viewport:{width:1440,height:960}});
  p.on("pageerror",e=>errors.push(e.message));
  await p.context().setOffline(true);
  await p.goto(new URL("../dist/Shanchuan-Atlas-v4.12.0"+(en?".en":"")+".html",import.meta.url).href);
  const wait=()=>p.waitForFunction(()=>model&&!dirtyMap&&!worker,null,{timeout:90000});
  await wait();
  await p.evaluate(()=>{$("autoSave").checked=false;clearTimeout(saveTimer);});
  await p.click('[data-tab="rain"]');
  const ticks=()=>p.locator("#legend .rainScale i").allTextContents();
  const expected=["0","4","8","13","20","43+"];
  assert.deepEqual(await ticks(),expected);
  const key=await p.innerText("#legend");
  assert.match(key,en?/rainfall index/i:/降水指数/);
  assert.deepEqual(await p.evaluate(()=>rainKnots.map(v=>rainIndex[v])),[0,51,102,153,204,255]);
  assert(await p.evaluate(()=>rainIndex.every((v,i)=>i===0||v>=rainIndex[i-1])));
  await p.click("[data-pane=simulation]");await p.click("#climateLink");await wait();
  await p.click('[data-climate="rain"]');
  for(const view of ['base','linked','change']){
   await p.click('[data-compare="'+view+'"]');
   assert.deepEqual(await ticks(),view==="change"?[]:expected);
  }
  await p.click('[data-compare="linked"]');
  await p.setViewportSize({width:390,height:800});
  assert(await p.evaluate(()=>$("legend").getBoundingClientRect().right<=innerWidth+1));
  assert.deepEqual(errors,[]);
  await p.close();
 }
}finally{await browser.close()}
