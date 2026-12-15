// The checker only reads the political SVG. It owns no region or project data.
const districtCheckGeometry=(()=>{
  const T=districtType,ctx=document.createElement("canvas").getContext("2d");
  const near=(a,b)=>Math.abs(a.cx-b.cx)<a.rx+b.rx&&Math.abs(a.cy-b.cy)<a.ry+b.ry;
  const outside=b=>b.cx<b.rx||b.cy<b.ry||b.cx+b.rx>w||b.cy+b.ry>h;
  function bounds(glyphs){
    let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;
    for(const g of glyphs){
      x0=Math.min(x0,g.cx-g.rx);x1=Math.max(x1,g.cx+g.rx);
      y0=Math.min(y0,g.cy-g.ry);y1=Math.max(y1,g.cy+g.ry);
    }
    return {cx:(x1+x0)/2,cy:(y1+y0)/2,rx:(x1-x0)/2,ry:(y1-y0)/2};
  }
  // A whole curved or widely tracked line contains a lot of empty space.
  // Use the rendered baseline of each glyph, then compare its rotated ink box.
  function outline(mark){
    const root=$(mark.key),glyphs=[];
    if(!root?.ownerSVGElement)return {box:mark.box,glyphs};
    const matrix=root.ownerSVGElement.getScreenCTM();
    if(!matrix||!matrix.a)return {box:mark.box,glyphs};
    const inverse=matrix.inverse();
    const lines=root.localName==="text"?[root]:root.querySelectorAll("text");
    for(const line of lines){
      const ctm=line.getScreenCTM();if(!ctm)continue;
      const matrix=inverse.multiply(ctm),style=getComputedStyle(line);
      const ang=Math.atan2(matrix.b,matrix.a);
      const halo=(parseFloat(style.strokeWidth)||0)/2;
      const sub=line.querySelector("tspan");
      const runs=sub?[{node:line,text:line.firstChild.data},{node:sub,text:sub.textContent}]:[{node:line,text:line.textContent}];
      for(const {node,text} of runs){
        if(!text)continue;
        const cs=getComputedStyle(node),fs=parseFloat(cs.fontSize);
        ctx.font=cs.fontWeight+" "+fs+"px "+cs.fontFamily;
        const count=node.getNumberOfChars();
        let i=0;
        for(const char of text){
          const j=i;i+=char.length;
          if(!char.trim()||j>=count)continue;
          const at=node.getStartPositionOfChar(j).matrixTransform(matrix);
          const a=ang+node.getRotationOfChar(j)*Math.PI/180,co=Math.cos(a),si=Math.sin(a);
          const ink=ctx.measureText(char);
          const l=ink.actualBoundingBoxLeft,r=ink.actualBoundingBoxRight;
          const u=ink.actualBoundingBoxAscent,d=ink.actualBoundingBoxDescent;
          if(!Number.isFinite(at.x+at.y+co+si+l+r+u+d)||l+r<=0||u+d<=0)continue;
          const halfX=(r+l)/2+halo,halfY=(u+d)/2+halo;
          const x=(r-l)/2,y=(d-u)/2;
          glyphs.push({cx:at.x+x*co-y*si,cy:at.y+x*si+y*co,co,si,halfX,halfY,
            rx:Math.abs(halfX*co)+Math.abs(halfY*si),ry:Math.abs(halfY*co)+Math.abs(halfX*si)});
        }
      }
    }
    return {box:glyphs.length?bounds(glyphs):mark.box,glyphs};
  }
  function touch(a,b){
    if(!near(a,b))return false;
    const dx=a.cx-b.cx,dy=a.cy-b.cy;
    const c=Math.abs(a.co*b.co+a.si*b.si),s=Math.abs(a.co*b.si-a.si*b.co);
    return Math.abs(dx*a.co+dy*a.si)<a.halfX+c*b.halfX+s*b.halfY&&
      Math.abs(dy*a.co-dx*a.si)<a.halfY+s*b.halfX+c*b.halfY&&
      Math.abs(dx*b.co+dy*b.si)<b.halfX+c*a.halfX+s*a.halfY&&
      Math.abs(dy*b.co-dx*b.si)<b.halfY+s*a.halfX+c*a.halfY;
  }
  function collides(a,b){
    if(!near(a.box,b.box))return false;
    if(!a.glyphs.length||!b.glyphs.length)return true;
    return a.glyphs.some(g=>near(g,b.box)&&b.glyphs.some(p=>touch(g,p)));
  }
  function inspect(art,s,items){
    const ids=new Map(items.map(o=>[o.id,o])),checks=[],placed=[];
    let clipped=false;
    for(const m of art.marks){
      const o=ids.get(m.id);if(!o)continue;
      let geometry;
      try{geometry=outline(m);}catch{geometry={box:m.box,glyphs:[]};}
      const item={...geometry,o,m};
      placed.push(item);
      if(outside(item.box))checks.push({type:"outside",parts:[item]});
    }
    // Sweep the visible extents. Cap pathological stacks of coincident copies.
    const leftEdge=e=>e.box.cx-e.box.rx;
    const order=placed.slice().sort((a,b)=>leftEdge(a)-leftEdge(b)||a.o.id-b.o.id);
    let pairs=0;
    search:for(let i=0;i<order.length;i++){
      const a=order[i],end=a.box.cx+a.box.rx;
      for(let j=i+1;j<order.length&&leftEdge(order[j])<end;j++){
        const b=order[j];if(!collides(a,b))continue;
        if(++pairs>512){clipped=true;break search;}
        const parts=a.m.p.locked&&!b.m.p.locked?[b,a]:[a,b];
        checks.push({type:"overlap",parts});
      }
    }
    for(const {id,p} of art.omitted||[]){
      const o=ids.get(id);if(!o)continue;
      const m={...T.measure(o,p,s),index:0,key:"da-type-"+id+"-0"};
      checks.push({type:"missing",parts:[{o,m,box:m.box}]});
    }
    for(const q of checks)q.key=q.type+":"+q.parts.map(v=>v.m.key).sort().join(":");
    return {checks,placed,clipped,marks:art.marks};
  }
  function suggest(item,s,placed,owns){
    const {o,m}=item,p=m.p;
    if(p.locked)return null;
    const targets=placed.filter(a=>a!==item);
    const offsets=[[0,0]];
    for(let n=1;n<=17;n++){
      const radius=n*m.fs*.4,steps=8*Math.ceil(n/3);
      for(let i=0;i<steps;i++){
        const a=2*Math.PI*i/steps;
        offsets.push([Math.sin(a)*radius,-Math.cos(a)*radius]);
      }
    }
    const measured=T.measure(o,p,s),origin=measured.box;
    // Sample the name along its baseline. Prefer a slightly longer move over
    // putting the ends of the name in another region or out at sea.
    const probes=[];
    for(const t of [-.85,-.55,-.28,0,.28,.55,.85]){
      const y=-measured.lift*(1-t*t);
      for(const d of measured.alias?[-.33,.57]:[0]){
        const v=T.world(measured,t*measured.len/2,y+d*m.fs);
        probes.push({x:v.x-p.x,y:v.y-p.y});
      }
    }
    let best=null,score=Infinity;
    for(const [dx,dy] of offsets){
      if(!dx&&!dy&&item.glyphs)continue;
      const distance=Math.hypot(dx,dy)/m.fs;
      if(distance>=score)break;
      const x=p.x+dx,y=p.y+dy;
      if(!owns(o,x,y))continue;
      const box={cx:origin.cx+dx,cy:origin.cy+dy,rx:origin.rx+1,ry:origin.ry+1};
      if(outside(box)||!owns(o,box.cx,box.cy))continue;
      if(targets.some(e=>near(box,e.box)||near(box,e.m.box)))continue;
      let missed=0;
      for(const v of probes)if(!owns(o,x+v.x,y+v.y))missed++;
      const cost=distance+6*missed/probes.length;
      if(cost<score){score=cost;best=T.clean({...p,x,y});}
    }
    return best;
  }
  return {inspect,suggest};
})();


function districtLabelCheck(api){
  const T=districtType,G=districtCheckGeometry,panel=$("dcPanel"),overlay=$("daCheckOverlay");
  const filters=Array.from($("dcFilters").children),list=$("dcResults");
  const names={overlap:"重叠",outside:"越界",missing:"未排入"};
  const pageSize=3;
  let cache=null,filter="all",active="",which="",original=null,trial=null,frame=0;
  const isOpen=()=>panel.open&&api.live();
  const rows=()=>cache?.checks.filter(q=>filter==="all"||filter===q.type)||[];
  const current=()=>cache?.checks.find(q=>q.key===active);
  const target=()=>current()?.parts.find(t=>t.m.key===which);
  function clear(){
    if(trial){
      $(which)?.classList.remove("dc-origin");
      paper.classList.remove("dc-previewing");
    }
    trial=null;overlay.hidden=true;overlay.replaceChildren();
  }
  function cancel(){
    clear();active="";which="";
    $("dcChoices").hidden=true;
  }
  function exit(){
    cancelAnimationFrame(frame);frame=0;
    cancel();cache=null;original=null;filter="all";
    panel.open=false;list.replaceChildren();$("dcCount").textContent="";
    $("dcRestore").disabled=true;
  }
  function draw(){
    if(!isOpen()||!active||api.busy()){overlay.hidden=true;return;}
    const q=current(),item=target();
    if(!q||!item){overlay.hidden=true;return;}
    const k=w/(canvas.getBoundingClientRect().width||w),b=item.box;
    function rect(box,colour,dashed=false){
      const x=box.cx-box.rx-4*k,y=box.cy-box.ry-4*k;
      const dim=' x="'+x+'" y="'+y+'" width="'+(box.rx*2+8*k)+'" height="'+(box.ry*2+8*k)+'" rx="'+(4*k)+'"';
      return '<rect'+dim+' fill="'+colour+'" fill-opacity=".07" stroke="#102331" stroke-opacity=".8" stroke-width="'+3*k+'"/>'+
        '<rect'+dim+' fill="none" stroke="'+colour+'" stroke-width="'+1.7*k+'"'+(dashed?' stroke-dasharray="'+4*k+' '+3*k+'"':'')+'/>';
    }
    let body=trial?"":q.parts.filter(a=>a!==item).map(v=>rect(v.box,"#ff7671",true)).join("");
    body+=rect(b,"#ffdb76",!!trial||q.type==="missing");
    if(q.type==="missing")body+='<circle cx="'+item.m.p.x+'" cy="'+item.m.p.y+'" r="'+4.5*k+'" fill="#ffdb76" stroke="#614619" stroke-width="'+1.5*k+'"/>';
    if(trial){
      const s=api.state().s,m={...T.measure(item.o,trial,s),index:item.m.index};
      body+='<path d="M'+b.cx+' '+b.cy+'L'+m.box.cx+' '+m.box.cy+'" stroke="#007a65" stroke-dasharray="'+4*k+' '+3*k+'" stroke-width="'+1.6*k+'"/>';
      body+=rect(m.box,"#4cffbd")+'<g text-anchor="middle" paint-order="stroke" stroke="#fffdf3">'+T.draw(item.o,m,s,"dc-preview")+'</g>';
    }
    overlay.innerHTML=districtArt.svg(body);
    overlay.hidden=false;
  }
  function label(item){
    const {o,m}=item;
    return o.name+(o.captions?.length>1?" · "+(m.index+1):"")+(m.p.locked?" · 锁":"");
  }
  function paint(){
    if(!isOpen()||!cache)return;
    const all=cache.checks,r=rows(),i=r.findIndex(q=>q.key===active),item=target();
    const start=i<0?0:Math.floor(i/pageSize)*pageSize;
    $("dcCount").textContent=all.length+(cache.clipped?"+":"")+" 项";
    for(const b of filters){
      const type=b.dataset.check;
      b.setAttribute("aria-pressed",String(filter===type));
      b.querySelector("b").textContent=(type==="all"?all.length:all.filter(q=>q.type===type).length)+
        (cache.clipped&&(type==="all"||type==="overlap")?"+":"");
    }
    const info=$("dcInfo");
    if(!cache.placed.length&&!all.length)info.textContent="当前图式没有可检查的政区名称。";
    else if(!r.length)info.textContent=all.length?"此分类已检查完，可切换其他分类。":"未发现重叠、越界或未排入的政区名称。";
    else if(trial)info.textContent="绿框为建议位置。采用后可撤销。";
    else if(item?.m.p.locked)info.textContent="此处已锁定。可选另一处，或先解锁。";
    else if(cache.clipped)info.textContent="重叠超过 512 对。先处理部分标注，再检查。";
    else if(item)info.textContent="已选 "+label(item)+" · "+(current().type==="missing"?"可试排或手动放置。":"可直接拖动文字或预览避让。");
    else info.textContent="点名称定位。检查当前层级的整张政区图，含副名。";
    list.replaceChildren();
    for(const q of r.slice(start,start+pageSize)){
      const el=document.createElement("div");el.dataset.issue=q.type;
      const type=document.createElement("small");type.textContent=names[q.type];el.append(type);
      for(const a of q.parts){
        const b=document.createElement("button"),t=document.createElement("span");
        t.textContent=a.o.parent?"省":"国";
        b.append(t,document.createTextNode(label(a)));
        b.title=(a.o.parent?"省州":"国家")+" · "+label(a)+"  #"+a.o.id;
        b.setAttribute("aria-label",names[q.type]+" · "+b.title);
        b.dataset.labelKey=a.m.key;
        b.setAttribute("aria-pressed",String(active===q.key&&which===a.m.key));
        b.onclick=()=>locate(q,a);el.append(b);
      }
      list.append(el);
    }
    $("dcNav").hidden=!r.length;
    $("dcPage").textContent=(i<0?"–":i+1)+" / "+r.length;
    $("dcNext").disabled=$("dcPrev").disabled=i===0&&r.length===1;
    $("dcChoices").hidden=!item||item.m.p.locked;
    $("dcSuggest").hidden=!!trial;
    $("dcApply").hidden=$("dcCancel").hidden=!trial;
    $("dcRestore").disabled=!original;
    draw();
  }
  function scan(){
    if(!isOpen())return;
    if(api.busy()){
      frame=requestAnimationFrame(()=>{frame=0;scan();});return;
    }
    const {art,s}=api.state();
    if(!art)return;
    const old=active;
    cache=G.inspect(art,s,api.ordered());
    if(!target()||which!==api.key())cancel();
    paint();
    if(old&&!active&&rows().length&&cache.checks.every(q=>q.key!==old))$("dcInfo").textContent="这处已解决。点名称继续检查。";
  }
  function sync(){
    if(!isOpen())return;
    const {art}=api.state();
    if(!art)return;
    if(cache?.marks===art.marks){
      if(which&&which!==api.key())cancel();
      paint();return;
    }
    clear();cache=null;
    $("dcInfo").textContent="正在检查政区名称…";$("dcCount").textContent="…";
    list.replaceChildren();$("dcChoices").hidden=$("dcNav").hidden=true;
    cancelAnimationFrame(frame);
    frame=requestAnimationFrame(()=>{frame=0;scan();});
  }
  function locate(q,a=q.parts[0]){
    if(!isOpen()||api.busy()||cache?.marks!==api.state().art?.marks)return;
    api.select(a.o.id,a.m.index);
    if(!original)original={zoom,left,topY};
    active=q.key;which=a.m.key;
    const b=a.box,base=Math.min((stage.clientWidth-26)/w,(stage.clientHeight-26)/h);
    // Preserve automatic visibility thresholds when inspecting a zoom tier.
    if(!api.state().s.layers.auto){
      const fit=Math.min(stage.clientWidth/(2*b.rx+1),stage.clientHeight/(2*b.ry+1))*.73/base;
      zoom=clamp(Math.min(Math.max(zoom,2.1),fit),1,12);
    }
    left=(w/2-b.cx)*base*zoom;topY=(h/2-b.cy)*base*zoom;
    applyZoom();paint();
  }
  function step(n){
    const r=rows();if(!r.length)return;
    const i=r.findIndex(q=>q.key===active);
    locate(r[i<0?(n>0?0:r.length-1):(i+n+r.length)%r.length]);
  }
  panel.ontoggle=()=>{
    if(!isOpen())exit();
    if(api.live())api.refresh();
  };
  for(const button of filters)button.onclick=()=>{
    if(!cache||api.busy())return;
    cancel();filter=button.dataset.check;paint();
  };
  $("dcScan").onclick=()=>{if(!api.busy()){cancel();cache=null;sync();}};
  $("dcPrev").onclick=()=>step(-1);
  $("dcNext").onclick=()=>step(1);
  $("dcRestore").onclick=()=>{
    if(!original||api.busy())return;
    ({zoom,left,topY}=original);original=null;cancel();applyZoom();paint();
  };
  $("dcSuggest").onclick=()=>{
    const item=target();
    if(!item||item.m.p.locked||api.busy()||api.key()!==which)return;
    trial=G.suggest(item,api.state().s,cache.placed,api.owns);
    if(trial){
      $(which)?.classList.add("dc-origin");
      paper.classList.add("dc-previewing");
    }
    paint();
    if(!trial)$("dcInfo").textContent="附近未找到合适空位。请手动移动、缩小字号或收紧字距。";
  };
  $("dcCancel").onclick=()=>{clear();paint();};
  $("dcApply").onclick=()=>{
    const item=target(),p=trial;
    if(!p||!item||api.busy()||api.key()!==which||cache?.marks!==api.state().art?.marks||item.m.p.locked)return;
    clear();api.commit(p);
  };
  return {sync,draw,clear,exit,previewing:()=>!!trial};
}

