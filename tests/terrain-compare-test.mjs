import {chromium} from "playwright";
import assert from "node:assert/strict";
const browser=await chromium.launch({channel:"chrome",headless:true});
try {
  const p=await browser.newPage({viewport:{width:1366,height:768},hasTouch:true});
  p.setDefaultTimeout(20000);
  const errors=[];
  p.on("pageerror",e=>errors.push(e.message));
  await p.context().setOffline(true);
  const ev=(fn,arg)=>p.evaluate(fn,arg),click=selector=>p.click(selector);
  const open=async(language="")=>{
    await p.goto(new URL("../dist/Shanchuan-Atlas-v4.10.0"+language+".html",import.meta.url).href);
    await p.waitForFunction(()=>!!model&&!worker,null,{timeout:90000});
    await ev(()=>{
      $("autoSave").checked=false;clearTimeout(saveTimer);hint("");
      window.previewCount=0;
      window.Worker=class extends Worker {
        postMessage(data,...args){
          if(data.job==="preview")window.previewCount++;
          return super.postMessage(data,...args);
        }
      };
    });
    await click("[data-pane=terrain]");
  };
  const all=()=>p.waitForFunction(()=>$("tcList").childElementCount>=7 &&
    [...$("tcList").children].every(b=>!b.querySelector("canvas").hidden),null,{timeout:130000});
  const loaded=()=>p.waitForFunction(()=>!$("tcB").hidden&&!$("tcSheet").hidden,null,{timeout:90000});
  const state=()=>ev(()=>{
    const sum=arr=>arr.reduce((n,v)=>Math.imul(n+Math.round(v*100),31)>>>0,0);
    return [model===window.originalMap,dirtyMap,modified,changes.length,future.length,tab,pane,!!worker,
      [...pendingEdits],settings(),simConfig(),sum(model.meters),sum(model.mask),sum(locks),sum(originalMask),
      JSON.stringify(model.rivers).length,JSON.stringify(markEdits),JSON.stringify(districts.settings()).length,
      JSON.stringify(routes.settings()).length];
  });
  const checkLayout=async(width,height)=>{
    await p.setViewportSize({width,height});
    await p.waitForTimeout(250);
    assert.ok(await ev(()=>{
      const frame=$("terrainCompare"),r=frame.getBoundingClientRect(),s=$("tcSheet").getBoundingClientRect();
      return r.left>=-1 && r.top>=-1 && r.right<=innerWidth+1 && r.bottom<=innerHeight+1 &&
        frame.scrollWidth<=frame.clientWidth+1 && s.width>10 && s.height>10 &&
        Math.abs((s.width/s.height)/(w/h)-1)<.015 &&
        frame.querySelector(".tcBody").scrollWidth<=frame.clientWidth+1;
    }),width+"x"+height);
  };
  await open();
  await ev(()=>{window.originalMap=model;});
  const before=await state();
  await click("#landCompare");
  await p.keyboard.press("Escape");
  assert.equal(await p.isVisible("#terrainCompare"),false);
  assert.deepEqual(await state(),before);
  await click("#landCompare");await all();
  assert.equal(await p.locator(".tcCard").count(),7);
  assert.equal(await p.locator(".tcFailed").count(),0);
  await click("[data-preset='5']");
  const baseline=await p.locator("#tcStats").innerText();
  await p.selectOption("#tcLeft","1");
  assert.notEqual(await p.locator("#tcStats").innerText(),baseline);
  await p.selectOption("#tcLeft","-1");
  assert.equal(await p.locator("#tcStats").innerText(),baseline);
  await p.focus("#tcSplit");
  await p.keyboard.press("ArrowRight");
  assert.equal(await p.inputValue("#tcSplit"),"51");
  const rect=await p.locator("#tcSplit").boundingBox();
  await p.mouse.click(rect.x+rect.width*.28,rect.y+rect.height*.52);
  assert.ok(Math.abs(Number(await p.inputValue("#tcSplit"))-28)<3);
  const count=await ev(()=>window.previewCount);
  await click("#tcCancel");
  assert.deepEqual(await state(),before);
  await click("#landCompare");await all();
  assert.equal(await ev(()=>window.previewCount),count);
  await click("[data-preset='5']");
  const capture=()=>ev(()=>{
    const c=$("tcB"),d=c.getContext("2d").getImageData(0,0,c.width,c.height).data;
    return [d.reduce((h,x)=>Math.imul(h^x,16777619),0),[...$("tcStats").querySelectorAll("b")].map(e=>e.textContent)];
  });
  const match=async expected=>{
    const actual=await ev(()=>{
      const m=terrainPlate({w,h,...model}),format=n=>n.toLocaleString("en-US")+" m";
      return [m.rgba.reduce((h,x)=>Math.imul(h^x,16777619),0),[format(m.mean),format(m.peak),m.high+"%"]];
    });
    assert.deepEqual(actual,expected);
  };
  const plains=await capture();
  await click("#tcApply");
  assert.equal(await p.inputValue("#landPreset"),"5");
  assert.ok(await ev(()=>window.originalMap===model&&dirtyMap&&!worker));
  assert.deepEqual((await state()).slice(11),before.slice(11));
  await click("#run");
  await p.waitForFunction(()=>!!model&&!worker&&!dirtyMap,null,{timeout:90000});
  await match(plains);
  console.log("Preview pixels and statistics match regeneration");
  await ev(()=>{
    window.originalMap=model;
    for(let j=0;j<locks.length;j++)if(model.mask[j]&&j%w<w*.48)locks[j]=1;
    fieldFor("ridge").fill(200,Math.floor(w*h*.4),Math.floor(w*h*.42));
    modified=true;
  });
  await p.focus("#plates");await p.keyboard.press("ArrowRight");
  const custom=await state();
  await click("#landCompare");
  assert.equal(await p.locator(".tcCard").count(),8);
  assert.ok(await p.isVisible("#tcLock"));
  await click("[data-preset='1']");await loaded();
  const mountains=await capture();
  assert.deepEqual(await state(),custom);
  await click("#tcApply");
  await click("#run");await click('#keyPopup [value=yes]');
  await p.waitForFunction(()=>!!model&&!worker&&!dirtyMap,null,{timeout:90000});
  await match(mountains);
  console.log("Locks and guides match regeneration");
  await open(".en");
  await click("#landCompare");await loaded();
  for(const size of [[1280,720],[820,700],[390,844],[320,568],[640,360]])await checkLayout(...size);
  await p.setViewportSize({width:390,height:844});
  await p.tap("[data-preset='4']");await loaded();
  assert.equal(await p.locator("#tcRight").textContent(),"Rolling hills");
  await click("#tcCancel");
  await ev(()=>{$("mode").value="dem";setMode();});
  assert.ok(await p.isDisabled("#landCompare"));
  await ev(()=>{$("mode").value="auto";setMode();switchPane("terrain");});
  assert.ok(await ev(()=>!model));
  await click("#landCompare");await loaded();
  assert.ok(await ev(()=>!model&&!worker));
  await click("#tcCancel");
  assert.deepEqual(errors,[]);
  console.log("Touch, keyboard, layouts, DEM and base-only previews OK");
}finally{await browser.close();}
