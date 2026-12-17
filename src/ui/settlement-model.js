// Site quality is independent of a proposed layout and of the existing city kernel.
// Distances use map cells. Raster buffers stay out of saved projects.
const settlementModel=(()=>{
  const weights=[25,20,20,15,10,10];
  const unit=x=>Math.min(1,Math.max(0,x));
  const city=p=>p.kind==="city"||p.kind==="capital";
  const movable=p=>city(p)&&!!p.siteRole&&!p.siteLocked&&!p.manual&&p.popTarget==null;
  function settings(raw={}){
    const percent=(x,f)=>Number.isFinite(x)?Math.round(unit(x/100)*100):f;
    return {count:Number.isInteger(raw?.count)&&raw.count>=1&&raw.count<=1500?raw.count:0,
      system:["mono","poly","even"].includes(raw?.system)?raw.system:"poly",
      density:percent(raw?.density,50),focus:percent(raw?.focus,35),
      capitals:raw?.capitals!==false,centres:raw?.centres!==false,
      seed:typeof raw?.seed==="string"?raw.seed.slice(0,45):""};
  }
  // Only edge-connected water is treated as the open sea. A bounded lake
  // contributes fresh water, never a sea port.
  function ocean(mask,w,h){
    const n=w*h,sea=new Uint8Array(n),queue=new Uint32Array(n);
    let head=0,tail=0;
    function visit(i){if(!mask[i]&&!sea[i]){sea[i]=1;queue[tail++]=i;}}
    for(let x=0;x<w;x++){visit(x);visit(n-w+x);}
    for(let i=0;i<n;i+=w){visit(i);visit(i+w-1);}
    while(head<tail){
      const i=queue[head++],x=i%w;
      if(x)visit(i-1);if(x+1<w)visit(i+1);
      if(i>=w)visit(i-w);if(i+w<n)visit(i+w);
    }
    return sea;
  }
  const symbols={
    capital:{size:19,symbol:"auto"},centre:{size:15,symbol:"ring"},city:{size:13,symbol:"auto"}
  };
  // Distances use the 3/4 chamfer metric. Its largest ratio to Euclidean
  // distance is sqrt(10). Reserve half a cell diagonal for pixel coverage.
  function setback(span,role,p){
    const defaults=symbols[role]||symbols.city,u=span/1440;
    const size=p?.size??defaults.size,symbol=p?.symbol??defaults.symbol;
    const mark=symbol==="auto"?(role==="capital"?"star":"dot"):symbol;
    const extent=mark==="none"?0:mark==="ring"?size*8/22:
      size*(mark==="dot"?5:mark==="star"?10.5:12)/22+(p?.width??2.5)/2;
    return Math.ceil(Math.sqrt(10)*(Math.SQRT1_2+(extent+.65)*u));
  }
  function field(m,cfg,grid,items,paths=[],channels=null){
    const {mask,w,h,meters:z,temperature,rainfall,biome}=m,span=Math.max(w,h),n=w*h;
    const base=populationModel.surface(m,[],cfg),tally=populationModel.tally(base,grid,items,cfg.total);
    const plan=populationPlan.prepare(tally,base,items,grid,[],w);
    const result=populationPlan.solve(plan),root=new Uint16Array(1+Math.max(0,...items.map(o=>o.id)));
    const perWeight=new Float64Array(root.length),groups=new Map(),parts=new Map();
    for(const g of plan.countries){
      if(!g.weight)continue;
      const people=result.error?g.original:g.people;
      groups.set(g.id,{id:g.id,name:g.name,people,cells:tally.rows.get(g.id).cells});
      for(const p of g.parts){
        root[p.id]=g.id;
        parts.set(p.id,{cells:p.cells,share:p.weight/g.weight});
        perWeight[p.id]=cfg.total?people/g.weight*base.land/cfg.total:0;
      }
    }
    const sea=ocean(mask,w,h),dist=new Uint16Array(n),bonus=new Uint8Array(n);
    const factors=weights.map(()=>new Uint8Array(n)),[land,fresh,pop,traffic,coast,climate]=factors;
    const score=new Uint8Array(n),clearance=new Uint16Array(n),bank=new Uint8Array(n);
    const limits=Object.fromEntries(Object.keys(symbols).map(k=>[k,setback(span,k)]));
    // 1 = river, 2 = lake, 3 = open sea. Leave the terrain and population
    // masks untouched. A shoreline is useful only from buildable land.
    function trace(points){
      for(let j=1;j<points.length;j++){
        const [x,y]=points[j-1],dx=points[j][0]-x,dy=points[j][1]-y;
        const steps=Math.min(2*span,Math.max(1,Math.ceil(Math.max(Math.abs(dx),Math.abs(dy)))));
        for(let k=0;k<=steps;k++){
          const a=Math.floor(x+dx*k/steps),b=Math.floor(y+dy*k/steps);
          if(a>=0&&a<w&&b>=0&&b<h)dist[b*w+a]=0;
        }
      }
    }
    function near(layer,r,kind=0){
      populationModel.proximity(dist,w,h);
      const scale=1/(3*r),edge=kind?limits.city:0;
      for(let i=0;i<n;i++){
        const d=dist[i];
        if(kind&&d<clearance[i]){clearance[i]=d;bank[i]=kind;}
        if(!mask[i]||d>=edge+3*r)continue;
        const value=d<edge?d/edge:unit(1-(d-edge)*scale)**1.5;
        layer[i]=Math.max(layer[i],Math.round(255*value));
      }
    }
    function node([x,y],flag){
      // The bonus must extend beyond the banks of a broad estuary.
      const r=Math.max(4,Math.ceil(limits.capital/3+span*.005));
      for(let b=Math.max(0,Math.floor(y-r));b<=Math.min(h-1,y+r);b++){
        for(let a=Math.max(0,Math.floor(x-r));a<=Math.min(w-1,x+r);a++){
          if((a-x)**2+(b-y)**2<=r*r)bonus[b*w+a]|=flag;
        }
      }
    }
    clearance.fill(65535);
    let oceanCells=0,lakeCells=0;
    for(let i=0;i<n;i++){
      if(sea[i])oceanCells++;else if(!mask[i])lakeCells++;
      dist[i]=sea[i]?0:65535;
    }
    if(oceanCells)near(coast,Math.max(5,span*.023),3);
    if(lakeCells){
      for(let i=0;i<n;i++)dist[i]=mask[i]||sea[i]?65535:0;
      near(fresh,Math.max(4,span*.016),2);
    }
    if(channels||m.rivers?.length){
      dist.fill(65535);
      // The editor supplies the same variable-width, smoothed outlines as
      // the SVG renderer. Plain geometry fixtures can supply centrelines.
      if(channels)for(let i=0;i<n;i++)if(mask[i]&&channels[i])dist[i]=0;
      for(const r of m.rivers||[]){
        if(!r.path?.length)continue;
        if(!channels)trace(r.path);
        node(r.path.at(-1),r.sink==="tributary"?2:1);
      }
      near(fresh,Math.max(4,span*.016),1);
    }
    if(paths.length){
      dist.fill(65535);
      for(const path of paths)trace(path);
      near(traffic,Math.max(5,span*.022));
    }
    const reach=Math.max(3,Math.ceil(limits.city/3)+Math.round(span*.008)),step=reach*w;
    const shore=Math.ceil(limits.city/3)+1;
    const vitality=[.65,.17,.15,.82,1,.92,.96,.64,.82,.45,.12,.02,.56];
    let eligible=0;
    for(let i=0;i<n;i++)if(mask[i]){
      const x=i%w,v=z[i],t=temperature[i];
      let slope=0;
      if(x&&mask[i-1])slope=Math.abs(z[i-1]-v);
      if(x+1<w&&mask[i+1])slope=Math.max(slope,Math.abs(z[i+1]-v));
      if(i>=w&&mask[i-w])slope=Math.max(slope,Math.abs(z[i-w]-v));
      if(i+w<n&&mask[i+w])slope=Math.max(slope,Math.abs(z[i+w]-v));
      land[i]=Math.round(255/(1+(v/1650)**2)/(1+slope*span/205000));
      const rho=base.field[i]*perWeight[grid?.[i]||0];
      pop[i]=Math.round(255*rho/(rho+.9));
      climate[i]=Math.round(255*(vitality[biome[i]]??.6)*(.4+.6*unit(rainfall[i]/16))/(1+((t-16)/18)**2));
      if(!coast[i])bonus[i]&=~1;
      // Estimate opposing shores and saddles on two transects.
      if(x>=reach&&x+reach<w&&i>=step&&i+step<n){
        const a=i-reach,b=i+reach,c=i-step,d=i+step;
        if(coast[i]&&((sea[i-shore]&&mask[a])||(sea[i+shore]&&mask[b])||
          (sea[i-shore*w]&&mask[c])||(sea[i+shore*w]&&mask[d])))bonus[i]|=4;
        if(v>320&&mask[a]&&mask[b]&&mask[c]&&mask[d]&&
          ((Math.min(z[a],z[b])>v+120&&Math.max(z[c],z[d])<v)||
          (Math.min(z[c],z[d])>v+120&&Math.max(z[a],z[b])<v)))bonus[i]|=8;
      }
      if(clearance[i]<limits.city||v>4500||t< -24||biome[i]===11||slope*span>1800000)continue;
      const val=25*land[i]+20*fresh[i]+20*pop[i]+15*traffic[i]+10*coast[i]+10*climate[i];
      score[i]=Math.max(1,Math.min(100,Math.round(val/255+extra(bonus[i]))));eligible++;
    }
    return {mask,score,factors,bonus,groups,parts,grid,root,w,h,eligible,clearance,bank,limits,error:result.error};
  }
  const extra=f=>6*(f&1)+5*((f>>1)&1)+3*((f>>2)&1)+3*((f>>3)&1);
  function hash(seed){
    let s=2166136261;
    for(let i=0;i<seed.length;i++)s=Math.imul(s^seed.charCodeAt(i),16777619);
    return i=>{
      let x=Math.imul(i^s,0x45d9f3b);
      x=Math.imul(x^(x>>>16),0x45d9f3b);
      return ((x^(x>>>16))>>>0)/4294967296;
    };
  }
  function generate(data,points,options,scope=-1,replace=false){
    const {w,h,grid,root,groups,score,clearance,limits}=data,random=hash(options.seed);
    const inside=id=>scope===-1||id===scope;
    const owner=i=>root[grid?.[i]||0];
    const local=new Map(),regions=new Map(),removed=[],kept=[],batch=[];
    let cells=0,people=0,existing=0,official=0;
    for(const g of groups.values())if(inside(g.id)){
      local.set(g.id,{...g,occupied:0,sites:[],capital:null,priority:Math.sqrt(g.people)+Math.sqrt(g.cells)});
      people+=g.people;cells+=g.cells;
      if(g.id&&options.capitals)official++;
    }
    for(const p of points){
      const i=Math.floor(p.y)*w+Math.floor(p.x),g=local.get(owner(i));
      if(city(p)&&g&&data.mask[i]){
        if(replace&&movable(p)){removed.push(p);continue;}
        if(p.kind==="capital")g.capital=p;
        g.occupied++;existing++;
        const part=grid?.[i]||0;
        regions.set(part,(regions.get(part)||0)+1);
      }
      kept.push(p);
    }
    const mult=.45+options.density*.011,span=Math.max(w,h);
    const estimate=Math.round(mult*(Math.sqrt(people/18000)+Math.sqrt(cells)*32/span));
    const target=options.count||Math.min(1500,Math.max(official,estimate,cells?1:0));
    const limit=Math.min(Math.max(0,target-existing),Math.max(0,1500-kept.length));
    const summary=()=>({batch,removed,kept,existing,target,missing:Math.max(0,target-existing-batch.length)});
    if(!cells||!limit)return summary();
    const spacing=Math.max(2.1,Math.sqrt(cells/target)*(.85-.003*options.density));
    // Keep a local maximum per small tile, plus one per administrative unit.
    // Thus a narrow province survives even when its neighbour scores higher.
    const step=Math.max(1,Math.floor(Math.sqrt(cells/Math.max(20000,target*44))));
    const columns=Math.ceil(w/step),tiles=new Map(),best=new Map();
    const anchors=new Set(kept.map(o=>Math.floor(o.x)+Math.floor(o.y)*w));
    for(let i=0;i<w*h;i++){
      if(!score[i]||anchors.has(i))continue;
      const id=owner(i);
      if(!local.has(id))continue;
      const x=i%w,y=Math.floor(i/w),part=grid?.[i]||0;
      // Keep candidates for larger symbols even if the highest scoring
      // cell in this tile is only wide enough for an ordinary city.
      const tier=clearance[i]>=limits.capital?2:clearance[i]>=limits.centre?1:0;
      const bin=3*(Math.floor(x/step)+columns*Math.floor(y/step))+tier,region=3*part+tier;
      const value=score[i]*(.88+.24*random(i));
      if(value<=(tiles.get(bin)?.value||0)&&value<=(best.get(region)?.value||0))continue;
      const p={i,id,part,x:x+.5,y:y+.5,value,d2:Infinity,variation:.78+.44*random(~i)};
      if(value>(tiles.get(bin)?.value||0))tiles.set(bin,p);
      if(value>(best.get(region)?.value||0))best.set(region,p);
    }
    const candidates=[...new Set([...tiles.values(),...best.values()])];
    const provinces=new Map();
    for(const p of candidates){
      local.get(p.id).sites.push(p);
      if(p.id!==p.part&&!regions.has(p.part)){
        if(!provinces.has(p.part))provinces.set(p.part,[]);
        provinces.get(p.part).push(p);
      }
    }
    // Track the nearest occupied site incrementally, across all borders.
    function occupy(o){
      for(const p of candidates){
        const d=(o.x-p.x)**2+(o.y-p.y)**2;
        if(d<p.d2)p.d2=d;
      }
    }
    for(const o of kept)if(city(o))occupy(o);
    const hard=Math.max(1.6,Math.min(spacing*.38,span*.026));
    const focus=options.focus/100;
    function choose(g,sites,role){
      let pick,top=0;
      const radius=spacing*(role==="capital"?1.2:role==="centre"?.94:options.system==="even"?1.18:.75);
      const floor=role==="city"?hard:Math.max(1.5,hard*.55);
      for(const p of sites){
        if(clearance[p.i]<limits[role]||p.d2<floor*floor)continue;
        const room=unit(p.d2/(radius*radius));
        let value=p.value*(.25+.75*room);
        if(role==="city"&&options.system!=="even"){
          // Ease the pull of repeatedly selected estuaries. Underserved inland
          // regions get another chance, without enforcing uniform spacing.
          const part=data.parts.get(p.part),quota=target*g.quota*(part.share*.65+.35*part.cells/g.cells);
          const need=quota/(1+(regions.get(p.part)||0));
          value*=p.variation*(.8+.42*Math.min(1.6,need));
        }
        if(options.system==="even")value=(20+p.value*.35)*(.05+.95*room);
        if(g.capital&&options.system!=="even"){
          const dist2=(p.x-g.capital.x)**2+(p.y-g.capital.y)**2;
          const closeness=1/(1+dist2/(spacing*spacing*5));
          value*=1+closeness*(options.system==="mono"?1.45+focus*3:focus*.8);
        }
        if(value>top){top=value;pick=p;}
      }
      if(!pick)return false;
      const mark={x:pick.x,y:pick.y,kind:role==="capital"?"capital":"city",siteRole:role,
        score:score[pick.i],part:pick.part,id:g.id,index:pick.i};
      if(role==="capital")g.capital=mark;
      g.occupied++;regions.set(pick.part,(regions.get(pick.part)||0)+1);batch.push(mark);occupy(mark);
      return true;
    }
    const order=[...local.values()].sort((a,b)=>b.priority-a.priority||a.id-b.id);
    if(options.capitals)for(const g of order){
      if(batch.length>=limit)break;
      if(g.id&&!g.capital)choose(g,g.sites,"capital");
    }
    if(options.centres){
      const vacant=[...provinces.values()].filter(ps=>!regions.has(ps[0].part));
      vacant.sort((a,b)=>b.length-a.length||a[0].part-b[0].part);
      for(const sites of vacant){
        if(batch.length>=limit)break;
        choose(local.get(sites[0].id),sites,"centre");
      }
    }
    for(const g of order){
      const area=g.cells/cells,share=people?g.people/people:area;
      g.quota=options.system==="even"?area:.72*share+.28*area;
    }
    while(batch.length<limit){
      let first=null,high=0;
      for(const g of order){
        const v=g.quota/(g.occupied+.5);
        if(v>high){first=g;high=v;}
      }
      if(!first)break;
      if(!choose(first,first.sites,"city"))first.quota=0;
    }
    return summary();
  }
  // An explicit repair is local. No change to the stored point list occurs
  // during preview. The original index is retained for undo and census rows.
  function repair(data,points,scope=-1){
    const {w,h,mask,clearance,score,root,grid}=data;
    const span=Math.max(w,h),radius=Math.max(6,Math.ceil(span*.016));
    const cell=p=>Math.floor(p.y)*w+Math.floor(p.x);
    const occupied=new Map(),kept=[],batch=[],removed=[],moves=new Map();
    const delta=Math.max(2,span/144),columns=Math.ceil(w/delta);
    const bin=(x,y)=>Math.floor(x/delta)+columns*Math.floor(y/delta);
    function reserve(p){
      const k=bin(p.x,p.y);
      if(!occupied.has(k))occupied.set(k,new Set());
      occupied.get(k).add(p);
    }
    for(const p of points)if(city(p))reserve(p);
    function nearby(x,y,old){
      const k=bin(x,y);
      for(let row=-1;row<=1;row++)for(let col=-1;col<=1;col++){
        const list=occupied.get(k+row*columns+col);
        if(list)for(const p of list)if(p!==old&&(x-p.x)**2+(y-p.y)**2<delta*delta)return true;
      }
      return false;
    }
    let missing=0,protectedCount=0,existing=0;
    for(const p of points){
      if(!city(p)){kept.push(p);continue;}
      const i=cell(p),part=grid?.[i]||0;
      if(!mask[i]||scope!==-1&&root[part]!==scope){kept.push(p);continue;}
      existing++;
      const limit=Math.max(data.limits.city,setback(span,p.siteRole||p.kind,p));
      if(clearance[i]>=limit){kept.push(p);continue;}
      if(!movable(p)){protectedCount++;kept.push(p);continue;}
      // Follow connected land within the same administrative unit. In a
      // narrow estuary the opposite river bank is the last resort. Even
      // this fallback cannot cross the sea, a lake or a district border.
      function search(crossChannel){
        const queue=[i],seen=new Set(queue);
        let head=0,end=1,depth=0,pick,best=Infinity;
        function visit(j,from){
          if(seen.has(j)||!mask[j]||(grid?.[j]||0)!==part)return;
          if(!crossChannel&&clearance[from]&&!clearance[j])return;
          seen.add(j);queue.push(j);
        }
        while(head<queue.length&&depth<=radius&&depth<=best+1){
          while(head<end){
            const j=queue[head++],x=j%w+.5,y=Math.floor(j/w)+.5;
            if(j!==i&&score[j]&&clearance[j]>=limit&&Math.hypot(x-p.x,y-p.y)<=radius){
              const d=Math.hypot(x-p.x,y-p.y);
              const cost=.55*depth+.45*d+Math.max(0,85-score[j])*span/60000;
              if(cost<best&&!nearby(x,y,p)){best=cost;pick={...p,x,y};}
            }
            if(depth>=radius)continue;
            if(x>1)visit(j-1,j);
            if(x<w-1)visit(j+1,j);
            // Eight-connected land preserves diagonal headlands, paired
            // with the four-connected flood fill for water above.
            if(y>1){
              visit(j-w,j);
              if(x>1)visit(j-w-1,j);
              if(x<w-1)visit(j-w+1,j);
            }
            if(y<h-1){
              visit(j+w,j);
              if(x>1)visit(j+w-1,j);
              if(x<w-1)visit(j+w+1,j);
            }
          }
          end=queue.length;depth++;
        }
        return pick;
      }
      const pick=search(false)||search(true);
      if(!pick){missing++;kept.push(p);continue;}
      occupied.get(bin(p.x,p.y)).delete(p);reserve(pick);
      moves.set(p,pick);removed.push(p);batch.push(pick);
    }
    return {kept,batch,removed,moves,existing,missing,protectedCount};
  }
  return {field,generate,settings,weights,extra,city,movable,symbols,repair,setback,ocean};

})();
