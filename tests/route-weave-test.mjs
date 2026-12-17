import {chromium} from "playwright";
import assert from "node:assert/strict";
const browser=await chromium.launch({channel:"chrome",headless:true});
try{
  const p=await browser.newPage({viewport:{width:1470,height:910}}),errors=[];
  p.on("pageerror",e=>errors.push(e.message));
  await p.context().setOffline(true);
  const click=id=>p.click("#"+id,{timeout:9000});
  await p.goto(new URL("../dist/Shanchuan-Atlas-v4.12.0.html#national",import.meta.url).href);
  await p.waitForSelector("#rbStart",{timeout:90000});
  await p.evaluate(()=>{$("autoSave").checked=false;clearTimeout(saveTimer);});
  const run=async()=>{
    await click("rbStart");await p.waitForFunction(()=>$("rbBusy").hidden,null,{timeout:100000});
    assert(await p.isEnabled("#rbApply"));assert.match(await p.textContent("#rbGroups"),/已全部连通/);
  };
  const pins=()=>p.locator("#rbPins button").count();
  const links=()=>p.locator("#rbRows .rbRow").filter({hasText:"补环"}).count();
  const analyze=kind=>p.evaluate(kind=>{
    const lines=routes.settings().items.filter(o=>o.kind===kind);
    const towns=studio.places.items.map(o=>[o.x,o.y]);
    const hits=towns.map(q=>routePath.candidates(lines,q)[0]).filter(v=>v?.d<.0001);
    const lengths=routePath.matrix(lines,kind,hits);
    const stationPairs=new Set();
    for(const o of lines){
      const ids=o.points.map(a=>towns.findIndex(q=>routeArt.same(q,a))).filter(i=>i>=0);
      for(let j=1;j<ids.length;j++)stationPairs.add([ids[j-1],ids[j]].sort().join("/"));
    }
    const safe=lines.every(o=>routePlanner.safe(o,{W:w,H:h,land:mask}));
    if(lengths.some(row=>row.some(t=>!Number.isFinite(t))))throw Error("Disconnected");
    for(const i of [0,2,hits.length-1])for(const j of [1,3,hits.length-2]){
      const pair=routePath.shortest(lines,kind,hits[i],hits[j]);
      if(Math.abs(pair.length-lengths[i][j])>.001)throw Error("Shortest path mismatch");
    }
    return {count:hits.length,pairs:[...stationPairs],sum:lengths.flat().reduce((a,b)=>a+b,0),
      tiers:[...new Set(lines.map(o=>o.netTier))],safe,refs:lines.filter(o=>o.ref).length};
  },kind);
  assert.equal(await pins(),32);assert(await p.isHidden("#rbStationsRow"));assert(await p.isVisible("#rbLinksRow"));
  assert.match(await p.textContent("#rbNationDetail"),/城市群 [1-9]/);
  await p.selectOption("#rbLinks","0");await run();assert.equal(await links(),0);
  await click("rbApply");
  const tree=await analyze("road");assert.equal(tree.pairs.length,31);
  const untouched=await p.evaluate(()=>routes.settings().items);
  await click("rbOpen");await click("rbNational");await p.selectOption("#rbLinks","3");
  assert(await p.isDisabled("#rbReuse"));assert(await p.isChecked("#rbReuse"));
  await run();const retrofit=await links();assert(retrofit>0&&retrofit===await p.locator("#rbRows .rbRow").count());
  await click("rbApply");const improved=await analyze("road");
  assert(improved.sum<tree.sum&&improved.count===tree.count);
  assert.deepEqual(await p.evaluate(n=>routes.settings().items.slice(0,n),untouched.length),untouched);
  await click("rtUndo");assert.deepEqual(await p.evaluate(()=>routes.settings().items),untouched);
  await click("rtUndo");await click("rbOpen");await click("rbNational");
  await p.selectOption("#rbLinks","2");await run();const dense=await links();
  await click("rbBack");await p.selectOption("#rbLinks","1");await run();
  const n=await links();assert(n>0&&n<=dense);
  await p.locator("#rbRows .rbRow").filter({hasText:"补环"}).first().locator("button").click();
  assert.match(await p.textContent("#rbInfo"),/绕行系数 .+×/);
  await click("rbApply");
  const road=await analyze("road");assert(road.count===32&&road.safe&&road.pairs.length===31+n&&road.sum<tree.sum);
  await click("rbOpen");await click("rbNational");await click("rbRail");
  assert(await p.isHidden("#rbLinksRow"));assert(await p.isVisible("#rbStationsRow"));
  const stations=await pins();assert(stations>5&&stations<24);
  await p.selectOption("#rbStations","all");assert.equal(await pins(),32);
  await click("rbRoad");assert.equal(await pins(),32);
  await click("rbRail");await p.selectOption("#rbStations","hubs");assert.equal(await pins(),stations);
  await run();await click("rbApply");await click("rtPan");
  const train=await analyze("rail");
  assert(train.count===stations&&train.safe&&train.tiers.length>1&&train.refs>0);
  assert(train.pairs.filter(q=>!road.pairs.includes(q)).length>train.pairs.length/2);
  const original=await p.evaluate(()=>routes.settings().items);
  const testScale=k=>p.evaluate(k=>{
    routes.paint(k);
    return {count:$("rtLayer").querySelectorAll("[data-route-ref]").length,
      faded:$("rtLayer").querySelectorAll("[data-route][opacity]").length};
  },k);
  const close=await testScale(6),far=await testScale(.5);
  assert(close.count===train.refs+road.refs&&far.count<close.count&&far.faded>0&&!close.faded);
  await p.uncheck("#rtHierarchy");assert.deepEqual(await testScale(.5),close);
  await p.check("#rtHierarchy");
  assert.deepEqual(await p.evaluate(()=>routeArt.read(routes.settings()).items),original);
  assert.deepEqual(await p.evaluate(()=>routes.settings().items),original);
  assert.equal(await p.evaluate(()=>(routes.markup().match(/data-route-ref=/g)||[]).length),close.count);
  assert.deepEqual(errors,[]);
  console.log({n,dense,stations,far,close});
}finally{await browser.close()}
