import {chromium} from "playwright";
import assert from "node:assert/strict";
const browser=await chromium.launch({channel:"chrome",headless:true});
try{
 for(const lang of ["",".en"]){
  const p=await browser.newPage({viewport:{width:1440,height:900}});
  const errors=[];p.on("pageerror",e=>{errors.push(e.message);console.log(e.stack)});
  p.setDefaultTimeout(18000);await p.context().setOffline(true);
  const ev=(f,a)=>p.evaluate(f,a),click=k=>p.click(k);
  await p.goto(new URL("../dist/Shanchuan-Atlas-v4.11.0"+lang+".html#districts",import.meta.url).href);
  await p.waitForSelector("#daPresets button",{timeout:90000});
  await ev(()=>{$("autoSave").checked=false;clearTimeout(saveTimer);hint("")});
  await click("[data-dview=edit]");
  const state=()=>ev(()=>districts.settings().code);
  const original=await state();
  const fixture=async variant=>p.evaluate(variant=>{
    const {grid,items}=districtData.demo(),{root}=districtData.graph(items);
    const old=grid.map(x=>root[x]),next=old.slice();
    let transfer=0;
    // Choose a landmark on each shared boundary. Only a compact segment
    // of each frontier is displaced. All other colours and provinces stay intact.
    const edges=new Map();
    for(let i=w;i<old.length-w;i++){
      if(!old[i])continue;
      for(const j of [i+1,i+w]){
        if(!old[j]||old[i]>=old[j])continue;
        const k=old[i]*10+old[j];
        if(!edges.has(k))edges.set(k,[]);
        edges.get(k).push(i);
      }
    }
    if(variant!=="same"){
      let rank=0;
      for(const [k,positions] of [...edges].sort((a,b)=>b[1].length-a[1].length)){
        if(positions.length<52||rank>=7)continue;
        const at=positions[Math.floor(positions.length*.47)],cx=at%w,cy=Math.floor(at/w);
        const radius=[35,26,31,23,17,14,11][rank++];
        for(let y=cy-radius;y<=cy+radius;y++)for(let x=cx-radius;x<=cx+radius;x++){
          const i=y*w+x;
          if(x<0||x>=w||old[i]!==Math.floor(k/10)||old[i]!==next[i])continue;
          const dx=x-cx,dy=y-cy;
          if((dx+3*Math.sin(dy/6))**2+dy**2<radius**2){next[i]=k%10;transfer++;}
        }
      }
    }
    let special=0;
    if(variant==="holes"||variant==="recolour"){
      for(let i=0;i<old.length;i++)if(old[i]===2&&old[i]===next[i]&&special<8){
        next[i]=variant==="holes"?0:9;special++;
      }
    }
    const c=document.createElement("canvas");c.width=w;c.height=h;
    const g=c.getContext("2d"),data=g.createImageData(w,h);
    const colors=new Map(items.map(t=>[t.id,parseInt(t.color.slice(1),16)]));colors.set(9,0xf17543);
    for(let i=0;i<next.length;i++)if(next[i]){
      const v=colors.get(next[i]);data.data.set([v>>16,v>>8&255,v&255,255],4*i);
    }
    g.putImageData(data,0,0);return {png:c.toDataURL().split(",")[1],transfer,special};
  },variant);
  const upload=async kind=>{
    const data=await fixture(kind);
    await p.setInputFiles("#daFile",{name:"border.png",mimeType:"image/png",buffer:Buffer.from(data.png,"base64")});
    await p.check("#daAllSteps");
    await p.waitForSelector("#daAccept");return data;
  };
  const open=async()=>{await click("#daCheckImport");await p.waitForSelector("#ddApply:enabled");};
  const count=k=>p.textContent("#ddK"+k+" b").then(v=>Number(v.replaceAll(",","")));
  const close=async id=>{await click("#dd"+id);await p.waitForSelector("#daDelta[open]",{state:"hidden"});};
  await p.selectOption("#daPolicy","raw");
  const fixtureData=await upload("changed");
  await open();
  assert.ok(fixtureData.transfer>100&&await count(1)===fixtureData.transfer);
  assert.equal(await count(4),0);
  await click("#ddK1");await click("#ddLocate");await click("#ddOld");await click("#ddNew");await click("#ddHighlight");
  await click("#ddKeep");assert.ok(await p.isEnabled("#ddRevert"));
  const pos=await p.textContent("#ddIndex");await click("#ddNext");assert.notEqual(await p.textContent("#ddIndex"),pos);
  await click("#ddPrev");await click("#ddRevert");assert.ok(await p.isDisabled("#ddClear"));
  await p.selectOption("#ddChoice","0");await close("Apply");
  assert.ok(await state()===original);assert.ok(await p.isVisible("#daDecisions"));
  await open();assert.equal(await p.inputValue("#ddChoice"),"0");
  await click("#ddClear");await close("Cancel");await open();assert.equal(await p.inputValue("#ddChoice"),"0");
  await click("#ddKeepAll");await close("Apply");assert.ok(await state()===original);
  await click("#daAccept");
  const mismatch=await ev(()=>{
    const old=districtData.demo(),ids=districtData.graph(old.items),d=districtData.read(districts.settings());
    const countries=new Map(d.items.map(t=>[t.id,t.color])),parents=districtData.graph(d.items).root;
    let n=0;
    for(let i=0;i<old.grid.length;i++)if(countries.get(parents[d.grid[i]])!==ids.byId.get(ids.root[old.grid[i]])?.color)n++;
    return n;
  });
  assert.equal(mismatch,0);await click("#daUndo");assert.ok(await state()===original);
  await upload("same");await open();assert.equal(await count(1),0);assert.ok(await p.isHidden("#ddDetail"));await close("Cancel");await click("#daReject");
  await upload("holes");await click("#daExtend");await open();assert.equal(await count(3),8);
  await click("#ddK3");await click("#ddKeep");await close("Apply");
  await click("#daExtend");assert.ok(await p.isHidden("#daDecisions"));await click("#daReject");
  await upload("recolour");await open();assert.equal(await count(4),8);
  await click("#ddK4");await click("#ddKeepAll");await click("#ddK4");
  assert.ok(await p.isDisabled("#ddRevert"));await close("Cancel");await click("#daReject");
  assert.ok(await state()===original);assert.deepEqual(errors,[]);
  await p.close();
 }
}finally{await browser.close()}
