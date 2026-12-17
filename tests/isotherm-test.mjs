import {clickExport,openExports} from "./helpers/exports.mjs";
import {chromium} from "playwright";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const browser=await chromium.launch({channel:"chrome",headless:true});
try{
  const p=await browser.newPage({viewport:{width:1440,height:850}});
  const errors=[];
  p.on("pageerror",e=>errors.push(e.message));
  p.on("console",m=>{if(m.type()==="error")errors.push(m.text().slice(0,240));});
  const evaluate=f=>p.evaluate(f);
  const idle=()=>p.waitForFunction(()=>!!model&&!worker&&!dirtyMap,null,{timeout:50000});
  const click=s=>p.click(s);
  const download=async selector=>{
    const [f]=await Promise.all([p.waitForEvent("download"),clickExport(p,selector)]);
    return readFileSync(await f.path());
  };
  const fill=async (id,value)=>{
    await p.fill("#"+id,value);
    await p.locator("#"+id).blur();
  };
  const open=async doc=>{
    await evaluate(()=>window.previous=model);
    await p.setInputFiles("#file",{name:"grids.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(doc))});
    await p.waitForFunction(()=>!!model&&!worker&&model!==window.previous);
  };
  await p.goto(new URL("../dist/Shanchuan-Atlas-v4.12.0.html",import.meta.url).href);
  await idle();
  const synthetic=await evaluate(()=>{
    $("autoSave").checked=false;
    const W=19,H=13,land=Uint8Array.from({length:W*H},(_,i)=>+(i%W!==9));
    const raw=Int8Array.from(land,(b,i)=>b*(2*Math.floor(i/W)-12));
    const coast=Int8Array.from(land,(b,i)=>!b?0:i%W<9?-15:20);
    const result=traceIsotherms(raw,land,W,H,5,false);
    const flat=traceIsotherms(coast,land,W,H,5,true);
    const empty=traceIsotherms(raw,new Uint8Array(W*H),W,H,5,true);
    return [
      result.lines.map(l=>l.iso),
      result.lines.every(({iso,points})=>points.every(([x,y])=>y===6.5+iso/2)&&
        (points.every(([x])=>x<=8.5)||points.every(([x])=>x>=10.5))),
      flat.lines.length,empty.lines.length,
      geoPoint(75,50,100,100,-15,175,40),geoPoint(0,0,100,100,0,-170,40),
      degreeText(0,true),degreeText(-180,false),degreeText(-24,true)
    ];
  });
  assert.deepEqual(synthetic,[[-10,-10,-5,-5,0,0,5,5,10,10],true,0,0,
    {lat:-15,lon:-175},{lat:42,lon:170},"0.00°","180.00°","24.00°S"]);
  await evaluate(()=>{
    window.reference={raw:model.temperature.slice(),height:model.meters,channels:JSON.stringify(model.rivers)};
  });
  await click('[data-tab="temp"]');
  const area=await p.locator("#map").boundingBox();
  await p.mouse.move(area.x+area.width*.5,area.y+area.height*.5);
  assert.match(await p.textContent("#coords"),/\d+\.\d+°N\s+\d+\.\d+°[EW]?/);
  const levels=()=>evaluate(()=>Array.from($("isothermOverlay").querySelectorAll("[data-celsius]"),g=>+g.dataset.celsius));
  const base=await levels();
  assert(base.includes(0)&&base.some(t=>t<0)&&base.some(t=>t>0)&&base.every(t=>t%5===0));
  assert(await p.locator("#isothermOverlay text").count()>0);
  await p.selectOption("#isoInterval","2");
  assert((await levels()).some(t=>t%5!==0));
  await p.selectOption("#isoInterval","10");
  assert((await levels()).every(t=>t%10===0));
  await click("#isoLabels");
  assert.equal(await p.locator("#isothermOverlay text").count(),0);
  await click("#isoLabels");
  await click("#isoSmooth");
  await click("#isoSmooth");
  await click("#showTemp");
  assert(await p.locator("#isothermOverlay").isHidden());
  await click('[data-tab="temp"]');
  await p.selectOption("#isoBase","paper");
  assert(await p.locator("#isothermOverlay").isVisible());
  const svg=(await download("[data-file=isothermSvg]")).toString();
  assert.match(svg,/data-celsius="0"/);
  assert(!/NaN|undefined|Infinity|<image|graticule/.test(svg));
  await click("#gridToggle");
  assert.equal(await p.getAttribute("#gridToggle","aria-pressed"),"true");
  await click('[data-pane="survey"]');
  await click("#legacyCoords summary");
  await fill("longitude","175");
  await fill("lonSpan","40");
  await p.selectOption("#gridStep","5");
  const grid=(await download("[data-file=gridSvg]")).toString();
  assert(grid.includes("170°E")&&grid.includes("180°")&&grid.includes("170°W"));
  assert(!/NaN|undefined|Infinity|<image|isotherms/.test(grid));
  assert(await p.evaluate(([a,b])=>[a,b].every(s=>!new DOMParser().parseFromString(s,"image/svg+xml").querySelector("parsererror")),[grid,svg]));
  await click('[data-tab="temp"]');
  await click("#streams");
  const png=await download("[data-file=isoMapPng]");
  assert.equal(png.subarray(1,4).toString(),"PNG");
  // Check compositing against the exact unannotated canvas in the browser.
  const pixels=await p.evaluate(async uri=>{
    const img=new Image();img.src=uri;await img.decode();
    const out=document.createElement("canvas");out.width=w;out.height=h;ctx(out).drawImage(img,0,0);
    const a=ctx(out).getImageData(0,0,w,h).data,b=ctx(canvas).getImageData(0,0,w,h).data;
    let warm=0,grid=0;
    for(let i=0;i<w*h*.85;i++){
      if(!model.mask[i]&&Math.abs(a[i*4]-b[i*4])>12)grid++;
      if(model.mask[i]&&a[i*4]>a[i*4+1]+40&&a[i*4+1]<140)warm++;
    }
    // Grid strokes must be clipped out of the printed scale bar.
    const ref=document.createElement("canvas");ref.width=w;ref.height=h;
    ctx(ref).drawImage(canvas,0,0);printScale(ctx(ref),w,h);
    const original=ctx(ref).getImageData(0,0,w,h).data;
    const u=Math.min(w/1100,h/400);
    let covered=0;
    for(let y=Math.ceil(h-55*u);y<h-13*u;y++)
      for(let x=Math.ceil(16*u);x<43*u+scaleSize(134*u).span;x++){
        const i=4*(y*w+x);
        if(a[i]!==original[i]||a[i+1]!==original[i+1])covered++;
      }
    return [img.width===w&&img.height===h,warm>100,grid>100,covered];
  },"data:image/png;base64,"+png.toString("base64"));
  assert.deepEqual(pixels,[true,true,true,0]);
  assert(await evaluate(()=>model.temperature.every((v,i)=>v===reference.raw[i])&&!dirtyMap));
  await p.selectOption("#season","-1");await click("#applySeason");await idle();
  assert(await evaluate(()=>model.climate.season===-1&&tab==="temp"&&$("isoStatus").textContent.includes("一月")&&
    model.temperature.some((v,i)=>v!==reference.raw[i])));
  await click('[data-pane="survey"]');
  await fill("gridLatitude","-22");
  await click("#applyLatitude");await idle();
  assert(await evaluate(()=>model.climate.lat===-22&&$("geoExtent").textContent.includes("64.0°S")&&
    reference.height===model.meters&&JSON.stringify(model.rivers)===reference.channels));
  await click('[data-tab="temp"]');
  const saved=await evaluate(()=>packProject());
  assert.equal(saved.version,"4.12.0");
  const after=await levels();
  await click("#gridToggle");await p.selectOption("#isoInterval","2");
  await open(saved);
  assert.deepEqual(await evaluate(()=>mapGuides.settings()),saved.studio.geography);
  assert.deepEqual(await levels(),after);
  assert.match(await p.textContent("#projectOrigin"),/4\.12\.0/);
  assert(await evaluate(()=>!!$("graticule")&&tab==="temp"));
  delete saved.studio.geography; delete saved.version;
  await open(saved);
  assert.deepEqual(await evaluate(()=>[$("gridOn").checked,$("longitude").value,$("lonSpan").value,
    $("isoInterval").value,$("isoBase").value,!!$("isotherms")]),[false,"0","","5","temp",true]);
  await p.setViewportSize({width:390,height:844});
  await click("#gridToggle");
  assert(await evaluate(()=>["gridOverlay","isothermOverlay"].every(id=>{
    const r=$(id).getBoundingClientRect(),s=canvas.getBoundingClientRect();
    return r.width>0&&Math.abs(r.width-s.width)<1&&Math.abs(r.top-s.top)<1;
  })));
  await click('[data-tab="source"]');
  assert(await evaluate(()=>$("gridOverlay").hidden&&$("isothermOverlay").hidden));
  assert.deepEqual(errors,[]);
  console.log("Signed contours, water gaps, graticule, season, latitude, SVG/PNG and project round trips OK");
}finally{await browser.close();}
