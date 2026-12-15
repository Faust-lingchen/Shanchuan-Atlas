  // Temporary pins, terrain samples and candidate splines only live here.
  const G=roadGrowth;
  let builder=null;
  function buildValid(s){
    return builder===s&&s.items===data.items&&live()&&!dirtyMap&&mask===s.field.land&&
      model.meters===s.field.meters&&kmStep()===s.step;
  }
  function closeBuilder(){
    const s=builder;builder=null;s.job?.terminate();
    if(s.drag&&stage.hasPointerCapture(s.drag.id))stage.releasePointerCapture(s.drag.id);
    $("routes").classList.remove("rtBuilding");$("rbDesk").hidden=true;
    $("panelScroll").scrollTop=0;
  }
  function openBuilder(){
    if(!editing()||tool||pen||moving||data.draft||dirtyMap||!data.visible)return;
    mode="edit";tool="builder";node=-1;hover=null;routeReview.close();
    builder={multi:true,ring:false,items:data.items,pins:[],serial:1,step:kmStep(),field:{W:w,H:h,land:mask,meters:model.meters}};
    $("routes").classList.add("rtBuilding");$("rbDesk").hidden=false;
    hint("");$("rbBackup").value="0";$("rbAccess").open=false;
    $("rbRadius").value=+Math.max(.01,Math.min(w,h)*.035*builder.step).toPrecision(3);
    $("rbWet").checked=false;$("rbReuse").checked=true;$("rbPlaces").open=false;$("rbSearch").value="";
    $("panelScroll").scrollTop=0;refresh();
  }
  function buildPin(xy,name){
    const s=builder;if(!s||s.edges||s.job)return;
    const i=s.pins.findIndex(v=>A.same(v.xy,xy));
    if(i!==-1)s.pins.splice(i,1);
    else if(s.ring)s.pins=[{xy,name:name||"市中心"}];
    else if(s.pins.length===8)return hint("一次最多连接 8 个地点。可先应用本组，再继续扩建。");
    else s.pins.push({xy,name:name||"地点 "+s.serial++});
    builderPanel();redraw();
  }
  function buildCities(){
    if(!builder||!$("rbPlaces").open)return;
    const box=$("rbCities"),key=$("rbSearch").value.toLowerCase().trim();
    const list=studio.places.items.filter(o=>o.on&&(o.kind==="city"||o.kind==="capital"||o.symbol==="port")&&
      (o.name+" "+(o.alias||"")).toLowerCase().includes(key));
    box.replaceChildren();
    if(!list.length)box.textContent=key?"没有匹配的地点。":"暂无城市或港口，可在地图上选点。";
    for(const o of list.slice(0,100)){
      const xy=A.point(o.x,o.y),b=document.createElement("button");
      b.textContent=(builder.pins.some(v=>A.same(v.xy,xy))?"✓ ":"")+o.name+" · "+xy.map(Math.round).join(", ");
      b.onclick=()=>buildPin(xy,o.name);box.append(b);
    }
    if(list.length>100)box.append("已显示前 100 项，可输入名称查找。");
  }
  const ringRadius=()=>Number($("rbRadius").value)/builder.step;
  function modeBuilder(ring){
    const s=builder;if(!s||s.job||s.edges||ring===s.ring)return;
    hint("");
    s.ring=ring;
    [s.pins,s.stash]=[s.stash||[],s.pins];
    $("rbPlaces").open=false;$("rbAccess").open=false;
    builderPanel();redraw();
  }
  function accessPanel(){
    const s=builder;if(!s||s.job||s.edges||s.ring||$("rbAccess").hidden||!$("rbAccess").open)return;
    const panel=$("rbGates"),roads=s.items.filter(o=>o.on&&o.kind==="road");
    s.wet=$("rbWet").checked;
    panel.replaceChildren();
    for(const [i,p] of s.pins.entries()){
      const hits=roadOptions.gates(s,p,roads),label=document.createElement("label");
      const caption=document.createElement("span");caption.textContent=(i+1)+" "+p.name;
      label.append(caption);
      const input=document.createElement("select");
      input.add(new Option(hits.length?"自动 · "+hits.length+" 处":"无可用路口",""));
      for(const [n,a] of hits.entries()){
        const dx=a.pt[0]-p.xy[0],dy=a.pt[1]-p.xy[1];
        const dir=["东","东南","南","西南","西","西北","北","东北"][(Math.round(Math.atan2(dy,dx)*4/Math.PI)+8)%8];
        input.add(new Option(a.title+(a.d?" · "+dir+" "+A.distance(a.d*s.step):" · 已接入"),String(n)));
      }
      input.disabled=!hits.length||hits[0].d===0;
      input.value=String(p.gate??"");
      input.onchange=()=>{p.gate=input.value===""?null:Number(input.value);redraw();};
      label.append(input);panel.append(label);
    }
  }
  function buildReset(){
    const s=builder;if(!s)return;
    s.job?.terminate();s.job=s.report=s.edges=s.press=s.drag=null;
    $("panelScroll").scrollTop=0;builderPanel();paint();redraw();
  }
  function buildRun(){
    const s=builder;if(!s||!buildValid(s)||s.job||s.edges||s.pins.length<(s.ring?1:2))return;
    hint("");s.reuse=$("rbReuse").checked;s.wet=$("rbWet").checked;
    s.backup=s.ring?0:Number($("rbBackup").value);
    s.radius=s.ring?ringRadius():0;
    const water=s.pins.filter(p=>routeLandCell(p.xy,s.field)<0);
    if((s.ring||!s.wet)&&water.length)return hint(s.ring?"请将环线中心放在陆地上。":water.map(p=>p.name).join("、")+" 位于水面。请移到陆地或开启允许跨水。");
    s.rivers??=routeSurvey.riverIndex(model.rivers,w,h);
    const tasks=G.prepare(s),options=[];
    if(tasks[0]?.error)return hint(tasks[0].error);
    let n=0,job;
    const progress=()=>{
      $("rbMeter").max=tasks.length;$("rbMeter").value=n;
      $("rbProgress").textContent="正在比选走向  "+n+" / "+tasks.length;
    };
    const finish=()=>{
      s.job?.terminate();s.job=null;
      if(s.ring&&!options.length){buildReset();return hint("未找到闭合且不自交的环线，请调整半径、中心或跨水设置。");}
      s.missing=tasks.filter(t=>t.required&&!options.some(e=>e.hit===t.hit)).map(t=>s.pins[t.i].name);
      s.edges=G.select(s,options);s.focus=0;s.failed=tasks.length-options.length;
      s.report=G.report(s);$("panelScroll").scrollTop=0;
      builderPanel();buildFit();
    };
    if(!tasks.length)return finish();
    const fail=()=>{
      if(builder!==s||s.job!==job)return;
      buildReset();hint("计算中断，请减少地点后重试。");
    };
    const receive=r=>{
      if(s.job!==job||builder!==s)return;
      if(!buildValid(s)){stopTool();refresh();return;}
      try{
        const edge=r.results&&G.fit(s,tasks[r.index],r.results);
        if(edge)options.push(edge);
        n++;progress();if(n===tasks.length)finish();
      }catch{fail();}
    };
    try{job=s.job=G.worker(s,tasks,receive,fail);progress();builderPanel();}
    catch{hint("无法启动地形计算，请重新打开浏览器后重试。");}
  }
  function buildUpdate(recount=true){
    if(recount){builder.report=G.report(builder);paint();}
    builderPanel();redraw();
  }
  function buildFit(one=false){
    const s=builder;if(!s)return;
    const points=one?G.active(s.edges[s.focus]).line.points:s.pins.map(p=>p.xy);
    let x0=w,x1=0,y0=h,y1=0;
    const add=([x,y])=>{x0=Math.min(x,x0);y0=Math.min(y,y0);x1=Math.max(x,x1);y1=Math.max(y,y1);};
    points.forEach(add);
    if(s.ring&&!s.edges&&s.pins.length){
      const [x,y]=s.pins[0].xy,r=ringRadius();
      if(r>0&&isFinite(r)){add([x-r,y-r]);add([x+r,y+r]);}
    }
    if(!one&&s.edges){
      for(const edge of s.edges)G.active(edge).line.points.forEach(add);
      s.report.bounds.forEach(add);
    }
    if(x0>x1)return;
    const k=Math.min((stage.clientWidth-26)/w,(stage.clientHeight-26)/h),height=stage.clientHeight;
    zoom=clamp(Math.min(.74*stage.clientWidth/(x1-x0+1),Math.max(.45*height,height-150)/(y1-y0+1))/k,.5,48);
    left=(w-x1-x0)*k*zoom/2;topY=(h-y1-y0)*k*zoom/2;applyZoom();paint();redraw();
  }
  function buildFocus(i){
    builder.focus=i;buildUpdate(false);
    $("rbRows").children[i]?.scrollIntoView({block:"nearest"});
  }
  function builderPanel(){
    const s=builder,{edges,job,pins}=s;
    $("rtStrip").hidden=true;stage.style.cursor=job?"progress":edges?"default":"crosshair";
    $("rbSetup").hidden=!!(edges||job);$("rbBusy").hidden=!job;$("rbResults").hidden=!edges;
    if(job)return;
    if(!edges){
      $("rbSample").hidden=exampleLines!==data.items||!!pins.length;
      $("rbNetwork").setAttribute("aria-pressed",!s.ring);$("rbRing").setAttribute("aria-pressed",s.ring);
      $("rbSample").textContent=s.ring?"示例中心":"示例城镇";
      $("rbTip").textContent=s.ring?"点击地图选中心。虚线标出目标半径，生成时会根据地形微调。":"点图选择 2 至 8 个地点，再点移除。拖动空白处平移。";
      $("rbCircle").hidden=!s.ring;$("rbAltBox").hidden=s.ring;
      $("rbCount").textContent=s.ring?"环线中心":"已选地点 "+pins.length+" / 8";
      $("rbReuseText").textContent=s.ring?"与沿途可见公路建立路口":"优先沿用可见公路";
      $("rbStart").textContent=s.ring?"生成城市环线":"生成候选路网";
      if(s.ring){
        const [x,y]=pins[0]?.xy||[w/2,h/2];
        $("rbRadiusTip").textContent="半径范围 "+A.distance(4*s.step)+" 至 "+A.distance(Math.min(x,w-x,y,h-y)*s.step);
      }
      $("rbStart").disabled=pins.length<(s.ring?1:2);$("rbClear").disabled=!pins.length;
      const hasRoad=data.items.some(o=>o.on&&o.kind==="road");
      $("rbReuse").disabled=!hasRoad;if(!hasRoad)$("rbReuse").checked=false;
      const box=$("rbPins");box.replaceChildren();
      pins.forEach(({xy,name},i)=>{
        const b=document.createElement("button");b.textContent=(i+1)+"  "+name+"  ×";
        b.title="移除 "+name;b.onclick=()=>buildPin(xy,name);box.append(b);
      });
      $("rbAccess").hidden=s.ring||!pins.length||!$("rbReuse").checked;
      accessPanel();buildCities();return;
    }
    const r=s.report,current=edges[s.focus];
    $("rbGroups").textContent=s.ring?"城市环线 · "+current.contacts.length+" 个接入口":pins.length+" 个地点 · "+(r.groups===1?"已全部连通":"分为 "+r.groups+" 组");
    $("rbTotals").classList.toggle("rbLoop",s.ring);
    $("rbTotals").querySelector("span:last-child").textContent=s.ring?"目标半径":"沿用公路";
    $("rbKm").textContent=A.distance(r.km);$("rbOld").textContent=A.distance(s.ring?s.radius*s.step:r.reused);
    $("rbEdit").hidden=$("rbChoice").hidden=$("rbApply").hidden=!current;
    $("rbSelected").textContent="已选路段 "+r.count+" / "+edges.length;
    $("rbAll").disabled=r.count===edges.length;$("rbNone").disabled=$("rbApply").disabled=!r.count;
    $("rbApply").textContent=r.count?"应用已选 "+r.count+" 条公路":"请勾选要应用的路段";
    const notes=[],info=$("rbInfo");info.hidden=true;info.textContent="";
    if(s.missing?.length)notes.push(s.missing.join("、")+" 指定的接入口无法到达，请重新选点。");
    if(s.ring){
      notes.push(current.contacts.length?"蓝绿色圆点为固定路口，应用后请复查其他交点。":"未接入旧路，将生成独立环线。");
    }else if(s.backup){
      const extra=edges.filter(e=>e.backup);
      if(extra.length<s.backup)notes.push("找到 "+extra.length+" 条可减少绕行的备用通道。");
      if(current?.backup){
        const d=roadOptions.detours(s,edges.filter(e=>e!==current&&e.on))[current.i][current.j];
        const direct=G.active(current).stats.km;
        info.hidden=false;info.textContent=isFinite(d)?"原路 "+A.distance(d)+" · "+(d>=direct?"缩短 ":"增加 ")+A.distance(Math.abs(d-direct)):"取消其他路段后，本线承担直接连接。";
      }
    }
    if(r.groups>1)notes.push(r.count<edges.length?"部分地点未连通，可重新勾选路段。":
      "仍有地点未连通。可在中途加点，或检查是否需要跨水。");
    else if(!edges.length)notes.push("这些地点已由现有公路连通，无需新建。");
    if(r.groups>1&&s.failed&&r.count===edges.length)notes.push(s.failed+" 个区间未找到可用走向。");
    if(r.wet)notes.push("已选路段跨水，应用后请检查并标注桥梁。");
    $("rbNotice").textContent=notes.join(" ");
    const rows=$("rbRows"),top=rows.scrollTop;rows.replaceChildren();
    edges.forEach((e,i)=>{
      const row=document.createElement("div"),box=document.createElement("input"),b=document.createElement("button");
      row.className="rbRow";row.classList.toggle("rbActive",i===s.focus);
      box.type="checkbox";box.checked=e.on;box.setAttribute("aria-label","应用 "+e.name);
      box.onchange=()=>{e.on=box.checked;buildUpdate();};
      const span=document.createElement("span");span.textContent=e.name;
      b.title=e.name;b.append(span,A.distance(G.active(e).stats.km));b.onclick=()=>buildFocus(i);
      b.setAttribute("aria-pressed",i===s.focus);row.append(box,b);rows.append(row);
    });
    rows.scrollTop=top;
    if(!current)return;
    const {stats,line,initial}=G.active(current),box=$("rbProfiles");box.replaceChildren();
    for(const [i,v] of current.options.entries()){
      const b=document.createElement("button");b.textContent=P.labels[v.key]+(v.initial?" · 已调":"");
      b.setAttribute("aria-pressed",i===current.choice);
      b.onclick=()=>{current.choice=i;buildUpdate();};box.append(b);
    }
    $("rbReset").disabled=!initial;$("rbGrade").value=current.grade;
    $("rbStats").textContent=[line.points.length+" 节点","爬升 "+Math.round(stats.up)+" m",
      stats.rivers+" 处过河",stats.wet>0?"跨水 "+A.distance(stats.wet):""].filter(Boolean).join(" · ");
  }
  function builderOverlay(k,behind=false){
    const s=builder,esc=placeArt.esc;
    let body="";
    const path=(d,color,width,extra="")=>'<path fill="none" stroke-linejoin="round" stroke-linecap="round" d="'+d+'" stroke="'+color+'" stroke-width="'+width/k+'" '+extra+'/>';
    const circle=([x,y],r,fill,stroke,sw=2)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r/k+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+sw/k+'"/>';
    if(behind){
      for(const d of s.report?.segments||[])body+=path(d,"#fffef7",9)+path(d,"#037d72",6.5);
      return body;
    }
    if(!s.edges&&s.ring&&s.pins[0]){
      const [x,y]=s.pins[0].xy,r=ringRadius();
      if(r>0&&Number.isFinite(r)&&r<Math.max(w,h)*2)body+='<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="#119888" fill-opacity=".08" stroke="#155f62" stroke-width="'+2/k+'" stroke-dasharray="'+7/k+' '+5/k+'"/>';
    }
    if(!s.edges&&!s.ring&&$("rbReuse").checked)for(const pin of s.pins){
      if(pin.gate==null)continue;
      const hit=pin.cache?.gates[pin.gate];if(!hit)continue;
      body+=path("M"+pin.xy.join(" ")+"L"+hit.pt.join(" "),"#1c5871",2,'stroke-dasharray="'+5/k+' '+5/k+'"')+circle(hit.pt,5,"#1c5871","white");
    }
    if(s.report){
      const chosen=s.edges[s.focus];
      for(const e of [...s.edges.filter(e=>e!==chosen),...(chosen?[chosen]:[])]){
        const active=e===chosen,line=active&&s.drag?s.drag.preview:G.active(e).line,d=A.track(line).d;
        const ink=e.on?active?"#b03850":e.backup?"#7350ae":"#da6023":"#647386";
        body+=path(d,"#fffdf6",active?8:6,'opacity=".9"')+path(d,ink,active?4.8:3.7,e.on?"":'stroke-dasharray="'+6/k+' '+5/k+'"');
        if(e.hit)body+=circle(e.hit.pt,5,ink,"white");
        if(active)for(let i=1;i<line.points.length-1;i++)body+=circle(line.points[i],4.3,"#fff",ink,1.8);
        for(const hit of e.contacts||[])body+=circle(hit.pt,5.4,"#037d72","white");
      }
    }
    s.pins.forEach(({xy,name},i)=>{
      const [x,y]=xy;
      body+='<g transform="translate('+x+' '+y+') scale('+1/k+')" font-family="Times New Roman,SimSun,serif" font-weight="bold">'+
        '<circle r="11" fill="#18354c" stroke="#fff" stroke-width="2"/><text y="4.6" font-size="14" text-anchor="middle" fill="#fff">'+(i+1)+'</text>'+
        '<text y="-17" text-anchor="middle" paint-order="stroke" stroke="#fffdf5" stroke-width="4" stroke-linejoin="round" fill="#122d43" font-size="15">'+esc(name.slice(0,14))+'</text></g>';
    });
    return body;
  }
  function builderDown(e,p){
    const s=builder;if(s.job||s.drag)return;
    const edge=s.edges?.[s.focus];
    if(edge){
      const line=G.active(edge).line;
      let d=9*p.k,index=-1;
      for(let i=1;i<line.points.length-1;i++){
        if(edge.contacts?.some(h=>A.same(h.pt,line.points[i])))continue;
        const n=snapCoord(line.points[i],p);if(n<d){d=n;index=i;}
      }
      if(index!==-1){
        e.preventDefault();e.stopImmediatePropagation();stage.setPointerCapture(e.pointerId);
        s.drag={id:e.pointerId,index,line,preview:line,edge,p};return;
      }
    }
    s.press={x:e.clientX,y:e.clientY,id:e.pointerId,p};
  }
  function builderMove(e){
    const drag=builder.drag;if(!drag||drag.id!==e.pointerId)return;
    e.stopImmediatePropagation();
    const {x,y}=markMouse(e),{line,index,p}=drag,[u,v]=line.points[index];
    const pt=A.point(u+x-p.x,v+y-p.y);
    drag.preview=S.move(line,new Map([[index,pt]]));redraw();
  }
  function buildEdit(edge,preview){
    const s=builder,opt=G.active(edge);
    if(edge.ring&&preview){
      preview=roadOptions.smoothLoop(preview);
      if(!roadOptions.validLoop(edge,preview)){redraw();return hint("环线不能自交或穿过中心，已还原。");}
    }
    const stats=preview&&S.valid(preview)&&(s.wet||P.safe(preview,s.field))&&P.summary(preview,s.field,s.step,s.rivers);
    if(!stats){
      hint("节点重合、超限或曲线进入水面，已还原本次调整。");
      redraw();return;
    }
    opt.initial??={line:opt.line,stats:opt.stats};opt.line=preview;opt.stats=stats;
    buildUpdate();
  }
  function builderInsert(p){
    const s=builder,edge=s.edges?.[s.focus];if(!edge||s.drag)return;
    const {line}=G.active(edge);
    if(line.points.some(q=>snapCoord(q,p)<6*p.k))return;
    const hit=Q.candidates([line],[p.x,p.y])[0];
    if(hit&&hit.d<9*p.k)buildEdit(edge,S.junction(line,hit.pos,A.point(...hit.pt)));
  }
  function builderUp(e){
    const s=builder,{press,drag}=s;
    if(drag?.id===e.pointerId){
      s.drag=null;
      if(e.type==="pointerup"&&drag.preview!==drag.line)return buildEdit(drag.edge,drag.preview);
      redraw();return;
    }
    if(press?.id!==e.pointerId)return;
    s.press=null;
    if(e.type!=="pointerup"||Math.hypot(e.clientX-press.x,e.clientY-press.y)>=4||s.job)return;
    const {p}=press;
    if(s.edges){
      const lines=s.edges.map((edge,id)=>({...G.active(edge).line,id}));
      const hit=Q.candidates(lines,[p.x,p.y])[0];
      if(hit&&hit.d<=9*p.k)buildFocus(hit.id);
      return;
    }
    const same=s.pins.find(v=>snapCoord(v.xy,p)<12*p.k);
    if(same)return buildPin(same.xy,same.name);
    let best=12*p.k,place;
    for(const o of studio.places.items){
      if(!hub(o))continue;
      const d=Math.hypot(o.x-p.x,o.y-p.y);
      if(d<best){best=d;place=o;}
    }
    if(place)return buildPin(A.point(place.x,place.y),place.name);
    if(!s.ring&&$("rbReuse").checked){
      const roads=s.items.filter(o=>o.kind==="road"&&o.on);
      let closest=null;
      for(const road of roads)for(const pt of road.points){
        const d=snapCoord(pt,p);if(d<7*p.k&&(!closest||d<closest.d))closest={pt,d};
      }
      if(closest)return buildPin(closest.pt);
      const hit=Q.candidates(roads,[p.x,p.y])[0];
      if(hit&&hit.d<6*p.k)return buildPin(A.point(...hit.pt));
    }
    buildPin(A.point(p.x,p.y));
  }
  function buildApply(){
    const s=builder;if(!s||!s.report?.count||s.drag||!editing())return;
    if(!buildValid(s)){stopTool();refresh();return hint("地图已更新，请重新生成。");}
    const items=G.commit(s);
    if(!items)return hint("无法插入路口或已达线路、节点上限。请减少勾选后重试。");
    const n=s.report.count;
    remember();selected=items[data.items.length].id;data.items=items;
    stopTool();recent=null;node=-1;changed();
    hint("已添加 "+n+" 条公路，按 Ctrl+Z 可整批撤销。");
  }
  function bindBuilder(){
    $("rbNetwork").onclick=()=>modeBuilder(false);$("rbRing").onclick=()=>modeBuilder(true);
    $("rbRadius").oninput=()=>redraw();
    $("rbAccess").ontoggle=accessPanel;
    $("rbReuse").onchange=$("rbWet").onchange=()=>{
      if(!builder)return;
      for(const pin of [...builder.pins,...builder.stash||[]])pin.gate=null;
      builderPanel();redraw();
    };
    $("rbOpen").onclick=openBuilder;$("rbExit").onclick=cancel;
    $("rbPlaces").ontoggle=$("rbSearch").oninput=buildCities;
    $("rbClear").onclick=()=>{builder.pins=[];builder.serial=1;builderPanel();redraw();};
    $("rbSample").onclick=()=>{
      if(!builder||exampleLines!==data.items||builder.pins.length)return;
      if(builder.ring){
        $("rbRadius").value=45;
        builder.pins=[{name:"岬城",xy:[416,252]}];
      }else builder.pins=[["西岬",303,498],["北岭",480,234],["南港",625,477],
        ["松谷",316,257],["临湖",554,315],["石桥",606,344],["青原",391,439]].map(([name,x,y])=>({name,xy:[x,y]}));
      builderPanel();buildFit();
    };
    $("rbStart").onclick=buildRun;$("rbCancel").onclick=$("rbBack").onclick=buildReset;
    $("rbAll").onclick=$("rbNone").onclick=e=>{
      for(const edge of builder.edges)edge.on=e.currentTarget.id==="rbAll";buildUpdate();
    };
    $("rbFit").onclick=()=>buildFit();$("rbZoom").onclick=()=>buildFit(true);
    for(const [key,[name]] of Object.entries(F.grades.road))$("rbGrade").add(new Option(name,key));
    $("rbGrade").onchange=()=>{builder.edges[builder.focus].grade=$("rbGrade").value;};
    $("rbReset").onclick=()=>{
      const v=G.active(builder.edges[builder.focus]);
      if(v.initial){Object.assign(v,v.initial);delete v.initial;buildUpdate();}
    };
    $("rbApply").onclick=buildApply;
  }

