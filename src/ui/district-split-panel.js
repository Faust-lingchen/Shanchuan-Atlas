const districtSplitPanel=(()=>{
  let active=null;
  function close(){active?.();}
  function open({raw,scan,oldItems,links,changes,edited,apply}){
    close();
    const dlg=$("daSplitDialog"),el=k=>$("sp"+k),abort=new AbortController();
    const on=(key,type,fn)=>el(key).addEventListener(type,fn,{signal:abort.signal});
    const fmt=n=>n.toLocaleString("en-US");
    const sourceById=new Map(raw.items.map(t=>[t.id,t.color.toLowerCase()]));
    const existing=new Map(oldItems.filter(t=>!t.parent).map(t=>[t.id,t]));
    const rawColours=new Set(sourceById.values());
    const parts=scan.bySource,draft=new Map(changes),chosen=new Set(),paths=new Map();
    const colour=r=>draft.get(r.at)||sourceById.get(r.source);
    const reserved=new Set([...rawColours,...draft.values()]);
    const suggested=new Set([...parts].filter(([id,rows])=>rows.length>1&&!rows.some(r=>draft.has(r.at))&&
      districtSplitProposal(rows,links.byNew[id],existing,reserved).size).map(([id])=>id));
    const ranked=[...parts.keys()].sort((a,b)=>Number(suggested.has(b))-Number(suggested.has(a))||
      (parts.get(b)[1]?.n||0)-(parts.get(a)[1]?.n||0));
    let current=ranked.find(id=>parts.get(id).some(r=>draft.has(r.at)))||ranked[0];
    let page=0,release,canvas,plan,customColour=false;
    const batch=48,camera={prefix:"sp",pick:true};
    function quit(){
      if(active!==quit)return;
      active=null;abort.abort();release?.();dlg.close();
      for(const k of ["Map","List","Source","Scope","Goal"])el(k).replaceChildren();
    }
    function status(text,warn=false){el("Status").textContent=text;el("Status").dataset.alert=String(warn);}
    function changed(){return draft.size!==changes.size||[...draft].some(([k,c])=>changes.get(k)!==c);}
    function chip(c){
      const i=document.createElement("i");i.style.background=c;i.title=c;return i;
    }
    function draw(){
      if(canvas){
        const g=canvas.getContext("2d"),image=g.createImageData(w,h),a=image.data;
        const fills=scan.rows.map(r=>chosen.has(r.id)?[255,255,255]:rgb(colour(r)));
        for(let j=0;j<scan.labels.length;j++){
          const id=scan.labels[j];if(!id)continue;
          const fill=fills[id-1];
          a[4*j]=fill[0];a[4*j+1]=fill[1];a[4*j+2]=fill[2];a[4*j+3]=scan.rows[id-1].source===current?255:86;
        }
        g.putImageData(image,0,0);return;
      }
      for(const r of scan.rows){
        const path=paths.get(r.id);if(!path)continue;
        path.setAttribute("fill",colour(r));
        path.setAttribute("fill-opacity",r.source===current?1:.29);
        path.classList.toggle("picked",chosen.has(r.id));
      }
    }
    function makeMap(){
      const box=el("Map"),budget={edges:1600000};
      try{
        if(scan.rows.length>12000)throw Error("density");
        const paths=[],land=districtArt.contours(mask,budget).get(1)||"";
        for(const [id,d] of districtArt.contours(scan.labels,budget)){
          paths.push('<path data-area="'+id+'" d="'+d+'"/>');
        }
        box.innerHTML=districtArt.svg('<g transform="scale(.5)" fill-rule="evenodd"><path fill="#8c978f" d="'+land+'"/>'+paths.join("")+'</g>');
      }catch(error){
        if(error.message!=="density")throw error;
        box.innerHTML=districtArt.svg('<foreignObject width="'+w+'" height="'+h+'"></foreignObject>');
        canvas=document.createElement("canvas");canvas.width=w;canvas.height=h;
        box.querySelector("foreignObject").append(canvas);
      }
      const svg=box.firstElementChild;
      for(const p of svg.querySelectorAll("[data-area]"))paths.set(+p.dataset.area,p);
      release=districtView.lens(box,svg,null,camera);
      on("Map","click",e=>{
        const {x,y}=new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse());
        const id=+e.target.closest("[data-area]")?.dataset.area||
          (x>=0&&y>=0&&x<w&&y<h?scan.labels[Math.floor(y)*w+Math.floor(x)]:0);
        if(id)pick(scan.rows[id-1],true);
      });
    }
    function available(){
      return new Set([...rawColours,...draft.values()]);
    }
    function defaultColour(){
      const taken=available();
      if(chosen.size){
        const picked=[...chosen].map(id=>scan.rows[id-1]),owner=picked[0].owner;
        const c=existing.get(owner)?.color.toLowerCase();
        if(c&&!taken.has(c)&&picked.every(r=>r.owner===owner&&r.share>=.8))return c;
      }
      for(const t of existing.values())taken.add(t.color.toLowerCase());
      const palette=["#b895e3","#55bbad","#ea8e92","#77afda","#dcb26b","#94c770"];
      for(const c of palette)if(!taken.has(c))return c;
      for(let i=1;;i++){
        const c="#"+((i*0x9e3779)&0xffffff).toString(16).padStart(6,"0");
        if(!taken.has(c))return c;
      }
    }
    function locate(r){
      camera.locate({x:2*r.x0,y:2*r.y0,width:2*(r.x1-r.x0+1),height:2*(r.y1-r.y0+1)});
    }
    function list(){
      const box=el("List"),filter=el("Scope").value;
      const rows=parts.get(current).filter(r=>!filter||colour(r)===filter);
      const pages=Math.ceil(rows.length/batch);
      page=Math.max(0,Math.min(page,pages-1));
      el("Pages").hidden=pages<=1;el("Back").disabled=!page;el("Next").disabled=page+1>=pages;
      el("Page").textContent=(page+1)+" / "+pages;
      const frag=document.createDocumentFragment();
      for(let j=page*batch;j<Math.min(rows.length,(page+1)*batch);j++){
        const r=rows[j],row=document.createElement("div"),b=document.createElement("button");
        const label=document.createElement("span"),name=document.createElement("b"),detail=document.createElement("small");
        b.dataset.id=r.id;b.setAttribute("aria-pressed",String(chosen.has(r.id)));
        name.textContent="#"+r.id+"  ·  "+fmt(r.n)+" 格";
        const o=existing.get(r.owner);
        detail.textContent=o?o.name+" · "+(r.share*100).toFixed(1)+"%":colour(r);
        detail.title=detail.textContent;
        label.append(name,detail);b.append(chip(colour(r)),label);
        const zoom=document.createElement("button");zoom.dataset.locate=r.id;zoom.textContent="定位";
        row.append(b,zoom);frag.append(row);
      }
      box.replaceChildren(frag);
    }
    function pick(r,fromMap){
      if(r.source!==current)change(r.source);
      if(chosen.has(r.id))chosen.delete(r.id);else chosen.add(r.id);
      if(fromMap){
        el("Scope").value="";
        const index=parts.get(current).indexOf(r);
        page=Math.floor(index/batch);
      }
      // A deliberate colour choice belongs to the current selection, including
      // islands added later. Only update the suggested colour while unpinned.
      if(!chosen.size)customColour=false;
      if(!customColour)el("Colour").value=defaultColour();
      display();
      if(fromMap){
        const b=el("List"),target=b.querySelector('[data-id="'+r.id+'"]');
        if(target&&b.scrollHeight>b.clientHeight)b.scrollTop+=target.getBoundingClientRect().top-b.getBoundingClientRect().top-4;
        el("Side").scrollTop=0;
      }
    }
    function change(id){
      current=id;chosen.clear();page=0;customColour=false;
      el("Source").value=String(id);el("Chip").style.background=sourceById.get(id);
      el("Scope").value="";el("Goal").value="";el("Colour").value=defaultColour();
      el("List").scrollTop=0;
      display(true);
    }
    function display(reset=false){
      const rows=parts.get(current),original=sourceById.get(current);
      const assigned=rows.filter(r=>draft.has(r.at));
      const colours=[original,...new Set(assigned.map(colour))];
      const count=raw.items.length+new Set(draft.values()).size;
      if(reset){
        const opts=()=>colours.map((c,j)=>new Option((j?"":"原色 ")+c,c));
        el("Scope").replaceChildren(new Option("全部地块",""),...opts());
        el("Goal").replaceChildren(new Option("拆出新国家",""),...opts());
        plan=assigned.length?new Map():districtSplitProposal(rows,links.byNew[current],existing,available());
      }
      const goal=el("Goal").value,c=goal||el("Colour").value;
      el("Source").selectedOptions[0].text=original+" · "+rows.length+" 块"+(plan.size?" · 有建议":"");
      const picked=rows.filter(r=>chosen.has(r.id)),n=picked.reduce((s,r)=>s+r.n,0);
      const left=rows.some(r=>!chosen.has(r.id)&&!draft.has(r.at));
      const first=picked[0],canFollow=first?.owner&&picked.every(r=>r.share>=.8&&r.owner===first.owner);
      el("Related").hidden=!canFollow;
      el("Related").disabled=!canFollow||!rows.some(r=>r.owner===first.owner&&r.share>=.8&&!chosen.has(r.id));
      if(canFollow)el("Related").textContent="选中原属同一国家的地块";
      el("Summary").textContent=raw.items.length+" → "+count+" 个国家";
      el("Picked").textContent="已选 "+chosen.size+" / "+rows.length+" · "+fmt(n)+" 格";
      el("Clear").disabled=!chosen.size;
      el("Colour").hidden=!!goal;
      el("Assign").textContent=goal?"划入所选国家":"拆为一个国家";
      let warning="";
      if(rows.length===1)warning="该颜色只有一块相连陆地，无法直接拆分。";
      else if(!chosen.size)warning="点击地图或列表多选地块，再指定国色。";
      else if(c!==original&&!left)warning="原色至少要保留一块地。";
      else if(!goal&&available().has(c))warning="该颜色已使用，请换色或从下拉框选定归属。";
      else if(!picked.some(r=>colour(r)!==c))warning="所选地块已属于该国家。";
      else if(!goal&&count>=512&&!colours.slice(1).some(k=>!rows.some(r=>!chosen.has(r.id)&&colour(r)===k)))warning="已达 512 个国家上限。";
      el("Assign").disabled=!!warning;
      el("Hint").textContent=warning||(goal?"仅更改选中的地块，空组会自动移除。":"选中的地块共用一个新国色。");
      el("Reset").disabled=!assigned.length;
      el("Auto").disabled=!plan.size||count+new Set(plan.values()).size>512;
      el("Auto").title="仅处理原归属明确且原国色可用的地块。";
      el("Apply").disabled=!changed();
      if(edited&&changed())status("应用拆分会清除本次国界修正。取消可保留原修正。",true);
      else if(assigned.length)status("已分为 "+colours.length+" 组。可将离岛划入已有组，或还原该颜色。");
      else if(plan.size)status("可按原归属拆分，参考地块内原国家占比，低于 80% 的地块保留原色。");
      else status("按补齐前的色块识别。斜角接触不算相连。");
      list();draw();
    }
    function finish(){
      change(current);el("Side").scrollTop=0;
    }
    on("Source","change",e=>change(+e.target.value));
    on("List","click",e=>{
      const b=e.target.closest("button");if(!b)return;
      if(b.dataset.locate)locate(scan.rows[+b.dataset.locate-1]);
      else pick(scan.rows[+b.dataset.id-1],false);
    });
    on("Clear","click",()=>{
      chosen.clear();customColour=false;el("Colour").value=defaultColour();display();
    });
    on("Related","click",()=>{
      const key=scan.rows[chosen.values().next().value-1]?.owner;
      if(!key)return;
      for(const r of parts.get(current))if(r.owner===key&&r.share>=.8)chosen.add(r.id);
      if(!customColour)el("Colour").value=defaultColour();
      display();
    });
    on("Goal","change",()=>display());
    on("Colour","change",()=>{customColour=true;display();});
    on("Assign","click",()=>{
      const c=el("Goal").value||el("Colour").value;
      for(const id of chosen){
        const r=scan.rows[id-1];
        if(c===sourceById.get(current))draft.delete(r.at);else draft.set(r.at,c);
      }
      finish();
    });
    on("Auto","click",()=>{for(const [key,c] of plan)draft.set(key,c);finish();});
    on("Reset","click",()=>{for(const r of parts.get(current))draft.delete(r.at);finish();});
    on("Scope","change",()=>{page=0;list();el("List").scrollTop=0;});
    for(const k of ["Back","Next"])on(k,"click",()=>{page+=k==="Next"?1:-1;list();el("List").scrollTop=0;});
    on("Apply","click",()=>{
      const base=districtSplitBuild(raw,scan,draft);
      apply(base,new Map(draft));quit();
    });
    for(const k of ["Close","Cancel"])on(k,"click",quit);
    dlg.addEventListener("cancel",e=>{e.preventDefault();quit();},{signal:abort.signal});
    dlg.addEventListener("keydown",e=>e.stopPropagation(),{signal:abort.signal});
    active=quit;
    el("Source").replaceChildren(...ranked.map(id=>new Option(sourceById.get(id)+" · "+parts.get(id).length+" 块"+(suggested.has(id)?" · 有建议":""),id)));
    makeMap();change(current);dlg.showModal();el("Side").scrollTop=0;
  }
  return {open,close};
})();
