import {readFile} from "node:fs/promises";
import {chromium} from "playwright";
import assert from "node:assert/strict";
const browser=await chromium.launch({channel:"chrome",headless:true});
try{
  const p=await browser.newPage({viewport:{width:1520,height:950},acceptDownloads:true});
  p.setDefaultTimeout(12000);
  const errors=[];p.on("pageerror",e=>{console.error(e.stack);errors.push(e.message)});
  const ev=(f,a)=>p.evaluate(f,a),click=s=>p.click(s),press=k=>p.keyboard.press(k);
  const view=k=>click('[data-dview="'+k+'"]');
  const open=async doc=>{
    await ev(d=>{model=null;return openDocument(d,"layouts.json")},doc);
    await p.waitForFunction(()=>!!model&&!worker&&!dirtyMap,null,{timeout:90000});
    if(await ev(()=>pane!=="districts"||$("propertyPanel").inert))await click("[data-pane=districts]");
    await view("letter");
  };
  await p.context().setOffline(true);
  await p.goto(new URL("../dist/Shanchuan-Atlas-v4.11.0.en.html#districts",import.meta.url).href);
  await p.waitForSelector("#daPresets button",{timeout:90000});
  await ev(()=>{$("autoSave").checked=false;clearTimeout(saveTimer);hint("")});
  // The fork of two real channels at the eastern edge of the sample province.
  await view("edit");
  await p.selectOption("#daTarget","4");
  await click('[data-dtool="fill"]');
  assert.match(await p.locator("#daFillOptions").innerText(),/Hover preview/i);
  await p.check("#daRiverFill");
  const xy=await ev(()=>{
    const k=3.15;
    zoom=k/lastFitScale;left=(w/2-831)*k;topY=(h/2-209)*k;
    applyZoom();hint("");
    const r=canvas.getBoundingClientRect();return [r.x+834.5*r.width/w,r.y+188.5*r.height/h];
  });
  const saveSVG=async()=>{
    const [d]=await Promise.all([p.waitForEvent("download",{timeout:30000}),ev(()=>districts.exportSVG())]);
    const contents=await readFile(await d.path(),"utf8");
    assert.ok(contents.includes("<svg")&&!/daSealGlow|daSealBar|daBoxLayer|daFillGlow|daFillStatus|River fill|daGapLayer|data-gap|Possible gap/.test(contents));
    return contents;
  };
  const doc=await ev(()=>packProject());
  const svg=await saveSVG();
  await p.mouse.move(...xy);
  await p.waitForSelector("#daFillGlow:not([hidden])");
  assert.match(await p.textContent("#daFillStatus"),/River fill.*→.*km²/);
  assert.ok(await saveSVG()===svg);
  await p.mouse.click(...xy);
  const updated=await ev(()=>packProject());
  const count=await ev(([prev,next])=>{
    const a=districtData.read(prev).grid,b=districtData.read(next).grid;
    let count=0;
    for(let i=0;i<a.length;i++)if(a[i]!==b[i]){
      if(!mask[i]||b[i]!==4)return -1;
      count++;
    }
    return count;
  },[doc.studio.districts,updated.studio.districts]);
  assert.equal(count,9244);
  assert.ok(await saveSVG()!==svg);
  assert.ok(doc.studio.snapshot.rivers.length>0);
  assert.ok(JSON.stringify(doc.studio.snapshot.rivers)===JSON.stringify(updated.studio.snapshot.rivers));
  await open(JSON.parse(JSON.stringify(updated)));await view("edit");
  assert.equal(await p.isVisible("#daFillGlow"),false);
  assert.ok(await ev(()=>districts.settings().code)===updated.studio.districts.code);
  assert.equal(await p.isChecked("#daRiverFill"),false);
  await p.setViewportSize({width:1280,height:720});
  await click('[data-dtool="fill"]');
  assert.ok(await ev(()=>$("daRiverFill").getBoundingClientRect().bottom<=$("panelScroll").getBoundingClientRect().bottom));
  await p.check("#daRiverFill");
  const island=await ev(()=>{
    const k=4;
    zoom=k/lastFitScale;left=(w/2-1005)*k;topY=(h/2-611)*k;applyZoom();hint("");
    const r=canvas.getBoundingClientRect();return [r.x+1000.5*r.width/w,r.y+623.5*r.height/h];
  });
  const clear=await saveSVG();
  await p.mouse.click(...island);await p.waitForSelector("#daGapLayer [data-gap]");
  assert.match(await p.textContent("#daGapTitle"),/Possible gap 1.*Between channels.*12 cells/);
  assert.ok(await saveSVG()===clear);
  const fits=await ev(()=>{
    const r=$("daGapDock").getBoundingClientRect(),s=stage.getBoundingClientRect();
    return r.left>=s.left&&r.right<=s.right&&r.bottom<=s.bottom;
  });
  assert.ok(fits);
  await click("#daSealOpen");
  await p.waitForSelector("#daSealGlow:not([hidden])");
  assert.equal(await p.textContent("#daSealConfirm"),"Confirm fill");
  assert.ok(await ev(()=>{
    const r=$("daGapDock").getBoundingClientRect(),s=stage.getBoundingClientRect();
    return r.left>=s.left&&r.right<=s.right&&r.bottom<=s.bottom&&$("daGapDock").scrollWidth<=$("daGapDock").clientWidth;
  }));
  assert.ok(await saveSVG()===clear);
  await press("Escape");
  await click("#daGapBrush");
  await ev(()=>{$("weight").value=170;districts.water()});
  assert.equal(await p.inputValue("#daBrush"),"2");
  assert.equal(await p.locator("#daGapLayer [data-gap]").count(),1);
  await press("Escape");
  assert.ok(await ev(()=>districts.settings().code)===updated.studio.districts.code);
  await press("Escape");
  assert.equal(await p.isVisible("#daFillOptions"),false);
  await click("#daBoxStart");
  await p.mouse.move(...island);await p.mouse.down();
  await p.mouse.move(island[0]+114,island[1]+56,{steps:6});await p.mouse.up();
  assert.equal(await p.isVisible("#daBoxLayer"),true);
  assert.ok(await saveSVG()===clear);
  assert.deepEqual(errors,[]);
  console.log("Built-in sample, English, SVG and JSON round trip passed",count);
}finally{await browser.close();}
