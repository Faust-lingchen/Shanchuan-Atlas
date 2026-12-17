// State is updated by replacement, so a drag or an entire new polyline
// occupies one undo entry. In-progress drags never enter autosave or export.
const routes=(()=>{
  const A=routeArt,wrap=districtArt.svg;
  const empty=()=>A.read();
  let data=empty(),selected=0,node=-1,mode="edit",back=[],ahead=[],moving=null,hover=null,lastScale=0;
  const ready=()=>!!model&&!["source","mask"].includes(tab);
  const live=()=>ready()&&pane==="routes";
  const editing=()=>live()&&!worker&&!picking;
  const current=()=>data.draft||data.items.find(o=>o.id===selected);
  const view=()=>$("rtLayer"),handles=()=>$("rtHandles");
  const scale=()=>canvas.getBoundingClientRect().width/w||1;
  const unit=k=>clamp(placeArt.unit()*k,.9,1.85)/k;
  const active=()=>!!data.draft||data.visible;
  const snapCoord=(t,p)=>Math.hypot(t[0]-p.x,t[1]-p.y);
  const count=()=>data.items.reduce((s,t)=>s+t.points.length,0)+(data.draft?.points.length||0);
  const has=()=>data.items.length>0||!!data.draft;
  // Only the map and its hit targets use displaced lines. Editing tools that
  // operate on the survey (sections, diagnostics, rerouting) show its true path.
  let screenLines=new Map(),frame=null;
  // Share the measured collision boxes with the following label pass only.
  // No screen layout is retained across events, printed sheets or edits.
  function rememberFrame(k,network,visible,signs){
    const pending=frame={k,network,tab,visible,boxes:signs.boxes,
      pins:tab!=="political"&&studio?.places?placeSheet.pinKey():null};
    queueMicrotask(()=>{if(frame===pending)frame=null;});
  }
  const shown=o=>screenLines.get(o)||o;
  const handlesOf=o=>shown(o).nodes||o.points;
  function display(items,u,print=false){
    const preview=!print&&builder?.edges;
    const enabled=data.separate&&(print||!live()||(!tool||!!builder)&&!moving?.changed);
    const pins=[],all=preview?items.slice():items,aliases=[];
    if(preview&&enabled){
      pins.push(...builder.pins.map(p=>p.xy));
      for(const e of preview)if(e.on){
        const {line}=G.active(e),width=F.grades[line.kind][e.grade][2];
        const marked=builder.structures?.get(e)?.line||line;
        if(!e.display||e.display.marked!==marked||e.display.shape.grade!==e.grade)
          e.display={line,marked,shape:{...marked,width,grade:e.grade}};
        all.push(e.display.shape);aliases.push(e.display);
        if(e.hit)pins.push(e.hit.pt);
        for(const hit of e.contacts||[])pins.push(hit.pt);
      }
    }
    const layout=routeOffset.layout(all,u,enabled,pins);
    if(aliases.length)for(const {line,shape} of aliases)if(layout.has(shape))layout.set(line,layout.get(shape));
    if(!print)screenLines=layout;
    return layout.size?items.map(o=>layout.get(o)||o):items;
  }
  // Print keeps all enabled shields. Its scale is independent of the last viewport.
  const compact=k=>k>0&&live()&&$("rtCompact").checked&&(trip||builder?zoom>1.55:placeArt.unit()*k>2.6);
  function detail(k,print=false,political=tab==="political",bounds=null){
    const z=placeArt.unit()*k,simple=!print&&compact(k);
    return {stage:!data.hierarchy?2:print?1:z<1.65?0:z<3.4?1:2,print,k,compact:simple,
      stations:data.stations,roadEnds:data.roadEnds,political,refs:studio?.display?.refs,names:studio?.display?.names,
      showAll:!print&&(simple||pane==="places"),
      boxes:political&&!simple?(bounds||districts.boxes()):[],
      showWorks:print||!!proposal||!!plan||!!check||!!moving||!!section,focus:!print&&live()&&mode==="edit"?selected:0,seen:new Set()};
  }
  // Political maps already have per-kind switches. Other bases share a display filter.
  function filtered(items,political){
    if(political)return districts.filterRoutes(items);
    return items.filter(o=>studio?.display?.[o.kind]!==false);
  }
  function markup(political=false,shields=null,bounds=null){
    if(!data.visible)return "";
    const items=filtered(data.items,political);
    return A.markup(display(items,placeArt.unit(),true),placeArt.unit(),"",shields,detail(1,true,political,bounds));
  }
  const svg=(political=false)=>{const body=markup(political);return body?wrap(body):"";};
  // One stroke = one transaction. No transient samples or live previews
  // enter project history. Retain the last stroke only until a manual edit.
  let armed=false,pen=null,recent=null,density="normal";
  function canRefit(){
    return recent&&current()?.points===recent.points&&!data.draft;
  }
  function brushPanel(){
    const old=canRefit(),d=data.draft;
    if(!old)recent=null;
    $("rtBrush").setAttribute("aria-pressed",armed&&mode==="draw");
    $("rtPoint").setAttribute("aria-pressed",!armed&&mode==="draw");
    $("rtBrush").disabled=!!d?.points.length;
    $("rtPrecision").hidden=!(armed||old||isInk());
    $("rtPrecisionLabel").textContent=old?"重算节点":"节点密度";
    for(const b of $("rtDensity").children)b.setAttribute("aria-pressed",b.dataset.density===density);
    $("rtCancelInk").hidden=!armed;
    if(armed&&mode==="draw"){
      $("rtHint").textContent="按住拖画，松手生成节点。首尾可吸附，按住 Alt 临时关闭。Esc 取消。";
      $("rtEdit").textContent="选择";
    }else if(old&&mode==="edit"){
      $("rtHint").textContent="已生成 "+recent.points.length+" 个节点。可先换密度，再拖动细调。双击线路加点，选中后按 Delete 删点。";
    }
  }
  function brushSwitch(usePen){
    if(!editing()||moving||pen)return;
    if(usePen&&data.draft?.points.length)return hint("请先完成或取消逐点草稿。");
    if(usePen&&armed&&mode==="draw"){cancel();return;}
    begin(current()?.kind||"road",usePen);
  }
  function changeDensity(value){
    if(moving||pen||value===density)return;
    if(proposal?.stroke)return previewPart(proposal.stroke,value);
    if(canRefit()){
      const o=current(),cap=Math.min(A.nodes,A.total-count()+o.points.length);
      const pts=routeBrush.fit(recent.stroke,value,o.smooth,cap);
      if(!pts||pts.length<2)return hint(!pts?"节点超出上限，请选更精简的密度。":"此笔较短，请保留较高密度。");
      if(pts.length!==o.points.length||pts.some((p,i)=>!A.same(p,o.points[i]))){
        const next={...o,points:pts};
        remember();replace(recent.auto?markDrawn({...next,works:[]}):next);recent.points=pts;node=-1;
      }
      density=value;changed();
    }else{density=value;brushPanel();}
  }
  function releaseBrush(){
    const s=pen;if(!s)return;
    pen=null;hover=null;
    if(s.frame)cancelAnimationFrame(s.frame);
    if(stage.hasPointerCapture(s.id))stage.releasePointerCapture(s.id);
    handles().replaceChildren();$("rtStrip").classList.remove("rtInking");
    $("rtStrip").hidden=true;
  }
  function inkPreview(){
    const s=pen;if(!s)return;
    s.frame=0;
    const target=s.part?targetPart(s):snap(s.tail,s.free),pts=s.raw.slice();
    pts[0]=s.start;
    if(pts.length>1)pts[pts.length-1]=target.pt;
    const k=s.k,d=current();
    const mark=(p,r)=>'<circle cx="'+p[0]+'" cy="'+p[1]+'" r="'+r/k+'" fill="#fffdf4" stroke="#087568" stroke-width="'+1.8/k+'"/>';
    handles().hidden=false;
    const anchors=s.part&&tool==="redraw"?d.points.map(pt=>mark(pt,3.8)).join(""):"";
    handles().innerHTML=wrap(A.draw({...d,points:pts,label:false,smooth:false,works:[]},unit(k))+anchors+mark(s.start,4)+mark(target.pt,target.label?7:4));
    $("rtLength").textContent=A.distance(s.length*kmStep());
    $("rtNodes").textContent="松开生成";
    const now=performance.now();
    if(s.length*k>=6&&routeReview.enabled()&&d.kind!=="sea"&&(!s.lastPreview||now-s.lastPreview>=140)){
      s.lastPreview=now;
      // Keep very long strokes fluid. The final fit always uses all samples.
      const stride=Math.ceil(pts.length/1800);
      const trace=stride===1?pts:pts.filter((_,i)=>i%stride===0||i===pts.length-1);
      if(trace.some(q=>!A.same(q,trace[0])))routeReview.ink(d,trace);
    }
    $("rtStatus").textContent=(target.label?"吸附 · "+target.label:A.kinds[d.kind][0]+" · "+A.distance(s.length*kmStep()))+(s.part?(tool==="redraw"&&!target.label?"　拖到另一节点":"　松开预览"):"　松开生成节点");
  }
  function startInk(e,p,from=-1){
    const k=1/p.k,q=A.point(p.x,p.y);
    const start=from>=0?current().points[from]:snap(p,e.altKey).pt;
    pen={id:e.pointerId,part:from>=0,baseline:from>=0?routeReview.summary(current()):null,from,raw:[from>=0?start:q],start,tail:p,free:e.altKey,k,length:0,frame:0,full:false};
    stage.setPointerCapture(e.pointerId);
    $("rtStrip").classList.add("rtInking");$("rtStrip").hidden=false;
    inkPreview();
  }
  function recordInk(e){
    const s=pen;if(!s||s.id!==e.pointerId)return;
    const rect=canvas.getBoundingClientRect();
    if(!rect.width||!rect.height)return;
    const push=evt=>{
      const x=clamp((evt.clientX-rect.left)*w/rect.width,0,w),y=clamp((evt.clientY-rect.top)*h/rect.height,0,h);
      const q=A.point(x,y),step=routeBrush.dist(s.raw.at(-1),q);
      s.tail={x,y,k:1/s.k};s.free=!!e.altKey;
      if(!step||e.type!=="pointerup"&&step*s.k<.65)return;
      if(s.raw.length>=32000){s.full=true;return;}
      s.raw.push(q);s.length+=step;
    };
    if(e.type==="pointermove")for(const a of e.getCoalescedEvents?.()||[])push(a);
    push(e);
    if(!s.frame)s.frame=requestAnimationFrame(inkPreview);
  }
  function stopInk(e){
    const s=pen;if(!s||s.id!==e.pointerId)return;
    if(e.type==="pointerup")recordInk(e);
    releaseBrush();
    if(e.type!=="pointerup"||!editing()||!(s.part?editable():data.draft)){if(live())refresh();return;}
    if(s.full){refresh();return hint("这笔太长，请分段绘制。");}
    if(s.part)return finishPart(s);
    s.end=snap(s.tail,s.free).pt;
    if(A.same(s.start,s.end)&&s.length*s.k<22)s.end=s.raw.at(-1);
    const d=data.draft,pts=routeBrush.fit(s,density,d.smooth,Math.min(A.nodes,A.total-count()));
    if(!pts||pts.length<2){
      refresh();return hint(!pts?"节点超出上限，请降低密度或分段绘制。":"请按住鼠标拖画一段路线。",1700);
    }
    if(seaGuide.brush(pts))return;
    d.points=pts;recent={stroke:s,points:pts};
    finish();
  }


  // Edits live outside the project until accepted. The preview can be
  // regenerated at another density from the same unmodified route.
  const S=routeSegments;
  const W=routeWorks,F=routeStyle;
  const marking=()=>Object.hasOwn(W.title,tool);
  let section=null;
  function pickSection(p,free){
    const o=current(),i=free?-1:nearest(o,p,5);
    if(i>=0)return {pos:i,pt:o.points[i]};
    return W.project(o,p,14*p.k+F.size(o,unit(scale()))/2);
  }
  function sectionDown(e,p){
    const hit=pickSection(p,e.altKey);
    if(!hit)return hint("请点在当前选中的线路上。");
    const first=section?.start||hit;
    section={start:first,tail:hit,id:e.pointerId};
    stage.setPointerCapture(e.pointerId);redraw();
    $("rtStatus").textContent=W.title[tool]+" · 选择终点";
  }
  function sectionMove(e,p){
    if(!section||proposal||section.id!=null&&section.id!==e.pointerId)return;
    section.tail=pickSection(p,e.altKey);
    redraw();
    const {offsetAt}=W.index(current()),a=section.start.pos,b=section.tail?.pos;
    $("rtStatus").textContent=W.title[tool]+" · "+(b==null||a===b?"沿线选择终点":A.distance(Math.abs(offsetAt(b)-offsetAt(a))*kmStep()));
  }
  function sectionUp(e){
    if(e.pointerId!==section.id)return;
    if(e.type!=="pointerup"){section=null;refresh();return;}
    section.id=null;
    sectionMove(e,markMouse(e));
    if(!section.tail)return hint("起点已保留。请在线路上选择终点。");
    const o=current(),a=section.start.pos,b=section.tail.pos,from=Math.min(a,b),to=Math.max(a,b);
    const {offsetAt}=W.index(o),len=offsetAt(to)-offsetAt(from);
    if(len*scale()<2.5)return;
    const works=W.paint(o.works,from,to,tool);
    if(works.length>W.limit){section=null;refresh();return hint("桥隧标记过多，请先合并或清除部分区间。");}
    if(JSON.stringify(works)===JSON.stringify(o.works)){
      section=null;refresh();return hint(tool==="plain"?"选中区间没有桥隧标记。":"该段已有相同标记。");
    }
    const updated={...o,works};
    const info=(tool==="plain"?"清除桥隧":W.title[tool])+" · "+A.distance(len*kmStep());
    proposal={section:true,updated,items:data.items.map(t=>t===o?updated:t),info};
    refresh();
  }
  function sectionOverlay(o,k,ring){
    if(!section)return "";
    const {start,tail}=section;
    let result="";
    if(tail&&tail.pos!==start.pos&&!proposal){
      const {d}=W.slice(o,Math.min(start.pos,tail.pos),Math.max(start.pos,tail.pos));
      result+='<path fill="none" stroke="'+(tool==="plain"?"#da653b":"#007f78")+'" opacity=".58" stroke-linecap="round" stroke-width="'+(F.size(o,unit(k))+7/k)+'" d="'+d+'"/>';
    }
    for(const p of [start,tail])if(p)result+=ring(p.pt,5.4,"#ffdb86","#145552",2);
    return result;
  }
  function locateSection(o,r){
    const {offsetAt,at}=W.index(o),a=offsetAt(r.from),b=offsetAt(r.to);
    const [x,y]=at((a+b)/2).pt;
    const k=Math.min((stage.clientWidth-26)/w,(stage.clientHeight-26)/h);
    if(k<=0)return;
    zoom=clamp(.55*Math.min(stage.clientWidth,stage.clientHeight)/((b-a)*k||1),2,48);
    left=(w/2-x)*k*zoom;topY=(h/2-y)*k*zoom;applyZoom();
    hint(W.title[r.kind]+" · "+A.distance((b-a)*kmStep()));
  }
  function stylePanel(o){
    const menu=$("rtGrade");
    if(menu.dataset.kind!==o.kind){
      menu.dataset.kind=o.kind;
      menu.replaceChildren(...Object.entries(F.grades[o.kind]).map(([key,[name]])=>new Option(name,key)));
    }
    $("rtGradeName").textContent=o.kind==="road"?"等级":"图式";
    menu.value=o.grade;$("rtRef").value=o.ref;$("rtBadge").checked=o.badge;
    $("rtBadgeSlider").hidden=!o.ref||!o.badge;
    $("rtBadgePos").value=o.refPos;$("rtBadgeVal").value=o.refPos?o.refPos+"%":"自动";
    $("rtSwatch").innerHTML=F.sample(o);
    const list=$("rtWorkList");
    list.replaceChildren();
    $("rtWorks").hidden=!o.works.length;
    if(!o.works.length)return;
    const {offsetAt}=W.index(o),n=o.works.filter(r=>r.kind==="bridge").length;
    $("rtWorkCount").textContent="桥梁 "+n+" 段　隧道 "+(o.works.length-n)+" 段";
    for(const r of o.works){
      const row=document.createElement("div"),jump=document.createElement("button"),remove=document.createElement("button");
      const a=offsetAt(r.from)*kmStep(),b=offsetAt(r.to)*kmStep(),name=W.title[r.kind]+(r.auto?" · 自动":"");
      jump.innerHTML="<b>"+name+"</b><span>"+A.distance(a)+" – "+A.distance(b)+"</span>";
      jump.title="定位"+name+" · "+A.distance(b-a);
      jump.disabled=!o.on||!data.visible;
      jump.onclick=()=>locateSection(o,r);
      remove.textContent="移除";remove.disabled=!!proposal;
      remove.setAttribute("aria-label","移除"+A.distance(a)+"处的"+name+"标记");
      remove.onclick=()=>{stopTool();properties({works:o.works.filter(item=>item!==r)});};
      row.append(jump,remove);list.append(row);
    }
  }
  function bindStyle(){
    for(const b of $("rtSections").children)b.onclick=()=>toolMode(b.dataset.section);
    $("rtGrade").onchange=e=>{
      const grade=e.target.value,[,color,width]=F.grades[current().kind][grade];
      e.target.blur();properties({grade,color,width});
    };
    $("rtRef").onchange=e=>{const ref=F.sanitize(e.target.value);e.target.value=ref;properties({ref});};
    $("rtRef").onkeydown=e=>{if(e.key==="Enter"&&!e.isComposing){e.preventDefault();e.target.blur();}};
    $("rtBadgePos").oninput=e=>{
      const refPos=+e.target.value,o=current();
      $("rtBadgeVal").value=refPos?refPos+"%":"自动";
      if(!data.draft&&data.visible&&o?.on&&!proposal)view().innerHTML=wrap(A.markup(
        data.items.map(t=>t===o?{...shown(t),refPos}:shown(t)),unit(scale()),"",null,detail(scale())));
    };
    $("rtBadgePos").onchange=e=>properties({refPos:+e.target.value});
    $("rtBadge").onchange=e=>{e.target.blur();properties({badge:e.target.checked});};
  }


  let tool="",proposal=null,box=null,multi=new Set(),choices=[];
  const editable=()=>!data.draft&&data.visible&&current()?.on;
  const isInk=()=>tool==="extend"||tool==="redraw";
  // Planning always reads the committed line, even while another candidate
  // is visible. No raw search data, pending jobs or pins are serialized.
  const P=routePlanner;
  let plan=null;
  const choicesOrder=["original","trace","gentle","short"];
  const planHelp={trace:"贴线优先跟随原来的走向。",gentle:"缓坡优先减少爬升和陡坡，可能增加里程。",short:"短程优先减少绕行，对坡度的限制较宽松。",original:"点击地图上的白点可添加必经点。"};
  const planErrors={blocked:"范围内未找到连续陆路。可加宽范围或允许跨水。",shore:"平滑后仍会切入水面。可加宽范围或允许跨水。",
    failed:"未能完成计算。请缩小范围或拆分长线后重试。",capacity:"候选节点超出上限。请先拆分长线。",budget:"搜索范围过大。请缩小范围或先拆分长线。",
    protected:"没有可调整的路段。桥隧所在段已保留，过短区间无法选线。",unchanged:"在当前范围内没有不同的可用走向。",
    port:"端点或必经点落在水面。请移到陆地，或勾选「允许跨水」。"};
  function stopPlanning(){
    plan?.job?.terminate();plan=null;
    $("routes").classList.remove("rtPlanning");
    $("rtStrip").classList.remove("rtPlanningStrip");$("rtPlan").hidden=true;
  }
  function startPlanning(keepClicks=false){
    if(!editing()||!editable()||moving||box||pen||dirtyMap)return hint("请先应用地图修改，选择一条可见的公路或铁路。");
    const o=current();if(o.kind==="sea")return;
    stopTool();mode="edit";tool="plan";node=-1;hover=null;
    const sites=studio.places.items.filter(q=>q.kind==="city"||q.kind==="capital"||(q.kind==="port"||q.symbol==="port")).map(q=>A.point(q.x,q.y));
    const pins=P.anchors(o,data.items,sites),extra=new Set();
    if(keepClicks)o.points.forEach((_,i)=>{if(!pins.fixed.has(i))extra.add(i);});
    const field={W:w,H:h,land:mask,meters:model.meters},step=kmStep(),rivers=routeSurvey.riverIndex(model.rivers,w,h,true);
    const stats=P.summary(o,field,step,rivers);
    if(!stats){stopTool();refresh();return hint("线路太短，无法进行地形比选。");}
    plan={o,pins,extra,field,step,rivers,original:{line:o,stats},active:"original",job:null,preferred:"gentle"};
    $("routes").classList.add("rtPlanning");
    $("rtStrip").classList.add("rtPlanningStrip");$("rtPlan").hidden=false;
    $("rpWet").checked=false;
    $("rpName").textContent=[o.ref,o.name,F.gradeName(o)].filter(Boolean).join(" · ");
    for(const [i,opt] of [...$("rpRange").options].entries())opt.text=["窄","中","宽"][i]+" "+A.distance(step*Number(opt.value));
    $("panelScroll").scrollTop=0;
    runPlanning();
  }
  function planValid(s){
    return s===plan&&s.o===current()&&live()&&!dirtyMap&&mask===s.field.land&&model.meters===s.field.meters&&s.step===kmStep();
  }
  function runPlanning(){
    if(!plan)return;
    const s=plan;
    s.job?.terminate();s.job=null;proposal=null;
    const {o,field,pins,extra,step}=s,legs=P.sections(o,pins,extra);
    s.options={original:s.original};s.active="original";s.message="";
    const wet=$("rpWet").checked;
    const fail=key=>{s.job=null;s.message=planErrors[key]||planErrors.failed;refresh();};
    if(!legs.length)return fail("protected");
    const water=p=>routeLandCell(p,field)<0;
    if(!wet&&legs.some(({path})=>water(path[0])||water(path.at(-1))))return fail("port");
    const radius=Number($("rpRange").value);
    const finish=dataOut=>{
      if(plan!==s||job!==s.job)return;
      if(!planValid(s)){stopTool();refresh();return;}
      s.job=null;
      if(dataOut.error)return fail(dataOut.error);
      const cap=Math.min(A.nodes,A.total-count()+o.points.length);
      let reason="unchanged";
      for(const res of dataOut.results){
        const {line,error}=P.fit(o,legs,res,cap,field,wet);
        if(error){reason=error;continue;}
        if(line.points.length===o.points.length&&line.points.every((p,i)=>A.same(p,o.points[i])))continue;
        const stats=P.summary(line,field,step,s.rivers);
        if(stats)s.options[res.key]={line,stats};
      }
      const available=choicesOrder.slice(1).filter(k=>s.options[k]);
      if(!available.length)return fail(reason);
      if(available.length<3)s.message="部分方案不可用。"+planErrors[reason];
      showPlan(available.includes(s.preferred)?s.preferred:available[0]);
    };
    let job;
    try{
      job=P.worker({...field,step,legs,radius,wet,kind:o.kind,grade:o.grade},finish);
      s.job=job;refresh();
    }catch{fail("failed");}
  }
  function showPlan(key){
    if(!plan||!plan.options[key]||plan.job)return;
    const s=plan,line=s.options[key].line;
    const fixed=key!=="original"&&$("rpWorks").checked?workAnchors(data.items.map(o=>o===s.o?line:o)):null;
    s.suggest=fixed?Auto.plan(line,s,fixed):null;
    const updated=s.suggest?.line||line;
    s.active=key;
    if(key!=="original")s.preferred=key;
    proposal=key==="original"?null:{plan:true,updated,items:data.items.map(t=>t===s.o?updated:t)};
    refresh();
  }
  function planningPanel(){
    const s=plan,a=s.original.stats,t=s.options[s.active].stats;
    const note=$("rpNote"),root=$("rpChoices");
    const value=n=>n>=10000?Math.round(n):Math.abs(n)<.05?"0":n.toFixed(1);
    const delta=(n,unit,digits=1)=>Math.abs(n)<.5*Math.pow(.1,digits)?"不变":(n>0?"增加 ":"减少 ")+Math.abs(n).toFixed(digits)+unit;
    root.replaceChildren();
    for(const key of choicesOrder){
      const m=s.options[key]?.stats,b=document.createElement("button");
      b.type="button";b.dataset.plan=key;b.setAttribute("aria-pressed",s.active===key);
      b.disabled=!m||!!s.job;b.title=planHelp[key];
      for(const text of [P.labels[key],...(m?[value(m.km),m.max===null?"—":m.max.toFixed(1)+"%",m.rivers,value(m.wet)]:["—","—","—","—"])]){
        const el=document.createElement("span");el.textContent=text;b.append(el);
      }
      b.onclick=()=>showPlan(key);root.append(b);
    }
    $("rpWorkCount").hidden=!proposal||!s.suggest;
    if(proposal&&s.suggest)$("rpWorkCount").textContent=[Auto.describe(s.suggest),Auto.warning(s.suggest)].filter(Boolean).join(" · ");
    const label=P.labels[s.active],coarse=t.coarse?" · 稀疏采样":"";
    $("rpDetails").textContent=s.job?"正在计算候选曲线，可按 Esc 退出。":
      (proposal?"里程"+delta(t.km-a.km," km")+"\n累计爬升"+delta(t.up-a.up," m",0):
      "原线累计爬升 "+Math.round(t.up).toLocaleString("zh-CN")+" m")+coarse;
    if(!s.job)$("rpDetails").textContent+=" · 工程折算 "+A.distance(t.cost);
    let warning=s.message;
    if(!s.job&&!warning&&t.wet>.001)warning="本线有跨水区间，请核对水面位置及桥隧标记。";
    if(!s.job&&!warning&&s.active==="gentle"&&t.max!==null&&a.max!==null&&t.max>=a.max)
      warning="最大地表坡度未降低，请结合累计爬升和剖面判断。";
    note.textContent=s.job?"计算时仍可缩放或调整选点。":warning||planHelp[s.active];
    note.dataset.alert=!!warning;
    $("rpPinCount").textContent="固定 "+s.pins.fixed.size+" 点　自选 "+s.extra.size+" 点";
    $("rpClear").disabled=!s.extra.size;
    $("rpApply").disabled=$("rtDone").disabled=!proposal;
    $("rtStrip").hidden=false;
    $("rtStatus").textContent=s.job?"地形选线 · 计算中":label+" · "+A.distance(t.km);
    $("rtDone").textContent="应用";stage.style.cursor="crosshair";
  }
  function planPick(o,p){
    const i=nearest(o,p,12);
    if(i<0)return hint("点击原线上的节点设置或取消必经点。");
    if(plan.pins.fixed.has(i))return hint("端点、路口、折角和桥隧所在段的端点已固定。");
    if(plan.extra.has(i))plan.extra.delete(i);else plan.extra.add(i);
    runPlanning();
  }
  function planningOverlay(k,ring){
    const {o,pins,extra}=plan;
    let body="";
    if(proposal){
      const path=A.track(o).d;
      for(const [color,size] of [["#fffaf2",3.7],["#81344d",2.1]])
        body+='<path d="'+path+'" fill="none" stroke="'+color+'" stroke-width="'+size/k+'" stroke-dasharray="'+6/k+' '+4/k+'" opacity=".9"/>';
    }
    o.points.forEach((q,i)=>{
      const fixed=pins.fixed.has(i),chosen=extra.has(i);
      body+=ring(q,chosen?6:fixed?4.7:4,chosen?"#ffd06b":fixed?"#097969":"#fffdf5",fixed?"#ffffec":"#254c52",1.65);
    });
    return body;
  }
  function bindPlanning(){
    $("rpWorks").onchange=()=>{if(plan&&!plan.job)showPlan(plan.active);};
    $("rpProfile").onclick=()=>$("rtSurvey").click();
    $("rtPlanOpen").onclick=()=>startPlanning();
    $("rpRange").onchange=$("rpWet").onchange=e=>{e.target.blur();runPlanning();};
    $("rpClear").onclick=()=>{if(plan){plan.extra.clear();runPlanning();}};
    $("rpClose").onclick=$("rpCancel").onclick=cancel;
    $("rpApply").onclick=confirmTool;
  }


  // A port relocation is one transaction even when several routes call
  // there. Both undo stacks must still point at the same edit.
  function portChange(old,next){
    if(!old?.dock||!next.dock||A.same(old.dock,next.dock)&&A.same(harbors.xy(old),harbors.xy(next)))return null;
    if(data.draft)return false;
    const land={W:w,H:h,land:mask},a=harbors.xy(old),b=harbors.xy(next);
    let water,touched=false;
    const result=[];
    for(const o of data.items){
      const sea=o.kind==="sea",from=sea?old.dock:a,to=sea?next.dock:b;
      const move=new Map();
      o.points.forEach((p,i)=>{
        if((!sea||i===0||i===o.points.length-1)&&A.same(p,from)&&!A.same(from,to))move.set(i,to);
      });
      if(!move.size){result.push(o);continue;}
      touched=true;
      let line=S.move(o,move);
      if(line.points.some((p,i)=>i&&A.same(line.points[i-1],p)))return false;
      const ok=t=>{
        if(!sea)return routePlanner.safe(t,land);
        water??={W:w,H:h,land:mask.map(m=>m?0:1)};
        const pts=A.track(t).samples;
        return pts.every((q,i)=>!i||seaSegment(pts[i-1],q,water,routePlanner.visitCells));
      };
      if(!ok(line)){
        const cuts=new Set();
        for(const i of move.keys())for(const j of [i-1,i,i+1])if(j>0&&j<line.points.length-1)cuts.add(j);
        line=S.corner(line,cuts,true);
        if(!ok(line))return false;
      }
      result.push(line);
    }
    return touched?result:null;
  }
  function portCommit(list,entry){
    if(!list)return;
    remember();entry.portMove=back.at(-1).portMove={};
    data.items=list;recent=null;seaGuide.clear();refresh();
  }
  function portHistory(token,redo){
    const from=redo?ahead:back,to=redo?back:ahead;
    if(from.at(-1)?.portMove!==token||data.draft||tool||moving||pen)return false;
    const prev=from.pop();
    to.push({items:data.items,selected,portMove:token});
    data.items=prev.items;selected=prev.selected;node=-1;recent=null;
    seaGuide.clear();refresh();return true;
  }
  function fromPort(port,city,kind){
    if(!port?.on||!harbors.valid(port)||kind!=="sea"&&!city?.on)return hint("请先启用港口和关联城市，并检查泊位。");
    if(data.draft||tool||moving||dirtyMap)
      return hint("请先完成交通编辑并应用地形修改。");
    if(kind!=="sea"&&A.same(harbors.xy(city),harbors.xy(port)))return hint("城市与港口已共用同一节点。");
    data.visible=true;
    switchPane("routes");
    if(kind==="sea"){
      $("rtCoast").checked=true;
      begin("sea",false);
      if(data.draft)seaGuide.startAt(port);
      return;
    }
    openBuilder();
    if(!builder)return;
    switchKind(kind);
    for(const o of [city,port])buildPin(harbors.xy(o),o.name,o);
    $("rbReuse").checked=false;
    $("rbStrategy").value="cost";
    buildRun();
  }
  // @include sea-guide
  // @include route-inspector
  // @include route-query
  // @include route-builder
  // @include port-network
  const toolText={
    extend:"从高亮的起点或终点按住拖画，松开预览。",
    redraw:"从一个节点拖画到另一个节点，松开预览。可反向画。",
    split:"点击中间节点拆分。缺少节点时，先返回选择模式双击线路加点。",
    join:"选择端点重合的同类线路。合并后保留当前线路的名称、颜色和方向。",
    box:"拖框选点，Shift 可加选。拖动所选节点一起移动，Alt 可断开联动。"
  };
  function stopTool(){
    if(builder)closeBuilder();
    if(trip)closeTrip();
    if(check)closeNetwork();
    if(plan)stopPlanning();
    if(pen?.part)releaseBrush();
    tool="";section=null;proposal=box=null;multi.clear();choices=[];
    $("rtStrip").classList.remove("rtToolsActive");
  }
  function toolMode(value){
    if(!editing()||!editable()||pen||moving||box)return;
    const same=tool===value;
    stopTool();node=-1;hover=null;mode="edit";recent=null;
    if(!same){
      tool=value;
      if(tool==="join")choices=S.joins(current(),data.items);
      if(tool==="split"&&current().points.length<3){tool="";hint("请先双击线路，在分割位置添加节点。");}
    }
    refresh();
  }
  function picked(){
    return multi.size?multi:new Set(node<0?[]:[node]);
  }
  function toolPanel(o){
    const active=!!editable()&&mode==="edit";
    $("rtTools").hidden=!active;
    const strip=$("rtStrip");
    strip.classList.toggle("rtToolsActive",!!tool);
    if(!active)return;
    if(plan)return planningPanel();
    $("rtAutoWorks").hidden=$("rtSections").hidden=o.kind==="sea";
    $("rtDetect").disabled=$("rtDetectAll").disabled=!!tool||!!moving||dirtyMap;
    $("rtRenew").disabled=$("rtWorkMode").disabled=!!proposal;
    for(const b of $("rtSections").children){
      b.setAttribute("aria-pressed",tool===b.dataset.section);
      b.disabled=b.dataset.section==="plain"&&!o.works.length;
    }
    for(const b of $("rtActions").children)b.setAttribute("aria-pressed",b.dataset.segment===tool);
    $("rtJoinChoice").hidden=tool!=="join"||!choices.length;
    $("rtChange").hidden=!proposal;
    $("rtNodeRemove").textContent=multi.size?"删 "+multi.size+" 点":"删节点";
    const group=picked(),inner=[...group].filter(i=>i>0&&i<o.points.length-1);
    $("rtCorner").disabled=!o.smooth||!inner.length;
    $("rtCorner").textContent=inner.length&&inner.every(i=>o.corners.includes(i))?"恢复圆滑":"设为折角";
    $("rtNodeRemove").disabled=!group.size||o.points.length-group.size<2;
    if(!tool)return;
    if(tool==="join"&&choices.length){
      const sel=$("rtJoinChoice");
      sel.replaceChildren(new Option("选择相接线路…",""),...choices.map(({t,i,j},k)=>
        new Option((i?"终点":"起点")+" ↔ "+t.name+" · "+(j?"终点":"起点"),k)));
      sel.value=proposal?.choice??"";
    }
    let msg=marking()?"沿线拖动或依次点击两处，选择"+W.title[tool]+"区间。按住 Alt 可跳过节点吸附。":toolText[tool];
    if(tool==="join"&&!choices.length)msg="没有同类线路的端点与本线重合。可先把端点吸附到另一条线的端点。";
    if(tool==="box"&&multi.size)msg="已选 "+multi.size+" 个节点。拖动可整体平移，Delete 删除，Esc 结束多选。";
    if(proposal){
      const before=proposal.stroke?.baseline,after=routeReview.summary(proposal.updated);
      $("rtCompare").textContent=proposal.info;
      if(before&&after){
        const detail=document.createElement("div");
        detail.className="rtDelta";
        detail.textContent="跨河 "+before.rivers+" → "+after.rivers+"　最大地表坡度 "+before.max+" → "+after.max;
        $("rtCompare").append(detail);
      }
      msg=proposal.structures?"现有标记与线路位置保留。按 Enter 应用，Esc 取消。":proposal.section?"仅替换所选区间的标记。按 Enter 应用，Esc 取消。":
        proposal.stroke?"虚线为原路。可切换密度，按 Enter 应用，按 Esc 取消。":
        "合并保留当前线路的编号、图式与名称，桥隧按各自路段保留。";
    }
    $("rtHint").textContent=msg;
    strip.hidden=false;
    $("rtDone").disabled=!proposal;
    const tips={extend:"从任一端点拖画",redraw:"从节点拖画至另一节点",split:"点击中间节点拆分",
      join:choices.length?"选择高亮的相接线路":"没有端点重合的同类线路",box:multi.size?"已选 "+multi.size+" 点 · 可拖动或删除":"拖框选点 · Shift 加选"};
    $("rtStatus").textContent=proposal?"预览 · "+proposal.info:marking()?W.title[tool]+(section?" · 请选择终点":" · 沿线选两点"):tips[tool];
    if(proposal)$("rtDone").textContent="应用";
    stage.style.cursor=proposal?"default":tool==="join"?"pointer":"crosshair";
  }
  function confirmTool(){
    if(check)return applyNetwork();
    if(!proposal||moving||pen)return;
    if(plan&&!planValid(plan)){stopTool();refresh();return hint("地图已更改，请重新选线。");}
    if(proposal.structures&&(dirtyMap||proposal.base!==data.items||proposal.meters!==model.meters||proposal.step!==kmStep()||proposal.land!==mask||proposal.rivers!==model.rivers)){
      stopTool();refresh();return hint("地图已更新，请重新生成。");
    }
    const p=proposal;recent=null;remember();data.items=p.items;
    stopTool();node=-1;changed();
    hint(p.structures?p.info+" · Ctrl+Z 撤销":"已更新「"+current().name+"」 · Ctrl+Z 撤销",2200);
  }
  function previewPart(s,value){
    const o=current(),n=s.to===null?0:Math.abs(s.to-s.from);
    const cap=Math.min(A.nodes-o.points.length,A.total-count())+n+1;
    const pts=routeBrush.fit(s,value,o.smooth,cap);
    if(!pts||pts.length<2){refresh();return hint(pts?"笔迹过短，请再画一次。":"节点超出上限，请降低密度。");}
    const updated=S.splice(o,s.from,s.to,pts);
    if(updated.works.length>W.limit){refresh();return hint("桥隧区间过多，请先清除部分标记。");}
    if(!S.valid(updated)){refresh();return hint("相邻节点不能重合，请重新拖画。");}
    const diff=A.km(updated)-A.km(o);
    let info=(tool==="extend"?"续画":"重绘")+" · "+pts.length+" 点 · "+(diff<0?"缩短 ":"增加 ")+A.distance(Math.abs(diff));
    if(s.to!==null){
      const from=Math.min(s.from,s.to),to=Math.max(s.from,s.to);
      if(o.works.some(r=>r.from<to&&r.to>from))info+=" · 将清除重绘段内的桥隧";
      const removed=new Set(o.points.slice(Math.min(s.from,s.to)+1,Math.max(s.from,s.to)).map(q=>q.join(",")));
      for(const q of updated.points)removed.delete(q.join(","));
      if(data.items.some(t=>t!==o&&t.points.some(q=>removed.has(q.join(",")))))info+=" · 将断开原有路口";
    }
    proposal={stroke:s,updated,items:data.items.map(t=>t===o?updated:t),info};
    density=value;refresh();
  }
  function splitAt(i){
    const o=current();
    if(i<=0||i>=o.points.length-1)return hint("点选起点和终点之间的节点。");
    if(data.items.length>=A.max||count()>=A.total)return hint("线路或节点已达上限。");
    let id=1;while(data.items.some(t=>t.id===id))id++;
    const items=data.items.slice();items.splice(items.indexOf(o),1,...S.split(o,i,id));
    remember();data.items=items;stopTool();node=-1;changed();hint("已拆为两条线路，共用切分点。");
  }
  function previewJoin(value){
    proposal=null;
    if(value==="")return refresh();
    const pair=choices[+value],o=current();
    if(!pair)return refresh();
    const updated=S.join(o,pair);
    if(updated.works.length>W.limit){refresh();return hint("合并后桥隧过多，请先清除部分标记。");}
    if(!S.valid(updated)){refresh();return hint("合并后节点过多或相邻节点重合。");}
    proposal={choice:String(value),updated,items:data.items.filter(t=>t!==pair.t).map(t=>t===o?updated:t),
      info:"合并「"+pair.t.name+"」 · "+A.distance(A.km(updated))+(pair.t.ref!==o.ref?" · 编号采用 "+(o.ref||"空白"):"")};
    refresh();
  }
  function nearest(o,p,r=10,exclude=-1){
    const points=handlesOf(o);
    let index=-1,best=r*p.k;
    for(let i=0;i<o.points.length;i++){
      if(i===exclude)continue;
      const d=snapCoord(points[i],p);
      if(d<best){best=d;index=i;}
    }
    return index;
  }
  function targetPart(s){
    if(tool==="extend")return snap(s.tail,s.free);
    const o=current(),to=nearest(o,s.tail,16,s.from);
    return to<0?{pt:A.point(s.tail.x,s.tail.y),to}:{pt:o.points[to],label:"终点 "+(to+1),to};
  }
  function finishPart(s){
    const target=targetPart(s);
    if(tool==="redraw"&&target.to<0){refresh();return hint("请在同一条线路的另一个节点上松开。原线已保留。");}
    s.to=target.to??null;s.end=target.pt;
    if(s.to===null&&A.same(s.start,s.end)&&s.length*s.k<22)s.end=s.raw.at(-1);
    previewPart(s,density);
  }
  function drawTool(o,k,ring){
    let body="";
    if(proposal?.stroke?.to!=null){
      const s=proposal.stroke,a=Math.min(s.from,s.to),b=Math.max(s.from,s.to);
      const old=A.track(current()).d.split(/(?=[CL])/).slice(a+1,b+1).join("");
      body+='<path d="M'+current().points[a].join(" ")+old+'" fill="none" stroke="#854b64" stroke-width="'+2.5/k+'" stroke-dasharray="'+6/k+' '+5/k+'"/>';
    }
    if(tool==="join"&&!proposal)for(const {t,i} of choices){
      body+='<path d="'+A.track(t).d+'" fill="none" stroke="#007b73" stroke-opacity=".54" stroke-width="'+6/k+'"/>'+ring(o.points[i],9,"none","#00605d",2);
    }
    if(box){
      const a=box.start,b=box.end;
      body+='<rect x="'+Math.min(a.x,b.x)+'" y="'+Math.min(a.y,b.y)+'" width="'+Math.abs(a.x-b.x)+'" height="'+Math.abs(a.y-b.y)+'" fill="#008d86" fill-opacity=".13" stroke="#006760" stroke-width="'+1.5/k+'" stroke-dasharray="'+5/k+' '+3/k+'"/>';
    }
    return body;
  }
  function markBox(p){
    box.end=p;
    const a=box.start;multi=new Set(box.old);
    current().points.forEach(([x,y],i)=>{if((x-a.x)*(x-p.x)<=0&&(y-a.y)*(y-p.y)<=0)multi.add(i);});
    redraw();$("rtStatus").textContent="已选 "+multi.size+" 个节点";
  }
  function endBox(e){
    if(e.pointerId!==box.id)return;
    if(e.type==="pointerup")markBox(markMouse(e));else multi=box.before;
    box=null;node=-1;refresh();
  }
  function toolDown(e,p,o,at){
    if(plan){planPick(o,p);return true;}
    if(tool==="join"){
      const hit=find(p),index=choices.findIndex(c=>c.t===hit?.o);
      if(index>=0)previewJoin(index);else hint("请在名录上方选择相接线路，或点地图上的高亮线路。");
      return true;
    }
    if(proposal)return true;
    if(marking()){sectionDown(e,p);return true;}
    if(tool==="split"){splitAt(at);return true;}
    if(isInk()){
      if(at<0||tool==="extend"&&at!==0&&at!==o.points.length-1)hint(toolText[tool]);
      else startInk(e,p,at);
      return true;
    }
    if(e.shiftKey&&tool!=="box"){tool="box";recent=null;if(node>=0)multi.add(node);node=-1;}
    if(tool!=="box")return false;
    if(at>=0&&e.shiftKey){
      node=-1;
      if(multi.has(at))multi.delete(at);else multi.add(at);
      refresh();return true;
    }
    if(at>=0){if(!multi.has(at))multi=new Set([at]);return false;}
    box={id:e.pointerId,start:p,end:p,before:multi,old:e.shiftKey?multi:[]};
    stage.setPointerCapture(e.pointerId);markBox(p);return true;
  }
  function moveGroup(p,detach){
    const o=current(),indices=moving.group,origin=moving.origin;
    const points=[...indices].map(i=>o.points[i]);
    const dx=clamp(p.x-moving.start.x,-Math.min(...points.map(q=>q[0])),w-Math.max(...points.map(q=>q[0])));
    const dy=clamp(p.y-moving.start.y,-Math.min(...points.map(q=>q[1])),h-Math.max(...points.map(q=>q[1])));
    const moved=new Map(points.map(q=>[q.join(","),A.point(q[0]+dx,q[1]+dy)]));
    moving.changed=!A.same(origin,moved.get(origin.join(",")));
    moving.work=data.items.map(t=>{
      if(detach&&t!==o)return t;
      const changes=new Map();
      t.points.forEach((pt,i)=>{
        if(detach&&!indices.has(i))return;
        const q=moved.get(pt.join(","));if(q)changes.set(i,q);
      });
      return changes.size?S.move(t,changes):t;
    });
  }


  function settings(){
    return {...data,draft:data.draft?.points.length?data.draft:null};
  }
  function reset(stored){
    clear();armed=false;recent=null;exampleLines=null;data=A.read(stored);selected=0;node=-1;mode=data.draft?"draw":"edit";back=[];ahead=[];
    $("rtQuery").value="";
    if(Array.isArray(stored?.items)&&data.items.length!==stored.items.length)hint("已跳过格式不正确或超出上限的线路。");
  }
  const hub=o=>(o.kind==="city"||o.kind==="capital"||(o.kind==="port"||o.symbol==="port"))&&placeSheet.visible(o);
  // Print-sized labels can cover an entire junction at street zoom.
  // Only replace them on the live transport canvas, never in exports.
  function markerBoxes(style){
    if(!data.visible||!data.items.length||!studio?.places)return [];
    const items=data.items.filter(o=>o.on&&districtLayers.route(o,style));
    const u=placeArt.unit();
    return routeSymbols.nodes(items,data).map(t=>{
      const r=u*(t.rail?6:3.8);
      return {cx:t.xy[0],cy:t.xy[1],rx:r,ry:r,o:t.town||{kind:"city"}};
    });
  }
  function labelBarriers(viewMode,print=false){
    const u=print?placeArt.unit():unit(scale()),boxes=[];
    const network=print?data.items:proposal?.items||moving?.work||data.items;
    const lines=print||!live()?filtered(network,viewMode==="political"):network;
    const approached=[];
    if(data.visible&&lines.length){
      const reused=!print&&frame?.network===network&&frame.tab===viewMode&&Math.abs(frame.k-scale())<1e-5;
      const visible=reused?frame.visible:display(lines,u,print).filter(o=>o.on);
      const marks=reused?frame.boxes:routeSymbols.layout(visible,u,detail(scale(),print,viewMode==="political")).boxes;
      boxes.push(...marks);
      for(const o of visible){
        if(o.approaches){
          const r=F.size(o,u)/2+u;
          for(const [cx,cy] of o.approaches)approached.push({cx,cy,rx:r,ry:r});
        }
      }
    }
    boxes.push(...approached);
    if(!print&&live()&&active()&&mode!=="pan"){
      if(builder)return buildBarriers(boxes,scale());
      const currentLine=proposal?.updated||data.draft||moving?.work.find(t=>t.id===selected)||current();
      if(currentLine?.on||data.draft){
        const r=7/scale();
        for(const [cx,cy] of handlesOf(currentLine))boxes.push({cx,cy,rx:r,ry:r});
      }
    }
    return boxes;
  }
  function labels(k){
    const el=$("rtHubs"),simple=compact(k);
    paper.classList.toggle("rt-compact",simple);
    el.hidden=!simple;
    if(!simple){el.replaceChildren();return;}
    const entries=studio.places.items.map((o,i)=>({o,i})).filter(t=>hub(t.o));
    const arranged=placeRoom.arrange(entries,{k,compact:true,smart:studio.places.smart,taken:labelBarriers(tab)});
    const body=arranged.map(m=>placeArt.art(m,m.id)).join("");
    el.innerHTML=body?wrap(body):"";
  }
  function clear(){
    seaGuide.clear();
    screenLines=new Map();frame=null;routeOffset.clear();
    releaseBrush();stopTool();recent=null;routeReview.close();labels(0);
    moving=hover=null;lastScale=0;
    for(const el of [view(),handles(),$("rtStrip")])el.hidden=true;
    view().replaceChildren();handles().replaceChildren();
  }
  function exit(){
    seaGuide.clear();
    releaseBrush();stopTool();recent=null;routeReview.close();labels(0);
    moving=hover=null;handles().hidden=true;handles().replaceChildren();$("rtStrip").hidden=true;
    paint();stage.style.cursor="";
  }
  function enter(){
    if(!model)return;
    picking=false;
    if(!selected&&!data.draft&&routeReview.enabled())selected=data.items.find(r=>r.on&&r.kind!=="sea")?.id||0;
    if(tab!=="political"&&districts.has())show("political");
    else if(!["political","topo","relief"].includes(tab))show("relief");
    refresh();
  }
  function base(key){
    if(!live()||worker||moving||pen)return;
    if(key==="topo"){$("topoMode").value="vector";updateTopoPanel();}
    hover=null;show(key);
  }
  function remember(){
    back.push({items:data.items,selected});if(back.length>36)back.shift();
    ahead=[];
  }
  function history(redo){
    if(!tool&&!armed&&!moving&&!data.draft&&(redo?ahead:back).at(-1)?.portMove)
      return places.undoPort(redo,(redo?ahead:back).at(-1).portMove);
    if(check){
      if((redo?ahead:back).at(-1)?.portMove)return hint("请先退出路网检查，再撤销港口移动。");
      if(proposal)return cancel();
      const from=redo?ahead:back,to=redo?back:ahead;
      if(!from.length)return;
      to.push({items:data.items,selected});
      const prev=from.pop();data.items=prev.items;selected=prev.selected;recent=null;
      scanNetwork();queueSave();return;
    }
    if(armed||(tool&&tool!=="box")||box||moving){cancel();return;}
    if(tool){stopTool();node=-1;refresh();}
    if(data.draft){if(!redo)removeLast();return;}
    const from=redo?ahead:back,to=redo?back:ahead;
    if(moving||!from.length)return;
    to.push({items:data.items,selected});
    recent=null;
    const prev=from.pop();data.items=prev.items;selected=prev.selected;node=-1;mode="edit";changed();
  }
  function changed(){
    hover=null;
    if(tab==="political"&&model)districts.reflowCaptions();
    refresh();queueSave();
  }
  function replace(o){data.items=data.items.map(t=>t.id===o.id?o:t);}
  function properties(fields){
    const old=current();if(!old||moving||proposal||pen||Object.keys(fields).every(k=>old[k]===fields[k]))return;
    if(seaGuide.busy())seaGuide.abort();
    if(fields.points||fields.corners||fields.works||fields.smooth!==undefined)recent=null;
    if(tool&&tool!=="box")stopTool();
    const next={...old,...fields};
    if(data.draft)data.draft=next;
    else{remember();replace(next);}
    changed();
  }
  function paint(k=scale()){
    lastScale=k;
    const network=proposal?.items||moving?.work||data.items;
    frame=null;
    let body="";
    if(ready()&&data.visible){
      const visible=!live()?filtered(network,tab==="political"):network;
      const u=unit(k),policy=detail(k),items=display(visible,u).filter(o=>o.on);
      const overlay=trip?tripOverlay(k,false,true):builder?builderOverlay(k,true):"";
      if(items.length||overlay){
        const signs=routeSymbols.layout(items,u,policy);
        rememberFrame(k,network,items,signs);
        body=A.markup(items,u,overlay,null,policy,signs);
      }
    }else{screenLines=new Map();routeOffset.clear();}
    view().hidden=!body;view().innerHTML=body?wrap(body):"";
    if(moving)moving.rendered=null;
  }
  function redraw(k=scale()){
    if(pen)return;
    const el=handles();el.hidden=!live()||!active()||mode==="pan";
    if(el.hidden){el.replaceChildren();return;}
    const o=proposal?.updated||data.draft||moving?.work.find(t=>t.id===selected)||current();
    if(builder){el.innerHTML=wrap(builderOverlay(k));return;}
    if(!trip&&!check&&(!o||!o.on)){el.replaceChildren();return;}
    const ring=(q,r,fill,stroke,pen)=>'<circle cx="'+q[0]+'" cy="'+q[1]+'" r="'+r/k+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+pen/k+'"/>';
    if(trip){el.innerHTML=wrap(tripOverlay(k));return;}
    if(check){const d=netOverlay(k,ring);el.innerHTML=d?wrap(d):"";return;}
    if(plan){el.innerHTML=wrap(planningOverlay(k,ring));return;}
    if(proposal?.structures){el.replaceChildren();return;}
    if(marking()){
      const body=sectionOverlay(o,k,ring);
      el.innerHTML=body?wrap(body):"";return;
    }
    let body=tool?drawTool(o,k,ring):"";
    if(data.draft){
      body=A.draw(o,unit(k));
      if(hover&&o.points.length){
        const blocked=hover.invalid||hover.blocked;
        const path=blocked?"M"+o.points.at(-1).join(" ")+"L"+hover.pt.join(" "):A.preview(o,hover.pt);
        body+='<path d="'+path+'" fill="none" stroke="'+(blocked?"#bb5727":"#115e63")+'" stroke-width="'+2/k+'" stroke-dasharray="'+6/k+' '+4/k+'"/>';
      }
    }
    for(let i=0;i<o.points.length;i++){
      const on=multi.size?multi.has(i):i===node;
      const end=tool==="extend"&&!proposal&&(i===0||i===o.points.length-1);
      if(end)body+=ring(o.points[i],10,"#fffdf4","#0b7a75",2);
      body+=ring(handlesOf(o)[i],end?6:on?5.6:4,end?"#0b7a75":on?"#ffce69":o.smooth&&o.corners.includes(i)?"#e5ab67":"#fffef7","#125857",1.8);
    }
    if(hover?.label)body+=ring(hover.pt,8.5,"none","#087a6f",2.1);
    if(seaGuide.enabled())return seaGuide.render(el,body,o,k,hover,!!data.draft||!!moving);
    el.innerHTML=body?wrap(body):"";
  }
  function rescale(k){
    routeReview.rescale(k);
    if(pen&&Math.abs(k-pen.k)>.001){releaseBrush();if(live())panel();}
    if(!ready()||!(k>0))return;
    if(!has()&&!builder){
      if(live()&&Math.abs(k-lastScale)>.000001)labels(k);
      lastScale=k;return;
    }
    if(Math.abs(k-lastScale)>.000001){paint(k);if(live())labels(k);redraw(k);}
  }
  function refresh(){
    if(!ready()){clear();return;}
    if(check||trip||builder){
      if(!live()||(check||trip||builder).items!==data.items||!data.visible||builder&&!buildValid(builder))stopTool();
    }else if(tool&&(!editable()||plan&&!planValid(plan)))stopTool();
    paint();redraw();
    if(live()){panel();labels(scale());if($("rtHubs").hidden)placeSheet.refresh();}
  }
  function metrics(){
    const o=proposal?.updated||data.draft||moving?.work.find(t=>t.id===selected)||current();
    if(!o)return;
    $("rtLength").textContent=A.distance(A.km(o));
    $("rtNodes").textContent=o.points.length+" 个";
    $("rtStatus").textContent=hover?.label?"吸附 · "+hover.label:
      A.kinds[o.kind][0]+" · "+o.points.length+" 点 · "+A.distance(A.km(o));
    if(seaGuide.enabled())seaGuide.status();
  }
  function directory(){
    const list=$("rtList"),q=$("rtQuery").value.trim().toLowerCase();list.replaceChildren();
    $("rtTotal").textContent=data.items.length+" 条";
    for(const o of data.items){
      if(q&&!(o.name+" "+o.ref+" "+F.gradeName(o)+" "+A.kinds[o.kind][0]).toLowerCase().includes(q))continue;
      const row=document.createElement("div"),b=document.createElement("button"),check=document.createElement("input");
      row.className="rtRow";check.type="checkbox";check.checked=o.on;
      check.setAttribute("aria-label","显示 "+o.name);
      check.onchange=()=>{stopTool();remember();replace({...o,on:check.checked});changed();};
      b.dataset.routeId=o.id;b.setAttribute("aria-pressed",!data.draft&&selected===o.id);
      b.title=[o.name,o.ref,F.gradeName(o)].filter(Boolean).join(" · ");
      b.innerHTML='<i class="rt-'+o.kind+'" style="--rt:'+o.color+'"></i>'+(o.ref?'<b class="rtCode">'+placeArt.esc(o.ref)+'</b>':'')+'<span>'+placeArt.esc(o.name)+'</span><small>'+A.distance(A.km(o))+'</small>';
      b.onclick=()=>choose(o.id);row.append(b,check);list.append(row);
    }
    if(!list.childElementCount){
      const msg=document.createElement("p");msg.textContent=q?"没有匹配的线路。":"选公路、铁路或航线，逐点绘制或按 B 拖画。";list.append(msg);
    }
  }
  function panel(){
    $("rtDone").textContent="完成";
    const draft=!!data.draft,o=current(),isDrawing=draft&&mode==="draw",empty=draft&&!o.points.length;
    for(const b of document.querySelectorAll("[data-route-base]"))b.setAttribute("aria-pressed",b.dataset.routeBase===tab);
    if(tool)$("rtSeaAssist").hidden=true;
    if(builder)return builderPanel();
    $("rbOpen").disabled=!!tool||draft||!data.visible||dirtyMap;
    if(trip)return tripPanel();
    if(check)return networkPanel();
    $("rqOpen").disabled=!!tool||draft||!data.visible||!data.items.some(line=>line.on);
    $("rnOpen").disabled=!!tool||draft||!data.visible||!data.items.some(line=>line.on&&line.kind!=="sea");
    $("rtPorts").hidden=draft||!!tool;
    for(const b of $("rtKinds").children)b.setAttribute("aria-pressed",isDrawing&&b.dataset.routeKind===o.kind);
    $("rtFormat").textContent=tab==="political"&&paper.classList.contains("da-vector")?(paper.classList.contains("da-shade")?"SVG + 晕渲":"SVG 底图"):tab==="topo"&&!svgBox.hidden?"SVG 底图":"栅格底图";
    $("rtEdit").setAttribute("aria-pressed",mode==="edit");$("rtPan").setAttribute("aria-pressed",mode==="pan");
    $("rtEdit").textContent=draft?"继续绘制":"选择";
    $("rtUndo").disabled=draft?empty:!back.length;$("rtRedo").disabled=draft||!ahead.length;
    $("rtHint").textContent=mode==="pan"?"拖动平移，滚轮缩放。点击选择或继续绘制返回。":
      isDrawing?"单击落点，三点起自动平滑，双击或回车完成。右键退一点，空格拖动平移。按住 Alt 暂停吸附。":
      "点击线路后拖动节点，双击弯道或直道加点。重合节点一起移动，按住 Alt 可单独移动并暂停吸附。";
    $("rtVisible").checked=data.visible;$("rtSnap").checked=data.snap;$("rtSeparate").checked=data.separate;$("rtHierarchy").checked=data.hierarchy;
    $("rtStations").checked=data.stations;$("rtRoadEnds").checked=data.roadEnds;
    $("rtRoundRail").hidden=o?.kind!=="rail"||draft;
    $("rtEaseAll").disabled=!!tool||!!moving||dirtyMap||!data.visible||armed;
    $("rtEase").disabled=$("rtEaseAll").disabled||!o?.on||!o?.smooth||o.points.length<3;
    $("rtDraftBox").hidden=$("rtStrip").hidden=!draft||armed;
    $("rtBack").disabled=$("rtStep").disabled=empty;
    $("rtFinish").disabled=$("rtDone").disabled=!draft||o.points.length<2;
    $("rtAssistBar").hidden=o?.kind==="sea"||!o;
    $("rtFinishWorkRow").hidden=!draft||$("rtPlanAuto").checked;
    $("rtFinishWorks").disabled=dirtyMap;
    $("rtPlanOpen").disabled=!editable()||dirtyMap||mode!=="edit";
    $("rtProps").hidden=!o;$("rtOps").hidden=draft;
    $("rtExample").hidden=has()||!isSampleMap(label)||w!==1514||h!==744;
    if(o){
      stylePanel(proposal?.updated||o);
      $("rtTitle").textContent=draft?"正在绘制":"当前线路";
      $("rtName").value=o.name;$("rtColor").value=o.color;$("rtType").value=o.kind;
      $("rtLabel").checked=o.label;$("rtWidth").value=o.width;$("rtWidthRead").value=o.width.toFixed(1);
      $("rtSmooth").setAttribute("aria-pressed",o.smooth);
      $("rtStraight").setAttribute("aria-pressed",!o.smooth);
      $("rtCorner").disabled=draft||!o.smooth||node<=0||node>=o.points.length-1;
      $("rtCorner").textContent=o.corners.includes(node)?"恢复圆滑":"设为折角";
      $("rtNodeRemove").disabled=draft||node<0||o.points.length<3;
      metrics();
    }
    brushPanel();
    seaGuide.panel();
    if(armed)routeReview.ink(o);else routeReview.sync(draft?null:proposal?.updated||o,proposal?.items||data.items,data.visible);
    for(const id of ["rtName","rtGrade","rtRef","rtBadge","rtBadgePos","rtColor","rtWidth","rtLabel","rtType","rtSmooth","rtStraight","rtRemove"])$(id).disabled=!!proposal;
    stage.style.cursor=mode==="draw"?"crosshair":mode==="pan"?"grab":"default";
    toolPanel(o);directory();
  }
  function busyDraft(){if(data.draft?.points.length){hint("请先完成或取消当前线路。");return true;}return false;}
  function choose(id){
    if(pen||box||moving||busyDraft())return;
    stopTool();armed=false;
    data.draft=null;selected=id;node=-1;mode="edit";hover=null;
    if(!data.visible||!current().on)hint("线路处于隐藏状态，勾选显示后可拖动节点。");
    refresh();
  }
  function begin(kind,brush=armed){
    if(!editing()||moving||pen||box)return;
    seaGuide.abort();
    if(tool){stopTool();refresh();}
    if(data.draft){
      if(brush&&data.draft.points.length)return;
      armed=brush;mode="draw";hover=null;setKind(kind);refresh();return;
    }
    if(data.items.length>=A.max||count()>=A.total-1)return hint("线路或节点已达上限。");
    let id=1;while(data.items.some(o=>o.id===id))id++;
    armed=brush;recent=null;
    data.draft=A.fresh(kind,id);data.visible=true;mode="draw";node=-1;
    $("panelScroll").scrollTop=0;changed();
  }
  function setKind(kind){
    const t=current();if(!t||kind===t.kind)return;
    const f=A.fresh(kind,t.id),old=A.fresh(t.kind,t.id);
    const change=()=>properties({kind,grade:kind,width:f.width,color:f.color,name:t.name===old.name?f.name:t.name,
      works:kind==="sea"?[]:t.works});
    if(kind==="sea"&&t.works.length){
      $("rtType").value=t.kind;
      ask("改为航线会清除本线的桥梁和隧道标记。继续转换？",change);
    }else change();
  }
  function add(pt){
    const d=data.draft;if(!d)return;
    if(d.points.length>=A.nodes||count()>=A.total)return hint("当前线路或工程节点已达上限。");
    if(d.points.length&&A.same(pt,d.points.at(-1)))return;
    d.points.push(pt);node=d.points.length-1;hover=null;
    redraw();metrics();queueSave();
    $("rtBack").disabled=$("rtStep").disabled=false;
    $("rtFinish").disabled=$("rtDone").disabled=d.points.length<2;$("rtUndo").disabled=false;
  }
  function finish(){
    if(!data.draft||moving)return;
    if(seaGuide.busy()){seaGuide.finishLine();return;}
    if(data.draft.points.length<2)return hint("至少需要两个不同的节点。");
    if(data.draft.kind==="sea"&&!seaGuide.finishLine())return;
    const compare=$("rtPlanAuto").checked&&data.draft.kind!=="sea"&&!dirtyMap,keepClicks=!armed;
    armed=false;
    const auto=!compare&&$("rtFinishWorks").checked&&data.draft.kind!=="sea"&&!dirtyMap;
    const o=auto?markDrawn(data.draft):data.draft;
    if(recent)recent.auto=auto;
    remember();data.items=[...data.items,o];data.draft=null;
    selected=o.id;mode="edit";node=-1;changed();
    if(compare)startPlanning(keepClicks);
    else hint("已添加「"+o.name+"」 · "+A.distance(A.km(o)),1700);
  }
  function cancel(){
    seaGuide.abort();
    if(check&&proposal){proposal=null;refresh();return;}
    if(tool){moving=null;stopTool();mode="edit";node=-1;hover=null;refresh();return;}
    if(armed){releaseBrush();armed=false;data.draft=null;mode="edit";node=-1;hover=null;refresh();return;}
    if(moving){moving=null;hover=null;refresh();return;}
    data.draft=null;selected=0;mode="edit";node=-1;changed();
  }
  function removeLast(){
    const d=data.draft;if(!d||armed)return;
    if(d.kind==="sea"&&seaGuide.undo())return;
    d.points.pop();node=d.points.length-1;changed();
  }
  function dropNode(){
    const o=current(),set=picked();
    if(!o||data.draft||!set.size||moving||box||proposal||pen)return;
    if(o.points.length-set.size<2)return hint("线路至少保留两个节点。");
    const next=S.remove(o,set);
    if(!S.valid(next))return hint("移除后会产生重复节点，请先移动相邻节点。");
    remember();replace(next);stopTool();node=-1;changed();
  }
  function locate(){
    const o=current();if(!o?.points.length)return;
    const xx=o.points.map(q=>q[0]),yy=o.points.map(q=>q[1]),x0=Math.min(...xx),x1=Math.max(...xx),y0=Math.min(...yy),y1=Math.max(...yy);
    const k=Math.min((stage.clientWidth-26)/w,(stage.clientHeight-26)/h);
    zoom=clamp(.7*Math.min(stage.clientWidth/(x1-x0+1),stage.clientHeight/(y1-y0+1))/k,1,48);
    left=(w-x1-x0)*k*zoom/2;topY=(h-y1-y0)*k*zoom/2;applyZoom();
  }
  function snap(p,free){
    if(seaGuide.enabled()&&(data.draft||moving))return seaGuide.suggest(p,free);
    let pt=A.point(p.x,p.y),label="",best=10*p.k;
    if(data.snap&&!free){
      // Never snap a node onto its immediate neighbours. That would
      // collapse a span, including on any linked route at this junction.
      if(moving&&!moving.blocked){
        const blocked=new Set([moving.origin.join(",")]);
        for(const {points} of data.items)for(let i=0;i<points.length;i++){
          if(!A.same(points[i],moving.origin))continue;
          if(i)blocked.add(points[i-1].join(","));
          if(i+1<points.length)blocked.add(points[i+1].join(","));
        }
        moving.blocked=blocked;
      }
      const test=(q,name,displayPoint=q)=>{
        const d=snapCoord(displayPoint,p);
        if(d<best&&!moving?.blocked.has(q.join(","))){pt=q;label=name;best=d;}
      };
      for(const o of studio.places.items){
        if(hub(o))test(A.point(o.x,o.y),o.name);
      }
      if(data.visible)for(const o of data.items)if(o.on){
        const nodes=handlesOf(o);
        o.points.forEach((q,i)=>test(q,o.name,nodes[i]));
      }
    }
    return {pt,label};
  }
  function find(p){
    if(!data.visible)return;
    let best=Infinity,hit;const u=unit(scale());
    for(let i=data.items.length-1;i>=0;i--){
      const o=data.items[i];if(!o.on)continue;
      const limit=7*p.k+o.width*u/2;
      const near=routeOffset.project(shown(o),p,Math.min(limit,best));
      if(near&&near.d<limit&&near.d<best){
        hit={o,j:Math.max(1,Math.ceil(near.pos)),pt:near.pt};best=near.d;
      }
    }
    return hit;
  }
  function down(e){
    if(editing()&&(tool||data.draft)&&e.button===2){e.stopImmediatePropagation();return;}
    if(pen||box||section?.id!=null){e.stopImmediatePropagation();return;}
    if(!editing()||spaceHeld||mode==="pan"||moving||e.button!==0||e.target.closest("button,#legend,#busy"))return;
    const p=markMouse(e);if(!p.inMap)return;
    if(document.activeElement?.closest("#routes"))document.activeElement.blur();
    // Let the ordinary stage drag handle panning. A stationary pointer-up
    // is a query pick, so touch users can pan even while choosing a stop.
    if(builder)return builderDown(e,p);
    if(trip){trip.press={id:e.pointerId,x:e.clientX,y:e.clientY,p};return;}
    if(check){e.preventDefault();e.stopImmediatePropagation();hitNetwork(p);return;}
    if(data.draft){
      e.preventDefault();e.stopImmediatePropagation();
      if(seaGuide.busy())return;
      if(armed)startInk(e,p);
      else{
        const hit=snap(p,e.altKey);
        if(seaGuide.enabled())seaGuide.addHit(hit);else add(hit.pt);
      }
      return;
    }
    const o=current();
    if(data.visible&&o?.on){
      const at=nearest(o,p,isInk()?14:9);
      if(tool||e.shiftKey){
        e.preventDefault();e.stopImmediatePropagation();
        if(toolDown(e,p,o,at))return;
      }
      if(at!==-1){
        e.preventDefault();e.stopImmediatePropagation();node=at;
        moving={id:e.pointerId,origin:o.points[at],start:p,independent:e.altKey,work:data.items,group:multi.size?new Set(multi):null};
        stage.setPointerCapture(e.pointerId);redraw();$("rtNodeRemove").disabled=o.points.length<=2;return;
      }
    }
    const hit=find(p);if(!hit)return;
    e.preventDefault();e.stopImmediatePropagation();choose(hit.o.id);
  }
  // While dragging, patch only the changed alignments. Label and parallel
  // line layout runs on release. The saved geometry remains untouched.
  function paintMove(){
    if(!moving.rendered){
      moving.parts=new Map([...view().querySelectorAll("[data-route]")].map(el=>[+el.dataset.route,el]));
      moving.rendered=data.items;
    }
    const k=scale(),u=unit(k),policy=detail(k);
    for(let i=0;i<moving.work.length;i++){
      const line=moving.work[i];
      if(!line.on||line===moving.rendered[i])continue;
      const el=moving.parts.get(line.id);
      if(!el?.isConnected){paint(k);return;}
      const before=el.previousElementSibling,parent=el.parentNode;
      el.outerHTML=A.draw(line===data.items[i]?shown(line):line,u,policy);
      moving.parts.set(line.id,before?before.nextElementSibling:parent.firstElementChild);
    }
    moving.rendered=moving.work;
  }
  function move(e){
    if(builder)return builderMove(e);
    if(pen){e.stopImmediatePropagation();recordInk(e);return;}
    if(box){e.stopImmediatePropagation();if(e.pointerId===box.id)markBox(markMouse(e));return;}
    if(!editing()||spaceHeld||mode==="pan"||drag)return;
    const p=markMouse(e);
    if(marking()&&section){sectionMove(e,p);return;}
    if(moving&&moving.id===e.pointerId){
      e.stopImmediatePropagation();
      if(!moving.changed&&Math.hypot(p.x-moving.start.x,p.y-moving.start.y)<1.8*p.k)return;
      const detach=e.altKey||moving.independent;
      if(moving.group)moveGroup(p,detach);
      else{
        hover=snap(p,detach);
        const q=hover.pt;
        moving.changed=!A.same(moving.origin,q);
        moving.work=data.items.map(o=>{
          if(detach&&o.id!==selected)return o;
          const changes=new Map();
          o.points.forEach((pt,i)=>{if(detach?i===node:A.same(pt,moving.origin))changes.set(i,q);});
          return changes.size?S.move(o,changes):o;
        });
      }
      routeReview.pause();paintMove();redraw();metrics();return;
    }
    if(data.draft){
      if(seaGuide.busy())return;
      hover=p.inMap?snap(p,e.altKey):null;
      redraw();metrics();
    }
  }
  function up(e){
    if(builder)return builderUp(e);
    if(trip?.press?.id===e.pointerId){
      const press=trip.press;trip.press=null;
      if(e.type==="pointerup"&&Math.hypot(e.clientX-press.x,e.clientY-press.y)<4)mapTrip(press.p);
      return;
    }
    if(pen){stopInk(e);return;}
    if(box)return endBox(e);
    if(section?.id!=null)return sectionUp(e);
    if(!moving||moving.id!==e.pointerId)return;
    const old=moving;moving=null;hover=null;
    if(e.type==="pointerup"&&old.changed){
      if(old.work.some(t=>t.points.some((pt,i)=>i&&A.same(pt,t.points[i-1])))){
        hint("相邻节点不能重合，已还原本次拖动。");refresh();return;
      }
      if(seaGuide.enabled()){
        for(let i=0;i<old.work.length;i++){
          const route=old.work[i];
          if(route===data.items[i]||route.kind!=="sea")continue;
          const checked=seaGuide.safe(route);
          if(!checked){refresh();return hint("拖动后航线会穿过陆地，已还原。请先在水面添加途经点。");}
          old.work[i]=checked;
        }
      }
      remember();data.items=old.work;changed();
    }else refresh();
  }
  function twice(e){
    if(!editing()||spaceHeld||mode==="pan"||moving)return;
    const p=markMouse(e);if(!p.inMap)return;
    e.preventDefault();e.stopImmediatePropagation();
    if(builder)return builderInsert(p);
    if(armed||tool)return;
    if(data.draft)return finish();
    const hit=find(p);if(!hit)return;
    if(hit.o.points.length>=A.nodes||count()>=A.total)return hint("节点已达上限。");
    if(handlesOf(hit.o).some(q=>snapCoord(q,p)<4*p.k)||hit.o.points.some(q=>A.same(q,hit.pt)))return;
    remember();replace(S.insert(hit.o,hit.j,hit.pt));selected=hit.o.id;node=hit.j;changed();
  }
  function keys(e){
    if(e.target.closest("#downloads")&&(!$("menu").hidden||e.code==="Space"))return;
    if(!editing()||e.isComposing||e.target.matches("input,select,textarea,[contenteditable=true]")||document.querySelector("dialog[open]"))return;
    const k=e.key.toLowerCase(),mod=e.metaKey||e.ctrlKey;
    if(pen){
      e.preventDefault();e.stopImmediatePropagation();
      if(k==="escape"||mod&&k==="z")cancel();
      return;
    }
    if((plan||check||trip||builder)&&e.target.closest("#rtPlan button,#rnDesk button,#rqDesk button,#rqDesk summary,#rbDesk button,#rbDesk summary,#rtStrip button")&&(e.key==="Enter"||e.code==="Space")&&e.target.matches(":focus-visible"))return;
    if(e.code==="Space"){e.preventDefault();spaceHeld=true;return;}
    if((plan||check||trip||builder)&&k==="enter"&&!mod){
      e.preventDefault();e.stopImmediatePropagation();
      if(!e.repeat&&proposal)confirmTool();
      return;
    }
    if((plan||check||trip||builder)&&["b","h","v","1","2","3","delete","backspace"].includes(k)&&!mod){
      e.preventDefault();e.stopImmediatePropagation();return;
    }
    if(tool&&k==="enter"&&!proposal)return;
    if((moving||box||section?.id!=null)&&k!=="escape")return;
    const action=mod?{z:()=>history(e.shiftKey),y:()=>history(true),s:()=>exportProject()}:
      {b:()=>brushSwitch(true),"1":()=>begin("road"),"2":()=>begin("rail"),"3":()=>begin("sea"),v:()=>$("rtEdit").click(),h:()=>$("rtPan").click(),
       enter:()=>{if(proposal)confirmTool();else if(!armed)finish();},escape:cancel,backspace:data.draft?removeLast:dropNode,delete:data.draft?removeLast:dropNode};
    if(e.altKey||!Object.hasOwn(action,k))return;
    e.preventDefault();e.stopImmediatePropagation();if(!e.repeat)action[k]();
  }
  function example(){
    if(has()||!isSampleMap(label)||w!==1514||h!==744)return;
    const list=[
      ["road","西岬沿海公路",[[220,550],[265,523],[303,498],[330,435],[322,400],[349,367],[362,316],[403,301],[416,252],[480,234],[532,250],[590,222],[663,254],[697,211],[741,194]]],
      ["rail","岬港铁路",[[741,194],[787,171],[838,177],[875,145],[912,158],[968,147],[993,177],[991,236],[975,277],[969,306],[986,348]]],
      ["sea","青屿航线",[[986,348],[999,368],[1032,386],[1082,394],[1110,407],[1129,418]]],
      ["road","南岭公路",[[416,252],[432,285],[439,321],[442,354],[447,386],[472,419],[536,434],[586,435],[625,477],[696,500],[741,553]]]
    ];
    const codes=[["express","G12"],["fast","R7"],["sea","F3"],["trunk","S6"]];
    remember();data.items=list.map(([kind,name,points],i)=>{
      const [grade,ref]=codes[i],[,color,width]=F.grades[kind][grade];
      const works=i===0?[{kind:"tunnel",from:3.52,to:3.68},{kind:"bridge",from:9.66,to:9.74}]:
        i===1?[{kind:"bridge",from:6.68,to:6.74}]:[];
      return {...A.fresh(kind,i+1),name,points,grade,color,width,ref,works};
    });data.visible=true;mode="edit";selected=1;
    exampleLines=data.items;
    changed();hint("已添加四条示例线路，按 Ctrl+Z 整批撤销。");
  }
  function workAnchors(lines){
    const sites=studio.places.items.filter(o=>placeRoom.city(o)||(o.kind==="port"||o.symbol==="port")).map(o=>A.point(o.x,o.y));
    return Auto.anchors(lines,sites);
  }
  function markDrawn(o){
    const ctx={field:{W:w,H:h,land:mask,meters:model.meters},step:kmStep(),rivers:routeSurvey.riverIndex(model.rivers,w,h,true)};
    const lines=data.items.filter(line=>line.id!==o.id);
    return Auto.plan(o,ctx,workAnchors([...lines,o])).line;
  }
  function detectWorks(all){
    if(!editing()||!editable()||dirtyMap||tool||moving||pen||current().kind==="sea")return;
    const field={W:w,H:h,land:mask,meters:model.meters};
    const ctx={field,step:kmStep(),rivers:routeSurvey.riverIndex(model.rivers,w,h,true)};
    const fixed=workAnchors(data.items),modeKey=$("rtWorkMode").value,counts=Auto.totals();
    const items=data.items.map(o=>{
      if(!o.on||o.kind==="sea"||!all&&o!==current())return o;
      const row=$("rtRenew").checked?Auto.renew(o,ctx,fixed,modeKey):Auto.plan(o,ctx,fixed,modeKey);
      Auto.accumulate(counts,row);
      return row.line;
    });
    const warning=Auto.warning(counts);
    if(!counts.changed)return hint([$("rtRenew").checked?"自动标记没有变化。":"没有可补标的桥隧。",warning].filter(Boolean).join(" "),3200);
    const info=[counts.changed+" 条线路",Auto.describe(counts),counts.removed?"移除旧标记 "+counts.removed:"",warning].filter(Boolean).join(" · ");
    tool="autoWorks";node=-1;hover=null;
    proposal={structures:true,updated:items[data.items.indexOf(current())],items,info,base:data.items,meters:field.meters,step:ctx.step,land:mask,rivers:model.rivers};
    refresh();$("rtChange").scrollIntoView({block:"nearest"});
  }
  function easeRail(all){
    if(!editing()||pen||moving||tool||dirtyMap||data.draft||!data.visible||current()?.kind!=="rail")return;
    const {updated,count}=railCurves.retrofit(data.items,all?null:current());
    if(!count)return hint("未找到可安全舒缓的弯道。折线、手动折角和既有环线保留原样。");
    remember();data.items=updated;recent=null;node=-1;changed();
    hint("已舒缓 "+count+" 条铁路的弯道。按 Ctrl+Z 撤销。");
  }
  function init(){
    $("rtPorts").onclick=()=>{if(editing()&&!tool&&!data.draft)places.openPort();};
    seaGuide.bind();
    bindStyle();bindPlanning();bindNetwork();bindTrip();bindBuilder();routeReview.init(refresh,choose,locate);
    for(const b of document.querySelectorAll("[data-route-base]"))b.onclick=()=>base(b.dataset.routeBase);
    for(const b of $("rtKinds").children)b.onclick=()=>begin(b.dataset.routeKind);
    $("rtBrush").onclick=()=>brushSwitch(true);
    $("rtPoint").onclick=()=>brushSwitch(false);
    $("rtCancelInk").onclick=cancel;
    for(const b of $("rtDensity").children)b.onclick=()=>changeDensity(b.dataset.density);
    $("rtPan").onclick=()=>{stopTool();mode="pan";hover=null;refresh();};
    $("rtEdit").onclick=()=>{if(tool||armed&&mode!=="pan")return cancel();mode=data.draft?"draw":"edit";refresh();};
    $("rtUndo").onclick=()=>history(false);$("rtRedo").onclick=()=>history(true);
    $("rtStep").onclick=$("rtBack").onclick=removeLast;
    $("rtDone").onclick=()=>tool?confirmTool():finish();
    $("rtFinish").onclick=finish;
    $("rtDiscard").onclick=cancel;$("rtApply").onclick=confirmTool;
    $("rtJoinChoice").onchange=e=>{const value=e.target.value;e.target.blur();previewJoin(value);};
    $("rtPlanAuto").onchange=()=>{$("rtFinishWorkRow").hidden=!data.draft||$("rtPlanAuto").checked;};
    $("rtDetect").onclick=()=>detectWorks(false);
    $("rtDetectAll").onclick=()=>detectWorks(true);
    for(const b of $("rtActions").children)b.onclick=()=>toolMode(b.dataset.segment);
    $("rtClose").onclick=$("rtCancel").onclick=cancel;
    $("rtVisible").onchange=e=>{data.visible=e.target.checked;changed();};
    $("rtCompact").onchange=()=>{paint();labels(scale());if($("rtHubs").hidden)placeSheet.refresh();};
    $("rtStations").onchange=e=>{data.stations=e.target.checked;changed();};
    $("rtRoadEnds").onchange=e=>{data.roadEnds=e.target.checked;changed();};
    $("rtEase").onclick=()=>easeRail(false);
    $("rtEaseAll").onclick=()=>easeRail(true);
    $("rtHierarchy").onchange=e=>{data.hierarchy=e.target.checked;refresh();queueSave();};
    $("rtSeparate").onchange=e=>{data.separate=e.target.checked;refresh();queueSave();};
    $("rtSnap").onchange=e=>{data.snap=e.target.checked;hover=null;redraw();metrics();queueSave();};
    $("rtName").onchange=e=>{properties({name:e.target.value.trim().slice(0,52)||current()?.name});e.target.value=current()?.name||"";};
    $("rtName").onkeydown=e=>{if(e.key==="Enter"&&!e.isComposing){e.preventDefault();e.target.blur();}};
    $("rtColor").onchange=e=>properties({color:e.target.value});
    $("rtSmooth").onclick=()=>properties({smooth:true});
    $("rtStraight").onclick=()=>properties({smooth:false});
    $("rtCorner").onclick=()=>{
      const o=current();
      if(!o||!o.smooth||data.draft||proposal||moving||pen)return;
      const set=[...picked()].filter(i=>i>0&&i<o.points.length-1);
      if(!set.length)return;
      remember();recent=null;replace(S.corner(o,set,!set.every(i=>o.corners.includes(i))));changed();
    };
    $("rtLabel").onchange=e=>properties({label:e.target.checked});
    $("rtType").onchange=e=>setKind(e.target.value);
    $("rtWidth").oninput=e=>{$("rtWidthRead").value=(+e.target.value).toFixed(1);};
    $("rtWidth").onchange=e=>properties({width:+e.target.value});
    $("rtQuery").oninput=directory;
    $("rtFocus").onclick=locate;
    $("rtNodeRemove").onclick=dropNode;
    $("rtRemove").onclick=()=>{
      const o=current();if(!o||data.draft)return;
      ask("删除「"+o.name+"」？相邻线路将保留。",()=>{
        stopTool();remember();data.items=data.items.filter(t=>t.id!==o.id);selected=0;node=-1;changed();
      });
    };
    $("rtExample").onclick=example;
    stage.addEventListener("wheel",e=>{if(pen||box||moving||section?.id!=null){e.preventDefault();e.stopImmediatePropagation();}},{capture:true,passive:false});
    window.addEventListener("blur",()=>{if(section?.id!=null){section=null;if(live())refresh();}if(pen||box||moving){if(box)multi=box.before;box=moving=null;releaseBrush();if(live())refresh();}});
    stage.addEventListener("pointerdown",down,true);
    stage.addEventListener("pointermove",move,true);
    for(const key of ["pointerup","pointercancel","lostpointercapture"])stage.addEventListener(key,up,true);
    stage.addEventListener("dblclick",twice,true);
    stage.addEventListener("contextmenu",e=>{if(editing()&&(tool||data.draft)){e.preventDefault();if(armed||tool)cancel();else removeLast();}});
    stage.addEventListener("pointerleave",()=>{if(live()&&!moving&&hover){hover=null;redraw();metrics();}});
    document.addEventListener("keydown",keys,true);
  }
  const pending=()=>!!(plan||builder?.job||builder?.edges?.length||proposal||pen||moving?.changed||section);
  const pinsDrawn=key=>frame?.tab===tab&&frame?.pins===key&&frame.network===(proposal?.items||moving?.work||data.items);
  return {portChange,portCommit,portHistory,fromPort,pinsDrawn,heavy:()=>data.visible&&(data.items.length>=36||count()>1200||builder?.edges?.length>=36),setDisplay:flags=>Object.assign(data,flags),init,reset,clear,enter,exit,base,refresh,rescale,paint,settings,has,svg,markup,shown,labelBarriers,markerBoxes,pending,hasTrip,tripSVG,tripCSV,selectedId:()=>selected};
})();

