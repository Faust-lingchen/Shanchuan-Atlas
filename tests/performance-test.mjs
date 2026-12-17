// Behavioural performance tests. No wall-clock thresholds tied to one machine.
import {chromium} from "playwright";
import assert from "node:assert/strict";
const browser=await chromium.launch({channel:"chrome",headless:true});
try{
  const page=await browser.newPage({viewport:{width:1580,height:940}});
  const errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  await page.context().setOffline(true);
  await page.goto(new URL("../dist/Shanchuan-Atlas-v4.12.0.html#transport",import.meta.url).href);
  await page.waitForFunction(()=>!!model&&!worker&&!dirtyMap);
  const result=await page.evaluate(()=>{
    $("autoSave").checked=false;clearTimeout(saveTimer);switchPane("setup");
    routes.reset({items:[]});places.reset({items:[]});show("relief");fit();
    const z=Float32Array.from({length:31*16},(_,i)=>i%7?1+Math.sin(i)*.85:0);
    const raw=marching(z,31,16,.4),packed=marching(z,31,16,.4,null,0,true);
    const normalized=a=>a.map(o=>[o.iso,o.len,o.closed,o.points]);
    $("topoMode").value="vector";$("topoStep").value="100";
    show("topo");
    const saved=svgBox.querySelector("#band-0"),cache=vectorCache;
    const output=atlasSVG(fittedData(),false,false);
    const xml=new DOMParser().parseFromString(output,"image/svg+xml");
    const match=[...xml.querySelectorAll("#hypsometry path,#contour-lines path,#coastline")].every(e=>
      e.getAttribute("d")&&e.getAttribute("d")===svgBox.querySelector("#"+e.id)?.getAttribute("d"));
    show("relief");show("topo");
    const same=saved===svgBox.querySelector("#band-0")&&cache===vectorCache&&!topoRelease;
    $("topoInk").value="40";refreshVectorInk();show("topo");
    const edited=xml.getElementById("line-100").getAttribute("opacity")!==$("line-100").getAttribute("opacity");
    const full=vectorCache.rings.every(l=>l.xy&&!Object.hasOwn(l,"points"));
    $("topoMode").value="raster";$("topoLines").checked=false;show("topo");
    const lazy=!vectorCache&&!svgBox.childElementCount&&!topoCache.paths.length&&topoData().paths.length>0;
    $("topoMode").value="vector";$("topoLines").checked=true;show("topo");
    show("relief");
    return [raw.length>0&&JSON.stringify(normalized(raw))===JSON.stringify(normalized(packed)),match,same,edited,full,lazy,!!topoRelease];
  });
  assert.deepEqual(result,Array(7).fill(true));
  await page.waitForFunction(()=>!topoRelease&&!topoCache&&!vectorCache&&!markCache&&!previewMarks&&!svgBox.childElementCount,null,{timeout:8000});
  const painted=await page.evaluate(()=>{
    const items=[],towns=[];
    for(let i=0;i<52;i++){
      const x=90+i%5*230,y=50+Math.floor(i/5)*52;
      const line=routeArt.fresh(i%3?"road":"rail",i+1);
      line.points=[[x,y],[x+95,y-10],[x+185,y+5]];
      line.ref="R"+(i+1);items.push(line);
      towns.push(placeArt.make({kind:"city",name:"Town "+(i+1),x,y,size:11}));
    }
    places.reset({items:towns});routes.reset({items});
    window.measures=0;
    const base=routeSymbols.layout;
    routeSymbols.layout=(...args)=>{measures++;return base(...args)};
    routes.refresh();placeSheet.refresh();
    const first=measures;
    window.surveyJSON=JSON.stringify(routes.settings());
    window.burst=()=>{
      measures=0;
      const rect=stage.getBoundingClientRect();
      for(let i=0;i<8;i++)stage.dispatchEvent(new WheelEvent("wheel",{clientX:rect.left+rect.width/2,
        clientY:rect.top+rect.height/2,deltaY:i<6?-80:80,bubbles:true,cancelable:true}));
    };
    burst();
    return [first,measures,!!zoomJob,$("rtLayer").querySelectorAll("[data-route]").length];
  });
  assert.deepEqual(painted,[1,0,true,52]);
  await page.waitForFunction(()=>!zoomJob&&!motionEnd);
  assert.deepEqual(await page.evaluate(()=>[measures,surveyJSON===JSON.stringify(routes.settings()),paper.style.willChange]),[1,true,""]);
  // Deliver the button press in the same task as the wheel burst, with a
  // real route under the pointer. The capture handler must finish layout first.
  const picked=await page.evaluate(()=>{
    switchPane("routes");fit();
    burst();
    const rect=canvas.getBoundingClientRect(),k=rect.width/w;
    // Middle of a visible line, away from the other routes and the handles.
    const line=routes.settings().items[27],q=routeWorks.index(line).at(routeArt.track(line).length*.3).pt;
    const x=rect.left+q[0]*k,y=rect.top+q[1]*k;
    let beforePick;
    window.addEventListener("pointerdown",()=>{beforePick=[measures,!!zoomJob]},{capture:true,once:true});
    stage.dispatchEvent(new PointerEvent("pointerdown",{pointerId:4,clientX:x,clientY:y,bubbles:true,cancelable:true}));
    return [...beforePick,routes.selectedId()===line.id];
  });
  assert.deepEqual(picked,[1,false,true]);
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
