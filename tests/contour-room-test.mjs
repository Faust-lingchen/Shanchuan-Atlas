import assert from "node:assert/strict";
import {chromium} from "playwright";

const browser=await chromium.launch({channel:"chrome",headless:true});
try{
  const p=await browser.newPage({viewport:{width:1512,height:920}});
  p.setDefaultTimeout(60000);
  const errors=[];
  p.on("pageerror",e=>errors.push(e.message));
  await p.goto(new URL("../dist/Shanchuan-Atlas-v4.10.0.html",import.meta.url).href);
  await p.waitForFunction(()=>!!model&&!worker&&!dirtyMap&&!svgBox.hidden&&previewMarks);
  const synthetic=await p.evaluate(()=>{
    $("autoSave").checked=false;
    const d=topoData(true),size=10;
    const host={points:[[50,100],[250,100]],iso:500,closed:false};
    const l={type:"line",iso:500,x:150,y:100,tx:150,ty:100,angle:0,chain:chainOf(host),t:100};
    const neighbor=(y,iso)=>({points:[[50,y],[250,y]],iso,closed:false});
    const folded={points:[[50,100],[250,100],[250,103],[50,103]],iso:500,closed:false};
    const check=(other)=>contourIndex(d,[host,other]).clear(l,size);
    const close={...l,chain:chainOf(folded)};
    const room=contourIndex(d,[folded]);
    const gap=tight=>markCuts({labels:[{...l,tight,glyphs:glyphsFor(l,size)}],size});
    return [check(neighbor(103,250)),check(neighbor(103,500)),check(neighbor(113,250)),
      room.clear(close,size),!!gap(true),!!gap(false),
      nearestContour(contourIndex(d,[host,neighbor(103,250)]),150,102.75,3)];
  });
  assert.deepEqual(synthetic,[false,false,true,false,false,true,250]);

  // Independent check against all other traced lines, including minor
  // contours that are not eligible for a numeric label.
  for(const [step,density,vector] of [[250,100,true],[100,220,true],[50,220,false]]){
    const report=await p.evaluate(([step,density,vector])=>{
      $("topoStep").value=step;$("markDensity").value=density;$("markEvery").value=step===250?500:1;
      const d=vector?fittedData():topoData(),geo=isoDrawing(d,true);
      const {size,labels,paths}=geo;
      let occluded=0;
      for(const l of labels){
        check:for(const line of paths){
          if(!l.detached&&l.chain?.line===line)continue;
          const points=line.points,n=points.length,limit=.5*size+.5*lineSettings(d,line.iso%d.major===0).width;
          for(let i=0;i<n-1+Number(line.closed);i++){
            const a=points[i];
            if(Math.abs(a[0]-l.tx)>2*size||Math.abs(a[1]-l.ty)>2*size)continue;
            const b=points[(i+1)%n],dx=b[0]-a[0],dy=b[1]-a[1];
            for(const g of l.glyphs){
              const t=Math.min(1,Math.max(0,((g.x-a[0])*dx+(g.y-a[1])*dy)/(dx*dx+dy*dy||1)));
              if((a[0]+t*dx-g.x)**2+(a[1]+t*dy-g.y)**2<limit*limit){occluded++;break check;}
            }
          }
        }
      }
      const attached=labels.filter(l=>l.type==="line"&&!l.detached);
      const calls=labels.filter(l=>l.detached);
      const badAnchor=calls.some(l=>l.type==="line"&&(
        l.chain.line.iso!==l.iso||Math.hypot(...l.chain.at(l.t).map((x,i)=>x-[l.x,l.y][i]))>.001));
      const gaps=(markCuts(geo).match(/M/g)||[]).length;
      return {occluded,attached:attached.length,calls:calls.length,badAnchor,gaps};
    },[step,density,vector]);
    console.log({step,density,vector,...report});
    assert.equal(report.occluded,0);
    assert.ok(report.calls>0&&report.attached>0&&!report.badAnchor);
    assert.equal(report.gaps,report.attached);
  }
  const xy=await p.evaluate(()=>{
    loadTopo();$("markLeaders").checked=false;refreshTopo();
    const r=canvas.getBoundingClientRect(),k=r.width/w;
    const l=previewMarks.labels.find(l=>l.type==="line");
    return [r.left+k*l.x,r.top+k*l.y,l.iso,previewMarks.labels.some(a=>a.detached),
      collectProject().topography.markLeaders];
  });
  assert.deepEqual(xy.slice(3),[false,false]);
  await p.mouse.move(xy[0],xy[1]);
  assert.ok((await p.textContent("#coords")).includes("等高线 "+xy[2]+" m"));
  assert.ok(await p.evaluate(()=>!!svgBox.querySelector("path.reading")&&!atlasSVG(fittedData()).includes("reading")));
  await p.evaluate(()=>{$("topoLabels").checked=false;refreshTopo();});
  await p.mouse.move(xy[0]+.15,xy[1]);
  assert.ok((await p.textContent("#coords")).includes("等高线 "+xy[2]+" m"));
  await p.evaluate(()=>{$("markProbe").checked=false;refreshTopo();});
  await p.mouse.move(xy[0],xy[1]);
  assert.ok(!(await p.textContent("#coords")).includes("等高线"));
  assert.equal(await p.locator("path.reading").count(),0);
  assert.deepEqual(errors,[]);
}finally{await browser.close();}
