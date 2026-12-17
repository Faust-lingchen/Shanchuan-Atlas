  // Temporary pins, terrain samples and candidate splines only live here.
  const G=roadGrowth,Auto=routeAutoWorks;
  function previewStructures(s){
    G.grades(s,$("rbAutoGrade").checked);
    s.structures=new Map();s.workTotals=Auto.totals();
    const mode=$("rbWorkMode").value;
    if(s.kind==="sea"||mode==="off")return;
    const enabled=s.edges.filter(e=>e.on),extra=new Map();
    // Include planned branch junctions and the fractional cuts on a domestic
    // parent where a new international link will join it on commit.
    const pins=s.pins.map(p=>p.xy);
    for(const e of enabled){
      for(const q of e.stops||[])pins.push(q);
      for(const hit of e.contacts||[]){
        pins.push(hit.pt);
        if(hit.id<0&&e.autoBorder?.parent){
          const parent=e.autoBorder.parent;
          if(!extra.has(parent))extra.set(parent,[]);
          extra.get(parent).push(hit.pos);
        }
      }
    }
    const fixed=Auto.anchors([...s.items,...enabled.map(e=>G.active(e).line)],pins);
    for(const e of enabled){
      const row=Auto.plan(G.active(e).line,s,fixed,mode,e.grade,extra.get(e));
      s.structures.set(e,row);Auto.accumulate(s.workTotals,row);
    }
  }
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
    builder={cross:false,national:false,multi:true,strategies:{road:"cost",rail:"trunk"},kind:"road",ring:false,regional:false,items:data.items,pins:[],serial:1,step:kmStep(),field:{W:w,H:h,land:mask,meters:model.meters}};
    $("rbChance").value=data.neighborChance;$("rbChanceValue").value=data.neighborChance+"%";
    $("rbQuota").value="1";$("rbTowns").checked=true;$("rbPeer").replaceChildren();
    $("rbCoverage").value="128";$("rbLinks").value="1";$("rbStations").value="hubs";$("rbStrategy").value="cost";$("rbEndpoints").open=false;
    $("rbRailType").value="rail";setBuilderGrades("road");
    $("routes").classList.add("rtBuilding");$("rbDesk").hidden=false;
    hint("");$("rbBackup").value="0";$("rbAccess").open=false;
    $("rbRadius").value=+Math.max(.01,Math.min(w,h)*.035*builder.step).toPrecision(3);
    $("rbWet").checked=false;$("rbReuse").checked=true;$("rbPlaces").open=false;$("rbSearch").value="";
    $("panelScroll").scrollTop=0;refresh();
  }
  const tierColors=["#185b87","#b75b17","#42796f"];
  const buildLimit=s=>s.national?128:s.regional?24:$("rbStrategy").value==="trunk"?32:64;
  const availableTown=(s,o)=>o.on&&(o.kind==="city"||o.kind==="capital"||(o.kind==="port"||o.symbol==="port"))&&
    routeLandCell([o.x,o.y],s.field)>=0&&!s.pins.some(p=>A.same(p.xy,A.point(o.x,o.y)));
  function buildPin(xy,name,place){
    const s=builder;if(!s||s.edges||s.job)return;
    if(s.kind==="sea"){hint("");s.manual=true;}
    const i=s.pins.findIndex(v=>A.same(v.xy,xy));
    if(i!==-1)s.pins.splice(i,1);
    else if(s.ring)s.pins=[{xy,place,name:name||"市中心"}];
    else if(s.national){
      const pin=s.nationPool.find(p=>A.same(p.xy,xy));
      if(!pin)return hint("请在规划范围内选择已列出的城镇。要加入更多城市，可提高覆盖上限。");
      s.pins.push(pin);s.pins.sort((a,b)=>s.nationPool.indexOf(a)-s.nationPool.indexOf(b));
    }
    else if(s.pins.length>=buildLimit(s))return hint("当前模式最多选择 "+buildLimit(s)+" 个地点。");
    else if(s.kind==="sea")s.pins.push({xy,place,name,area:place?s.root[s.grid?.[routeLandCell([place.x,place.y],s.field)]]||0:0});
    else s.pins.push({xy,place,name:name||"地点 "+s.serial++});
    builderPanel();redraw();
  }
  function buildCities(){
    if(!builder||!$("rbPlaces").open)return;
    const box=$("rbCities"),key=$("rbSearch").value.toLowerCase().trim();
    const list=studio.places.items.filter(o=>o.on&&(o.kind==="city"||o.kind==="capital"||(o.kind==="port"||o.symbol==="port"))&&
      (o.name+" "+(o.alias||"")).toLowerCase().includes(key));
    box.replaceChildren();
    if(!list.length)box.textContent=key?"没有匹配的地点。":"暂无城市或港口，可在地图上选点。";
    for(const o of list.slice(0,100)){
      const xy=A.point(o.x,o.y),b=document.createElement("button");
      b.textContent=(builder.pins.some(v=>A.same(v.xy,xy))?"✓ ":"")+o.name+" · "+xy.map(Math.round).join(", ");
      b.onclick=()=>buildPin(xy,o.name,o);box.append(b);
    }
    if(list.length>100)box.append("已显示前 100 项，可输入名称查找。");
  }
  const ringRadius=()=>Number($("rbRadius").value)/builder.step;
  function setBuilderGrades(kind){
    $("rbGrade").replaceChildren();
    for(const [key,[name]] of Object.entries(F.grades[kind]))$("rbGrade").add(new Option(name,key));
  }
  function seaSetup(s){
    $("rbSeaRoad").disabled=$("rbSeaRail").disabled=!$("rbSeaPorts").checked;
    const box=$("rbSeaPins"),n=s.pins.length,top=box.scrollTop;
    $("rbRail").setAttribute("aria-pressed",false);$("rbRoad").setAttribute("aria-pressed",false);
    for(const id of ["rbClass","rbNationBox","rbStandard","rbCriteria","rbBorderBox"])$(id).hidden=true;
    $("rbStart").textContent="预览航线";$("rbStart").disabled=n<2;
    $("rbSeaClear").disabled=!n;
    $("rbSeaCount").textContent="停靠点 "+n+" / "+routeSea.limit;
    box.replaceChildren();
    s.pins.forEach((p,i)=>{
      const b=document.createElement("button");b.textContent=(i+1)+"  "+p.name+"  ×";
      b.title="移除 "+p.name;b.onclick=()=>buildPin(p.xy,p.name);box.append(b);
    });
    box.scrollTop=top;
    $("rbSeaNote").textContent=(s.available>routeSea.limit?"自动选点已达上限，优先保留港口。":"")+
      (n<2?"请至少选择两个同一水域的停靠点。":$("rbSeaPlan").value==="order"?
      "依次连接相邻停靠点。清空后可按需要的顺序重新点选。":
      "自动沿水面绕岛，分离的水域各自组网。已有通航连接会计入规划。");
  }
  function seaPick(s,p){
    const dist=xy=>Math.hypot(xy[0]-p.x,xy[1]-p.y);
    const selected=s.pins.find(t=>dist(t.xy)<10*p.k);
    if(selected)return buildPin(selected.xy,selected.name);
    let nearest=12*p.k,pin;
    for(const t of s.pool){
      const d=dist(t.origin);
      if(d<nearest){nearest=d;pin=t;}
    }
    if(pin)return buildPin(pin.xy,pin.name,pin.place);
    const xy=routeSea.berth(s,[p.x,p.y]);
    if(!xy)return hint("附近没有可用水面。请靠近海岸，或勾选包含内湖轮渡。");
    const country=+$("rbSeaCountry").value,i=routeLandCell([p.x,p.y],s.field);
    if(i>=0&&country&&s.root[s.grid?.[i]]!==country)return hint("该岸边位于所选国家之外。请更换港口范围。");
    buildPin(xy,"停靠点 "+s.serial++);
  }
  function seaRun(s){
    if(s.pins.length<2)return;
    hint("");s.plan=$("rbSeaPlan").value;
    const meter=$("rbMeter");meter.removeAttribute("value");$("rbProgress").textContent="正在计算水上航程…";
    let job;
    const fail=()=>{
      if(builder!==s||s.job!==job)return;
      buildReset();hint("航线计算中断，请减少停靠点后重试。");
    };
    const receive=r=>{
      if(builder!==s||s.job!==job)return;
      if(!buildValid(s)){stopTool();refresh();return;}
      if(!r.paths){meter.max=r.total;meter.value=r.progress;return;}
      try{
        s.edges=routeSea.select(s,r.paths);s.focus=0;
        s.report=G.report(s);
      }catch(err){console.error(err);return fail();}
      job.terminate();s.job=null;
      dockNetwork.run(s,()=>{
        if(!buildValid(s))return;
        $("panelScroll").scrollTop=$("rbRows").scrollTop=0;
        builderPanel();buildFit();
      });
    };
    try{job=s.job=routeSea.worker(s,receive,fail);builderPanel();}
    catch{buildReset();hint("无法启动航线计算，请重新打开浏览器后重试。");}
  }
  function selectSea(){
    const s=builder;
    if(!s||s.job||s.edges||s.kind==="sea")return;
    hint("");builder=routeSea.create(s);setBuilderGrades("sea");
    $("panelScroll").scrollTop=0;builderPanel();buildFit();redraw();
  }
  function seaRecollect(event){
    const s=builder;if(s?.kind!=="sea"||s.job||s.edges)return;
    hint("");s.manual=event?.target===$("rbSeaLake")&&($("rbSeaSource").value==="manual"||s.manual);
    routeSea.collect(s,s.manual);builderPanel();buildFit();redraw();
  }
  function switchKind(kind){
    if(builder?.kind==="sea"&&!builder.job&&!builder.edges){
      builder=builder.previous;setBuilderGrades(builder.kind);
      if(builder.kind===kind){hint("");builderPanel();buildFit();redraw();return;}
    }
    const s=builder;if(!s||s.job||s.edges||kind===s.kind)return;
    s.kind=kind;s.regional=false;$("rbStrategy").value=s.strategies[kind];
    for(const pin of [...s.pins,...s.stash||[],...s.beforeNation||[]]){delete pin.gate;delete pin.cache;}
    $("rbReuse").checked=true;$("rbAccess").open=false;
    if(s.national)routeNation.choose(s);
    if(s.cross)routeBorder.choose(s);
    setBuilderGrades(kind);hint("");builderPanel();if(s.national&&s.pins.length)buildFit();else redraw();
  }
  function modeBuilder(ring,regional=false,national=false,cross=false){
    const s=builder;if(!s||s.job||s.edges||regional&&s.kind!=="rail"||ring===s.ring&&regional===s.regional&&s.national===national&&s.cross===cross)return;
    hint("");
    if(s.cross){s.pins=s.beforeBorder;s.beforeBorder=null;delete s.field.domain;}
    if(s.national){s.pins=s.beforeNation;s.beforeNation=null;delete s.field.domain;}
    if(ring!==s.ring)[s.pins,s.stash]=[s.stash||[],s.pins];
    s.ring=ring;s.regional=regional;s.national=national;s.cross=cross;
    if(cross){s.beforeBorder=s.pins;s.pins=[];routeBorder.choose(s,true);}
    $("panelScroll").scrollTop=0;
    if(national){s.beforeNation=s.pins;routeNation.choose(s);}
    $("rbPlaces").open=false;$("rbAccess").open=false;
    builderPanel();if(national&&s.pins.length)buildFit();else redraw();
  }
  function nearbyCities(){
    const s=builder;if(!s||s.job||s.edges||s.ring||s.national||s.pins.length>=buildLimit(s))return;
    const list=studio.places.items.filter(o=>o.on&&(o.kind==="capital"||o.kind==="city"||(o.kind==="port"||o.symbol==="port"))&&
      routeLandCell([o.x,o.y],s.field)>=0);
    const add=o=>{
      const xy=A.point(o.x,o.y);
      if(!s.pins.some(p=>A.same(xy,p.xy)))s.pins.push({name:o.name,xy,place:o});
    };
    const before=s.pins.length;
    if(!before&&list.length)add(list.find(o=>o.kind==="capital")||list[0]);
    if(s.pins.length){
      const [x,y]=s.pins[0].xy,dist=o=>Math.hypot(o.x-x,o.y-y);
      list.sort((a,b)=>dist(a)-dist(b));
      for(const o of list){
        if(s.pins.length>=Math.min(buildLimit(s),before<8?Math.max(6,before+1):before+8))break;
        add(o);
      }
    }
    if(s.pins.length===before)return hint("附近没有其他可选的城市或港口。");
    hint("");builderPanel();buildFit();
  }
  function accessPanel(){
    const s=builder;if(!s||s.job||s.edges||s.ring||$("rbAccess").hidden||!$("rbAccess").open)return;
    const panel=$("rbGates"),roads=s.items.filter(o=>o.on&&o.kind===s.kind);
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
  function corridorPanel(s){
    const isNet=!s.ring&&!s.regional&&!s.national,active=isNet&&$("rbStrategy").value==="trunk";
    $("rbLayout").hidden=!isNet;
    $("rbEndpoints").hidden=!active||!s.pins.length;
    if(!active)return;
    $("rbTip").textContent="选择 2 至 32 个地点。优先生成一条连续干线，偏远城镇通过支线接入。";
    for(const [id,key,other] of [["rbFrom","first","last"],["rbTo","last","first"]]){
      const el=$(id);
      if(!s.pins.includes(s[key]))s[key]=null;
      el.replaceChildren(new Option("自动选择",""));
      s.pins.forEach((pin,i)=>{
        const opt=new Option((i+1)+" "+pin.name,String(i));
        opt.disabled=pin===s[other];el.add(opt);
      });
      el.value=s[key]?String(s.pins.indexOf(s[key])):"";
      el.onchange=()=>{s[key]=s.pins[el.value]||null;hint("");corridorPanel(s);};
    }
    const via=$("rbVia");via.replaceChildren();
    s.pins.forEach((pin,i)=>{
      if(pin===s.first||pin===s.last)return;
      const b=document.createElement("button");
      b.textContent=(pin.via?"✓ ":"")+(i+1)+" "+pin.name;
      b.setAttribute("aria-pressed",!!pin.via);
      b.onclick=()=>{pin.via=!pin.via;hint("");corridorPanel(s);};
      via.append(b);
    });
  }
  function buildReset(){
    const s=builder;if(!s)return;
    if(s.cross){s.pins=[];delete s.field.domain;}
    s.harborPlan=null;
    s.structures=s.workTotals=null;
    s.job?.terminate();s.auto=null;s.job=s.report=s.edges=s.press=s.drag=s.spine=null;
    $("panelScroll").scrollTop=0;builderPanel();paint();redraw();
  }
  function buildRun(){
    const s=builder;if(!s||!buildValid(s)||s.job||s.edges)return;
    if(s.kind==="sea")return seaRun(s);
    if(s.cross?(!s.pair||$("rbStart").disabled):
      s.pins.length<(s.ring?1:s.regional?3:2)||s.pins.length>buildLimit(s))return;
    hint("");s.reuse=!s.regional&&$("rbReuse").checked;s.wet=!s.cross&&$("rbWet").checked;
    routeNation.boundary(s);
    s.trunk=!s.cross&&!s.national&&!s.ring&&!s.regional&&$("rbStrategy").value==="trunk";s.spine=null;
    s.from=s.pins.indexOf(s.first);s.to=s.pins.indexOf(s.last);
    if((s.trunk||s.kind==="road")&&s.pins.some(p=>p.place))s.people??=population.cityCounts();
    s.grade=s.kind==="rail"?$("rbRailType").value:"road";
    s.backup=s.cross||s.national||s.ring||s.regional?0:Number($("rbBackup").value);
    s.links=s.national&&s.kind==="road"?+$("rbLinks").value:0;
    s.retrofit=s.links===3;
    s.radius=s.ring?ringRadius():0;
    const water=s.pins.filter(p=>routeLandCell(p.xy,s.field)<0);
    if((s.ring||!s.wet)&&water.length)return hint(s.ring?"请将环线中心放在陆地上。":water.map(p=>p.name).join("、")+" 位于水面。请移到陆地或开启允许跨水。");
    s.rivers??=routeSurvey.riverIndex(model.rivers,w,h,true);
    let tasks=s.cross?routeBorder.prepare(s):G.prepare(s);const options=[];
    if(s.cross&&!tasks.length)return hint("没有可用接入点。请检查线路是否启用，或允许接入城镇。");
    if(tasks[0]?.error)return hint(tasks[0].error);
    const firstBatch=tasks;s.exhausted=false;
    let n=0,job,second=false,repaired=false,attempts=0,auto,batch,domestic;
    const publish=()=>{
      s.report=G.report(s);previewStructures(s);$("panelScroll").scrollTop=$("rbRows").scrollTop=0;
      builderPanel();buildFit();
    };
    const nextBorder=()=>{
      batch=auto.next().value;
      if(!batch){s.edges=[...s.auto.links,...domestic];return publish();}
      tasks=batch.tasks;n=0;launch();
    };
    const progress=()=>{
      $("rbMeter").max=tasks.length;$("rbMeter").value=n;
      if(batch){
        $("rbProgress").textContent="正在比选跨境接入点 · "+batch.session.pair.peer.name+"  "+n+" / "+tasks.length;
        return;
      }
      $("rbProgress").textContent=(second?"正在比选干线接入点  ":repaired?"正在尝试补连  ":"正在比选走向  ")+n+" / "+tasks.length;
    };
    const finish=()=>{
      s.job?.terminate();s.job=null;
      if(batch){s.attempts+=tasks.length;return nextBorder();}
      if(s.ring&&!options.length){buildReset();return hint("未找到闭合且不自交的环线，请调整半径、中心或跨水设置。");}
      attempts+=tasks.length;
      if(!second){
        if(!repaired&&s.reserve?.length){
          const more=routeScale.repair(s,options);
          if(more.length){tasks=more;n=0;repaired=true;return launch();}
        }
        s.missing=firstBatch.filter(t=>t.required&&!options.some(e=>e.hit===t.hit)).map(t=>s.pins[t.i].name);
        s.failed=attempts-options.length;
        if(s.trunk){
          s.spine=routeTrunk.plan(s,options);
          if(s.spine)railCurves.refine(s,[s.spine]);
          if(!s.spine&&(s.from>=0||s.to>=0||s.pins.some(p=>p.via))){
            buildReset();
            return hint("无法按指定地点生成连续干线。请检查水域、必经地或已接通的线路。");
          }
          if(s.spine){
            tasks=routeTrunk.spurs(s);
            if(tasks.length){n=0;second=true;return launch();}
          }
        }
      }
      if(s.cross){
        s.edges=routeBorder.select(s,options);
        if(!s.edges.length){buildReset();return hint("未找到合适的跨境走向。请检查沿边地形、接入点和已有通道。");}
      }else{
        s.edges=G.select(s,options);railCurves.refine(s,s.edges);
      }
      s.focus=0;s.attempts=attempts;
      if(s.regional&&!s.edges.length&&s.reserve?.length&&!s.exhausted){
        s.exhausted=true;
        const remain=s.reserve.filter(t=>!t.tried);
        if(remain.length){tasks=remain;n=0;repaired=true;s.edges=null;return launch();}
      }
      if(s.regional&&!s.edges.length){
        buildReset();
        return hint("未找到经过全部地点且不自交的铁路环线。请分散选点，或检查跨水设置。");
      }
      if(s.national&&s.country.id&&!s.retrofit&&data.neighborChance>0){
        domestic=s.edges;s.edges=null;
        auto=routeBorder.automatic(s,domestic,data.neighborChance,$("seed").value);
        return nextBorder();
      }
      publish();
    };
    const fail=()=>{
      if(builder!==s||s.job&&s.job!==job)return;
      if(batch&&s.auto&&buildValid(s)){
        s.job?.terminate();s.job=null;
        s.auto.interrupted=true;s.edges=[...s.auto.links,...domestic];
        return publish();
      }
      buildReset();hint("计算中断，请减少地点后重试。");
    };
    const receive=r=>{
      if(s.job!==job||builder!==s)return;
      if(!buildValid(s)){stopTool();refresh();return;}
      try{
        const edge=r.results&&G.fit(batch?.session||s,tasks[r.index],r.results);
        if(edge)(batch?.options||options).push(edge);
        n++;progress();if(n===tasks.length)finish();
      }catch{fail();}
    };
    function launch(){
      for(const t of tasks)t.tried=true;
      try{job=s.job=G.worker(batch?.session||s,tasks,receive,fail);progress();builderPanel();}
      catch{if(batch)return fail();buildReset();hint("无法启动地形计算，请重新打开浏览器后重试。");}
    }
    if(!tasks.length)return finish();
    launch();
  }
  function buildUpdate(recount=true){
    if(recount){builder.report=G.report(builder);previewStructures(builder);paint();}
    builderPanel();redraw();
  }
  function buildFit(one=false,area){
    const s=builder;if(!s)return;
    const points=area||(one?G.active(s.edges[s.focus]).line.points:s.pins.map(p=>p.xy));
    let x0=w,x1=0,y0=h,y1=0;
    const add=([x,y])=>{x0=Math.min(x,x0);y0=Math.min(y,y0);x1=Math.max(x,x1);y1=Math.max(y,y1);};
    points.forEach(add);
    if(s.ring&&!s.edges&&s.pins.length){
      const [x,y]=s.pins[0].xy,r=ringRadius();
      if(r>0&&isFinite(r)){add([x-r,y-r]);add([x+r,y+r]);}
    }
    if(!area&&!one&&s.edges){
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
    const s=builder,{edges,job,pins}=s,rail=s.kind==="rail",sea=s.kind==="sea";
    $("rtStrip").hidden=true;stage.style.cursor=job?"progress":edges?"default":"crosshair";
    $("rbSetup").hidden=!!(edges||job);$("rbBusy").hidden=!job;$("rbResults").hidden=!!job||!edges;
    if(job)return;
    const controls=$("rbStructures"),before=$(edges?"rbAttempts":"rbStart");
    if(controls.nextElementSibling!==before)before.before(controls);
    controls.hidden=sea;
    $("rbAutoGradeBox").hidden=sea||rail||s.cross||s.ring;
    const enabled=$("rbWorkMode").value!=="off";
    $("rbWorkCount").hidden=sea||!enabled||!edges;
    $("rbWorkCount").textContent=!sea&&edges&&enabled?Auto.describe(s.workTotals):"";
    const pinKey=pins.map(p=>p.xy.join()).join("/");
    if(pinKey!==s.pinKey||s.lastReport!==s.report){
      s.pinKey=pinKey;s.lastReport=s.report;
      if(studio.places.items.length){labels(scale());if($("rtHubs").hidden)placeSheet.refresh();}
    }
    if(!edges){
      $("rbSea").setAttribute("aria-pressed",sea);
      $("rbModes").hidden=sea;$("rbSeaBox").hidden=!sea;
      if(sea)return seaSetup(s);
      const limit=buildLimit(s),large=pins.length>8;
      $("rbNationBox").hidden=!s.national;
      $("rbBorder").setAttribute("aria-pressed",s.cross);
      $("rbBorderBox").hidden=!s.cross;$("rbStandard").hidden=$("rbCriteria").hidden=s.cross;
      $("rbNational").setAttribute("aria-pressed",s.national);
      $("rbPlaces").hidden=s.national;
      $("rbSample").hidden=s.national||exampleLines!==data.items||!!pins.length;
      if(s.national){
        $("rbLinksRow").hidden=rail;$("rbStationsRow").hidden=!rail;
        const extra=s.country.pins.length-pins.length;
        $("rbCreateCities").hidden=s.country.pins.length>=2;
        $("rbRestore").hidden=s.country.pins.length<2;
        $("rbNationDetail").textContent="可选 "+s.country.pins.length+" 个地点"+(extra?" · 未选 "+extra:"")+
          (pins.length?" · 核心枢纽 "+pins.filter(p=>p.tier===0).length:"")+
          (s.clusters?" · 城市群 "+s.clusters:"")+(rail&&!s.allStops?"。可点地图增减车站。":"");
      }
      $("rbMethod").hidden=s.ring;
      const retrofit=s.national&&!rail&&$("rbLinks").value==="3";
      $("rbAutoBox").hidden=!s.national||!s.country.id||retrofit;
      $("rbMethod").textContent=s.national?(rail?"铁路走廊 · 优先连续走向":retrofit?"仅连接已经通路且绕行较远的城镇":$("rbLinks").value==="0"?"枢纽优先 · 分级组网":"公路覆盖 · 按绕行距离补环"):!large?
        (s.regional||$("rbStrategy").value==="trunk"?"8 站内精确比较，更多站点自动切换":"逐对比较地形成本"):
        s.regional?"近邻站序 · 2-opt 优化":$("rbStrategy").value==="trunk"?"近邻筛选 · 多条干线比选":"近邻筛选 · 最小生成树";
      $("rbRoad").setAttribute("aria-pressed",!rail);$("rbRail").setAttribute("aria-pressed",rail);
      $("rbClass").hidden=$("rbRegional").hidden=!rail;
      $("rbRegional").setAttribute("aria-pressed",s.regional);
      $("rbNetwork").setAttribute("aria-pressed",!s.cross&&!s.national&&!s.ring&&!s.regional);$("rbRing").setAttribute("aria-pressed",s.ring);
      $("rbRing").textContent=rail?"城市铁路环线":"城市环线";
      $("rbNetwork").textContent=rail?"城际铁路":"城际路网";
      if(s.cross){stage.style.cursor="grab";routeBorder.panel(s);return;}
      $("rbNearby").hidden=s.ring||s.national||pins.length>=limit||!studio.places.items.some(o=>availableTown(s,o));
      $("rbSample").textContent=s.ring?"示例中心":"示例城镇";
      $("rbTip").textContent=s.national?(pins.length<2?"至少需要两个陆地城镇或港口。请更换范围或先在「人口 → 聚落」添加城市。":
        s.country.id?"首都、省会、港口和人口影响选线。国内线路限于本国，跨境接入段可在预览中单独取消。":"全图允许跨国连接。可移除不需要的城镇。"):
        s.regional?"选择 3 至 24 个地点。首个地点为起终点，自动比较站序并闭合。":s.ring?"点击地图选中心。虚线标出目标半径，生成时会根据地形微调。":"点图选择 2 至 64 个地点，再点移除。拖动空白处平移。";
      $("rbCircle").hidden=!s.ring;$("rbAltBox").hidden=s.national||s.ring||s.regional;$("rbConnect").hidden=s.regional;
      $("rbCount").textContent=s.ring?"环线中心":"已选地点 "+pins.length+" / "+(s.national?+$("rbCoverage").value:limit);
      $("rbReuseText").textContent=rail?(s.ring?"与沿途可见铁路建立连接":"优先沿用可见铁路"):s.ring?"与沿途可见公路建立路口":"优先沿用可见公路";
      $("rbStart").textContent=s.national?(rail?"预览全国铁路网":"预览全国公路网"):s.regional?"生成区域铁路环线":rail?(s.ring?"生成城市铁路环线":"生成候选铁路网"):s.ring?"生成城市环线":"生成候选路网";
      if(s.ring){
        const [x,y]=pins[0]?.xy||[w/2,h/2];
        $("rbRadiusTip").textContent="半径范围 "+A.distance(4*s.step)+" 至 "+A.distance(Math.min(x,w-x,y,h-y)*s.step);
      }
      $("rbStart").disabled=pins.length<(s.ring?1:s.regional?3:2)||pins.length>limit;$("rbClear").disabled=!pins.length;
      const hasRoad=data.items.some(o=>o.on&&o.kind===s.kind);
      $("rbRetrofit").disabled=!data.items.some(o=>o.on&&o.kind==="road");
      $("rbReuse").disabled=!hasRoad||retrofit;
      if(!hasRoad||retrofit)$("rbReuse").checked=hasRoad;
      const box=$("rbPins");box.replaceChildren();
      pins.forEach(({xy,name},i)=>{
        const b=document.createElement("button");b.textContent=(i+1)+"  "+name+"  ×";
        b.title="移除 "+name;b.onclick=()=>buildPin(xy,name);box.append(b);
      });
      $("rbAccess").hidden=s.national||s.ring||s.regional||!pins.length||!$("rbReuse").checked;
      corridorPanel(s);
      if(pins.length>limit)$("rbTip").textContent="超出当前模式上限，请移除 "+(pins.length-limit)+" 个地点或切换模式。";
      accessPanel();buildCities();return;
    }
    const r=s.report,current=edges[s.focus];
    $("rbPortPreview").hidden=true;
    $("rbGradeLabel").textContent=sea?"航线类型":rail?"铁路图式":"道路等级";
    $("rbNewLabel").textContent=sea?"新建航线":rail?"新建铁路":"新建公路";
    const tiers=$("rbTiers");tiers.hidden=!s.national;tiers.replaceChildren();
    if(s.national)for(const [j,name] of routeNation.names.entries()){
      const group=edges.filter(e=>e.level===j),included=group.filter(e=>e.on);
      const btn=document.createElement("button"),count=document.createElement("strong"),km=document.createElement("small");
      btn.style.setProperty("--tier",tierColors[j]);btn.disabled=!group.length;
      count.textContent=included.length+" / "+group.length;
      km.textContent=A.distance(included.reduce((v,e)=>v+G.active(e).stats.km,0));
      btn.append(name,count,km);btn.title="切换本级全部线路";
      btn.onclick=()=>{for(const e of group)e.on=included.length!==group.length;buildUpdate();};
      tiers.append(btn);
    }
    const summary=$("rbAutoResult"),a=s.auto;
    summary.hidden=!a;
    if(a){
      const count=a.links.filter(e=>e.on).length;
      summary.textContent=!a.eligible?"没有可接入的邻国路网，或两国已经接通。":
        "可接入邻国 "+a.eligible+" · 已尝试 "+a.attempted+" · 已选跨境段 "+count+" / "+a.links.length+
        (a.links.length?"。黄色菱形标出过境位置。":a.attempted?"。未找到合适的陆路通道。":"。本次未抽中，可提高接入概率。");
      if(a.interrupted)summary.textContent="跨境选线中断，已保留国内路网和已完成的跨境段。";
      else if(!a.attempted&&a.next)summary.textContent="本次未抽中邻国。将接入概率调至 "+a.next.threshold+"%"+ " 可尝试接入 "+a.next.name+"。";
      if(a.links.some(e=>e.blocked))summary.textContent+=" 接入点所在的国内线路已取消或改道，相应跨境段已停用。";
    }
    const itinerary=$("rbItinerary");itinerary.hidden=!s.regional&&!s.spine&&!(s.national&&!current?.autoBorder&&current?.order.length>2);itinerary.replaceChildren();
    $("rbSpine").hidden=!s.spine;
    if(s.spine){
      const title=$("rbSpine"),more=edges.filter(e=>!e.spine&&e.on).length;
      title.textContent=s.spine.ref+" · "+"干线"+" "+A.distance(G.active(s.spine).stats.km)+(more?" · "+"支线及备用线"+" "+more:"");
      title.classList.toggle("rbOff",!s.spine.on);
      itinerary.classList.toggle("rbOff",!s.spine.on);
    }else itinerary.classList.remove("rbOff");
    if(!itinerary.hidden){
      const order=s.national?current.order:G.active(s.spine||current).order;
      for(const [j,i] of order.entries()){
        if(j){const arrow=document.createElement("i");arrow.textContent="→";itinerary.append(arrow);}
        const stop=document.createElement("span"),num=document.createElement("b");
        num.textContent=i+1;stop.append(num,pins[i].name);itinerary.append(stop);
      }
    }
    $("rbGroups").textContent=s.regional?"区域铁路环线 · "+pins.length+" 个地点":s.ring?(rail?"城市铁路环线 · ":"城市环线 · ")+current.contacts.length+" 个接入口":pins.length+" 个地点 · "+(r.groups===1?"已全部连通":"分为 "+r.groups+" 组");
    if(s.national)$("rbGroups").textContent=s.country.name+" · "+$("rbGroups").textContent;
    $("rbTotals").classList.toggle("rbLoop",s.ring||s.regional);
    $("rbTotals").querySelector("span:last-child").textContent=s.regional?"过河次数":s.ring?"目标半径":rail?"沿用铁路":"沿用公路";
    $("rbKm").textContent=A.distance(r.km);$("rbOld").textContent=s.regional?(r.count?G.active(current).stats.rivers:0):A.distance(s.ring?s.radius*s.step:r.reused);
    $("rbEdit").hidden=$("rbChoice").hidden=$("rbApply").hidden=!current;
    $("rbSelected").textContent="已选路段 "+r.count+" / "+edges.length;
    $("rbAll").disabled=r.count===edges.length;$("rbNone").disabled=$("rbApply").disabled=!r.count;
    if(r.orphan)$("rbApply").disabled=true;
    $("rbApply").textContent=!r.count?"请勾选要应用的路段":
      rail&&r.count===1?"应用这条铁路":"应用已选 "+r.count+(sea?" 条航线":rail?" 条铁路":" 条公路");
    const notes=[],info=$("rbInfo");info.hidden=true;info.textContent="";
    if(s.spine){
      if(r.orphan)notes.push("有支线接在干线中段。请同时勾选干线，或取消这些支线。");
      if(r.outside.length)notes.push("未接入干线 · "+r.outside.join("、"));
      if(current?.spine)notes.push("深蓝色编号为干线沿途地点，棕色为其他地点。");
      if(s.spine.contacts?.length)notes.push("蓝绿色圆点是支线接入干线的位置。");
    }else if(s.trunk&&edges.length)notes.push("没有合适的连续干线，已按最低成本连接可达地点。");
    if(s.national){
      if(current?.autoBorder){
        info.hidden=false;
        info.textContent=current.name;
      }
      if(s.retrofit&&!edges.length)notes.push("没有符合条件的补环路段。仅检查已接入同一公路网的城镇。");
      if(!rail&&s.links&&edges.length){
        const added=edges.filter(e=>e.shortcut&&e.on);
        notes.push("已选补环 "+added.length+" 条。");
        if(current?.shortcut){
          const km=G.active(current).stats.km;
          info.hidden=false;
          info.textContent="规划时绕行系数 "+(current.before/current.air).toFixed(1)+"× · "+A.distance(current.before)+" → "+A.distance(km);
        }
      }
      if(r.outside.length)notes.push("未接入最大路网 · "+r.outside.join("、"));
      if(edges.length)notes.push("点击上方分级统计，可整级勾选或取消线路。");
    }
    if(s.missing?.length)notes.push(s.missing.join("、")+" 指定的接入口无法到达，请重新选点。");
    if(s.regional){
      notes.push("站点位置固定。仅共用节点可以换线，交叉处不会自动接通。");
    }else if(s.ring){
      if(current.contacts.length)notes.push(rail?"蓝绿色圆点是固定接轨点。其他交点需单独检查。":"蓝绿色圆点为固定路口，应用后请复查其他交点。");
      else notes.push(rail?"未接入既有铁路，将生成独立环线。":"未接入旧路，将生成独立环线。");
    }else if(s.backup){
      const extra=edges.filter(e=>e.backup);
      if(extra.length<s.backup)notes.push("找到 "+extra.length+" 条可减少绕行的备用通道。");
      if(current?.backup){
        const d=roadOptions.detours(s,edges.filter(e=>e!==current&&e.on))[current.i][current.j];
        const direct=G.active(current).stats.km;
        info.hidden=false;info.textContent=isFinite(d)?"原路 "+A.distance(d)+" · "+(d>=direct?"缩短 ":"增加 ")+A.distance(Math.abs(d-direct)):"取消其他路段后，本线承担直接连接。";
      }
    }
    if(s.retrofit&&r.groups>1)notes.push("未接通的城镇不参与补环。");
    else if(!s.regional&&r.groups>1)notes.push(r.count<edges.length?"部分地点未连通，可重新勾选路段。":
      "仍有地点未连通。可在中途加点，或检查是否需要跨水。");
    else if(!edges.length&&!s.retrofit)notes.push(rail?"这些地点已由现有铁路连通，无需新建。":"这些地点已由现有公路连通，无需新建。");
    if(r.groups>1&&s.failed&&r.count===edges.length)notes.push(s.failed+" 个区间未找到可用走向。");

    if(s.cross){
      $("rbGroups").textContent=s.pair.home.name+" ↔ "+s.pair.peer.name;
      $("rbTotals").querySelector("span:last-child").textContent="已有通道";
      $("rbOld").textContent=s.pair.existing.length+" 条";
      notes.length=0;
      notes.push("黄色菱形标出过境位置，蓝绿色圆点标出与旧线共用的节点。");
      if(current.contacts.length<2)notes.push("缺少路网的一侧将接入城镇。");
      if(r.count&&!routeBorder.valid(s)){
        $("rbApply").disabled=true;notes.push("所选通道距离过近，请切换走向或减少勾选。");
      }
      info.hidden=false;
      info.textContent=current.ends.map(o=>(o.contact?"接入线路":"接入城镇")+" · "+o.name).join(" → ");
    }
    if(sea){
      notes.length=0;
      $("rbGroups").textContent=pins.length+" 个停靠点 · "+(r.groups===1?"已全部连通":"分为 "+r.groups+" 组");
      $("rbTotals").querySelector("span:last-child").textContent="已有通航点";
      $("rbOld").textContent=String(r.reused);
      if(r.isolated.length)notes.push("未接入 · "+r.isolated.join("、"));
      if(!edges.length&&r.groups===1)notes.push("已有航线接通所选停靠点，无需新建航线。");
      else if(r.groups>1)notes.push(r.count<edges.length?"部分航段未勾选。":"水域不连通时，航线会分开生成。");
      if(s.failed)notes.push("未找到安全水路的航段 "+s.failed+" 条。");
      dockNetwork.panel(s,notes);
      if(current){
        info.hidden=false;
        info.textContent=(current.lake?"内湖":current.international?"跨国航线":F.grades.sea[current.grade][0])+
          " · 直线 "+A.distance(current.air)+" · 航程 "+A.distance(G.active(current).stats.km);
      }
    }
    if(!sea){
      const warning=Auto.warning(s.workTotals);
      if(warning)notes.push(warning);
      if(r.wet&&["off","tunnel"].includes($("rbWorkMode").value))notes.push("已选路段跨水，请核对桥梁。");
    }
    $("rbNotice").textContent=notes.join(" ");
    $("rbAttempts").hidden=sea||pins.length<=8&&!s.national&&!s.cross;
    $("rbAttempts").textContent="地形选线 · "+s.attempts+" 个候选区间";
    const rows=$("rbRows"),top=rows.scrollTop;rows.replaceChildren();
    edges.forEach((e,i)=>{
      const row=document.createElement("div"),box=document.createElement("input"),b=document.createElement("button");
      if(e.national){row.dataset.tier=e.level;row.style.setProperty("--tier",tierColors[e.level]);}
      row.className=e.spine?"rbRow rbMainline":"rbRow";row.classList.toggle("rbActive",i===s.focus);
      if(e.autoBorder){row.classList.add("rbAutoLine");box.disabled=!!e.blocked;}
      box.type="checkbox";box.checked=e.on;box.setAttribute("aria-label","应用 "+e.name);
      box.onchange=()=>{e.on=box.checked;buildUpdate();};
      const span=document.createElement("span");span.textContent=e.autoBorder?"跨境 · "+e.autoBorder.pair.peer.name:s.cross?e.label:(e.ref?e.ref+"  ":"")+e.name;
      b.title=e.name+" · "+F.grades[s.kind][e.grade][0];b.append(span,A.distance(G.active(e).stats.km));b.onclick=()=>buildFocus(i);
      b.setAttribute("aria-pressed",i===s.focus);row.append(box,b);rows.append(row);
    });
    rows.scrollTop=top;
    if(!current)return;
    const {stats,line,initial}=G.active(current),box=$("rbProfiles");box.replaceChildren();
    for(const [i,v] of current.options.entries()){
      const b=document.createElement("button");b.textContent=(sea?(v.key==="curve"?"圆滑航线":"折线航段"):v.key==="balance"?"均衡":P.labels[v.key])+(v.initial?" · 已调":"");
      b.setAttribute("aria-pressed",i===current.choice);
      b.onclick=()=>{current.choice=i;buildUpdate();};box.append(b);
    }
    $("rbReset").disabled=!initial;$("rbGrade").value=current.grade;
    $("rbStats").textContent=sea?line.points.length+" 节点 · 绕行系数 "+(stats.km/current.air).toFixed(2)+"×":[line.points.length+" 节点","爬升 "+Math.round(stats.up)+" m",
      stats.rivers+" 处过河",stats.wet>0?"跨水 "+A.distance(stats.wet):"",s.structures?.has(current)?Auto.describe(s.structures.get(current)):""].filter(Boolean).join(" · ");
    if(!sea&&Number.isFinite(stats.cost))$("rbStats").textContent+=" · 工程折算 "+A.distance(stats.cost);
  }
  function buildBarriers(boxes,k){
    const s=builder,r=12/k;
    for(const {xy:[cx,cy]} of s.pins)boxes.push({cx,cy,rx:r,ry:r,stop:true});
    // A returning leg may pass close to a different stop. Reserve space
    // near every pin, including along sections that do not stop there.
    const reach=90/k;
    for(const edge of s.edges||[]){
      const {line}=G.active(edge),ix=W.index(shown(line)),length=ix.offset.at(-1);
      const count=Math.min(2048,Math.ceil(length*k/7));
      for(let j=0;j<count;j++){
        const [cx,cy]=ix.at(length*(j+.5)/count).pt;
        if(s.pins.some(({xy})=>Math.abs(cx-xy[0])<reach&&Math.abs(cy-xy[1])<reach)){
          boxes.push({cx,cy,rx:5/k,ry:5/k});
        }
      }
    }
    return boxes;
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
    if(!s.edges&&!s.ring&&!s.regional&&$("rbReuse").checked)for(const pin of s.pins){
      if(pin.gate==null)continue;
      const hit=pin.cache?.gates[pin.gate];if(!hit)continue;
      body+=path("M"+pin.xy.join(" ")+"L"+hit.pt.join(" "),"#1c5871",2,'stroke-dasharray="'+5/k+' '+5/k+'"')+circle(hit.pt,5,"#1c5871","white");
    }
    if(s.report){
      const chosen=s.edges[s.focus];
      for(const e of [...s.edges.filter(e=>e!==chosen),...(chosen?[chosen]:[])]){
        const active=e===chosen,line=active&&s.drag?s.drag.preview:G.active(e).line,d=A.track(shown(line)).d;
        const ink=e.on?active?"#b03850":s.kind==="sea"?(e.grade==="ferry"?"#087c90":"#236699"):e.autoBorder?"#037d72":e.national?tierColors[e.level]:e.spine?"#185b87":e.backup?"#7350ae":"#da6023":"#647386";
        const width=e.spine?5.5:active?4.8:e.national?[5,3.4,2.1][e.level]:3.7;
        const dash=s.kind==="sea"&&e.on?'stroke-dasharray="'+(e.grade==="ferry"?4:11)/k+' '+5/k+'"':"";
        body+=path(d,"#fffdf6",width+(e.national?2:3),'opacity=".9" '+dash)+path(d,ink,width,e.on?dash:'stroke-dasharray="'+6/k+' '+5/k+'"');
        if(e.on&&s.structures?.has(e)&&!(active&&s.drag)){
          const marked=s.structures.get(e).line;
          const draw=shown(line)===line?marked:shown(line);
          if(draw.works.length){
            const size=width/(unit(k)*k);
            if(e.workShape?.draw!==draw||e.workShape.style.grade!==e.grade||e.workShape.style.color!==ink||e.workShape.style.width!==size)
              e.workShape={draw,style:{...draw,grade:e.grade,color:ink,width:size}};
            for(const r of draw.works)body+=F.work(e.workShape.style,r,unit(k));
          }
        }
        if(e.hit)body+=circle(e.hit.pt,5,ink,"white");
        if(active)for(let i=1;i<line.points.length-1;i++)if(!e.stops?.some(p=>A.same(p,line.points[i])))body+=circle(handlesOf(line)[i],4.3,"#fff",ink,1.8);
        if(s.cross||e.autoBorder){
          const context=e.autoBorder||s;
          const p=routeBorder.crossing(context,shown(line))||routeBorder.crossing(context,line);
          if(p)body+='<rect transform="translate('+p.join(" ")+') scale('+(1/k)+') rotate(45)" x="-5" y="-5" width="10" height="10" rx="1" fill="#ffd17c" stroke="#713c1d" stroke-width="1.5"/>';
        }
        for(const hit of e.contacts||[])body+=circle(hit.pt,5.4,"#037d72","white");
      }
      if(s.harborPlan&&!s.job)body+=dockNetwork.overlay(s,k,path,circle);
    }
    if(s.cross){
      for(const p of s.pins)if(!p.contact)body+=circle(p.xy,5,"#18354c","white");
      return body;
    }
    s.pins.forEach(({xy,name,place},i)=>{
      const [x,y]=xy;
      const shade=s.kind==="sea"?"#125d7b":s.national?tierColors[s.pins[i].tier]:s.spine&&!s.spine.order.includes(i)?"#925120":"#18354c";
      if(s.pins.length>16&&!(s.edges?.[s.focus]?.order||[]).includes(i)){
        body+=circle(xy,s.national?[6,4.5,3][s.pins[i].tier]:4,shade,"white",1.4);return;
      }
      const labelled=place&&hub(place)&&(!$("rtHubs").hidden||tab!=="political"||districts.showPlace(place));
      body+='<g transform="translate('+x+' '+y+') scale('+1/k+')" font-family="Times New Roman,SimSun,serif" font-weight="bold">'+
        '<circle r="11" fill="'+shade+'" stroke="#fff" stroke-width="2"/><text y="4.6" font-size="'+(i>=99?10:14)+'" text-anchor="middle" fill="#fff">'+(i+1)+'</text>'+
        (labelled?"":'<text y="-17" text-anchor="middle" paint-order="stroke" stroke="#fffdf5" stroke-width="4" stroke-linejoin="round" fill="#122d43" font-size="15">'+esc(name.slice(0,14))+'</text>')+'</g>';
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
        if(edge.contacts?.some(h=>A.same(h.pt,line.points[i]))||edge.stops?.some(p=>A.same(p,line.points[i])))continue;
        const n=snapCoord(handlesOf(line)[i],p);if(n<d){d=n;index=i;}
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
    if(edge.spine&&(!preview||!routeTrunk.valid(preview,edge.stops)||edge.contacts?.some(h=>!preview.points.some(p=>A.same(p,h.pt))))){
      redraw();return hint("干线必须经过所有固定点，不能自交或折返。已还原。");
    }
    if((edge.ring||edge.regional)&&preview){
      preview=roadOptions.smoothLoop(preview);
      if(!roadOptions.validLoop(edge,preview)){redraw();return hint(edge.regional?"环线必须闭合且经过所有站点，不能自交。已还原。":"环线不能自交或穿过中心，已还原。");}
    }
    if(preview&&edge.national&&edge.stops.length>2&&!routeTrunk.valid(preview,edge.stops)){
      redraw();return hint("修改后必须保留沿途车站，线路不能自交。");
    }
    if((s.cross||edge.autoBorder)&&!routeBorder.allowed(edge.autoBorder||s,edge,preview)){
      redraw();return hint("跨国线路需保留接入点，只能穿过共同陆地边界一次。已还原。");
    }
    if(preview&&!edge.autoBorder&&!routeNation.inside(s,preview)){redraw();return hint("线路越过所选国界，已还原本次调整。");}
    if(s.kind==="sea"){
      if(!routeSea.valid(s,preview,edge.stops)){redraw();return hint("航线必须留在水面，不能穿过陆地或自交。已还原。");}
      opt.initial??={line:opt.line,stats:opt.stats};
      opt.line=preview;opt.stats=routeSea.stats(s,preview);return buildUpdate();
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
    if(handlesOf(line).some(q=>snapCoord(q,p)<6*p.k))return;
    const hit=routeOffset.project(shown(line),p,9*p.k);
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
      const lines=s.edges.map((edge,id)=>({...shown(G.active(edge).line),id}));
      const hit=Q.candidates(lines,[p.x,p.y])[0];
      if(hit&&hit.d<=9*p.k)buildFocus(hit.id);
      return;
    }
    if(s.cross)return;
    if(s.kind==="sea")return seaPick(s,p);
    const same=s.pins.find(v=>snapCoord(v.xy,p)<12*p.k);
    if(same)return buildPin(same.xy,same.name);
    let best=12*p.k,place;
    for(const o of studio.places.items){
      if(!hub(o))continue;
      const d=Math.hypot(o.x-p.x,o.y-p.y);
      if(d<best){best=d;place=o;}
    }
    if(s.national){
      const pin=s.nationPool.find(t=>snapCoord(t.xy,p)<10*p.k);
      if(pin)return buildPin(pin.xy,pin.name,pin.place);
    }
    if(place)return buildPin(A.point(place.x,place.y),place.name,place);
    if(!s.ring&&!s.regional&&!s.national&&$("rbReuse").checked){
      const roads=s.items.filter(o=>o.kind===s.kind&&o.on);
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
    const s=builder;if(!s||!s.report||s.job||s.drag||!editing())return;
    if(!buildValid(s)){stopTool();refresh();return hint("地图已更新，请重新生成。");}
    if(s.harborPlan)return dockNetwork.apply(s);
    if(!s.report.count)return;
    if(s.cross&&!routeBorder.valid(s))return hint("请检查通道间距与过境位置。");
    const items=G.commit(s);
    if(!items)return hint("无法插入路口或已达线路、节点上限。请减少勾选后重试。");
    const n=s.report.count;
    remember();selected=items[data.items.length].id;data.items=items;
    stopTool();recent=null;node=-1;changed();
    if(s.kind==="sea")return hint("已添加 "+n+" 条航线，按 Ctrl+Z 可整批撤销。");
    hint(s.kind==="rail"&&n===1?"已添加 1 条铁路，按 Ctrl+Z 可撤销。":"已添加 "+n+(s.kind==="rail"?" 条铁路，按 Ctrl+Z 可整批撤销。":" 条公路，按 Ctrl+Z 可整批撤销。"));
  }
  function bindBuilder(){
    $("rbSea").onclick=selectSea;
    $("rbSeaPorts").onchange=()=>{if(builder?.kind==="sea")seaSetup(builder);};
    $("rbSeaSource").onchange=$("rbSeaCountry").onchange=$("rbSeaLake").onchange=$("rbSeaRestore").onclick=seaRecollect;
    $("rbSeaPlan").onchange=()=>{if(builder?.kind==="sea")builderPanel();};
    $("rbSeaClear").onclick=()=>{builder.manual=true;builder.pins=[];builder.serial=1;builderPanel();redraw();};
    $("rbCreateCities").onclick=()=>{
      if(!builder?.national)return;
      const id=builder.country.id;
      cancel();switchPane("population");$("stOpen").click();
      $("stScope").value=String(id||-1);$("stScope").dispatchEvent(new Event("change"));
    };
    $("rbChance").oninput=()=>{
      if(!builder?.national||builder.job||builder.edges)return;
      data.neighborChance=+$("rbChance").value;
      $("rbChanceValue").value=data.neighborChance+"%";queueSave();
    };
    $("rbNational").onclick=()=>modeBuilder(false,false,true);
    $("rbBorder").onclick=()=>modeBuilder(false,false,false,true);
    for(const id of ["rbHome","rbPeer","rbQuota","rbTowns"])$(id).onchange=()=>{
      const s=builder;if(!s?.cross||s.edges||s.job)return;
      hint("");routeBorder.choose(s);builderPanel();redraw();
    };
    $("rbRestore").onclick=$("rbStations").onchange=$("rbCountry").onchange=$("rbCoverage").onchange=()=>{
      if(!builder?.national||builder.job||builder.edges)return;
      routeNation.choose(builder);hint("");builderPanel();buildFit();
    };
    $("rbLinks").onchange=()=>{if(builder?.national&&!builder.job&&!builder.edges)builderPanel();};
    $("rbStrategy").onchange=()=>{builder.strategies[builder.kind]=$("rbStrategy").value;hint("");builderPanel();redraw();};
    $("rbRoad").onclick=()=>switchKind("road");$("rbRail").onclick=()=>switchKind("rail");
    $("rbRegional").onclick=()=>modeBuilder(false,true);$("rbNearby").onclick=nearbyCities;
    $("rbNetwork").onclick=()=>modeBuilder(false);$("rbRing").onclick=()=>modeBuilder(true);
    $("rbRadius").oninput=()=>redraw();
    $("rbAccess").ontoggle=accessPanel;
    $("rbReuse").onchange=$("rbWet").onchange=()=>{
      if(!builder)return;
      for(const pin of [...builder.pins,...builder.stash||[],...builder.beforeNation||[]])pin.gate=null;
      builderPanel();redraw();
    };
    $("rbOpen").onclick=openBuilder;$("rbExit").onclick=cancel;
    $("rbPlaces").ontoggle=$("rbSearch").oninput=buildCities;
    $("rbClear").onclick=()=>{builder.pins=[];builder.serial=1;builderPanel();redraw();};
    $("rbSample").onclick=()=>{
      if(!builder||builder.national||exampleLines!==data.items||builder.pins.length)return;
      if(builder.kind==="rail"&&builder.ring){
        $("rbRadius").value=45;
        builder.pins=[{name:"栖风",xy:[912,158]}];
      }else if(builder.regional){
        builder.pins=[["松谷",316,257],["石桥",613,351],["北岭",480,234],["青原",391,439],["临湖",554,315]].map(([name,x,y])=>({name,xy:[x,y]}));
      }else if(builder.ring){
        $("rbRadius").value=45;
        builder.pins=[{name:"岬城",xy:[416,252]}];
      }else builder.pins=[["西岬",303,498],["北岭",480,234],["南港",...(builder.kind==="rail"?[628,474]:[625,477])],
        ["松谷",316,257],["临湖",554,315],["石桥",...(builder.kind==="rail"?[613,351]:[606,344])],["青原",391,439]].map(([name,x,y])=>({name,xy:[x,y]}));
      builderPanel();buildFit();
    };
    $("rbStart").onclick=buildRun;$("rbCancel").onclick=$("rbBack").onclick=buildReset;
    $("rbAll").onclick=$("rbNone").onclick=e=>{
      for(const edge of builder.edges){
        edge.on=e.currentTarget.id==="rbAll";
        if(edge.blocked)edge.restore=edge.on;
      }
      buildUpdate();
    };
    $("rbFit").onclick=()=>buildFit();$("rbZoom").onclick=()=>buildFit(true);
    setBuilderGrades("road");
    $("rbWorkMode").onchange=()=>{if(builder?.edges)buildUpdate();};
    $("rbAutoGrade").onchange=()=>{if(builder?.edges)buildUpdate();};
    $("rbGrade").onchange=()=>{
      const e=builder.edges[builder.focus];
      e.grade=e.pickedGrade=$("rbGrade").value;buildUpdate();
    };
    $("rbReset").onclick=()=>{
      const v=G.active(builder.edges[builder.focus]);
      if(v.initial){Object.assign(v,v.initial);delete v.initial;buildUpdate();}
    };
    $("rbApply").onclick=buildApply;
  }

