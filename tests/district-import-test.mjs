import {clickExport,openExports} from "./helpers/exports.mjs";
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const b=await chromium.launch({channel:"chrome",headless:true});
const p=await b.newPage({viewport:{width:1520,height:860},acceptDownloads:true});
const ev=(f,a)=>p.evaluate(f,a),click=s=>p.click(s,{timeout:5000}),wait=ms=>p.waitForTimeout(ms);
const errors=[];p.on('pageerror',e=>{errors.push(e.message);console.error(e.stack)});
try{
  await p.goto(new URL('../dist/Shanchuan-Atlas-v4.11.0.html',import.meta.url).href);
  await p.waitForFunction(()=>!!model&&!dirtyMap&&!worker,null,{timeout:50000});
  await ev(()=>{$('autoSave').checked=false;clearTimeout(saveTimer);});

  const synth=await ev(()=>{
    const W=192,H=102,n=W*H,dry=new Uint8Array(n).fill(1),data=new Uint8ClampedArray(4*n);
    const rgb=[0x537e8e,0x547d8e,0x6d9349,0x800420];
    const set=(i,c)=>data.set([c>>16,c>>8&255,c&255,255],i*4);
    for(let y=0;y<H;y++)for(let x=0;x<W;x++){
      const i=y*W+x;
      if(y<5||x===150){dry[i]=0;continue;}
      set(i,x<76?rgb[0]:x<150?rgb[1]:rgb[2]);
    }
    set(W*50+79,rgb[3]);
    const source=data.slice(),raw=districtImport.detect(data,W,H,dry);
    const eq=(res)=>res.grid.every((v,i)=>dry[i]?!!v:!v);
    const clean=Array.from(raw.items,t=>t.color);
    for(let y=5;y<H;y++)set(y*W+75,0x342e3c);
    const line=districtImport.detect(data,W,H,dry);
    const preserve=districtImport.detect(data,W,H,dry,"raw");
    const forced=districtImport.detect(source,W,H,dry,"raw",["#800420"]);
    data.set(source);
    for(let y=5;y<H;y++)if(y%10<8)for(let x=72;x<79;x++){
      const i=y*W+x;
      set(i,x===75?0x342e3c:(0x760000+i*79)%0xffffff);
    }
    const noise=districtImport.detect(data,W,H,dry);
    const out=Array.from(noise.items,a=>a.color);
    const waves=districtBorders.trace(noise.grid,dry,W,H,noise.items,districtData.graph(noise.items).root);
    let mismatch=0;
    for(let i=0;i<n;i++)if(dry[i]&&noise.items[noise.grid[i]-1].color!==raw.items[raw.grid[i]-1].color)mismatch++;
    const tiny=new Uint8ClampedArray(6*4);
    tiny.set([237,45,11,255,23,100,39,255,255,255,255,0,45,28,20,255,35,45,22,255,38,39,52,255]);
    const islands=districtImport.detect(tiny,6,1,new Uint8Array(6).fill(1),"raw");
    return {clean,colors:out,land:[raw,line,preserve,forced,noise].every(eq),preserve:preserve.items.length,plain:raw.repair,
      line:line.items.length,forced:forced.items.length,paths:waves.count,repair:noise.repair,mismatch,blank:islands.grid[2]};
  });
  assert.equal(synth.plain,0);assert(synth.land);
  assert(synth.colors.includes("#537e8e")&&synth.colors.includes("#547d8e"));
  assert.equal(synth.preserve,5);assert.equal(synth.forced,3);assert.equal(synth.blank,0);
  assert(synth.line<=4);assert(synth.repair>400&&synth.paths<200&&synth.mismatch<300);
  await click("[data-pane=districts]");await click("#daExample");
  const saved=await ev(()=>districts.settings());
  await click("[data-dview=style]");
  // This test round-trips the stored colours rather than derived atlas tints.
  await p.selectOption("#daPaint","own");
  await click("#daLabels");await click("#streams");
  await ev(()=>{$("barOn").checked=false;});
  const [d]=await Promise.all([p.waitForEvent("download"),clickExport(p,"[data-file=view]")]);
  const data=await readFile(await d.path());
  const upload=()=>p.setInputFiles("#daFile",{name:"decorated.png",mimeType:"image/png",buffer:data});
  await upload();await p.check("#daAllSteps");
  await p.waitForSelector("#daAccept",{timeout:6000});
  assert.match(await p.textContent("#daReport"),/已修复/);
  await click("#daEnlarge");assert(await p.isVisible("#daCompare"));
  await click("#daCompareMap");await click("#daCompareQuit");
  await click("#daReject");assert.equal(await ev(()=>districts.settings().code),saved.code);
  await upload();await click("#daAccept");
  assert(await ev(()=>districts.settings().items.some(t=>t.name==="西岬联盟")));
  const check=await ev(s=>{
    const after=districts.settings(),old=districtData.read(s),cur=districtData.read(after);
    const color=t=>new Map(t.items.map(o=>[o.id,o.color]));
    const a=color(old),b=color(cur);
    let wrong=0,land=0,water=0;
    for(let i=0;i<mask.length;i++){
      if(!mask[i]){water+=!!cur.grid[i];continue;}
      land++;if(a.get(old.grid[i])!==b.get(cur.grid[i]))wrong++;
    }
    return {wrong:wrong/land,water,n:cur.items.length,colors:[...b.values()]};
  },saved);
  console.log(synth,check);assert.equal(check.water,0);
  assert(check.wrong<.02);assert(check.n<=saved.items.length);
  await click("#daUndo");assert.deepEqual(await ev(()=>districts.settings().items),saved.items);
  assert.deepEqual(errors,[]);
}finally{await b.close();}
