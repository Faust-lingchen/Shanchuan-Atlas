import {chromium} from "playwright";
import assert from "node:assert/strict";
const browser=await chromium.launch({channel:"chrome",headless:true});
try{
 for(const lang of ["",".en"]){
  const p=await browser.newPage({viewport:{width:1580,height:950}});
  await p.context().setOffline(true);
  const errors=[];
  p.on("pageerror",e=>{errors.push(e.message);console.error(e.stack);});
  const ev=(f,a)=>p.evaluate(f,a),click=s=>p.click(s,{timeout:12000}),net=()=>ev(()=>routes.settings().items);
  const counts=()=>ev(()=>["bridge","tunnel"].map(t=>$("rtHandles").querySelectorAll("[data-structure="+t+"]").length));
  await p.goto(new URL("../dist/Shanchuan-Atlas-v4.12.0"+lang+".html#trunk",import.meta.url).href);
  await p.waitForSelector("#rbStart",{timeout:80000});
  await ev(()=>{$("autoSave").checked=false;clearTimeout(saveTimer);hint("");});
  await ev(()=>{
    const W=160,H=26,land=new Uint8Array(W*H).fill(1),meters=new Float32Array(W*H);
    for(let i=0;i<land.length;i++){
      const x=i%W;
      if(x>=38&&x<=42||x>=105&&x<=143)land[i]=0;
      meters[i]=120+Math.max(0,900-90*Math.abs(x-90));
    }
    const field={W,H,land,meters},Auto=routeAutoWorks;
    const ctx={field,step:1,rivers:routeSurvey.riverIndex([
      {id:1,path:[[20.5,1],[20.5,24]]},
      {id:2,path:[[55,9],[60,12.5],[65,9]]},
      {id:3,path:[[61,11.5],[79,13.5]]},
      {id:4,path:[[27,12.5],[32,12.5]]}
    ],W,H)};
    const o={...routeArt.fresh("road",1),points:[[2.5,12.5],[150.5,12.5]],smooth:false};
    const verify=(check,name)=>{if(!check)throw Error(name);};
    const plan=(line,mode="both",set=Auto.anchors([line]))=>Auto.plan(line,ctx,set,mode);
    const q=plan(o);
    verify(q.bridge===2&&q.tunnel===1&&q.review===1,"river, narrow water, ridge and long crossing");
    verify(o.works.length===0&&q.line.points===o.points,"immutable");
    const spans=q.line.works;
    [20.5,40,90.5].forEach((x,j)=>verify(spans[j].from*148+2.5<x&&spans[j].to*148+2.5>x,"station "+j));
    verify(plan(o,"tunnel").bridge===0&&plan(o,"bridge").tunnel===0&&plan(o,"off").line===o,"switches");
    verify(plan(q.line).line===q.line,"repeat");
    const old={...o,works:[{from:.10,to:.16,kind:"tunnel"}]};
    const guarded=plan(old);
    verify(guarded.bridge===1&&guarded.line.works[0].kind==="tunnel"&&guarded.line.works[0].from===.10,"preserve manual span");
    const rail={...o,kind:"rail",grade:"fast",stationNodes:[1],points:[[2.5,12.5],[20.5,12.5],[90.5,12.5],[150.5,12.5]]};
    const other={...o,points:[[90.5,12.5],[91,22]]};
    const blocked=plan(rail,"both",Auto.anchors([rail,other]));
    verify(blocked.bridge===1&&blocked.tunnel===0,"shared nodes and stations");
    verify(plan({...o,kind:"sea"}).bridge===0,"sea");
    verify(plan({...o,points:[[2.5,12.5],[42,12.5]]}).bridge===1,"no offshore endpoint");
    meters.fill(2500);verify(plan({...o}).tunnel===0,"plateau");
    for(let i=0;i<meters.length;i++)meters[i]=30*(i%W);
    verify(plan({...o}).tunnel===0,"uphill only");
    const tight={...ctx,rivers:routeSurvey.riverIndex([20,21].map(x=>({id:x,path:[[x,1],[x,24]]})),W,H)};
    verify(Auto.plan({...o,points:[[2.5,12.5],[30.5,12.5]]},tight,new Set()).bridge===1,"adjacent branches");
  });
  await click("#rbExit");await click("#rbOpen");await click("#rbSea");assert(await p.isHidden("#rbStructures"));
  await click("#rbRail");await click("#rbSample");
  const before=await net();
  await click("#rbStart");await p.waitForSelector("#rbResults",{timeout:85000});
  const baseline=await counts();
  assert(baseline[0]>0&&baseline[1]>0);assert.deepEqual(await net(),before);
  for(const [key,expected] of [["off",[0,0]],["tunnel",[0,baseline[1]]],["bridge",[baseline[0],0]],["both",baseline]]){
    await p.selectOption("#rbWorkMode",key);assert.deepEqual(await counts(),expected);
  }
  await click("#rbNone");assert.deepEqual(await counts(),[0,0]);
  await click("#rbAll");assert.deepEqual(await counts(),baseline);
  for(const width of [375,820,1580]){
    await p.setViewportSize({width,height:950});await p.waitForTimeout(100);
    assert(await ev(()=>["rbStructures","panelScroll"].every(id=>$(id).scrollWidth<=$(id).clientWidth+1)));
  }
  await click("#rbApply");const after=await net();
  const n=after.slice(before.length).flatMap(o=>o.works);
  assert.deepEqual(["bridge","tunnel"].map(type=>n.filter(w=>w.kind===type).length),baseline);
  await click("#rtUndo");assert.deepEqual(await net(),before);
  await click("#rtRedo");assert.deepEqual(await net(),after);
  await click('[data-route-id="3"]');assert(await p.isHidden("#rtAutoWorks"));
  await click('[data-route-id="1"]');await click("#rtAutoWorks summary");
  await p.selectOption("#rtWorkMode","bridge");
  await click("#rtDetect");assert.deepEqual(await net(),after);assert(await p.isVisible("#rtApply"));
  await click("#rtDiscard");assert.deepEqual(await net(),after);
  await click("#rtDetect");await click("#rtApply");
  const single=await net();assert.deepEqual(single.slice(1),after.slice(1));
  assert(single[0].works.length>after[0].works.length);
  for(const w of after[0].works)assert(single[0].works.some(t=>JSON.stringify(t)===JSON.stringify(w)));
  await click("#rtUndo");assert.deepEqual(await net(),after);
  await p.selectOption("#rtWorkMode","both");await click("#rtDetectAll");await click("#rtApply");
  const batch=await net();assert.deepEqual(batch[2],after[2]);
  assert(batch.every((o,i)=>JSON.stringify(o.points)===JSON.stringify(after[i].points)));
  await click("#rtDetectAll");assert(await p.isHidden("#rtApply"));
  const count=batch.reduce((n,o)=>n+o.works.length,0);
  assert.equal(await ev(()=>new DOMParser().parseFromString(routes.svg(),"image/svg+xml").querySelectorAll("[data-structure]").length),count);
  const saved=await ev(()=>packProject());
  assert.deepEqual(saved.studio.routes.items,batch);
  await click("#rtUndo");assert.deepEqual(await net(),after);
  await click("#rtRedo");assert.deepEqual(await net(),batch);
  await ev(()=>fit());await click("[data-route-kind=road]");await click("#rtPoint");
  await p.check("#rtFinishWorks");await p.uncheck("#rtSnap");
  for(const q of before[0].points){
    const pt=await ev(([x,y])=>{const b=canvas.getBoundingClientRect();return [b.x+b.width*x/w,b.y+b.height*y/h];},q);
    await p.mouse.click(...pt);
  }
  await p.keyboard.press("Enter");
  assert((await net()).at(-1).works.some(t=>t.kind==="bridge"));
  await p.setInputFiles("#file",{name:"works.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(saved))});
  await p.waitForFunction(n=>!!model&&!worker&&routes.settings().items.length===n,batch.length,{timeout:70000});
  assert.deepEqual(await net(),batch);assert.deepEqual(errors,[]);
  await p.close();
 }
}finally{await browser.close();}
