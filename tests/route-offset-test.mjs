import {chromium} from "playwright";
import assert from "node:assert/strict";
const browser=await chromium.launch({channel:"chrome",headless:true});
try{
const p=await browser.newPage({viewport:{width:1580,height:930}});
await p.context().setOffline(true);
const ev=(f,a)=>p.evaluate(f,a),click=id=>p.click("#"+id,{timeout:9000}),net=()=>ev(()=>routes.settings().items);
const errs=[];p.on("pageerror",e=>{errs.push(e.message);console.error(e.stack)});
await p.goto(new URL("../dist/Shanchuan-Atlas-v4.12.0.html#trunk",import.meta.url).href);
await p.waitForSelector("#rbStart",{timeout:85000});
await ev(()=>{$("autoSave").checked=false;clearTimeout(saveTimer);hint("")});
await click("rbExit");
const setup=()=>ev(()=>{routes.reset({items:[]});studio.places.items=[["松谷",316,257],["北岭",480,234]].map(([name,x,y])=>placeArt.make({kind:"city",name,x,y,size:13,autoHalo:true}));studio.places.visible=true;placeSheet.refresh();routes.refresh();});
const build=async(rail,apply=true)=>{
 await click("rbOpen");if(rail)await click("rbRail");
 await p.click("#rbPlaces summary");await p.waitForSelector("#rbCities button");
 for(const i of [0,1])await p.locator("#rbCities button").nth(i).click();
 await p.click("#rbPlaces summary");await click("rbStart");await p.waitForFunction(()=>$("rbBusy").hidden,null,{timeout:90000});
 assert(await p.isVisible("#rbResults"),await ev(()=>[$("rbNotice").textContent,$("hint").textContent].join(" ")));if(apply)await click("rbApply");
};

const info=()=>ev(()=>{
 const lines=routes.settings().items,rail=lines.find(o=>o.kind==="rail"),road=lines.find(o=>o.kind==="road"),shown=routes.shown(rail);
 const d=o=>routeArt.track(o).d;
 const path=xml=>new DOMParser().parseFromString(xml,"image/svg+xml").querySelector('[data-kind="rail"] path').getAttribute("d");
 const middle=(o,f)=>routeWorks.index(o).at(routeArt.track(o).length*f).pt;
 const r=canvas.getBoundingClientRect(),k=r.width/w,screen=([x,y])=>[r.x+k*x,r.y+k*y];
 const q=middle(shown,.34),p=middle(road,.34);
 const gaps=Array.from({length:9},(_,j)=>{
  const [x,y]=middle(shown,(j+1)/10);
  return routeOffset.project(road,{x,y},Infinity).d*k;
 });
 return {gaps,rail:rail.id,road:road.id,view:d(shown),base:d(rail),output:path(routes.svg()),
   fixed:shown===rail||routeArt.same(shown.points[0],rail.points[0])&&routeArt.same(shown.points.at(-1),rail.points.at(-1)),
   roadUnchanged:road===routes.shown(road),miles:lines.map(o=>routeArt.km(o)),railAt:screen(q),roadAt:screen(p),
   screen:document.querySelector('#rtLayer [data-kind="rail"] path').getAttribute("d")};
});
for(const first of [false,true]){
 await setup();await build(first);await build(!first,false);
 const before=await ev(()=>[...document.querySelectorAll('#rtHandles path')].some(o=>o.getAttribute("stroke")==="#b03850"));
 assert(before);await click("rbApply");
 const original=await net(),a=await info();
 assert(a.fixed&&a.roadUnchanged&&a.gaps.every(x=>x>8&&x<14),JSON.stringify(a.gaps));
 assert.equal(a.view,a.screen);assert.notEqual(a.output,a.base);
 await p.mouse.click(...a.roadAt);assert.equal(await ev(()=>routes.selectedId()),a.road);
 await p.mouse.click(...a.railAt);assert.equal(await ev(()=>routes.selectedId()),a.rail);
 await click("rtSeparate");const raw=await info();
 assert.equal(raw.output,raw.base);assert.equal(raw.view,raw.base);assert.deepEqual(a.miles,raw.miles);
 assert(raw.gaps.every(x=>x<4));
 assert.equal(await ev(async()=>(await packProject()).studio.routes.separate),false);
 await ev(()=>{const s=routes.settings();routes.reset(s);routes.refresh()});
 assert.equal(await p.isChecked("#rtSeparate"),false);
 await click("rtSeparate");assert.deepEqual(await net(),original);
 assert.equal((await info()).view,a.view);
 await p.mouse.dblclick(...a.railAt);const inserted=await net();
 assert.equal(inserted.find(o=>o.kind==="rail").points.length,original.find(o=>o.kind==="rail").points.length+1);
 assert.deepEqual(inserted.find(o=>o.kind==="road"),original.find(o=>o.kind==="road"));
 await click("rtUndo");assert.deepEqual(await net(),original);
}
const result=await ev(()=>{
 const A=routeArt,W=routeWorks,F=routeOffset;
 const make=(id,kind,points)=>({...A.fresh(kind,id),points,smooth:false});
 const line=[[316,257],[480,257]],rail=make(2,"rail",line),road=make(1,"road",line);
 const layout=(a,b,u=1,...extra)=>F.layout([a,b,...extra],u).get(b);
 const sample=(a,x)=>W.project(a,{x,y:257}).pt[1];
 const reverse=make(3,"rail",line.toReversed());
 const base=layout(road,rail),back=layout(road,reverse);
 const works=layout(road,{...rail,works:[{kind:"bridge",from:.25,to:.35},{kind:"tunnel",from:.7,to:.8}]});
 const structure=W.slice(works,works.works[0].from,works.works[0].to);
 const joint=make(4,"rail",[[316,257],[390,257],[480,257]]),branch=make(5,"rail",[[390,257],[390,310]]);
 const trunk=layout(road,joint,1,branch);
 const mid=F.layout([rail,road],1,true,[[397,257]]).get(rail);
 const hand=F.project(base,{x:387,y:sample(base,387)},1);
 const dryPoint=()=>{for(let x=350;x<450;x++){
   if(!townSnap.clear([x,257],studio.places.items[0]))continue;
   routes.reset({items:[road,rail]});routes.refresh();
   const o=routes.settings().items[1],visible=routes.shown(o),q=W.project(visible,{x,y:257}).pt;
   const pick=townSnap.find(studio.places.items[0],{x:q[0],y:q[1],k:w/canvas.getBoundingClientRect().width,inMap:true});
   return pick?.line===o&&pick.pt[1]===257&&q[1]!==257;
 }return false;};
 const snap=dryPoint();
 const off=make(6,"road",[[316,280],[480,280]]);
 const crossing=make(7,"road",[[390,138],[390,374]]);
 const shallow=make(8,"road",[[316,242],[480,272]]);
 const left=make(9,"road",[[316,257],[387,257]]);
 const partial=layout(left,rail);
 return {
   snap,order:sample(base,394)===sample(back,394),thin:Math.abs(sample(layout(road,rail,.5),390)-257),
   thick:Math.abs(sample(layout({...road,grade:"express",width:4.6},{...rail,grade:"fast",width:3.8}),390)-257),
   narrow:Math.abs(sample(base,390)-257),single:!F.layout([rail],1).size,
   none:[crossing,shallow,off,{...road,on:false},{...road,kind:"sea"},{...road,kind:"rail"}].every(o=>!layout(o,rail)),
   stop:sample(mid,397)===257&&sample(mid,350)!==257&&A.same(trunk.nodes[1],[390,257]),
   bridge:Math.abs(structure.start.pt[0]-357)<.005&&Math.abs(structure.start.pt[1]-sample(works,357))<.005,
   partial:Math.abs(sample(partial,345)-257)>5&&sample(partial,438)===257,
   real:A.same(hand.pt,[387,257])&&Math.abs(hand.pos-71/164)<.0001
 };
});
assert(result.thick>result.narrow&&result.narrow>result.thin&&Object.values(result).every(Boolean),JSON.stringify(result));
assert.deepEqual(errs,[]);
console.log("Displacement, selection, insert/undo, exports, gradients, structures and junctions OK");
}finally{await browser.close();}
