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
  await p.goto(new URL('../dist/Shanchuan-Atlas-v4.12.0.html#transport',import.meta.url).href);
  await ready();
  await ev(()=>{$("autoSave").checked=false;clearTimeout(saveTimer);});

  assert.equal(await ev(()=>pane),"routes");assert(await p.isVisible("#rsPanel"));
  const counts=()=>ev(()=>[...$("rsKinds").querySelectorAll("b")].map(b=>Number(b.textContent)));
  const base=await counts(),roads=await ev(()=>routes.settings());
  // Updated sample after runoff and erosion. Synthetic geometry below
  // verifies crossing and grade calculations independently of this map.
  assert.deepEqual(base,[18,3,8,0]);assert.equal(roads.items.length,4);
  const formula=await ev(()=>{
    const W=60,H=12,land=new Uint8Array(W*H).fill(1),meters=Float32Array.from(land,(_,i)=>50*(i%W));
    const field={W,H,land,meters},idx=routeSurvey.riverIndex([
      {path:[[8.5,1],[8.5,10]],id:1},{path:[[24,1],[24,10]],id:2},
      {path:[[32,1],[36,5],[39,1]],id:3},{path:[[46,7],[47,8]],id:4}
    ],W,H);
    const road={samples:[[1.5,5],[8.5,5],[54.5,5]]};
    const d=routeSurvey.measure(road,field,1,idx);
    const e=routeSurvey.measure(road,field,2,idx);
    for(let i=0;i<land.length;i++){
      if(i%W>=21&&i%W<26)land[i]=0;
      meters[i]=i%W<23?0:2400;
    }
    const water=routeSurvey.measure(road,field,1,idx);
    const none=routeSurvey.measure({samples:[[22,2],[23,2]]},field,.5,idx);
    return {rivers:d.rivers.map(r=>r.river),steeps:routeSurvey.steep(d,4).length,
      grade:d.max,twice:e.max,length:d.total,twiceLength:e.total,wet:water.wet,cliff:water.max,
      wetRivers:water.rivers.length,up:water.up,top:none.high,waterLength:none.wet};
  });
  assert.deepEqual(formula.rivers,[1,2]);assert.equal(formula.steeps,1);
  assert(Math.abs(formula.wet-5)<.001);assert.equal(formula.cliff,0);assert.equal(formula.wetRivers,1);
  assert.equal(formula.top,null);assert.equal(formula.waterLength,.5);assert.equal(formula.up,0);
  assert.equal(formula.grade,5);assert.equal(formula.twice,2.5);
  assert.equal(formula.length,53);assert.equal(formula.twiceLength,106);
  await click('#rsKinds [data-kind=steep]');assert.equal(await p.locator('.rsRow').count(),base[1]);
  await click('#rsRows button');assert((await ev(()=>zoom))>=5);
  assert(await p.isVisible('#rsAim circle'));assert.match(await p.textContent('#rsRead'),/坡度/);
  await click('#rsFit');assert((await ev(()=>zoom))<3);
  await click('#rsKinds [data-kind=river]');assert.equal(await p.locator('.rsRow').count(),base[0]);
  await click('#rsRows button');assert.match(await p.textContent('#rsTip'),/桥位/);
  await click('#rsFit');await click('#rsKinds [data-kind=river]');
  await p.selectOption("#rsLimit","8");assert.equal((await counts())[1],0);
  await p.selectOption("#rsLimit","3");assert.deepEqual(await counts(),base);
  await click('#rsPlot');assert((await ev(()=>zoom))>=5);
  assert.match(await p.textContent("#rsRead"),/km/);
  await click('#fit');await click('#rsMarks');
  assert.equal(await p.locator('#rsMap svg,#rsAim svg').count(),0);
  const clean=await grab('[data-file=rtSheet]');await click('#rsMarks');
  assert(clean.equals(await grab('[data-file=rtSheet]')));
  assert.deepEqual(await ev(()=>routes.settings()),roads);
  const csv=(await grab('[data-file=rsCSV]')).toString().trim().split(/\r?\n/);
  assert(csv.length>1000);assert.match(csv[0],/地表坡度/);
  assert(Math.abs(+csv.at(-1).split(',')[0]-await ev(()=>routeArt.km(routes.settings().items[0])))<.001);
  await drag([330,435],[344,415]);
  assert.notDeepEqual(await ev(()=>routes.settings().items[0]),roads.items[0]);
  assert.notEqual((await grab('[data-file=rsCSV]')).toString().trim().split(/\r?\n/).at(-1),csv.at(-1));
  await click('#rtUndo');assert.deepEqual(await counts(),base);
  await p.selectOption("#rsRoute","2");assert.equal(await p.inputValue("#rtType"),"rail");
  await click('#rsClose');assert(await p.isHidden('#rsPanel'));assert.equal(await p.locator('#rsMap svg').count(),0);
  await click('#rtSurvey');assert(await p.isVisible('#rsPanel'));
  await click('[data-route-id="3"]');assert(await p.isHidden('#rsPanel'));
  await click('[data-route-id="1"]');assert(await p.isVisible('#rsPanel'));
  await p.setViewportSize({width:390,height:844});await p.waitForTimeout(490);
  assert(await ev(()=>stage.clientHeight>140&&$("rsPanel").scrollWidth<=$("rsPanel").clientWidth));
  await click('[data-pane=districts]');assert(await p.isHidden('#rsPanel'));
  assert.deepEqual(errors,[]);
}finally{await b.close();}


