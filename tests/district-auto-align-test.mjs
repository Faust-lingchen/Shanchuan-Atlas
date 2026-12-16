import {readFileSync} from "node:fs";
import {chromium} from "playwright";
import assert from "node:assert/strict";
const browser=await chromium.launch({channel:"chrome",headless:true});
try{
for(const lang of ["",".en"]){
  const p=await browser.newPage({viewport:{width:1366,height:768}});
  const errors=[];p.on("pageerror",e=>{errors.push(e.message);console.log(e.stack)});
  p.setDefaultTimeout(16000);await p.context().setOffline(true);
  const ev=f=>p.evaluate(f),click=s=>p.click("#"+s),fill=(k,n)=>p.fill("#rg"+k,String(n));
  const get=k=>p.inputValue("#rg"+k).then(Number);
  await p.goto(new URL("../dist/Shanchuan-Atlas-v4.11.0"+lang+".html#districts",import.meta.url).href);
  await p.waitForSelector("#daPresets button",{timeout:90000});
  await ev(()=>{$("autoSave").checked=false;clearTimeout(saveTimer);hint("")});
  await p.click("[data-dview=edit]");
  const state=()=>ev(()=>districts.settings().code);
  const original=await state();
  const missing=()=>ev(()=>+$("daPatchInfo").textContent.replaceAll(",","").match(/\d+/)[0]);
  const enter=async()=>{await click("daAlign");await p.waitForSelector("#daRegister[open]");await p.waitForTimeout(250)};
  const exit=async b=>{await click(b);await p.waitForSelector("#daRegister[open]",{state:"hidden"})};
  const example=readFileSync(new URL("../assets/registration-example.png",import.meta.url));
  const upload=async buffer=>{
    await p.setInputFiles("#daFile",{name:"coast.png",mimeType:"image/png",buffer});
    await p.check("#daAllSteps");
    await p.waitForSelector("#daAccept");
  };
  const matched=async()=>{
    await p.waitForSelector("#rgMatch");
    const scores=await p.textContent("#rgScores");console.log(lang||"zh",scores);
    const [before,after]=scores.match(/[0-9.]+/g).map(Number);
    assert.ok(before<70&&after>99);
    assert.ok(Math.abs(await get("A")+4)<.12);
    assert.ok(Math.abs(await get("W")-100/.895)<.2);
    assert.equal(await get("W"),await get("H"));
    assert.ok(await p.isDisabled("#rgAuto"));
  };
  await p.selectOption("#daPolicy","raw");
  await upload(example);const pre=await missing();assert.ok(pre>10000);
  await enter();await fill("X",6);
  await ev(()=>{$("rgAuto").click();$("rgStop").click()});
  await p.waitForTimeout(350);assert.equal(await get("X"),6);
  assert.ok(await p.isHidden("#rgMatch")&&await p.isEnabled("#rgApply"));
  await p.locator("#rgOpacity").fill("39");
  await click("rgAuto");await matched();
  await click("rgBefore");assert.equal(await get("X"),6);assert.equal(await get("A"),0);
  await click("rgAfter");assert.equal(await p.inputValue("#rgOpacity"),"39");
  await p.keyboard.press("ArrowRight");
  assert.ok(await p.isHidden("#rgMatch")&&await p.isEnabled("#rgAuto"));
  await exit("rgCancel");assert.equal(await missing(),pre);
  await enter();assert.equal(await get("X"),0);await click("rgAuto");await matched();
  await exit("rgApply");const post=await missing();console.log("Gaps",pre,post);
  assert.ok(post<pre*.03);
  assert.equal(await p.locator("#daExclude button").count(),6);
  assert.ok(await state()===original);
  await enter();await click("rgAuto");await p.waitForSelector("#rgStop",{state:"hidden"});
  assert.ok(await p.isHidden("#rgMatch"));assert.match(await p.textContent("#rgAutoTip"),/99\./);
  await exit("rgCancel");
  await click("daAccept");assert.ok(await state()!==original);
  await click("daUndo");assert.ok(await state()===original);
  // A flat white sea needs an explicit choice. Cancelling must not key the import.
  const solid=await p.evaluate(async data=>{
    const img=new Image();img.src="data:image/png;base64,"+data;await img.decode();
    const c=document.createElement("canvas");c.width=img.width;c.height=img.height;
    const g=c.getContext("2d");g.fillStyle="#fff";g.fillRect(0,0,c.width,c.height);g.drawImage(img,0,0);
    return c.toDataURL().split(",")[1];
  },example.toString("base64"));
  await upload(Buffer.from(solid,"base64"));await enter();await click("rgAuto");
  assert.match(await p.textContent("#rgKey"),/#ffffff/i);
  assert.equal(await get("X"),0);assert.ok(await p.isHidden("#rgMatch"));
  await click("rgKey");await matched();await click("rgKey");assert.ok(await p.isHidden("#rgMatch"));
  await exit("rgCancel");assert.equal(await p.inputValue("#daBlank"),"");
  await enter();await click("rgAuto");await click("rgKey");await matched();await exit("rgApply");
  assert.equal((await p.inputValue("#daBlank")).toLowerCase(),"#ffffff");
  assert.equal(await missing(),post);assert.equal(await p.locator("#daExclude button").count(),6);
  await click("daReject");assert.ok(await state()===original);
  assert.deepEqual(errors,[]);await p.close();
}
}finally{await browser.close()}
