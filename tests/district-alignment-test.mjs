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
  await p.goto(new URL("../dist/Shanchuan-Atlas-v4.12.0"+lang+".html#districts",import.meta.url).href);
  await p.waitForSelector("#daPresets button",{timeout:90000});
  await ev(()=>{$("autoSave").checked=false;clearTimeout(saveTimer);hint("")});
  await p.click("[data-dview=edit]");
  const state=()=>ev(()=>districts.settings().code);
  const original=await state();
  const bytes=await ev(()=>{
    const c=document.createElement("canvas");c.width=w;c.height=h;
    const g=c.getContext("2d"),a=g.createImageData(w,h);
    for(let i=0;i<mask.length;i++){
      const x=i%w,y=Math.floor(i/w);
      if(!mask[i]||x+9>=w||y+6>=h)continue;
      a.data.set(x<w*.5?[223,125,91,255]:[70,150,139,255],4*(i+6*w+9));
    }
    g.putImageData(a,0,0);return c.toDataURL().split(",")[1];
  });
  const upload=()=>p.setInputFiles("#daFile",{name:"coast.png",mimeType:"image/png",buffer:Buffer.from(bytes,"base64")});
  const missing=()=>ev(()=>+$("daPatchInfo").textContent.replaceAll(",","").match(/\d+/)[0]);
  const enter=async()=>{await click("daAlign");await p.waitForSelector("#daRegister[open]");await p.waitForTimeout(250)};
  const exit=async b=>{await click(b);await p.waitForSelector("#daRegister[open]",{state:"hidden"})};
  await p.selectOption("#daPolicy","raw");await upload();await p.check("#daAllSteps");
  await p.waitForSelector("#daAccept");
  const initial=await missing();assert.ok(initial>500);
  await enter();
  const opacity=()=>ev(()=>[$("rgOpacity").value,$("rgOpacity").style.getPropertyValue("--pct"),$("rgPct").textContent]);
  assert.deepEqual(await opacity(),["65","65%","65%"]);
  await p.locator("#rgOpacity").fill("31");assert.deepEqual(await opacity(),["31","31%","31%"]);
  await fill("W",110);assert.equal(await get("H"),110);
  await click("rgLock");await fill("H",87);assert.equal(await get("W"),110);
  await fill("A",14);await exit("rgApply");
  assert.equal(await ev(()=>$("daExclude").querySelectorAll("button").length),2,"rotation must not mix colours");
  await enter();assert.deepEqual(await opacity(),["31","31%","31%"]);assert.equal(await get("A"),14);assert.equal(await get("H"),87);
  await click("rgReset");assert.equal(await get("H"),100);
  await p.keyboard.press("ArrowRight");assert.equal(await get("X"),1);
  await click("rgReset");
  const dims=await ev(()=>[w,h]);
  const box=await p.locator("#rgCanvas").boundingBox();
  const scale=Math.min(box.width/dims[0],box.height/dims[1])*.94;
  const xy=(x,y)=>[box.x+box.width/2+x*scale,box.y+box.height/2+y*scale];
  const at=(x,y)=>p.mouse.click(...xy(x,y));
  const drag=async()=>{
    await p.mouse.move(...xy(10,20));await p.mouse.down();
    await p.mouse.move(...xy(45,22),{steps:4});await p.mouse.up();
  };
  await drag();assert.ok(Math.abs(await get("X")-35)<2);
  await click("rgPan");const prev=await get("X");await drag();assert.equal(await get("X"),prev);
  await click("rgIn");assert.equal(await p.textContent("#rgFit"),"150%");
  await click("rgFit");await click("rgReset");
  await click("rgPick");await at(-300,-140);assert.ok(await p.isDisabled("#rgApply"));
  await p.keyboard.press("Escape");assert.ok(await p.isVisible("#rgCanvas"));assert.ok(await p.isEnabled("#rgApply"));
  // Mark a displacement twice and solve for it in world coordinates.
  for(const [x,y] of [[-300,-140],[410,110],[-40,180]]){await at(x+9,y+6);await at(x,y)}
  await click("rgSolve");
  assert.ok(Math.abs((await get("X"))+9)<1);assert.ok(Math.abs((await get("Y"))+6)<1);
  assert.ok(Math.abs(await get("A"))<.1);
  await p.locator("#rgList button").nth(1).click();assert.equal(await p.locator("#rgList button").count(),2);
  await fill("X",-9);await fill("Y",-6);await fill("A",0);await fill("W",100);await fill("H",100);
  await exit("rgApply");assert.equal(await missing(),0);assert.ok(await state()===original);
  await enter();assert.equal(await get("X"),-9);
  assert.equal(await p.locator("#rgList button").count(),2);
  await click("rgClear");await fill("X",dims[0]);
  await click("rgApply");
  await p.waitForSelector('#rgStatus[data-warn="true"]');assert.ok(await p.isVisible("#rgCanvas"));
  await exit("rgCancel");assert.equal(await missing(),0);
  await enter();assert.equal(await get("X"),-9);assert.equal(await p.locator("#rgList button").count(),2);
  await p.keyboard.press("Escape");await p.waitForSelector("#daRegister[open]",{state:"hidden"});
  await p.selectOption("#daPolicy","auto");await p.waitForSelector("#daAccept");
  assert.equal(await missing(),0);
  await click("daAccept");assert.ok(await state()!==original);
  assert.equal(await ev(()=>{
    const {grid,items}=districtData.read(districts.settings());
    const colors=new Map(items.map(o=>[o.id,o.color]));
    return grid.every((id,i)=>mask[i]?colors.get(id)===(i%w<w*.5?"#df7d5b":"#46968b"):id===0);
  }),true);
  await click("daUndo");assert.ok(await state()===original);
  await upload();await p.waitForSelector("#daAccept");assert.equal(await missing(),initial);
  await enter();assert.deepEqual(await opacity(),["65","65%","65%"]);assert.equal(await get("X"),0);assert.equal(await p.locator("#rgList button").count(),0);
  await exit("rgCancel");await click("daReject");assert.equal(await p.isVisible("#daAlign"),false);
  assert.deepEqual(errors,[]);console.log(lang||"zh",initial,"to zero, preview, rollback, cancel, undo and new file verified");await p.close();
}
}finally{await browser.close()}
