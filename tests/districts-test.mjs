import {clickExport,openExports} from "./helpers/exports.mjs";
// Exercise the offline UI and exported bytes without a server.
import assert from "node:assert/strict";
import {chromium} from "playwright";
import {readFile} from "node:fs/promises";
const browser=await chromium.launch({channel:"chrome",headless:true});
const p=await browser.newPage({viewport:{width:1440,height:900},acceptDownloads:true});
const errors=[];p.on("pageerror",e=>errors.push(e.stack));
const ev=(fn,arg)=>p.evaluate(fn,arg),click=s=>p.click(s,{timeout:6000});
const file=async action=>{
  const [d]=await Promise.all([p.waitForEvent("download",{timeout:40000}),action()]);
  return readFile(await d.path());
};
const ready=()=>p.waitForFunction(()=>!!model&&!dirtyMap&&!worker,null,{timeout:45000});
const loc=async(x,y)=>ev(([x,y])=>{
  const b=canvas.getBoundingClientRect();
  return [b.x+b.width*x/w,b.y+b.height*y/h];
},[x,y]);
const drag=async(a,b)=>{
  await p.mouse.move(...a);await p.mouse.down();await p.mouse.move(...b,{steps:4});await p.mouse.up();
};
try{
  await p.goto(new URL("../dist/Shanchuan-Atlas-v4.12.0.html",import.meta.url).href);await ready();
  await ev(()=>{$("autoSave").checked=false;clearTimeout(saveTimer);});
  const terrain=()=>ev(async()=>Promise.all([model.meters,model.elevation,model.rainfall,model.temperature,model.biome,model.depth].map(async a=>
    Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",a))))));
  const before=await terrain();
  const settings=()=>ev(()=>districts.settings());
  const count=()=>ev(()=>{
    const {items,grid}=districtData.read(districts.settings()),a=districtData.analyze(items,grid);
    if(grid?.some((v,i)=>v&&!mask[i]))throw Error("water acquired a district");
    return items.map(o=>a.stats.get(o.id).n);
  });
  const at=async(x,y)=>p.mouse.click(...await loc(x,y));
  const polygon=async(a,b)=>{
    for(const xy of [[a,24],[b,24],[b,690],[a,690]])await at(...xy);
    assert.equal(await p.locator("#daDraft circle").count(),4);
  };
  const create=async name=>{await p.fill("#daName",name);await click("#daSave");};
  await click("[data-pane=districts]");
  assert.equal(await ev(()=>tab),"political");
  await create('甲国 <West>');await polygon(15,400);
  await p.fill("#daName","暂存");await click("#daCancel");
  assert.equal(await p.inputValue("#daName"),"甲国 <West>");
  assert.equal(await p.locator("#daDraft circle").count(),4);
  await p.fill("#daName","甲国 <West> 版");await click("#daSave");
  assert.equal(await p.locator("#daDraft circle").count(),4);
  await p.fill("#daName","甲国 <West>");
  await drag(await loc(15,24),await loc(12,30));await p.keyboard.press("Enter");
  const [n]=await count();assert(n>50000);assert.equal((await settings()).items[0].name,"甲国 <West>");
  await click("#daChild");await create("南部州");await polygon(210,610);await click("#daClose");
  const [parent,child]=await count();assert.equal(parent,n);assert(child>0&&child<n);
  assert.equal(await ev(()=>districtData.read(districts.settings()).grid.some((id,i)=>id===2&&i%w>402)),false);
  assert.equal((await settings()).items[1].parent,1);
  const previous=await settings();
  await click("#daNew");await create("乙国");await polygon(330,780);await click("#daClose");
  const [left,remaining,right]=await count();assert(left<n&&remaining<child&&right>0);
  assert.deepEqual(await ev(()=>districts.metrics(districts.settings().items[0])[6]),["乙国"]);
  assert.equal(await ev(()=>districts.metrics(districts.settings().items[0])[0]),await ev(n=>Math.round(n*kmStep()**2),left));
  await click("#daUndo");assert.equal((await settings()).code,previous.code);await click("#daRedo");
  const orig=await settings();
  await click("[data-dtool=brush]");await click("#daProtect");
  const a=await loc(260,420),b=await loc(285,430);
  await drag(a,b);assert.equal((await settings()).code,orig.code);
  await click("#daProtect");await drag(a,b);assert((await count())[2]>right);
  const brush=await settings();await click("[data-dtool=erase]");await drag(a,b);
  assert((await count())[2]< (await ev(doc=>districtData.read(doc).grid.filter(v=>v===3).length,brush)));
  await click("#daUndo");assert.equal((await settings()).code,brush.code);
  await click("#daUndo");assert.equal((await settings()).code,orig.code);
  await click("[data-dtool=fill]");
  const empty=await ev(()=>{const i=districtData.read(districts.settings()).grid.findIndex((v,i)=>!v&&mask[i]&&i%w>980&&i%w<1400&&i/w>180);return [i%w+.5,Math.floor(i/w)+.5];});
  await at(...empty);assert((await count())[2]>right);await click("#daUndo");
  await click("[data-dview=list]");
  assert.equal(await p.locator("#daRows button").count(),3);
  const csv=(await file(()=>clickExport(p,"[data-file=daCsv]"))).toString();assert(csv.includes("南部州")&&csv.includes("甲国 <West>"));
  await click("[data-dview=style]");await click("[data-skin=vintage]");
  await click("#daSubs");assert(!(await p.locator("#daArt").textContent()).includes("南部州"));
  await click("#daSubs");
  const svg=(await file(()=>clickExport(p,"[data-file=daSVG]"))).toString();
  assert(svg.includes("甲国 &lt;West&gt;"));
  assert.equal(await ev(s=>{
    const a=new DOMParser().parseFromString(s,"image/svg+xml");
    return !a.querySelector("parsererror")&&a.querySelectorAll("#district-fills path").length===3;
  },svg),true);
  const png=await file(()=>clickExport(p,"[data-file=view]"));assert.equal(png.readUInt32BE(16),await ev(()=>w*Number($("pngScale").value)));
  const buffer=await file(()=>clickExport(p,"[data-file=daMask]"));assert.equal(buffer.readUInt32BE(16),1514);
  await p.setInputFiles("#daFile",{name:"test.png",mimeType:"image/png",buffer});
  await p.check("#daAllSteps");
  await p.waitForSelector("#daAccept",{timeout:5000});assert((await p.textContent("#daReport")).includes("2 个国家")); // two countries + one province
  assert.equal((await settings()).code,orig.code);
  // Preserve intentional blank territory for a lossless mask round trip.
  assert.equal(await p.isChecked("#daExtend"),true);
  await p.uncheck("#daExtend");
  await click("#daAccept");
  const restored=await settings();
  // The matching parent now keeps its province during a mask round trip.
  assert.equal(restored.items.filter(o=>o.parent).length,1);
  assert.deepEqual(restored.items.filter(o=>o.parent),orig.items.filter(o=>o.parent));
  assert.equal(restored.code,orig.code);
  assert(await ev(old=>{
    const f=doc=>{
      const {items,grid}=districtData.read(doc),colors=new Map(items.map(o=>[o.id,o.color]));
      const {root}=districtData.graph(items);
      return i=>colors.get(root[grid[i]]);
    };
    const a=f(old),b=f(districts.settings());
    return mask.every((m,i)=>a(i)===b(i));
  },orig));
  await click("#daUndo");
  assert.deepEqual((await settings()).items,orig.items);
  assert.equal((await settings()).code,orig.code);
  const doc=await ev(()=>packProject());
  await ev(d=>{model=null;return openDocument(d,"test.json");},doc);await ready();
  assert.deepEqual(await settings(),doc.studio.districts);
  await ev(d=>{delete d.studio.districts;d.version="4.4.1";model=null;return openDocument(d,"legacy.json");},doc);await ready();
  assert.equal((await settings()).items.length,0);
  await click("[data-tab=political]");await click("#daExample");
  await click("[data-pane=population]");await click("#stOpen");await click("#stManual");await click("#pnDemo");
  await click("[data-pane=places]");await click("#pnDemo");await click("[data-tab=political]");
  const overlaps=()=>ev(()=>placeSheet.boxes().filter(m=>districts.boxes().some(t=>
    Math.abs(m.cx-t.cx)<m.rx+t.rx&&Math.abs(m.cy-t.cy)<m.ry+t.ry)).map(m=>m.o.name));
  assert.deepEqual(await overlaps(),[]);
  await click("[data-dview=style]");await click("#daSubs");
  assert.deepEqual(await overlaps(),[]);
  assert.deepEqual(await terrain(),before);assert.deepEqual(errors,[]);
}finally{await browser.close();}
