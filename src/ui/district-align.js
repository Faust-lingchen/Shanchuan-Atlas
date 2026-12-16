// All changes live in this dialog until Apply. It never paints the project.
const districtAlign=(()=>{
  const F=districtFit;
  const tidy=n=>+n.toFixed(4);
  let session=null;
  function close(){session?.close();}
  function surface(W,H){
    const c=document.createElement("canvas");c.width=W;c.height=H;return c;
  }
  function terrain(W,H,land,meters){
    const relief=surface(W,H),edge=surface(W,H);
    const a=relief.getContext("2d"),b=edge.getContext("2d");
    const base=a.createImageData(W,H),shore=b.createImageData(W,H);
    for(let i=0,j=0;i<land.length;i++,j+=4){
      const x=i%W,coast=land[i]&&((x&&!land[i-1])||(x<W-1&&!land[i+1])||
        (i>=W&&!land[i-W])||(i<land.length-W&&!land[i+W]));
      const z=meters?.[i]||0;
      const light=land[i]?Math.min(60,Math.sqrt(Math.max(0,z))*.85)+
        Math.max(-28,Math.min(28,((meters?.[i-W]??z)-z)*.16)):0;
      base.data[j]=land[i]?133+light:24;
      base.data[j+1]=land[i]?156+light*.85:55;
      base.data[j+2]=land[i]?142+light*.8:74;
      base.data[j+3]=255;
      if(coast){shore.data[j]=103;shore.data[j+1]=240;shore.data[j+2]=223;shore.data[j+3]=255;}
    }
    a.putImageData(base,0,0);b.putImageData(shore,0,0);
    return {relief,edge};
  }
  function open({pic,W,H,land,meters,blank,initial,apply}){
    close();
    const dlg=$("daRegister"),canvas=$("rgCanvas"),g=canvas.getContext("2d");
    const {relief,edge}=terrain(W,H,land,meters);
    const image=surface(W,H),ctx=image.getContext("2d",{willReadFrequently:true});
    const size=pic.width+" × "+pic.height+"   →   "+W+" × "+H;
    ctx.imageSmoothingEnabled=false;ctx.drawImage(pic,0,0,W,H);
    if(blank){
      const data=ctx.getImageData(0,0,W,H);
      districtData.clearBackground(data.data,blank);ctx.putImageData(data,0,0);
    }
    let t={...(initial?.t||F.identity())},pairs=initial?.pairs.slice()||[];
    let mode="move",first=null,drag=null,space=false,frame=0,busy=false;
    let zoom=1,cx=W/2,cy=H/2;
    const signal=new AbortController();
    const on=(el,k,f,opt={})=>el.addEventListener(k,f,{...opt,signal:signal.signal});
    const el=id=>$("rg"+id);
    const fields=[["X","dx",1],["Y","dy",1],["W","sx",100],["H","sy",100],["A","angle",1]];
    const M=()=>F.matrix(t,W,H);
    const inside=p=>p.x>=0&&p.x<=W&&p.y>=0&&p.y<=H;
    const notice=(text,warn=false)=>{
      el("Status").textContent=text;
      el("Status").dataset.warn=String(warn);
    };
    let comparison=null,stopJob=null,sea="",unkeyed=null;
    const percent=x=>+(x*100).toFixed(2)+"%";
    const hintAuto=(text,warn=false)=>{
      el("AutoTip").textContent=text;el("AutoTip").dataset.warn=String(warn);
    };
    const idleHint="按海陆轮廓估算位置、角度与比例。";
    function discardComparison(){
      if(comparison){
        comparison=null;el("Match").hidden=true;el("Auto").disabled=!!first;
      }
      hintAuto(idleHint);
    }
    function compare(after){
      if(!comparison||busy)return;
      t={...(after?comparison.fit:comparison.previous)};
      el("Before").setAttribute("aria-pressed",String(!after));
      el("After").setAttribute("aria-pressed",String(after));
      selectMode("move");
      notice(after?"已显示匹配结果。请核对海角与离岛，再应用到预览。":
        "正在查看匹配前的位置。应用时将使用当前所见的位置。");
    }
    function endSearch(){
      stopJob=null;busy=false;el("Main").inert=false;el("Stop").hidden=true;
      el("Apply").disabled=!!first;el("Auto").disabled=!!first||!!comparison;
    }
    function stopSearch(){
      if(!stopJob)return;
      stopJob();endSearch();hintAuto(idleHint);notice("已停止匹配，原位置未变。");
    }
    function completeMatch(result){
      if(session!==handle||!stopJob)return;
      endSearch();
      const {state,before,after}=result;
      const note={
        opaque:"旧图没有可辨认的透明海域。请指定空白底色，或用控制点配准。",
        sparse:"可用海岸过少或过于零碎，请改用控制点。",
        weak:"轮廓差异较大，已保留原位置。请检查底色或添加控制点。",
        ambiguous:"多个方向的轮廓相似，已保留原位置。请添加控制点。",
        error:"未能完成匹配，仍可手动配准。"
      };
      if(state==="same"){
        hintAuto("当前陆地重合率 "+percent(before)+"，无需移动。");
        notice("已保留当前位置。");return;
      }
      if(state!=="ready"||!F.valid(result.t,W,H)){
        hintAuto(note[state]||note.error,true);notice("已保留当前位置。");return;
      }
      comparison={previous:{...t},fit:result.t};
      el("Scores").textContent=percent(before)+" → "+percent(after);
      el("Match").hidden=false;
      hintAuto("");
      compare(true);
    }
    function match(){
      if(busy||first||comparison)return;
      discardComparison();
      const pixels=ctx.getImageData(0,0,W,H).data;
      const source=new Uint8Array(W*H);
      let n=0;
      for(let i=0;i<source.length;i++)if(pixels[4*i+3]>=128){source[i]=1;n++;}
      if(!blank&&n>source.length*.97){
        sea=districtImport.seaColor(pixels,land)||borderColour(pixels);
        if(sea){
          el("Key").style.setProperty("--sea-chip",sea);
          el("Key").textContent="将 "+sea+" 设为空白并匹配";
          el("Key").hidden=false;
          hintAuto("旧图几乎全不透明。仅当下方颜色是海洋且未被国家使用时，才将它设为空白。",true);
          return;
        }
      }
      busy=true;drag=null;space=false;el("Main").inert=true;
      el("Apply").disabled=true;el("Stop").hidden=false;
      const show=pct=>notice("正在匹配海岸 "+pct+"%");
      show(0);
      try{
        stopJob=districtCoastWorker({source,target:Uint8Array.from(land),W,H,start:{...t}},show,completeMatch);
      }catch{
        endSearch();hintAuto("未能完成匹配，仍可手动配准。",true);
        notice("已保留当前位置。");
      }
    }
    // A border majority is useful for an offset opaque image. It is never
    // applied without a specific user action. No fuzzy colour removal.
    function borderColour(pixels){
      const counts=new Map();
      let best=0,value=0,total=0;
      const add=i=>{
        total++;i*=4;if(pixels[i+3]<128)return;
        const c=(pixels[i]<<16)|(pixels[i+1]<<8)|pixels[i+2];
        const n=(counts.get(c)||0)+1;counts.set(c,n);
        if(n>best){best=n;value=c;}
      };
      for(let x=0;x<W;x++){add(x);add(W*(H-1)+x);}
      for(let y=1;y<H-1;y++){add(y*W);add(y*W+W-1);}
      return best>=total*.7?"#"+value.toString(16).padStart(6,"0"):"";
    }
    on(el("Key"),"click",()=>{
      if(busy||first)return;
      if(unkeyed){
        ctx.putImageData(unkeyed,0,0);unkeyed=null;blank="";
        el("Key").hidden=true;discardComparison();paint();return;
      }
      if(!sea)return;
      unkeyed=ctx.getImageData(0,0,W,H);
      const keyed=new ImageData(new Uint8ClampedArray(unkeyed.data),W,H);
      blank=sea;districtData.clearBackground(keyed.data,blank);
      ctx.putImageData(keyed,0,0);
      el("Key").textContent="恢复原底色 "+blank;
      paint();match();
    });
    on(el("Auto"),"click",match);
    on(el("Stop"),"click",stopSearch);
    on(el("Before"),"click",()=>compare(false));
    on(el("After"),"click",()=>compare(true));
    el("Match").hidden=el("Key").hidden=el("Stop").hidden=true;
    hintAuto(idleHint);
    function view(){
      const r=canvas.getBoundingClientRect();
      const scale=Math.max(.001,Math.min(r.width/W,r.height/H)*.94*zoom);
      return {r,scale,x:r.width/2-cx*scale,y:r.height/2-cy*scale};
    }
    function point(e){
      const {r,x,y,scale}=view();
      return {x:(e.clientX-r.left-x)/scale,y:(e.clientY-r.top-y)/scale};
    }
    function render(){
      frame=0;
      const {r,scale,x,y}=view();
      if(!r.width||!r.height)return;
      const dpr=Math.min(2,devicePixelRatio||1);
      const width=Math.round(r.width*dpr),height=Math.round(r.height*dpr);
      if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
      g.setTransform(dpr,0,0,dpr,0,0);
      g.clearRect(0,0,r.width,r.height);
      g.save();g.translate(x,y);g.scale(scale,scale);
      g.imageSmoothingEnabled=scale<1;
      g.drawImage(relief,0,0);
      const m=M(),alpha=+el("Opacity").value/100;
      // Isolate each landmark during picking, then revert to the blend.
      const picking=mode==="pick";
      g.save();g.transform(...m);
      g.globalAlpha=picking?(first?0:1):alpha;
      g.drawImage(image,0,0);
      if(g.globalAlpha){
        g.strokeStyle="#ffcf85";g.lineWidth=1/scale;
        g.setLineDash([6/scale,5/scale]);g.strokeRect(0,0,W,H);
      }
      g.restore();
      g.strokeStyle="#8fa8bf99";g.lineWidth=1/scale;g.strokeRect(0,0,W,H);
      if(picking?!!first:el("Shore").checked){
        // Keep one-cell coastlines visible even at overview scale.
        g.imageSmoothingEnabled=true;
        const n=Math.min(5,Math.ceil(1/scale));
        for(let i=0;i<n;i++)g.drawImage(edge,0,0);
      }
      g.restore();
      const screen=p=>[p.x*scale+x,p.y*scale+y];
      function marker(a,b,i){
        const [u,v]=screen(F.map(m,a));
        const [j,k]=b?screen(b):[u,v];
        g.save();g.lineWidth=1.6;g.lineCap="round";
        if(!picking&&b){
          g.beginPath();g.moveTo(u,v);g.lineTo(j,k);g.strokeStyle="#152831";g.lineWidth=3.5;g.stroke();
          g.lineWidth=1.4;g.strokeStyle="#f7f4da";g.setLineDash([4,4]);g.stroke();g.setLineDash([]);
        }
        if(!picking||!first||!b){
          g.beginPath();g.arc(u,v,5,0,Math.PI*2);g.fillStyle="#ffc36a";g.fill();
          g.strokeStyle="#29241b";g.stroke();
        }
        if(b&&(!picking||first)){
          g.beginPath();g.arc(j,k,8,0,Math.PI*2);
          g.moveTo(j-11,k);g.lineTo(j+11,k);g.moveTo(j,k-11);g.lineTo(j,k+11);
          g.strokeStyle="#142c37";g.lineWidth=3.5;g.stroke();g.lineWidth=1.7;g.strokeStyle="#73ffea";g.stroke();
        }
        const [lx,ly]=picking&&first&&b?[j,k]:[u,v];
        g.fillStyle="#102638ed";g.beginPath();g.arc(lx+13,ly-14,10,0,Math.PI*2);g.fill();
        g.fillStyle="#fff";g.font="bold 12px system-ui";g.textBaseline="middle";g.textAlign="center";g.fillText(i+1,lx+13,ly-14);
        g.restore();
      }
      pairs.forEach(({from,to},i)=>marker(from,to,i));
      if(first)marker(first,null,pairs.length);
    }
    function paint(){if(!frame)frame=requestAnimationFrame(render);}
    const ro=new ResizeObserver(paint);
    function sync(editing=null){
      for(const [id,k,mul] of fields)if(el(id)!==editing)el(id).value=tidy(t[k]*mul);
      el("Fit").textContent=Math.round(zoom*100)+"%";
      el("Pct").textContent=el("Opacity").value+"%";
      canvas.dataset.mode=mode;
      for(const id of ["Move","Pan","Pick"])el(id).setAttribute("aria-pressed",String(mode===id.toLowerCase()));
      el("Badge").textContent=mode==="pick"?(first?"② 点击底图上的对应位置":"① 点击旧图上的地标"):"";
      el("Legend").hidden=mode==="pick";
      el("Legend").lastElementChild.hidden=!el("Shore").checked;
      el("Opacity").disabled=el("Shore").disabled=mode==="pick";
      el("Key").disabled=!!first;
      el("Clear").disabled=!pairs.length&&!first;
      el("Solve").disabled=!pairs.length||!!first;
      el("Auto").disabled=!!first||!!comparison;
      el("Apply").disabled=!!first||busy;
      if(mode==="pick")notice(first?"按 Esc 取消当前选点。":"选点时单独显示对应图层。");
      else notice("此处只更新预览，确认替换后才写入政区。");
      details();paint();
    }
    function details(){
      const list=el("List"),m=M();
      let total=0;
      if(list.children.length!==pairs.length){
        list.replaceChildren();
        pairs.forEach((p,i)=>{
          const row=document.createElement("div"),n=document.createElement("b"),label=document.createElement("span"),b=document.createElement("button");
          n.textContent=i+1;b.textContent="×";b.title="移除点对 "+(i+1);
          b.setAttribute("aria-label",b.title);
          b.onclick=()=>{pairs.splice(i,1);first=null;sync();};
          row.append(n,label,b);list.append(row);
        });
      }
      pairs.forEach((p,i)=>{
        const err=F.error(m,p);total+=err*err;
        const pos=v=>Math.round(v.x)+", "+Math.round(v.y);
        list.children[i].children[1].textContent=pos(p.from)+" → "+pos(p.to)+"\n"+"偏差 "+err.toFixed(2)+" 格";
      });
      el("Results").textContent=pairs.length?"均方根误差 "+Math.sqrt(total/pairs.length).toFixed(2)+" 格":"";
    }
    function selectMode(next){
      mode=next;first=null;drag=null;sync();canvas.focus({preventScroll:true});
    }
    function pick(p){
      if(!first){
        if(pairs.length>=24)return notice("最多使用 24 对控制点。",true);
        const q=F.map(F.inverse(M()),p);
        if(!inside(q))return notice("请在旧图范围内选点。",true);
        first=q;sync();
      }else{
        if(!inside(p))return notice("请在底图范围内选点。",true);
        pairs.push({from:first,to:p});first=null;sync();
        el("List").scrollTop=el("List").scrollHeight;
        notice("已配对。可继续选点，或按控制点对齐。");
      }
    }
    function zoomAt(f,p={x:cx,y:cy}){
      const next=clamp(zoom*f,.25,64);
      cx=p.x+(cx-p.x)*zoom/next;cy=p.y+(cy-p.y)*zoom/next;
      zoom=next;el("Fit").textContent=Math.round(zoom*100)+"%";paint();
    }
    function move(x,y){
      if(comparison)discardComparison();
      t.dx=clamp(x,-2*W,2*W);t.dy=clamp(y,-2*H,2*H);
      el("X").value=tidy(t.dx);el("Y").value=tidy(t.dy);details();paint();
    }
    on(canvas,"pointerdown",e=>{
      if(busy||drag||e.button>1)return;
      e.preventDefault();canvas.focus({preventScroll:true});canvas.setPointerCapture(e.pointerId);
      drag={id:e.pointerId,x:e.clientX,y:e.clientY,cx,cy,dx:t.dx,dy:t.dy,
        mode:space||e.button===1?"pan":mode,scale:view().scale};
    });
    on(canvas,"pointermove",e=>{
      if(drag?.id!==e.pointerId)return;
      const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
      if(drag.mode==="pick"&&Math.hypot(dx,dy)>4)drag.mode="pan";
      if(drag.mode==="pan"){
        cx=drag.cx-dx/drag.scale;cy=drag.cy-dy/drag.scale;paint();
      }
      if(drag.mode==="move")move(drag.dx+dx/drag.scale,drag.dy+dy/drag.scale);
    });
    on(canvas,"pointerup",e=>{
      if(drag?.id!==e.pointerId)return;
      if(drag.mode==="pick")pick(point(e));
      drag=null;
    });
    for(const k of ["pointercancel","lostpointercapture"])on(canvas,k,e=>{if(drag?.id===e.pointerId)drag=null;});
    on(canvas,"wheel",e=>{e.preventDefault();if(!drag)zoomAt(e.deltaY>0 ? .8 : 1.25,point(e));},{passive:false});
    on(dlg,"keydown",e=>{
      e.stopPropagation();
      if(e.key==="Escape"&&first){e.preventDefault();first=null;sync();return;}
      if(e.target!==canvas||busy)return;
      if(e.code==="Space"){e.preventDefault();space=true;return;}
      const dir={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
      if(dir&&mode==="move"){
        e.preventDefault();const d=e.shiftKey?10:1;
        move(t.dx+dir[0]*d,t.dy+dir[1]*d);
      }
    });
    on(dlg,"keyup",e=>{if(e.code==="Space")space=false;e.stopPropagation();});
    on(canvas,"blur",()=>{space=false;});
    on(dlg,"cancel",e=>{e.preventDefault();if(stopJob)stopSearch();else if(!busy)close();});
    for(const id of ["Move","Pan","Pick"])on(el(id),"click",()=>selectMode(id.toLowerCase()));
    on(el("Fit"),"click",()=>{cx=W/2;cy=H/2;zoom=1;zoomAt(1);});
    on(el("In"),"click",()=>zoomAt(1.5));
    on(el("Out"),"click",()=>zoomAt(1/1.5));
    on(el("Opacity"),"input",()=>{el("Pct").textContent=el("Opacity").value+"%";paint();});
    on(el("Shore"),"change",()=>{el("Legend").lastElementChild.hidden=!el("Shore").checked;paint();});
    on(el("Reset"),"click",()=>{discardComparison();t=F.identity();cx=W/2;cy=H/2;zoom=1;selectMode("move");});
    on(el("Clear"),"click",()=>{pairs=[];first=null;sync();});
    on(el("Solve"),"click",()=>{
      try{t=F.solve(pairs,t,W,H);discardComparison();selectMode("move");}
      catch(err){notice(err.message,true);}
    });
    for(const [id,k,mul] of fields){
      const input=el(id);
      const modify=()=>{
        const val=input.valueAsNumber/mul;
        const next={...t,[k]:val};
        if((k==="sx"||k==="sy")&&el("Lock").checked){
          const other=k==="sx"?"sy":"sx";
          next[other]=t[other]*val/t[k];
        }
        if(!F.valid(next,W,H))return false;
        discardComparison();t=next;
        if(mode==="pick"){first=null;mode="move";}
        sync(input);
        return true;
      };
      on(input,"input",()=>{if(!modify())el("Apply").disabled=true;});
      on(input,"change",()=>{
        if(!modify()){sync();notice("数值超出范围，已还原。比例为 1% 至 2000%，旋转不超过 180°。",true);}
      });
      on(input,"blur",()=>{if(!input.value)sync();});
    }
    for(const id of ["Close","Cancel"])on(el(id),"click",()=>{if(stopJob||!busy)close();});
    on(el("Apply"),"click",async()=>{
      if(first||busy)return;
      busy=true;el("Apply").disabled=true;el("Main").inert=true;
      notice("正在重新识别政区…");
      try{
        await apply({t:{...t},blank,pairs:pairs.slice(),opacity:+el("Opacity").value,shore:el("Shore").checked,lock:el("Lock").checked});
        if(session===handle)close();
      }catch(err){
        if(session===handle){busy=false;el("Main").inert=false;el("Apply").disabled=false;notice(err.message,true);}
      }
    });
    const handle={close(){
      session=null;stopJob?.();unkeyed=null;signal.abort();ro.disconnect();cancelAnimationFrame(frame);el("Main").inert=false;
      dlg.close();el("List").replaceChildren();
      for(const c of [canvas,relief,edge,image])c.width=c.height=0;
    }};
    session=handle;
    el("Size").textContent=size;
    el("Opacity").value=initial?.opacity??65;
    el("Opacity").style.setProperty("--pct",el("Opacity").value+"%");
    el("Shore").checked=initial?.shore??true;
    el("Lock").checked=initial?.lock??true;
    el("X").min=-2*W;el("X").max=2*W;el("Y").min=-2*H;el("Y").max=2*H;
    dlg.showModal();ro.observe(canvas);selectMode("move");
  }
  return {open,close};
})();
