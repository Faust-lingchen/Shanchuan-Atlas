// Cross-border plans use a shared land border and exact junctions on existing
// lines. All work up to roadGrowth.commit lives in the preview session.
const routeBorder=(()=>{
  const A=routeArt,P=routePlanner;
  const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
  const owner=(s,i)=>i>=0&&s.field.land[i]?s.owners.root[s.owners.grid?.[i]]||0:0;
  function borders(s){
    if(!s.countries)routeNation.catalogue(s);
    if(s.neighbours)return;
    const {W,H,land}=s.field,{grid,root}=s.owners,adj=s.neighbours=new Map();
    if(!grid)return;
    function add(a,b){
      if(!b||a===b)return;
      if(!adj.has(a))adj.set(a,new Map());
      const row=adj.get(a);row.set(b,(row.get(b)||0)+1);
    }
    for(let i=0;i<land.length;i++){
      const a=land[i]&&root[grid[i]];if(!a)continue;
      if(i%W<W-1&&land[i+1]){const b=root[grid[i+1]];add(a,b);if(b)add(b,a);}
      if(i+W<W*H&&land[i+W]){const b=root[grid[i+W]];add(a,b);if(b)add(b,a);}
    }
  }
  // Evaluate the whole flattened spline, including cells shorter than a
  // sampling interval. Ignore corner-only contacts with a dry country.
  function walk(s,line,visit){
    const pts=A.track(line).samples,{W}=s.field;
    let last=-1;
    for(let k=1;k<pts.length;k++){
      const a=pts[k-1],b=pts[k];
      if(!P.visitCells(a,b,s.field,(i,t)=>{
        if(i===last)return true;
        const prev=last;last=i;
        return visit(i,prev,a,b,t,W);
      }))return false;
    }
    return true;
  }
  const at=(a,b,t)=>[a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])];
  function shared(s,i,j){
    const {W}=s.field;
    if(Math.abs(i-j)===1||Math.abs(i-j)===W)return true;
    const a=owner(s,i),b=owner(s,j);
    for(const q of [i-i%W+j%W,j-j%W+i%W])if(owner(s,q)===a||owner(s,q)===b)return true;
    return false;
  }
  function crossing(s,line){
    const {home,peer}=s.pair;
    let mark=null,country=home.id;
    const valid=walk(s,line,(i,prev,a,b,t)=>{
      const next=owner(s,i);
      if(next===country)return true;
      if(mark||prev<0||next!==peer.id||!shared(s,i,prev))return false;
      country=next;mark=at(a,b,t);
      return true;
    });
    return valid&&mark||null;
  }
  function allowed(s,edge,line){
    if(!line||!A.same(line.points[0],edge.path[0])||!A.same(line.points.at(-1),edge.path[1]))return false;
    if(!routeTrunk.valid(line,edge.path))return false;
    const p=crossing(s,line);
    return p&&s.pair.existing.every(q=>distance(p,q)>s.pair.spacing);
  }
  function inspect(s,home,peer){
    const lines=s.items.filter(o=>o.on&&o.kind===s.kind);
    const sides=[home,peer].map(c=>({country:c,lines:[],towns:c.pins}));
    const existing=[],junctions=new Map();
    const remember=p=>{if(!existing.some(q=>distance(p,q)<1))existing.push(p);};
    const which=id=>id===home.id?0:id===peer.id?1:-1;
    for(const o of lines){
      const hits=new Set();
      let previous=-1;
      walk(s,o,(i,prev,a,b,t)=>{
        const side=which(owner(s,i));
        if(side>=0){
          hits.add(side);
          if(previous>=0&&previous!==side&&shared(s,i,prev))remember(at(a,b,t));
        }
        previous=side;return true;
      });
      for(const k of hits)sides[k].lines.push(o);
      // There can also be two separate lines that meet exactly at the border.
      const samples=A.track(o).samples;
      let end=0;
      for(const [k,q] of o.points.entries()){
        while(end+1<samples.length&&samples[end+1][2]<=k)end++;
        if(o.works.some(r=>r.from<k&&k<r.to))continue;
        const id=q.join();
        if(!junctions.has(id))junctions.set(id,{q,owners:new Set()});
        const row=junctions.get(id);
        for(const n of [end-1,end+1]){
          if(!samples[n])continue;
          const p=samples[n],len=distance(p,q);
          if(!len)continue;
          const index=routeLandCell(at(q,p,Math.min(.001,.01/len)),s.field);
          const side=which(owner(s,index));if(side>=0)row.owners.add(side);
        }
      }
    }
    for(const {q,owners} of junctions.values())if(owners.size>1)remember(q);
    return {home,peer,kind:s.kind,sides,existing};
  }
  function choose(s,reset=false){
    borders(s);
    const countries=s.countries.filter(c=>c.id),byId=new Map(countries.map(c=>[c.id,c]));
    if(reset){
      const old=s.country?.id||s.pair?.home.id||districts.focused()||0;
      $("rbHome").replaceChildren(...countries.map(c=>new Option(c.name,c.id)));
      const current=byId.get(old)||countries.find(c=>s.neighbours.has(c.id))||countries[0];
      if(current)$("rbHome").value=String(current.id);
    }
    const home=byId.get(+$("rbHome").value),old=+$("rbPeer").value;
    const networks=new Set();
    for(const o of s.items)if(o.on&&o.kind===s.kind)
      for(const pt of o.points)networks.add(owner(s,routeLandCell(pt,s.field)));
    const rank=id=>networks.has(id)?2:byId.get(id).pins.length&&$("rbTowns").checked?1:0;
    const peers=[...s.neighbours.get(home?.id)||[]].sort((a,b)=>rank(b[0])-rank(a[0])||b[1]-a[1]||a[0]-b[0]);
    $("rbPeer").replaceChildren(...peers.map(([id])=>{
      const suffix=networks.has(id)?(s.kind==="rail"?"铁路":"公路"):byId.get(id).pins.length?"城镇":"";
      return new Option(byId.get(id).name+(suffix?" · "+suffix:""),id);
    }));
    if(peers.some(([id])=>id===old))$("rbPeer").value=String(old);
    $("rbPeer").disabled=!peers.length;$("rbHome").disabled=!countries.length;
    const peer=byId.get(+$("rbPeer").value);
    if(!peer)s.pair=null;
    else if(s.pair?.home!==home||s.pair.peer!==peer||s.pair.kind!==s.kind)s.pair=inspect(s,home,peer);
  }
  function panel(s){
    const pair=s.pair,quota=+$("rbQuota").value,towns=$("rbTowns").checked;
    let reason="",description="";
    if(!pair)reason=s.countries.length<3?"请先划分至少两个国家。":"该国没有陆地邻国。隔海地区请使用航线。";
    else{
      const detail=pair.sides.map(({country,lines,towns:list})=>country.name+" · "+(lines.length?
        lines.length+(s.kind==="rail"?" 条铁路":" 条公路"):towns&&list.length?list.length+" 个城镇":"无接入点"));
      description=detail.join("  /  ")+"。已有通道 "+pair.existing.length+" 条。";
      if(pair.existing.length>=quota)reason="已达到通道总数。";
      else if(pair.sides.some(side=>!side.lines.length&&(!towns||!side.towns.length)))reason="请在两侧建立同类线路，或允许接入城镇。";
    }
    $("rbBorderInfo").textContent=description+reason;
    $("rbStart").textContent=s.kind==="rail"?"预览跨国铁路":"预览跨国公路";
    $("rbStart").disabled=!!reason;
  }
  // Keep a spread of approach sites even if the border has many short bends.
  function sites(s){
    const {home,peer}=s.pair,{land,W}=s.field;
    const domain=s.field.domain=new Uint8Array(land.length),pts=[];
    const step=Math.max(1,Math.ceil(s.neighbours.get(home.id).get(peer.id)/1024));
    let count=0;
    for(let i=0;i<land.length;i++){
      const side=owner(s,i);
      if(side!==home.id&&side!==peer.id)continue;
      domain[i]=1;
      const x=i%W,y=Math.floor(i/W);
      const other=side===home.id?peer.id:home.id;
      if(x+1<W&&owner(s,i+1)===other&&count++%step===0)pts.push([x+1,y+.5]);
      if(i+W<land.length&&owner(s,i+W)===other&&count++%step===0)pts.push([x+.5,y+1]);
    }
    const result=[],d=pts.map(()=>Infinity);
    let index=Math.floor(pts.length/2),span=0;
    while(pts.length&&result.length<14){
      const q=pts[index];result.push(q);
      for(let j=0;j<pts.length;j++){
        d[j]=Math.min(d[j],distance(q,pts[j]));
        if(d[j]>d[index])index=j;
      }
      if(result.length===1)span=d[index];
      if(d[index]<Math.max(2,span/18))break;
    }
    s.pair.spacing=Math.max(3,span*.15);
    return result;
  }
  function access(s,side,sites){
    const {country,lines,towns}=side,map=new Map();
    if(!lines.length)return $("rbTowns").checked?towns.map(p=>({...p,rank:p.place?.kind==="capital" ? .8 : 1})):[];
    const names=new Map(towns.map(p=>[p.xy.join(),p]));
    function add(o,pos,xy){
      let pt=A.point(...xy);
      const i=Math.round(pos);
      if(o.points[i]&&A.same(pt,o.points[i]))pos=i;
      if(!Number.isInteger(pos)&&o.points.length>=A.nodes||o.works.some(r=>r.from+1e-7<pos&&pos<r.to-1e-7))return;
      if(owner(s,routeLandCell(pt,s.field))!==country.id)return;
      const key=pt.join(),town=names.get(key);
      const rank=town||o.stationNodes?.includes(pos) ? .75 :
        pos===0||pos===o.points.length-1 ? .8 : Number.isInteger(pos)?1:1.13;
      if(map.has(key)&&map.get(key).rank<=rank)return;
      const title=town?.name||o.ref||o.name;
      map.set(key,{xy:pt,place:town?.place,name:title,rank,contact:{id:o.id,pos,pt,title}});
    }
    const byId=new Map(lines.map(o=>[o.id,o]));
    for(const o of lines)o.points.forEach((p,i)=>add(o,i,p));
    for(const xy of sites)for(const t of routePath.candidates(lines,xy).slice(0,6))add(byId.get(t.id),t.pos,t.pt);
    return [...map.values()];
  }
  function prepare(s){
    const pair=s.pair,points=sites(s),[left,right]=pair.sides.map(o=>access(s,o,points));
    s.fixed=[];s.roads=[];s.reserve=null;
    const tasks=[],used=new Set(),limit=s.auto?1:+$("rbQuota").value;
    pair.remaining=Math.max(0,limit-pair.existing.length);
    const nearest=(list,q)=>{
      const best=[];
      for(const pin of list){
        const d=distance(pin.xy,q)*pin.rank;
        if(best.length===4&&d>=best[3].d)continue;
        best.push({pin,d});best.sort((a,b)=>a.d-b.d);if(best.length>4)best.pop();
      }
      return best;
    };
    for(const q of points){
      const a=nearest(left,q),b=nearest(right,q);
      for(const {pin:u,d:du} of a)for(const {pin:v,d:dv} of b){
        if(u.contact&&u.contact.id===v.contact?.id)continue;
        const path=[u.xy,v.xy],key=path.join("/"),span=distance(...path);
        if(used.has(key)||span<.1)continue;
        const short=p=>p.name.split(" · ").at(-1).replaceAll(" — ","–").slice(0,16);
        const label=short(u)+" ↔ "+short(v);
        const name=(label+" · "+pair.home.name+" — "+pair.peer.name).slice(0,52);
        tasks.push({path,name,label,ends:[u,v],contacts:[u.contact,v.contact].filter(Boolean),site:q,
          score:span*(u.rank+v.rank)/2+.22*(du+dv)});
        used.add(key);
      }
    }
    tasks.sort((a,b)=>a.score-b.score);
    const distinct=[],rest=[];
    for(const task of tasks){
      if(distinct.some(t=>distance(t.site,task.site)<pair.spacing*.5))rest.push(task);
      else distinct.push(task);
    }
    return distinct.concat(rest).slice(0,s.auto?8:24);
  }
  function select(s,options){
    const chosen=[],taken=s.pair.existing.slice(),pins=[];
    // Retain only profiles whose final curves cross this frontier once.
    for(const e of options){
      e.options=e.options.filter(v=>allowed(s,e,v.line));
      if(!e.options.length)continue;
      e.score=e.options[0].cost*(e.ends[0].rank+e.ends[1].rank)/2;
    }
    for(const e of options.filter(o=>o.options.length).sort((a,b)=>a.score-b.score)){
      if(chosen.length>=s.pair.remaining)break;
      const v=e.options[0],old=v.line;
      if(s.kind==="rail"){
        const fit=railCurves.improve(old,s,P.anchors(old,[],e.path));
        if(fit&&allowed(s,e,fit.line))Object.assign(v,fit);
      }
      const pt=crossing(s,v.line);
      if(taken.some(q=>distance(q,pt)<s.pair.spacing)||pins.some(p=>e.path.some(q=>A.same(p.xy,q))))continue;
      taken.push(pt);
      e.i=pins.length;e.j=e.i+1;e.stops=e.path;
      pins.push(...e.ends);chosen.push(e);
    }
    s.pins=pins;return chosen;
  }
  function valid(s){
    const prev=[];
    for(const edge of s.edges)if(edge.on){
      const line=roadGrowth.active(edge).line,p=crossing(s,line);
      if(!p||!allowed(s,edge,line)||prev.some(q=>distance(p,q)<s.pair.spacing))return false;
      prev.push(p);
    }
    return prev.length>0&&prev.length<=s.pair.remaining;
  }
  // The draw is independent of the order and number of neighbours. Reopening
  // a preview (or planning the other side first) preserves the same result.
  function draw(seed,a,b,kind){
    let h=2166136261;
    for(const c of [seed,Math.min(a,b),Math.max(a,b),kind].join("/"))h=Math.imul(h^c.charCodeAt(0),16777619);
    h=Math.imul(h^(h>>>16),0x7feb352d);
    h=Math.imul(h^(h>>>15),0x846ca68b);
    return ((h^(h>>>16))>>>0)/4294967296*100;
  }
  // Only offer the new network and old routes already serving selected
  // towns. Negative ids refer to draft lines, never to a project route.
  function* automatic(s,domestic,chance,seed){
    const G=roadGrowth,home=s.country;
    const summary=s.auto={eligible:0,attempted:0,links:[]};
    const fixed=new Set(s.fixed.map(e=>e.hit.id));
    const anchors=domestic.map((e,i)=>({...G.active(e).line,id:-i-1}));
    anchors.push(...s.roads.filter(o=>fixed.has(o.id)));
    if(!anchors.length||!s.items.some(o=>o.on&&o.kind===s.kind))return;
    borders(s);
    const neighbours=s.neighbours.get(home.id);
    if(!neighbours)return;
    for(const peer of s.countries){
      if(!neighbours.has(peer.id))continue;
      const pair=inspect(s,home,peer);
      if(pair.existing.length||!pair.sides[1].lines.length)continue;
      summary.eligible++;
      const threshold=Math.floor(draw(seed,home.id,peer.id,s.kind))+1;
      if(threshold>chance){
        if(!summary.next||threshold<summary.next.threshold)summary.next={threshold,name:peer.name};
        continue;
      }
      summary.attempted++;
      pair.sides[0].lines=anchors;
      // A separate field keeps the domestic search mask intact. Process
      // neighbours sequentially to avoid retaining one raster per border.
      const session={kind:s.kind,grade:s.grade,step:s.step,rivers:s.rivers,wet:false,
        owners:s.owners,neighbours:s.neighbours,field:{...s.field},pair,auto:true};
      const tasks=prepare(session),options=[];
      if(!tasks.length)continue;
      yield {session,tasks,options};
      const e=select(session,options)[0];
      if(!e)continue;
      const contact=e.contacts[0],parent=contact.id<0?domestic[-contact.id-1]:null;
      e.autoBorder={field:s.field,owners:s.owners,pair:{home,peer,spacing:pair.spacing,existing:[]},
        parent,source:parent&&G.active(parent).line};
      e.order=parent?[]:s.fixed.filter(f=>f.hit.id===contact.id).map(f=>f.i);
      e.grade=s.kind==="road"?"regional":s.grade;
      e.name=(home.name+" ↔ "+peer.name+" · "+e.label).slice(0,52);
      for(const v of e.options)v.line={...v.line,name:e.name,grade:e.grade,netTier:1};
      summary.links.push(e);
    }
  }
  function attached(e){
    const {parent,source}=e.autoBorder;
    if(!parent)return true;
    if(!parent.on)return false;
    const line=roadGrowth.active(parent).line;
    // A projected cut belongs to that particular spline. Never apply its
    // old parameter to an edited profile. Shared nodes survive such edits.
    return line===source||Number.isInteger(e.contacts[0].pos)&&line.points.some(q=>A.same(q,e.path[0]));
  }
  function sync(s){
    for(const e of s.auto?.links||[]){
      if(!attached(e)){
        if(!e.blocked)e.restore=e.on;
        e.blocked=true;e.on=false;
      }else if(e.blocked){e.on=e.restore;e.blocked=false;}
    }
  }
  return {choose,panel,prepare,select,valid,allowed,crossing,automatic,draw,attached,sync};
})();
