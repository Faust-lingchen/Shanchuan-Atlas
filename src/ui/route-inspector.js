  // The inspector owns only a snapshot, status and optional preview.
  // All edits still use the same project history as hand-drawn routes.
  const N=routeNetwork;
  let check=null,exampleLines=null;
  const netTypes={
    gap:["端点缺口","#ce660a"],cross:["待确认交点","#c43a63"],end:["自由端点","#627698"],
    shared:["共用路口","#087e72"],structure:["桥隧跨越","#8457be"],mixed:["公铁交会","#2874b2"],
    repeat:["疑似重复","#a04a43"],isolated:["孤立车站","#955283"],
    water:["未标跨水","#15728a"],dense:["密集交点","#986321"],group:["独立路网","#12878b"]
  };
  const netRows=()=>check?.rows?.[check.type]||[];
  const netItem=()=>netRows()[check?.index];
  const netIDs=r=>r.ids||[r.a.id,...(r.b?[r.b.id]:[])];
  const netLine=id=>data.items.find(o=>o.id===id);
  const netName=id=>{const o=netLine(id);return o.ref||o.name;};
  const netDistance=d=>A.distance(d*kmStep());
  const netDemo=()=>exampleLines===data.items&&check?.kind!=="rail";
  function closeNetwork(){
    check.job?.terminate();check=null;
    $("routes").classList.remove("rtChecking");
    $("rnDesk").hidden=true;
    $("rtStrip").hidden=true;
    $("panelScroll").scrollTop=0;
  }
  function openNetwork(request=null){
    if(!editing()||tool||pen||moving||data.draft||!data.visible)return;
    mode="edit";hover=null;node=-1;tool="network";
    routeReview.close();
    check={type:"",index:0,request};
    $("rnReturn").hidden=!request;
    if(request){$("rnKind").value=request.kind==="mixed"?"all":request.kind;$("rnRadius").value="4";}
    $("routes").classList.add("rtChecking");
    $("rnDesk").hidden=false;
    $("panelScroll").scrollTop=0;
    const hint=request?.suggestion;
    scanNetwork(hint?.type||"",hint?.r.pt);
  }
  function scanNetwork(prefer="",target=null){
    if(!check)return;
    const s=check;
    s.job?.terminate();s.job=null;proposal=null;
    s.items=data.items;s.rows=null;s.message="";s.index=0;s.kind=$("rnKind").value;
    s.radius=Number($("rnRadius").value);
    s.lines=data.items.filter(o=>o.kind!=="sea"&&o.on&&(s.kind==="all"||o.kind===s.kind));
    let job;
    function done(rows){
      if(s!==check||job!==s.job||s.items!==data.items)return;
      s.job=null;
      if(rows.error){
        s.message=rows.error==="density"?"当前可见线路过密，请按类型筛选或隐藏部分线路后重试。":"检查未完成，请重新选择检查范围。";
      }else{
        s.rows=rows;
        s.type=[prefer,"gap","cross","repeat","water","isolated","dense","shared","end","structure","mixed","group"].find(k=>rows[k]?.length)||"group";
        if(target&&s.type===prefer)s.index=Math.max(0,rows[s.type].findIndex(r=>r.pt&&A.same(r.pt,target)));
      }
      refresh();
      if(target&&s.type===prefer&&prefer!=="shared"&&s.rows)focusNetwork();
    }
    try{job=N.scan(s.lines,s.radius,done,true);s.job=job;refresh();}
    catch(e){job=null;done({error:e.message});}
  }
  function networkSelect(type,index,focus=false){
    if(!check?.rows||proposal)return;
    check.type=type;check.index=index;check.message="";
    networkPanel();redraw();
    if(focus)focusNetwork();
  }
  function focusNetwork(whole=false){
    const r=netItem();
    if(!r&&!whole)return;
    let x0=w,y0=h,x1=0,y1=0;
    const add=([x,y])=>{x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);};
    if(whole||!r.pt){
      const items=whole?check.lines:r.ids.map(netLine);
      if(!items.length)return;
      for(const o of items)for(const p of o.points)add(p);
    }else{
      add(r.pt);add(r.a.pt);
      const spread=check.type==="gap"?Math.max(12,r.d*2.2):32;
      x0-=spread;y0-=spread;x1+=spread;y1+=spread;
    }
    const k=Math.min((stage.clientWidth-26)/w,(stage.clientHeight-26)/h);
    zoom=clamp(.76*Math.min(stage.clientWidth/(x1-x0+1),stage.clientHeight/(y1-y0+1))/k,1,48);
    left=(w-x1-x0)*k*zoom/2;topY=(h-y1-y0)*k*zoom/2;applyZoom();
  }
  function describeNet(r){
    const s=check,ids=netIDs(r),o=netLine(ids[0]);
    const loc=r.a?.pos===0?"起点":"终点";
    if(proposal){
      const together=s.rows.group.some(g=>g.ids.includes(r.a.id)&&g.ids.includes(r.b.id));
      let detail=together?"两线已在同一路网内，此处增加一个路口。":"确认后，两个独立路网将连通。";
      if(proposal.length)detail+="补线长 "+A.distance(proposal.length)+"。";
      if(proposal.water)detail+="补线经过水面，请核对位置与桥隧。";
      return detail;
    }
    if(s.message)return s.message;
    switch(s.type){
      case "gap":return loc+"距另一条线路 "+netDistance(r.d)+"。保留原端点，补一小段到最近位置。";
      case "cross":return "两线相交，尚无共用节点。确认是平交路口后可接通。若有立交，请在编辑中标记桥隧。";
      case "end":return loc+"没有接到其他同类线路。城镇或港口的终点可保留。";
      case "structure":return "交点位于"+W.title[r.work]+"区间，按分层通行处理，保留现状。";
      case "mixed":return "公铁分别计入各自路网。综合寻路只在共用的车站节点换乘。";
      case "repeat":return "同类线路重合约 "+netDistance(r.d)+"，占较短线路的 65% 以上。请核对是否为共线运营。";
      case "water":return "约 "+netDistance(r.d)+" 的水面路段没有桥隧标记。可在编辑线路中补标或调整走向。";
      case "isolated":return r.work?"车站位于桥隧内部，无法换乘。请检查站点或桥隧的位置。":"这组铁路只识别到一处车站，请核对线路端点和接入情况。";
      case "dense":return "半径 6 格内有 "+r.count+" 处同类路口或交点，请检查短接线和立交关系。";
      case "shared":return ids.length+" 条"+A.kinds[o.kind][0]+"共用这一节点。编辑时可联动拖动，按 Alt 可分开。";
      case "group":return ids.length+" 条"+A.kinds[r.kind][0]+"，总长 "+A.distance(ids.reduce((sum,id)=>sum+A.km(netLine(id)),0))+"。地图高亮显示这一组线路。";
    }
  }
  function networkPanel(){
    const s=check,type=s.type,r=netItem(),rows=netRows(),size=4,page=Math.floor(s.index/size);
    $("rtStrip").hidden=!proposal;
    $("rtStrip").classList.add("rtToolsActive");
    $("rtStatus").textContent="接通预览";
    $("rtDone").disabled=!proposal;$("rtDone").textContent="确认接通";
    $("rnOther").disabled=!!proposal||type==="group";
    $("rnReturn").disabled=!!proposal;
    $("rnKind").disabled=$("rnRadius").disabled=!!proposal;
    $("rnExample").hidden=!netDemo()||!!proposal||!s.rows;
    $("rnUndo").disabled=!!proposal||!back.length;$("rnRedo").disabled=!!proposal||!ahead.length;
    $("rnAll").disabled=!s.lines.length;
    $("rnExit").textContent=proposal?"放弃并返回":"返回编辑";
    $("rnSummary").textContent=!s.rows?s.message||"正在检查可见线路…":
      "可见 "+s.lines.length+" 条 · "+s.rows.group.length+" 个独立路网 · 范围 "+netDistance(s.radius)+(dirtyMap?" · 地形待更新，跳过跨水检查":"");
    $("rnCard").hidden=!r;
    $("rnEmpty").hidden=!s.rows||!!r;
    $("rnEmpty").textContent=s.lines.length?"没有发现"+(netTypes[type]?.[0]||"匹配项")+"。":"没有可检查的可见线路。";
    $("rnHelp").textContent=s.rows&&Object.values(s.rows).reduce((n,a)=>n+a.length,0)>1600?
      "地图优先标出当前分类，最多显示 1,600 处。可翻页逐项定位。":
      "只检查可见的公路和铁路。两种路网分别计数。点击分类后，从列表或地图选择位置。";
    $("rnTypes").replaceChildren();$("rnList").replaceChildren();
    $("rnPage").hidden=!r;
    stage.style.cursor="default";
    if(!s.rows)return;
    function button(root,label,color,num,active,action){
      const b=document.createElement("button"),i=document.createElement("i"),v=document.createElement("span");
      b.type="button";i.style.setProperty("--tone",color);
      v.textContent=label;b.append(i,v);
      const badge=document.createElement(root==="rnList"?"small":"strong");
      badge.textContent=num;b.append(badge);
      b.disabled=!!proposal;b.setAttribute("aria-pressed",active);b.onclick=action;
      $(root).append(b);return b;
    }
    for(const [key,[label,color]] of Object.entries(netTypes))
      button("rnTypes",label,color,s.rows[key].length,key===type,()=>networkSelect(key,0)).dataset.net=key;
    if(!r)return;
    const [label,color]=netTypes[type];
    $("rnTitle").textContent=proposal?"接通预览":label+" "+(s.index+1);
    $("rnNames").replaceChildren();
    const ids=netIDs(r);
    for(const id of ids.slice(0,4)){
      const o=netLine(id),el=document.createElement(proposal?"span":"button");
      el.textContent=[o.ref,o.name].filter(Boolean).join(" · ");
      if(!proposal){el.title="编辑「"+o.name+"」";el.onclick=()=>choose(id);}
      $("rnNames").append(el);
    }
    if(ids.length>4)$("rnNames").append("等 "+ids.length+" 条");
    $("rnDescription").textContent=describeNet(r);$("rnDescription").dataset.water=!!proposal?.water;
    $("rnEdit").textContent=proposal?"取消预览":"编辑线路";
    $("rnEdit").title=proposal?"回到检查结果":"编辑「"+netLine(ids[0]).name+"」";
    $("rnConnect").hidden=type!=="gap"&&type!=="cross";
    $("rnConnect").textContent=proposal?"确认接通":"预览接通";
    $("rnPrev").disabled=!!proposal||page===0;$("rnNext").disabled=!!proposal||(page+1)*size>=rows.length;
    $("rnCount").textContent=label+" · "+(page*size+1)+"–"+Math.min(rows.length,(page+1)*size)+" / "+rows.length;
    rows.slice(page*size,page*size+size).forEach((item,i)=>{
      const j=page*size+i,ids=netIDs(item);
      const names=ids.slice(0,3).map(netName).join(" · ")+(ids.length>3?" …":"");
      const detail=type==="gap"?netDistance(item.d):type==="group"?ids.length+" 条":type==="end"?(item.a.pos?"终点":"起点"):type==="structure"?W.title[item.work]:"定位";
      const b=button("rnList",names,color,detail,j===s.index,()=>networkSelect(type,j,true));
      b.title=names;b.dataset.index=j;
    });
  }
  function networkMarkers(){
    if(proposal||!check?.rows||check.type==="group")return [];
    const keys=Object.keys(netTypes).filter(key=>key!==check.type&&key!=="group");
    const list=netRows().slice(0,1600).map(item=>({item,key:check.type}));
    if($("rnOther").checked)for(const key of keys){
      for(const item of check.rows[key].slice(0,1600-list.length))list.push({item,key});
    }
    return list.reverse();
  }
  function netOverlay(k,ring){
    const r=netItem();if(!check?.rows||!r&&check.type==="group")return "";
    const type=check.type,color=netTypes[type][1];
    let body="";
    if(type==="group"){
      for(const id of r.ids){
        const o=netLine(id);
        body+='<path d="'+A.track(o).d+'" fill="none" stroke="'+color+'" opacity=".46" stroke-width="'+(o.width*unit(k)+9/k)+'" stroke-linecap="round"/>';
      }
      return body;
    }
    const mark=(p,c,size)=>ring(p,size,c,"#fff",1.9)+ring(p,size+.9,"none","#1b313e",.9);
    for(const {item,key} of networkMarkers()){
      if(item!==r)body+=mark(item.pt,netTypes[key][1],key===type?5.2:4.4);
    }
    if(!r)return body;
    if(type==="gap"){
      const d="M"+r.a.pt.join(" ")+"L"+r.pt.join(" ");
      if(!proposal)for(const [stroke,size] of [["#fff",5],[color,3]])
        body+='<path d="'+d+'" fill="none" stroke="'+stroke+'" stroke-width="'+size/k+'" stroke-dasharray="'+5/k+' '+3/k+'"/>';
      body+=mark(r.a.pt,proposal?"#087e72":"#ce660a",5);
    }
    const tone=proposal?"#087e72":color;
    body+=ring(r.pt,14,"none","#fff",4)+ring(r.pt,14,"none",tone,2)+mark(r.pt,tone,6);
    return body;
  }
  function hitNetwork(p){
    if(proposal||!check?.rows||check.type==="group")return;
    let best=16*p.k,hit=null;
    const candidates=networkMarkers();
    if(netItem())candidates.push({item:netItem(),key:check.type});
    for(const {item,key} of candidates){
      const d=Math.min(snapCoord(item.pt,p),snapCoord(item.a.pt,p));
      if(d<=best){best=d;hit={item,key};}
    }
    if(hit)networkSelect(hit.key,check.rows[hit.key].indexOf(hit.item));
  }
  function previewNetwork(){
    if(!check||!netItem()||!["gap","cross"].includes(check.type))return;
    if(proposal)return confirmTool();
    proposal=N.repair(data.items,check.type,netItem())||null;
    if(!proposal)check.message="节点上限或路段保护限制了此次连接，请在编辑中检查线路。";
    else{
      if(check.type==="gap"){
        const first=netItem().a.pos===0,o=proposal.updated;
        const part=S.split(o,first?1:o.points.length-2,0)[first?0:1];
        proposal.length=A.km(part);
        proposal.water=!P.safe(part,{W:w,H:h,land:mask});
      }
      focusNetwork();
    }
    refresh();
  }
  function applyNetwork(){
    if(!proposal||check.items!==data.items||!editing())return;
    const {items,pt}=proposal;
    recent=null;remember();data.items=items;selected=netItem().a.id;proposal=null;
    scanNetwork("shared",pt);queueSave();hint("已接通并重新检查 · Ctrl+Z 撤销",1600);
  }
  function netPractice(){
    if(!check||!netDemo()||proposal)return;
    remember();recent=null;
    const o={...A.fresh("road",5),name:"山口联络线",ref:"T8",grade:"regional",color:"#f5d58b",width:2.6,points:[[366,317],[393.797,332.996],[407.48,346.592],[415,357],[436.811,356.912],[446.016,352.347],[452.671,346.287],[457.463,339.458],[471.833,310.63],[473.263,306.369],[474.02,297.416],[478.627,288.237],[516,251],[518.461,241.715],[528.205,222.09],[537.399,204.363],[568,174]]};
    data.items=[...data.items,o];selected=o.id;
    scanNetwork("gap");queueSave();focusNetwork(true);
    hint("已加入 T8 练习支线 · 可撤销",1500);
  }
  function bindNetwork(){
    $("rnOpen").onclick=()=>openNetwork();
    $("rnOther").onchange=e=>{e.target.blur();redraw();};
    $("rnExit").onclick=()=>{stopTool();refresh();};
    $("rnFocus").onclick=()=>focusNetwork();
    $("rnAll").onclick=()=>focusNetwork(true);
    $("rnEdit").onclick=()=>{if(proposal)return cancel();if(netItem())choose(netIDs(netItem())[0]);};
    $("rnConnect").onclick=previewNetwork;
    $("rnKind").onchange=$("rnRadius").onchange=e=>{e.target.blur();scanNetwork();};
    $("rnPrev").onclick=()=>networkSelect(check.type,Math.floor(check.index/4)*4-4);
    $("rnNext").onclick=()=>networkSelect(check.type,Math.floor(check.index/4)*4+4);
    $("rnUndo").onclick=()=>history(false);$("rnRedo").onclick=()=>history(true);
    $("rnExample").onclick=netPractice;
  }

