const brushNotes={
  raise:"沿笔迹升高，边缘渐弱。单笔只计算一次高差。",lower:"沿笔迹降低。最低保留 1 米，不改变岸线。",
  grade:"向目标海拔靠拢。强度 100% 时中心区域达到目标值。",pick:"点击陆地拾取海拔，随后切换到定高。",
  soft:"按邻域平均值平滑高程。",rough:"叠加局部起伏，单笔高差控制振幅。",
  ridge:"沿笔迹塑造带状山脊。",valley:"沿笔迹切出狭长谷底。",erode:"削低陡坡和山顶，保留低洼处。",
  lock:"涂抹保护区。蓝色斜纹区域不会被笔刷或局部生成改变。",unlock:"涂抹解除高程锁定。",
  box:"拖动矩形，限制笔刷范围或局部生成。Esc 可取消框选。",pan:"拖动平移，滚轮缩放。"
};
function selectSculpt(k){
  tool=k;
  for(const b of document.querySelectorAll("[data-edit]"))b.classList.toggle("selected",b.dataset.edit===k);
  $("editNote").textContent=brushNotes[k];
  stage.style.cursor=k==="pan"?"grab":"crosshair";
  lockStatus();
}
function initSculpt(){
  document.querySelectorAll("[data-edit]").forEach(b=>b.onclick=()=>selectSculpt(b.dataset.edit));
  for(const key of ["diam","gain","feather"])$(key).oninput=readSliders;
  $("fixArea").onclick=()=>lockRect(1);$("freeArea").onclick=()=>lockRect(0);
  $("clearLocks").onclick=()=>lockRect(0,true);
  $("noBox").onclick=()=>{box=null;lockStatus();redrawDraft();};
  $("varySeed").onclick=()=>$("localSeed").value=String(crypto.getRandomValues(new Uint32Array(1))[0]);
  $("regrow").onclick=()=>{
    if(!box||!model||worker)return hint("请在地图上拖出矩形选区。");
    const seed=$("localSeed").value.trim()||"271828";
    run("region",{...box,seed});
  };
}
function lockStatus(){
  if(!model)return;
  const n=locks.reduce((a,b)=>a+b,0);
  $("lockInfo").textContent=(box?"选区 "+(box.x1-box.x0+1)+" × "+(box.y1-box.y0+1)+" px":"未框选")+"　·　锁定 "+(100*n/(w*h)).toFixed(2)+"%";
  for(const id of ["regrow","fixArea","freeArea"])$(id).disabled=!box;
  $("clearLocks").disabled=!n;
}
function showLocks(){
  locksCanvas.hidden=pane!=="sculpt";
  if(locksCanvas.hidden)return;
  const c=ctx(locksCanvas),im=c.createImageData(w,h);
  for(let i=0;i<locks.length;i++)if(locks[i]){
    const off=i*4;
    im.data[off]=22;im.data[off+1]=110;im.data[off+2]=191;im.data[off+3]=(i%w+Math.floor(i/w))%11<3?175:82;
  }
  c.putImageData(im,0,0);
}
function lockRect(on,all=false){
  if(!model||(!all&&!box))return;
  const before=locks.slice();
  if(all)locks.fill(on);
  else for(let y=box.y0;y<=box.y1;y++)locks.fill(on,y*w+box.x0,y*w+box.x1+1);
  commitPixels(before,true);
}
function rect(a,b){return {x0:Math.min(a.x,b.x),x1:Math.max(a.x,b.x),y0:Math.min(a.y,b.y),y1:Math.max(a.y,b.y)};}
function inside(x,y){return !box||x>=box.x0&&x<=box.x1&&y>=box.y0&&y<=box.y1;}
function beginWork(e){
  if(!model||worker||!special()||spaceHeld||picking||stroke||e.button!==0||e.target.closest("button,#legend,#busy"))return;
  const p=mouse(e);if(!p)return;
  const k=pane==="sculpt"?tool:pane==="channels"?waterTool:pane==="survey"?surveyMode:"pan";
  if(k==="pan")return;
  e.preventDefault();e.stopImmediatePropagation();
  if(pane==="survey"){surveyPoint(p);return;}
  if(pane==="channels"){channelStart(p,e);return;}
  if(k==="pick"){
    if(!mask[p.i])return hint("请在陆地上取高。");
    $("targetZ").value=Math.max(1,Math.round(model.meters[p.i]));selectSculpt("grade");return;
  }
  const lock=k==="lock"||k==="unlock";
  stage.setPointerCapture(e.pointerId);
  stroke={id:e.pointerId,k,last:p,start:p,lock};
  if(k==="box")box=rect(p,p);
  else{
    stroke.before=(lock?locks:model.meters).slice();
    stroke.alpha=new Uint8Array(w*h);
    redrawDraft();stamp3(p);return;
  }
  redrawDraft();
}
function moveWork(e){
  if(!special()||!model)return;
  const p=mouse(e);
  if(pane==="sculpt"&&p&&tool!=="pan"&&tool!=="box"&&tool!=="pick"&&!spaceHeld&&!drag){
    const dia=+$("diam").value*canvas.getBoundingClientRect().width/w;
    cursorRing.hidden=false;
    cursorRing.style.cssText="width:"+dia+"px;height:"+dia+"px;left:"+e.clientX+"px;top:"+e.clientY+"px;border-color:#fff";
  }
  if(!stroke||stroke.id!==e.pointerId||!p)return;
  if(stroke.k==="channel"){channelDrag(p);return;}
  if(stroke.k==="box"){box=rect(stroke.start,p);redrawDraft();return;}
  stamp3(p);
}
function finishWork(e){
  if(!stroke||stroke.id!==e.pointerId)return;
  const s=stroke;stroke=null;
  if(s.k==="channel"){if(s.moved)commitRivers(s.before);else redrawDraft();return;}
  if(s.k==="box"){lockStatus();redrawDraft();return;}
  commitPixels(s.before,s.lock);
}
function stamp3(p){
  const s=stroke,r=+$("diam").value/2,amount=+$("gain").value/100;
  const dz=numIn($("rise").value,1,5000,400),target=numIn($("targetZ").value,1,9000,800);
  const {last,before:src,k}=s,dx=p.x-last.x,dy=p.y-last.y,d2=dx*dx+dy*dy||1;
  const x0=Math.max(0,Math.floor(Math.min(p.x,last.x)-r)),x1=Math.min(w-1,Math.ceil(Math.max(p.x,last.x)+r));
  const y0=Math.max(0,Math.floor(Math.min(p.y,last.y)-r)),y1=Math.min(h-1,Math.ceil(Math.max(p.y,last.y)+r));
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
    const i=y*w+x;if(!inside(x,y)||(!s.lock&&(!mask[i]||locks[i])))continue;
    const t=clamp(((x-last.x)*dx+(y-last.y)*dy)/d2,0,1);
    const d=Math.hypot(x-last.x-dx*t,y-last.y-dy*t)/r;
    if(d>1)continue;
    if(s.lock){locks[i]=+(k==="lock");continue;}
    const f=clamp((1-d)*(k==="grade"?2.4:1),0,1);
    const q=Math.round(f*f*(3-2*f)*255);if(q<=s.alpha[i])continue;
    s.alpha[i]=q;
    const a=q/255*amount,z=src[i];
    let diff=k==="lower"?-dz:dz;
    if(k==="grade")diff=target-z;
    if(k==="valley"||k==="ridge")diff*=Math.exp(-d*d*6)*(k==="valley"?-1:1);
    if(k==="rough")diff*=.32*Math.sin(x*.75+y*.53)+.41*Math.sin(y*.22-x*.33)+.27*Math.sin(i*34.78);
    if(k==="soft"||k==="erode"){
      let low=z,total=0,n=0;
      const step=Math.max(1,Math.round(r*.12));
      for(let v=y-2*step;v<=y+2*step;v+=step)
        for(let u=x-2*step;u<=x+2*step;u+=step){
          const j=v*w+u;if(u<0||u>=w||!mask[j])continue;
          low=Math.min(low,src[j]);total+=src[j];n++;
        }
      diff=k==="soft"?total/n-z:(low-z)*.55;
    }
    model.meters[i]=clamp(z+a*diff,1,9000);
  }
  const c=ctx(draft);c.strokeStyle=k==="unlock"?"#ffffffaa":s.lock?"#186bdf99":k==="lower"||k==="valley"?"#147a8d66":"#eb844966";
  c.lineCap="round";c.lineWidth=2*r;c.beginPath();c.moveTo(last.x,last.y);c.lineTo(p.x+.01,p.y);c.stroke();
  s.last=p;
}
// Store only edited tiles for undo. The same swap operation implements redo.
function commitPixels(before,lock=false){
  const a=lock?locks:model.meters;
  let x0=w,x1=-1,y0=h,y1=-1;
  for(let i=0;i<a.length;i++)if(before[i]!==a[i]){
    const x=i%w,y=i/w|0;x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);
  }
  if(x1<0){redrawDraft();return hint("没有变化，请检查选区、锁区或海陆位置。");}
  const b=new before.constructor((x1-x0+1)*(y1-y0+1));
  const raster=lock?null:new Uint16Array(b.length);
  let j=0;
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
    const i=y*w+x;b[j]=before[i];
    if(raster)raster[j]=model.elevation[i]|(model.shade[i]<<8);
    j++;
  }
  record(()=>{
    const dest=lock?locks:model.meters;
    let k=0;
    for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
      const i=y*w+x,tmp=dest[i];dest[i]=b[k];b[k]=tmp;
      if(raster){
        const v=raster[k];raster[k]=model.elevation[i]|(model.shade[i]<<8);
        model.elevation[i]=v&255;model.shade[i]=v>>8;
      }
      k++;
    }
  },b.byteLength+(raster?.byteLength||0));
  if(!lock)syncRaster(x0,y0,x1,y1,before);
  if(lock){showLocks();lockStatus();redrawDraft();queueSave();return;}
  changedMap();
}
function syncRaster(x0,y0,x1,y1,before){
  const z=model.meters,a=model.elevation;
  const proxy=i=>z[i]>0?(z[i]**(1/1.96)-2)*255/80:0;
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
    const i=y*w+x;if(mask[i]&&z[i]!==before[i])a[i]=clamp(Math.round((z[i]**(1/1.96)-2)*255/80),1,255);
  }
  for(let y=Math.max(0,y0-1);y<=Math.min(h-1,y1+1);y++)
    for(let x=Math.max(0,x0-1);x<=Math.min(w-1,x1+1);x++){
      const i=y*w+x;if(!mask[i]||z[i]===before[i])continue;
      const v=proxy(i),dx=(x<w-1&&mask[i+1]?proxy(i+1):v)-(x&&mask[i-1]?proxy(i-1):v);
      const dy=(mask[i+w]?proxy(i+w):v)-(mask[i-w]?proxy(i-w):v);
      const t=clamp(v/125,0,1),strength=32+46*t*t*(3-2*t);
      model.shade[i]=Math.round(128+strength*Math.tanh((dx*.84+dy*.56)*Math.max(w,h)/14400));
    }
}
function completeJob(job,next,region){
  if(job==="route"){
    for(const key of ["density","bends","delta","rain","runoff","wet","dry","monsoon","current","lat","season"])pendingEdits.delete(key);
  }else pendingEdits.clear();
  dirtyMap=pendingEdits.size>0;updateTopoPanel();$("save").disabled=false;
  exportMenu.refresh();
  updateRunButtons();
  if(job==="route"){
    let saved={};
    for(const key of ["rivers","biome","temperature","rainfall","rainEstimated","warnings","habitat","ecoSpec","climate","link"]){saved[key]=model[key];model[key]=next[key];}
    record(()=>{for(const key in saved)[saved[key],model[key]]=[model[key],saved[key]];putEcoSpec(model.ecoSpec);},w*h*7+2000000);
    activeId=null;changedMap();hint("已重算河网和气候，高程保持不变。");return;
  }
  const {x0,x1,y0,y1}=region;
  const old=model.meters.slice(),rim=Math.min(+$("feather").value,(x1-x0)/2,(y1-y0)/2);
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
    const i=y*w+x;if(!mask[i]||!next.mask[i]||locks[i])continue;
    const f=rim?clamp(Math.min(x-x0,y-y0,x1-x,y1-y)/rim,0,1):1;
    model.meters[i]+=f*f*(3-2*f)*(next.meters[i]-old[i]);
  }
  const last=changes.at(-1);commitPixels(old);
  if(changes.at(-1)!==last)hint("已局部更新高程，原河网与气候保留。");
}
function redrawDraft(){
  locksCanvas.hidden=pane!=="sculpt"||!model;
  draft.hidden=!model||!["channels","survey","sculpt"].includes(pane);
  if(draft.hidden)return;
  const c=ctx(draft);c.clearRect(0,0,w,h);
  const k=clamp(w/(canvas.getBoundingClientRect().width||w),.18,10);
  c.save();c.lineWidth=1.7*k;c.strokeStyle="#084f51";
  if(pane==="sculpt"&&box){
    c.fillStyle="#fff9d51a";c.fillRect(box.x0,box.y0,box.x1-box.x0,box.y1-box.y0);
    for(const color of ["white","#155657"]){
      c.strokeStyle=color;c.setLineDash(color==="white"?[]:[7*k,4*k]);
      c.strokeRect(box.x0,box.y0,box.x1-box.x0,box.y1-box.y0);
    }
  }
  if(pane==="channels")drawChannelHandles(c,k);
  if(pane==="survey"&&tab!=="basin")drawTrace(c,k,profile);
  c.restore();
}
function drawTrace(c,k,path){
  if(!path?.length)return;
  c.beginPath();for(const [x,y] of path)c.lineTo(x,y);
  c.lineWidth=4*k;c.strokeStyle="#fffce9";c.stroke();
  c.lineWidth=2*k;c.strokeStyle="#ab432a";c.stroke();
  for(const [x,y] of path){c.beginPath();c.arc(x,y,3.4*k,0,Math.PI*2);c.fillStyle="#fff";c.fill();c.stroke();}
}