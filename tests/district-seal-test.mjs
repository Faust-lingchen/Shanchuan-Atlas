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
  await p.goto(new URL("../dist/Shanchuan-Atlas-v4.12.0.html#districts",import.meta.url).href);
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
    const path=[[-8,gap?-42:-62],[-10,-38],[10,-18],[1,0],[-9,21],[10,42],[7,gap===2?43:62]].map(([dx,dy])=>[x+dx,y+dy]);
    model.rivers=[{...model.rivers[0],id:1,path,discharge:196,flux:path.map((v,i)=>i*30+16),sink:"inland",parent:0}];
    $("streams").checked=true;districts.water();
    zoom=5.5/lastFitScale;
    left=(w/2-x)*5.5;topY=(h/2-y)*5.5;applyZoom();hint("");
  },[x,y,gap]);
  await river(1);
  const pos=(dx,dy)=>ev(([x,y])=>{const r=canvas.getBoundingClientRect();return [r.x+x*r.width/w,r.y+y*r.height/h]},[x+dx,y+dy]);
  const tap=async(dx,dy)=>p.mouse.click(...await pos(dx,dy));
  const aim=async(dx,dy)=>p.mouse.move(...await pos(dx,dy));
  const code=()=>ev(()=>districts.settings().code);
  const base=await code();
  const path=()=>ev(()=>JSON.stringify(model.rivers));
  const channel=await path();
  const pins=()=>p.locator("#daGapLayer [data-gap]").count();
  const waitPin=()=>p.waitForSelector("#daGapLayer [data-gap]");
  const glow=()=>p.waitForSelector("#daSealGlow:not([hidden])");
  const pixels=()=>ev(()=>{
    const layer=$("daSealGlow"),ctx=layer.getContext("2d"),{width,height}=layer;
    const data=ctx.getImageData(0,0,width,height).data;
    const col=Math.round(parseFloat(layer.style.left)*w/100),row=Math.round(parseFloat(layer.style.top)*h/100);
    const ids=[];
    for(let i=0;i<width*height;i++)if(data[4*i+3])ids.push((row+Math.floor(i/width))*w+col+i%width);
    return ids;
  });
  const changed=()=>ev(async original=>{
    const before=districtData.read(original).grid,doc=await packProject();
    const after=districtData.read(doc.studio.districts).grid,ids=[];
    for(let i=0;i<before.length;i++)if(before[i]!==after[i]){
      if(before[i]!==2||after[i]!==1||!mask[i])return [];
      ids.push(i);
    }
    return ids;
  },scene.doc.studio.districts);
  await press("g");await click("#daRiverFill");await tap(-21,0);await waitPin();
  await click("#daSealOpen");await glow();
  const west=await pixels();
  await tap(20,4);await glow();
  const east=await pixels();
  assert.ok(west.length>3500&&east.length>3500);
  assert.equal(west.length+east.length,96*96-8*9);
  assert.equal(new Set([...west,...east]).size,west.length+east.length);
  assert.ok(await code()===base);
  await click("#daProtect");
  await p.waitForFunction(()=>$("daSealStatus").textContent.includes("仅填空白"));
  assert.equal(await p.isDisabled("#daSealConfirm"),true);
  await click("#daProtect");await glow();
  await press("Escape");assert.equal(await p.isVisible("#daSealGlow"),false);
  assert.equal(await pins(),1);assert.ok(await code()===base);
  await click("#daSealOpen");await glow();await tap(-21,1);await glow();
  await click("#daSealConfirm");
  assert.equal(await pins(),0);assert.deepEqual(await changed(),west);
  assert.equal(await path(),channel);
  await press("Control+z");assert.ok(await code()===base);
  await press("Control+y");assert.deepEqual(await changed(),west);
  await press("Control+z");await river(2);
  await tap(-22,2);await waitPin();assert.equal(await pins(),2);
  await click("#daSealOpen");
  await p.waitForFunction(()=>$("daSealStatus").textContent.includes("仍然相通"));
  assert.equal(await p.isDisabled("#daSealConfirm"),true);
  await click("#daGapNext");await click("#daSealToggle");await glow();
  const group=await pixels();assert.ok(group.length>3500);
  await click("#daSealToggle");await p.waitForFunction(()=>$("daSealConfirm").disabled);
  await click("#daSealAll");await glow();assert.deepEqual(await pixels(),group);
  await click("#daSealConfirm");assert.deepEqual(await changed(),group);
  await press("Control+z");assert.ok(await code()===base);
  // Clip both the original search and the temporary barrier to this rectangle.
  await river(1);await click("[data-dtool=fill]");await p.check("#daRiverFill");
  await click("#daBoxStart");await aim(-24.5,-46.5);await p.mouse.down();
  await p.mouse.move(...await pos(25.5,22.5),{steps:8});await p.mouse.up();
  assert.equal(await p.textContent("#daBoxReadout"),"51 × 70");
  await tap(-18,0);await waitPin();await click("#daSealOpen");await glow();
  const clipped=await pixels(),width=await ev(()=>w);
  assert.ok(clipped.length>1000&&clipped.length<west.length);
  for(const i of clipped){
    const dx=i%width-x,dy=Math.floor(i/width)-y;
    assert.ok(dx>=-25&&dx<=25&&dy>=-47&&dy<=22);
  }
  await tap(37,0);assert.deepEqual(await pixels(),clipped);
  await click("#daSealConfirm");assert.deepEqual(await changed(),clipped);
  await press("Control+z");assert.ok(await code()===base);
  assert.equal(await p.isVisible("#daBoxLayer"),true);
  // A one-cell opening in a painted loop, independent of rivers.
  await ev(([doc,x,y])=>{
    const d=doc.studio.districts,{grid}=districtData.read(d);
    for(let j=-26;j<=26;j++)for(let k=-26;k<=26;k++){
      if(Math.max(Math.abs(j),Math.abs(k))>=23&&!(k===0&&j<0))grid[(y+j)*w+x+k]=1;
    }
    Object.assign(d,districtData.serialize(grid));
    model=null;return openDocument(doc,"loop.json");
  },[scene.doc,x,y]);
  await p.waitForFunction(()=>!!model&&!worker&&!dirtyMap);
  await view("edit");await river();
  assert.equal(await p.isVisible("#daBoxLayer"),false);
  const loop=await code();
  await click("[data-dtool=fill]");await click("#daGapCheck");await tap(0,-14);await waitPin();
  assert.match(await p.textContent("#daGapTitle"),/边界窄口.*1 格/);
  assert.ok(await code()===loop);
  await click("#daSealOpen");await glow();
  const inside=await pixels();assert.ok(inside.length>=45*45&&inside.length<46*46);
  await click("#daSealConfirm");assert.ok(await code()!==loop);
  await press("Control+z");assert.ok(await code()===loop);
  assert.deepEqual(errors,[]);
  console.log("One or two seals, preview, protection, bank switching, undo, hand-drawn loop",west.length,east.length,inside.length);
}finally{await browser.close();}
