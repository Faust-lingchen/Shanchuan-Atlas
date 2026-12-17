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
const inspect=()=>ev(()=>[$("rqTotal").innerText,$("rqExtra").innerText,$("rqSteps").innerText,$("rqHint").innerText,$("rqReason").innerText]);
const waitNet=()=>p.waitForFunction(()=>!$("rnDesk").hidden&&!!$("rnTypes").children.length,null,{timeout:12000});
const waitScan=()=>p.waitForFunction(()=>!$("rqBad").hidden&&!$("rqInspect").disabled,null,{timeout:12000});
const nextNet=async sel=>{await click(sel);await waitNet();};
 const cases=await ev(()=>{
   const Q=routePath,A=routeArt,W=routeWorks;
   const road=(id,points,props={})=>({...A.fresh("road",id),points,smooth:false,...props});
   const run=(lines,i,u,j,v,kind="road")=>Q.shortest(lines,kind,{id:i,pos:u},{id:j,pos:v});
   let checks=0;
   const ok=(cond,msg)=>{if(!cond)throw Error(msg);checks++;};
   const near=(x,y)=>Math.abs(x-y)<1e-6;
   const a=road(1,[[0,25],[40,25],[130,25]]),b=road(2,[[40,5],[40,25],[40,90]]);
   const r=run([a,b],1,.5,2,1.5);
   ok(near(r.length,52.5)&&r.legs.length===2,"partial edges through a shared junction");
   ok(near(run([a],1,1.8,1,1.2).length,54),"backwards on one span");
   ok(run([a],1,.5,1,.5).length===0,"same virtual stop");
   ok(!run([a,{...b,points:[[40,5],[40,90]]}],1,.5,2,.5),"crossing without a node");
   ok(!run([a,{...b,on:false}],1,0,2,1),"invisible route");
   ok(!run([a,{...b,kind:"rail"}],1,0,2,1)&&!run([a,{...b,kind:"sea"}],1,0,2,1),"modes stay separate");
   for(const kind of ["tunnel","bridge"]){
      const deck={...a,works:[{kind,from:.6,to:1.3}]};
      ok(!run([deck,b],1,.4,2,1.2),"no transfer on "+kind);
      ok(run([deck,b],1,0,1,2).length===130,"travel along "+kind);
      const [one,two]=routeSegments.split(deck,1,3);
      ok(run([one,two],1,0,3,1).length===130,"continue across split deck");
   }
   const loop=road(5,[[12,22],[112,22],[112,122],[12,122],[12,22]]);
   const around=run([loop],5,.1,5,3.8);
   ok(near(around.length,30)&&around.legs.length===2,"wrap around a loop");
   const detour=road(1,[[10,10],[10,210],[130,210],[130,10]]);
   const link=road(3,[[10,10],[130,10]]);
   const faster=run([detour,link],1,.1,1,2.9);
   ok(near(faster.length,160)&&faster.legs.map(e=>e.o.id).join()==="1,3,1","leave and rejoin a long route");
   const bend=road(4,[[5,60],[88,23],[100,170],[150,158]],{smooth:true});
   const curved=run([bend],4,.33,4,2.59),reverse=run([bend],4,2.59,4,.33);
   ok(near(curved.length,W.index(bend).offsetAt(2.59)-W.index(bend).offsetAt(.33)),"arc length");
   ok(near(curved.length,reverse.length)&&curved.legs[0].d.includes("C"),"curve preserved");
   const svg=document.createElementNS("http://www.w3.org/2000/svg","path");
   svg.setAttribute("d",reverse.legs[0].d);
   const p=svg.getPointAtLength(0),q=svg.getPointAtLength(svg.getTotalLength());
   ok(Math.hypot(p.x-curved.legs[0].q[0],p.y-curved.legs[0].q[1])<.03&&
      Math.hypot(q.x-curved.legs[0].p[0],q.y-curved.legs[0].p[1])<.03,"reversed SVG traversal");
   const snaps=Q.candidates([a,b],[61,23]);
   ok(snaps[0].id===1&&near(snaps[0].d,2)&&near(snaps[0].pt[0],61),"project to nearest span");
   const disconnected=[road(1,[[0,10],[15,10]]),road(2,[[18,10],[40,10]]),road(3,[[36,0],[36,40]])];
   const plan=Q.diagnosis(inspectNetwork(routeNetwork.prepare(disconnected,4)),{id:1},{id:3});
   ok(plan.map(e=>e.type).join()==="gap,cross","ordered two-repair chain");
   ok(!run(disconnected,1,0,3,1),"suggestions are not links");
   // Independent Floyd-Warshall reference over a deterministic graph.
   const pts=Array.from({length:12},(_,i)=>[14+i*6,30+(i*19)%43]),edges=[];
   const matrix=pts.map((_,i)=>pts.map((_,j)=>i===j?0:Infinity));
   for(let i=0;i<pts.length;i++)for(let j=i+1;j<pts.length;j++)if(j===i+1||(i*5+j*11)%7<2){
      edges.push(road(edges.length+1,[pts[i],pts[j]]));
      matrix[i][j]=matrix[j][i]=A.track(edges.at(-1)).length;
   }
   for(let k=0;k<pts.length;k++)for(let i=0;i<pts.length;i++)for(let j=0;j<pts.length;j++)
     matrix[i][j]=Math.min(matrix[i][j],matrix[i][k]+matrix[k][j]);
   const pins=pts.map(p=>{const e=edges.find(line=>line.points.includes(p));return {id:e.id,pos:e.points.indexOf(p)}});
   for(const [i,start] of pins.entries())for(const [j,end] of pins.entries())
     ok(near(Q.shortest(edges,"road",start,end).length,matrix[i][j]),"independent reference "+i+" to "+j);
   return checks;
 });
 console.log("Geometry/shortest path checks",cases);

 const original=await network(),onRoute=()=>ev(()=>routes.hasTrip());
 const open=()=>click("#rqOpen"),example=()=>click("#rqExample"),road=()=>click('[data-travel=road]'),rail=()=>click('[data-travel=rail]');
 const pathFile=()=>grab("[data-file=rqSVG]");
 const stepInfo=()=>p.locator("#rqSteps button").allInnerTexts();
 await open();await road();
 assert(await p.isHidden("#rsPanel"));assert(!await onRoute());
 await example();assert(await onRoute());
 const forward=await stepInfo();assert.equal(forward.length,2);assert.match(forward[0],/G12/);assert.match(forward[1],/S6/);
 const km=await p.innerText("#rqTotal");assert.match(km,/2,889/);
 const full=(await pathFile()).toString();
 await click('[data-leg="0"]');assert.equal(await p.getAttribute('[data-leg="0"]',"aria-pressed"),"true");
 assert.equal((await pathFile()).toString(),full);
 await click("#rqFit");await click("#rqSwap");assert.equal(await p.innerText("#rqTotal"),km);
 assert.match((await stepInfo())[0],/S6.*反向/s);
 const xml=await ev(str=>{const doc=new DOMParser().parseFromString(str,"image/svg+xml");
   return [!!doc.querySelector("parsererror,script"),[...doc.querySelectorAll("[data-itinerary-leg]")].map(el=>el.getAttribute("data-route-id")),doc.querySelectorAll("text").length];},(await pathFile()).toString());
 assert.deepEqual(xml,[false,["4","1"],2]);
 const csv=(await grab("[data-file=rqCSV]")).toString().trim().split(/\r?\n/);
 assert.equal(csv.length,3);assert.match(csv[1],/S6/);assert.match(csv[2],/G12/);
 const nums=csv.slice(1).map(row=>row.split(","));
 assert(Math.abs(+nums[0][4]+ +nums[1][4]-nums[1][5])<.00001);
 const project=JSON.parse((await grab("[data-file=project]")).toString());
 assert.deepEqual(project.studio.routes.items,original);assert(!("trip" in project.studio.routes));
 await rail();assert(!await onRoute());assert.match((await inspect())[3],/位置相同/);
 await click('#rqClear');await example();assert.match((await stepInfo())[0],/R7/);await road();
 await click("#rqClear");await ev(()=>fit());
 await drag([320,400],[363,422]);assert(await p.isHidden("#rqLineA"));await ev(()=>fit());
 await point([303,498]);await point([696,500]);assert(await onRoute());
 await p.selectOption("#rqLineA","4");assert.equal((await stepInfo()).length,1);
 await click("#rqClear");
 await ev(()=>{
   studio.places.items.push(placeArt.make({kind:"capital",name:'西岬,主城',alias:'West',x:304,y:492}),
      placeArt.make({kind:"city",name:'=TEST("1")',alias:'South',x:692,y:501}));
 });
 await click("#rqPlaces summary");await p.fill("#rqSearch","West");await click("#rqCities button");
 await click("#rqPlaces summary");await p.fill("#rqSearch","South");await click("#rqCities button");
 assert(await onRoute());assert.match((await inspect())[1],/距路网/);
 const places=(await grab("[data-file=rqCSV]")).toString();
 assert(places.includes('"西岬,主城"')&&places.includes("\"'=TEST(\"\"1\"\")\""));
 await ev(()=>{studio.places.items.splice(-2);});await press("Escape");assert(await p.isHidden("#rqDesk"));
 assert.deepEqual(await network(),original);
 await nextNet("#rnOpen");await nextNet("#rnExample");await click("#rnExit");await open();await road();
 const unchanged=await network();
 await point([568,174]);await point([303,498]);await waitScan();
 assert(!await onRoute());assert.match((await inspect())[4],/T8.*S6/);
 await nextNet("#rqInspect");assert(await p.isVisible("#rnReturn"));assert.match(await p.innerText("#rnTitle"),/待确认交点/);
 await click("#rnConnect");assert(await p.isDisabled("#rnReturn"));
 await press("Escape");await click("#rnReturn");await waitScan();assert.deepEqual(await network(),unchanged);
 await nextNet("#rqInspect");await click("#rnConnect");await nextNet("#rnConnect");await click("#rnReturn");
 assert(await onRoute());assert.equal((await stepInfo()).length,3);assert.match((await stepInfo())[0],/T8/);
 await p.setViewportSize({width:320,height:568});await p.waitForTimeout(240);await click("#rqFit");
 assert(await ev(()=>$("panelScroll").scrollWidth<=$("panelScroll").clientWidth+1&&stage.clientHeight>=130));
 await p.setViewportSize({width:1580,height:920});await p.waitForTimeout(260);
 await click("#rqExit");await press("Control+z");assert.deepEqual(await network(),unchanged);
 await open();await road();await ev(()=>fit());await point([568,174]);await point([303,498]);await click("#rqClear");
 await p.waitForTimeout(220);assert(await p.isHidden("#rqBad"));assert(!await onRoute());
 await click("#rqExit");assert.deepEqual(errors,[]);console.log("OK interactive routing, access, projection, swap, repair, history, SVG, CSV, JSON, mobile");
}finally{await b.close();}
