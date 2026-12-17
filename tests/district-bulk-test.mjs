import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const b=await chromium.launch({channel:'chrome',headless:true});
const p=await b.newPage({viewport:{width:1580,height:900},acceptDownloads:true});
const errors=[];p.on("pageerror",e=>errors.push(e.message));
const ev=(f,a)=>p.evaluate(f,a),click=s=>p.click(s,{timeout:9000}),press=k=>p.keyboard.press(k);
const state=()=>ev(()=>districts.settings());
const ready=()=>p.waitForFunction(()=>!!model&&!dirtyMap&&!worker,null,{timeout:60000});
const pos=xy=>ev(([x,y])=>{const r=canvas.getBoundingClientRect();return [r.x+x*r.width/w,r.y+y*r.height/h]},xy);
const point=async(xy,opt={})=>p.mouse.click(...await pos(xy),opt);
const undo=()=>click('#daStepBack');
const list=()=>click('[data-dview=list]');
const row=id=>click('#daRows button[data-district="'+id+'"]');
const level=key=>click('[data-scope="'+key+'"]');
const same=async d=>{const a=await state();assert.deepEqual(a.items,d.items);assert(a.code===d.code)};
try{
  await p.goto(new URL('../dist/Shanchuan-Atlas-v4.12.0.html',import.meta.url).href);
  await ready();await ev(()=>{$('autoSave').checked=false;clearTimeout(saveTimer);});
  await click('[data-pane=districts]');await click('#daExample');
  const base=await state();
  const pts=await ev(()=>{
    const d=districts.settings(),{grid}=districtData.read(d);
    return Object.fromEntries([...districtArt.shapes(d.items,grid,d.style).anchors].map(([id,{x,y}])=>[id,[x,y]]));
  });

  // Country and provincial hits remain independent of the display toggle.
  await level("country");await point(pts[7]);assert.equal((await state()).active,3);
  await level("province");await point(pts[7]);assert.equal((await state()).active,7);
  await click("#daLock");assert((await state()).items[6].locked);
  await p.fill("#daName","北湾新州");await click("#daSave");
  assert.equal((await state()).items[6].name,"北湾新州");assert((await state()).items[6].locked);
  await undo();await level('country');await point(pts[8]);
  assert(await p.isDisabled("#daDelete")); // child lock protects the parent from deletion
  await click("#daLock");await level("province");await point(pts[8]);
  assert(await p.isDisabled("#daLock"));assert(await p.isDisabled("#daParent"));
  await level("country");await point(pts[7]);await click("#daLock");
  assert((await state()).items[6].locked);assert(!(await state()).items[2].locked);
  await level("auto");await point(pts[1]);await press("b");await point(pts[7]);
  assert((await state()).code===base.code);await point(pts[8]);assert((await state()).code!==base.code);await undo();
  await point(pts[7]);await click("#daLock");await same(base);
  // The selection UI lives outside the print SVG.
  await press("m");await point(pts[7]);await point(pts[8]);await point(pts[1]);
  assert.match(await p.textContent("#daCount"),/2 个省州/);
  assert(await p.isVisible("#daSelection"));assert(!await ev(()=>districts.ink().includes("#ffdc80")));
  await click("#daLockSet");assert.equal((await state()).items.filter(o=>o.locked).length,2);
  await click("#daTransfer");assert(!await p.isVisible("#daMove"));
  await click("#daFreeSet");await same(base);
  const preview=async dest=>{
    await click("#daTransfer");await p.selectOption("#daDestination",String(dest));await click("#daMoveNext");
    assert(await p.isVisible("#daCompare"));await same(base);
  };
  await preview(2);await click("#daCompareQuit");await same(base);
  await preview(2);await click("#daCompareOK");
  const after=await state();assert.equal(after.code===base.code,true);
  assert.deepEqual(after.items,base.items.map(o=>o.parent?{...o,parent:2}:o));
  assert(await p.isHidden("#daSelection"));await undo();await same(base);
  await click('#daStepNext');await same(after);await undo();
  // Cross-country combination reparents existing provinces and remaps
  // only the directly held cells. Undo must recover deleted records and IDs.
  await list();await click("#daListMulti");await row(3);await row(4);
  await preview(1);await click("#daCompareOK");
  const merged=await state();assert.equal(merged.items.length,6);
  assert.equal(merged.items.filter(o=>o.parent===1).length,2);
  assert(await ev(old=>{
    const src=districtData.read(old).grid,dst=districtData.read(districts.settings()).grid;
    return src.every((v,i)=>dst[i]===([3,4].includes(v)?1:v));
  },base));
  await undo();await same(base);
  await list();await row(1);await click('#daManage summary');await click('#daDivide');await click('#daCompareOK');
  assert.equal(await ev(()=>document.activeElement.closest('.daBatchRow')?.dataset.district),"9");
  assert.equal(await ev(()=>document.activeElement.selectionStart),0);
  await click("#daBatch");await undo();await same(base);
  await click('[data-dview=edit]');await click("#daLock");
  const snap=await ev(()=>packProject());const load=async doc=>{
    await ev(d=>{model=null;return openDocument(d,'locked.json')},doc);await ready();
    await p.waitForFunction(()=>!!$('daArt').querySelector('[data-boundary]'));
  };
  await load(snap);await same(snap.studio.districts);assert((await state()).items.some(t=>t.locked));
  snap.version="4.6.0";for(const o of snap.studio.districts.items)delete o.locked;
  delete snap.studio.districts.style.subBorder;delete snap.studio.districts.style.subWeight;
  await load(snap);await same(base);assert.equal((await state()).style.subBorder,"dash");
  assert.deepEqual(errors,[]);
}finally{await b.close();}

