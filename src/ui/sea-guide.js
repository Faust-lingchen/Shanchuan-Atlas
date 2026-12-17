// Manual sailings share the generator's exact cell centres. Guides stay
  // in the editor. Only the verified water geometry enters the document.
  const seaGuide=(()=>{
    let field=null,task=null,steps=new WeakMap();
    const enabled=()=>current()?.kind==="sea"&&$("rtCoast").checked&&!tool;
    const wet=(water,[x,y])=>x>=0&&y>=0&&x<w&&y<h&&!!water.land[Math.floor(y)*w+Math.floor(x)];
    const segment=(water,a,b)=>seaSegment(a,b,water,routePlanner.visitCells);
    function prepare(){
      if(field?.mask===mask&&field.places===studio.places.items&&field.model===model)return field;
      const water={W:w,H:h,land:mask.map(v=>v?0:1)};
      const ocean={W:w,H:h,land:settlementModel.ocean(mask,w,h)};
      const sites=[],ports=new Map();
      for(const {p:o,pt,city} of harbors.calls(water,ocean)){
        const origin=A.point(o.x,o.y);
        const site={pt,origin,o,label:o.name,lake:!ocean.land[Math.floor(pt[1])*w+Math.floor(pt[0])],city};
        const old=ports.get(pt.join());
        if(!old||!old.o.dock&&routeBrush.dist(origin,pt)<routeBrush.dist(old.origin,pt))ports.set(pt.join(),site);
      }
      sites.push(...ports.values());
      sites.sort((a,b)=>a.label.localeCompare(b.label));
      const select=$("rtBerths");
      select.replaceChildren(new Option(sites.length?"选沿岸城市或港口…":"附近没有沿岸城市",""),
        ...sites.map((a,i)=>new Option(a.label+(a.city?" · "+a.city.name:"")+(a.lake?" · 湖泊":""),i)));
      return field={water,ports,sites,places:studio.places.items,mask,model};
    }
    function abort(){
      if(!task)return;
      task.job?.terminate();task=null;
    }
    function clear(){
      abort();field=null;steps=new WeakMap();
      $("rtBerths").replaceChildren();$("rtSeaAssist").hidden=true;
    }
    function pick(p,free){
      const {water,sites}=prepare(),raw=A.point(p.x,p.y);
      if(data.snap&&!free){
        let near,best=13*p.k;
        for(const site of sites){
          if(!studio.places.visible)break;
          const toCity=snapCoord(site.origin,p);
          const assigned=site.city&&hub(site.city)?snapCoord([site.city.x,site.city.y],p):Infinity;
          const d=Math.min(assigned,snapCoord(site.pt,p),toCity<best&&hub(site.o)?toCity:Infinity);
          if(d<best){best=d;near=site;}
        }
        if(near)return near;
        best=10*p.k;
        if(data.visible)for(const line of data.items){
          if(!line.on||line.kind!=="sea")continue;
          for(const pt of [line.points[0],line.points.at(-1)]){
            const d=snapCoord(pt,p);
            if(d<best&&wet(water,pt)){near={pt,label:line.name};best=d;}
          }
        }
        if(near)return near;
        if(!wet(water,raw)){
          const pt=routeSea.berth({water},raw,false,Math.min(24,10*p.k));
          if(pt)return {pt,label:"岸边水域"};
        }
      }
      return {pt:raw,invalid:!wet(water,raw)};
    }
    function describe(pt){
      if(!pt)return "待选择";
      return field.ports.get(pt.join())?.label||(wet(field.water,pt)?"水上节点":"陆地节点");
    }
    function status(){
      if(!enabled())return;
      prepare();
      const line=moving?.work.find(o=>o.id===selected)||current(),pts=line.points;
      $("rtFromSea").textContent=describe(pts[0]);
      $("rtToSea").textContent=task?"正在绕行…":describe(pts.length>1?pts.at(-1):null);
      $("rtBerths").disabled=!!task||!field.sites.length;
      if(!data.draft||armed)return;
      if(task)$("rtStatus").textContent="正在绕开陆地 · 右键撤回";
      else if(hover?.invalid)$("rtStatus").textContent="这里是陆地，请选择水面或沿岸城市";
      else if(hover?.origin)$("rtStatus").textContent="停靠 · "+hover.label+" · 离岸接驳 "+A.distance(routeBrush.dist(hover.origin,hover.pt)*kmStep());
      else if(hover?.blocked)$("rtStatus").textContent="直线经过陆地 · 点击自动绕行";
      else if(!hover?.label)$("rtStatus").textContent=pts.length?describe(pts[0])+" → "+(pts.length>1?describe(pts.at(-1)):"选择下一点"):"点击沿岸城市、港口或水面";
    }
    function panel(){
      const sea=current()?.kind==="sea"&&!tool;
      $("rtSeaAssist").hidden=!sea;
      if(!sea){if(field)clear();return;}
      const on=enabled();
      $("rtSeaPair").hidden=!on;$("rtBerths").hidden=!on||!data.draft||armed;
      if(!on)return;
      prepare();status();
      if(data.draft&&mode==="draw"){
        $("rtHint").textContent=armed?"画笔首尾可吸附沿岸城市。蓝点是停靠点，按住 Alt 暂停吸附。":
          "点城市或蓝点靠岸，也可在水面加途经点。遇到陆地自动绕行，回车完成。";
        if(task)$("rtFinish").disabled=$("rtDone").disabled=true;
      }
    }
    function render(el,body,line,k,hit,all){
      const {sites,ports}=prepare(),pts=line.points;
      let out="";
      const dot=(q,r,fill,stroke,pen)=>'<circle cx="'+q[0]+'" cy="'+q[1]+'" r="'+r/k+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+pen/k+'"/>';
      function mark(site,focus){
        const {pt,origin}=site;
        const color=focus?"#00675f":"#006e9c";
        let body="";
        if(routeBrush.dist(pt,origin)*k>6){
          const d="M"+origin.join(" ")+"L"+pt.join(" ");
          body='<path d="'+d+'" stroke="#fff" stroke-opacity=".85" stroke-width="'+3/k+'"/>'+
            '<path d="'+d+'" stroke="'+color+'" stroke-width="'+1.45/k+'" stroke-dasharray="'+3/k+' '+2/k+'"/>';
        }
        return '<g data-berth="1" fill="none">'+body+dot(pt,focus?5:3.6,color,"#fff",1.6)+dot(pt,focus?1.8:1.1,"#fff","none",0)+'</g>';
      }
      // Only the draft and the hovered stop change with pointer motion.
      // Keep the much larger layer of candidate berths in the DOM.
      const show=!!(all&&data.snap&&studio.places.visible);
      if(field.layer?.parentNode?.parentNode!==el||field.scale!==k||field.show!==show){
        const fixed=show?sites.map(site=>mark(site,false)).join(""):"";
        el.innerHTML=wrap('<g>'+fixed+'</g><g></g>');
        field.layer=el.firstElementChild.lastElementChild;
        field.scale=k;field.show=show;
      }
      const ends=new Set([pts[0]?.join(),pts.at(-1)?.join()]);
      for(const key of ends)if(ports.has(key))out+=mark(ports.get(key),true);
      if(hit?.origin&&!ends.has(hit.pt.join()))out+=mark(hit,true);
      if(hit?.invalid)out+=dot(hit.pt,6,"none","#b02b2c",2);
      field.layer.innerHTML=body+out;
    }
    // Validate the sampled spline as well as the clicked chords. Clamp
    // only unsafe tangents, retaining the other curves and all waypoints.
    function safe(line){
      const {water}=prepare();
      if(!line.points.every(p=>wet(water,p)))return;
      let o=line;
      for(let pass=0;pass<4;pass++){
        const {samples}=A.track(o),cuts=new Set(o.corners);
        let ok=true;
        for(let i=1;i<samples.length;i++)if(!segment(water,samples[i-1],samples[i])){
          ok=false;const j=samples[i][2];
          if(j>1)cuts.add(j-1);
          if(j<o.points.length-1)cuts.add(j);
        }
        if(ok)return o;
        if(!o.smooth)return;
        o=pass>=2||cuts.size===o.corners.length?{...o,smooth:false}:{...o,corners:[...cuts]};
      }
    }
    function suggest(p,free){
      const hit=pick(p,free),last=data.draft?.points.at(-1);
      return last&&!hit.invalid&&!segment(field.water,last,hit.pt)?{...hit,blocked:true}:hit;
    }
    function draw(points,stroke=false){
      const d=data.draft,water=prepare().water;
      if(!d||task)return;
      const from=d.points.length;
      const work=stroke?points:[...d.points,...points];
      const gaps=[];
      for(let i=Math.max(1,from);i<work.length;i++){
        if(!segment(water,work[i-1],work[i]))gaps.push(i);
      }
      function accept(list){
        if(list.length>A.nodes||count()-from+list.length>A.total){
          refresh();return hint("节点过多，请分段绘制。");
        }
        const next=safe({...d,points:list});
        if(!next){
          refresh();return hint("航线会穿过陆地，请在水面补充途经点。");
        }
        const history=steps.get(d.points)||[];
        history.push({from,to:list.length,smooth:d.smooth,corners:d.corners});
        steps.set(list,history);
        data.draft=next;node=list.length-1;hover=null;
        if(stroke){recent=null;finish();return;}
        redraw();metrics();queueSave();
        $("rtStep").disabled=$("rtBack").disabled=$("rtUndo").disabled=false;
        $("rtDone").disabled=$("rtFinish").disabled=list.length<2;
      }
      if(!gaps.length)return accept(work);
      if(gaps.length>64){refresh();return hint("画笔反复跨过海岸，请分段绘制。");}
      const request=task={d,finish:false};
      hover=null;
      function fail(){
        if(task!==request)return;
        abort();refresh();hint("两点之间没有找到连续水路，请检查湖泊与海岸，或改选停靠点。");
      }
      const paths=new Map();
      // Solve only the gaps. A hand-drawn passage on open water stays intact.
      const legs=gaps.map(i=>[work[i-1],work[i]]);
      function done(m){
        if(task!==request||!m.paths)return;
        if(data.draft!==d||!live()||mask!==field?.mask){abort();return;}
        if(m.paths.length!==legs.length)return fail();
        for(let j=0;j<legs.length;j++){
          const [a,b]=legs[j],p=m.paths[j].points.slice();
          if(p.length>1&&segment(water,a,p[1]))p.shift();
          const q=p.at(-2)||a;
          if(segment(water,q,b))p.pop();
          paths.set(gaps[j],p);
        }
        const list=[];
        for(let i=0;i<work.length;i++){
          for(const pt of [...(paths.get(i)||[]),work[i]])if(!list.length||!A.same(list.at(-1),pt))list.push(pt);
        }
        abort();accept(list);
        if(request.finish&&data.draft?.points===list)finish();
      }
      try{
        request.job=routeSea.worker({water,legs,margin:1,plan:"order",pins:legs[0].map(xy=>({xy}))},done,fail);
        $("rtDone").disabled=$("rtFinish").disabled=true;
        if(stroke)$("rtHint").textContent="正在绕开陆地…";
        redraw();metrics();
      }catch(e){fail();}
    }
    function addHit(hit){
      if(task)return;
      if(hit.invalid)return hint("请点在水面或沿岸城市上。");
      const last=data.draft.points.at(-1);
      if(last&&A.same(last,hit.pt))return;
      if(last&&!wet(field.water,last))return hint("上一个节点在陆地上，请先退一点。");
      draw([hit.pt]);
    }
    function brush(pts){
      if(!enabled())return false;
      const {water,ports}=prepare();
      if(!ports.has(pts[0].join())&&!ports.has(pts.at(-1).join()))return false;
      if(!wet(water,pts[0])||!wet(water,pts.at(-1))){
        refresh();hint("请在水面或沿岸城市结束画笔。");return true;
      }
      const path=[];
      for(const p of pts)if(wet(water,p)&&(!path.length||!A.same(p,path.at(-1))))path.push(p);
      if(path.length<2){refresh();hint("请选择两个不同的停靠点。");return true;}
      draw(path,true);return true;
    }
    function undo(){
      if(task){abort();hover=null;refresh();return true;}
      const d=data.draft,history=steps.get(d.points),old=history?.at(-1);
      if(!old||d.points.length!==old.to)return false;
      history.pop();
      const list=d.points.slice(0,old.from);
      steps.set(list,history);data.draft={...d,points:list,smooth:old.smooth,corners:old.corners};
      node=list.length-1;changed();return true;
    }
    function finishLine(){
      if(task){task.finish=true;return false;}
      if(!enabled())return true;
      const d=data.draft,{ports}=prepare(),a=ports.get(d.points[0].join()),b=ports.get(d.points.at(-1).join());
      if(!armed||a||b){
        const o=safe(d);
        if(!o){hint("航线会穿过陆地，请退一点或关闭智能靠岸后自由绘制。");return false;}
        data.draft=o;
      }
      if(a&&b&&a!==b&&d.name===A.fresh("sea",d.id).name)
        data.draft={...data.draft,name:(a.label+" — "+b.label).slice(0,52)};
      return true;
    }
    function bind(){
      $("rtCoast").onchange=()=>{abort();hover=null;refresh();};
      $("rtBerths").onchange=e=>{
        const sel=e.target,id=sel.value;sel.value="";sel.blur();
        if(id===""||!data.draft||!enabled()||armed||task)return;
        if(mode!=="draw"){mode="draw";refresh();}
        const site=prepare().sites[+id];if(site)addHit(site);
      };
    }
    function startAt(port){
      const site=prepare().ports.get(port.dock.join());
      if(site)addHit(site);
    }
    return {startAt,enabled,suggest,addHit,brush,abort,undo,clear,render,bind,panel,status,finishLine,safe,busy:()=>!!task};
  })();
