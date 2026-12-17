// Coordinates and print sizes stay in map units. Preview text may use a smaller unit.
const placeArt=(()=>{
  const types={
    city:["城市","settlement",18,"#202e36",1,0,"M3 21h18M5 21V8h6v13m0-17h8v17M8 12v2m7-6v2m0 4v2"],
    capital:["首都","settlement",22,"#672e26",2,0,"M12 3l2.8 5.8 6.4.9-4.6 4.5 1.1 6.4-5.7-3-5.7 3 1.1-6.4-4.6-4.5 6.4-.9Z"],
    landmark:["地标","facility",17,"#57442b",1,0,"M12 22S4 14 4 9a8 8 0 1 1 16 0c0 5-8 13-8 13ZM15 9a3 3 0 1 0-6 0 3 3 0 0 0 6 0Z"],
    port:["港口","facility",18,"#135471",1,0,"M12 8v13M7 11h10M3 13q1 7 9 8 8-1 9-8m-18 0 3 2m15-2-3 2M15 5a3 3 0 1 0-6 0 3 3 0 0 0 6 0Z"],
    airport:["机场","facility",18,"#314b69",1,0,"M11 3q1-2 2 0l1 6 8 5v2l-8-2-1 5 3 2-4-1-4 1 3-2-1-5-8 2v-2l8-5Z"],
    ruin:["遗址","facility",17,"#784a32",1,0,"M2 21h20M5 18V10m7 8v-8m7 8v-8M2 8l10-5 10 5Z"],
    peak:["山峰","terrain",16,"#422d29",1,0,"M2 20 12 3l10 17ZM8 11l3 2 3-3 3 3"],
    island:["岛屿","terrain",18,"#293d38",2,0,"M3 16q2-9 7-9 4 0 5 3t6 6ZM3 20h18"],
    range:["山脉","terrain",24,"#53372d",7,-20,"M2 19 10 5l5 9 3-5 4 10ZM7 10l3 2 3-2"],
    river:["河流","water",16,"#0c527b",4,16,"M3 19Q5 12 12 12T21 4M4 12Q5 6 9 6m6 13q4 0 5-6"],
    sea:["海洋","water",30,"#16476c",12,-8,"M2 8q2 3 5 0t5 0 5 0 5 0M2 15q2 3 5 0t5 0 5 0 5 0"],
    lake:["湖泊","water",17,"#164b78",2,0,"M7 6q7-5 9 2t5 7q1 6-9 5T3 13Z"],
    strait:["海峡","water",17,"#16476c",5,12,"M3 3q9 7 0 18M21 3q-9 9 0 18M9 12h6"],
    region:["区域","region",30,"#433426",9,0,"M3 5l6-2 6 3 6-2v15l-6 2-6-3-6 2ZM9 4v14m6-12v14"]
  };
  const symbols={auto:"跟随类别",dot:"圆点 · 城市",star:"五角星 · 首都",ring:"双圈 · 中心城市",town:"方块 · 聚落",port:"船锚 · 港口",ruin:"遗址",airport:"机场",none:"只显示文字"};
  const fonts={serif:"Times New Roman,SimSun,Songti SC,serif",sans:"Arial,Microsoft YaHei UI,sans-serif",kai:"Georgia,KaiTi,STKaiti,serif"};
  // Allow a local family name only. Never insert a CSS rule, URL or external font.
  const family=s=>typeof s==="string"&&/^[\p{L}\p{N} ._-]{1,48}$/u.test(s)?s.trim():"";
  const face=o=>(family(o.family)?"'"+family(o.family)+"',":"")+fonts[o.font];
  const groups={settlement:"城市与首都",facility:"地标与设施",terrain:"山地与岛屿",water:"水域地名",region:"区域名称",
    isothermOverlay:"等温线",gridOverlay:"经纬网",flowOverlay:"风向与洋流"};
  const blends={normal:"正常",multiply:"正片叠底",screen:"滤色",overlay:"叠加","soft-light":"柔光"};
  const facility=k=>types[k]?.[1]==="facility";
  const point=k=>facility(k)||["city","capital","peak","island"].includes(k);
  const unit=()=>Math.max(w,h)/1440;
  const fmt=t=>+t.toFixed(3);
  const esc=s=>s.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
  const clean=(s,n)=>typeof s==="string"?s.replace(/[\u0000-\u001f\u007f]/g," ").slice(0,n):"";
  const color=(s,d)=>typeof s==="string"&&/^#[\da-f]{6}$/i.test(s)?s:d;
  function make(o={}){
    const kind=typeof o.kind==="string"&&Object.hasOwn(types,o.kind)?o.kind:"city";
    const [,,size,ink,gap,bend]=types[kind];
    const site=kind==="capital"&&o.siteRole==="capital"||kind==="city"&&["city","centre"].includes(o.siteRole);
    const key=s=>typeof s==="string"&&/^[a-zA-Z0-9_-]{1,64}$/.test(s);
    const bindings={};
    if((kind==="city"||kind==="capital")&&key(o.townKey))bindings.townKey=o.townKey;
    if(kind==="port"){
      if(key(o.portOf))bindings.portOf=o.portOf;
      if(Array.isArray(o.dock)&&o.dock.length===2&&o.dock.every(Number.isFinite)&&
          Number.isInteger(o.dock[0]-.5)&&Number.isInteger(o.dock[1]-.5)&&
          o.dock[0]>0&&o.dock[1]>0&&o.dock[0]<w&&o.dock[1]<h&&
          Math.abs(o.x-o.dock[0])+Math.abs(o.y-o.dock[1])===1)bindings.dock=o.dock.slice();
    }
    return {kind,...bindings,...(site?{siteRole:o.siteRole,siteLocked:o.siteLocked===true}:{}),...((kind==="city"||kind==="capital")&&Number.isSafeInteger(o.popTarget)&&o.popTarget>=0&&o.popTarget<=1e11?{popTarget:o.popTarget}:{}),
      family:family(o.family),symbol:facility(kind)&&kind!=="landmark"?kind:typeof o.symbol==="string"&&Object.hasOwn(symbols,o.symbol)?o.symbol:"auto",autoHalo:o.autoHalo===true,name:clean(o.name,48),alias:clean(o.alias,60),x:numIn(o.x,0,w-.01,0),y:numIn(o.y,0,h-.01,0),
      dx:numIn(o.dx,-w,w,0),dy:numIn(o.dy,-h,h,0),manual:o.manual===true,
      size:numIn(o.size,9,64,size),color:color(o.color,ink),halo:color(o.halo,"#fffbed"),width:numIn(o.width,0,6,2.5),
      gap:numIn(o.gap,0,24,gap),bend:numIn(o.bend,-80,80,bend),angle:numIn(o.angle,-90,90,0),
      font:typeof o.font==="string"&&Object.hasOwn(fonts,o.font)?o.font:"serif",bold:typeof o.bold==="boolean"?o.bold:!["river","sea","lake","strait"].includes(kind),
      min:[1,1.5,2,4].includes(o.min)?o.min:0,peak:o.peak!==false,snap:o.snap!==false,on:o.on!==false};
  }
  function newStack(list){
    const ids=Object.keys(groups);
    // Pre-6.5 stacks have no facilities. Keep the existing order and all layer properties.
    if(Array.isArray(list)&&list.length===ids.length-1&&!list.some(l=>l?.id==="facility")){
      list=list.slice();list.splice(list.findIndex(l=>l?.id==="settlement")+1,0,{id:"facility"});
    }
    const valid=Array.isArray(list)&&list.length===ids.length&&new Set(list.map(t=>t?.id)).size===ids.length&&
      list.every(t=>typeof t?.id==="string"&&Object.hasOwn(groups,t.id));
    return (valid?list:ids.map(id=>({id}))).map(l=>({id:l.id,on:l.on!==false,locked:l.locked===true,
      opacity:numIn(l.opacity,0,100,100),blend:typeof l.blend==="string"&&Object.hasOwn(blends,l.blend)?l.blend:"normal"}));
  }
  // Estimate a readable quadratic arc from a window around the nearest river segment.
  function follow(o,rivers,force=false){
    let best=force?Infinity:Math.max(14*unit(),10*w/canvas.getBoundingClientRect().width);
    let found;
    for(const r of rivers){
      const p=r.path;
      for(let i=1;i<p.length;i++){
        const [x,y]=p[i-1],vx=p[i][0]-x,vy=p[i][1]-y;
        const t=clamp(((o.x-x)*vx+(o.y-y)*vy)/(vx*vx+vy*vy||1),0,1);
        const X=x+vx*t,Y=y+vy*t,d=Math.hypot(o.x-X,o.y-Y);
        if(d<best){best=d;found={p,i,x:X,y:Y};}
      }
    }
    if(!found)return false;
    const {p,i,x,y}=found;
    function sample(j,step){
      let a=x,b=y,len=Math.max(34,Array.from(o.name).length*(o.size+o.gap)*.56)*unit();
      for(;j>=0&&j<p.length;j+=step){
        const [c,d]=p[j],dist=Math.hypot(c-a,d-b);
        if(dist>=len)return [a+(c-a)*len/dist,b+(d-b)*len/dist];
        len-=dist;a=c;b=d;
      }
      return [a,b];
    }
    let a=sample(i-1,-1),b=sample(i,1);
    if(a[0]>b[0])[a,b]=[b,a];
    const theta=Math.atan2(b[1]-a[1],b[0]-a[0]),span=Math.hypot(b[0]-a[0],b[1]-a[1]);
    const sag=((x-a[0])*Math.sin(theta)-(y-a[1])*Math.cos(theta));
    o.angle=Math.round(theta*180/Math.PI);o.bend=clamp(Math.round(sag*200/(span||1)),-55,55);
    o.x=clamp(x,0,w-.01);o.y=clamp(y,0,h-.01);return true;
  }
  // A bounded flood fill rejects ocean and open coastlines. Repeated edge
  // erosion leaves a point with maximal clearance inside the lake.
  function lakeCentre(o){
    const start=Math.floor(o.y)*w+Math.floor(o.x);
    if(mask[start])return false;
    const pond=new Set([start]),edge=[];
    for(const i of pond){
      if(pond.size>40000||i<w||i>=w*(h-1)||i%w===0||i%w===w-1)return false;
      let shore=false;
      for(const k of [i-1,i+1,i-w,i+w]){
        if(mask[k])shore=true;else pond.add(k);
      }
      if(shore)edge.push(i);
    }
    for(const i of edge)pond.delete(i);
    let best=start;
    for(let front=edge;front.length;){
      let next=[],dist=Infinity;
      for(const i of front){
        const d=Math.hypot(i%w-o.x,Math.floor(i/w)-o.y);
        if(d<dist){best=i;dist=d;}
        for(const k of [i-1,i+1,i-w,i+w])if(pond.delete(k))next.push(k);
      }
      front=next;
    }
    o.x=best%w+.5;o.y=Math.floor(best/w)+.5;return true;
  }
  // Try short, gently bending transects around the anchor. Score high
  // terrain for ranges, and a continuous water corridor for straits.
  function align(o){
    if(o.kind==="river")return follow(o,model.rivers);
    if(o.kind==="lake")return lakeCentre(o);
    const land=o.kind==="range";
    if(!land&&o.kind!=="strait")return true;
    if(!!mask[Math.floor(o.y)*w+Math.floor(o.x)]!==land)return false;
    const span=clamp(measure(o).half,28*unit(),150*unit());
    let best=-Infinity,chosen;
    for(let angle=-88;angle<=88;angle+=4){
      const cs=Math.cos(angle*Math.PI/180),sn=Math.sin(angle*Math.PI/180);
      for(const bend of [0,15,-15,30,-30,45,-45]){
        let score=-Math.abs(bend)*.025-Math.abs(angle)*.001;
        for(let j=-9;j<=9;j++){
          const s=j/9,x=span*s,y=span*s*s*bend/100;
          const px=Math.floor(o.x+x*cs-y*sn),py=Math.floor(o.y+x*sn+y*cs);
          if(px<0||px>=w||py<0||py>=h){score-=6;continue;}
          const i=py*w+px;
          if(!!mask[i]!==land){score-=5;continue;}
          if(land)score+=Math.log1p(model.meters[i]/160);
          else{
            score+=1;
            for(const side of [-1,1]){
              for(let k=1;k<=6;k++){
                const dx=Math.floor(px-side*sn*k*span/4),dy=Math.floor(py+side*cs*k*span/4);
                if(dx<0||dx>=w||dy<0||dy>=h)break;
                if(mask[dy*w+dx]){score+=1/k;break;}
              }
            }
          }
        }
        if(score>best){best=score;chosen={angle,bend};}
      }
    }
    if(best<=0)return false;
    Object.assign(o,chosen);return true;
  }
  const ctxText=document.createElement("canvas").getContext("2d");
  function measure(o,u=unit()){
    const size=o.size*u,rad=o.angle*Math.PI/180,cs=Math.cos(rad),sn=Math.sin(rad);
    const alias=o.alias.trim(),peak=o.kind==="peak"&&o.peak?Math.round(model.meters[Math.floor(o.y)*w+Math.floor(o.x)])+" m":"";
    const sub=[alias,peak].filter(Boolean).join(" · ");
    const lines=[o.name.trim(),sub].filter(Boolean).map((text,i)=>{
      const fs=i?size*.69:size,gap=i?Math.min(1.2,o.gap)*u:o.gap*u;
      // Measure at a fixed em to avoid rounding small type on reduced maps.
      ctxText.font=(o.bold?"bold ":"")+"100px "+face(o);
      const width=ctxText.measureText(text).width*fs/100+Array.from(text).length*gap;
      return {text,fs,gap,width};
    });
    const half=Math.max(size,...lines.map(l=>l.width))/2;
    const bend=half*o.bend/100;
    const wide=half+u*(o.width/2+2),high=(sub?1.08:.64)*size+Math.abs(bend)+u*o.width/2;
    return {o,u,size,cs,sn,half,bend,lines,
      rx:Math.abs(cs)*wide+Math.abs(sn)*high,ry:Math.abs(sn)*wide+Math.abs(cs)*high};
  }
  const near=(a,b)=>Math.abs(a.cx-b.cx)<a.rx+b.rx&&Math.abs(a.cy-b.cy)<a.ry+b.ry;
  function strokeCost(m,cx,cy,visit,limit=Infinity){
    const s=m.size;let score=0;
    // Test a row of glyph-sized windows along the baselines against indexed strokes.
    const N=clamp(Math.ceil(2*m.half/s),1,24);
    for(let j=0;j<N;j++){
      const k=(2*j+1)/N-1,x=cx+m.half*k*m.cs-m.bend*k*k*m.sn,y=cy+m.half*k*m.sn+m.bend*k*k*m.cs;
      const r=s*(m.lines.length===1?.6:1);
      if(visit.touches?visit.touches(x,y,r):visit(x,y,r,(_,i,p,q)=>{
        const vx=q[0]-p[0],vy=q[1]-p[1],t=clamp(((x-p[0])*vx+(y-p[1])*vy)/(vx*vx+vy*vy||1),0,1);
        return Math.hypot(x-p[0]-vx*t,y-p[1]-vy*t)<r;
      }))if(++score>=limit)break;
    }
    return score;
  }
  function place(m,taken,visit){
    const {o,rx,ry,size:s}=m;
    if(o.manual)return Object.assign(m,{cx:o.x+o.dx,cy:o.y+o.dy});
    const dx=rx+.58*s,dy=ry+.42*s;
    const candidates=point(o.kind)?[[dx,0],[-dx,0],[0,-dy],[0,dy],[dx,-dy],[-dx,-dy],[dx,dy],[-dx,dy],[dx*1.4,-2*dy],[-dx*1.4,2*dy]]:
      [[0,0],[0,-s],[0,s],[-s,0],[s,0],[0,-2*s],[0,2*s],[s,s],[-s,-s]];
    if(point(o.kind)){
      for(const k of [-1,1])candidates.push([k*(dx+s*1.6),0],[0,k*(dy+s*1.6)],[k*dx,dy*2],[-k*dx,-dy*2]);
    }else if(["range","sea","region"].includes(o.kind)){
      // A bent, long label may be taller than two ems. Test positions just
      // beyond each nearby title instead of displacing the anchor itself.
      for(const t of taken){
        const a=rx+t.rx+.25*s,b=ry+t.ry+.25*s;
        if(Math.abs(o.x-t.cx)>=a||Math.abs(o.y-t.cy)>=b)continue;
        for(const k of [-1,1]){
          const x=t.cx-o.x+k*a,y=t.cy-o.y+k*b;
          if(Math.abs(y)<=4*s)candidates.push([0,y]);
          if(Math.abs(x)<=3*s)candidates.push([x,0]);
        }
        if(candidates.length>=24)break;
      }
    }
    if(o.kind==="lake"&&o.snap)candidates.splice(1);
    let cost=Infinity,best;
    for(const [a,b] of candidates){
      const cx=clamp(o.x+a,Math.min(rx,w/2),Math.max(w-rx,w/2)),cy=clamp(o.y+b,Math.min(ry,h/2),Math.max(h-ry,h/2));
      const box={cx,cy,rx,ry};
      let score=(Math.hypot(cx-o.x,cy-o.y)/s)*.035;
      if(point(o.kind)&&Math.abs(cx-o.x)<rx+.3*s&&Math.abs(cy-o.y)<ry+.25*s)score+=200;
      for(const t of taken)if(near(box,t)){score+=100;if(score>=cost)break;}
      if(visit&&score<cost)score+=strokeCost(m,cx,cy,visit);
      if(score<cost){best=box;cost=score;}
      if(cost===0)break;
    }
    return Object.assign(m,best);
  }
  function symbol(o,size,ink,halo){
    const k=o.symbol==="auto"?({capital:"star",peak:"peak",island:"island",landmark:"landmark"}[o.kind]||"dot"):o.symbol;
    const paths={
      star:"M0-10 2.8-3.4 10-3.1 4.4 1.7 6.2 8.6 0 4.6-6.2 8.6-4.4 1.7-10-3.1-2.8-3.4Z",
      landmark:"M0 10C-2 7-8 1-8-3a8 8 0 1 1 16 0C8 1 2 7 0 10ZM3-3a3 3 0 1 0-6 0 3 3 0 0 0 6 0Z",
      town:"M-6-6H6V6H-6Z",peak:"M0-8 8 6H-8Z",
      airport:"M-1-9Q0-12 1-9L1.6-3 10 2V4L1.6 1.5 1 7 4 9V10L0 9-4 10V9L-1 7-1.6 1.5-10 4V2L-1.6-3Z",
      port:"M0-4V9M-5-2H5M-9 2Q-8 8 0 9Q8 8 9 2M-9 2l3 2M9 2 6 4M0-4a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5",
      ruin:"M-9 8H9M-7 5V-4M0 5V-4M7 5V-4M-9-5 0-9 9-5Z"
    };
    const hollow=k==="port"||k==="ruin";
    const body=k==="ring"?'<circle fill="'+halo+'" stroke="'+ink+'" stroke-width="2" r="7"/><circle stroke="none" r="3.5"/>':
      paths[k]?'<path d="'+paths[k]+'"/>':'<circle r="'+(k==="island"?3:5)+'"/>';
    const mark=c=>'<g stroke="'+c+'" fill="none" stroke-width="2.2" stroke-linecap="round">'+body+'</g>';
    return '<g data-symbol="'+k+'" transform="translate('+fmt(o.x)+' '+fmt(o.y)+') scale('+fmt(size/22)+')" stroke-width="'+fmt(o.width*22/o.size)+'">'+
      (hollow?'<g fill="none" stroke-width="'+fmt(2.2+o.width*22/o.size)+'">'+body+'</g>'+mark(ink):body)+'</g>';
  }
  function art(m,id){
    const {o,cx,cy,size,half,bend,u,lines}=m,n=fmt,ink=o.color;
    const sw=n(o.width*u),rgb=parseInt(ink.slice(1),16);
    const light=(rgb>>16)*.299+((rgb>>8)&255)*.587+(rgb&255)*.114;
    const halo=o.autoHalo?(light>144?"#182633":"#fffdf4"):o.halo;
    let t='<g data-place="'+id+'" data-category="'+o.kind+'" fill="'+ink+'" stroke="'+halo+'" stroke-width="'+sw+'" paint-order="stroke" stroke-linejoin="round">';
    if(point(o.kind)&&o.symbol!=="none"){
      const dx=cx-o.x,dy=cy-o.y,dist=Math.hypot(dx,dy);
      const f=1-Math.min((m.rx+.1*size)/(Math.abs(dx)||1e-6),(m.ry+.1*size)/(Math.abs(dy)||1e-6));
      if(!m.hidden&&f*dist>size*.9)t+='<path fill="none" stroke="'+ink+'" stroke-width="'+n(size*.056)+'" d="M'+n(o.x)+' '+n(o.y)+'L'+n(o.x+dx*f)+' '+n(o.y+dy*f)+'"/>';
      if(m.compact)t+='<circle cx="'+n(o.x)+'" cy="'+n(o.y)+'" r="'+n((o.kind==="capital"?5:3.6)*u*m.factor)+'" stroke-width="'+n(1.6*u*m.factor)+'"/>';
      else t+=symbol(o,size*(m.factor??1),ink,halo);
    }
    if(m.hidden)return t+"</g>";
    t+='<g transform="translate('+n(cx)+' '+n(cy)+') rotate('+o.angle+')" text-anchor="middle" font-family="'+face(o)+'" font-weight="'+(o.bold?700:400)+'">';
    lines.forEach((l,j)=>{
      const y=(lines.length>1?(j?.83:-.08):.34)*size;
      const ref="name-path-"+id+"-"+j;
      const len=half+size*.28,drop=bend*(len/half)**2;
      if(bend)t+='<defs><path id="'+ref+'" d="M'+n(-len)+' '+n(y+drop)+'Q0 '+n(y-drop)+' '+n(len)+' '+n(y+drop)+'"/></defs>';
      t+='<text xml:space="preserve" font-size="'+n(l.fs)+'" letter-spacing="'+n(l.gap)+'" '+(bend?"":'y="'+n(y)+'"')+'>';
      t+=bend?'<textPath href="#'+ref+'" startOffset="50%">'+esc(l.text)+'</textPath>':esc(l.text);
      t+='</text>';
    });
    return t+"</g></g>";
  }
  return {types,facility,symbols,family,groups,blends,make,newStack,follow,align,measure,strokeCost,place,art,point,fmt,unit,esc};
})();
