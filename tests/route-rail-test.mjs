import {chromium} from "playwright";
import assert from "node:assert/strict";
const browser=await chromium.launch({channel:"chrome",headless:true});
const stops=[[316,257],[613,351],[480,234],[391,439],[554,315]];
try {
  for(const lang of ["",".en"]){
    const p=await browser.newPage({viewport:{width:1580,height:950}});
    const ev=(fn,arg)=>p.evaluate(fn,arg),click=id=>p.click("#"+id,{timeout:10000});
    const errors=[],network=()=>ev(()=>routes.settings().items);
    const run=async()=>{
      await click("rbStart");
      await p.waitForSelector("#rbResults",{state:"visible",timeout:90000});
    };
    const open=async()=>{await click("rbOpen");await click("rbRail");};
    await p.context().setOffline(true);
    p.on("pageerror",e=>{errors.push(e.message);console.error(e.stack);});
    await p.goto(new URL("../dist/Shanchuan-Atlas-v4.12.0"+lang+".html#rail",import.meta.url).href);
    await p.waitForSelector("#rbStart",{timeout:90000});
    await ev(()=>{$("autoSave").checked=false;clearTimeout(saveTimer);hint("");});
    const original=await network();
    assert.equal(original.length,4);
    assert.equal(await p.getAttribute("#rbRegional","aria-pressed"),"true");
    await run();
    assert.deepEqual(await network(),original);
    assert.equal(await p.locator("#rbRows input:checked").count(),1);
    const itinerary=()=>ev(()=>[...$("rbItinerary").querySelectorAll("b")].map(b=>Number(b.textContent)));
    const order=await itinerary();
    assert.equal(order[0],1);assert.equal(order.at(-1),1);
    assert.deepEqual(order.slice(0,-1).sort(),[1,2,3,4,5]);
    assert.notDeepEqual(order,[1,2,3,4,5,1]);
    await click("rbNone");assert(await p.isDisabled("#rbApply"));await click("rbAll");
    await click("rbBack");assert.deepEqual(await network(),original);
    await run();
    assert.deepEqual(await itinerary(),order);
    const profiles=p.locator("#rbProfiles button");
    assert(await profiles.count()>=2);
    await profiles.last().click();
    const chosen=await itinerary();
    await p.selectOption("#rbGrade","fast");
    await click("rbApply");
    const regions=await network(),loop=regions.at(-1);
    assert.deepEqual(regions.slice(0,-1),original);
    assert.equal(loop.kind,"rail");assert.equal(loop.grade,"fast");
    assert.deepEqual(loop.points[0],loop.points.at(-1));
    assert.deepEqual(loop.points.filter(q=>stops.some(pt=>String(pt)===String(q))),chosen.map(i=>stops[i-1]));
    assert(await ev(stops=>{
      const lines=routes.settings().items,o=lines.at(-1),id=o.id;
      const edge={regional:true,stops,contacts:[],center:[450,320],radius:180};
      const via=stops.map(pt=>({id,pos:o.points.findIndex(q=>String(q)===String(pt))}));
      const reaches=(a,b)=>routePath.shortest(lines,"rail",a,b)?.length>0;
      return routes.svg().includes('data-kind="rail"')&&routePlanner.safe(o,{land:mask,W:w,H:h})&&
        roadOptions.validLoop(edge,o)&&via.slice(1).every(v=>reaches(v,via[0])&&reaches(via[0],v));
    },stops));
    const doc=await ev(()=>packProject());
    assert.deepEqual(doc.studio.routes.items,regions);
    await p.keyboard.press("Control+z");assert.deepEqual(await network(),original);
    await p.keyboard.press("Control+y");assert.deepEqual(await network(),regions);
    await p.keyboard.press("Control+z");
    await open();await click("rbRing");await click("rbSample");await run();
    const fixed=await ev(()=>[...$("rtHandles").querySelectorAll("circle[fill='#037d72']")].map(c=>[+c.getAttribute("cx"),+c.getAttribute("cy")]));
    assert.equal(fixed.length,2);assert.deepEqual(await network(),original);
    await click("rbApply");
    const rings=await network(),ring=rings.at(-1);
    assert.equal(rings.length,5);assert.equal(ring.kind,"rail");
    assert.deepEqual(ring.points[0],ring.points.at(-1));
    for(const pt of fixed)for(const line of [ring,rings[1]])assert(line.points.some(q=>String(q)===String(pt)));
    for(const i of [0,2,3])assert.deepEqual(rings[i],original[i]);
    assert.equal(rings[1].works[0].kind,"bridge");
    assert(await ev(()=>{
      const arr=routes.settings().items,o=arr.at(-1);
      return routePlanner.safe(o,{land:mask,W:w,H:h})&&routePath.shortest(arr,"rail",{id:2,pos:0},{id:o.id,pos:0})?.length>0;
    }));
    await p.keyboard.press("Control+z");assert.deepEqual(await network(),original);
    await open();await click("rbSample");
    assert.equal(await p.inputValue("#rbStrategy"),"trunk");
    await p.selectOption("#rbStrategy","cost");await p.selectOption("#rbRailType","fast");await run();
    const n=await p.locator("#rbRows input:checked").count();
    assert(n>=6);assert.deepEqual(await network(),original);
    await click("rbApply");const net=await network();
    assert.equal(net.length,n+4);assert(net.slice(4).every(o=>o.kind==="rail"&&o.grade==="fast"));
    assert(await ev(()=>{
      const arr=routes.settings().items,ports=[[303,498],[480,234],[628,474],[316,257],[554,315],[613,351],[391,439]];
      const pins=ports.map(xy=>routePath.candidates(arr.filter(o=>o.kind==="rail"),xy)[0]);
      return pins.every(v=>v.d<.001)&&pins.slice(1).every(v=>routePath.shortest(arr,"rail",pins[0],v)?.length>0);
    }));
    await p.keyboard.press("Control+z");assert.deepEqual(await network(),original);
    await ev(()=>{
      const field={W:160,H:100,land:new Uint8Array(16000).fill(1),meters:new Float32Array(16000)};
      const make=(kind,id,y)=>({...routeArt.fresh(kind,id),points:[[10,y],[130,y]]});
      const state={field,kind:"rail",reuse:true,items:[make("road",1,20),make("rail",2,60)],pins:[{xy:[60,20],name:"A"},{xy:[75,60],name:"B"}],multi:true};
      const tasks=roadGrowth.prepare(state);
      if(state.roads.length!==1||state.roads[0].kind!=="rail"||!tasks.some(t=>t.hit?.id===2&&t.i===0)||tasks.some(t=>t.hit?.id===1))throw Error("mixed railway and road");
      const pts=[[40,30],[80,50],[40,50],[80,30],[40,30]];
      const edge={regional:true,stops:pts.slice(0,-1),contacts:[],center:[60,40],radius:20};
      if(roadOptions.validLoop(edge,{...make("rail",3,60),points:pts}))throw Error("crossed route");
      if(roadOptions.validLoop(edge,{...make("rail",3,60),points:[pts[0],pts[1],pts[2],pts[0]]}))throw Error("missing stop");
      const pins=pts.slice(0,-1).map((xy,i)=>({name:String(i),xy}));
      if(railCircuit.plan({...state,pins},[]).length)throw Error("disconnected route");
    });
    // Existing city labels must not appear a second time above the numbered pins.
    await ev(stops=>{
      studio.places.items=[...stops,[303,498],[628,474],[416,252]].map(([x,y],i)=>
        placeArt.make({x,y,kind:i===1?"capital":"city",size:9,name:"Town "+i}));
      studio.places.visible=true;placeSheet.refresh();routes.refresh();
    },stops);
    await open();await click("rbRegional");await click("rbNearby");
    assert.equal(await p.locator("#rbPins button").count(),6);
    assert.match(await p.locator("#rbPins button").first().textContent(),/Town 1/);
    await click("rbNearby");await click("rbNearby");
    assert.equal(await p.locator("#rbPins button").count(),8);
    assert(await p.isHidden("#rbNearby"));
    assert.equal(await p.locator("#rtHandles text").count(),8);
    assert(await ev(()=>{
      const boxes=selector=>[...document.querySelectorAll(selector)].map(o=>o.getBoundingClientRect());
      const pins=boxes("#rtHandles circle"),names=boxes("#rtHubs text");
      return pins.length===8&&names.length>0&&!names.some(a=>pins.some(b=>
        a.left<b.right&&b.left<a.right&&a.top<b.bottom&&b.top<a.bottom));
    }));
    await ev(()=>{while($("rbPins").children.length>2)$("rbPins").lastElementChild.click()});
    assert(await p.isDisabled("#rbStart"));
    await click("rbRoad");assert(await p.isHidden("#rbRegional"));assert(await p.isEnabled("#rbStart"));
    await click("rbExit");assert.deepEqual(await network(),original);
    await p.setInputFiles("#file",{name:"regional.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(doc))});
    await p.waitForFunction(()=>!!model&&!worker&&routes.settings().items.length===5,null,{timeout:60000});
    assert.deepEqual(await network(),regions);assert.deepEqual(errors,[]);
    console.log(lang||"zh","OK regional rail, city junctions, fast rail, undo, SVG and project roundtrip");
    await p.close();
  }
}finally{await browser.close();}
