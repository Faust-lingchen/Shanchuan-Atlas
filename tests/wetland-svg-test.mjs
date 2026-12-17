import {clickExport,openExports} from "./helpers/exports.mjs";
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const sources=names=>names.map(n=>readFileSync(new URL('../src/engine/'+n+'.js',import.meta.url),'utf8')).join('\n');
const {mendWetlands,packHabitat,dominantHabitat,traceZones}=new Function(sources(['ecotones','wetland','eco-trace'])+
 '\nreturn {mendWetlands,packHabitat,dominantHabitat,traceZones}')();
function synthetic(){
 const w=37,h=24,n=w*h,mask=new Uint8Array(n).fill(1),meters=new Float32Array(n).fill(70);
 const habitat=new Uint32Array(n).fill(packHabitat(14,15,.85));
 const dry=packHabitat(14,15,.32);
 const diagonal=[3*w+4,4*w+5,5*w+6,6*w+7,7*w+8],ridge=9*w+15;
 for(const i of [...diagonal,ridge,7*w+29])habitat[i]=dry;
 meters[ridge]=136;
 const water=7*w+28;mask[water]=0;habitat[water]=meters[water]=0;
 for(let y=12;y<=18;y++)for(let x=12;x<=18;x++)habitat[y*w+x]=dry;
 const biome=Uint8Array.from(habitat,dominantHabitat);
 mendWetlands({w,h,mask,meters,habitat,biome});
 for(const i of diagonal)assert.equal(biome[i],12);
 for(const i of [ridge,water+1,15*w+15])assert.equal(habitat[i],dry);
 assert.equal(biome[water],0);
 assert.ok(habitat.every((v,i)=>dominantHabitat(v)===biome[i]));
}
synthetic();
const browser=await chromium.launch({headless:true,channel:'chrome'});
try{
 const p=await browser.newPage({viewport:{width:1280,height:825},acceptDownloads:true});
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto(new URL('../dist/Shanchuan-Atlas-v4.12.0.html',import.meta.url).href);
 await p.waitForFunction(()=>!!model&&!worker&&!dirtyMap&&!svgBox.hidden);
 await p.click('[data-tab="biome"]');
 // Synthetic grids include touching diagonals, holes, triple junctions and frame corners.
 for(const [w,h] of [[1,1],[1,12],[11,1],[64,59]]){
  const a=Uint8Array.from({length:w*h},(_,i)=>1+(Math.floor(1000*Math.abs(Math.sin(i*841.7)))%4));
  const paths=[...traceZones(a,w,h,{edges:100000})];
  const mismatches=await p.evaluate(({a,w,h,paths})=>{
   const c=document.createElement('canvas').getContext('2d'),polys=paths.map(([v,d])=>[v,new Path2D(d)]);
   let bad=0;
   for(let i=0;i<a.length;i++){
    const cells=polys.filter(([v,path])=>c.isPointInPath(path,2*(i%w)+1,2*(i/w|0)+1,'evenodd'));
    if(cells.length!==1||cells[0][0]!==a[i])bad++;
   }
   return bad;
  },{a:Array.from(a),w,h,paths});
  assert.equal(mismatches,0);
 }
 const run=async id=>{await p.click(id);await p.waitForFunction(()=>!worker);};
 const snap=()=>p.evaluate(()=>{
   const {biome:b,habitat:a,mask:m,meters}=model;
   const ridges=[];
   let tiny=0,dots=0,count=0;const seen=new Uint8Array(w*h);
   for(let i=0;i<b.length;i++){
     if(b[i]===12){count++;continue;}
     if(!m[i]||seen[i])continue;
     let enclosed=true;const q=[i];seen[i]=1;
     for(const j of q){
       if(!((j%w)&&(j%w<w-1)&&j>=w&&j<b.length-w)){enclosed=false;continue;}
       for(const d of [-1,1,-w,w]){
         const k=j+d;
         if(!m[k])enclosed=false;
         else if(b[k]!==12&&!seen[k]){seen[k]=1;q.push(k);}
       }
     }
     if(enclosed&&q.length<=24){tiny++;
       if(q.length===1&&[-w-1,-w+1,w-1,w+1].every(d=>b[i+d]===12)){
         // Single-cell ridges above the 28 m repair limit must survive.
         const lowest=Math.min(...[-w-1,-w,-w+1,-1,1,w-1,w,w+1].map(d=>meters[i+d]));
         if(meters[i]-lowest>28)ridges.push([i%w,i/w|0,b[i],a[i]]);
         else dots++;
       }
     }
   }
   return {tiny,dots,ridges,count,seed:model.ecoSpec.seed,clean:model.ecoSpec.boundary};
 });
 // Use a controlled patch on the real map: a 36 m rise must survive
 // cleanup, while an isolated 24 m rise can be blended into the wetland.
 // The exact old ridge coordinate depends on the rainfall / erosion seed.
 const fixture=await p.evaluate(()=>{
   const {mask,meters,temperature,rainfall}=model;
   const old=[];
   for(let y=Math.floor(.52*h);y<h-20;y+=12)for(let x=24;x<w-24;x+=12){
     const p=y*w+x;
     let solid=true;
     for(let j=-16;j<=16;j++)if(mask.subarray(p+j*w-16,p+j*w+17).includes(0)){solid=false;break;}
     if(!solid)continue;
     for(let j=-16;j<=16;j++)for(let dx=-16;dx<=16;dx++){
       const i=p+j*w+dx;
       old.push([i,meters[i],temperature[i],rainfall[i]]);
       meters[i]=60;temperature[i]=22;rainfall[i]=38;
     }
     meters[p]=96;meters[p+8]=84;
     return {x,y,old};
   }
   throw Error("No inland test patch");
 });
 await p.selectOption('#ecoBoundary','0');await run('#ecoApply');
 const after=await snap();
 await p.selectOption('#ecoBoundary','-1');await run('#ecoApply');const before=await snap();
 await p.evaluate(()=>{window.testBefore=model.habitat.slice();});
 await p.selectOption('#ecoBoundary','0');await run('#ecoApply');assert.deepEqual(await snap(),after);
 assert(before.ridges.some(([x,y])=>x===fixture.x&&y===fixture.y));
 assert.equal(await p.evaluate(({x,y})=>model.biome[y*w+x+8],fixture),12);
 assert.deepEqual(after.ridges,before.ridges);
 assert.ok(before.dots>0&&after.tiny<before.tiny&&after.dots===0&&before.seed===after.seed);
 assert.equal(await p.evaluate(()=>model.habitat.every((a,i)=>(a&0xffffff)===(testBefore[i]&0xffffff)&&dominantHabitat(a)===model.biome[i])),true);
 await run('#ecoUndo');assert.deepEqual(await snap(),before);
 await run('#ecoRedo');assert.deepEqual(await snap(),after);
 console.log('Wetland repair',before,after);
 await p.evaluate(({old})=>{
   for(const [i,m,t,r] of old){model.meters[i]=m;model.temperature[i]=t;model.rainfall[i]=r;}
 },fixture);
 await p.selectOption('#ecoBoundary','2');await run('#ecoApply');const all=await snap();
 const save=async (id,f)=>{
   const [file]=await Promise.all([p.waitForEvent("download"),clickExport(p,id)]);
   await file.saveAs(f);const s=readFileSync(f,'utf8');
   assert.ok(!/<image\b|data:image|<foreignObject|<script|NaN|Infinity|undefined/.test(s));
   return s;
 };
 // Compare the exported paths against the live renderer on the full default sheet.
 async function compare(svg,flat,key){
   const r=await p.evaluate(async({svg,flat,key})=>{
     const root=new DOMParser().parseFromString(svg,'image/svg+xml');
     const ids=[...root.querySelectorAll('[id]')].map(el=>el.id);
     if(root.querySelector('parsererror')||ids.length!==new Set(ids).size)throw Error('SVG structure');
     const img=new Image(),url=URL.createObjectURL(new Blob([svg],{type:"image/svg+xml"}));
     img.src=url;await img.decode();URL.revokeObjectURL(url);
     const a=document.createElement("canvas"),b=document.createElement("canvas");
     a.width=b.width=w;a.height=b.height=h;
     const g=ctx(a);paintEcology(a);if($("streams").checked)g.drawImage(lines,0,0);printScale(g,w,h);
     ctx(b).drawImage(img,0,0);
     const one=g.getImageData(0,0,w,h).data,two=ctx(b).getImageData(0,0,w,h).data;
     let sum=0,empty=0;
     for(let i=0;i<one.length;i++)if(i%4===3){if(two[i]<255)empty++}else sum+=Math.abs(one[i]-two[i]);
     return {width:img.naturalWidth===w,height:img.naturalHeight===h+(key?Math.round(w*118/1200):0),mae:sum/(w*h*3),empty,
       zones:root.querySelectorAll('#biomes [data-biome]').length,
       valid:!!root.querySelector('#ecology-key')===key&&!!root.querySelector('#ecotones')!==flat&&
         !!root.querySelector('#rivers')===$('streams').checked&&!!root.querySelector('#km-scale')===$('barOn').checked};
   },{svg,flat,key});
   console.log(flat?'zones':'natural',r);
   assert.ok(r.mae<5&&r.width&&r.height&&r.zones>3&&r.valid&&r.empty===0);
 }
 await openExports(p,true);await p.check('#ecoKey');
 await compare(await save('[data-file=ecoSVG]','test-eco-natural.svg'),false,true);
 await p.click('#ecoFlat');await openExports(p,true);await p.uncheck('#ecoKey');await p.keyboard.press('Escape');await p.uncheck('#streams');
 await p.evaluate(()=>{$('barOn').checked=false;});
 await p.click('#save');
 await compare(await save('[data-file=ecoSVG]','test-eco-zones.svg'),true,false);
 await p.click('#ecoSoft');await p.evaluate(()=>{$("ecoWidth").value=0;$("ecoShade").value=0;});
 const limited=await save('[data-file=ecoSVG]','test-eco-no-blend.svg');
 assert.ok(!limited.includes('id="ecotones"')&&!limited.includes('id="relief-shading"'));
 assert.deepEqual(await snap(),all);assert.deepEqual(errors,[]);
 console.log('Vector boundaries, independent layers and wetland masks OK');
}finally{await browser.close()}
