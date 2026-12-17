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
    rect(0,-21,0,21,3);rect(-34,-8,-27,0,6);d.items.find(o=>o.id===6).locked=true;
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
  await river();
  const pos=(dx,dy)=>ev(([x,y])=>{const r=canvas.getBoundingClientRect();return [r.x+x*r.width/w,r.y+y*r.height/h]},[x+dx,y+dy]);
  const tap=async(dx,dy)=>p.mouse.click(...await pos(dx,dy));
  const aim=async(dx,dy)=>p.mouse.move(...await pos(dx,dy));
  const code=()=>ev(()=>districts.settings().code);
  const base=await code();
  const tool=k=>click('[data-dtool="'+k+'"]');
  const drag=async(a,b,steps=8)=>{
    await aim(...a);await p.mouse.down();await p.mouse.move(...await pos(...b),{steps});await p.mouse.up();
  };
  const drawBox=async()=>{
    await click("#daBoxStart");
    await drag([15.5,15.5],[-14.5,-14.5]);
    assert.match(await p.textContent("#daBoxReadout"),/31 × 31/);
    assert.equal(await p.isVisible("#daBoxLayer"),true);
  };
  const delta=()=>ev(([d,x,y])=>{
    const before=districtData.read(d).grid,after=districtData.read(districts.settings()).grid;
    let total=0,left=0,right=0,escaped=0;
    for(let i=0;i<before.length;i++)if(before[i]!==after[i]){
      total++;
      const dx=i%w-x,dy=Math.floor(i/w)-y;
      if(Math.abs(dx)>15||Math.abs(dy)>15)escaped++;
      if(dx<0)left++;if(dx>0)right++;
    }
    return {total,left,right,escaped};
  },[scene.doc.studio.districts,x,y]);
  const undo=async()=>{
    await press("Control+z");assert.ok(await code()===base);
    assert.equal(await p.isVisible("#daBoxLayer"),true);
  };
  await tool("fill");await drawBox();
  await tap(30,0);assert.ok(await code()===base);
  await aim(-8,1);await p.waitForSelector("#daFillGlow:not([hidden])");
  assert.deepEqual(await ev(()=>[$("daFillGlow").width,$("daFillGlow").height]),[15,31]);
  await tap(-8,1);
  assert.deepEqual(await delta(),{total:465,left:465,right:0,escaped:0});
  await undo();
  await click("#daBoxStart");await aim(11,1);await p.mouse.down();await aim(33,24);await press("Escape");await p.mouse.up();
  assert.match(await p.textContent("#daBoxReadout"),/31 × 31/);
  await tool("brush");await ev(()=>{$("daBrush").value=32});
  await drag([-13,0],[32,9]);assert.equal((await delta()).escaped,0);assert.ok((await delta()).total>500);
  await undo();
  await tool("pull");await drag([0,0],[28,0]);assert.equal((await delta()).escaped,0);assert.ok((await delta()).total>0);
  await undo();
  await tool("smooth");await tap(0,0);assert.equal((await delta()).escaped,0);assert.ok((await delta()).total>0);
  await undo();
  await tool("poly");for(const v of [[-25,-25],[25,-25],[25,25],[-25,25]])await tap(...v);
  await press("Enter");assert.equal((await delta()).total,31*31);assert.equal((await delta()).escaped,0);
  await undo();
  await tool("lasso");await aim(-22,-22);await p.mouse.down();
  for(const v of [[22,-22],[22,22],[-22,22],[-22,-22]])await p.mouse.move(...await pos(...v),{steps:10});
  await p.mouse.up();assert.equal((await delta()).total,31*31);assert.equal((await delta()).escaped,0);
  await undo();
  await p.selectOption("#daTarget","2");await tool("erase");await drag([12,0],[25,8]);
  assert.ok((await delta()).total>0);assert.equal((await delta()).escaped,0);
  await undo();
  await click("#daManage summary");await click("#daNatural");await click("#daCompareOK");
  assert.ok((await delta()).total>0);assert.equal((await delta()).escaped,0);
  await undo();
  await click("#daBoxClear");assert.equal(await p.isVisible("#daBoxLayer"),false);
  await p.selectOption("#daTarget","1");await tool("fill");await tap(-8,1);
  assert.ok((await delta()).escaped>0);assert.ok((await delta()).right>0);
  await press("Control+z");assert.ok(await code()===base);
  await tool("select");await p.mouse.click(...await pos(23,0),{button:"right"});
  await click('[data-dcmd="box"]');await drag([10,10],[-10,-10]);
  assert.equal(await p.isVisible("#daBoxLayer"),true);
  await view("list");assert.equal(await p.isVisible("#daBoxLayer"),false);
  assert.deepEqual(errors,[]);
  console.log("Rectangular clip, disconnected fills, brush, eraser, pull, smooth, polygon, lasso, natural edges and undo passed");
}finally{await browser.close();}
