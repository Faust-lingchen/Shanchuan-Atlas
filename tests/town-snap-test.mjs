import {chromium} from "playwright";
import assert from "node:assert/strict";
const browser=await chromium.launch({channel:"chrome",headless:true});
try{
 for(const lang of ["",".en"]){
  const p=await browser.newPage({viewport:{width:1580,height:930}});
  await p.context().setOffline(true);
  const ev=(f,a)=>p.evaluate(f,a),click=id=>p.click("#"+id,{timeout:9000}),net=()=>ev(()=>routes.settings().items);
  const errs=[];p.on("pageerror",e=>{errs.push(e.message);console.error(e.stack)});
  await p.goto(new URL("../dist/Shanchuan-Atlas-v4.12.0"+lang+".html#rail",import.meta.url).href);
  await p.waitForSelector("#rbStart",{timeout:85000});
  await ev(()=>{$("autoSave").checked=false;clearTimeout(saveTimer);hint("")});
  await click("rbExit");
  const town=()=>ev(()=>studio.places.items[0]);
  const metrics=()=>ev(()=>{const r=canvas.getBoundingClientRect();return [r.x,r.y,r.width/w]});
  const pos=async (x,y)=>{const [a,b,k]=await metrics();return [a+k*x,b+k*y]};
  const drag=async (x,y,d=0)=>{const a=await town();await p.mouse.move(...await pos(a.x,a.y));await p.mouse.down();const [u,v]=await pos(x,y);await p.mouse.move(u,v+d,{steps:5})};
  await ev(()=>{
    const mk=(id,kind,points,on=true,works=[])=>({...routeArt.fresh(kind,id),points,ref:"L"+id,on,works});
    routes.reset({items:[
      mk(1,"road",[[390,234],[480,234],[518,234]]),
      mk(2,"rail",[[255,248],[300,257],[340,257],[370,240]]),
      mk(3,"sea",[[355,220],[355,290]]),
      mk(4,"road",[[376,227],[376,286]],false),
      mk(5,"rail",[[424,288],[508,288]],true,[{kind:"bridge",from:.3,to:.7}])
    ]});
    studio.places.items=[placeArt.make({name:"Sample",kind:"city",siteRole:"city",size:13,x:409,y:276})];
    switchPane("population");settlements.manage("edit");zoom=3;
    const k=Math.min((stage.clientWidth-26)/w,(stage.clientHeight-26)/h)*zoom;
    left=(w/2-415)*k;topY=(h/2-255)*k;
    applyZoom();routes.refresh();placeSheet.refresh();
  });
  const original=await net(),before=await town();
  assert(await p.isChecked("#pnRouteSnap"));
  await drag(480,234,3);
  assert.equal(await p.locator("#pnHandles [data-snap-route]").getAttribute("data-snap-route",{timeout:3000}),"1");
  await p.mouse.up();
  const atNode=await town();
  assert.equal(atNode.x,480);assert.equal(atNode.y,234);assert(atNode.siteLocked);
  assert.deepEqual(await net(),original);
  await click("pnUndo");assert.deepEqual(await town(),before);
  await click("pnRedo");assert.deepEqual(await town(),atNode);
  const rail=await ev(()=>routeWorks.index(routes.settings().items[1]).at(routeWorks.index(routes.settings().items[1]).offsetAt(1.4)).pt);
  await drag(...rail,5);
  assert.equal(await p.locator("#pnHandles [data-snap-route]").getAttribute("data-snap-route",{timeout:3000}),"2");
  await p.keyboard.down("Alt");assert.equal(await p.locator("#pnHandles [data-snap-route]").count(),0);
  await p.keyboard.up("Alt");await p.mouse.up();
  const aligned=await town();
  assert(Math.abs(aligned.x-rail[0])<2);assert(await ev(()=>routePath.candidates([routes.settings().items[1]],[studio.places.items[0].x,studio.places.items[0].y])[0].d<.001));
  await drag(480,234,4);await p.keyboard.down("Alt");await p.mouse.up();await p.keyboard.up("Alt");
  assert((await town()).y>235);
  await click("pnUndo");assert.deepEqual(await town(),aligned);
  await drag(480,234,3);await p.keyboard.press("Escape");await p.mouse.up();
  assert.deepEqual(await town(),aligned);
  await click("pnMove");const xy=await pos(480,234);await p.mouse.move(xy[0],xy[1]+3);
  assert.equal(await p.locator("#pnHandles [data-snap-route]").count(),1);
  await p.mouse.click(xy[0],xy[1]+3);assert.equal((await town()).y,234);
  await p.uncheck("#pnRouteSnap");
  await drag(...rail,5);await p.mouse.up();assert(Math.abs((await town()).y-rail[1])>1);
  await click("pnUndo");await p.check("#pnRouteSnap");
  await ev(()=>{
    const o=studio.places.items[0],q=(x,y,k=.5)=>townSnap.find(o,{x,y,k});
    if(q(355,285)||q(376,270)||q(466,288))throw Error("hidden line, water route or bridge offered");
    if(q(480,241)||!q(480,241,1))throw Error("zoom threshold");
    if(townSnap.find({...o,kind:"peak"},{x:480,y:234,k:1}))throw Error("non-city snap");
    if(townSnap.clear([0,0],o)||townSnap.clear([606,344],o))throw Error("water");
    const saved=routes.settings();routes.reset({...saved,visible:false});
    if(q(480,234))throw Error("hidden network");
    routes.reset(saved);routes.refresh();
  });
  const center=await ev(()=>{const m=placeSheet.boxes()[0];return [m.cx,m.cy]});
  const textAt=await pos(...center);
  await p.mouse.move(...textAt);await p.mouse.down();await p.mouse.move(textAt[0]+52,textAt[1]+35,{steps:5});await p.mouse.up();
  const shifted=await town();assert(shifted.manual);assert.equal(shifted.x,480);assert.equal(shifted.y,234);
  await click("pnNew");await p.fill("#pnName","Newtown");await click("pnPlace");
  const [nx,ny]=await pos(480,234);
  await p.mouse.move(nx,ny+4);
  assert.equal(await p.locator("#pnHandles [data-snap-route]").count(),1);
  await p.mouse.click(nx,ny+4);
  assert.deepEqual(await ev(()=>studio.places.items.slice(1).map(o=>[o.x,o.y])),[[480,234]]);
  await click("pnUndo");assert.equal(await ev(()=>studio.places.items.length),1);
  await p.uncheck("#pnRouteSnap");const doc=await ev(()=>packProject());
  assert.equal(doc.studio.places.routeSnap,false);assert.deepEqual(doc.studio.routes.items,original);assert.deepEqual(errs,[]);
  await p.check("#pnRouteSnap");
  await p.setInputFiles("#file",{name:"snap.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(doc))});
  await p.waitForFunction(()=>!!model&&!worker&&studio.places.routeSnap===false,null,{timeout:60000});
  assert.deepEqual(await town(),shifted);assert.deepEqual(await net(),original);assert.deepEqual(errs,[]);
  console.log(lang||"zh","OK town drag, node, curve, Alt, undo, cancel, reposition, water, visibility, text");
  await p.close();
 }
}finally{await browser.close();}
