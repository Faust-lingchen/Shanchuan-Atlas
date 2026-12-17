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
 const route=async(i=0)=>(await network())[i];
 const stroke=async arr=>{await p.mouse.move(...await screen(arr[0]));await p.mouse.down();for(const xy of arr.slice(1))await p.mouse.move(...await screen(xy),{steps:6});await p.mouse.up();};
 const home=await route();
 const pick=key=>click('[data-plan="'+key+'"]');
 const settled=()=>p.waitForFunction(()=>!$("rtPlan").hidden&&!$("rpDetails").textContent.includes("正在计算"),null,{timeout:12000});
 const stats=()=>ev(()=>[$("rpChoices").innerText,$("rpDetails").textContent,$("rpNote").textContent,$("rtStatus").textContent, $("rpPinCount").textContent]);
 const synthetic=await ev(()=>{
   const W=140,H=86,land=new Uint8Array(W*H).fill(1),meters=new Float32Array(W*H);
   const field={W,H,land,meters},P=routePlanner,A=routeArt;
   const o={...A.fresh("road",1),points:[[8.5,42.5],[130.5,42.5]]};
   const pins=P.anchors(o,[o],[]),legs=P.sections(o,pins,new Set());
   function search(wet=false){return searchTerrainRoutes({...field,step:1,grade:o.grade,kind:o.kind,wet,radius:32,legs});}
   const fit=(r,wet=false)=>P.fit(o,legs,r,2048,field,wet).line;
   const idx=routeSurvey.riverIndex([],W,H),measure=l=>P.summary(l,field,1,idx);
   for(const dy of [4,15,31]){
     const path=[[8.5,42.5],[130.5,42.5+dy]];
     const level=searchTerrainRoutes({...field,step:1,grade:o.grade,kind:o.kind,wet:false,radius:32,legs:[{path}]});
     if(!level.results.every(r=>r.parts[0].length===2))throw Error("Grid dogleg in flat terrain");
   }
   for(let y=22;y<61;y++)for(let x=56;x<=77;x++)meters[y*W+x]=700;
   const natural=fit(search().results[1]);
   const ridge=[measure(o).max,measure(natural).max,A.track(natural).d.includes("C")];
   for(let i=0;i<land.length;i++)if(meters[i]){land[i]=0;meters[i]=0;}
   const lake=search().results.map(r=>fit(r)).map(l=>l&&P.safe(l,field)&&measure(l).wet===0);
   for(let j=0;j<H;j++)land[j*W+85]=0;
   const blocked=search().error,allowed=fit(search(true).results[2],true);
   const turns={...o,points:[[10,20],[18,20],[24,35],[31,22],[48,29],[31,22],[60,32]],corners:[2]};
   const forced=P.anchors(turns,[{id:2,points:[[18,20]]}],[[48,29]]);
   const through={...o,points:[[60,40],[5,35]]};
   const edge=routeLandCell([56,26],field)>=0&&routeLandCell([56.1,26],field)<0;
   const coast=edge&&!P.safe(through,field)&&!P.safe({...o,points:[...through.points].reverse()},field);
   const coastAccess=[[10,35],[56,35]];
   const accessible=[coastAccess,[...coastAccess].reverse()].every(points=>P.safe({...o,points},field));
   return {ridge,lake,blocked,coast,accessible,allowed:measure(allowed).wet,forced:[...forced.fixed].sort()};
 });
 console.log("Terrain cases",synthetic);

 assert(synthetic.ridge[0]>synthetic.ridge[1]&&synthetic.ridge[2]);
 assert(synthetic.lake.every(Boolean)&&synthetic.allowed>0&&synthetic.blocked==="blocked");
 assert(synthetic.coast&&synthetic.accessible);
 assert.deepEqual(synthetic.forced,[0,1,2,3,4,5,6]);

 const all=await network();
 const spans=o=>ev(o=>o.works.map(r=>[r.kind,routeWorks.slice(o,r.from,r.to).d]),o);
 const original=await spans(home);
 const undo=()=>press("Control+z"),redo=()=>press("Control+y");
 const open=async()=>{await click('#rtPlanOpen');await settled();};
 const selectedPlan=()=>p.locator('#rpChoices button[aria-pressed=true]').getAttribute("data-plan");
 await open();
 assert.equal(await selectedPlan(),"gentle");
 // A change in erosion can turn the former warning into a real
 // improvement. Match the notice to the two grades on the panel.
 const [beforeGrade,afterGrade]=await ev(()=>["original","gentle"].map(key=>
   parseFloat(document.querySelector('[data-plan="'+key+'"] span:nth-child(3)').textContent)));
 assert(Number.isFinite(beforeGrade)&&Number.isFinite(afterGrade));
 console.log("Max grade",beforeGrade,afterGrade);
 if(afterGrade<beforeGrade){
   assert.match((await stats())[2],/缓坡优先减少爬升/);
   assert.equal(await p.getAttribute("#rpNote","data-alert"),"false");
 }else{
   assert.match((await stats())[2],/最大地表坡度未降低/);
   assert.equal(await p.getAttribute("#rpNote","data-alert"),"true");
 }
 assert.equal(await p.locator("#rpChoices button:enabled").count(),4);
 await pick("original");assert(await p.isDisabled("#rpApply"));
 await openExports(p);assert(await p.isDisabled('[data-file=project]'));await click("#save");
 await pick("short");await pick("trace");
 assert.deepEqual(await network(),all);
 await point(home.points[6]);await settled();assert.match((await stats())[4],/自选 1 点/);
 await click("#rpClear");await settled();assert.match((await stats())[4],/自选 0 点/);
 await point(home.points[6]);await settled();
 await pick("gentle");assert(await p.isChecked("#rpWorks"));
 const proposed=await p.locator("#rtLayer [data-route='1'] [data-structure]").count();
 assert(proposed>original.length);
 await click("#rpWorks");assert.equal(await p.locator("#rtLayer [data-route='1'] [data-structure]").count(),original.length);
 await click("#rpWorks");await click("#rpApply");
 const first=await route();
 assert.notDeepEqual(first.points,home.points);
 for(const j of [0,3,4,6,8,9,10,14])assert(first.points.some(pt=>pt.join()===home.points[j].join()));
 for(const k of ["ref","grade","color","width","name","smooth","label"])assert.equal(first[k],home[k]);
 const applied=await spans(first);assert.equal(applied.length,proposed);
 for(const before of original)assert(applied.some(v=>JSON.stringify(v)===JSON.stringify(before)));assert.deepEqual((await network()).slice(1),all.slice(1));
 await undo();assert.deepEqual(await network(),all);await redo();assert.deepEqual(await route(),first);

 await click('[data-route-id="2"]');await open();assert.equal(await selectedPlan(),"gentle");
 assert.equal(await p.locator('[data-plan=gentle] span').last().textContent(),"0");
 // Permission to cross water does not guarantee the cheapest path does.
 // Put a narrow test strait between the endpoints, then restore the map.
 await ev(o=>{
   const [x,y]=o.points[0],[u,v]=o.points.at(-1);
   const vertical=Math.abs(x-u)>Math.abs(y-v),middle=vertical?(x+u)/2:(y+v)/2;
   window.restoreLand=mask.slice();
   for(let i=0;i<mask.length;i++)if(Math.abs((vertical?i%w:Math.floor(i/w))-middle)<1.5)mask[i]=0;
 },all[1]);
 await click("#rpWet");await settled();await pick("short");
 assert(parseFloat(await p.locator('[data-plan=short] span').last().textContent())>0);
 assert.match((await stats())[2],/跨水区间/);
 await ev(()=>{mask.set(window.restoreLand);delete window.restoreLand;});
 await press("Escape");assert.deepEqual(await route(1),all[1]);
 await click('[data-route-id="3"]');assert(await p.isHidden('#rtAssistBar'));
 await click('[data-route-id="4"]');await open();assert(!await p.isChecked("#rpWet"));
 await click("#rpProfile");assert(await p.isHidden("#rsPanel"));await click("#rpProfile");assert(await p.isVisible("#rsPanel"));
 const change=()=>ev(()=>{for(const v of ["64","8","24"]){$("rpRange").value=v;$("rpRange").dispatchEvent(new Event("change"));}});
 await change();await settled();assert.equal(await selectedPlan(),"gentle");
 await change();await press("Escape");await p.waitForTimeout(300);
 assert(await p.isHidden("#rtPlan"));assert.deepEqual(await route(3),all[3]);
 await click("#rtPlanAuto");await click("#rtBrush");
 await stroke([[420,254],[440,315],[446,380],[466,413],[530,431],[595,438],[625,480],[691,497]]);await settled();
 const drawn=await network();assert.equal(drawn.length,5);
 assert.match((await stats())[4],/自选 0 点/);assert.equal(await selectedPlan(),"gentle");
 await press("Enter");assert.notDeepEqual(await network(),drawn);
 await undo();assert.deepEqual(await network(),drawn);
 await click("[data-route-kind=road]");await click('#rtPoint');await point([416,252]);await point([452,400]);await point([614,462]);
 await press("Enter");await settled();
 const finalDraw=await network();assert.equal(finalDraw.length,6);assert.match((await stats())[4],/自选 1 点/);
 await p.setViewportSize({width:375,height:667});await p.waitForTimeout(250);
 assert(await ev(()=>$("panelScroll").scrollWidth<=$("panelScroll").clientWidth+1));
 await click("#rpCancel");assert.deepEqual(await network(),finalDraw);
 await p.setViewportSize({width:1580,height:920});await p.waitForTimeout(300);
 const xml=(await grab("[data-file=rtSVG]")).toString();
 assert(xml.includes("G12")&&xml.includes("data-structure")&&!xml.includes("rpChoices"));
 const doc=await grab("[data-file=project]");
 assert.deepEqual(JSON.parse(doc.toString()).studio.routes.items,finalDraw);
 await p.reload();await ready();await p.setInputFiles("#file",{name:'network.json',mimeType:'application/json',buffer:doc});
 await p.waitForFunction(()=>!!model&&!worker&&routes.settings().items.length===6);
 assert.deepEqual(await network(),finalDraw);assert.deepEqual(await spans(await route()),applied);
 assert.deepEqual(errors,[]);
 console.log("OK: search, coast, previews, pins, structures, drawing, history, export and reload");
}finally{await b.close();}
