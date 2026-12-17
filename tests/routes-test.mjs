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

  const state=()=>ev(()=>routes.settings());
  await click('[data-pane=population]');await click('#stOpen');await click('#stManual');await click('#pnDemo');
  await click('[data-pane=places]');await click('#pnDemo');
  await click('[data-pane=districts]');await click('#daExample');
  await click('[data-dview=style]');const original=await grab('[data-file=daMask]');
  const before=await ev(()=>districts.settings().code);
  await click('[data-pane=routes]');
  assert.equal(await ev(()=>tab),'political');
  await click('[data-route-kind=road]');
  await point([744,196]);await point([622,240]);await point([526,295]);
  assert.deepEqual((await state()).draft.points[0],[741,194]);
  assert.equal(await ev(()=>document.querySelector('#rtHandles [data-route]').getAttribute('fill')),'none');
  await point([517,316],{button:"right"});assert.equal((await state()).draft.points.length,2);
  await point([526,295]);await press('Enter');
  await p.fill('#rtName','A & B <岬港>');await press('Enter');await click('#rtLabel');

  const trace=async id=>ev(id=>{
    const o=routes.settings().items.find(t=>t.id===id);
    const path=document.querySelector('#rtLayer [data-route="'+id+'"] path');
    const len=path.getTotalLength(),sample=path.getPointAtLength(len*.25);
    const poly=o.points.slice(1).reduce((s,q,i)=>s+Math.hypot(q[0]-o.points[i][0],q[1]-o.points[i][1]),0);
    return {d:path.getAttribute("d"),native:len,measure:routeArt.km(o)/kmStep(),poly,point:[sample.x,sample.y]};
  },id);
  const curve=await trace(1);
  assert.match(curve.d,/C/);assert(curve.measure>curve.poly);
  assert(Math.abs(curve.measure-curve.native)<.05);
  await click('#rtStraight');const straight=await trace(1);
  assert(!straight.d.includes('C'));assert(Math.abs(straight.measure-straight.poly)<.001);
  await click('#rtSmooth');assert.equal((await trace(1)).d,curve.d);
  await point([622,240]);await click('#rtCorner');
  assert.deepEqual((await state()).items[0].corners,[1]);
  assert(Math.abs((await trace(1)).measure-curve.poly)<.01);
  await click('#rtCorner');assert.equal((await trace(1)).d,curve.d);
  await click('[data-route-kind=rail]');
  await point([529,296]);await point([460,340]);await point([373,256],{clickCount:2});
  const two=(await state()).items;
  assert.equal(two.length,2);assert.equal(two[1].points.length,3);
  assert.deepEqual(two[0].points.at(-1),two[1].points[0]);
  await drag([526,295],[554,310]);const joined=(await state()).items;
  assert.deepEqual(joined[0].points.at(-1),joined[1].points[0]);
  assert.notDeepEqual(joined[0],two[0]);
  await p.keyboard.down('Alt');await drag([554,310],[540,286]);await p.keyboard.up('Alt');
  const fork=(await state()).items;
  assert.deepEqual(fork[0],joined[0]);assert.notDeepEqual(fork[1].points[0],joined[1].points[0]);
  await press('Control+z');assert.deepEqual((await state()).items,joined);
  await click('#rtRedo');assert.deepEqual((await state()).items,fork);
  const arc=await trace(2);assert(Math.abs(arc.measure-arc.native)<.1);
  await point(arc.point,{clickCount:2});assert.equal((await state()).items[1].points.length,4);
  await press('Delete');assert.deepEqual((await state()).items,fork);
  // The freehand fixture deliberately crosses dry cells. Smart routing is covered in sea-guide-test.
  await press('3');await click('#rtCoast');await point([1005,330]);await point([1066,390]);await point([1182,436]);await press('Enter');
  assert.equal((await state()).items.length,3);
  await click('[data-route-base=topo]');assert.equal(await ev(()=>svgBox.hidden),false);
  await click('[data-route-base=relief]');assert.equal(await ev(()=>tab),'relief');
  await click('[data-route-base=political]');assert.equal(await ev(()=>pane),'routes');
  const lines=(await grab('[data-file=rtSVG]')).toString();
  assert.match(lines,/A &amp; B &lt;岬港&gt;/);
  assert.deepEqual(await ev(xml=>{
    const doc=new DOMParser().parseFromString(xml,'image/svg+xml');
    return [!!doc.querySelector('parsererror,image,circle'),...Array.from(doc.querySelectorAll('[data-route]'),t=>t.dataset.kind)];
  },lines),[false,'road','rail','sea']);
  await ev(()=>scaleBy(32));
  assert(await p.isVisible('#rtHubs circle'));assert(await p.isHidden('#district-labels'));
  const sheet=(await grab('[data-file=rtSheet]')).toString();
  assert.deepEqual(await ev(xml=>{
    const doc=new DOMParser().parseFromString(xml,"image/svg+xml");
    return ["parsererror,image,#rtHubs","#da-rivers path","#place-names [data-place]","#district-fills path",
      "#district-labels text",'#transport-network [data-kind="road"] path[d*="C"]'].map(s=>!!doc.querySelector(s));
  },sheet),[false,true,true,true,true,true]);
  await click('#fit');assert(await p.isHidden('#rtHubs'));
  const composed=await grab('[data-file=view]');
  await click('#rtVisible');assert(await p.isHidden('#rtLayer'));await openExports(p);assert(await p.isDisabled('[data-file=rtSVG]'));await press("Escape");
  const hidden=await grab('[data-file=view]');assert(!composed.equals(hidden));
  await click('#rtVisible');await click('[data-pane=districts]');await click('[data-dview=style]');
  assert(original.equals(await grab('[data-file=daMask]')));assert.equal(before,await ev(()=>districts.settings().code));
  const combined=(await grab('[data-file=daSVG]')).toString();
  assert.match(combined,/id="transport-network"/);assert.match(combined,/id="district-fills"/);
  assert.doesNotMatch(combined,/<image |data:image/);
  await click('[data-pane=routes]');await click('[data-route-kind=rail]');await point([632,232]);
  const pending=await state();assert.equal(pending.draft.points.length,1);
  await click('#save');const file=await grab('[data-file=project]');
  await p.reload();await ready();
  await p.setInputFiles('#file',{name:'rail.json',mimeType:'application/json',buffer:file});
  await p.waitForFunction(()=>!!model&&!worker&&routes.settings().items.length===3);
  assert.deepEqual(await state(),pending);
  await click('[data-pane=routes]');await point([620,282]);await press('Enter');
  assert.equal((await state()).items.length,4);
  assert.equal(await ev(()=>routeArt.read({items:[{id:7,kind:'__proto__',points:[[1,1],[2,2]]},
    {id:8,kind:'sea',points:[[1,1],[Infinity,2]]}]}).items.length),0);
  assert.deepEqual(errors,[]);
}finally{await b.close();}


