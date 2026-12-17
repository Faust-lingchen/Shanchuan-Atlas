import assert from "node:assert/strict";
import {chromium} from "playwright";
import {readFileSync} from "node:fs";
const browser=await chromium.launch({channel:"chrome",headless:true});
try{
 const p=await browser.newPage({viewport:{width:1430,height:880}}),errs=[];
 await p.context().setOffline(true);
 const ev=(f,a)=>p.evaluate(f,a),click=id=>p.click("#"+id,{timeout:6000});
 p.on("pageerror",e=>{errs.push(e.message);console.error(e.stack)});
 await p.goto(new URL("../dist/Shanchuan-Atlas-v4.12.0.html#trunk",import.meta.url).href);
 await p.waitForSelector("#rbStart",{timeout:85000});await click("rbExit");
 await ev(()=>{
   $("autoSave").checked=false;clearTimeout(saveTimer);
   const rail={...routeArt.fresh("rail",17),points:[[270,200],[430,200],[527,320]],stationNodes:[0,1,2],ref:"R1",badge:true};
   const road={...routeArt.fresh("road",3),points:[[150,300],[150,370]]};
   routes.reset({items:[rail,road]});routes.refresh();window.testModel=model;window.paths=JSON.stringify(routes.settings().items);
 });
 const base=key=>p.selectOption("#dpBase",key,{timeout:5000}),test=()=>ev(()=>[pane,tab]);
 await click("displayOpen");assert.equal((await test())[0],"display");
 const original=await ev(()=>[tab,JSON.stringify(collectProject().studio.display),$("streams").checked]);
 await base("political");
 await click("dp-rails");assert.equal(await p.locator('#rtLayer [data-kind="rail"]').count(),0);
 assert(await ev(()=>!routes.svg(true).includes('data-kind="rail"')&&routes.svg(true).includes('data-kind="road"')));
 await click("dp-rails");await click("dp-refs");assert(await ev(()=>!routes.svg(true).includes('data-route-ref')));
 await click("dp-route-stations");assert(await ev(()=>!routes.svg(true).includes('data-transport-stop="station"')));
 await click("dp-shading");assert.equal(await ev(()=>districts.displayStyle().shading),true);
 await click("dp-countryText");assert.equal(await ev(()=>districts.settings().style.layers.countryText),false);
 await click("dp-places");assert.equal(await ev(()=>studio.places.visible),false);
 await click("dpRestore");
 assert.deepEqual(await ev(()=>[tab,JSON.stringify(collectProject().studio.display),$("streams").checked]),original);
 assert(await ev(()=>routes.settings().stations&&districts.settings().style.layers.countryText&&studio.places.visible));
 await base("relief");await click("dp-terrain");
 for(const id of ["streams","barOn","gridOn","flowOcean","flowWind","route-visible","places"]){
   if(await p.isChecked("#dp-"+id))await click("dp-"+id);
 }
 assert.deepEqual(await ev(()=>[model===window.testModel,window.paths===JSON.stringify(routes.settings().items),collectProject().studio.display.terrain]),[true,true,false]);
 await p.selectOption("#dpScale","custom");await p.fill("#dpLong","22");
 assert(await p.isDisabled("#dpPNG"));await p.fill("#dpLong","2048");
 assert.equal(await ev(()=>Math.max(pngExport.plan("view").width,pngExport.plan("view").height)),2048);
 await p.selectOption("#dpScale","1");
 const [dl]=await Promise.all([p.waitForEvent("download",{timeout:15000}),click("dpPNG")]);
 const png=readFileSync(await dl.path());
 const mismatch=await ev(async data=>{
   const im=new Image();im.src="data:image/png;base64,"+data;await im.decode();
   const c=document.createElement("canvas");c.width=w;c.height=h;
   ctx(c).drawImage(im,0,0);
   const a=ctx(c).getImageData(0,0,w,h).data,b=ctx(canvas).getImageData(0,0,w,h).data;
   let off=0,bad=0;
   for(let i=0;i<w*h;i++){
     if(a[4*i]!==b[4*i])off++;
     if(a[4*i]!== (mask[i]?239:184))bad++;
   }
   return [off,bad];
 },png.toString("base64"));
 assert.deepEqual(mismatch,[0,0]);
 await click("dpRestore");
 await p.click('[data-tab="topo"]');assert.deepEqual(await test(),["display","topo"]);
 await p.selectOption("#dp-topoMode","vector");
 await click("dp-coast");assert.equal(await ev(()=>studio.layers.find(l=>l.id==="coastline").on),false);
 await p.selectOption("#dp-topoMode","raster");await click("dp-topoShade");
 await base("biome");await click("dp-ecoSoft");await base("population");await base("rain");await click("dp-rainShade");
 await base("temp");await click("dp-isoVisible");
 await base("mask");assert(await p.isHidden("#dp-places"));
 await base("source");await base("elev");await click("dp-gridOn");
 assert(await ev(()=>$("gridOn").checked&&!$("gridOverlay").hidden));
 await click("dp-rail");assert(await ev(()=>!routes.svg().includes('data-kind="rail"')));
 await click("dpExport");assert(await p.isVisible("#menu"));await p.keyboard.press("Escape");
 await click("dpClose");assert.equal((await test())[0],"routes");
 assert.deepEqual(errs,[]);
}finally{await browser.close()}
