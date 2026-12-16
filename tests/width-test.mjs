import {chromium} from 'playwright';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const b = await chromium.launch({channel:"chrome",headless:true});
try {
 const page=await b.newPage({viewport:{width:1470,height:920}});
 const errors=[];
 page.on("pageerror",e=>errors.push(e.message));
 await page.goto(new URL("../dist/Shanchuan-Atlas-v4.11.0.html",import.meta.url).href);
 await page.waitForSelector("#line-250");
 const widths=()=>page.evaluate(()=>["line-250","line-500","coastline"].map(k=>+$(k).getAttribute("stroke-width")));
 const defaults=await widths();
 const slide=(id,v)=>page.locator("#"+id).evaluate((el,v)=>{el.value=v;el.dispatchEvent(new Event('input',{bubbles:true}));},String(v));
 const download=async(type)=>{
  const event=page.waitForEvent("download");
  await page.evaluate(type=>save(type),type);
  const name="width-"+(await event).suggestedFilename();
  await (await event).saveAs(name);
  return name;
 };
 await slide("topoMinorWidth",50);
 await slide("topoMajorWidth",165);
 await slide("topoCoastWidth",0);
 const pens=await widths();
 assert(Math.abs(pens[0]-defaults[0]*.5)<.001 && Math.abs(pens[1]-defaults[1]*1.65)<.001 && !pens[2]);
 const project=await download("project");
 for (const type of ["atlasSVG","iso"]) {
  const code=fs.readFileSync(await download(type),"utf8");
  const actual=await page.evaluate(({type,code})=>{
   const doc=new DOMParser().parseFromString(code,"image/svg+xml");
   return [250,500].map(iso=>+doc.getElementById((type==="iso"?"elevation-":"line-")+iso).getAttribute("stroke-width"));
  },{type,code});
  assert.deepEqual(actual,pens.slice(0,2));
 }
 await page.click("#resetPens");
 assert.deepEqual(await widths(),defaults);
 await page.setInputFiles("#file",project);
 await page.waitForFunction(()=>!worker&&model&&!dirtyMap&&$("topoMajorWidth").value==="165"&&!svgBox.hidden);
 assert.deepEqual(await widths(),pens);
 await page.click('[data-tab="topo"]');
 await page.check("#topoOnly");
 assert(await page.isDisabled("#topoMinorWidth"));
 await page.uncheck("#topoOnly");
 await page.selectOption("#topoMode","raster");
 const ink=async()=>page.evaluate(()=>{const d=topoData(), c=document.createElement('canvas');c.width=w;c.height=h;inkContours(ctx(c),d,isoDrawing(d));return ctx(c).getImageData(0,0,w,h).data.reduce((a,v,i)=>i%4===3?a+v:a,0)});
 const before=await ink();
 await slide("topoMinorWidth",200);await slide("topoMajorWidth",250);
 const after=await ink();assert(after>before);
 await page.selectOption("#topoMode","vector");await page.click("#topoReset");
 assert.deepEqual(await widths(),defaults);
 assert.deepEqual(errors,[]);
 console.log({defaults,pens,before,after},'width checks passed');
}finally{await b.close()}