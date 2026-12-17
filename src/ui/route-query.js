  // The query owns a temporary overlay. It never modifies the project.
  const Q=routePath;
  let trip=null;
  const tripLine=id=>data.items.find(r=>r.id===id);
  const tripName=o=>[o.ref,o.name].filter(Boolean).join(" · ");
  const tripLength=n=>A.distance(n*kmStep());
  const modeInk={road:"#af591e",rail:"#394e84",sea:"#097975",transfer:"#945226"};
  const travelTime=n=>{
    const m=Math.round(n);
    return (m>=60?Math.floor(m/60)+" h ":"")+(m%60)+" min";
  };
  function closeTrip(){
    trip.job?.terminate();trip=null;
    $("routes").classList.remove("rtQuerying");
    $("rqDesk").hidden=true;$("rqPlaces").open=false;
    $("panelScroll").scrollTop=0;
  }
  function openTrip(request=null){
    if(!editing()||tool||pen||moving||data.draft||!data.visible)return;
    const visible=data.items.filter(t=>t.on);
    if(!visible.length)return hint("请先显示一条公路、铁路或航线。");
    mode="edit";hover=null;node=-1;tool="query";
    routeReview.close();
    const kind=request?.kind||(new Set(visible.map(o=>o.kind)).size>1?"mixed":visible[0].kind);
    trip={items:data.items,kind:kind==="mixed"||visible.some(o=>o.kind===kind)?kind:visible[0].kind,
      visible,pins:[null,null],active:0,leg:-1};
    $("rqPolicy").value=request?.policy||"fast";
    $("routes").classList.add("rtQuerying");$("rqDesk").hidden=false;
    $("panelScroll").scrollTop=0;$("rqSearch").value="";
    if(request)trip.pins=request.pins.map(p=>makePin(p.xy,p.name,p.id,p.locked));
    trip.active=trip.pins.includes(null)?trip.pins.indexOf(null):null;
    updateTrip();
    if(request)fitTrip();
  }
  function makePin(xy,name,prefer,locked=false){
    const mixed=trip.kind==="mixed";
    if(mixed)trip.ctx??=Q.interchanges(trip.visible,studio.places.items,{W:w,H:h,land:mask});
    const choices=mixed?Q.access(trip.visible,xy,trip.ctx):Q.candidates(trip.visible.filter(o=>o.kind===trip.kind),xy);
    const hit=choices.find(o=>o.id===prefer)||choices[0];
    return hit?{xy,name,choices,hit,locked:locked&&hit.id===prefer}:null;
  }
  function pickTrip(xy,name=""){
    if(!trip)return;
    const s=trip;
    if(s.active===null)return hint("先点击面板中的 A 或 B，选择要更换的地点。");
    s.pins[s.active]=makePin(xy,name);
    if(!s.pins[s.active])return hint("当前没有可接入的车站或码头。请检查终点与车站设置。");
    s.active=s.pins.indexOf(null);if(s.active<0)s.active=null;
    $("rqPlaces").open=false;$("rqSearch").value="";
    updateTrip();
  }
  function mapTrip(p){
    if(trip.active===null){
      const i=trip.pins.findIndex(q=>snapCoord(q.hit.pt,p)<15*p.k);
      if(i>=0){trip.active=i;return tripPanel();}
    }
    let best=10*p.k,place;
    for(const o of studio.places.items){
      if(!hub(o))continue;
      const d=Math.hypot(o.x-p.x,o.y-p.y);
      if(d<best){best=d;place=o;}
    }
    if(place)pickTrip(A.point(place.x,place.y),place.name);
    else pickTrip(A.point(p.x,p.y));
  }
  function tripCities(){
    const el=$("rqCities");el.replaceChildren();
    if(!trip||!$("rqPlaces").open)return;
    const filter=$("rqSearch").value.trim().toLowerCase();
    const places=studio.places.items.filter(o=>o.on&&(o.kind==="city"||o.kind==="capital"||(o.kind==="port"||o.symbol==="port"))&&
      (o.name+" "+(o.alias||"")).toLowerCase().includes(filter));
    if(!places.length)el.textContent=filter?"没有匹配的地点。":"暂无城市或港口，可直接点击地图选点。";
    for(const o of places.slice(0,100)){
      const b=document.createElement("button");b.type="button";
      b.textContent=o.name+" · "+Math.round(o.x)+", "+Math.round(o.y);b.title=[o.name,o.alias].filter(Boolean).join(" / ");
      b.onclick=()=>pickTrip(A.point(o.x,o.y),o.name);el.append(b);
    }
    if(places.length>100)el.append("显示前 100 项，输入名称可缩小范围。");
  }
  function updateTrip(){
    if(!trip)return;
    const s=trip,[a,b]=s.pins;
    s.job?.terminate();s.job=null;s.leg=-1;s.result=null;s.suggestions=[];s.scanError=false;
    if(a&&b){
      const mixed=s.kind==="mixed";
      const gates=p=>p.locked?[p.hit]:p.choices.filter(c=>Math.abs(c.d-p.choices[0].d)<1e-6);
      if(mixed){
        const starts=gates(a),ends=gates(b);
        a.hit=starts[0];b.hit=ends[0];
        s.result=Q.shortest(s.visible,s.kind,a.hit,b.hit,{ctx:s.ctx,starts,ends,step:kmStep(),policy:$("rqPolicy").value});
        if(s.result){a.hit=s.result.origin;b.hit=s.result.destination;}
      }else s.result=Q.shortest(s.visible,s.kind,a.hit,b.hit);
      if(!s.result&&!mixed&&s.kind!=="sea"){
        let job;
        try{
          job=N.scan(s.visible.filter(o=>o.kind===s.kind),4,rows=>{
            if(trip!==s||s.job!==job||s.items!==data.items)return;
            s.job=null;s.scanError=!!rows.error;
            if(!rows.error)s.suggestions=Q.diagnosis(rows,a.hit,b.hit);
            tripPanel();redraw();
          });
          s.job=job;
        }catch{s.scanError=true;}
      }
    }
    refresh();
  }
  function tripPanel(){
    const s=trip,[a,b]=s.pins,r=s.result;
    const mixed=s.kind==="mixed";
    $("rqMixed").hidden=!mixed;
    $("rqMetric").textContent=mixed?"行程里程":"最短里程";
    $("rqHelp").textContent=mixed?"起终点默认就近接入。公路可沿线选点，铁路和航线仅在车站和码头上下。彩色圆环表示换乘，虚线表示接驳。":"仅沿可见的同类线路双向通行。距路网的直线距离单列，里程只计入实际走过的路段。";
    $("rtStrip").hidden=true;
    for(const button of $("rqMode").children){
      button.setAttribute("aria-pressed",s.kind===button.dataset.travel);
      button.disabled=button.dataset.travel!=="mixed"&&!s.visible.some(o=>o.kind===button.dataset.travel);
    }
    s.pins.forEach((pin,i)=>{
      const key=i?"B":"A",button=$("rq"+key),select=$("rqLine"+key);
      button.setAttribute("aria-pressed",s.active===i);
      const name=pin?pin.name||"地图选点 "+pin.xy.map(Math.round).join(", "):i?"选择终点":"选择起点";
      button.lastElementChild.textContent=name;button.title=name+" · 点击重新选择";
      select.hidden=!pin;select.replaceChildren();
      if(!pin)return;
      if(mixed)select.add(new Option("自动接入 · "+tripName(tripLine(pin.hit.id)),"auto"));
      for(const c of pin.choices){
        const o=tripLine(c.id);
        const option=new Option((mixed?A.kinds[o.kind][0]+" · ":"")+tripName(o)+" · "+(c.d<.001?"在线上":tripLength(c.d)),c.id);
        option.title=option.text;select.add(option);
      }
      select.value=mixed&&!pin.locked?"auto":pin.hit.id;select.title=select.selectedOptions[0]?.text||"";
    });
    $("rqSwap").disabled=!a&&!b;
    $("rqFit").disabled=$("rqClear").disabled=!a&&!b;
    $("rqExample").hidden=s.kind==="sea"||exampleLines!==data.items||!!a||!!b;
    const bad=a&&b&&!r;
    $("rqHint").textContent=s.active!==null?"点击地图或选择城市，设置"+(s.active?"终点 B":"起点 A")+"。":
      r?.length===0?"两点接入路网的位置相同，可换一个接入点。":
      "下拉可更换接入线路。点击 A 或 B 可重新选点。";
    $("rqResult").hidden=!r;$("rqBad").hidden=!bad;
    $("rqInspect").hidden=s.kind==="sea"||mixed&&!s.visible.some(o=>o.kind!=="sea");
    if(!bad)$("rqReason").textContent="";
    if(!r)for(const id of ["rqTotal","rqExtra","rqCount"])$(id).textContent="";
    $("rqSteps").replaceChildren();
    if(bad){
      const suggestion=s.suggestions[0],n=s.suggestions.length;
      $("rqReason").textContent=mixed?"两地之间没有可换乘的通路。请检查车站是否与公路共用节点、航线端点是否接入港口，或更换接入线路。":s.kind==="sea"?"两处停靠点之间没有可用航线。只有端点重合的航线可以换乘。":s.job?"正在查找两侧路网之间的缺口和交点…":
        s.scanError?"当前路网过密，建议缩小检查范围。":
        suggestion?"可复查 "+n+" 处连接。先看 "+netName(suggestion.r.a.id)+" 与 "+netName(suggestion.r.b.id)+" 的"+
          (suggestion.type==="gap"?"端点缺口（"+tripLength(suggestion.r.d)+"）。":"交点。确认前请核对是否为立交。"):
          "在 4 格内没有找到能连通两侧的缺口或交点组合。可更换接入线路，或到路网检查扩大范围。";
      $("rqInspect").disabled=!!s.job;
      $("rqInspect").textContent=suggestion?"定位并复查":"打开路网检查";
    }
    if(r){
      $("rqTotal").textContent=tripLength(r.length);
      const off=(a.hit.d>.001||b.hit.d>.001)?"距路网　A "+tripLength(a.hit.d)+"　B "+tripLength(b.hit.d):"起终点均在路网上";
      $("rqExtra").textContent=off+"\n两地直线距离 "+tripLength(Math.hypot(a.xy[0]-b.xy[0],a.xy[1]-b.xy[1]));
      if(mixed)$("rqExtra").textContent="预计 "+travelTime(r.minutes)+" · 换乘 "+r.changes+" 次\n"+$("rqExtra").textContent;
      const rides=r.legs.filter(t=>!t.transfer);
      $("rqCount").textContent=rides.length+" 段 · "+new Set(rides.map(t=>t.o.id)).size+" 条线路";
      r.legs.forEach((leg,i)=>{
        const el=document.createElement("button");el.type="button";el.dataset.leg=i;
        const number=document.createElement("i"),name=document.createElement("b"),len=document.createElement("span"),note=document.createElement("small");
        number.textContent=i+1;name.textContent=tripName(leg.o);len.textContent=tripLength(leg.length);
        note.textContent=(leg.end>leg.from?"正向":"反向")+"　累计 "+tripLength(leg.cumulative);
        if(mixed){
          el.dataset.mode=leg.o.kind;el.style.setProperty("--trip-ink",modeInk[leg.o.kind]);
          note.textContent=travelTime(leg.minutes)+" · "+note.textContent;
          name.textContent=leg.transfer?A.kinds[leg.fromKind][0]+" → "+A.kinds[leg.toKind][0]:
            A.kinds[leg.o.kind][0]+" · "+tripName(leg.o);
          if(leg.transfer){
            number.textContent="⇄";len.textContent=travelTime(leg.minutes);
            note.textContent=(leg.name||leg.p.map(Math.round).join(", "))+" · "+(leg.length?"接驳 "+tripLength(leg.length):"同点换乘");
          }else number.textContent=rides.indexOf(leg)+1;
        }
        el.setAttribute("aria-pressed",s.leg===i);el.title=name.textContent+" · 点击定位";
        el.append(number,name,len,note);
        el.onclick=()=>fitTrip(s.leg===i?-1:i);
        $("rqSteps").append(el);
      });
    }
    stage.style.cursor=s.active===null?"grab":"crosshair";
  }
  function fitTrip(index=-1){
    const s=trip;if(!s)return;
    const leg=s.result?.legs[index];
    s.leg=leg?index:-1;
    let x0=w,y0=h,x1=0,y1=0;
    const add=(x,y,X=x,Y=y)=>{x0=Math.min(x0,x);x1=Math.max(x1,X);y0=Math.min(y0,y);y1=Math.max(y1,Y);};
    if(leg)add(...leg.box);
    else{
      for(const v of s.pins)if(v){add(...v.hit.pt);add(...v.xy);}
      for(const l of s.result?.legs||[])add(...l.box);
      if(s.suggestions.length)add(...s.suggestions[0].r.pt);
    }
    if(x0>x1)return;
    const k=Math.min((stage.clientWidth-26)/w,(stage.clientHeight-26)/h);
    const height=stage.clientHeight,usable=Math.max(height*.4,height-150);
    zoom=clamp(Math.min(.74*stage.clientWidth/(x1-x0+1),usable/(y1-y0+1))/k,.5,48);
    left=(w-x1-x0)*k*zoom/2;topY=(h-y1-y0)*k*zoom/2;
    applyZoom();paint();redraw();
    for(const b of $("rqSteps").children)b.setAttribute("aria-pressed",+b.dataset.leg===s.leg);
  }
  function tripOverlay(k,output=false,behind=false){
    const {pins,result,leg,suggestions}=trip,legs=behind||output?result?.legs||[]:[];
    const active=output?-1:leg,stroke=(d,color,width,extra="")=>'<path d="'+d+'" stroke="'+color+'" stroke-width="'+width/k+'" fill="none" stroke-linecap="round" stroke-linejoin="round" '+extra+'/>';
    const circle=(p,c,r,edge="#fffffa",line=2)=>'<circle cx="'+p[0]+'" cy="'+p[1]+'" r="'+r/k+'" fill="'+c+'" stroke="'+edge+'" stroke-width="'+line/k+'"/>';
    let body=behind||output?'<g id="route-itinerary">':'<g id="route-stops">';
    const theme=i=>active<0||active===i?result?.mixed?modeInk[legs[i].o.kind]:"#096285":"#7799a8";
    for(const l of legs)body+=stroke(l.d,"#fffdf2",10);
    legs.forEach((l,i)=>{body+=stroke(l.d,theme(i),l.transfer?3.5:6.4,
      'data-itinerary-leg="'+(i+1)+'" data-route-id="'+l.o.id+'" data-mode="'+l.o.kind+'"'+(l.transfer?' stroke-dasharray="'+5/k+' '+4/k+'"':""));});
    legs.forEach((l,i)=>{
      if(l.transfer){
        for(const pt of l.length?[l.p,l.q]:[l.p])body+=circle(pt,"#fffbea",6,theme(i),2.5)+circle(pt,theme(i),2,"none",0);
        return;
      }
      if(i&&!legs[i-1].transfer)body+=circle(l.p,"#fffbe7",4,theme(i),2.4);
      if(l.length*k<44)return;
      const n=output?1:Math.min(12,Math.max(1,Math.floor(l.length*k/130)));
      for(let j=0;j<n;j++){
        const {pt,angle}=W.index(l.o).at(l.m0+(l.m1-l.m0)*(j+.5)/n);
        body+='<g transform="translate('+pt.join(" ")+') rotate('+(angle+(l.end<l.from?180:0))+') scale('+1/k+')">'+
          '<circle r="7" fill="'+theme(i)+'"/><path d="M-2 -3.5L2 0L-2 3.5" stroke="white" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></g>';
      }
    });
    if(behind)return body+"</g>";
    if(!output&&result?.mixed){
      result.legs.forEach((l,i)=>{
        if(!l.transfer)return;
        for(const pt of l.length>22/k?[l.p,l.q]:[l.p]){
          const color=active<0||active===i?modeInk.transfer:"#7799a8";
          body+=circle(pt,"none",9.5,"#fffffa",4)+circle(pt,"none",9.5,color,2);
        }
      });
    }
    if(!output&&suggestions.length){
      const {r}=suggestions[0];
      body+=circle(r.pt,"#f6bd4a",7,"#7b3b06")+circle(r.pt,"none",11);
    }
    pins.forEach((p,i)=>{
      if(!p)return;
      const c=i?"#b54a24":"#087369",q=p.hit.pt;
      if(!output&&p.hit.d*k>4){
        const d="M"+p.xy.join(" ")+"L"+q.join(" ");
        body+=stroke(d,"#fffffa",4)+stroke(d,c,2,'stroke-dasharray="'+4/k+' '+4/k+'"')+circle(p.xy,c,4);
      }
      const offset=i?1:-1,dx=pins.every(Boolean)&&Math.hypot(pins[0].hit.pt[0]-pins[1].hit.pt[0],pins[0].hit.pt[1]-pins[1].hit.pt[1])*k<36?offset*16:0;
      const dy=q[1]*k<40?23:-23;
      const tx=clamp(q[0]+dx/k,12/k,Math.max(12/k,w-12/k)),ty=clamp(q[1]+dy/k,12/k,Math.max(12/k,h-12/k));
      body+=stroke("M"+q.join(" ")+"L"+tx+" "+ty,c,2.5)+circle(q,c,4.4);
      body+=circle([tx,ty],c,11)+
        '<text x="'+tx+'" y="'+ty+'" dy=".35em" text-anchor="middle" fill="#fff" font-family="Times New Roman,serif" font-weight="bold" font-size="'+14/k+'">'+(i?"B":"A")+'</text>';
    });
    return body+"</g>";
  }
  const hasTrip=()=>!!(live()&&trip?.items===data.items&&trip.result?.length>0);
  const tripSVG=()=>hasTrip()?wrap(tripOverlay(1200/Math.max(w,h),true)):"";
  const tripCSV=()=>{if(hasTrip())Q.csv(trip,kmStep());};
  function inspectTrip(){
    if(!trip||trip.job||!trip.pins.every(Boolean))return;
    const request={kind:trip.kind,policy:$("rqPolicy").value,pins:trip.pins.map(p=>({xy:p.xy,name:p.name,id:p.hit.id,locked:p.locked})),suggestion:trip.suggestions[0]};
    stopTool();openNetwork(request);
  }
  function bindTrip(){
    $("rqOpen").onclick=()=>openTrip();
    $("rqPolicy").onchange=e=>{e.target.blur();updateTrip();};
    $("rqSpeeds").textContent=Object.values(F.grades).flatMap(group=>Object.entries(group).map(([k,[name]])=>name+" "+Q.speeds[k])).join(" · ")+" km/h";
    $("rqExit").onclick=()=>{stopTool();refresh();};
    $("rqClear").onclick=()=>{trip.pins=[null,null];trip.active=0;$("rqPlaces").open=false;updateTrip();};
    $("rqSwap").onclick=()=>{trip.pins.reverse();trip.active=trip.pins.includes(null)?trip.pins.indexOf(null):null;updateTrip();};
    $("rqFit").onclick=()=>fitTrip();
    $("rqInspect").onclick=inspectTrip;
    $("rnReturn").onclick=()=>{
      const request=check?.request;
      if(!request||proposal)return;
      stopTool();openTrip(request);
    };
    $("rqExample").onclick=()=>{
      if(!trip||exampleLines!==data.items)return;
      const rail=trip.kind==="rail",o=data.items[rail?1:0],end=data.items[rail?1:3];
      trip.pins=trip.kind==="mixed"?[makePin(o.points[2],"",o.id),makePin(data.items[2].points.at(-1),"",data.items[2].id)]:
        [makePin(o.points[rail?1:2],"",o.id),makePin(end.points[9],"",end.id)];
      trip.active=null;updateTrip();fitTrip();
    };
    for(const button of $("rqMode").children)button.onclick=()=>{
      if(trip.kind===button.dataset.travel)return;
      trip.kind=button.dataset.travel;
      trip.pins=trip.pins.map(p=>p&&makePin(p.xy,p.name));
      if(trip.pins.includes(null))trip.active=trip.pins.indexOf(null);
      updateTrip();
    };
    for(const [i,letter] of ["A","B"].entries()){
      $("rq"+letter).onclick=()=>{trip.active=i;tripPanel();};
      $("rqLine"+letter).onchange=e=>{
        const p=trip.pins[i];p.locked=e.target.value!=="auto";
        p.hit=p.locked?p.choices.find(c=>c.id===+e.target.value):p.choices[0];
        trip.active=trip.pins.includes(null)?trip.pins.indexOf(null):null;
        e.target.blur();updateTrip();
      };
    }
    $("rqSearch").oninput=tripCities;
    $("rqSearch").onkeydown=e=>{if(e.key==="Escape"){e.stopPropagation();$("rqPlaces").open=false;e.target.blur();}};
    $("rqPlaces").ontoggle=()=>{
      if(!trip||!$("rqPlaces").open)return;
      if(trip.active===null){trip.active=0;tripPanel();}
      tripCities();
    };
  }

