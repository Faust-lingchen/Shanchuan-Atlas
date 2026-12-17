import {chromium} from "playwright";
import assert from "node:assert/strict";
const browser=await chromium.launch({channel:"chrome",headless:true});
try{
 for(const lang of ["",".en"]){
  const p=await browser.newPage({viewport:{width:1580,height:930}});
  await p.context().setOffline(true);
  const ev=(f,a)=>p.evaluate(f,a),click=id=>p.click("#"+id,{timeout:9000}),net=()=>ev(()=>routes.settings().items);
  const errs=[];p.on("pageerror",e=>{errs.push(e.message);console.error(e.stack)});
  await p.goto(new URL("../dist/Shanchuan-Atlas-v4.12.0"+lang+".html#rail",import.meta.url).href);
  await p.waitForSelector("#rbStart",{timeout:85000});
  await ev(()=>{$("autoSave").checked=false;clearTimeout(saveTimer);hint("")});
  const status=()=>ev(()=>[$("rbSpine").textContent,$("rbGroups").textContent,$("rbNotice").textContent,$("hint").textContent]);
  const run=async()=>{
    await click("rbStart");await p.waitForFunction(()=>$("rbBusy").hidden,null,{timeout:105000});
    assert(await p.isVisible("#rbResults"),JSON.stringify(await status()));
  };
  const original=await net(),stopOrder=()=>ev(()=>[...$("rbItinerary").querySelectorAll("b")].map(b=>Number(b.textContent)));
  const rail=[[303,498],[480,234],[628,474],[316,257],[554,315],[613,351],[391,439]];
  const connected=(kind,pins)=>ev(({kind,pins})=>{
    const lines=routes.settings().items.filter(o=>o.kind===kind&&o.id>4);
    const targets=pins.map(xy=>routePath.candidates(lines,xy)[0]);
    return targets.every(t=>t?.d<.001&&routePath.shortest(lines,kind,targets[0],t)!=null);
  },{kind,pins});
  await click("rbNetwork");await click("rbClear");await click("rbSample");
  assert.equal(await p.inputValue("#rbStrategy"),"trunk");
  await run();
  const order=await stopOrder();
  assert(order.length>=4);assert.deepEqual(await net(),original);
  assert(await p.isVisible("#rbSpine"));assert(await p.locator("#rbRows input").count()<6);
  await p.locator("#rbProfiles button").last().click();assert.deepEqual(await stopOrder(),order);
  await click("rbApply");
  const result=await net(),spine=result[4];
  assert.equal(spine.ref,"R1");assert.equal(spine.kind,"rail");assert(await connected("rail",rail));
  assert.deepEqual(spine.points.filter(q=>rail.some(pt=>String(q)===String(pt))),order.map(n=>rail[n-1]));
  assert.deepEqual(result.slice(0,4),original);
  assert.equal(new Set(result.map(o=>o.ref)).size,result.length);
  assert(result.slice(5).every(o=>o.ref.startsWith("R1")));
  await p.keyboard.press("Control+z");assert.deepEqual(await net(),original);
  await p.keyboard.press("Control+y");assert.deepEqual(await net(),result);
  await p.keyboard.press("Control+z");
  await click("rbOpen");await click("rbSample");assert.equal(await p.inputValue("#rbStrategy"),"cost");
  await p.selectOption("#rbStrategy","trunk");await p.uncheck("#rbReuse");
  await p.click("#rbEndpoints summary");
  await p.selectOption("#rbFrom","0");await p.selectOption("#rbTo","2");
  assert(await ev(()=>$("rbTo").options[1].disabled&&$("rbFrom").value==="0"&&$("rbTo").value==="2"));
  await p.locator("#rbVia button").first().click();
  await run();
  const path=await stopOrder();assert.equal(path[0],1);assert.equal(path.at(-1),3);assert(path.includes(2));
  assert.deepEqual(await net(),original);
  const fixed=await ev(()=>[...$("rtHandles").querySelectorAll("circle[fill='#037d72']")].map(c=>[+c.getAttribute("cx"),+c.getAttribute("cy")]));
  assert(fixed.length>0);
  await p.locator("#rbRows input").first().uncheck();assert(await p.isDisabled("#rbApply"));
  await click("rbAll");assert(await p.isEnabled("#rbApply"));await click("rbApply");
  const roads=await net();
  assert.equal(roads[4].ref,"G1");assert.equal(roads[4].grade,"trunk");
  assert.deepEqual(roads.slice(0,4),original);
  assert.equal(new Set(roads.map(o=>o.ref)).size,roads.length);
  assert(await connected("road",[[303,498],[480,234],[625,477],[316,257],[554,315],[606,344],[391,439]]));
  for(const pt of fixed){
    assert(roads[4].points.some(q=>String(q)===String(pt)));
    assert(roads.slice(5).some(o=>o.points.some(q=>String(q)===String(pt))));
  }
  const doc=await ev(()=>packProject());
  await p.keyboard.press("Control+z");assert.deepEqual(await net(),original);
  await p.setInputFiles("#file",{name:"trunk.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(doc))});
  await p.waitForFunction(n=>!!model&&!worker&&routes.settings().items.length===n,roads.length,{timeout:60000});
  assert.deepEqual(await net(),roads);
  await ev(()=>{
    const pins=[[10,20],[20,20],[30,20],[40,20]].map((xy,i)=>({xy,name:"Stop "+i}));
    pins[1].place={kind:"capital",popTarget:10000,symbol:"port"};
    const field={W:64,H:48,land:new Uint8Array(3072).fill(1),meters:new Float32Array(3072)};
    const state={pins,field,items:[],step:1,kind:"rail",grade:"rail",fixed:[],from:0,to:3,trunk:true,
      rivers:routeSurvey.riverIndex([],64,48)};
    if(routeTrunk.values(state)[1]<.59)throw Error("population, port, capital weight");
    const pair=(i,j)=>{
      const line={...routeArt.fresh("rail",1),points:[pins[i].xy,pins[j].xy]};
      return {i,j,cost:10,options:[{line,key:"short",cost:10,stats:{km:10}}],choice:0,on:true};
    };
    const edges=[pair(0,1),pair(1,2),pair(2,3)];
    if(routeTrunk.plan(state,edges).order.join()!=="0,1,2,3")throw Error("through route");
    if(routeTrunk.plan(state,[edges[0],edges[2]]))throw Error("broken trunk");
    const broken={...state,from:-1,to:-1};
    broken.spine=routeTrunk.plan(broken,[edges[0],edges[2]]);
    broken.edges=roadGrowth.select(broken,[edges[0],edges[2]]);
    const report=roadGrowth.report(broken);
    if(report.groups!==2||report.outside.length!==2)throw Error("wrong disconnection count");
    if(routeTrunk.valid({...routeArt.fresh("rail",1),points:[[1,1],[12,12],[1,12],[12,1]]},[]))throw Error("self intersection");
  });
  assert.deepEqual(errs,[]);
  console.log(lang||"zh","OK road, rail, through stops, branch junctions, IDs, history, save and disconnection",order,path);
  await p.close();
 }
}finally{await browser.close();}
