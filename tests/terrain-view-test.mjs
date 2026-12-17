import {chromium} from "playwright";
import assert from "node:assert/strict";

const browser=await chromium.launch({channel:"chrome",headless:true});
try{
  const p=await browser.newPage({viewport:{width:1440,height:900}});
  const errors=[];
  p.on("pageerror",e=>errors.push(e.message));
  await p.context().setOffline(true);
  await p.goto(new URL("../dist/Shanchuan-Atlas-v4.12.0.html#transport",import.meta.url).href);
  await p.waitForFunction(()=>!!model&&!worker&&!dirtyMap);
  await p.evaluate(()=>{
    $("autoSave").checked=false;clearTimeout(saveTimer);switchPane("atlas");
    $("topoMode").value="vector";$("topoSmooth").value="0";$("topoStep").value="50";
    $("topoLines").checked=true;$("markProbe").checked=true;
    show("topo");fit();
  });
  await p.waitForSelector("#vectorSheet.terrain-buffered canvas.terrain-overview");
  const initial=await p.evaluate(()=>{
    const base=svgBox.querySelector("canvas"),r=previewMarks.room,visit=r.visit;
    let consistent=true;
    for(let i=0;i<1000;i++){
      const x=i*279.63%w,y=i*173.07%h,r=1+i%13;
      const expected=visit(x,y,r,(_,j,[ax,ay],[bx,by])=>{
        const vx=bx-ax,vy=by-ay,t=clamp(((x-ax)*vx+(y-ay)*vy)/(vx*vx+vy*vy||1),0,1);
        return Math.hypot(x-ax-vx*t,y-ay-vy*t)<r;
      });
      if(visit.touches(x,y,r)!==expected){consistent=false;break;}
    }
    const line=previewMarks.paths.find(l=>l.len>50);
    const hit={},q=isoPoint(line,0),iso=nearestContour(r,...q,2,hit);
    terrainView.highlight(hit.line,$("line-"+iso));
    const hasProbe=svgBox.querySelector(".terrain-probe")?.getAttribute("d")===fitRing(hit.line,+$("topoFit").value);
    clearContourProbe();
    window.originalSheet=base;
    window.stored=routes.settings().items.map(o=>o.points);
    for(const z of [3,5,4,7]){zoom=z;applyZoom();}
    return [consistent,hasProbe,!svgBox.querySelector(".terrain-probe"),base.width*base.height<5510000];
  });
  assert.deepEqual(initial,[true,true,true,true]);
  await p.waitForFunction(()=>Math.abs(svgBox.querySelector(".terrain-detail")?.mapView.k-lastFitScale*zoom)<1e-4);
  assert.ok(await p.evaluate(()=>svgBox.querySelector(".terrain-overview")===originalSheet));
  // Reorder layers, adjust opacity and pen width while a viewport job is pending.
  await p.evaluate(()=>{
    left+=290;applyZoom("pan");
    studio.layers.splice(1,0,studio.layers.shift());syncLayers();
    $("topoInk").value="37";refreshVectorInk();
  });
  await p.waitForFunction(()=>svgBox.classList.contains("terrain-buffered")&&!svgBox.classList.contains("terrain-text")&&!!svgBox.querySelector(".terrain-detail"));
  await p.evaluate(()=>{
    studio.layers.unshift(studio.layers.splice(1,1)[0]);syncLayers();
    fit();
  });
  await p.waitForFunction(()=>svgBox.classList.contains("terrain-text")&&!svgBox.querySelector(".terrain-detail"));
  assert.ok(await p.evaluate(()=>{
    const svg=atlasSVG(fittedData(),false,true);
    return !svg.includes("<canvas")&&!svg.includes("<image")&&svg.includes('id="contour-lines"')&&
      svg.includes('data-route="')&&JSON.stringify(stored)===JSON.stringify(routes.settings().items.map(o=>o.points));
  }));
  await p.evaluate(()=>{zoom=5;applyZoom();show("relief");show("topo");});
  await p.waitForSelector("#vectorSheet.terrain-buffered .terrain-detail");
  await p.evaluate(()=>{show("relief");});
  await p.waitForFunction(()=>!topoRelease&&!svgBox.childElementCount&&!svgBox.classList.contains("terrain-buffered"));
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
