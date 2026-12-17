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
  const last=async()=>(await network()).at(-1);
  const geom=await ev(()=>{
    const fit=(raw,density='normal',k=1,cap)=>routeBrush.fit({raw,start:raw[0],end:raw.at(-1),k},density,true,cap);
    const straight=Array.from({length:500},(_,i)=>[50+i,150+.5*Math.sin(i)]);
    const hairpin=[[100,100],[160,100],[175,105],[180,116],[166,130],[105,130]];
    const trace=Array.from({length:201},(_,i)=>[50+2*i,220+60*Math.sin(i/18)]);
    const line=fit(trace),loop=fit([[100,100],[200,110],[180,200],[100,100]]);
    const curve=routeArt.track({points:line,smooth:true,corners:[]}).samples;
    let error=0;
    for(const [x,y] of trace){
      let closest=Infinity;
      for(let i=1;i<curve.length;i++)closest=Math.min(closest,routeArt.project({x,y},curve[i-1],curve[i]).d);
      error=Math.max(error,closest);
    }
    return [fit(straight).length,fit(hairpin).length,fit(trace,'sparse').length,line.length,
      fit(trace,'fine').length,error,fit(trace,'normal',1,3),loop[0],loop.at(-1),fit([[1,1],[2,1]]).length];
  });
  console.log("points and maximum fit error",geom);
  assert.equal(geom[0],2);assert(geom[1]>=4);
  assert(geom[2]<geom[3]&&geom[3]<geom[4]&&geom[4]<60&&geom[5]<5);
  assert.equal(geom[6],null);assert.deepEqual(geom[7],geom[8]);assert.equal(geom[9],0);
  const initial=await network();assert.equal(initial.length,4);
  const stroke=async (xy,release=true)=>{
    const points=await ev(arr=>{const r=canvas.getBoundingClientRect();return arr.map(([x,y])=>[r.x+x*r.width/w,r.y+y*r.height/h])},xy);
    await p.mouse.move(...points[0]);await p.mouse.down();
    for(const q of points.slice(1))await p.mouse.move(...q);
    if(release)await p.mouse.up();
  };
  await click("#rtBrush");
  assert.equal(await p.getAttribute("#rtBrush","aria-pressed"),"true");
  const rect=await p.locator('#map').boundingBox();
  const raw=Array.from({length:101},(_,i)=>[416+3.25*i,252-.58*i+42*Math.sin(i*Math.PI/25)]);
  raw[0]=[418,250];raw[100]=[743,195];
  await stroke(raw,false);
  await p.waitForSelector('#rsPanel.rsDrawing',{state:'attached'});
  assert.equal((await network()).length,4);assert.equal(await ev(()=>routes.settings().draft),null);
  assert(await p.isVisible("#rtStrip"));await p.mouse.up();
  assert.deepEqual(await p.locator('#map').boundingBox(),rect);
  const road=await last();assert.equal(road.kind,"road");assert(road.smooth);
  assert.deepEqual(road.points[0],[416,252]);assert.deepEqual(road.points.at(-1),[741,194]);
  assert(road.points.length>4&&road.points.length<50);
  assert.equal(await p.locator('#rtHandles circle').count(),road.points.length);
  assert(await p.isVisible("#rsPanel"));assert(!await ev(()=>$("rsPanel").inert));
  await press("Control+z");assert.deepEqual(await network(),initial);
  await press("Control+y");assert.deepEqual(await last(),road);
  await press("b");await stroke(raw);
  await click('[data-density=sparse]');const simple=await last();
  await click('[data-density=fine]');const fine=await last();
  assert(fine.points.length>simple.points.length);
  await click('[data-density=normal]');assert.deepEqual((await last()).points,road.points);
  const mid=road.points[3];
  await p.keyboard.down('Alt');await drag(mid,[mid[0]+16,mid[1]+25]);await p.keyboard.up('Alt');
  assert.notDeepEqual((await last()).points,road.points);
  assert(await p.isHidden("#rtPrecision"));await press("Control+z");
  assert.deepEqual((await last()).points,road.points);
  // A close drag near the next node must not snap onto it and roll back.
  const neighbor=road.points[4];
  const dest=[neighbor[0]+3,neighbor[1]-3];
  await drag(mid,dest);
  const moved=(await last()).points;
  assert.notDeepEqual(moved[3],mid);assert.deepEqual(moved[4],neighbor);
  assert(Math.hypot(moved[3][0]-dest[0],moved[3][1]-dest[1])<2);
  await press("Control+z");assert.deepEqual((await last()).points,road.points);
  await click('[data-route-kind=rail]');await click('#rtBrush');
  await p.keyboard.down("Alt");await stroke([[419,250],[465,211],[488,221],[520,280]]);await p.keyboard.up("Alt");
  const rail=await last();assert.equal(rail.kind,"rail");assert.notDeepEqual(rail.points[0],[416,252]);
  await click('#rtBrush');await click('[data-route-kind=sea]');await stroke([[870,463],[920,441],[1010,460],[1060,460]]);
  assert.equal((await last()).kind,"sea");
  const done=await network();
  await press("b");await stroke([[520,312],[555,320],[574,300]],false);
  await press("Escape");await p.mouse.up();
  assert.deepEqual(await network(),done);assert(await p.isHidden('#rtStrip'));
  await click('[data-route-kind=road]');await click('#rtBrush');await point([664,248]);
  assert.deepEqual(await network(),done);
  await click('#rtPoint');await point([451,301]);await point([534,351]);await press("Enter");
  assert.equal((await last()).points.length,2);
  const svg=(await grab('[data-file=rtSVG]')).toString();assert.match(svg,/data-route="5"[^>]*data-kind="road"[\s\S]*?path d="M[^"]*C/);
  const saved=await network();await click('#save');const json=await grab('[data-file=project]');
  const state=JSON.parse(json.toString()).studio.routes;assert.deepEqual(state.items,saved);assert(!JSON.stringify(state).includes('"raw"'));
  await p.reload();await ready();await p.setInputFiles("#file",{name:"brush.json",mimeType:"application/json",buffer:json});
  await p.waitForFunction(n=>!!model&&!worker&&routes.settings().items.length===n,saved.length);
  assert.deepEqual(await network(),saved);
  assert.deepEqual(errors,[]);
}finally{await b.close();}


