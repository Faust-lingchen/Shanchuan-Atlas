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
  await p.goto(new URL('../dist/Shanchuan-Atlas-v4.11.0.html#transport',import.meta.url).href);
  await ready();
  await ev(()=>{$("autoSave").checked=false;clearTimeout(saveTimer);});

  const network=()=>ev(()=>routes.settings().items);
 const tool=key=>click('[data-segment="'+key+'"]');
 const route=async(i=0)=>(await network())[i];
 const stroke=async arr=>{await p.mouse.move(...await screen(arr[0]));await p.mouse.down();for(const xy of arr.slice(1))await p.mouse.move(...await screen(xy),{steps:6});await p.mouse.up();};
 const home=await route();
 const pick=key=>click('[data-section="'+key+'"]');
 const xy=v=>ev(v=>{const i=routeWorks.index(routes.settings().items[0]);return i.at(i.offsetAt(v)).pt},v);
 const undo=()=>press("Control+z"),redo=()=>press("Control+y");
 const old=await network();
 const works=async()=>(await route()).works;
 const xml=async buf=>ev(src=>{const d=new DOMParser().parseFromString(src,"image/svg+xml");
   return [!!d.querySelector("parsererror,script"),[...d.querySelectorAll("[data-route-ref]")].map(s=>s.getAttribute("data-route-ref")),d.querySelectorAll("[data-structure]").length]},buf.toString());
 assert.deepEqual(await ev(()=>[...document.querySelectorAll('#rtLayer [data-route-ref]')].map(s=>s.textContent)),['G12','R7','F3','S6']);
 const checked=await ev(()=>{
   const A=routeArt,S=routeSegments,W=routeWorks,F=routeStyle;
   const check=(x,y)=>{if(JSON.stringify(x)!==JSON.stringify(y))throw Error(JSON.stringify({x,y}));};
   const t={...A.fresh('road',8),grade:"trunk",ref:"T18",points:[[50,60],[127,91],[171,172],[270,111],[344,136],[429,92]],
     works:[{kind:'tunnel',from:.3,to:1.8},{kind:'bridge',from:2.1,to:3.75}]};
   const d=o=>A.track(o).d,c=()=>structuredClone(t);
   const offsets=W.index(t);
   for(const v of [0,.2,1,1.34,3.41,4.998,5]){
     const p=offsets.at(offsets.offsetAt(v)).pt,hit=W.project(t,{x:p[0],y:p[1]});
     if(Math.abs(v-hit.pos)>.0001)throw Error('bad pick at '+v);
   }
   for(const smooth of [false,true])for(let j=1;j<t.points.length-1;j++){
     const r={...c(),smooth};
     const [a,b]=S.split(r,j,12);
     check(a.ref,r.ref);check(b.ref,r.ref);
     for(const [left,right] of [[a,b],[b,a]]){
       const combined=S.join(left,S.joins(left,[right])[0]);
       check(combined.works,t.works);check(d(combined),d(r));
     }
   }
   const line={...c(),points:[[0,0],[100,0],[200,0],[300,0]],works:[{kind:'bridge',from:.4,to:1.6}]};
   const inserted=S.insert(line,1,[50,0]);
   check(inserted.works,[{kind:'bridge',from:.8,to:2.6}]);
   check(S.remove(inserted,new Set([1])).works,line.works);
   check(S.remove(line,new Set([0])).works,[{kind:'bridge',from:0,to:.6}]);
   check(S.remove(line,new Set([2,3])).works,[{kind:'bridge',from:.4,to:1}]);
   const extension=S.splice(t,0,null,[t.points[0],[30,50],[20,30]]);
   check(extension.works,[{kind:'tunnel',from:2.3,to:3.8},{kind:'bridge',from:4.1,to:5.75}]);
   const change=S.splice(t,3,1,[t.points[3],[208,132],[166,164],t.points[1]]);
   check(change.works,[{kind:'tunnel',from:.3,to:1},{kind:'bridge',from:4,to:4.75}]);
   const right={...c(),points:[[600,120],[550,95],t.points.at(-1)],works:[{kind:'bridge',from:.15,to:1.5}],id:19};
   const combined=S.join(t,S.joins(t,[right])[0]);check(combined.works.at(-1),{kind:'bridge',from:5.5,to:6.85});
   const front={...right,points:[t.points[0],[36,87],[31,70]]};
   const pre=S.join(t,S.joins(t,[front])[0]);check(pre.works[0],{kind:'bridge',from:.5,to:1.85});
   check(pre.works.slice(1),extension.works);
   const piece=W.paint(t.works,.5,2.5,'bridge');
   check(piece,[{kind:'tunnel',from:.3,to:.5},{kind:'bridge',from:.5,to:3.75}]);
   check(W.paint(piece,1,2,'plain'),[{kind:'tunnel',from:.3,to:.5},{kind:'bridge',from:.5,to:1},{kind:'bridge',from:2,to:3.75}]);
   const bad=A.read({items:[{...c(),grade:'__proto__',refPos:500,works:[null,{kind:'toString',from:1,to:2},
       {kind:'tunnel',from:0,to:99},{kind:'bridge',from:NaN,to:1},{kind:'tunnel',from:.3,to:1}]}]}).items[0];
   check([bad.grade,bad.refPos,bad.works],['road',0,[{kind:'tunnel',from:.3,to:1}]]);
   const legacy=c();for(const key of ['grade','ref','refPos','badge','works'])delete legacy[key];
   const restore=A.read({items:[legacy]}).items[0];check([restore.grade,restore.ref,restore.color,restore.width,restore.works],['road','',legacy.color,legacy.width,[]]);
   for(const [kind,grades] of Object.entries(F.grades))for(const [grade,[name,color,width]] of Object.entries(grades)){
     const o={...c(),kind,grade,width,color,works:kind==='sea'?[]:t.works};
     const svg=A.markup([o]);if(/NaN|undefined|Infinity/.test(svg))throw Error(name);
     if(!svg.includes('data-grade="'+grade+'"'))throw Error(grade);
   }
   // A clipped cubic must still trace the original curve within flattening tolerance.
   for(const [from,to] of [[.61,3.3],[.1,.78],[1,2],[0,5],[3.9999,4.0001]]){
     const path=document.createElementNS("http://www.w3.org/2000/svg","path");
     path.setAttribute("d",W.slice(t,from,to).d);
     const a=offsets.offsetAt(from),b=offsets.offsetAt(to);
     if(Math.abs(path.getTotalLength()-(b-a))>.1)throw Error('wrong length');
     for(const z of [0,.2,.6,1]){
       const q=path.getPointAtLength(path.getTotalLength()*z),pt=offsets.at(a+(b-a)*z).pt;
       if(Math.hypot(q.x-pt[0],q.y-pt[1])>.07)throw Error('curve mismatch');
     }
   }
   return true;
 });
 assert(checked);
 await p.selectOption('#rtGrade','local');assert.equal((await route()).grade,"local");assert.equal((await route()).width,1.6);
 assert.equal(await p.locator('#rtLayer [data-route="1"] path[stroke-dasharray]').count(),2);
 await undo();assert.deepEqual(await network(),old);
 const code='北&A"25<';
 await p.fill('#rtRef',code);await press('Enter');assert.equal((await route()).ref,code);
 await click('#rtBadge');assert.equal(await p.locator('#rtLayer [data-route-ref]').count(),3);
 await click('#rtBadge');assert.equal(await p.locator('#rtLayer [data-route-ref]').count(),4);
 await p.locator('#rtBadgePos').focus();await press("Home");await press('ArrowRight');
 assert.equal((await route()).refPos,1);await press('End');assert.equal((await route()).refPos,99);
 await press('Home');assert.equal((await route()).refPos,0);
 await p.fill('#rtQuery','北&A');assert.equal(await p.locator('#rtList button').count(),1);await p.fill('#rtQuery','');
 await pick('bridge');await point(await xy(10.2));await point(await xy(11.25));
 assert(await p.isVisible('#rtApply'));assert.deepEqual(await works(),home.works);await press('Escape');
 assert.deepEqual(await works(),home.works);
 await pick('bridge');await point(await xy(10.2));await point(await xy(11.25));await press('Enter');
 const plus=await works();assert.equal(plus.length,3);assert.equal(plus.at(-1).kind,'bridge');
 await undo();assert.deepEqual(await works(),home.works);await redo();assert.deepEqual(await works(),plus);
 await pick('tunnel');await drag(await xy(11.1),await xy(10.45));await click('#rtApply');
 assert.equal((await works()).length,5);
 await pick('plain');await drag(await xy(11.5),await xy(10.01));await press("Enter");assert.deepEqual(await works(),home.works);
 await click('#rtWorkCount');await click('#rtWorkList>div:first-child button:last-child');
 assert.equal((await works()).length,1);await undo();assert.deepEqual(await works(),home.works);
 await p.selectOption('#rtType','sea');assert(await p.isVisible('#keyPopup'));await press('Escape');
 assert.equal((await route()).kind,'road');assert.deepEqual(await works(),home.works);
 await tool('redraw');await stroke([home.points[2],[260,410],home.points[5]]);
 assert.match(await p.innerText('#rtCompare'),/清除重绘段内的桥隧/);
 await press('Enter');assert.equal((await works()).length,1);await undo();
 await tool('split');await point(home.points[6]);assert.equal((await route(1)).ref,code);
 assert.equal((await works()).length,1);await tool('join');await p.selectOption('#rtJoinChoice','0');await press('Enter');
 assert.deepEqual(await works(),home.works);assert.equal((await route()).ref,code);
 await click('[data-route-id="3"]');assert(await p.isHidden('#rtSections'));await p.selectOption('#rtGrade','ferry');
 await click('[data-route-id="2"]');assert(await p.isVisible('#rtSections'));await p.selectOption('#rtGrade','rail');
 await click('[data-route-id="1"]');
 const svg=await xml(await grab('[data-file=rtSVG]')),sheet=await xml(await grab('[data-file=rtSheet]'));
 assert.deepEqual(svg,[false,[code,"R7","F3","S6"],3]);assert.deepEqual(sheet,svg);
 const png=await grab('[data-file=view]');assert.equal(png.subarray(1,4).toString(),'PNG');
 const final=await network(),doc=await grab('[data-file=project]');
 assert.deepEqual(JSON.parse(doc.toString()).studio.routes.items,final);
 await p.reload();await ready();await p.setInputFiles("#file",{name:'style.json',mimeType:'application/json',buffer:doc});
 await p.waitForFunction(c=>!!model&&!worker&&routes.settings().items[0]?.ref===c,code);
 assert.deepEqual(await network(),final);
 await click('[data-pane="routes"]');await click('[data-route-id="1"]');
 await p.setViewportSize({width:320,height:568});await p.waitForTimeout(300);
 if(await p.isHidden('#rsPanel'))await click('#rtSurvey');
 assert(await p.isVisible('#rsExpand'));
 assert(await ev(()=>stage.clientHeight>135&&$('panelScroll').scrollWidth<=$('panelScroll').clientWidth));
 await click('#rsExpand');assert(await p.isVisible('#rsPlot'));
 await click('#rsExpand');assert(await p.isHidden('#rsPlot'));
 assert.deepEqual(errors,[]);
}finally{await b.close();}

