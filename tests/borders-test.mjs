import {clickExport,openExports} from "./helpers/exports.mjs";
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const b=await chromium.launch({channel:"chrome",headless:true});
const p=await b.newPage({viewport:{width:1520,height:860},acceptDownloads:true});
const ev=(f,a)=>p.evaluate(f,a),click=s=>p.click(s,{timeout:5000}),wait=ms=>p.waitForTimeout(ms);
const errors=[];p.on('pageerror',e=>{errors.push(e.message);console.error(e.stack)});
try{
  await p.goto(new URL('../dist/Shanchuan-Atlas-v4.12.0.html',import.meta.url).href);
  await p.waitForFunction(()=>!!model&&!dirtyMap&&!worker,null,{timeout:50000});
  await ev(()=>{$('autoSave').checked=false;clearTimeout(saveTimer);});

  // Synthetic masks exercise mainland edges, a channel, a hole, unclaimed
  // land (0) and separate islands. A space means water.
  const fixture=(rows,styles={})=>ev(({rows,styles})=>{
    const a=Uint16Array.from(rows.join(""),v=>Number(v));
    const m=Uint8Array.from(rows.join(""),v=>Number(v!==" "));
    const items=[1,2,3,4].map(id=>districtData.entry({parent:id===3||id===4?1:0,stroke:styles[id]},id));
    const {root}=districtData.graph(items);
    const result=districtBorders.trace(a,m,rows[0].length,rows.length,items,root);
    return {n:result.count,lines:[...result.bands],svg:districtBorders.draw(result,districtData.style(),1)};
  },{rows,styles});
  for(const rows of [["111","1 1","111"],[" 11  2 "," 11  2 "],["1 2 3 4"],["1 "," 2"],["    "]]){
    assert.deepEqual(await fixture(rows),{n:0,lines:[],svg:""});
  }
  const ocean=await fixture(["      "," 1122 "," 1122 "," 1122 ","      "]);
  assert.equal(ocean.n,3);assert.deepEqual(ocean.lines,[[1,"M3 1L3 4"]]);
  assert.match(ocean.svg,/data-boundary="country" data-pattern="atlas"/);
  const cut=await fixture(["1122","1122","1  2","1122","1122"]);
  assert.equal(cut.n,4);assert.equal((cut.lines[0][1].match(/M/g)||[]).length,2);
  const enclave=await fixture(["11111","12221","12221","11111"]);
  assert.equal(enclave.n,10);assert.equal((enclave.lines[0][1].match(/Z/g)||[]).length,1);
  const sub=await fixture(["3322","4422","1122"]);
  assert.equal(sub.n,7);assert.equal(sub.lines.length,2);
  assert.match(sub.svg,/data-boundary="province" data-pattern="dash"/);
  assert(sub.lines.some(([key,d])=>key===1&&d==="M2 0L2 3"));
  assert.equal((await fixture(["1100","1100"])).n,2);
  const override=await fixture(["1122","3322"],{1:"dash",2:"solid",3:"dashdot"});
  assert.match(override.svg,/data-boundary="country" data-pattern="dash"/);
  assert.match(override.svg,/data-boundary="province" data-pattern="dashdot"/);
  assert.equal(await ev(()=>districtData.style({width:1.4}).border),"atlas");
  assert.equal(await ev(()=>districtData.style({border:"constructor"}).border),"atlas");
  assert.equal(await ev(()=>districtData.entry({stroke:"__proto__"},5).stroke),"auto");
  await click('[data-tab=political]');await click('#daExample');
  await click('[data-dview=style]');const before=await ev(()=>districts.settings().code);
  const countries='#daArt [data-boundary=country]';
  assert.equal(await p.locator(countries).count(),1);
  const sample=()=>ev(()=>{
    const g=$("daArt").querySelector("[data-boundary=country]");
    return {country:g.dataset.pattern,
      px:+g.getAttribute("stroke-width")*canvas.getBoundingClientRect().width/w,
      dashes:g.getAttribute("stroke-dasharray")?.split(" ").length||0};
  });
  for(const [name,n] of [["solid",0],["dash",2],["dashdot",4],["atlas",6]]){
    await click('[data-dline="'+name+'"]');
    const a=await sample();
    assert.equal(a.country,name);assert.equal(a.dashes,n);
    assert(a.px>.65&&a.px<1.5);
    assert.equal(await ev(()=>districts.settings().style.border),name);
  }
  const master=await ev(()=>districts.ink());
  await ev(()=>{zoom=12;applyZoom();});
  assert((await sample()).px<1.5);assert.equal(await ev(()=>districts.ink()),master);
  await ev(()=>fit());
  await click("#daSubs");assert.equal(await p.locator("#daArt [data-boundary=province]").count(),0);
  await click("#daSubs");
  await p.locator("#daWidth").fill("0");assert.equal(await p.locator("#district-borders").count(),0);
  // Even at maximum width, neither the round caps nor the pale casing
  // may paint into water. Check the rasterized ink used by the PNG export.
  await p.locator("#daWidth").fill("5");await click("#daLabels");
  const [dry,wet]=await ev(async()=>{
    const img=await pngVector(districts.ink(),w,h);
    const c=document.createElement("canvas");c.width=w;c.height=h;
    const g=c.getContext("2d");g.drawImage(img,0,0);
    const pixels=g.getImageData(0,0,w,h).data;
    let dry=0,wet=0;
    for(let i=0;i<mask.length;i++)if(pixels[4*i+3])mask[i]?dry++:wet++;
    return [dry,wet];
  });
  assert(dry>100);assert.equal(wet,0);
  await click("#daLabels");
  await p.locator("#daWidth").fill("1.4");await click("[data-dline=dashdot]");
  const [download]=await Promise.all([p.waitForEvent("download"),clickExport(p,"[data-file=daSVG]")]);
  const vector=await readFile(await download.path(),"utf8");
  assert.match(vector,/data-pattern="dashdot"/);
  assert(await ev(xml=>{
    const doc=new DOMParser().parseFromString(xml,"image/svg+xml");
    return !doc.querySelector("parsererror")&&[...doc.querySelectorAll("use")].every(u=>doc.querySelector(u.getAttribute("href")))&&
      !!doc.querySelector("clipPath#da-land-clip path")&&
      doc.querySelector("#district-borders").parentElement.getAttribute("clip-path")==="url(#da-land-clip)"&&
      !doc.querySelector("#district-fills [stroke]");
  },vector));
  const doc=await ev(()=>packProject());
  await ev(d=>{model=null;return openDocument(d,"borders.json");},doc);
  await p.waitForFunction(()=>!!model&&!worker&&!!$("daArt").querySelector("[data-boundary]"));
  assert.equal((await sample()).country,"dashdot");
  assert.equal(await ev(()=>districts.settings().code),before);
  doc.version="4.5.0";
  const legacy=doc.studio.districts;
  delete legacy.style.border;
  legacy.items[0].stroke="solid";legacy.style.ink="#405562";
  await ev(d=>{model=null;return openDocument(d,"legacy-borders.json");},doc);
  await p.waitForFunction(()=>!!model&&!worker&&!!$("daArt").querySelector("[data-boundary]"));
  const restored=await ev(()=>districts.settings());
  assert.equal(restored.style.border,"atlas");assert.equal(restored.style.ink,"#405562");
  assert.deepEqual(restored.items,legacy.items);assert.equal(restored.code,before);
  assert.deepEqual(errors,[]);
}finally{await b.close();}
