// All preview state is transient. In particular, never call run(), classify(),
// preserveFixed() or a project setter while browsing the candidates.
function initTerrainCompare({keys,presets,apply}) {
  const dialog=$("terrainCompare"), split=$("tcSplit"), list=$("tcList");
  const baseline=$("tcLeft");
  const frames=[$("tcA"),$("tcB")], notes=[...$("tcStats").querySelectorAll("strong")];
  let session=null, cache=null;
  const labelFor=index=>$("landPreset").options[index].textContent;
  const asConfig=values=>Object.fromEntries(keys.map((k,i)=>[k,values[i]]));
  const valid=s=>s===session && dialog.open && s.mask===originalMask && s.read===readID;
  const fmt=n=>n.toLocaleString("en-US");
  function move() {
    $("tcSheet").style.setProperty("--split",split.value+"%");
    split.style.setProperty("--pct",split.value+"%");
    split.setAttribute("aria-valuetext",baseline.selectedOptions[0].textContent+" "+split.value+"% · "+$("tcRight").textContent+" "+(100-split.value)+"%");
  }
  baseline.onchange=()=>{
    const s=session;
    if(!s||!valid(s))return;
    s.base=+baseline.value<0?s.primary:s.list[+baseline.value].plate;
    render(s);
  };
  split.oninput=move;
  split.ondblclick=()=>{split.value=50;move();};
  function draw(canvas,plate) {
    canvas.width=plate.width; canvas.height=plate.height;
    canvas.getContext("2d").putImageData(new ImageData(plate.rgba,plate.width,plate.height),0,0);
  }
  function render(s) {
    const left=s.base, item=s.list[s.selected], right=item.plate, ready=!!(left&&right);
    $("tcRight").textContent=item.label;
    $("tcSheet").hidden=!left;
    if(left) {
      const sheet=$("tcSheet");
      sheet.style.aspectRatio=left.width+"/"+left.height;
      sheet.style.width="min(100%, "+(100*left.width/left.height)+"cqh)";
      if(s.shownLeft!==left){draw(frames[0],left);s.shownLeft=left;}
    }
    if(ready && s.shownRight!==right){draw(frames[1],right);s.shownRight=right;}
    frames[1].hidden=$("tcDivider").hidden=split.disabled=!ready;
    $("tcWaiting").hidden=ready;
    $("tcWaiting").textContent=ready?"":item.error||(!left&&s.list[s.original].error)||
      (item.phase||"正在准备地形") + "…";
    $("tcApply").disabled=!ready || s.selected===s.original || !!worker;
    $("tcApply").textContent=s.selected===s.original?"当前参数":"使用右侧预设";
    const measure=p=>p?[fmt(p.mean)+" m",fmt(p.peak)+" m",p.high+"%"]:["—","—","—"];
    const a=measure(left), b=measure(right);
    notes.forEach((el,i)=>{
      const value=document.createElement("b");
      value.textContent=b[i];
      el.replaceChildren(a[i]," → ",value);
    });
    move();
  }
  function refresh(s) {
    const done=s.list.filter(c=>c.plate||c.error).length;
    $("tcCount").textContent=done+" / "+s.list.length;
    $("tcProgress").style.width=(100*done/s.list.length)+"%";
    for (const c of s.list) {
      c.option.disabled=!c.plate;
      c.button.setAttribute("aria-pressed",String(c.index===s.selected));
      c.button.setAttribute("aria-busy",String(!!c.thread));
      c.button.classList.toggle("tcFailed",!!c.error);
      c.status.textContent=c.error?"点击重试":c.thread?"计算中":"等待计算";
      c.status.hidden=!!c.plate;
      if (c.plate && c.image.hidden) {
        draw(c.image,c.plate);
        c.image.hidden=false;
      }
    }
    if(!s.primary)s.primary=s.list[s.original].plate;
    if(!s.base)s.base=s.primary;
    render(s);
  }
  function makeCard(s,item) {
    item.option=new Option(item.label,item.index);
    baseline.add(item.option);
    const button=item.button=document.createElement("button");
    button.type="button";button.dataset.preset=item.index;
    button.className="tcCard";button.setAttribute("aria-label",item.label);
    button.innerHTML='<span><canvas hidden></canvas><small></small></span><b></b>';
    item.image=button.querySelector("canvas");
    item.status=button.querySelector("small");
    button.querySelector("b").textContent=item.label;
    button.onclick=()=>{
      if(!valid(s))return;
      item.error=null;
      s.selected=item.index;
      refresh(s);schedule(s);
    };
    list.append(button);
  }
  function finish(s,item,thread,plate,error) {
    if(!valid(s)||item.thread!==thread)return;
    thread?.terminate();
    item.thread=null;item.phase="";
    if(plate){
      item.plate=plate;
      s.cache?.set(item.key,plate);
    }else item.error=error||"计算失败，请点击缩略图重试";
    refresh(s);
    schedule(s);
  }
  function start(s,item) {
    let thread;
    try{
      thread=item.thread=new Worker(s.url);
      thread.onmessage=({data})=>{
        if(!valid(s)||item.thread!==thread)return;
        if(data.phase) {
          item.phase=data.phase;
          if(item.index===s.selected || (!s.base&&item.index===s.original))render(s);
          return;
        }
        finish(s,item,thread,data.plate,data.error);
      };
      thread.onerror=e=>{e.preventDefault();finish(s,item,thread);};
      thread.onmessageerror=()=>finish(s,item,thread);
      // Structured cloning leaves all of the current project buffers attached.
      thread.postMessage({job:"preview",w,h,mask:s.mask,layers:s.layers,fixed:s.fixed,
        cfg:{...s.cfg,...asConfig(item.values)}});
    }catch{
      item.thread=thread;
      finish(s,item,thread);
    }
  }
  function schedule(s) {
    if(!valid(s)||!s.prepared)return;
    const queue=[s.list[s.selected],s.list[s.original],...s.list];
    while(s.list.filter(c=>c.thread).length<s.limit) {
      const next=queue.find(c=>!c.plate&&!c.thread&&!c.error);
      if(!next)break;
      start(s,next);
    }
    refresh(s);
  }
  // Only reuse a result when the source mask, the guides and all inputs match.
  // Locked pixels depend on editable elevation data, so bypass reuse for locks.
  async function prepare(s) {
    if(!s.fixed && globalThis.crypto?.subtle) {
      try{
        const signatures=[];
        for(const [name,values] of Object.entries(s.layers)) {
          const hash=await crypto.subtle.digest("SHA-256",values);
          signatures.push([name,Array.from(new Uint8Array(hash))]);
          if(!valid(s))return;
        }
        const key=JSON.stringify([s.cfg,signatures,w,h]);
        if(cache?.mask!==s.mask || cache.key!==key)cache={mask:s.mask,key,plates:new Map()};
        // Limit memory when comparing many custom variants.
        for(const k of cache.plates.keys())if(!s.list.some(c=>c.key===k))cache.plates.delete(k);
        s.cache=cache.plates;
        for(const c of s.list)c.plate=s.cache.get(c.key);
      }catch{cache=null;}
    }else cache=null;
    if(!valid(s))return;
    s.prepared=true;
    schedule(s);
  }
  function dispose() {
    const s=session;
    if(!s)return;
    session=null;
    for(const item of s.list)item.thread?.terminate();
    URL.revokeObjectURL(s.url);
    list.replaceChildren();
    for(const canvas of frames)canvas.width=1;
  }
  function close() {
    dispose();
    dialog.close();
  }
  $("tcClose").onclick=$("tcCancel").onclick=close;
  dialog.addEventListener("cancel",e=>{e.preventDefault();close();});
  dialog.addEventListener("close",()=>{if(!dialog.open)dispose();});
  dialog.addEventListener("keydown",e=>e.stopPropagation());
  $("tcApply").onclick=()=>{
    const s=session;
    if(!s||!valid(s)||worker||!s.list[s.selected].plate||s.selected===s.original)return;
    close();
    apply(s.selected);
    $("landPreset").focus();
    hint("预设已载入，生成全图后更新地图。");
  };
  $("landCompare").onclick=()=>{
    if(worker||!originalMask||dem||session||!mapGuides.valid())return;
    if(!originalMask.includes(0)||!originalMask.includes(1))return hint("请先确认底图同时包含海洋和陆地。");
    const cfg={...settings(),...simConfig()};
    if(!cfg.seed.trim())cfg.seed="314159";
    const values=keys.map(k=>cfg[k]);
    for(const k of keys)delete cfg[k];
    const current=presets.findIndex(p=>p.every((v,i)=>v===values[i]));
    const original=current<0?presets.length:current;
    const variants=current<0?[...presets,values]:presets;
    const fixed=model&&locks.some(Boolean)?{locks,meters:model.meters,shade:model.shade,depth:model.depth,mask:model.mask}:null;
    const s=session={
      mask:originalMask,read:readID,cfg,original,fixed,
      layers:Object.fromEntries(Object.entries(fields).filter(([,a])=>a.some(Boolean))),
      url:URL.createObjectURL(new Blob([$("engine").textContent],{type:"text/javascript"})),
      limit:w*h>2300000||cfg.points>50000||navigator.hardwareConcurrency<4||navigator.deviceMemory<=4?1:2,
      selected:model&&(dirtyMap||current<0)?original:original===1?5:1,
      primary:model?terrainPlate({w,h,...model}):null,
      list:variants.map((values,index)=>({index,values,label:labelFor(index),key:values.join(",")}))
    };
    baseline.replaceChildren(new Option(model?"当前地图":"当前参数",-1));
    $("tcLock").hidden=!fixed;
    $("tcSeed").textContent=cfg.seed;
    $("tcSize").textContent=w+" × "+h+"  ·  "+fmt(cfg.points)+" "+"网格";
    split.value=50;
    for(const item of s.list)makeCard(s,item);
    refresh(s);
    dialog.showModal();
    prepare(s);
  };
}
