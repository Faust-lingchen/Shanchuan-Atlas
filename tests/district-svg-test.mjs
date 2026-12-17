import {clickExport,openExports} from "./helpers/exports.mjs";
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const b=await chromium.launch({channel:"chrome",headless:true});
const p=await b.newPage({viewport:{width:1580,height:920},acceptDownloads:true});
const ev=(f,a)=>p.evaluate(f,a),click=s=>p.click(s,{timeout:6000}),press=k=>p.keyboard.press(k);
const errors=[];p.on('pageerror',e=>{errors.push(e.message);console.error(e.stack)});
const ready=()=>p.waitForFunction(()=>!!model&&!dirtyMap&&!worker,null,{timeout:65000});
const screen=xy=>ev(([x,y])=>{const r=canvas.getBoundingClientRect();return [r.x+x*r.width/w,r.y+y*r.height/h]},xy);
const point=async(xy,opt={})=>p.mouse.click(...await screen(xy),opt);
const drag=async(a,b)=>{await p.mouse.move(...await screen(a));await p.mouse.down();await p.mouse.move(...await screen(b),{steps:5});await p.mouse.up();};
const grab=async sel=>{const [d]=await Promise.all([p.waitForEvent("download",{timeout:40000}),clickExport(p,sel)]);return readFile(await d.path())};
try{
  await p.goto(new URL('../dist/Shanchuan-Atlas-v4.12.0.html',import.meta.url).href);
  await ready();
  await ev(()=>{$("autoSave").checked=false;clearTimeout(saveTimer);});

  await click('[data-pane=districts]');await click('#daExample');
  const state=()=>ev(()=>[...document.querySelectorAll('#daSurface [data-district]')].map(p=>p.getAttribute("d")));
  const paths=await state();assert(paths.length>5);assert(paths.every(d=>d.includes('M')));
  const original=await ev(()=>districts.settings());
  assert.deepEqual(await ev(()=>[getComputedStyle(canvas).visibility,getComputedStyle(lines).visibility,
    !!document.querySelector('#daSurface svg image,#daSurface canvas'),!!document.querySelector('#daWater #da-rivers path')]),
    ['hidden','hidden',false,true]);
  await ev(()=>scaleBy(64));assert.equal(await ev(()=>zoom),48);
  assert.deepEqual(await state(),paths);await click('#fit');
  await click('[data-dview=style]');await click('#daSubs');assert((await state()).length<paths.length);await click('#daSubs');
  await click('[data-skin=relief]');assert(await ev(()=>paper.classList.contains('da-shade')));
  await click('[data-skin=school]');assert.deepEqual(await state(),paths);
  await click('#streams');assert(await p.isHidden('#daWater'));await click('#streams');assert(await p.isVisible('#daWater'));
  const mask=await grab('[data-file=daMask]');
  await p.setInputFiles('#daFile',{name:'country.png',mimeType:'image/png',buffer:mask});
  await p.check("#daAllSteps");
  await p.waitForSelector('#daPreview svg');
  assert.equal(await p.locator('#daPreview svg image,#daPreview canvas').count(),0);
  await click('#daEnlarge');
  const map=p.locator('#daCompareMap svg');await map.waitFor();
  const vb=async()=>(await map.getAttribute('viewBox')).split(' ').map(Number);
  const whole=await vb();await map.hover();await p.mouse.wheel(0,-105);
  await p.waitForFunction(()=>document.querySelector('#daCompareMap svg').viewBox.baseVal.width<w);
  const close=await vb();assert(close[2]<whole[2]);
  const r=await map.boundingBox();await p.mouse.down();await p.mouse.move(r.x+r.width*.56,r.y+r.height*.55,{steps:4});await p.mouse.up();
  assert((await vb())[0]<close[0]);await click('#daFit');assert.deepEqual(await vb(),whole);
  await click('#daIn');await click('#daOut');assert.deepEqual(await vb(),whole);
  await click('#daCompareQuit');await click('#daReject');
  assert.equal(await ev(()=>zoom),1);assert.equal(await ev(()=>districts.settings().code),original.code);
  await ev(()=>$('pngScale').value='2');
  const hd=await grab('[data-file=view]');
  assert.deepEqual([hd.readUInt32BE(16),hd.readUInt32BE(20)],[whole[2]*2,whole[3]*2]);
  await click('[data-pane=routes]');await click('#rtExample');
  const errorsOnSample=await ev(()=>routes.settings().items.map(o=>{
    let wrong=0;const path=routeArt.track(o).samples;
    for(let i=1;i<path.length;i++){
      const a=path[i-1],b=path[i],n=Math.ceil(Math.hypot(a[0]-b[0],a[1]-b[1])*2);
      for(let k=0;k<n;k++){
        const t=k/n,x=Math.floor(a[0]*(1-t)+t*b[0]),y=Math.floor(a[1]*(1-t)+t*b[1]);
        if((o.kind==='sea')===!!mask[y*w+x])wrong++;
      }
    }
    return wrong;
  }));
  assert.deepEqual(errorsOnSample,[0,0,0,0]);await click('#rtUndo');
  assert.equal(await ev(()=>routes.settings().items.length),0);
  assert.deepEqual(errors,[]);
}finally{await b.close();}


