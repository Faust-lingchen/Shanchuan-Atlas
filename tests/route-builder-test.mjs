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
  await p.goto(new URL('../dist/Shanchuan-Atlas-v4.11.0.html#transport',import.meta.url).href);
  await ready();
  await ev(()=>{$("autoSave").checked=false;clearTimeout(saveTimer);});

  const network=()=>ev(()=>routes.settings().items);
  const run=async()=>{await click("#rbStart");await p.waitForSelector("#rbResults",{state:"visible",timeout:45000});};
  const open=()=>click("#rbOpen");
  const text=sel=>p.locator(sel).innerText();
  const pinCount=()=>p.locator("#rbPins button").count();
  const original=await network();
  // Split one old span twice and check both the resulting paths and
  // the bridge stations. Hidden and rail contacts must be ignored.
  await ev(()=>{
    const A=routeArt,G=roadGrowth,Q=routePath,W=routeWorks;
    const ok=(cond,msg)=>{if(!cond)throw Error(msg);};
    const fixture=(xy,lines=[])=>({pins:xy.map((xy,i)=>({xy,name:"Town"+i})),items:lines,reuse:true,step:1,
      field:{W:180,H:130,land:new Uint8Array(180*130).fill(1),meters:new Float32Array(180*130)}});
    const main={...A.fresh("road",9),points:[[10,10],[110,10]],works:[{kind:"bridge",from:.4,to:.6}]};
    const old=JSON.stringify(main);
    const s=fixture([[30,20],[85,20]],[main,{...main,on:false,id:2,points:[[10,20],[110,20]]},
      {...A.fresh("rail",3),points:[[10,21],[110,21]]}]);
    const tasks=G.prepare(s);
    ok(tasks.length===3&&s.roads.length===1&&tasks[0].hit.id===9,"access to visible roads only");
    const candidates=tasks.map(t=>({...t,on:true,grade:"road",choice:0,cost:t.hit?10:55,
      options:[{stats:{km:t.hit?10:55,wet:0},line:{...A.fresh("road",1),points:t.path}}]}));
    s.edges=G.select(s,candidates);
    const rep=G.report(s);
    ok(rep.groups===1&&rep.reused===55&&rep.km===20,"reuse instead of a duplicate");
    const items=G.commit(s),m=items[0],ix=W.index(m);
    ok(items.length===5&&m.points.length===4&&JSON.stringify(main)===old,"no in-place edits");
    ok(Math.abs(ix.offsetAt(m.works[0].from)-40)<1e-5&&Math.abs(ix.offsetAt(m.works[0].to)-60)<1e-5,"structure remap");
    ok(Q.shortest(items,"road",{id:1,pos:0},{id:4,pos:0}).length===75,"two working junctions");
    s.edges[0].on=false;
    ok(G.commit(s)[0].points.length===3&&G.report(s).groups===2,"exclude unused contacts");
    const direct=G.select(s,[candidates[0],candidates[2]]);
    ok(direct.length===1&&!direct[0].hit,"drop useless spurs");
    const s2=fixture([[60,20],[90,20]],[main]);
    ok(!G.prepare(s2).some(t=>t.hit&&t.hit.pos>.4&&t.hit.pos<.6),"no bridge junction");
    const s3=fixture([[20,10],[80,10],[90,10]],[main]);
    ok(!G.prepare(s3).length,"all sites already on the same component");s3.edges=[];
    ok(G.report(s3).reused===70,"overlapping intervals counted once");
    const s4=fixture([[20,40],[110,40]]);
    for(let y=0;y<130;y++)s4.field.land[y*180+65]=0;
    const args={...s4.field,step:1,kind:"road",grade:"road",growth:true,wet:false,radius:40,legs:G.prepare(s4)};
    ok(searchTerrainRoutes(args).error==="blocked","no dry route across a strait");
    ok(searchTerrainRoutes({...args,wet:true}).results.length===2,"opt-in water");
  });
  await open();
  await ev(()=>studio.places.items.push({name:"南港 <A>",alias:"Harbour",on:true,symbol:"port",kind:"city",x:625,y:477}));
  await click("#rbPlaces summary");await p.fill("#rbSearch","harbour");await click("#rbCities button");
  assert.match(await text("#rbPins"),/南港 <A>/);assert.equal(await pinCount(),1);
  assert.equal(await p.locator("#rtHandles a").count(),0);await click("#rbCities button");
  await ev(()=>{studio.places.items.pop();$("rbPlaces").open=false;});
  await point([500,330]);await point([568,300]);await click("#rbStart");
  assert.match(await text("#hint"),/水面/);assert(await p.isVisible("#rbSetup"));
  await click("#rbWet");await run();assert.match(await text("#rbNotice"),/跨水/);
  await click("#rbBack");await click("#rbWet");await click("#rbClear");
  await click("#rbSample");assert.equal(await pinCount(),7);
  await ev(()=>{$("rbStart").click();$("rbCancel").click();});
  assert(await p.isVisible("#rbSetup"));assert.deepEqual(await network(),original);
  await run();
  assert.match(await text("#rbGroups"),/全部连通/);
  assert.equal(await p.locator("#rbRows button").count(),4);
  assert.deepEqual(await network(),original);
  assert(await ev(()=>routes.pending()));
  await openExports(p);assert(await p.isDisabled("[data-file=project]"));await click("#save");
  await click("#rbNone");assert(await p.isDisabled("#rbApply"));
  assert(await ev(()=>$("rtLayer").querySelectorAll("path[stroke='#037d72']").length>0));
  await click("#rbAll");await click("#rbRows .rbRow:last-child input");
  assert.match(await text("#rbGroups"),/分为 2 组/);
  await click("#rbProfiles button:last-child");await click("#rbProfiles button:first-child");
  const dots=()=>ev(()=>[...$("rtHandles").querySelectorAll('circle[fill="#fff"]')].map(c=>[+c.getAttribute('cx'),+c.getAttribute('cy')]));
  const [a,c]=await dots();assert(a&&c);
  await drag(a,[a[0]+1,a[1]-5]);assert(await p.isEnabled("#rbReset"));
  assert.notDeepEqual((await dots())[0],a);await click("#rbReset");assert.deepEqual((await dots())[0],a);
  await click("#rbZoom");
  const between=await ev(()=>{
    const path=$("rtHandles").querySelector("path[stroke='#b03850']");
    const p=path.getPointAtLength(path.getTotalLength()*.53);return [p.x,p.y];
  });
  const n=(await dots()).length;
  await point(between,{clickCount:2});assert.equal((await dots()).length,n+1);
  await click("#rbFit");await p.selectOption("#rbGrade","regional");
  await click("#rbApply");
  const saved=await network();
  assert.equal(saved.length,7);assert.equal(saved[4].grade,"regional");assert.equal(saved[4].points.length,n+3);
  assert.equal(saved[0].points.length,original[0].points.length+2);
  assert.deepEqual(saved.slice(1,4),original.slice(1,4));
  assert(await ev(()=>{
    const lines=routes.settings().items;
    return lines.slice(4).every(o=>routeArt.track(o).d.includes("C")&&routePlanner.safe(o,{W:w,H:h,land:mask})&&
      routePath.shortest(lines,"road",{id:o.id,pos:0},{id:1,pos:0}));
  }));
  await press("Control+z");assert.deepEqual(await network(),original);
  await press("Control+y");assert.deepEqual(await network(),saved);
  const doc=await grab("[data-file=project]");
  assert.deepEqual(JSON.parse(doc.toString()).studio.routes.items,saved);
  await p.reload();await ready();await p.setInputFiles("#file",{name:"network.json",mimeType:"application/json",buffer:doc});
  await p.waitForFunction(()=>!!model&&!worker&&routes.settings().items.length===7);
  assert.deepEqual(await network(),saved);
  await ev(()=>{if(pane!=="routes")document.querySelector('[data-pane=routes]').click();fit();});
  await open();await point([303,498]);await point([625,477]);await run();
  assert(await p.isHidden("#rbApply"));assert.match(await text("#rbNotice"),/无需新建/);
  await press("Escape");assert.deepEqual(await network(),saved);
  await ev(()=>{routes.reset({items:[]});routes.refresh();fit()});
  await open();assert(await p.isDisabled("#rbReuse"));
  await point([550,302]);await point([595,347]);await point([627,297]);
  await run();assert.equal(await p.locator("#rbRows button").count(),2);
  await p.setViewportSize({width:320,height:568});await p.waitForTimeout(300);await click("#rbFit");
  assert(await ev(()=>$("panelScroll").scrollWidth<=$("panelScroll").clientWidth+1&&stage.clientHeight>=130));
  await click("#rbApply");assert.equal((await network()).length,2);
  assert.deepEqual(errors,[]);console.log("OK road generation, partial commit, junctions, safety, curve edits, history, JSON, mobile");
}finally{await b.close();}
