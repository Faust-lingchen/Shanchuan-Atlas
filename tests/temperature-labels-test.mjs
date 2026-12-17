import {chromium} from "playwright";
import assert from "node:assert/strict";

// Rasterise the actual SVG lettering and halo, separately from the paths.
// Intersections with any other temperature's stroke are a regression.
const audit=async ()=>{
 const root=$("isothermOverlay"),tags=$("temperature-labels").cloneNode(true);
 
 const svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'" viewBox="0 0 '+w+' '+h+'">'+tags.outerHTML+'</svg>';
 const img=await pngVector(svg,w,h);
 const sheet=document.createElement("canvas");sheet.width=w;sheet.height=h;
 const g=sheet.getContext("2d",{willReadFrequently:true});
 g.drawImage(img,0,0);
 const ink=g.getImageData(0,0,w,h).data;
 const paths=[...root.querySelectorAll("#isotherms [data-celsius]")].map(el=>{
   const path=el.querySelector('path');return {t:+el.dataset.celsius,p:new Path2D(path.getAttribute('d')),width:+path.getAttribute("stroke-width")};
 });
 const nodes=[...$("temperature-labels").querySelectorAll("text")];
 let clashes=0;
 g.lineJoin=g.lineCap="round";
 const r=root.getBoundingClientRect();
 for(const el of nodes){
   const t=parseFloat(el.textContent),rect=el.getBoundingClientRect();
   const x=Math.max(0,Math.floor((rect.x-r.x)*w/r.width)-3),y=Math.max(0,Math.floor((rect.y-r.y)*h/r.height)-3);
   const W=Math.min(w-x,Math.ceil(rect.width*w/r.width)+6),H=Math.min(h-y,Math.ceil(rect.height*h/r.height)+6);
   g.clearRect(x,y,W,H);
   g.save();g.beginPath();g.rect(x,y,W,H);g.clip();
   for(const item of paths)if(item.t!==t){g.lineWidth=item.width;g.stroke(item.p)}
   g.restore();const stroke=g.getImageData(x,y,W,H).data;let n=0;
   for(let Y=0;Y<H;Y++)for(let X=0;X<W;X++)if(stroke[(Y*W+X)*4+3]>30&&ink[((Y+y)*w+X+x)*4+3]>30)n++;
   if(n>0)clashes++;
 }
 return {s:model.climate.season,step:+$("isoInterval").value,levels:paths.length,labels:nodes.length,unique:new Set(nodes.map(el=>el.textContent)).size,callouts:tags.querySelectorAll("[data-callout]").length,clashes};
};
const browser=await chromium.launch({channel:"chrome",headless:true});
try{
  const p=await browser.newPage({viewport:{width:1512,height:920}});
  const errors=[];
  p.setDefaultTimeout(70000);
  p.on("pageerror",e=>errors.push(e.message));
  await p.goto(new URL("../dist/Shanchuan-Atlas-v4.12.0.html",import.meta.url).href);
  await p.waitForFunction(()=>!!model&&!worker&&!dirtyMap&&!svgBox.hidden);
  const synthetic=await p.evaluate(()=>{
    $("autoSave").checked=false;
    const base={iso:-10,points:[[0,100],[300,100]],closed:false};
    const a={angle:0,tx:100,ty:100,half:24,chain:chainOf(base),t:100};
    const near=(iso,y)=>({iso,points:[[0,y],[300,y]],closed:false});
    const fits=(tag,paths)=>thermalClear(tag,{visit:strokeIndex(paths,300,12)},1);
    const loop={...base,points:[[0,100],[300,100],[300,105],[0,105]]};
    return [fits(a,[base]),fits(a,[base,near(-10,105)]),fits(a,[base,near(0,108)]),
      fits(a,[base,near(0,118)]),fits({...a,chain:chainOf(loop)},[loop]),fits({...a,detached:true},[base])];
  });
  assert.deepEqual(synthetic,[true,false,false,true,false,false]);
  await p.click("[data-tab=temp]");
  for(const s of [0,-1,1]){
    if(s){
      await p.selectOption("#season",String(s));await p.click("#applySeason");
      await p.waitForFunction(n=>model?.climate.season===n&&!worker&&!dirtyMap,s);
    }
    for(const step of ["5","10","2"]){
      await p.selectOption("#isoInterval",step);
      const result=await p.evaluate(audit);
      console.log(JSON.stringify(result));
      assert.equal(result.clashes,0);
      assert.ok(result.labels>=5&&result.unique>=Math.min(result.levels,4));
      if(step==="2")assert.ok(result.callouts>0&&result.unique>=9);
      assert.ok(await p.evaluate(()=>[...$("temperature-labels").querySelectorAll("text")].some(el=>el.textContent==="0°C")));
    }
  }
  const before=await p.evaluate(()=>{
    window.tempCopy=model.temperature.slice();
    return $("isotherms").innerHTML;
  });
  await p.click("#isoLeaders");
  assert.equal(await p.locator("#temperature-leaders").count(),0);
  assert.equal(await p.evaluate(()=>$("isotherms").innerHTML),before);
  await p.click("#isoLabels");
  assert.equal(await p.locator("#temperature-labels text").count(),0);
  const point=await p.evaluate(()=>{
    const r=canvas.getBoundingClientRect(),k=r.width/w;
    for(const l of traceIsotherms(model.temperature,model.mask,w,h,2,true).lines){
      if(l.iso!==0||l.len<5*Math.max(w,h)/1440)continue;
      const [x,y]=l.points[Math.floor(l.points.length/2)];
      if(mask[Math.floor(y)*w+Math.floor(x)])return [r.left+k*x,r.top+k*y];
    }
  });
  assert.ok(point);
  await p.mouse.move(...point);
  assert.match(await p.textContent("#coords"),/等温线 0 °C · 格点/);
  assert.equal(await p.locator('#isotherms [data-celsius="0"] path.reading').count(),1);
  assert.ok(await p.evaluate(()=>!mapGuides.capture().svg.includes("reading")));
  await p.click("#isoProbe");await p.mouse.move(...point);
  assert.doesNotMatch(await p.textContent("#coords"),/等温线/);
  assert.ok(await p.evaluate(()=>{
    const g=collectProject().studio.geography;
    return !g.isoLeaders&&!g.isoProbe&&model.temperature.every((t,i)=>tempCopy[i]===t);
  }));
  assert.deepEqual(errors,[]);
}finally{await browser.close();}
