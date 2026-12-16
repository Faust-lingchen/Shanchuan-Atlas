const districtDeltaPanel=(()=>{
  const pretty=n=>n.toLocaleString("en-US");
  let active=null;
  function close(){active?.();}
  function open({W,H,land,oldItems,previous,items,next,base,saved,prior,links,apply}){
    close();
    const dlg=$("daDelta"),el=id=>$("dd"+id),canvas=el("Canvas"),g=canvas.getContext("2d");
    const abort=new AbortController(),on=(target,k,fn,opts={})=>target.addEventListener(k,fn,{...opts,signal:abort.signal});
    const click=(id,fn)=>on(el(id),"click",fn);
    const colors=["","#ff6476","#44e7cb","#ffd05a","#bd96ff"],kinds=colors.map((_,i)=>i?el("K"+i).querySelector("span").textContent:"");
    const edits=new Map(saved),old=new Map(oldItems.map(o=>[o.id,o])),fresh=new Map(items.map(o=>[o.id,o]));
    const root=districtData.graph(oldItems).root;
    const sheet=document.createElement("canvas");sheet.width=W;sheet.height=H;
    const ctx=sheet.getContext("2d"),pic=ctx.createImageData(W,H);
    const rgba=new Uint32Array(pic.data.buffer);
    const rgb=c=>{const v=parseInt(c.slice(1),16);return (0xff000000|(v>>16)|(v&65280)|((v&255)<<16))>>>0;};
    const palette=list=>{
      const result=new Uint32Array(1+Math.max(0,...list.map(o=>o.id)));
      result[0]=rgb("#d2d8cc");for(const o of list)result[o.id]=rgb(o.color);return result;
    };
    const tint=c=>"#"+[1,3,5].map(i=>(Math.round(parseInt(c.slice(i,i+2),16)*.68)+22).toString(16).padStart(2,"0")).join("");
    const subdued=palette(items.map(o=>({...o,color:tint(o.color)})));
    const before=palette(oldItems),after=palette(items),marked=colors.map(c=>c?rgb(c):0),ocean=rgb("#1b4056");
    let conflict=false;
    let report=null,list=[],index=0,filter=0,mode="Highlight",drag=null,zoom=1,cx=W/2,cy=H/2,job=null,url=null,frame=0;
    const current=()=>list[index];
    const result=r=>edits.get(r.id)??r.to;
    const currentName=id=>old.get(id)?.name||"未分配";
    const importedName=id=>{
      if(!id)return "未分配";
      const o=fresh.get(id);
      return (mapped.get(id)||o.name)+"  "+o.color;
    };
    const mapped=new Map();
    function release(){
      job?.terminate();job=null;
      if(url)URL.revokeObjectURL(url);url=null;
    }
    function quit(){
      if(active!==quit)return;
      active=null;abort.abort();release();ro.disconnect();cancelAnimationFrame(frame);
      dlg.close();el("Choice").replaceChildren();canvas.width=canvas.height=sheet.width=sheet.height=0;
    }
    function view(){
      const r=canvas.getBoundingClientRect(),fit=.95*Math.min(r.width/W,r.height/H);
      const scale=fit*zoom;
      return {r,fit,scale,x:r.width/2-cx*scale,y:r.height/2-cy*scale};
    }
    function paint(){
      if(!frame)frame=requestAnimationFrame(draw);
    }
    function draw(){
      frame=0;if(!report)return;
      const {r,scale,x,y}=view(),dpr=Math.min(2,devicePixelRatio||1);
      const width=Math.round(r.width*dpr),height=Math.round(r.height*dpr);
      if(!width||!height)return;
      if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
      g.setTransform(dpr,0,0,dpr,0,0);g.clearRect(0,0,r.width,r.height);
      g.imageSmoothingEnabled=scale<1;g.drawImage(sheet,x,y,W*scale,H*scale);
      g.strokeStyle="#a4c2d677";g.lineWidth=1;g.strokeRect(x,y,W*scale,H*scale);
      // At overview scale a one-cell island could disappear in the sampler.
      if(mode==="Highlight"&&scale<2)for(const t of list){
        if(Math.max(t.x1-t.x0,t.y1-t.y0)*scale>5)continue;
        g.fillStyle=edits.has(t.id)?"#ffffff":colors[t.kind];
        g.fillRect(x+(t.x0+.5)*scale-1.5,y+(t.y0+.5)*scale-1.5,3,3);
      }
      const a=current();
      if(a&&mode==="Highlight"){
        const left=x+a.x0*scale-6,top=y+a.y0*scale-6,bw=(a.x1-a.x0+1)*scale+12,bh=(a.y1-a.y0+1)*scale+12;
        g.lineWidth=4;g.strokeStyle="#102535";g.strokeRect(left,top,bw,bh);
        g.lineWidth=2;g.strokeStyle="#fff";g.strokeRect(left,top,bw,bh);
      }
      el("Zoom").textContent=pretty(Math.round(zoom*100))+"%";
    }
    function raster(){
      if(!report)return;
      const {labels,regions}=report;
      const ink=new Uint32Array(regions.length),surface=mode==="Highlight"?subdued:after;
      if(mode!=="Old")for(let i=1;i<regions.length;i++){
        const t=regions[i],visible=mode==="Highlight"&&(!filter||filter===t.kind);
        ink[i]=visible?(edits.has(i)?0xffffffff:marked[t.kind]):surface[result(t)];
      }
      for(let i=0;i<land.length;i++){
        rgba[i]=!land[i]?ocean:mode==="Old"?before[root[previous[i]]]:labels[i]?ink[labels[i]]:surface[next[i]];
      }
      ctx.putImageData(pic,0,0);paint();
    }
    function switchMode(id){
      mode=id;
      for(const m of ["Old","New","Highlight"])el(m).setAttribute("aria-pressed",String(id===m));
      raster();
    }
    function reset(){zoom=1;cx=W/2;cy=H/2;paint();}
    function locate(){
      const a=current();if(!a)return;
      const {r,fit}=view();
      cx=(a.x0+a.x1+1)/2;cy=(a.y0+a.y1+1)/2;
      zoom=clamp(.62*Math.min(r.width/(a.x1-a.x0+1),r.height/(a.y1-a.y0+1))/fit,1,Math.min(512,25/fit));paint();
    }
    function zoomAt(f,p){
      const {r,scale}=view(),z=clamp(zoom*f,1,512);
      if(z===1)return reset();
      if(p){
        cx=clamp(cx+(p.clientX-r.left-r.width/2)*(1-zoom/z)/scale,0,W);
        cy=clamp(cy+(p.clientY-r.top-r.height/2)*(1-zoom/z)/scale,0,H);
      }
      zoom=z;paint();
    }
    function info(){
      const a=current();
      if(conflict)return;
      el("Detail").hidden=!a;
      if(a){
        el("Index").textContent=pretty(index+1)+" / "+pretty(list.length);
        el("Kind").textContent=kinds[a.kind];
        el("Size").textContent=pretty(a.n)+" 格"+(a.filled?" · "+"自动补齐"+" "+pretty(a.filled):"")+"  ·  ("+a.x0+", "+a.y0+")";
        el("Prev").disabled=el("Next").disabled=list.length<2;
        el("From").textContent=currentName(a.from);
        el("To").textContent=importedName(a.to);
        el("From").previousElementSibling.style.background=old.get(a.from)?.color||"#d2d8cc";
        el("To").previousElementSibling.style.background=fresh.get(a.to)?.color||"#d2d8cc";
        el("Choice").value=result(a);
        el("Keep").disabled=a.keep==null||a.keep===result(a);
        el("Revert").disabled=!edits.has(a.id);
        el("Reason").textContent=a.keep==null?"原国家未对应。可手动选择归属，或返回国家对应表。":
          edits.has(a.id)?"已修正，白色标出。切换到导入结果查看选定国色。":"";
      }
      let cells=0;
      for(const id of edits.keys())cells+=report.regions[id].n;
      el("Clear").disabled=!edits.size;
      el("KeepAll").disabled=!report.counts[1];
      el("Status").textContent=edits.size?"已修正 "+pretty(edits.size)+" 处，共 "+pretty(cells)+" 格":
        "仅更新导入预览，确认替换后才写入工程。";
    }
    function select(k,focus=true){
      index=list.length?(k+list.length)%list.length:0;
      info();if(focus)locate();else paint();
    }
    function show(kind){
      if(!report)return;
      filter=kind;
      list=report.sorted.filter(a=>!kind||a.kind===kind);
      for(let k=0;k<5;k++)el(k?"K"+k:"All").setAttribute("aria-pressed",String(k===kind));
      reset();select(0,false);switchMode("Highlight");
    }
    function edit(id){
      const a=current();if(!a||id==null)return;
      if(id===a.to)edits.delete(a.id);else edits.set(a.id,id);
      info();switchMode("Highlight");
    }
    function stop(text){
      release();el("Notice").textContent=text;el("Status").textContent="";
    }
    function ready(data){
      if(active!==quit)return;
      release();
      if(data.fragmented)return stop("差异过于零碎，请先清除旧界线或检查配准。");
      report=data;
      const {regions,counts,match}=data;
      for(const o of oldItems)if(match[o.id])mapped.set(match[o.id],o.name);
      el("Choice").replaceChildren(new Option("未分配",0),...items.map(o=>new Option(importedName(o.id),o.id)));
      if(prior&&edits.size){
        // A later change to the project can split or renumber components.
        // Never replay a saved decision on a different patch.
        for(let i=0;i<next.length;i++){
          if((edits.get(data.labels[i])??next[i])!==prior[i]){conflict=true;break;}
        }
        if([...edits.keys()].some(id=>!regions[id]))conflict=true;
      }
      data.sorted=regions.slice(1).sort((a,b)=>b.n-a.n||a.id-b.id);
      el("Notice").textContent=counts[0]?"":"陆地归属一致，没有发现国界差异。";
      el("Total").textContent=pretty(regions.length-1)+" 处差异 · "+pretty(counts[0])+" 格";
      for(let k=1;k<=4;k++){
        const b=el("K"+k);b.querySelector("b").textContent=pretty(counts[k]);
        b.style.setProperty("--chip",colors[k]);b.disabled=!counts[k];
      }
      el("Batch").hidden=!counts[0];el("Apply").disabled=false;el("Side").inert=false;
      el("Tools").inert=false;
      if(conflict){
        edits.clear();el("Detail").hidden=true;el("Batch").hidden=false;
        el("Clear").disabled=false;el("Apply").disabled=el("KeepAll").disabled=true;
        el("Status").textContent="现有政区已变化。请取消返回，或清除全部修正后重新核查。";
      }
      show(0);
    }
    const ro=new ResizeObserver(paint);
    for(const k of ["Close","Cancel"])click(k,quit);
    on(dlg,"cancel",e=>{e.preventDefault();quit();});
    on(dlg,"keydown",e=>{
      e.stopPropagation();
      if(!report||e.target.tagName==="SELECT")return;
      if(e.key==="ArrowRight"||e.key==="ArrowLeft"){e.preventDefault();select(index+(e.key==="ArrowRight"?1:-1));}
    });
    for(const k of ["Old","New","Highlight"])click(k,()=>switchMode(k));
    for(let k=0;k<=4;k++)click(k?"K"+k:"All",()=>show(k));
    click("Prev",()=>select(index-1));click("Next",()=>select(index+1));click("Locate",locate);
    click("Fit",reset);click("Plus",()=>zoomAt(1.5));click("Minus",()=>zoomAt(1/1.5));
    click("Keep",()=>edit(current()?.keep));click("Revert",()=>edit(current()?.to));
    on(el("Choice"),"change",()=>edit(+el("Choice").value));
    click("KeepAll",()=>{
      for(const a of report.sorted)if(a.kind===1)edits.set(a.id,a.keep);
      show(1);
    });
    click("Clear",()=>{
      edits.clear();conflict=false;el("Apply").disabled=false;
      el("Batch").hidden=!report.counts[0];info();switchMode("Highlight");
    });
    click("Apply",()=>{
      if(!report)return;
      const out=edits.size?districtDeltaApply(next,report,edits,items):next;
      if(!out.some(Boolean)){
        el("Status").textContent="修正后没有已分配陆地，请保留至少一个地块。";return;
      }
      apply(out,edits);quit();
    });
    on(canvas,"wheel",e=>{e.preventDefault();zoomAt(e.deltaY<0?1.25:.8,e);},{passive:false});
    on(canvas,"pointerdown",e=>{
      if(!report||drag||e.button>1)return;
      canvas.setPointerCapture(e.pointerId);
      drag={id:e.pointerId,x:e.clientX,y:e.clientY,cx,cy,scale:view().scale,moved:false};
    });
    on(canvas,"pointermove",e=>{
      if(drag?.id!==e.pointerId)return;
      const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
      if(!drag.moved&&Math.hypot(dx,dy)<4)return;
      drag.moved=true;cx=clamp(drag.cx-dx/drag.scale,0,W);cy=clamp(drag.cy-dy/drag.scale,0,H);paint();
    });
    on(canvas,"pointerup",e=>{
      if(drag?.id!==e.pointerId)return;
      const {moved}=drag;drag=null;if(moved)return;
      const {r,scale,x,y}=view(),u=(e.clientX-r.left-x)/scale,v=(e.clientY-r.top-y)/scale;
      const id=u>=0&&u<W&&v>=0&&v<H?report.labels[(v|0)*W+(u|0)]:0;
      let k=id?list.findIndex(t=>t.id===id):-1;
      if(k<0){
        let best=9;
        list.forEach((a,i)=>{
          const distance=Math.hypot(u-a.x0-.5,v-a.y0-.5)*scale;
          if(distance<best){best=distance;k=i;}
        });
      }
      if(k>=0){select(k);if(mode!=="Highlight")switchMode("Highlight");}
    });
    on(canvas,"lostpointercapture",()=>{drag=null;});
    active=quit;
    el("Detail").hidden=el("Batch").hidden=el("Apply").disabled=el("Side").inert=el("Tools").inert=true;
    for(let k=1;k<=4;k++)el("K"+k).querySelector("b").textContent="–";
    for(const k of ["Zoom","Total","Status"])el(k).textContent="";
    el("Notice").textContent="正在比较国界…";
    dlg.showModal();ro.observe(canvas);el("Side").scrollTop=0;
    const fail=()=>stop("暂时无法核查差异。可关闭窗口返回导入预览。");
    try{
      url=URL.createObjectURL(new Blob(["onmessage=e=>{const r=(",districtDelta.toString(),
        ")(e.data);postMessage(r,r.labels?[r.labels.buffer]:[])}"],{type:"text/javascript"}));
      job=new Worker(url);job.onmessage=e=>ready(e.data);job.onerror=fail;
      const colours=list=>list.map(({id,parent,color})=>({id,parent,color}));
      // No project buffer is transferred out of the main thread.
      job.postMessage({W,land,oldItems:colours(oldItems),previous,items:colours(items),next,base,
        match:links.byOld,created:items.filter(o=>links.mode.get(o.id)==="new").map(o=>o.id)});
    }catch{fail();}
  }
  return {open,close};
})();
