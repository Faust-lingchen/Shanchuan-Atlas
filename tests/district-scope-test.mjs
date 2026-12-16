import {clickExport,openExports} from "./helpers/exports.mjs";
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const b=await chromium.launch({channel:'chrome',headless:true});
const p=await b.newPage({viewport:{width:1580,height:900},acceptDownloads:true});
const errors=[];p.on("pageerror",e=>errors.push(e.message));
const ev=(f,a)=>p.evaluate(f,a),click=s=>p.click(s,{timeout:9000}),press=k=>p.keyboard.press(k);
const state=()=>ev(()=>districts.settings());
const ready=()=>p.waitForFunction(()=>!!model&&!dirtyMap&&!worker,null,{timeout:60000});
const pos=xy=>ev(([x,y])=>{const r=canvas.getBoundingClientRect();return [r.x+x*r.width/w,r.y+y*r.height/h]},xy);
const point=async(xy,opt={})=>p.mouse.click(...await pos(xy),opt);
const undo=()=>click('#daStepBack');
const list=()=>click('[data-dview=list]');
const row=id=>click('#daRows button[data-district="'+id+'"]');
const level=key=>click('[data-scope="'+key+'"]');
const same=async d=>{const a=await state();assert.deepEqual(a.items,d.items);assert(a.code===d.code)};
try{
  await p.goto(new URL('../dist/Shanchuan-Atlas-v4.11.0.html',import.meta.url).href);
  await ready();await ev(()=>{$('autoSave').checked=false;clearTimeout(saveTimer);});
  await click('[data-pane=districts]');await click('#daExample');
  const base=await state();
  const pts=await ev(()=>{
    const d=districts.settings(),{grid}=districtData.read(d);
    return Object.fromEntries([...districtArt.shapes(d.items,grid,d.style).anchors].map(([id,{x,y}])=>[id,[x,y]]));
  });

  const ruleCheck=await ev(()=>{
    const items=districts.settings().items;
    const a=districtPolicy.rules(items,"country"),b=districtPolicy.rules(items,"province");
    const check=[a.pair(7,8),a.pair(7,1),b.pair(7,8),b.pair(7,1),b.pair(0,7),b.pair(3,7)];
    const locked=items.map(o=>({...o,locked:o.id===3})),r=districtPolicy.rules(locked);
    const old=Uint16Array.of(7,8,1,1,2,0),next=Uint16Array.of(8,1,7,2,8,3);
    const count=r.filter(old,next);
    let protectedMoves=0;
    for(const [source,to] of [[7,1],[3,2],[1,3]])try{
      districtPolicy.plan(locked,old,new Set([source]),to);
    }catch{protectedMoves++}
    return {check,count,after:[...next],protectedMoves};
  });
  assert.deepEqual(ruleCheck,{check:[false,true,true,false,false,true],count:1,after:[7,8,1,2,2,0],protectedMoves:3});
  const collisions=await ev(()=>{
    const d=districts.settings(),{items,grid}=districtData.read(d);
    items[6].color=items[0].color;
    const rootGrid=districtPolicy.countryGrid(items,grid);
    items[2].color=items[0].color;
    let rejected=false;
    try{districtPolicy.countryGrid(items,grid)}catch{rejected=true;}
    return [rootGrid.includes(3),!rootGrid.includes(7),rejected];
  });
  assert.deepEqual(collisions,[true,true,true]);
  const seams=await ev(()=>{
    const {grid}=districtData.read(districts.settings());
    return [[1,2],[8,7]].map(([a,b])=>{
      for(let i=w*100;i<grid.length-w*90;i++)if(grid[i]===a&&grid[i+1]===b&&grid[i-19]===a&&grid[i+19]===b){
        if([-19,19].every(dy=>grid[i+w*dy-15]===a&&grid[i+w*dy+15]===b))return [i%w+1,Math.floor(i/w)+.5];
      }
      throw Error("no seam "+a+" "+b);
    });
  });
  const push=async xy=>{
    await p.mouse.move(...await pos(xy));await p.mouse.down();
    await p.mouse.move(...await pos([xy[0]+12,xy[1]]),{steps:5});await p.mouse.up();
  };
  await level("country");await press("r");await push(seams[1]);await same(base);
  await push(seams[0]);assert((await state()).code!==base.code);await undo();
  await level("province");await press("r");await push(seams[0]);await same(base);
  await push(seams[1]);assert((await state()).code!==base.code);
  assert(await ev(old=>{
    const {grid:a,items}=districtData.read(old),{grid:b}=districtData.read(districts.settings()),{root}=districtData.graph(items);
    return a.every((v,i)=>root[v]===root[b[i]]);
  },base));await undo();
  await click('[data-dview=style]');await p.selectOption('#daSubBorder','solid');await p.locator('#daSubWeight').fill("150");
  assert(await ev(()=>districts.ink().includes('data-boundary="province" data-pattern="solid"')));
  assert(await ev(()=>districts.ink().includes('data-boundary="country" data-pattern="atlas"')));
  await p.locator('#daSubWeight').fill("0");assert(!await ev(()=>districts.ink().includes('data-boundary="province"')));
  assert(await ev(()=>districts.ink().includes('data-boundary="country"')));
  await p.selectOption('#daPolicy','raw');
  for(const show of [true,false]){
    if(await p.isChecked('#daSubs')!==show)await click('#daSubs');
    const [dl]=await Promise.all([p.waitForEvent('download'),clickExport(p,'[data-file=daMask]')]);
    const file=await dl.path();
    const data=await (await import('node:fs/promises')).readFile(file);
    await p.setInputFiles('#daFile',{name:'colors.png',mimeType:'image/png',buffer:data});
    await p.check("#daAllSteps");
    await p.waitForSelector('#daAccept');assert.match(await p.textContent('#daReport'),/^6 个国家/);
    // Explicitly exercise the original countries-only import mode.
    assert(await p.isChecked('#daInherit'));await p.uncheck('#daInherit');
    await click('#daAccept');const imported=await state();assert.equal(imported.items.length,6);
    assert(imported.items.some(t=>t.name==="海岬联邦"));
    assert(await ev(before=>{
      const {items,grid}=districtData.read(before),{root,byId}=districtData.graph(items);
      const after=districtData.read(districts.settings()),lookup=districtData.graph(after.items).byId;
      return grid.every((v,i)=>lookup.get(after.grid[i])?.color===byId.get(root[v])?.color);
    },base));await undo();await same(base);await click('[data-dview=style]');
  }
  assert.deepEqual(errors,[]);
}finally{await b.close();}

