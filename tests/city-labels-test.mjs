import {chromium} from "playwright";
import assert from 'node:assert/strict';
const browser=await chromium.launch({channel:"chrome",headless:true});
try{
 for(const lang of ["",".en"]){
 const p=await browser.newPage({viewport:{width:1710,height:950}});
 await p.context().setOffline(true);const errors=[];p.on("pageerror",err=>errors.push(err.stack));
 const ev=(f,a)=>p.evaluate(f,a);
 await p.goto(new URL("../dist/Shanchuan-Atlas-v4.12.0"+lang+".html#districts",import.meta.url).href);
 await p.waitForSelector("#daPresets button",{timeout:90000});
 await ev(()=>{
   $("autoSave").checked=false;clearTimeout(saveTimer);hint("");$("daLayerExample").click();
   zoom=1.93;applyZoom();
   const middle=districts.boxes().filter(b=>b.cx>350&&b.cx<w-350&&b.cy>160&&b.cy<h-160).sort((a,b)=>b.rx-a.rx)[0]||{cx:w/2,cy:h/2};
   const {cx,cy}=middle;
   const k=canvas.getBoundingClientRect().width/w;
   left=(w/2-cx)*k;topY=(h/2-cy)*k;applyZoom();
   const cities=Array.from({length:54},(_,i)=>{
     const x=cx+Math.round((i%9-4)*35+Math.sin(i*9)*8),y=cy+Math.round((Math.floor(i/9)-2.5)*18+Math.cos(i*3)*9);
     return placeArt.make({x,y,name:i===6?"科罗纳港":"城市 "+String(i+1).padStart(2,"0"),alias:i===6?"Korona":"",size:9,
       kind:i===6?"capital":"city",siteRole:i===6?"capital":"city",width:2.5});
   });
   studio.places.items=cities;
   routes.reset({items:[{...routeArt.fresh("rail",1),ref:"C1",points:[[cx-96,cy-90],[cx+22,cy-10],[cx+36,cy+20],[cx+68,cy+90]]}]});
   routes.refresh();placeSheet.refresh();
   window.baseXY={cx,cy};window.orig=JSON.stringify(cities);
 });
 const measure=()=>ev(()=>{
   const b=$("rtHubs").hidden?"#place-settlement":"#rtHubs";
   const rect=(s)=>Array.from(document.querySelectorAll(s)).map(el=>el.getBoundingClientRect());
   const text=rect(b+" text"),pins=rect(b+" circle,"+b+" [data-symbol] path"),badges=rect("#rtLayer [data-route-ref] rect");
   const areas=$("rtHubs").hidden?rect("#district-labels text"):[];
   const hit=(a,b)=>Math.min(a.right,b.right)-Math.max(a.left,b.left)>.01&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>.01;
   const collisions=other=>text.reduce((s,b,i)=>s+other.filter((a,j)=>(other!==text||j<i)&&hit(b,a)).length,0);
   const el=document.querySelector(b+" text");
   return {mode:b,badges:badges.length,total:text.length,pins:pins.length,text:collisions(text),point:collisions(pins),badge:collisions(badges),district:collisions(areas),
     size:Number(el.getAttribute("font-size"))*el.getScreenCTM().a};
 });
 for(const name of ["normal","compact"]){
   if(name==="compact")await ev(()=>{switchPane("routes");zoom=4;left=topY=0;applyZoom();const {cx,cy}=window.baseXY;const k=canvas.getBoundingClientRect().width/w;left=(w/2-cx)*k;topY=(h/2-cy)*k;applyZoom();});
   await ev(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);});
   const m=await measure();
   console.log(lang||"zh",name,m);
   assert.equal(m.mode,name==="normal"?"#place-settlement":"#rtHubs");
   assert.equal(m.pins,54);
   assert.equal(m.badges,1);
   assert.ok(m.total>=30&&m.total<=(name==="normal"?55:54));
   assert.ok(Math.abs(m.size-9)<.02);
   assert.deepEqual([m.text,m.point,m.badge,m.district],[0,0,0,0]);
   assert.ok(await ev(()=>JSON.stringify(studio.places.items)===window.orig));
   if(name==="normal"){
     const testExport=await ev(()=>{
       const doc=new DOMParser().parseFromString('<svg xmlns="http://www.w3.org/2000/svg">'+placeSheet.markup()+'</svg>',"image/svg+xml");
       const groups=Array.from(doc.querySelectorAll("[data-place]"));
       return [groups.length,doc.querySelectorAll("text").length,groups.every(g=>{
         const t=g.querySelector("text"),o=studio.places.items[+g.dataset.place];
         return t.textContent===o.name&&Math.abs(+t.getAttribute("font-size")-o.size*placeArt.unit())<.001;
       })];
     });
     assert.deepEqual(testExport,[54,55,true]);
   }else assert.equal(m.total,54);
 }
 // Force co-located cities to exercise the fallback, independent of installed fonts.
 const selected=await ev(()=>{
   switchPane("population");
   const {cx,cy}=window.baseXY;
   for(const o of studio.places.items){o.x=cx;o.y=cy;}
   placeSheet.refresh();
   settlements.manage("index");
   const id=placeSheet.boxes().find(m=>m.hidden).id;
   const number=placeSheet.boxes().length;
   $("pnRows").children[id].querySelector("button").click();
   const focused=places.focused()===id&&!placeSheet.boxes().find(m=>m.id===id).hidden;
   $("pnSmart").click();
   const all=!placeSheet.boxes().some(m=>m.hidden)&&!collectProject().studio.places.smart;
   $("pnSmart").click();
   const hidden=placeSheet.boxes().some(m=>m.hidden);
   const o=studio.places.items[3];
   Object.assign(o,{manual:true,dx:23,dy:-29});placeSheet.refresh();
   const fixed=placeSheet.boxes().find(m=>m.id===3);
   return [number,focused,all,hidden,!fixed.hidden&&fixed.cx===o.x+o.dx&&fixed.cy===o.y+o.dy];
 });
 assert.deepEqual(selected,[54,true,true,true,true]);
 assert.deepEqual(errors,[]);
 await p.close();
 }
}finally{await browser.close();}
