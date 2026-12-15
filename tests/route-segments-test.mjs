import {clickExport} from "./helpers/exports.mjs";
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
  await p.goto(new URL('../dist/Shanchuan-Atlas-v4.10.0.html#transport',import.meta.url).href);
  await ready();
  await ev(()=>{$("autoSave").checked=false;clearTimeout(saveTimer);});

  const network=()=>ev(()=>routes.settings().items);
 const tool=key=>click('[data-segment="'+key+'"]');
 const route=async(i=0)=>(await network())[i];
 const stroke=async arr=>{await p.mouse.move(...await screen(arr[0]));await p.mouse.down();for(const xy of arr.slice(1))await p.mouse.move(...await screen(xy),{steps:6});await p.mouse.up();};
 const home=await route();
 const initial=await network(),pts=home.points;
 const undo=()=>press("Control+z"),redo=()=>press("Control+y");
 const data=()=>ev(()=>routeArt.track(routes.settings().items[0]).d);
 const path0=await data();
 const spans=d=>d.split(/(?=[CL])/);
 const shown=()=>ev(()=>$("rtLayer").querySelector('[data-route="1"] path').getAttribute('d'));
 const checkHistory=async saved=>{
   await undo();assert.deepEqual(await network(),initial);await redo();
   assert.deepEqual(await network(),saved);await undo();assert.deepEqual(await network(),initial);
 };
 // The geometry tests include first/last spans, a sharp corner, loop,
 // reverse orientation and preservation of exterior control points.
 await ev(()=>{
   const S=routeSegments,A=routeArt;
   const make=(id,points)=>({...A.fresh('road',id),points});
   const eq=(a,b)=>{if(JSON.stringify(a)!==JSON.stringify(b))throw Error(JSON.stringify([a,b]));};
   const d=o=>A.track(o).d;
   const parts=o=>d(o).split(/(?=[CL])/).slice(1);
   const pts=[[30,15],[46,40],[75,42],[88,74],[120,85],[170,62]];
   for(const smooth of [true,false])for(const corners of [[],[1,3]]){
     const o={...make(1,pts),smooth,corners};
     for(let a=1;a<pts.length-1;a++){
       const [x,y]=S.split(o,a,2);
       eq([...parts(x),...parts(y)],parts(o));
       eq(d(S.join(x,S.joins(x,[y])[0])),d(o));
       eq(d(S.join(y,S.joins(y,[x])[0])),d(o));
       eq(A.read({items:[x,y]}).items,[x,y]);
     }
     for(let a=0;a<pts.length;a++)for(let b=a+1;b<pts.length;b++){
       const st=[pts[a],[50,12],[95,25],pts[b]],v=S.splice(o,a,b,st);
       eq(S.splice(o,b,a,[...st].reverse()),v);
       eq(parts(v).slice(0,a),parts(o).slice(0,a));
       eq(parts(v).slice(a+3),parts(o).slice(b));
       eq(A.read({items:[v]}).items,[v]);
     }
   }
   for(const start of [false,true])for(const reverse of [false,true]){
     const a=make(1,pts.slice(1,4)),other=start?pts.slice(0,2):pts.slice(3);
     const b=make(2,reverse?[...other].reverse():other),r=S.join(a,S.joins(a,[b])[0]);
     eq(r.points,start?pts.slice(0,4):pts.slice(1));eq(r.id,1);
   }
   const o=make(1,pts);
   eq(S.joins(o,[{...make(2,pts),kind:"rail"},{...make(3,pts),on:false}]),[]);
   eq(A.read({items:[{...o,guides:[[0,[1,2],[-2,3]],[1,["x",NaN],null],[12,[5,2],[3,4]]]}]}).items[0],o);
 });
 await tool("redraw");
 await stroke([pts[3],[285,367],[281,310]]);
 assert.equal(await p.isVisible('#rtApply'),false);
 assert.deepEqual(await network(),initial);
 const loop=[pts[3],[274,400],[260,332],[278,294],[360,280],pts[7]];
 await stroke(loop);
 assert(await p.isVisible("#rtApply"));
 const preview=await shown();
 assert.notEqual(preview,path0);
 assert.deepEqual(await network(),initial);
 assert.equal(await data(),path0);
 assert.match(await p.innerText('#rtCompare'),/跨河.*最大地表坡度/);
 await click('#save');
 for(const key of ['project','view','rtSVG','rsCSV'])assert(await p.isDisabled('[data-file="'+key+'"]'));
 assert(await p.isEnabled('[data-file=height]'));await press("Escape");
 assert(await p.isVisible("#rtApply"));
 await click('[data-density="fine"]');assert.notEqual(await shown(),path0);
 await click('[data-density="normal"]');assert.equal(await shown(),preview);
 await press('Escape');assert.deepEqual(await network(),initial);assert.equal(await shown(),path0);
 await tool("redraw");await stroke([...loop].reverse());await press("Enter");
 const revised=await network(),path1=await data();
 assert.notEqual(path1,path0);
 assert.deepEqual(spans(path1).slice(0,4),spans(path0).slice(0,4));
 assert.deepEqual(spans(path1).slice(-7),spans(path0).slice(-7));
 assert.deepEqual(revised.slice(1),initial.slice(1));assert.equal(revised[0].name,home.name);
 assert.deepEqual(revised[0].points.slice(0,4),pts.slice(0,4));assert.deepEqual(revised[0].points.slice(-8),pts.slice(-8));
 await checkHistory(revised);
 await tool("redraw");await stroke([pts[7],[421,305],[460,300],pts[9]]);
 assert.match(await p.innerText("#rtCompare"),/断开原有路口/);await click("#rtDiscard");
 for(const start of [false,true]){
   await tool("extend");
   await stroke(start?[pts[0],[205,500],[168,456],[112,445]]:[pts.at(-1),[790,226],[821,233],[869,270]]);
   assert(await p.isVisible("#rtApply"));assert.deepEqual(await network(),initial);await click("#rtApply");
   const longer=await network(),d=await data();
   assert.equal(longer.length,initial.length);assert.equal(longer[0].id,home.id);
   assert(longer[0].points.length>pts.length);
   if(start)assert.deepEqual(spans(d).slice(1-pts.length),spans(path0).slice(1));
   else assert.deepEqual(spans(d).slice(0,pts.length),spans(path0));
   await checkHistory(longer);
 }
 await tool('split');await point(pts[6]);
 const parts=await network();assert.equal(parts.length,5);assert.equal(parts[1].id,5);
 assert.deepEqual(parts[0].points.at(-1),parts[1].points[0]);
 await tool('join');await p.selectOption('#rtJoinChoice','0');
 assert.deepEqual(await network(),parts);await click("#rtDone");
 assert.equal(await data(),path0);assert.equal((await network()).length,4);
 await undo();assert.deepEqual(await network(),parts);await undo();assert.deepEqual(await network(),initial);
 await tool('join');assert(await p.isHidden('#rtJoinChoice'));await press('Escape');
 await tool('box');await drag([306,358],[358,451]);
 assert.match(await p.innerText('#rtHint'),/已选 3 个/);
 await drag(pts[4],[346,420]);
 const shift=await route();
 for(const [i,pt] of pts.entries())if(i<3||i>5)assert.deepEqual(shift.points[i],pt);
 else assert(Math.abs(shift.points[i][0]-pt[0]-24)<2&&Math.abs(shift.points[i][1]-pt[1]-20)<2);
 await undo();assert.deepEqual(await network(),initial);
 await p.keyboard.down("Shift");await point(pts[3]);await point(pts[5]);await p.keyboard.up("Shift");
 await click("#rtCorner");assert.deepEqual((await route()).corners,[3,5]);
 await press('Delete');assert.deepEqual((await route()).points,pts.filter((_,i)=>i!==3&&i!==5));
 await undo();await undo();assert.deepEqual(await network(),initial);
 await tool("box");await point(pts[4]);await p.keyboard.down("Shift");await point(pts[4]);await p.keyboard.up("Shift");
 await press("Delete");assert.deepEqual(await network(),initial);await press("Escape");
 await tool("box");await drag([400,230],[493,267]);await drag(pts[8],[429,271]);
 const linked=await network();assert.deepEqual(linked[0].points[8],linked[3].points[0]);
 assert.notDeepEqual(linked[3].points[0],initial[3].points[0]);await undo();
 await tool("box");await drag([400,230],[493,267]);await p.keyboard.down("Alt");await drag(pts[8],[429,271]);await p.keyboard.up("Alt");
 const detached=await network();assert.deepEqual(detached[3],initial[3]);assert.notDeepEqual(detached[0],home);await undo();
 await tool('redraw');await stroke(loop);await press("Enter");
 const final=await network(),d=await data();
 const svg=(await grab('[data-file=rtSVG]')).toString();
 assert(svg.includes('d="'+d+'"'));assert(!svg.includes('rtHandles'));
 const json=await grab('[data-file=project]');
 assert.deepEqual(JSON.parse(json.toString()).studio.routes.items,final);
 await p.reload();await ready();await p.setInputFiles("#file",{name:"segments.json",mimeType:"application/json",buffer:json});
 await p.waitForFunction(()=>!!model&&!worker&&routes.settings().items[0]?.guides?.length>0);
 assert.deepEqual(await network(),final);assert.equal(await data(),d);
 assert.deepEqual(errors,[]);
}finally{await b.close();}

