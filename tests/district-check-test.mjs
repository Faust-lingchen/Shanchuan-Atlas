// The inspector must never change ownership or commit an unconfirmed position.
import {clickExport} from "./helpers/exports.mjs";
import {chromium} from "playwright";
import {readFile} from "node:fs/promises";
import assert from 'node:assert/strict';
const b=await chromium.launch({channel:"chrome",headless:true});
try{
 const p=await b.newPage({viewport:{width:1600,height:960},acceptDownloads:true});
 const ev=(f,a)=>p.evaluate(f,a),click=s=>p.click(s,{timeout:6000}),press=k=>p.keyboard.press(k);
 const errors=[];p.on('pageerror',e=>{errors.push(e.message);console.error(e.stack)});
 const ready=()=>p.waitForFunction(()=>!!model&&!dirtyMap&&!worker,null,{timeout:95000});
 const scan=()=>p.waitForFunction(()=>/^\d/.test($("dcCount").textContent));
 const panel=async()=>{
   if(await ev(()=>pane!=="districts"||$("propertyPanel").inert))await click("[data-pane=districts]");
   await click("[data-dview=letter]");await click("#dcPanel summary");await scan();
 };
 await p.context().setOffline(true);
 await p.goto(new URL('../dist/Shanchuan-Atlas-v4.10.0.html#districts',import.meta.url).href);
 await p.waitForSelector("#daPresets button",{timeout:90000});
 await ev(()=>{$("autoSave").checked=false;clearTimeout(saveTimer);hint("");});
 const counts=()=>ev(()=>[...$("dcFilters").querySelectorAll("b")].map(b=>Number(b.textContent)));
 const position=()=>ev(()=>[zoom,left,topY]);
 const items=()=>ev(()=>districts.settings().items);
 const preview=()=>p.isVisible("#daCheckOverlay #dc-preview");
 const run=async()=>{await panel();await scan();};
 await run();assert.deepEqual(await counts(),[0,0,0,0]);
 await click("#dcPanel summary");
 const doc=await ev(()=>packProject()),ds=doc.studio.districts;
 const obj=id=>ds.items.find(o=>o.id===id);
 const cap=(x,y,more={})=>({x,y,size:24,gap:8,bend:0,angle:0,locked:false,...more});
 ds.style.bilingual=true;
 obj(3).alias="Cape Federation";
 obj(3).captions=[cap(694,263,{bend:9}),cap(5,220)];
 obj(7).captions=[cap(700,268,{size:17,locked:true})];
 obj(26).name="北湾".repeat(20);
 await ev(d=>{model=null;return openDocument(d,"proof.json")},doc);await ready();
 await run();
 const initial=await items(),start=await position();
 assert.deepEqual(await counts(),[3,1,1,1]);
 await click("[data-check=missing]");await click("#dcNext");
 assert.equal(await p.inputValue("#dlTarget"),"26");
 await click("[data-check=outside]");await click("#dcNext");
 assert.equal(await p.getAttribute('[data-copy-index="1"]',"aria-pressed"),"true");
 await click("[data-check=overlap]");await click('[data-label-key="da-type-7-0"]');
 assert.equal(await p.isVisible("#dcSuggest"),false);
 await click('[data-label-key="da-type-3-0"]');assert.notDeepEqual(await position(),start);
 await click("#dcSuggest");assert(await preview());
 assert.equal(await p.isVisible("#da-type-3-0"),false);
 assert.deepEqual(await items(),initial);
 const [dl]=await Promise.all([p.waitForEvent("download"),clickExport(p,'[data-file="daSVG"]')]);
 const xml=await readFile(await dl.path(),"utf8");
 assert(!/dc-origin|dc-preview|daCheckOverlay|dc-previewing/.test(xml));
 assert(xml.includes('id="da-type-3-0"')&&xml.includes("Cape Federation"));
 await press("Escape");assert(!await preview());
 assert(await p.isVisible("#da-type-3-0"));
 await click("#dcSuggest");await click("#dcCancel");assert(!await preview());
 await click("#dcSuggest");await click("#dcApply");await scan();
 assert.deepEqual(await counts(),[2,0,1,1]);
 const after=await items(),first=initial.find(o=>o.id===3),result=after.find(o=>o.id===3);
 // A moved label changes this style only. Keep both original copies for other maps.
 assert.deepEqual(result.captions,first.captions);
 const moved=result.captionLayouts.atlas;
 assert.notDeepEqual(moved[0],first.captions[0]);
 const {x,y}=moved[0];
 assert.deepEqual(moved[0],{...first.captions[0],x,y});
 assert.deepEqual(first.captions[1],moved[1]);
 assert.deepEqual(after.filter(o=>o.id!==3),initial.filter(o=>o.id!==3));
 assert.equal(await ev(()=>districts.settings().code),ds.code);
 await click("#dcRestore");assert.deepEqual(await position(),start);
 await press("Control+z");await scan();assert.deepEqual(await items(),initial);
 assert.deepEqual(await counts(),[3,1,1,1]);
 await press("Control+y");await scan();assert.deepEqual(await items(),after);
 await click("#dcScan");await scan();assert.deepEqual(await counts(),[2,0,1,1]);
 await click("[data-dview=style]");await click('[data-layer="provinceText"]');
 await run();assert.deepEqual(await counts(),[1,0,1,0]);
 await click("#dcNext");await click("#dcSuggest");
 assert.match(await p.textContent("#dcInfo"),/附近未找到/);
 await click("[data-dview=edit]");
 assert(!await p.isVisible("#daCheckOverlay"));
 // Parallel diagonal names have overlapping screen bounds and disjoint glyphs.
 const geometry=await ev(()=>{
   const s=districtLayers.resolve(districts.settings().style,1,0),T=districtType;
   const box=document.createElement("div");
   box.style.cssText="position:fixed;inset:0;visibility:hidden";document.body.append(box);
   const pair=(a,b)=>{
     const names=[a,b].map(([name,x,y,angle,alias="",size=22],i)=>({id:80+i,parent:0,name,alias,
       captions:[{x,y,angle,size,bend:0,locked:false,gap:0}]}));
     const shape={centres:new Map(names.map(o=>[o.id,{x:1,y:1,r:2}]))};
     const art=T.layout(names,s,shape);box.innerHTML=districtArt.svg(art.labels);
     const {placed,checks}=districtCheckGeometry.inspect(art,s,names);
     return [placed.every(v=>v.glyphs.length>0),T.overlap(placed[0].box,placed[1].box),checks.length];
   };
   const result=[
     pair(["LONG PARALLEL NAME",500,300,45],["LONG PARALLEL NAME",500,356,45]),
     pair(["LONG PARALLEL NAME",500,300,45],["LONG PARALLEL NAME",500,303,45]),
     pair(["I",500,300,0,"Coastal Federation"],["O",540,314,0,"",12]),
     pair(["I",500,300,0],["O",540,314,0,"",12])
   ];
   box.remove();return result;
 });
 assert.deepEqual(geometry,[[true,true,0],[true,true,1],[true,true,1],[true,false,0]]);
 // Dense stacks have a bounded list. Outside and missing names remain reportable.
 assert.deepEqual(await ev(()=>{
   const s=districtLayers.resolve(districts.settings().style,1,0),T=districtType;
   const o={id:101,parent:0,name:"Stack",alias:""};
   const m=T.measure(o,{x:400,y:330,size:20,angle:0,bend:0,gap:0},s);
   const marks=Array.from({length:35},(_,i)=>({...m,index:i,key:"stack-"+i}));
   const result=districtCheckGeometry.inspect({marks},s,[o]);
   return [result.checks.length,result.clipped,new Set(result.checks.map(q=>q.key)).size];
 }),[512,true,512]);
 assert.deepEqual(errors,[]);
}finally{await b.close();}
