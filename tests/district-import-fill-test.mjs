import {chromium} from "playwright";
import assert from "node:assert/strict";
const browser=await chromium.launch({channel:"chrome",headless:true});
try{
 for(const lang of ["",".en"]){
  const p=await browser.newPage({viewport:{width:1440,height:900}});
  const errors=[];p.on("pageerror",e=>{errors.push(e.message);console.log(e.stack)});
  p.setDefaultTimeout(18000);await p.context().setOffline(true);
  const ev=(f,a)=>p.evaluate(f,a),click=k=>p.click(k);
  await p.goto(new URL("../dist/Shanchuan-Atlas-v4.12.0"+lang+".html#districts",import.meta.url).href);
  await p.waitForSelector("#daPresets button",{timeout:90000});
  await ev(()=>{$("autoSave").checked=false;clearTimeout(saveTimer);hint("")});
  await click("[data-dview=edit]");
  const state=()=>ev(()=>districts.settings().code);
  const original=await state();
  // Synthetic misregistration, with or without an opaque sea background.
  const fixture=async solid=>ev(solid=>{
    const c=document.createElement("canvas");c.width=w;c.height=h;
    const g=c.getContext("2d"),a=g.createImageData(w,h);
    for(let i=0;i<mask.length;i++){
      const x=i%w,y=Math.floor(i/w);
      const known=mask[i]&&x>18&&mask[i-15]&&mask[i-12*w]&&Math.abs(x-w*.49)>14;
      if(known)a.data.set(x<w*.49?[223,125,91,255]:[70,150,139,255],4*i);
      else if(solid)a.data.set([255,255,255,255],4*i);
    }
    g.putImageData(a,0,0);return c.toDataURL().split(",")[1];
  },solid);
  const upload=async solid=>{
   await p.setInputFiles("#daFile",{name:"offset.png",mimeType:"image/png",buffer:Buffer.from(await fixture(solid),"base64")});
   await p.check("#daAllSteps");
   await p.waitForSelector("#daAccept");
  };
  const counts=async()=>await ev(()=>$("daPatchInfo").textContent.replace(/[, ]/g,"").match(/[0-9]+/g).map(Number));
  await upload(false);const [all,left]=await counts();
  assert.ok(all>1000);assert.ok(await p.isChecked("#daExtend"));
  assert.equal(await state()===original,true);
  assert.equal(await p.locator("#daPreview [data-changes]").count(),1);
  await p.uncheck("#daShowPatch");assert.equal(await p.isVisible("#daPreview [data-changes]"),false);
  await p.check("#daShowPatch");await p.selectOption("#daReach","4");
  const [part,remain]=await counts();assert.ok(part>0&&part<all);assert.equal(part+remain,all+left);
  await p.uncheck("#daExtend");assert.deepEqual(await counts(),[0,all+left]);
  assert.equal(await p.isDisabled("#daReach"),true);
  await click("#daReject");assert.ok(await state()===original);
  await upload(true);assert.equal(await p.inputValue("#daBlank"),"");
  assert.equal((await counts())[0],0);assert.ok(await p.isVisible("#daSeaGuess"));
  await click("#daSeaGuess");await p.waitForSelector("#daAccept");
  assert.equal(await p.inputValue("#daBlank"),"#ffffff");assert.deepEqual(await counts(),[all,left]);
  await click("#daEnlarge");await p.waitForSelector("#daCompareMap [data-changes]");
  await p.uncheck("#daDiff");assert.equal(await p.isVisible("#daCompareMap [data-changes]"),false);
  await click("#daCompareQuit");await click("#daAccept");
  assert.ok(await state()!==original);
  const got=await ev(()=>{
    const {grid,items}=districtData.read(districts.settings()),color=new Map(items.map(o=>[o.id,o.color]));
    let water=0,blank=0,changed=0,added=0;
    for(let i=0;i<grid.length;i++){
      const x=i%w;
      if(!mask[i])water+=+!!grid[i];
      else if(x>18&&mask[i-15]&&mask[i-12*w]&&Math.abs(x-w*.49)>14){
        if(color.get(grid[i])!==(x<w*.49?"#df7d5b":"#46968b"))changed++;
      }else if(!grid[i])blank++;else added++;
    }
    return [items.length,water,changed,added,blank];
  });
  assert.deepEqual(got,[2,0,0,all,left]);
  const result=await state();await click("#daUndo");assert.ok(await state()===original);
  await click("#daRedo");assert.ok(await state()===result);
  assert.deepEqual(errors,[]);console.log(lang||"zh",got);await p.close();
 }
}finally{await browser.close()}
