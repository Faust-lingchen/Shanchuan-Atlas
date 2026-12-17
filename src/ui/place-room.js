// Label boxes are in map coordinates. Only live views compensate for screen zoom.
// Every marker is reserved before placing the first label, including hidden text.
const placeRoom=(()=>{
  const A=placeArt;
  const city=o=>o.kind==="city"||o.kind==="capital";
  const tier=o=>o.manual?0:!city(o)?1:o.kind==="capital"?2:o.siteRole==="centre"?3:!o.siteRole?4:5;
  function index(step){
    const bins=new Map();
    function scan(b,add){
      const left=Math.floor((b.cx-b.rx)/step),right=Math.floor((b.cx+b.rx)/step);
      const top=Math.floor((b.cy-b.ry)/step),bottom=Math.floor((b.cy+b.ry)/step);
      for(let y=top;y<=bottom;y++)for(let x=left;x<=right;x++){
        const key=y*65536+x;
        let bucket=bins.get(key);
        if(add){
          if(!bucket)bins.set(key,bucket=[]);
          bucket.push(b);
        }else if(bucket)for(const t of bucket){
          if(Math.abs(t.cx-b.cx)<t.rx+b.rx&&Math.abs(t.cy-b.cy)<t.ry+b.ry)return true;
        }
      }
      return false;
    }
    return {put:b=>scan(b,true),hit:b=>scan(b,false)};
  }
  function marker(m){
    const o=m.o;
    if(!A.point(o.kind)||o.symbol==="none")return 0;
    if(m.compact)return (o.kind==="capital"?5.8:4.4)*m.u;
    const ratio=o.symbol==="dot"||o.symbol==="auto"&&o.kind==="city"?.23:o.symbol==="ring"?.37:.52;
    return m.size*ratio+o.width*m.u/2;
  }
  // Reserve stable pin positions for country names and numbered route shields.
  function pinBoxes(){
    if(!studio?.places?.visible||!studio.places.smart)return [];
    const u=A.unit(),pins=[];
    for(const o of studio.places.items){
      if(!city(o)&&!A.facility(o.kind)||o.symbol==="none"||!placeSheet.visible(o))continue;
      const r=marker({o,size:o.size*u,u})+1.5*u;
      pins.push({cx:o.x,cy:o.y,rx:r,ry:r,o});
    }
    return pins;
  }
  function cityPosition(m,space,taken,visit,allowHide,printing){
    const {o,size:s,rx,ry,u}=m;
    if(o.manual)return A.place(m,taken,visit);
    const delta=m.radius+Math.max(2*u,s*.16),dx=rx+delta,dy=ry+delta;
    const dirs=[[1,0],[-1,0],[0,-1],[0,1],[1,-1],[-1,-1],[1,1],[-1,1]];
    const gap=Math.max(u,s*.1);
    // Probe adjacent positions before trying offset callouts. Refuse a clear
    // text box if the leader itself would run through an intervening name.
    let fallback;
    function accept(cx,cy,trail){
      Object.assign(m,{cx,cy});
      for(const b of trail)space.put(b);
      return true;
    }
    function tryAt(x,y){
      const cx=o.x+x,cy=o.y+y;
      const box={cx,cy,rx:rx+gap,ry:ry+gap};
      if(cx<box.rx||cy<box.ry||cx+box.rx>w||cy+box.ry>h||space.hit(box))return false;
      const f=1-Math.min((rx+.1*s)/(Math.abs(x)||1e-6),(ry+.1*s)/(Math.abs(y)||1e-6));
      const len=Math.hypot(x,y),end=len*f;
      const trail=[];
      if(end>.9*s&&m.radius){
        for(let d=m.radius+2*gap;d<end;d+=Math.max(s*.36,2*gap)){
          const b={cx:o.x+d*x/len,cy:o.y+d*y/len,rx:gap,ry:gap};
          if(space.hit(b))return false;
          trail.push(b);
        }
      }
      if(visit){
        const cost=A.strokeCost(m,cx,cy,visit,fallback?.cost);
        if(cost){
          if(!fallback||cost<fallback.cost)fallback={cost,cx,cy,trail};
          return false;
        }
      }
      return accept(cx,cy,trail);
    }
    for(const [x,y] of dirs)if(tryAt(dx*x,dy*y))return m;
    for(const offset of [.65,1.3,2.1,3.1,4.4,6,8,10,13]){
      if(offset>(printing?13:allowHide?3.1:8))break;
      const r=s*offset;
      for(const sign of [-1,1]){
        if(tryAt(0,sign*(dy+r))||tryAt(sign*(dx+r),0))return m;
        for(const side of [1,-1]){
          if(tryAt(side*dx,sign*(dy+r))||tryAt(side*Math.min(rx,r),sign*(dy+r))||
            tryAt(side*(dx+r),sign*dy)||tryAt(side*(dx+r),sign*Math.min(ry,r)))return m;
        }
      }
    }
    if(fallback){
      accept(fallback.cx,fallback.cy,fallback.trail);
      return m;
    }
    if(allowHide&&m.radius)return Object.assign(m,{hidden:true,cx:o.x,cy:o.y});
    return A.place(m,taken,visit);
  }
  function arrange(entries,{taken=[],visit,k=1,compact=false,print=false,smart=true,focus=-1}={}){
    const simplify=smart&&!print,unit=A.unit();
    const limit=simplify?Math.min(unit,1/k):unit;
    const space=index(Math.max(unit*12,Math.min(unit*36,36/k)));
    const labels=entries.map(({o,i})=>{
      const source=compact?{...o,manual:false,alias:"",size:Math.min(13,o.size),gap:0,bend:0,angle:0,
        family:"",font:"serif",bold:true,width:2.4,halo:"#fffdf5",autoHalo:false,symbol:"dot"}:o;
      const m=A.measure(source,compact?1/k:city(o)||A.facility(o.kind)?limit:unit);
      m.id=i;m.compact=compact;m.radius=marker(m);m.factor=1;
      return m;
    });
    const rank=m=>m.id===focus&&!m.o.manual ? .5 : tier(m.o);
    labels.sort((a,b)=>rank(a)-rank(b)||b.size-a.size||a.id-b.id);
    // Preserve the anchors. Only reduce on-screen symbol ink near another dot.
    const pins=labels.filter(m=>m.radius);
    if(simplify)for(let i=0;i<pins.length;i++){
      const a=pins[i];if(!city(a.o))continue;
      for(let j=i+1;j<pins.length;j++){
        const b=pins[j];if(!city(b.o))continue;
        const x=a.o.x-b.o.x,y=a.o.y-b.o.y,r=a.radius+b.radius+1/k;
        if(Math.abs(x)>=r||Math.abs(y)>=r)continue;
        const f=Math.max(.35,Math.hypot(x,y)/r);
        a.factor=Math.min(a.factor,f);b.factor=Math.min(b.factor,f);
      }
    }
    for(const m of pins){
      m.radius*=m.factor;
      const r=m.radius+.6*m.u;
      taken.push({cx:m.o.x,cy:m.o.y,rx:r,ry:r});
    }
    // Numbered route stops share the city anchor in live previews. Reserve
    // the larger circle for the label, keeping the saved symbol untouched.
    const stops=taken.filter(t=>t.stop);
    if(stops.length)for(const m of labels)for(const t of stops){
      if(Math.abs(m.o.x-t.cx)<.001&&Math.abs(m.o.y-t.cy)<.001)m.radius=Math.max(m.radius,t.rx);
    }
    for(const t of taken)space.put(t);
    for(const m of labels){
      if(compact||city(m.o)||A.facility(m.o.kind)){
        cityPosition(m,space,taken,visit,simplify&&focus!==m.id&&!A.facility(m.o.kind),print);
      }else A.place(m,taken,visit);
      if(!m.hidden){space.put(m);taken.push(m);}
    }
    return labels.sort((a,b)=>a.id-b.id);
  }
  return {arrange,city,pinBoxes};
})();
