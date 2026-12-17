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

  const network=()=>ev(()=>routes.settings().items);
  const run=async()=>{await click("#rbStart");await p.waitForSelector("#rbResults",{state:"visible",timeout:60000})};
  const original=await network();
  const open=()=>click("#rbOpen"),sample=()=>click("#rbSample");
  await open();await click("#rbRing");await sample();
  await p.fill('#rbRadius','1');await click("#rbStart");
  assert.match(await p.innerText('#hint'),/半径/);assert.deepEqual(await network(),original);
  await p.fill('#rbRadius','45');await run();
  assert.match(await p.innerText('#rbGroups'),/3 个接入口/);
  assert(await ev(()=>routes.pending()));assert.deepEqual(await network(),original);
  const fixed=await ev(()=>[...$("rtHandles").querySelectorAll("circle[fill='#037d72']")].map(c=>[+c.getAttribute("cx"),+c.getAttribute("cy")]));
  assert.equal(fixed.length,3);
  await click('#rbApply');const rings=await network();
  const ring=rings.at(-1);assert.equal(rings.length,5);
  assert.deepEqual(ring.points.at(-1),ring.points[0]);assert(ring.guides.length>=2);
  for(const pt of fixed){
    assert(ring.points.some(q=>String(q)===String(pt)));
    assert(rings.slice(0,4).some(o=>o.points.some(q=>String(q)===String(pt))));
  }
  assert(await ev(()=>{
    const arr=routes.settings().items,o=arr.at(-1);
    return routeArt.track(o).d.includes('C')&&routePlanner.safe(o,{land:mask,W:w,H:h})&&
      routePath.shortest(arr,"road",{id:o.id,pos:0},{id:1,pos:0})?.length>0;
  }));
  await press('Control+z');assert.deepEqual(await network(),original);
  await press('Control+y');assert.deepEqual(await network(),rings);
  const doc=await grab("[data-file=project]");assert.deepEqual(JSON.parse(doc).studio.routes.items,rings);
  await press('Control+z');await open();await sample();await click("#rbAccess summary");
  const choice=p.locator('#rbGates select').nth(3);
  // The details toggle event builds the selectors after the click.
  await choice.waitFor({state:"visible",timeout:8000});
  assert.equal(await choice.locator("option").count(),4);await choice.selectOption('1');
  const xy=await ev(()=>{let marker=$("rtHandles").querySelector("circle[fill='#1c5871']");return [+marker.getAttribute('cx'),+marker.getAttribute('cy')]});
  await click("#rbAccess summary");await p.selectOption('#rbBackup','2');await run();
  const alts=p.locator('#rbRows button').filter({hasText:'备用'});
  assert((await alts.count())>=1);await alts.first().click();assert.match(await p.innerText("#rbInfo"),/缩短/);
  const title=await alts.first().textContent();
  await click('#rbApply');const newNet=await network();
  assert(newNet.slice(4).some(o=>String(o.points[0])==='316,257'&&String(o.points.at(-1))===String(xy)));
  assert(newNet.some(o=>o.name.startsWith("备用")&&title.startsWith(o.name)));
  await press("Control+z");assert.deepEqual(await network(),original);
  await ev(()=>{
    const field={W:160,H:100,land:new Uint8Array(16000).fill(1),meters:new Float32Array(16000)};
    const make=(id,y)=>({...routeArt.fresh("road",id),points:[[10,y],[130,y]]});
    const state={field,reuse:true,items:[make(1,20),make(2,60)],pins:[{xy:[60,35],name:"A"},{xy:[75,60],name:"B"}],multi:true};
    const tasks=roadGrowth.prepare(state);
    if(!tasks.some(t=>t.hit?.id===2&&t.i===0)||!tasks.some(t=>t.hit?.id===1&&t.i===0))throw Error("parallel roads missing");
    state.ring=true;state.radius=20;state.pins=[{xy:[60,40],name:"C"}];
    const circle=roadGrowth.prepare(state)[0];
    const code={...routeArt.fresh("road",5),points:[[40,30],[80,50],[40,50],[80,30],[40,30]]};
    if(roadOptions.validLoop(circle,code))throw Error("self crossing");
    if(roadOptions.validLoop(circle,{...code,points:code.points.slice(1)}))throw Error("unclosed");
    field.land.fill(0);
    if(!roadOptions.ring(state).error)throw Error("water should block loop");
  });
  await p.reload();await ready();await p.setInputFiles("#file",{name:"ring.json",mimeType:"application/json",buffer:doc});
  await p.waitForFunction(()=>!!model&&!worker&&routes.settings().items.length===5);
  assert.deepEqual(await network(),rings);assert.deepEqual(errors,[]);
  console.log("OK closed loops, radial connections, access choice, relief links, topology, undo and save");
}finally{await b.close();}
