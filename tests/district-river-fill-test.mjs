import {chromium} from "playwright";
import assert from "node:assert/strict";
const browser=await chromium.launch({channel:"chrome",headless:true});
try{
  const p=await browser.newPage({viewport:{width:1520,height:950},acceptDownloads:true});
  p.setDefaultTimeout(12000);
  const errors=[];p.on("pageerror",e=>{console.error(e.stack);errors.push(e.message)});
  const ev=(f,a)=>p.evaluate(f,a),click=s=>p.click(s),press=k=>p.keyboard.press(k);
  const view=k=>click('[data-dview="'+k+'"]');
  const open=async doc=>{
    await ev(d=>{model=null;return openDocument(d,"layouts.json")},doc);
    await p.waitForFunction(()=>!!model&&!worker&&!dirtyMap,null,{timeout:90000});
    if(await ev(()=>pane!=="districts"||$("propertyPanel").inert))await click("[data-pane=districts]");
    await view("letter");
  };
  await p.context().setOffline(true);
  await p.goto(new URL("../dist/Shanchuan-Atlas-v4.11.0.html#districts",import.meta.url).href);
  await p.waitForSelector("#daPresets button",{timeout:90000});
  await ev(()=>{$("autoSave").checked=false;clearTimeout(saveTimer);hint("")});
  const scene=await ev(async()=>{
    const doc=await packProject(),d=doc.studio.districts,{grid}=districtData.read(d);
    let x,y;
    outer:for(let cy=170;cy<h-155;cy+=8)for(let cx=205;cx<w-150;cx+=8){
      if(!mask[cy*w+cx])continue;
      let solid=true;
      for(let j=-66;j<=66;j++){
        const first=(cy+j)*w+cx-66;
        if(mask.subarray(first,first+133).includes(0)){solid=false;break;}
      }
      if(solid){x=cx;y=cy;break outer;}
    }
    if(!x)throw Error("No inland test site");
    const rect=(x1,y1,x2,y2,id)=>{
      for(let j=y1;j<=y2;j++)grid.fill(id,(j+y)*w+x+x1,(j+y)*w+x+x2+1);
    };
    rect(-66,-66,66,66,1);rect(-48,-48,47,47,2);
    rect(-34,-8,-27,0,6);d.items.find(o=>o.id===6).locked=true;
    Object.assign(d,districtData.serialize(grid));d.active=1;
    return {x,y,doc};
  });
  await open(scene.doc);await view("edit");
  const {x,y}=scene;
  const river=async(gap=false)=>ev(([x,y,gap])=>{
    const path=[[-8,gap?-42:-62],[-10,-38],[10,-18],[1,0],[-9,21],[10,42],[7,62]].map(([dx,dy])=>[x+dx,y+dy]);
    model.rivers=[{...model.rivers[0],id:1,path,discharge:196,flux:path.map((v,i)=>i*30+16),sink:"inland",parent:0}];
    $("streams").checked=true;districts.water();
    zoom=5.5/lastFitScale;
    left=(w/2-x)*5.5;topY=(h/2-y)*5.5;applyZoom();hint("");
  },[x,y,gap]);
  await river();
  const pos=(dx,dy)=>ev(([x,y])=>{const r=canvas.getBoundingClientRect();return [r.x+x*r.width/w,r.y+y*r.height/h]},[x+dx,y+dy]);
  const tap=async(dx,dy)=>p.mouse.click(...await pos(dx,dy));
  const aim=async(dx,dy)=>p.mouse.move(...await pos(dx,dy));
  const code=()=>ev(()=>districts.settings().code);
  const base=await code();
  const path=()=>ev(()=>JSON.stringify(model.rivers));
  const channel=await path();
  const hover=async(dx,dy)=>{
    await aim(dx,dy);
    await p.waitForSelector("#daFillGlow:not([hidden])");
  };
  const blocked=async(dx,dy,pattern)=>{
    await aim(dx,dy);await p.waitForSelector("#daFillStatus[data-blocked]:not([hidden])");
    assert.match(await p.textContent("#daFillStatus"),pattern);
    assert.equal(await p.isVisible("#daFillGlow"),false);
  };
  const states=()=>ev(([x,y])=>{
    const g=districtData.read(districts.settings()).grid;
    return [[-19,0],[21,0],[-30,-4],[-55,0]].map(([dx,dy])=>g[(y+dy)*w+x+dx]);
  },[x,y]);
  await press("g");
  assert.equal(await p.isChecked("#daHoverFill"),true);
  assert.equal(await p.isChecked("#daRiverFill"),false);
  await hover(-20,4);
  assert.equal(await ev(()=>$("daFillGlow").width),96);
  assert.ok(await code()===base);
  await click("#daRiverFill");
  await hover(-20,4);
  assert.match(await p.textContent("#daFillStatus"),/沿河填充.*→.*km²/);
  assert.ok(await code()===base);
  const pixels=()=>ev(()=>{
    const layer=$("daFillGlow"),ctx=layer.getContext("2d"),{width,height}=layer;
    const data=ctx.getImageData(0,0,width,height).data;
    const left=Math.round(parseFloat(layer.style.left)*w/100),top=Math.round(parseFloat(layer.style.top)*h/100);
    const painted=[];
    for(let i=0;i<width*height;i++)if(data[i*4+3])painted.push((top+Math.floor(i/width))*w+left+i%width);
    return painted.sort((a,b)=>a-b);
  });
  const west=await pixels();
  await hover(22,0);
  const east=await pixels();
  assert.equal(west.length+east.length,96*96-8*9);
  assert.equal(new Set([...west,...east]).size,west.length+east.length);
  await p.mouse.move(1,1);assert.equal(await p.isVisible("#daFillGlow"),false);
  await click("#daProtect");await blocked(-20,5,/仅填空白/);
  await tap(-20,5);assert.ok(await code()===base);await click("#daProtect");
  await blocked(-30,-5,/锁定/);
  await click("#streams");await blocked(-20,0,/河流/);await tap(-20,0);assert.ok(await code()===base);
  await click("#streams");
  await hover(-20,4);await p.keyboard.down("Shift");await tap(-20,4);await p.keyboard.up("Shift");
  await p.waitForSelector("#daCompare[open]");assert.ok(await code()===base);
  await click("#daCompareQuit");assert.ok(await code()===base);
  await ev(()=>{$("weight").value=240;districts.water()});
  await hover(-20,4);assert.deepEqual(await pixels(),west);
  await tap(-20,4);assert.deepEqual(await states(),[1,2,6,1]);
  assert.equal(await path(),channel);
  assert.equal(await p.isVisible("#daFillGlow"),false);
  const changed=await ev(async original=>{
    const before=districtData.read(original).grid,doc=await packProject();
    const after=districtData.read(doc.studio.districts).grid,ids=[];
    for(let i=0;i<before.length;i++)if(before[i]!==after[i])ids.push(i);
    return ids;
  },scene.doc.studio.districts);
  assert.deepEqual(changed,west);
  await press("Control+z");assert.ok(await code()===base);
  await press("Control+y");assert.deepEqual(await states(),[1,2,6,1]);
  await press("Control+z");assert.ok(await code()===base);
  await press("g");await river(true);
  await blocked(-19,6,/未隔开/);await tap(-19,6);
  assert.ok(await code()===base);
  await click("#daHoverFill");await aim(-19,3);await p.waitForTimeout(300);
  assert.equal(await p.isVisible("#daFillStatus"),false);
  await river();await tap(22,3);assert.deepEqual(await states(),[2,1,6,1]);
  await press("Control+z");await press("g");await click("#daHoverFill");
  await hover(23,1);await press("Escape");assert.equal(await p.isVisible("#daFillGlow"),false);
  assert.ok(await code()===base);
  assert.deepEqual(errors,[]);
  console.log("River boundaries, exact hover, review, history, protection and gaps passed",west.length,east.length);
}finally{await browser.close();}
