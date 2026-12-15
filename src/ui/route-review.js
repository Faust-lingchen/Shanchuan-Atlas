// Profile and annotations are editing aids. They are deliberately outside
// saved artwork and project history. Closing the panel drops the river index.
const routeReview=(()=>{
  const kinds={river:"跨河",steep:"陡坡",ridge:"越岭",water:"水域"};
  const colors={river:"#0878be",steep:"#df522e",ridge:"#96630c",water:"#8151b4"};
  const esc=placeArt.esc,fmt=placeArt.fmt,dist=routeArt.distance;
  const height=z=>z===null?"水域":Math.round(z).toLocaleString("zh-CN")+" m";
  const percent=g=>g==null?"—":(g>0?"+":"")+g.toFixed(1)+"%";
  let enabled=false,o=null,analysis=null,index=null,field=null,filter="",events=[],shown=[],steeps=[];
  let current=null,plot=null,visible=45,lastK=0;
  const scale=()=>canvas.getBoundingClientRect().width/w||1;
  const panel=()=>$("rsPanel");
  function endInk(){
    panel().classList.remove("rsReady","rsDrawing");
    panel().inert=false;
  }
  function close(){
    endInk();
    panel().hidden=true;$("rsMap").replaceChildren();$("rsAim").replaceChildren();
    $("rsPlot").replaceChildren();$("rsRows").replaceChildren();$("rsRoute").replaceChildren();
    o=analysis=field=index=current=plot=null;events=shown=steeps=[];lastK=0;filter="";
    $("rpProfile").setAttribute("aria-pressed","false");
    $("rtSurvey").setAttribute("aria-pressed","false");
  }
  // Reserve the profile's height while the brush is active, so a node
  // stays under the pointer when the stroke becomes an editable road.
  function ink(item,pts=null){
    if(!enabled||item.kind==="sea"){close();return;}
    if(!pts){
      close();panel().hidden=false;panel().inert=true;
      panel().classList.add("rsReady");return;
    }
    const temp={...item,name:"笔迹预览 · "+routeArt.kinds[item.kind][0],points:pts,smooth:false,on:true};
    sync(temp,[temp],true);
    panel().inert=true;panel().classList.add("rsDrawing");
    $("rsRead").textContent="预览手绘走向，松手后按拟合线路重新计算";
  }
  function sync(item,items,visibleLayer){
    endInk();
    const eligible=!!item&&visibleLayer&&item.on&&item.kind!=="sea"&&item.points.length>=2;
    $("rtSurvey").hidden=!eligible;
    if(!eligible||!enabled||!model){close();return;}
    const choices=items.filter(r=>r.on&&r.kind!=="sea");
    const select=$("rsRoute");select.replaceChildren(...choices.map(r=>new Option(r.name,r.id)));
    select.value=item.id;
    panel().hidden=false;
    $("rpProfile").setAttribute("aria-pressed","true");
    $("rtSurvey").setAttribute("aria-pressed","true");
    const reset=!field||field.land!==mask||field.meters!==model.meters||field.rivers!==model.rivers;
    const same=o===item&&analysis?.step===kmStep()&&!reset;
    if(same){map(scale());return;}
    if(!o||item.id!==o.id)filter="";
    o=item;
    if(reset){
      field={W:w,H:h,land:mask,meters:model.meters,rivers:model.rivers};
      index=routeSurvey.riverIndex(model.rivers,w,h);
    }
    const track=routeArt.track(o);
    analysis=routeSurvey.measure(track,field,kmStep(),index);
    if(!analysis){close();return;}
    current=null;
    const d=analysis;
    $("rsTop").disabled=!d.high;
    $("rsTop").querySelector("b").textContent=d.high?height(d.high.z):"—";
    $("rsMax").disabled=!d.pts.some(p=>p.grade!=null);
    $("rsMax").querySelector("b").textContent=$("rsMax").disabled?"—":d.max.toFixed(1)+"%";
    $("rsWaterTotal").querySelector("b").textContent=dist(d.wet);
    $("rsResolution").textContent=(d.coarse?"稀疏采样 · ":"")+(d.step<.1?dist(d.step):d.step.toFixed(2)+" km")+" / 格 · 地表估算";
    $("rsResolution").title="坡度按沿线约 4 个网格的高差估算，水域不计坡度。短于采样间隔的水道可能漏检。";
    update();
  }
  function update(){
    if(!analysis)return;
    steeps=routeSurvey.steep(analysis,+$("rsLimit").value);
    events=[...analysis.rivers,...analysis.peaks,...analysis.water,...steeps].sort((a,b)=>a.m-b.m);
    const box=$("rsKinds");box.replaceChildren();
    for(const [key,title] of Object.entries(kinds)){
      const count=events.filter(e=>e.kind===key).length;
      const b=document.createElement("button");b.dataset.kind=key;
      b.title="仅看"+title+"，再点一次显示全部";b.style.setProperty("--pin","var(--"+key+")");
      b.innerHTML='<i class="rsGlyph"></i>'+title+' <b>'+count+'</b>';
      b.setAttribute("aria-pressed",filter===key);
      b.onclick=()=>{filter=filter===key?"":key;update();};
      box.append(b);
    }
    shown=events.filter(e=>!filter||filter===e.kind);visible=45;current=null;rows();chart();map(scale());point(null);
  }
  function info(e){
    switch(e.kind){
      case "river":return [e.name,"跨河","与河道中心线相交，可核对桥位或渡口"];
      case "water":return ["跨水域",dist(e.b-e.a),"经过海面或湖面的估算里程，核对桥梁或渡运"];
      case "ridge":return ["沿线高点",height(e.z),"两侧地表均下降约 "+Math.round(e.relief)+" m 以上，核对越岭路线"];
      default:return [e.grade>0?"连续上坡":"连续下坡",percent(e.grade),"区间 "+dist(e.a)+" 至 "+dist(e.b)+"，点击定位最陡点"];
    }
  }
  function rows(){
    const root=$("rsRows");root.replaceChildren();root.scrollTop=root.scrollLeft=0;
    $("rsTip").textContent=filter?({steep:"显示每段最大地表坡度，点击定位最陡点。",river:"按河道中心线识别交点，点击核对桥位或渡口。",water:"点击查看横跨海面或湖面的路段。",ridge:"高点两侧落差均达 200 m，点击核对越岭路线。"})[filter]:"";
    if(!shown.length){
      const msg=document.createElement("p");msg.textContent=filter?"未识别到"+kinds[filter]+"。再次点击筛选项查看全部。":"本线未识别到需核对的位置。";root.append(msg);return;
    }
    for(const e of shown.slice(0,visible)){
      const [name,value,tip]=info(e),b=document.createElement("button");
      b.className="rsRow";b.dataset.kind=e.kind;b.style.setProperty("--pin","var(--"+e.kind+")");
      b.innerHTML='<i class="rsGlyph"></i><strong>'+esc(name)+'</strong><em>'+esc(value)+'</em><small>'+dist(e.m)+'</small>';
      b.title=tip;b.setAttribute("aria-pressed",e===current);
      b.onpointerenter=()=>point(e);b.onpointerleave=()=>point(current);
      b.onclick=()=>focus(e);
      root.append(b);
    }
    if(shown.length>visible){
      const more=document.createElement("button");more.id="rsMore";more.textContent="更多位置";
      more.onclick=()=>{const x=root.scrollLeft,y=root.scrollTop;visible+=45;rows();root.scrollLeft=x;root.scrollTop=y;};root.append(more);
    }
  }
  function rowAt(m){
    const d=analysis,p=d.at(m);
    p.grade=p.z===null?null:d.pts[clamp(Math.round(m/d.ds),0,d.pts.length-1)].grade;
    return p;
  }
  function chart(){
    if(!analysis||panel().hidden)return;
    const root=$("rsPlot"),d=analysis,W=root.clientWidth,H=root.clientHeight;
    if(W<90||H<38)return;
    const tiny=H<100,top=tiny?9:13,bottom=H-(tiny?17:22),start=44,end=W-9;
    const max=Math.max(50,d.high?.z||0),power=10**Math.floor(Math.log10(max)),roof=Math.ceil(max/(power/2))*power/2;
    const X=m=>fmt(start+(end-start)*m/d.total),Y=z=>fmt(bottom-(bottom-top)*(z??0)/roof);
    plot={X,Y,start,end,top,bottom};
    let body='<defs><linearGradient id="rsFill" x1="0" y1="0" x2="0" y2="1"><stop stop-color="var(--accent)" stop-opacity=".56"/><stop offset="1" stop-color="var(--accent)" stop-opacity=".08"/></linearGradient></defs>';
    for(const f of (tiny?[0,1]:[0,.5,1])){
      const y=Y(roof*f);
      body+='<path d="M'+start+' '+y+'H'+end+'" stroke="var(--edge)" stroke-dasharray="3 4"/><text x="'+(start-6)+'" y="'+(y+3)+'" text-anchor="end">'+Math.round(roof*f)+(f===1?" m":"")+'</text>';
    }
    const rough=d.total/clamp(Math.floor((end-start)/110),2,8),unit=10**Math.floor(Math.log10(rough));
    const tick=unit*[1,2,2.5,5,10].find(f=>f*unit>=rough-1e-12);
    const ticks=[0];
    for(let m=tick;m<d.total&&X(m)<end-78;m+=tick)ticks.push(m);
    ticks.push(d.total);
    for(const m of ticks){
      const label=m===d.total?dist(m):m===0?"0":d.total<2?Math.round(m*1000)+" m":+m.toFixed(3);
      body+='<text text-anchor="'+(!m?"start":m===d.total?"end":"middle")+'" x="'+X(m)+'" y="'+(H-3)+'">'+label+'</text>';
    }
    for(const e of d.water)body+='<rect x="'+X(e.a)+'" y="'+top+'" width="'+Math.max(1,X(e.b)-X(e.a))+'" height="'+(bottom-top)+'" fill="var(--water)" opacity=".26"/>';
    const line=d.pts.map((p,i)=>(i?"L":"M")+X(p.m)+" "+Y(p.z)).join("");
    body+='<path d="'+line+'V'+bottom+'H'+start+'Z" fill="url(#rsFill)"/><path d="'+line+'" stroke="var(--link)" opacity=".95" stroke-width="1.65" fill="none" stroke-linejoin="round"/>';
    for(const e of shown.slice(0,1200)){
      if(e.kind==="steep"){
        const a=Math.max(0,Math.floor(e.a/d.ds)),b=Math.ceil(e.b/d.ds)+1;
        const span=d.pts.slice(a,b).filter(p=>p.z!==null).map((p,i)=>(i?"L":"M")+X(p.m)+" "+Y(p.z)).join("");
        body+='<path d="'+span+'" stroke="var(--steep)" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/>';
      }else if(e.kind==="river"){
        const x=X(e.m),y=Y(rowAt(e.m).z);
        body+='<path stroke="var(--river)" opacity=".62" d="M'+x+' '+bottom+'V'+y+'"/><circle fill="var(--river)" cx="'+x+'" cy="'+y+'" r="2.5"/>';
      }else if(e.kind==="ridge"){
        body+='<path transform="translate('+X(e.m)+' '+(Y(e.z)-7)+')" fill="var(--ridge)" d="M0 -4 4 3H-4Z"/>';
      }
    }
    body+='<g id="rsNeedle" visibility="hidden"><path stroke="var(--ink)" stroke-dasharray="3 2"/><circle r="4.5" fill="var(--field)" stroke="var(--link)" stroke-width="2"/></g>';
    root.innerHTML='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+W+' '+H+'" font-size="'+(tiny?10:11.5)+'" font-family="Times New Roman,SimSun,serif" fill="var(--soft)">'+body+'</svg>';
    point(current);
  }
  function map(k){
    lastK=k;const root=$("rsMap"),d=analysis;
    if(!d||panel().hidden||!$("rsMarks").checked||!(k>0)){root.replaceChildren();$("rsAim").replaceChildren();return;}
    let paths="",pins="";
    const at=(p)=>fmt(p.x)+" "+fmt(p.y);
    for(const e of shown.slice(0,1200)){
      const col=colors[e.kind],xy=at(e);
      if(e.b!==undefined){
        const pts=[d.at(e.a),...d.pts.slice(Math.ceil(e.a/d.ds),Math.ceil(e.b/d.ds)),d.at(e.b)];
        const line="M"+pts.map(at).join("L");
        paths+='<path d="'+line+'" fill="none" stroke="#fff9eb" stroke-width="'+8/k+'"/><path d="'+line+'" fill="none" stroke="'+col+'" stroke-width="'+5/k+'"/>';
      }
      const shape=e.kind==="river"?'<circle r="4.1"/>':e.kind==="ridge"?'<path d="M0 -6 6 5H-6Z"/>':'<path d="M0 -6 6 0 0 6 -6 0Z"/>';
      pins+='<g transform="translate('+xy+') scale('+1/k+')" fill="'+col+'" stroke="#fffdf6" stroke-width="1.7">'+shape+'</g>';
    }
    root.innerHTML=districtArt.svg('<g stroke-linejoin="round" stroke-linecap="round">'+paths+pins+'</g>');
    aim(current);
  }
  function aim(p){
    const layer=$("rsAim");
    if(!p||!$("rsMarks").checked||!lastK){layer.replaceChildren();return;}
    layer.innerHTML=districtArt.svg('<g fill="none" transform="translate('+p.x+' '+p.y+') scale('+1/lastK+')"><circle r="11" stroke="white" stroke-width="5"/><circle r="11" stroke="#142a41" stroke-width="2.4"/><circle r="2.4" fill="#142a41" stroke="white"/></g>');
  }
  function point(p){
    const needle=$("rsNeedle");if(!analysis||!needle||!plot)return;
    const el=$("rsRead"),root=$("rsPlot");
    needle.setAttribute("visibility",p?"visible":"hidden");aim(p);
    if(!p){
      el.textContent="移动查看高程，点击剖面或列表定位"+(shown.length>1200?" · 仅标前 1,200 处":"");
      root.setAttribute("aria-valuenow","0");root.removeAttribute("aria-valuetext");return;
    }
    const q=rowAt(p.m),x=plot.X(p.m),y=plot.Y(q.z);
    needle.firstChild.setAttribute("d","M"+x+" "+plot.top+"V"+plot.bottom);
    needle.lastChild.setAttribute("cx",x);needle.lastChild.setAttribute("cy",y);
    const name=p.kind?info(p)[0]:"";
    el.innerHTML='<b>'+dist(p.m)+'</b>　'+height(q.z)+(q.grade===null?"":"　坡度 "+percent(q.grade))+(name?"　"+esc(name):"");
    root.setAttribute("aria-valuenow",Math.round(p.m/analysis.total*100));
    root.setAttribute("aria-valuetext",el.textContent);
  }
  function focus(p){
    if(!analysis||!p)return;
    current=p;point(p);
    if(p.kind)$("rsTip").textContent=info(p)[2];
    const k=Math.min((stage.clientWidth-26)/w,(stage.clientHeight-26)/h);
    if(k<=0)return;
    zoom=clamp(Math.max(zoom,5.5),1,48);
    left=(w/2-p.x)*k*zoom;topY=(h/2-p.y)*k*zoom;applyZoom();
    $("rsRows").querySelectorAll(".rsRow").forEach((b,i)=>b.setAttribute("aria-pressed",shown[i]===p));
  }
  function chartPoint(e){
    const {start,end}=plot,x=e.clientX-$("rsPlot").getBoundingClientRect().left;
    return rowAt(clamp((x-start)/(end-start),0,1)*analysis.total);
  }
  function init(refresh,choose,locate){
    $("rtSurvey").onclick=()=>{enabled=panel().hidden;refresh();};
    $("rsExpand").onclick=e=>{
      const expanded=panel().classList.toggle("rsExpanded");
      e.currentTarget.setAttribute("aria-expanded",expanded);
      e.currentTarget.textContent=expanded?"收起剖面":"展开剖面";
    };
    $("rsClose").onclick=()=>{enabled=false;close();};
    $("rsRoute").onchange=e=>{const id=+e.target.value;e.target.blur();choose(id);};
    $("rsLimit").onchange=e=>{e.target.blur();update();};
    $("rsMarks").onchange=e=>{e.target.blur();map(scale());};
    $("rsTop").onclick=()=>focus(analysis.high);
    $("rsMax").onclick=()=>focus(analysis.pts.find(p=>p.grade!==null&&Math.abs(p.grade)===analysis.max));
    $("rsFit").onclick=()=>{current=null;point(null);rows();locate();};
    const graph=$("rsPlot");
    graph.onpointermove=e=>{if(plot)point(chartPoint(e));};
    graph.onpointerleave=()=>point(current);
    graph.onclick=e=>{if(plot)focus(chartPoint(e));};
    graph.onkeydown=e=>{
      if(!analysis)return;
      if(e.key==="Enter"){focus(current||analysis.pts[0]);return;}
      if(!["Home","End","ArrowLeft","ArrowRight"].includes(e.key))return;
      e.preventDefault();
      const i=Math.round((current?.m||0)/analysis.ds),n=analysis.pts.length-1;
      current=analysis.pts[e.key==="Home"?0:e.key==="End"?n:clamp(i+(e.key==="ArrowLeft"?-1:1)*(e.shiftKey?10:1),0,n)];
      point(current);
    };
    new ResizeObserver(chart).observe(graph);
  }
  function rescale(k){if(analysis&&Math.abs(k-lastK)>.000001)map(k);}
  function pause(){if(analysis){$("rsMap").replaceChildren();$("rsAim").replaceChildren();}}
  function exportCSV(item){
    // Export a completed route without opening or changing the analysis panel.
    const data=item===o&&analysis?.step===kmStep()&&field?.meters===model.meters?analysis:
      routeSurvey.measure(routeArt.track(item),{W:w,H:h,land:mask,meters:model.meters},kmStep(),routeSurvey.riverIndex(model.rivers,w,h));
    if(!data)return hint("请先选择有长度的线路。");
    csvFile("route-"+item.id+"-profile.csv","里程_km,x_px,y_px,海拔_m,地表坡度_百分比,地表",
      data.pts.map(p=>[p.m.toFixed(6),fmt(p.x),fmt(p.y),p.z?.toFixed(2)??"",p.grade?.toFixed(4)??"",p.z===null?"水域":"陆地"]));
  }
  function open(){enabled=true;}
  function summary(item){
    if(!analysis||item!==o)return null;
    return {rivers:analysis.rivers.length,max:analysis.pts.some(p=>p.grade!==null)?analysis.max.toFixed(1)+"%":"—"};
  }
  return {init,sync,close,open,exportCSV,rescale,pause,ink,summary,enabled:()=>enabled};
})();
