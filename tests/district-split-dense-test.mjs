import {chromium} from "playwright";
import assert from "node:assert/strict";
const browser=await chromium.launch({channel:"chrome",headless:true});
try{
  const lang="";
  const p=await browser.newPage({viewport:{width:1520,height:950}});
  const errors=[];p.on("pageerror",e=>{errors.push(e.message);console.log(e.stack)});
  p.setDefaultTimeout(18000);await p.context().setOffline(true);
  const ev=(f,a)=>p.evaluate(f,a),click=k=>p.click(k);
  await p.goto(new URL("../dist/Shanchuan-Atlas-v4.11.0"+lang+".html#districts",import.meta.url).href);
  await p.waitForSelector("#daPresets button",{timeout:90000});
  await ev(()=>{$("autoSave").checked=false;clearTimeout(saveTimer);hint("")});
  await click("[data-dview=edit]");
  const state=()=>ev(()=>districts.settings().code);
  const original=await state();
  const fixture=await ev(()=>{
    const c=document.createElement("canvas");c.width=w;c.height=h;
    const g=c.getContext("2d"),a=g.createImageData(w,h);
    let n=0,at=-1;
    for(let i=0;i<mask.length;i++)if(mask[i]){
      if(i%w%3===1&&Math.floor(i/w)%3===1&&n<14000){
        if(n===48)at=i;
        a.data.set([246,182,54,255],4*i);n++;
      }else a.data.set([159,196,185,255],4*i);
    }
    g.putImageData(a,0,0);return {png:c.toDataURL().split(",")[1],at};
  });
  await p.selectOption("#daPolicy","raw");
  await p.setInputFiles("#daFile",{name:"dense.png",mimeType:"image/png",buffer:Buffer.from(fixture.png,"base64")});
  await p.check("#daAllSteps");
  await p.waitForSelector("#daAccept");await click("#daSplit");
  await p.waitForSelector("#spMap svg canvas");
  const key=await ev(()=>[...$("spSource").options].find(t=>t.textContent.includes("#f6b636")).value);
  await p.selectOption("#spSource",key);
  assert.match(await p.textContent("#spPicked"),/14000/);
  assert.equal(await p.textContent("#spPage"),"1 / 292");
  await click("#spNext");await p.locator("#spList button[data-locate]").first().click();
  assert.notEqual(await p.textContent("#spFit"),"100%");
  // The SVG viewport must pick the correct cell in raster fallback, even
  // after zooming via the paged list. All dots are one cell, in scan order.
  const [x,y]=await ev(i=>{
    const svg=$("spMap").querySelector("svg");
    const pt=new DOMPoint(i%w+.5,Math.floor(i/w)+.5).matrixTransform(svg.getScreenCTM());
    return [pt.x,pt.y];
  },fixture.at);
  await p.mouse.click(x,y);
  assert.equal(await p.locator("#spList button[data-id]").first().getAttribute("aria-pressed"),"true");
  await click("#spAssign");await click("#spApply");await click("#daAccept");
  // The extracted dot belongs to a province. Count it once in its country
  // even though that country has no land administered directly.
  const counts=await ev(i=>{
    const {grid,items}=districtData.read(districts.settings());
    const root=districtData.graph(items).root,country=root[grid[i]];
    const original=items.find(o=>!o.parent&&o.color==="#f6b636").id;
    let kept=0,separated=0,water=0,empty=0;
    for(let j=0;j<grid.length;j++){
      if(mask[j]&&!grid[j])empty++;
      if(!mask[j]&&grid[j])water++;
      if(root[grid[j]]===original)kept++;
      if(root[grid[j]]===country)separated++;
    }
    return {kept,separated,water,empty,provincial:grid[i]!==country};
  },fixture.at);
  assert.deepEqual(counts,{kept:13999,separated:1,water:0,empty:0,provincial:true});
  await click("#daUndo");assert.ok(await state()===original);
  assert.deepEqual(errors,[]);
  console.log("Raster fallback, 14,000 components, zoomed map picking and province counts passed");
}finally{await browser.close()}
