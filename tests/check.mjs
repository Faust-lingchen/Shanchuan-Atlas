import fs from 'node:fs';
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch({channel:"chrome",headless:true});
try{
 const page=await browser.newPage({viewport:{width:1512,height:924}});
 page.on("pageerror",e=>console.error(e));page.on('console',m=>{if(m.type()==='error') console.error(m.text())});
 await page.goto(new URL("../dist/Shanchuan-Atlas-v4.12.0.html",import.meta.url).href);
 const wait=()=>page.waitForFunction(()=>!!model&&!dirtyMap&&!worker,null,{timeout:18000});
 await wait();
 const report=()=>page.evaluate(()=>{
  let n=0,plain=0,tall=0,snow=0,peak=0,major=[],err=0,land=0,sinks={};
  model.elevation.forEach((z,i)=>{if(!mask[i])return;n++;if(z<33)plain++;if(mHeight(z)>1000)tall++;peak=Math.max(peak,mHeight(z));if(model.temperature[i]<0&&z>158)snow++;});
  for(let r of model.rivers){
    let a=r.path,L=0;sinks[r.sink]=(sinks[r.sink]||0)+1;
    for(let k=1;k<a.length;k++)L+=Math.hypot(a[k][0]-a[k-1][0],a[k][1]-a[k-1][1]);
    if(!Number.isFinite(L+r.discharge))err++;
    if(!r.delta&&r.sink!=='tributary')major.push([Math.round(L),r.discharge.toFixed(0),a[0],a.at(-1)]);
  }
  return {w,h,tab,settings:simConfig(),n,err,maskdiff:mask.reduce((a,v,i)=>a+(v!==originalMask[i]),0),peak,plain:plain/n,tall:tall/n,snow,sinks,warnings:model.warnings,major:major.sort((a,b)=>b[0]-a[0]).slice(0,6)};
 });
 console.log(await report());
 async function saveAs(k,name){
  const result=page.waitForEvent("download");
  await page.evaluate(k=>save(k),k);
  await (await result).saveAs(name);
 }
 await page.click('[data-tab="relief"]');
 await saveAs("view","Demo-Relief.png");
 await saveAs("plate","Demo-Atlas.png");
 await saveAs("project","test-roundtrip-4.2.json");
 await page.screenshot({path:'app.png'});
 if(process.argv.includes('quick'))process.exitCode=0;
 else{
  await saveAs("vector","Demo-Rivers.svg");await saveAs('iso','Demo-Contours.svg');
  await saveAs("height","height.png");
  await saveAs('mask','mask.png');
  await saveAs('water','rivers.png');
  await saveAs('isoPng','iso.png');
  await page.click('[data-pane="design"]');await page.click('[data-tool="collision"]');
  await page.locator('#bearing').evaluate(el=>{el.value=210;el.dispatchEvent(new Event('input'))});
  const box=await page.locator('#map').boundingBox();
  await page.mouse.move(box.x+box.width*.15,box.y+box.height*.37);
  await page.mouse.down();
  await page.mouse.move(box.x+box.width*.32,box.y+box.height*.36,{steps:40});await page.mouse.up();
  await page.click('#undo');await page.click('#redo');await page.click('#run');await wait();
  console.log("fault test",await page.evaluate(()=>[fields.collision.some(Boolean),simConfig().bearing,model.warnings]));
  await page.setInputFiles('#file','test-roundtrip-4.2.json');await page.waitForFunction(()=>!fields.collision&&model&&!dirtyMap&&!worker);
  await saveAs('view','restore.png');
  assert(fs.readFileSync('Demo-Relief.png').equals(fs.readFileSync('restore.png')));
  await page.setInputFiles('#file','height.png');await page.waitForFunction(()=>label==='height.png'&&!model);
  await page.selectOption('#mode','dem');await page.click('#run');await wait();
  assert(await page.evaluate(()=>model.elevation.every((z,i)=>z===dem[i])));
  console.log('DEM and JSON roundtrip OK');
 }
}finally{await browser.close()}