import {clickExport,openExports} from "./helpers/exports.mjs";
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const browser=await chromium.launch({channel:"chrome",headless:true});
try{
 const p=await browser.newPage({viewport:{width:1520,height:960},acceptDownloads:true});
 const errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 p.on("console",m=>{if(m.type()==="error")errors.push(m.text().slice(0,200));});
 await p.goto(new URL("../dist/Shanchuan-Atlas-v4.11.0.html",import.meta.url).href);
 await p.waitForFunction(()=>!!model&&!worker&&!dirtyMap&&!svgBox.hidden);
 const open=()=>p.click('[data-tab="biome"]');
 const run=async id=>{await p.click(id);await p.waitForFunction(()=>!worker);assert.deepEqual(errors,[]);};
 const load=async file=>{
   const id=await p.evaluate(()=>readID);
   await p.setInputFiles("#file",file);
   await p.waitForFunction(prev=>readID>prev&&!worker&&!!model&&$("stats").textContent.includes("已恢复"),id);
   await open();
 };
 const snap=()=>p.evaluate(async()=>{
   const sum=async a=>Array.from(new Uint32Array(await crypto.subtle.digest("SHA-256",
       ArrayBuffer.isView(a)?a:new TextEncoder().encode(JSON.stringify(a))))).join('-');
   const stable={};
   for(const k of Object.keys(grids))if(k!=="biome")stable[k]=await sum(k==="locks"?locks:model[k]);
   for(const [k,d] of Object.entries({rivers:model.rivers,markEdits,studio,profile,climate:model.climate,settings:settings(),sim:simConfig()}))stable[k]=await sum(d);
   for(const k in fields)stable["layer."+k]=await sum(fields[k]);
   return {stable,seed:model.ecoSpec.seed,biome:await sum(model.biome),habitat:model.habitat?await sum(model.habitat):null};
 });
 const set=(id,v)=>p.evaluate(({id,v})=>{$(id).value=v;$(id).dispatchEvent(new Event('input',{bubbles:true}));},{id,v});
 const download=async(id,name)=>{
   const [d]=await Promise.all([p.waitForEvent('download'),clickExport(p,id)]);await d.saveAs(name);
 };
 await open();
 const ref=await snap();
 assert.ok(ref.habitat);
 const metrics=await p.evaluate(()=>{
   const c=document.createElement("canvas");c.width=w;c.height=h;
   const score=()=>{
     paintEcology(c);
     const data=ctx(c).getImageData(0,0,w,h).data;
     let high=0,mean=0,n=0;
     for(let i=0;i<w*h;i++){
       if(!!model.habitat[i]!==!!model.mask[i]||dominantHabitat(model.habitat[i])!==model.biome[i])throw Error("Unexpected habitat ID");
       for(const j of [i%w?i-1:-1,i-w])if(j>=0&&model.mask[i]&&model.mask[j]&&model.biome[i]!==model.biome[j]){
         const diff=Math.hypot(data[4*i]-data[4*j],data[4*i+1]-data[4*j+1],data[4*i+2]-data[4*j+2]);
         mean+=diff;n++;if(diff>40)high++;
       }
     }
     return {n,mean:mean/n,high};
   };
   const shade=$("ecoShade").value;$("ecoShade").value="0";
   const soft=score();ecologyFlat=true;const hard=score();ecologyFlat=false;$("ecoShade").value=shade;
   return {soft,hard};
 });
 console.log("RGB steps across N/S or E/W biome boundaries without relief shading",metrics);
 assert.ok(metrics.soft.mean<metrics.hard.mean*.6&&metrics.soft.high<metrics.hard.high);
 const areas=await p.innerText('#ecoAreas');
 await download('[data-file=eco]','test-ecology.png');
 await p.click('#ecoFlat');
 assert.ok(await p.isDisabled('#ecoWidth'));
 assert.equal(areas,await p.innerText('#ecoAreas'));
 assert.deepEqual(await snap(),ref);
 await p.click('#ecoSoft');
 await run('#ecoApply');assert.deepEqual(await snap(),ref);assert.ok(await p.isDisabled('#ecoUndo'));
 await run('#ecoRoll');const random=await snap();
 assert.deepEqual(random.stable,ref.stable);assert.notEqual(random.seed,ref.seed);assert.notEqual(random.biome,ref.biome);
 await run('#ecoUndo');assert.deepEqual(await snap(),ref);
 await run('#ecoRedo');assert.deepEqual(await snap(),random);
 await p.fill('#ecoSeed',ref.seed);await run('#ecoApply');assert.deepEqual(await snap(),ref);
 await set('ecoWarmth',4.5);await set('ecoMoisture',70);await set('ecoBanks',35);await set('ecoVariation',90);
 await run('#ecoApply');const tuned=await snap();
 assert.notEqual(tuned.biome,ref.biome);assert.deepEqual(tuned.stable,ref.stable);
 await set('ecoWidth',135);await set('ecoShade',20);
 await download('[data-file=project]','test-ecology.json');
 await run('#ecoRoll');await load('test-ecology.json');
 assert.deepEqual(await snap(),tuned);
 assert.deepEqual(await p.evaluate(()=>[+$("ecoWidth").value,+$("ecoShade").value,+$("ecoWarmth").value]),[135,20,4.5]);
 console.log("Verified transitions, areas, terrain & climate integrity, seed replay, undo, redo, JSON, PNG");
 for(const file of process.argv.slice(2)){
   const doc=JSON.parse(readFileSync(file,'utf8'));
   await load(file);
   const old=await snap();
   assert.equal(!!old.habitat,doc.studio.snapshot.ecoVersion===1);
   await run(old.habitat?'#ecoRoll':'#ecoApply');const updated=await snap();
   assert.ok(updated.habitat);assert.deepEqual(updated.stable,old.stable);
   await run('#ecoUndo');assert.deepEqual(await snap(),old);
   await run('#ecoRedo');assert.deepEqual(await snap(),updated);
   console.log(file,'OK',old.habitat?'current':'legacy',updated.biome===ref.biome?'matches default':'custom map');
 }
 await p.setViewportSize({width:390,height:844});await open();
 const box=await p.locator('#ecoRoll').boundingBox();
 assert.ok(box&&box.y+box.height<=844&&box.x>=0);
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=390&&$("legend").scrollHeight<=$("legend").clientHeight+1));
 await run('#ecoRoll');assert.deepEqual(errors,[]);
 console.log("Small screen controls OK");
}finally{await browser.close()}