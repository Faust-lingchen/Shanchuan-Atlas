  // The query owns a temporary overlay. It never modifies the project.
  const Q=routePath;
  let trip=null;
  const tripLine=id=>data.items.find(r=>r.id===id);
  const tripName=o=>[o.ref,o.name].filter(Boolean).join(" · ");
  const tripLength=n=>A.distance(n*kmStep());
  function closeTrip(){
    trip.job?.terminate();trip=null;
    $("routes").classList.remove("rtQuerying");
    $("rqDesk").hidden=true;$("rqPlaces").open=false;
    $("panelScroll").scrollTop=0;
  }
  function openTrip(request=null){
    if(!editing()||tool||pen||moving||data.draft||!data.visible)return;
    const visible=data.items.filter(t=>t.on&&t.kind!=="sea");
    if(!visible.length)return hint("请先显示至少一条公路或铁路。");
    mode="edit";hover=null;node=-1;tool="query";
    routeReview.close();
    const kind=request?.kind||current()?.kind;
    trip={items:data.items,kind:visible.some(o=>o.kind===kind)?kind:visible[0].kind,
      visible,pins:[null,null],active:0,leg:-1};
    $("routes").classList.add("rtQuerying");$("rqDesk").hidden=false;
    $("panelScroll").scrollTop=0;$("rqSearch").value="";
    if(request)trip.pins=request.pins.map(p=>makePin(p.xy,p.name,p.id));
    trip.active=trip.pins[0]?null:0;
    updateTrip();
    if(request)fitTrip();
  }
  function makePin(xy,name,prefer){
    const choices=Q.candidates(trip.visible.filter(o=>o.kind===trip.kind),xy);
    const hit=choices.find(o=>o.id===prefer)||choices[0];
    return hit?{xy,name,choices,hit}:null;
  }
  function pickTrip(xy,name=""){
    if(!trip)return;
    const s=trip;
    if(s.active===null)return hint("先点击面板中的 A 或 B，选择要更换的地点。");
    s.pins[s.active]=makePin(xy,name);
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
    const places=studio.places.items.filter(o=>o.on&&(o.kind==="city"||o.kind==="capital"||o.symbol==="port")&&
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
      s.result=Q.shortest(s.visible,s.kind,a.hit,b.hit);
      if(!s.result){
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
    $("rtStrip").hidden=true;
    for(const button of $("rqMode").children){
      button.setAttribute("aria-pressed",s.kind===button.dataset.travel);
      button.disabled=!s.visible.some(o=>o.kind===button.dataset.travel);
    }
    s.pins.forEach((pin,i)=>{
      const key=i?"B":"A",button=$("rq"+key),select=$("rqLine"+key);
      button.setAttribute("aria-pressed",s.active===i);
      const name=pin?pin.name||"地图选点 "+pin.xy.map(Math.round).join(", "):i?"选择终点":"选择起点";
      button.lastElementChild.textContent=name;button.title=name+" · 点击重新选择";
      select.hidden=!pin;select.replaceChildren();
      if(!pin)return;
      for(const c of pin.choices){
        const o=tripLine(c.id);
        const option=new Option(tripName(o)+" · "+(c.d<.001?"在线上":tripLength(c.d)),c.id);
        option.title=option.text;select.add(option);
      }
      select.value=pin.hit.id;select.title=select.selectedOptions[0]?.text||"";
    });
    $("rqSwap").disabled=!a&&!b;
    $("rqFit").disabled=$("rqClear").disabled=!a&&!b;
    $("rqExample").hidden=exampleLines!==data.items||!!a||!!b;
    const bad=a&&b&&!r;
    $("rqHint").textContent=s.active!==null?"点击地图或选择城市，设置"+(s.active?"终点 B":"起点 A")+"。":
      r?.length===0?"两点接入路网的位置相同，可换一个接入点。":
      "下拉可更换接入线路。点击 A 或 B 可重新选点。";
    $("rqResult").hidden=!r;$("rqBad").hidden=!bad;
    if(!bad)$("rqReason").textContent="";
    if(!r)for(const id of ["rqTotal","rqExtra","rqCount"])$(id).textContent="";
    $("rqSteps").replaceChildren();
    if(bad){
      const suggestion=s.suggestions[0],n=s.suggestions.length;
      $("rqReason").textContent=s.job?"正在查找两侧路网之间的缺口和交点…":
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
      $("rqCount").textContent=r.legs.length+" 段 · "+new Set(r.legs.map(t=>t.o.id)).size+" 条线路";
      r.legs.forEach((leg,i)=>{
        const el=document.createElement("button");el.type="button";el.dataset.leg=i;
        const number=document.createElement("i"),name=document.createElement("b"),len=document.createElement("span"),note=document.createElement("small");
        number.textContent=i+1;name.textContent=tripName(leg.o);len.textContent=tripLength(leg.length);
        note.textContent=(leg.end>leg.from?"正向":"反向")+"　累计 "+tripLength(leg.cumulative);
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
    const theme=i=>active<0||active===i?"#096285":"#7799a8";
    for(const l of legs)body+=stroke(l.d,"#fffdf2",10);
    legs.forEach((l,i)=>{body+=stroke(l.d,theme(i),6.4,'data-itinerary-leg="'+(i+1)+'" data-route-id="'+l.o.id+'"');});
    legs.forEach((l,i)=>{
      if(i)body+=circle(l.p,"#fffbe7",4,theme(i),2.4);
      if(l.length*k<44)return;
      const n=output?1:Math.min(12,Math.max(1,Math.floor(l.length*k/130)));
      for(let j=0;j<n;j++){
        const {pt,angle}=W.index(l.o).at(l.m0+(l.m1-l.m0)*(j+.5)/n);
        body+='<g transform="translate('+pt.join(" ")+') rotate('+(angle+(l.end<l.from?180:0))+') scale('+1/k+')">'+
          '<circle r="7" fill="'+theme(i)+'"/><path d="M-2 -3.5L2 0L-2 3.5" stroke="white" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></g>';
      }
    });
    if(behind)return body+"</g>";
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
    const request={kind:trip.kind,pins:trip.pins.map(p=>({xy:p.xy,name:p.name,id:p.hit.id})),suggestion:trip.suggestions[0]};
    stopTool();openNetwork(request);
  }
  function bindTrip(){
    $("rqOpen").onclick=()=>openTrip();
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
      trip.pins=[makePin(o.points[rail?1:2],"",o.id),makePin(end.points[9],"",end.id)];
      trip.active=null;updateTrip();fitTrip();
    };
    for(const button of $("rqMode").children)button.onclick=()=>{
      if(trip.kind===button.dataset.travel)return;
      trip.kind=button.dataset.travel;
      trip.pins=trip.pins.map(p=>p&&makePin(p.xy,p.name));
      updateTrip();
    };
    for(const [i,letter] of ["A","B"].entries()){
      $("rq"+letter).onclick=()=>{trip.active=i;tripPanel();};
      $("rqLine"+letter).onchange=e=>{
        const p=trip.pins[i];p.hit=p.choices.find(c=>c.id===+e.target.value);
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

