// Dragging previews a single SVG on a separate plane. The saved entry changes
// once at release, so history, JSON and exports never see a partial stroke.
function districtLettering(api){
  const T=districtType,A=districtArt,fmt=placeArt.fmt,overlay=$("daLetterOverlay");
  const slots=districtLayouts,buttons=[...$("dlModes").children];
  const controls=[...$("dlAdjust").querySelectorAll("[data-typo]")];
  let owner=0,index=0,tool="move",dragging=null,preview=null,hidden=null;
  const ready=()=>api.live()&&!worker&&!picking;
  const scale=()=>w/(canvas.getBoundingClientRect().width||w);
  const current=()=>{
    const {o,s,art,shape}=api.state();
    if(!o||!shape||!art)return null;
    const q=T.anchor(o,shape);
    if(!q)return null;
    const mark=art.marks.find(m=>m.id===o.id&&m.index===index);
    const pos=o.captions?.[index]||mark?.p||T.automatic(o,s,q);
    return {o,s,art,p:pos,mark,shown:T.allowed(o,s)};
  };
  const markKey=(id,i)=>"da-type-"+id+"-"+i;
  const check=districtLabelCheck({...api,select,commit,refresh:sync,key:()=>markKey(owner,index),busy:()=>!!dragging||!!preview||!!worker||!!picking});
  function handlePositions(m,k){
    return {turn:T.world(m,m.len/2+19*k,0),curve:T.world(m,0,m.tall+17*k-m.lift)};
  }
  function inside(m,pt){
    if(!m)return "";
    const {turn,curve}=handlePositions(m,pt.k);
    const near=v=>Math.hypot(v.x-pt.x,v.y-pt.y)<=10*pt.k;
    return near(turn)?"turn":near(curve)?"curve":T.hit(m,pt)?"move":"";
  }
  function uncover(){
    if(hidden)hidden.style.visibility="";
    hidden=null;
  }
  function draw(){
    uncover();overlay.hidden=true;overlay.replaceChildren();
    check.draw();
    if(!api.live())return;
    const c=current();
    if(!c?.shown)return;
    const {o,s,mark}=c,k=scale(),p=preview||c.p;
    if(!mark&&!preview)return;
    const m={...T.measure(o,p,s),index},pad=4*k;
    let body="";
    if(preview){
      const el=$(markKey(o.id,index));
      if(el&&tool!=="copy"){hidden=el;el.style.visibility="hidden";}
      body='<g text-anchor="middle" stroke="#fffaf0" stroke-opacity=".85" paint-order="stroke">'+T.draw(o,m,s,"dl-ghost")+'</g>';
    }
    if(dragging?.part==="sketch"){
      const points=dragging.trace.map(t=>fmt(t.x)+","+fmt(t.y)).join(" ");
      body+='<polyline points="'+points+'" stroke="#116b77" stroke-width="'+(1.8*k)+'" stroke-dasharray="'+(3*k)+' '+(4*k)+'" fill="none"/>';
    }
    const edge=p.locked?"#78501b":"#075f60",pen=1.35*k;
    const path=T.path(m,m.tall+pad);
    const x=m.len/2+19*k,y=m.tall+17*k-m.lift;
    body+='<g transform="'+T.transform(m)+'" fill="none" stroke-linecap="round" stroke-linejoin="round">'+
      '<path d="'+path+'" stroke="white" stroke-width="'+(3*k)+'" opacity=".88"/>'+
      '<path d="'+path+'" stroke="'+edge+'" stroke-width="'+pen+'" stroke-dasharray="'+4*k+' '+3*k+'"/>';
    if(!p.locked){
      body+='<path d="M'+m.len/2+' '+(m.tall+pad)+' L'+x+' 0 M0 '+(y-12*k)+' V'+y+'" stroke="'+edge+'" stroke-width="'+pen+'"/>'+
        '<circle data-handle="turn" cx="'+x+'" cy="0" r="'+6*k+'" stroke="#83511e" stroke-width="'+pen+'" fill="#ffdf8f"/>'+
        '<path data-handle="curve" transform="translate(0 '+y+') scale('+k+')" d="M0 -7L7 0 0 7 -7 0Z" fill="#19c8b6" stroke="#06534b" stroke-width="1.55"/>';
    }
    overlay.innerHTML=A.svg(body+"</g>");overlay.hidden=false;
  }
  function previewPanel(c,p){
    const {o,s}=c,m={...T.measure(o,{...p,x:0,y:0},s),index};
    const bw=Math.max(m.fs*4,m.box.rx+5),bh=Math.max(m.fs*1.45,m.box.ry+4);
    const vb=[m.box.cx-bw,m.box.cy-bh,2*bw,2*bh].join(" ");
    $("dlPreview").innerHTML='<svg viewBox="'+vb+'" text-anchor="middle" stroke="#fffaf0" stroke-opacity=".85" paint-order="stroke">'+T.draw(o,m,s,"dl-mini")+'</svg>';
    for(const el of controls){
      const key=el.dataset.typo,val=p[key];
      if(!(preview&&el===document.activeElement))el.value=val;
      el.previousElementSibling.value=Number(val.toFixed(1))+(key==="angle"?"°":key==="size"?" px":"%");
    }
  }
  function notice(text,warn=false){
    $("dlNote").textContent=text;$("dlNote").dataset.warning=warn;
  }
  function message(c){
    if(!c)return notice(api.state().o?"此政区没有可用领土，请先绘制领土。":"请先创建政区，或载入多省示例。");
    if(!c.shown)return notice("当前图层或缩放级别隐藏了名称。显示后再排版。",true);
    if(tool==="copy")return notice("点击地图放下另一处同名文字。按 Esc 取消。");
    if(tool==="sketch")return notice("沿疆域按住画一笔，松开拟合弧线。按 Esc 取消。");
    if(!c.mark)return notice("自动排版没有足够空间。点「在图上放置」指定位置。",true);
    if(c.p.locked)return notice("此处已锁定。解锁后可以移动或修改排版。");
    if(!$("dcPanel").open&&c.o.captions&&c.art.marks.some(m=>m!==c.mark&&T.overlap(m.box,c.mark.box)))return notice("此处可能与其他手动标注重叠，可拖开或缩小字号。",true);
    const b=c.mark.box;
    if(!$("dcPanel").open&&(b.cx-b.rx<0||b.cx+b.rx>w||b.cy-b.ry<0||b.cy+b.ry>h))return notice("文字可能超出画布，请移回图内或缩小字号。",true);
    notice("拖文字移动，金色圆点旋转，青色菱形调弧度。方向键微调，空格拖动地图。");
  }
  function syncLayouts(raw,s,c){
    const k=slots.key(s),points=raw?.captionLayouts?.[k],from=$("dlFrom");
    $("dlLayouts").hidden=!raw;
    $("dlScopeText").textContent=s.focus?"仅修改单国图":s.layers.mode==="legacy"?"旧版沿用综合布局":"仅修改当前图式";
    for(const button of buttons){
      const id=button.dataset.layout;
      button.setAttribute("aria-pressed",String(id===k));
      button.disabled=id==="focus"&&!raw;
      const count=raw?.captionLayouts?.[id]?.length||0;
      button.classList.toggle("has-layout",!!count);
      const title=id==="focus"?(s.focus?"返回全图":"聚焦所选政区的国家，单独排版"):slots.names[id];
      button.title=title+(count?" · 此政区已有独立排版":"");
      button.setAttribute("aria-label",button.title);
    }
    if(raw?.captions&&points===undefined&&c?.shown&&!c.p.locked)$("dlStatus").textContent="沿用原工程";
    const sources=slots.sources(raw,s);
    $("dlTransfer").hidden=!c?.shown||!sources.length;
    const signature=JSON.stringify([raw?.id,k,sources.map(v=>[v.key,v.points.length])]);
    if(from.dataset.signature!==signature){
      from.replaceChildren(...sources.map(v=>new Option(slots.names[v.key]+" · "+v.points.length,v.key)));
      from.dataset.signature=signature;
    }
    const locked=c?.o.captions?.some(v=>v.locked);
    from.disabled=$("dlPaste").disabled=!!locked||!sources.length;
    $("dlPaste").title=locked?"请先解锁该政区的标注":"用来源图式中这个政区的全部标注替换当前排版，可撤销";
  }
  function pasteLayout(){
    if(!ready()||dragging||preview)return;
    const c=current(),{raw,s}=api.state();
    if(!c?.shown||c.o.captions?.some(v=>v.locked))return;
    const source=slots.sources(raw,s).find(v=>v.key===$("dlFrom").value);
    if(!source)return;
    if(source.key!=="original"&&JSON.stringify(raw.captionLayouts?.[slots.key(s)])===JSON.stringify(source.points))
      return hint("两份排版已经相同。",1600);
    cancel();index=0;
    api.save(source.key==="original"?undefined:source.points.map(p=>({...p})),0);
    sync();hint("已复制排版，可撤销。",1800);
  }
  function sync(){
    if(!api.live()){cancel();return;}
    const {o,s,raw}=api.state(),items=api.ordered(),sel=$("dlTarget");
    if(owner!==o?.id){owner=o?.id||0;index=0;tool="move";}
    index=clamp(index,0,Math.max(0,(o?.captions?.length||1)-1));
    const c=current(),list=items.filter(t=>!s.focus||t.id===s.focus||t.parent===s.focus);
    const signature=JSON.stringify(list.map(t=>[t.id,t.name,t.parent]));
    if(sel.dataset.list!==signature){
      sel.replaceChildren(...list.map(t=>new Option((t.parent?"　└ ":"")+t.name,t.id)));
      sel.dataset.list=signature;
    }
    sel.value=String(owner);sel.disabled=!list.length;
    $("dlSample").hidden=items.length>0||$("daExample").hidden;
    $("dlLocate").disabled=!c;
    $("dlSwatch").style.background=o?.color||"var(--edge)";
    $("dlStatus").textContent=!c?"":!c.shown?"已隐藏":c.p.locked?"已锁定":o.captions?"手动":"自动";
    syncLayouts(raw,s,c);
    $("dlAdjust").hidden=$("dlRepeat").hidden=$("dlTools").hidden=!c?.shown;
    $("dlReveal").hidden=!c||c.shown;
    $("dlUndo").disabled=!api.canUndo();$("dlRedo").disabled=!api.canRedo();
    const row=$("dlCopies");row.replaceChildren();
    if(!c?.shown)$("dlPreview").replaceChildren();
    if(c?.shown){
      const n=o.captions?.length||1,locked=c.p.locked;
      const set=(el,v)=>$(el).setAttribute("aria-pressed",String(v));
      if(n>1)o.captions.forEach((p,i)=>{
        const b=document.createElement("button");b.textContent=(i?i+1:"首处")+(p.locked?" · 锁":"");
        b.title="选择第 "+(i+1)+" 处";b.dataset.copyIndex=i;b.setAttribute("aria-pressed",i===index);
        b.onclick=()=>select(o.id,i);row.append(b);
      });
      $("dlCount").textContent=n+" / "+T.max;
      $("dlAdd").disabled=!c.mark||n>=T.max;
      $("dlDelete").disabled=locked||n<2;
      $("dlReset").disabled=!o.captions||o.captions.some(t=>t.locked);
      $("dlReset").title=o.captions?.some(t=>t.locked)?"请先解锁该政区的标注":"将该政区的全部标注恢复为一个自动名称";
      $("dlLock").disabled=!c.mark;
      $("dlLock").textContent=locked?"解锁位置":"锁定位置";
      set("dlLock",locked);set("dlGrab",tool==="move"||tool==="place");set("dlSketch",tool==="sketch");set("dlAdd",tool==="copy");
      $("dlGrab").lastChild.textContent=c.mark?"移动文字":"在图上放置";
      $("dlFlat").disabled=locked||!c.p.bend;
      $("dlSketch").disabled=locked;
      for(const el of controls)el.disabled=locked;
      previewPanel(c,c.p);
    }
    check.sync();
    stage.style.cursor=tool==="move"?"default":"crosshair";
    if(tool==="place")notice("点击地图设置名称的位置。按 Esc 取消。");else message(c);
    draw();
  }
  function cancel(){
    const id=dragging?.id;
    dragging=null;preview=null;tool="move";uncover();check.clear();
    if(id!=null&&stage.hasPointerCapture(id))stage.releasePointerCapture(id);
    overlay.hidden=true;overlay.replaceChildren();
    $("dlPreview").replaceChildren();
  }
  function select(id,i=0){
    cancel();owner=id;index=i;api.select(id);sync();
  }
  function toggle(key){
    const next=key===tool?"move":key;
    cancel();tool=next;sync();
  }
  function commit(p,copy=false,locking=false){
    const c=current();if(!c?.shown||c.p.locked&&!copy&&!locking)return;
    const next=(c.o.captions||[c.p]).slice();
    if(copy){
      if(next.length>=T.max)return;
      index=next.length;
    }
    next[index]=T.clean(p);cancel();
    api.save(next,index);sync();
  }
  function remove(){
    const c=current();
    if(!c?.shown||!c.o.captions||c.o.captions.length<2||c.p.locked)return;
    const next=c.o.captions.filter((_,i)=>i!==index);
    cancel();index=Math.min(index,next.length-1);api.save(next,index);sync();
  }
  function hit(p){
    const c=current(),handle=c?.mark&&inside(c.mark,p);
    if(handle)return {m:c.mark,part:handle};
    const marks=api.state().art?.marks||[];
    for(let i=marks.length-1;i>=0;i--)if(T.hit(marks[i],p))return {m:marks[i],part:"move"};
  }
  function down(e){
    if(!ready()||dragging||e.button||spaceHeld||e.target.closest("button,#legend,#busy"))return;
    const pt=markMouse(e);if(!pt.inMap)return;
    if(document.activeElement?.closest("#daLetter"))document.activeElement.blur();
    if(check.previewing()){check.clear();sync();return;}
    const action=tool;
    let part=action;
    if(action==="move"){
      const target=hit(pt);
      if(!target){
        const id=api.pick(pt);
        if(id){e.preventDefault();e.stopImmediatePropagation();select(id);}
        return;
      }
      part=target.part;select(target.m.id,target.m.index);
    }
    e.preventDefault();e.stopImmediatePropagation();
    const c=current();if(!c?.shown||c.p.locked&&part!=="copy")return;
    const m=T.measure(c.o,c.p,c.s);
    dragging={id:e.pointerId,start:pt,part,c,m,trace:[pt]};
    stage.setPointerCapture(e.pointerId);
    if(part==="place"||part==="copy")update(pt);
  }
  function update(pt){
    const {start,part,c,m,trace}=dragging;
    const p=c.p,dx=pt.x-start.x,dy=pt.y-start.y;
    let next={...p};
    if(part==="sketch"){
      if(Math.hypot(pt.x-trace.at(-1).x,pt.y-trace.at(-1).y)>pt.k)trace.push(pt);
      if(trace.length>2048)dragging.trace=trace.filter((_,i)=>i%2===0);
      next=Math.hypot(dx,dy)>12*pt.k?T.fit(c.o,p,c.s,trace):null;
    }else if(part==="turn"){
      const a=T.local(m,pt);
      next.angle=p.angle+Math.atan2(a.y,a.x)*180/Math.PI;
    }else if(part==="curve"){
      next.bend=p.bend-100*(dy*m.cs-dx*m.sn)/m.len;
    }else if(part==="move"){
      next.x+=dx;next.y+=dy;
    }else Object.assign(next,{x:pt.x,y:pt.y,locked:false});
    preview=next?T.clean(next):null;
    if(preview)previewPanel(c,preview);
    draw();
  }
  function move(e){
    if(!ready())return;
    const pt=markMouse(e);
    if(dragging){
      if(e.pointerId!==dragging.id)return;
      e.preventDefault();e.stopImmediatePropagation();
      if(Math.hypot(pt.x-dragging.start.x,pt.y-dragging.start.y)>pt.k*2||preview)update(pt);
      return;
    }
    if(spaceHeld||drag)return;
    const h=tool==="move"&&hit(pt);
    stage.style.cursor=tool!=="move"?"crosshair":!h?"":h.m.p.locked?"not-allowed":h.part==="turn"?"grab":h.part==="curve"?"ns-resize":"move";
  }
  function up(e){
    if(!dragging||e.pointerId!==dragging.id)return;
    e.stopImmediatePropagation();
    const {part,start}=dragging;
    if(e.type!=="pointerup"||!ready()){cancel();sync();return;}
    const pt=markMouse(e);
    if(preview||Math.hypot(pt.x-start.x,pt.y-start.y)>pt.k*2)update(pt);
    const next=preview;
    if(next)commit(next,part==="copy");
    else if(part==="sketch"){
      dragging=null;sync();notice("弧线太短，请沿文字方向画长一些。",true);
    }else{cancel();sync();}
  }
  function key(e){
    if(!ready()||e.isComposing||document.querySelector("dialog[open]")||e.target.closest("#downloads"))return;
    const ctrl=e.ctrlKey||e.metaKey,k=e.key.toLowerCase(),c=current();
    if(e.key==="Escape"){cancel();sync();}
    else if(ctrl&&["z","y"].includes(k)){
      const forward=k==="y"||e.shiftKey;
      if(dragging||preview||!(forward?api.canRedo():api.canUndo())){cancel();sync();}
      else api.history(forward);
    }
    else if(e.target.matches("input,select,textarea,[contenteditable=true]"))return;
    else if(e.key==="Delete")remove();
    else if(e.key.startsWith("Arrow")&&c?.shown&&c.mark&&!c.p.locked&&!dragging){
      const n=scale()*(e.shiftKey?10:1);
      commit({...c.p,x:c.p.x+n*((k==="arrowright")-(k==="arrowleft")),y:c.p.y+n*((k==="arrowdown")-(k==="arrowup"))});
    }else return;
    e.preventDefault();e.stopImmediatePropagation();
  }
  function init(){
    for(const button of buttons)button.onclick=()=>{
      if(!ready()||dragging||preview)return;
      const k=button.dataset.layout,s=api.state().s;
      if(k===slots.key(s)&&!s.focus&&s.layers.mode!=="legacy")return;
      api.switchLayout(s.focus&&k==="focus"?"back":k);
    };
    $("dlPaste").onclick=pasteLayout;
    $("dlTarget").onchange=e=>select(+e.target.value);
    $("dlOpen").onclick=api.open;
    $("dlSample").onclick=()=>{$("daLayerExample").click();api.open();};
    $("dlLocate").onclick=()=>{
      const c=current();if(!c)return;
      const base=Math.min((stage.clientWidth-26)/w,(stage.clientHeight-26)/h);
      zoom=clamp(Math.max(zoom,2),1,12);
      left=(w/2-c.p.x)*base*zoom;topY=(h/2-c.p.y)*base*zoom;applyZoom();
    };
    $("dlReveal").onclick=()=>{cancel();api.reveal();sync();};
    $("dlGrab").onclick=()=>toggle(current()?.mark?"move":"place");
    $("dlSketch").onclick=()=>toggle("sketch");
    $("dlAdd").onclick=()=>toggle("copy");
    $("dlLock").onclick=()=>{const c=current();if(c)commit({...c.p,locked:!c.p.locked},false,true);};
    $("dlDelete").onclick=remove;
    $("dlFlat").onclick=()=>{const c=current();if(c)commit({...c.p,bend:0});};
    $("dlReset").onclick=()=>{
      const c=current();if(!c?.o.captions||c.o.captions.some(p=>p.locked))return;
      cancel();index=0;api.save([],0);sync();
    };
    $("dlUndo").onclick=()=>{cancel();api.history(false);};
    $("dlRedo").onclick=()=>{cancel();api.history(true);};
    for(const el of controls){
      el.oninput=()=>{
        const c=current();if(!c?.shown||c.p.locked||dragging)return;
        check.clear();tool="move";preview=T.clean({...c.p,[el.dataset.typo]:+el.value});previewPanel(c,preview);draw();
      };
      el.onchange=()=>{if(preview&&!dragging)commit(preview);};
    }
    stage.addEventListener("pointerdown",down,true);
    stage.addEventListener("pointermove",move,true);
    for(const name of ["pointercancel","pointerup","lostpointercapture"])stage.addEventListener(name,up,true);
    stage.addEventListener("wheel",e=>{if(dragging){e.preventDefault();e.stopImmediatePropagation();}},{capture:true,passive:false});
    stage.addEventListener("contextmenu",e=>{
      if(!api.live())return;
      e.preventDefault();e.stopImmediatePropagation();cancel();sync();
    },true);
    window.addEventListener("blur",()=>{if(dragging){cancel();sync();}});
    document.addEventListener("keydown",key,true);
  }
  init();
  return {sync,cancel,draw,exit(){cancel();check.exit();index=0;},restore(id,i){cancel();owner=id;index=i;},busy:()=>!!dragging||!!preview};
}
