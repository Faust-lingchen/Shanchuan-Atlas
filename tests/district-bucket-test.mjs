// The bucket uses actual owner IDs, even when the paint on screen is identical.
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
    // A connected patch inside a closed ring with a diagonal bridge, plus
    // a locked enclave, sibling provinces and an unassigned pocket.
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
    rect(-65,-65,65,65,2);rect(-48,-48,48,48,3);rect(-40,-40,40,40,2);
    rect(41,41,48,48,2);
    rect(-30,-29,-21,-20,6);rect(20,20,31,31,0);
    rect(20,-27,30,-17,7);rect(-30,21,-20,31,8);
    const a=d.items.find(o=>o.id===2),b=d.items.find(o=>o.id===3);
    a.color=b.color;d.items.find(o=>o.id===6).locked=true;
    Object.assign(d,districtData.serialize(grid));d.active=1;
    return {x,y,doc};
  });
  await open(scene.doc);await view("edit");
  const {x,y}=scene;
  const pos=(dx,dy)=>ev(([x,y])=>{const r=canvas.getBoundingClientRect();return [r.x+x*r.width/w,r.y+y*r.height/h]},[x+dx,y+dy]);
  const tap=async(dx,dy,mods={})=>p.mouse.click(...await pos(dx,dy),mods);
  const sample=()=>ev(([x,y])=>{
    const g=districtData.read(districts.settings()).grid;
    return [[0,0],[53,0],[44,0],[-25,-25],[25,25],[25,-22],[-25,26]].map(([a,b])=>g[(y+b)*w+x+a]);
  },[x,y]);
  const use=async n=>{await p.selectOption("#daTarget",String(n));await click('[data-dtool="fill"]')};
  const code=()=>ev(()=>districts.settings().code);
  const base=await code();
  await press("g");assert.equal(await p.getAttribute('[data-dtool=fill]',"aria-pressed"),"true");
  assert.deepEqual(await sample(),[2,2,3,6,0,7,8]);
  await click("#daProtect");await tap(0,0);assert.equal((await code())===base,true);
  await tap(25,25);assert.deepEqual(await sample(),[2,2,3,6,1,7,8]);
  await press("Control+z");await click("#daProtect");
  await use(1);await p.keyboard.down("Shift");await tap(0,0);await p.keyboard.up("Shift");
  await p.waitForSelector("#daCompare[open]");
  assert.equal((await code())===base,true);
  assert.match(await p.textContent("#daCompareText"),/云脊王国.*西岬联盟/);
  await click("#daCompareQuit");assert.equal((await code())===base,true);
  await click("#daFillReview");await tap(0,0);await click("#daCompareOK");
  assert.deepEqual(await sample(),[1,2,3,6,0,7,8]);
  assert.equal(await ev(original=>{
    const a=districtData.read(original).grid,b=districtData.read(districts.settings()).grid;
    let count=0;
    for(let i=0;i<b.length;i++)if(a[i]!==b[i]){
      if(a[i]!==2||b[i]!==1||!mask[i])return -1;
      count++;
    }
    return count;
  },scene.doc.studio.districts),81*81-100-144-2*121);
  await click("#daFillReview");await tap(0,0);
  await press("Control+z");assert.equal((await code())===base,true);
  await press("Control+y");assert.deepEqual(await sample(),[1,2,3,6,0,7,8]);
  await press("Control+z");await use(1);await tap(0,0);
  assert.deepEqual(await sample(),[1,2,3,6,0,7,8]);
  await tap(-25,-25);assert.equal((await sample())[3],6);
  await tap(53,0,{button:"right"});
  assert.equal(await p.inputValue("#daTarget"),"2");
  assert.equal(await p.getAttribute('[data-dtool=fill]',"aria-pressed"),"true");
  await tap(0,0);assert.equal((await code())===base,true);
  await use(6);await tap(0,0);assert.equal((await code())===base,true);
  await click('[data-scope="province"]');await use(7);await tap(0,0);
  assert.equal((await code())===base,true);
  await tap(-25,26);assert.deepEqual(await sample(),[2,2,3,6,0,7,7]);
  await press("Control+z");await click('[data-scope="country"]');await use(3);
  await tap(25,-22);assert.equal((await code())===base,true);
  await click('[data-scope="auto"]');await use(3);await tap(25,-22);
  assert.deepEqual(await sample(),[2,2,3,6,0,3,8]);
  await press("Control+z");assert.equal((await code())===base,true);
  const ocean=await ev(()=>mask.indexOf(0));
  assert.equal(await ev(i=>districtOps.flood(new Uint16Array(mask.length),i,1),ocean),0);
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
