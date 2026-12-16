import {clickExport,openExports} from "./helpers/exports.mjs";
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const b=await chromium.launch({channel:"chrome",headless:true});
const p=await b.newPage({viewport:{width:1520,height:960}});
const errors=[];p.on("pageerror",e=>{errors.push(e.message);console.log(e.message.slice(0,160))});
const ev=(fn,arg)=>p.evaluate(fn,arg), click=s=>p.click(s), pane=k=>click('[data-pane="'+k+'"]');
const saveAs=async(s,file)=>{
 const [d]=await Promise.all([p.waitForEvent("download"),clickExport(p,s)]);
 await d.saveAs(file);assert(fs.statSync(file).size>100);
};
const wait=()=>p.waitForFunction(()=>model&&!worker&&!dirtyMap);
try {
 await p.goto(new URL("../dist/Shanchuan-Atlas-v4.11.0.html",import.meta.url).href);await wait();
 await click('[data-tab="relief"]');await pane("survey");
 const [ox,oy,k]=await ev(()=>{let rect=canvas.getBoundingClientRect();return [rect.x,rect.y,rect.width/w]});
 const point=(x,y)=>[ox+(x+.5)*k,oy+(y+.5)*k];
 const touch=(x,y)=>p.mouse.click(...point(x,y)),drag=async(a,b,c,d)=>{
  await p.mouse.move(...point(a,b));await p.mouse.down();await p.mouse.move(...point(c,d),{steps:5});await p.mouse.up();
 };
 await click("#trace");await touch(73,245);await touch(312,238);await touch(542,336);await touch(759,360);await touch(1012,366);await touch(1231,245);await touch(1415,310);
 console.log("survey profile",await ev(()=>[$("traceInfo").textContent,profile]));
 await saveAs("[data-file=chartExport]","Demo-Profile-4.2.svg");await saveAs("[data-file=profileCSV]","Demo-Profile-4.0.csv");
 await saveAs("[data-file=project]","Demo-4.2.json");
 await click("#catchments");await p.waitForFunction(()=>basin&&tab==="basin");
 await saveAs("[data-file=catchPNG]","Demo-Basins-4.2.png");await saveAs("[data-file=catchCSV]","Demo-Basins-4.0.csv");
 console.log("catchments",await ev(()=>[$("waterInfo").textContent,basin.entries.length,basin.entries.slice(0,3)]));
 await click("#backView");await pane("sculpt");
 const x=355,y=280;
 const z=()=>ev(()=>model.meters[280*w+355]);
 const start=await z();
 await click('[data-edit="pick"]');await touch(x,y);assert.equal(await ev(()=>+$("targetZ").value),Math.round(start));
 await p.fill("#targetZ","7500");
 await ev(()=>{$("gain").value="100";});
 await touch(x,y);assert.equal(await z(),7500);
 for(const mode of ["soft","erode","ridge","valley","rough","lower"]){
  await click('[data-edit="'+mode+'"]');await drag(x-13,y-12,x+15,y+14);
  assert(await ev(()=>model.meters.every(v=>v>=0&&v<=9000)));
  await click('#sculpt [data-act="undo"]');assert.equal(await z(),7500);
 }
 await click('[data-edit="lock"]');await touch(x,y);assert(await ev(()=>!!locks[280*w+355]));
 await click('[data-edit="unlock"]');await touch(x,y);assert(await ev(()=>!locks[280*w+355]));
 await click('#sculpt [data-act="undo"]');assert(await ev(()=>!!locks[280*w+355]));
 await pane("setup");await p.selectOption("#mode","luma");await click('#keyPopup [value="no"]');
 assert.equal(await z(),7500);await click("#dice");await click("#run");await click('#keyPopup [value="yes"]');await wait();
 assert.equal(await z(),7500);console.log("brush types and locks after full rerun OK");
 await pane("channels");await click('[data-river="draw"]');await touch(335,235);await touch(375,252);await touch(405,233);await click("#finishRiver");
 const rid=await ev(()=>activeId);
 assert(await ev(()=>currentChannel()?.manual));assert.equal(await ev(()=>currentChannel().path.length),3);
 await drag(375,252,378,260);assert.deepEqual(await ev(id=>model.rivers.find(r=>r.id===id).path[1],rid),[378,260]);
 await click('[data-river="add"]');await touch(357,248);
 assert.equal(await ev(id=>model.rivers.find(r=>r.id===id).path.length,rid),4);
 await click('[data-river="cut"]');await touch(357,248);
 assert.equal(await ev(id=>model.rivers.find(r=>r.id===id).path.length,rid),3);
 console.log("draw, drag, insert and delete river nodes OK");
 await pane("organize");await p.waitForFunction(()=>!writing);
 const versions=await ev(async()=>{await keepVersion(false);for(let i=0;i<6;i++)await keepVersion(true);const all=await storeGet("info");return [all.filter(t=>t.auto).length,all.filter(t=>!t.auto).length]});
 assert.deepEqual(versions,[5,1]);assert.deepEqual(errors,[]);console.log("kept 5 auto and 1 manual snapshots");
}finally{await b.close()}