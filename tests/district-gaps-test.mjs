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
  await press("g");await click("#daRiverFill");
  await aim(-20,0);await p.waitForSelector("#daFillStatus[data-blocked]:not([hidden])");
  await tap(-20,0);await waitPin();
  assert.equal(await pins(),1);
  assert.match(await p.textContent("#daGapTitle"),/河道与边界/);
  assert.equal(await p.getAttribute("#daGapCheck","aria-pressed"),"true");
  assert.ok(await code()===base);assert.equal(await path(),channel);
  await ev(()=>{$("weight").value=175;districts.water()});
  assert.equal(await pins(),1);
  const old=await ev(()=>zoom);
  await click("#daGapFocus");assert.ok(await ev(()=>zoom)>old);
  assert.equal(await pins(),1);
  const centered=()=>ev(()=>{
    const r=stage.getBoundingClientRect(),c=document.querySelector("#daGapLayer g:last-child circle").getBoundingClientRect();
    return Math.hypot(c.x+c.width/2-r.x-r.width/2,c.y+c.height/2-r.y-r.height/2)<2;
  });
  assert.ok(await centered());await press("Escape");
  assert.equal(await p.isVisible("#daGapDock"),false);
  assert.equal(await p.getAttribute("[data-dtool=fill]","aria-pressed"),"true");
  await river(2);await tap(-22,2);await waitPin();assert.equal(await pins(),2);
  const before=await p.textContent("#daGapTitle");
  await click("#daGapNext");assert.ok(await centered());
  assert.notEqual(await p.textContent("#daGapTitle"),before);
  await click("#daGapPrev");assert.ok(await centered());
  assert.equal(await p.textContent("#daGapTitle"),before);
  await click("#daGapQuit");assert.equal(await pins(),0);assert.ok(await code()===base);
  await river();await click("#daGapCheck");await tap(26,0);
  await p.waitForFunction(()=>$("daGapTitle").textContent.includes("未找到"));
  assert.equal(await pins(),0);assert.ok(await code()===base);
  await click("#daGapQuit");await tap(26,0);assert.ok(await code()!==base);
  await press("Control+z");assert.ok(await code()===base);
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
  const loop=await code();
  await click("[data-dtool=fill]");await click("#daGapCheck");await tap(0,-14);await waitPin();
  assert.match(await p.textContent("#daGapTitle"),/边界窄口.*1 格/);
  assert.ok(await code()===loop);
  const brush=await p.inputValue("#daBrush");
  await click("#daGapBrush");
  assert.equal(await p.inputValue("#daBrush"),"2");assert.equal(await pins(),1);
  assert.ok(await code()===loop);
  await aim(-3,-24);await p.mouse.down();await aim(1,-24);await press("Escape");await p.mouse.up();
  assert.ok(await code()===loop);
  assert.equal(await p.inputValue("#daBrush"),brush);
  await click("#daGapCheck");await tap(0,-14);await waitPin();await click("#daGapBrush");
  await aim(-3,-24);await p.mouse.down();await aim(3,-24);await p.mouse.up();
  assert.equal(await p.inputValue("#daBrush"),brush);
  assert.equal(await p.getAttribute("[data-dtool=fill]","aria-pressed"),"true");
  assert.equal(await pins(),0);
  assert.ok(await code()!==loop);
  await click("#daGapCheck");await tap(0,-14);
  await p.waitForFunction(()=>$("daGapTitle").textContent.includes("未找到"));
  await click("#daGapQuit");await press("Control+z");assert.ok(await code()===loop);
  await click("#daGapCheck");await tap(0,-14);await waitPin();
  await click("[data-dtool=brush]");
  assert.equal(await pins(),0);assert.equal(await p.isVisible("#daGapDock"),false);
  assert.ok(await code()===loop);
  assert.deepEqual(errors,[]);
  console.log("Automatic and manual checks, navigation, read-only scans and recovery passed");
}finally{await browser.close();}
