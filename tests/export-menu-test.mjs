import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const b=await chromium.launch({channel:"chrome",headless:true});
const p=await b.newPage({viewport:{width:1440,height:900},acceptDownloads:true});
const ev=(f,a)=>p.evaluate(f,a),click=s=>p.click(s,{timeout:6000}),press=k=>p.keyboard.press(k);
const errors=[];p.on('pageerror',e=>{errors.push(e.message);console.error(e.stack)});
try{
  await p.goto(new URL('../dist/Shanchuan-Atlas-v4.12.0.html#transport',import.meta.url).href);
  await p.waitForFunction(()=>!!model&&!dirtyMap&&!worker,null,{timeout:60000});
  await ev(()=>{$("autoSave").checked=false;clearTimeout(saveTimer);});

const file=k=>'[data-file="'+k+'"]';
const open=async()=>{if(await p.isHidden('#menu'))await click('#save');};
const orientation=()=>ev(()=>[tab,pane,zoom]);
const exportOne=async(k,choice)=>{
  await open();
  const control=p.locator(file(k));
  assert(await control.isEnabled(),k+" / "+await control.getAttribute('title'));
  if(choice)await p.selectOption(choice[0],choice[1]);
  const fmt=await control.locator('.badge').textContent(),before=await orientation();
  const [d]=await Promise.all([p.waitForEvent('download',{timeout:55000}),control.click({timeout:7500})]);
  const buf=await readFile(await d.path());
  assert.deepEqual(await orientation(),before);
  assert(d.suggestedFilename().toLowerCase().endsWith('.'+fmt.toLowerCase()),k);
  assert(await p.isHidden('#menu'));
  if(fmt==="PNG")assert.equal(buf.subarray(1,4).toString(),"PNG");
  if(fmt==="SVG"){
    const src=buf.toString();
    assert(!/NaN|undefined|Infinity/.test(src),k);
    assert(await ev(s=>!new DOMParser().parseFromString(s,'image/svg+xml').querySelector('parsererror'),src),k);
  }
  if(fmt==="JSON"){const json=JSON.parse(buf.toString());assert(k==="project"?json.studio?.snapshot?.w>0:json.w>0,k);}
  if(fmt==="CSV")assert(buf.toString().trim().split(/\r?\n/).length>1,k);
  console.log('OK',k,d.suggestedFilename(),buf.length);
  return buf;
};
const at=xy=>ev(([x,y])=>{const r=canvas.getBoundingClientRect();return [r.x+x*r.width/w,r.y+y*r.height/h]},xy);

const listed=()=>ev(()=>[...$("menu").querySelectorAll("[data-file]")].filter(b=>b.offsetWidth>0).map(b=>b.dataset.file));
await open();
assert.equal((await listed()).length,39);
assert.equal(await p.locator('button[data-file]:not(#menu *)').count(),0);
// The display inspector has two shortcuts into the central menu. Editing
// panes should never offer competing export paths.
assert.deepEqual(await p.locator('aside button:not(#pnImportFile):not(#pick), #rsPanel button').filter({hasText:/下载|导出|PNG|SVG|CSV|JSON/}).evaluateAll(list=>list.map(b=>b.id)),["dpPNG","dpExport"]);
for(const [fmt,n] of [['PNG',14],['SVG',14],['CSV',8],['JSON',3]]){
  await p.selectOption('#exportFormat',fmt);
  assert.equal((await listed()).length,n);
}
await p.fill('#exportQuery','F32');assert.deepEqual(await listed(),['float']);
await p.fill('#exportQuery','交通');assert.deepEqual(await listed(),[]);
assert(await p.isVisible('#exportEmpty'));
await p.selectOption('#exportFormat','SVG');
assert((await listed()).includes('rtSheet'));
await p.fill('#exportQuery','透明等温');
await press('ArrowDown');assert.equal(await ev(()=>document.activeElement.dataset.file),'isothermSvg');
await press('Escape');assert(await p.isHidden("#menu"));
assert.equal(await ev(()=>document.activeElement.id),'save');
await open();assert.equal((await listed()).length,39);
for(const [width,height] of [[320,568],[390,844],[568,320],[820,570],[1366,768]]){
  await p.setViewportSize({width,height});
  await p.waitForTimeout(190);
  assert(await ev(()=>{
    const r=$("menu").getBoundingClientRect(),s=$("exportScroll");
    return r.right<=innerWidth&&r.left>=0&&r.bottom<=innerHeight&&s.scrollWidth<=s.clientWidth+1;
  }),"menu overflow "+width);
}
await press('Escape');await p.setViewportSize({width:1440,height:900});await p.waitForTimeout(220);
await click('[data-tab=relief]');
assert(await ev(()=>tab==='relief'));
await open();
assert(await p.isDisabled(file("profileCSV")));assert(await p.isDisabled(file("catchCSV")));
assert(await p.isDisabled(file("saveLayer")));assert(await p.isDisabled(file("comparison")));
assert(await p.isDisabled(file("rqCSV")));assert(await p.isDisabled(file("rqSVG")));
await press("Escape");await click("#rqOpen");await click("#rqExample");
await exportOne("rqSVG");await exportOne("rqCSV");await click("#rqExit");
const rail=await ev(()=>routes.settings().items.find(o=>o.kind==="rail").id);
const ra=await exportOne("rsCSV",["#exportRoute",String(rail)]);
assert(ra.toString().startsWith("\uFEFF里程_km"));

await click('[data-pane=population]');await click("#stOpen");await click("#stManual");
await p.fill("#pnName","海岬港");await click("#pnPlace");await p.mouse.click(...await at([310,433]));await click("#pnSave");
await click('[data-pane=simulation]');await click('#climateLink');await p.waitForFunction(()=>!!model.link&&!worker&&!dirtyMap,null,{timeout:45000});
await click('[data-tab=relief]');await click('[data-pane=survey]');await click("#trace");
await p.mouse.click(...await at([302,418]));await p.mouse.click(...await at([482,300]));
await click("#catchments");await p.waitForFunction(()=>basin&&tab==="basin",null,{timeout:40000});
await click("#backView");await click("#flowOpen");await p.waitForFunction(()=>!!circulation.pngLayer(),null,{timeout:40000});
await open();const keys=await ev(()=>[...$("menu").querySelectorAll("button")].map(b=>b.dataset.file));
assert.deepEqual(await ev(()=>[...$("menu").querySelectorAll("button:disabled")].map(b=>b.dataset.file)),["daCountry","rqSVG","rqCSV","saveLayer"]);
for(const k of keys.filter(k=>!["daCountry","rqSVG","rqCSV","saveLayer"].includes(k)))await exportOne(k);
await click('[data-pane=design]');await click('[data-tool=ridge]');
await p.mouse.move(...await at([422,399]));await p.mouse.down();await p.mouse.move(...await at([502,317]),{steps:12});await p.mouse.up();
await open();
assert.deepEqual(await ev(()=>[...$("menu").querySelectorAll("button:enabled")].map(b=>b.dataset.file)),["project","saveLayer"]);
assert.equal(await p.inputValue("#exportLayer"),"ridge");
const pixels=await exportOne("saveLayer");
assert.deepEqual([pixels.readUInt32BE(16),pixels.readUInt32BE(20)],await ev(()=>[w,h]));
console.log("all downloads ok",keys.length);

  assert.deepEqual(errors,[]);
}finally{await b.close();}

