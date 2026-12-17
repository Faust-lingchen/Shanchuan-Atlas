import {clickExport,openExports} from "./helpers/exports.mjs";
import {chromium} from "playwright";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const browser=await chromium.launch({channel:"chrome",headless:true});
try{
  const p=await browser.newPage({viewport:{width:1440,height:850},acceptDownloads:true});
  const errors=[],downloads=[];
  p.on("pageerror",e=>errors.push(e.message));
  p.on("console",m=>{if(m.type()==="error")errors.push(m.text().slice(0,200));});
  p.on("download",d=>downloads.push(d.suggestedFilename()));
  p.setDefaultTimeout(60000);
  await p.goto(new URL("../dist/Shanchuan-Atlas-v4.12.0.html",import.meta.url).href);
  await p.waitForFunction(()=>!!model&&!worker&&!dirtyMap&&!svgBox.hidden);
  const [W,H]=await p.evaluate(()=>{$("autoSave").checked=false;window.before=model;return [w,h];});
  const click=s=>p.click(s);
  async function download(selector,width,height){
    const [d]=await Promise.all([p.waitForEvent("download"),clickExport(p,selector)]);
    const buf=readFileSync(await d.path());
    assert.equal(buf.subarray(0,8).toString("hex"),"89504e470d0a1a0a");
    assert.deepEqual([buf.readUInt32BE(16),buf.readUInt32BE(20)],[width,height]);
    const i=buf.indexOf("pHYs");
    assert.ok(i>0);
    assert.deepEqual([buf.readUInt32BE(i+4),buf.readUInt32BE(i+8),buf[i+12]],[11811,11811,1]);
    return buf.toString("base64");
  }
  function examine(data,kind){
    return p.evaluate(async({data,kind})=>{
      const img=new Image();
      img.src="data:image/png;base64,"+data;await img.decode();
      const c=document.createElement("canvas");
      const W=c.width=img.naturalWidth,H=c.height=img.naturalHeight,g=c.getContext("2d",{willReadFrequently:true});
      const pixels=()=>g.getImageData(0,0,W,H).data;
      g.drawImage(img,0,0);const a=pixels();
      let empty=0,solid=0,bad=0,partial=0;
      for(let i=0;i<a.length;i+=4){
        if(!a[i+3])empty++;else if(a[i+3]===255)solid++;else partial++;
        if(kind==="mask"&&((a[i]!==0&&a[i]!==255)||a[i]!==a[i+1]||a[i]!==a[i+2]))bad++;
      }
      if(kind==="river"){
        // Reference is one uninterrupted full-size path render, with no band clipping.
        g.clearRect(0,0,W,H);g.save();g.scale(W/w,H/h);pngRivers(riverColor())(g);g.restore();
        const b=pixels();
        g.clearRect(0,0,W,H);g.drawImage(lines,0,0,W,H);
        const enlarged=pixels();
        let maxRow=0,delta=0,blur=0;
        for(let y=0;y<H;y++){
          let row=0;
          for(let i=y*W*4+3;i<(y+1)*W*4;i+=4){
            row+=Math.abs(a[i]-b[i]);blur+=Math.abs(a[i]-enlarged[i]);
          }
          delta+=row;maxRow=Math.max(maxRow,row/W);
        }
        return {empty,solid,partial,delta,blur,maxRow};
      }
      return {empty,solid,bad,partial};
    },{data,kind});
  }
  await click("#save");
  assert.equal(await p.inputValue("#pngScale"),"1");
  await p.selectOption("#pngScale","2");
  assert.ok((await p.textContent("#pngSize")).includes((W*2)+" × "+(H*2)));
  const r=await examine(await download("[data-file=water]",W*2,H*2),"river");
  console.log("Water",r);
  assert.ok(r.empty>W*H&&r.solid>2000&&r.partial>1000);
  assert.ok(r.maxRow<1&&r.delta<r.blur*.08,"transparent river PNG must match full-frame paths across bands");
  await click("#save");
  const iso=await examine(await download("[data-file=isoPng]",W*2,H*2),"contour");
  assert.ok(iso.empty>W*H&&iso.partial>1000);
  await click("#save");
  const mask=await examine(await download("[data-file=mask]",W*2,H*2),"mask");
  assert.equal(mask.solid,W*H*4);
  assert.equal(mask.bad,0,"binary masks must remain binary");
  await click("[data-tab=temp]");await click("#gridToggle");
  await click("#save");await p.selectOption("#pngScale","custom");
  await p.fill("#pngLong","0");await clickExport(p,"[data-file=view]");
  assert.ok(await p.isVisible("#pngOptions.warn"));
  assert.equal(downloads.length,3);
  await p.fill("#pngLong","16384");
  const limit=await p.evaluate(()=>pngExport.plan("atlasHD"));
  assert.ok(limit.limited&&limit.width*limit.height<=128*1024*1024);
  await p.fill("#pngLong","3072");
  const param=await p.evaluate(()=>{
    const png=collectProject().studio.png;
    pngExport.load();const old=pngExport.settings();pngExport.load(png);
    return [old,pngExport.settings()];
  });
  assert.deepEqual(param,[{scale:"1",long:8192},{scale:"custom",long:3072}]);
  await p.keyboard.press("Escape");
  const rows=Math.round(H*3072/W);
  const result=await examine(await download("[data-file=isoMapPng]",3072,rows),"temp");
  assert.equal(result.solid,3072*rows);
  await click("#save");await p.selectOption("#pngScale","8");await clickExport(p,"[data-file=view]");
  await p.waitForFunction(()=>$("pngMeter").value>0&&$("pngProgress").open);
  await click("#pngStop");await p.waitForFunction(()=>!$("pngProgress").open);
  assert.equal(downloads.length,4);
  assert.ok(await p.evaluate(()=>model===window.before&&!dirtyMap&&$("gridOn").checked&&tab==="temp"));
  assert.deepEqual(errors,[]);
}finally{await browser.close();}
