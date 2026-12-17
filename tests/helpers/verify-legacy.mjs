import {chromium} from 'playwright';
import {basename,resolve} from "node:path";
import assert from "node:assert/strict";
// Read only the explicitly supplied JSON snapshots. Never write back.
const list=process.argv.slice(2);
if(!list.length)throw Error("Usage: node tests/helpers/verify-legacy.mjs <snapshot.json> [...]");
const b=await chromium.launch({channel:"chrome",headless:true});
const app=new URL("../../dist/Shanchuan-Atlas-v4.12.0.html#districts",import.meta.url);
try{
for(const file of list){
 const name=basename(file);
 const p=await b.newPage({viewport:{width:1366,height:768}});
 try{
 const errors=[];
 p.on('pageerror',e=>{errors.push(e.message);console.log(e.stack?.slice(0,280))});
 p.on("console",msg=>{if(msg.type()=="error")console.log(msg.text().slice(0,220))});
 await p.context().setOffline(true);
 await p.goto(app.href);
 await p.waitForSelector("#daPresets button",{timeout:90000});
 await p.evaluate(()=>{$('autoSave').checked=false;clearTimeout(saveTimer);const input=document.createElement('input');input.type='file';input.id='qaInput';document.body.append(input)});
 await p.setInputFiles('#qaInput',resolve(file));
 const check=await p.evaluate(async name=>{
   const read=async()=>JSON.parse(await $('qaInput').files[0].text());
   const load=async doc=>{
     model=null;await openDocument(doc,name);const t=performance.now();
     while(!model||worker||dirtyMap){await new Promise(r=>setTimeout(r,100));if(performance.now()-t>100000)throw Error("reopen failed "+name+" "+!!model+" "+!!worker+" "+!!dirtyMap);}
   };
   const input=await read(),src=input.studio,old=src?.snapshot;
   if(!old?.fields||!old?.rivers)throw Error("Only projects with generated snapshots are supported");
   const eq=(x,y)=>JSON.stringify(x)===JSON.stringify(y);
   const brief=d=>d?.items?.map(({id,name,color,parent})=>[id,name,color,parent||0]);
   const channels=rivers=>rivers.map(r=>[r.id,r.parent,r.path]);
   const key=a=>JSON.stringify(channels(a));
   const orig=key(old.rivers),origCode=src.districts?.code,origMeta=brief(src.districts);
   await load(input);
   const first=await packProject(),s=first.studio;
   let stats=null;
   if(origCode){
     const {grid}=districtData.read(s.districts),counts=new Map();
     for(const v of grid)if(v)counts.set(v,(counts.get(v)||0)+1);
     if(counts.size){
       const [v,n]=[...counts].sort((a,b)=>b[1]-a[1])[0];
       let start=grid.indexOf(v);
       const part=districtBucket.finish(districtBucket.region(grid,mask,w,start,null));
       const c=document.createElement('canvas');let peak=0,sum=0;const ctxt=c.getContext("2d"),fn=ctxt.createImageData.bind(ctxt);
       ctxt.createImageData=(x,y)=>{peak=Math.max(peak,x*y*4);sum+=x*y*4;return fn(x,y)};
       const go=()=>{const t=performance.now();districtBucket.highlight(c,part,'#72c882',w,h);return Math.round(performance.now()-t)};
       const ms=[go(),go(),go()];
       stats={n,cells:part.count,canvas:[c.width,c.height],peak,sum,ms};
       c.width=c.height=0;
     }
   }
   const ok={dims:w===old.w&&h===old.h,paths:orig===key(s.snapshot.rivers),owners:!origCode||origCode===s.districts?.code,meta:!origMeta||eq(origMeta,brief(s.districts))};
   await load(JSON.parse(JSON.stringify(first)));
   const second=await packProject(),z=second.studio;
   return {name,w,h,rivers:old.rivers.length,districts:origMeta?.length,stats,ok:{...ok,version:$("projectOrigin").textContent.includes(first.version),pathsAgain:orig===key(z.snapshot.rivers),ownersAgain:!origCode||origCode===z.districts?.code,metaAgain:eq(brief(z.districts),brief(s.districts)),routes:eq(z.routes,s.routes),fields:eq(z.snapshot.fields,s.snapshot.fields)}};
 },name);
 console.log(JSON.stringify(check));assert.deepEqual(errors,[]);
 if(!Object.values(check.ok).every(Boolean))process.exitCode=1;
 }finally{await p.close()}
}
}finally{await b.close()}