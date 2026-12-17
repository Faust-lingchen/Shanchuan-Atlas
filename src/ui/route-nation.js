// National planning uses the same political raster as population accounting.
// Ownership is resolved through province parents. Only draft pins are ranked.
const routeNation=(()=>{
  const A=routeArt,P=routePlanner;
  const names=["国家干线","区域联络线","地方支线"];
  const inside=(s,o)=>!s.field.domain||P.safe({...o,works:[]},{...s.field,land:s.field.domain});
  function catalogue(s){
    const {items,grid}=districts.populationData(),{root}=districtData.graph(items);
    const countries=items.filter(o=>!o.parent).map(o=>({id:o.id,name:o.name,pins:[]}));
    const all={id:0,name:"全图",pins:[]},byId=new Map(countries.map(c=>[c.id,c]));
    const seen=new Set();
    for(const o of studio.places.items){
      if(!o.on||!o.name||o.kind!=="capital"&&o.kind!=="city"&&o.symbol!=="port")continue;
      const xy=A.point(o.x,o.y),index=routeLandCell(xy,s.field);
      if(index<0||seen.has(xy.join()))continue;
      seen.add(xy.join());
      const area=grid?.[index]||0,country=root[area]||0;
      const p={name:o.name,xy,place:o,province:area!==country?area:0};
      all.pins.push(p);byId.get(country)?.pins.push(p);
    }
    countries.sort((a,b)=>b.pins.length-a.pins.length||a.id-b.id);
    s.countries=[...countries,all];s.owners={grid,root};
    const select=$("rbCountry");
    select.replaceChildren(...s.countries.map(c=>new Option(c.name+" · "+c.pins.length,c.id)));
    const focus=root[districts.focused()];
    select.value=String((countries.find(c=>c.id===focus&&c.pins.length>=2)||countries[0]||all).id);
    $("rbCoverage").value="128";
  }
  function choose(s){
    if(!s.countries)catalogue(s);
    s.country=s.countries.find(c=>c.id===+$("rbCountry").value);
    const list=s.country.pins.map(p=>({...p})),limit=+$("rbCoverage").value;
    s.people??=population.cityCounts();
    const people=p=>p.place.popTarget??s.people.get(p.place)??0;
    const peak=Math.max(1,...list.map(people)),seats=new Map();
    for(const p of list){
      const o=p.place;
      p.value=(o.kind==="capital"?3:0)+(o.siteRole==="centre" ? .95 : 0)+
        ((o.kind==="port"||o.symbol==="port") ? .62 : 0)+Math.sqrt(people(p)/peak);
      if(p.province&&(!seats.has(p.province)||seats.get(p.province).value<p.value))seats.set(p.province,p);
    }
    for(const p of seats.values())p.value+=.55;
    // Balance importance with coverage. In an unranked map this spreads the
    // hubs over the country instead of depending on city creation order.
    const max=Math.min(limit,list.length),major=Math.min(max,Math.max(2,Math.ceil(Math.sqrt(max))));
    const regional=Math.min(max,Math.max(major,Math.ceil(max*.36)));
    let span=1;
    for(const axis of [0,1]){
      const v=list.map(p=>p.xy[axis]);span=Math.max(span,Math.max(...v)-Math.min(...v));
    }
    s.pins=[];
    for(let i=0;i<max;i++){
      const last=s.pins.at(-1)?.xy;
      for(const p of list)if(last)p.near=Math.min(p.near??Infinity,Math.hypot(p.xy[0]-last[0],p.xy[1]-last[1]));
      const weight=p=>p.value+(p.near||0)/span*(i<major?2:1);
      list.sort((a,b)=>weight(b)-weight(a));
      const p=list.shift();
      p.tier=i<major||p.place.kind==="capital"?0:i<regional||p.value>=.55?1:2;
      s.pins.push(p);
    }
    s.nationPool=s.pins.slice();
    routeWeave.groups(s,s.nationPool);
    s.allStops=$("rbStations").value==="all";
    if(s.kind==="rail")s.pins=routeWeave.stations(s,s.nationPool);

  }
  function boundary(s){
    delete s.field.domain;
    if(!s.national||!s.country.id)return;
    const {root,grid}=s.owners,{land}=s.field,domain=new Uint8Array(land.length);
    for(let i=0;i<domain.length;i++)domain[i]=!land[i]||root[grid[i]]===s.country.id?1:0;
    s.field.domain=domain;
  }
  // On each reachable component find terrain-cost paths from its leading hub.
  // Reserve links to the major cities first. The ordinary forest pass fills
  // the remaining gaps, including connections to existing transport lines.
  function prioritize(s,edges){
    if(s.kind==="rail")return routeWeave.railway(s,edges);
    const graph=new Map();
    function add(a,b,e){
      if(!graph.has(a))graph.set(a,[]);
      graph.get(a).push({to:b,e});
    }
    for(const e of [...s.fixed,...edges]){add(e.i,e.j,e);add(e.j,e.i,e);}
    const visited=new Set(),parent=new Map();
    for(let i=0;i<s.pins.length;i++){
      if(visited.has(i))continue;
      const open=new Map([[i,0]]);
      while(open.size){
        let u,best=Infinity;
        for(const [id,cost] of open)if(cost<best){best=cost;u=id;}
        open.delete(u);visited.add(u);
        for(const {to,e} of graph.get(u)||[]){
          if(visited.has(to))continue;
          const cost=best+(e.cost||0);
          if(cost>=(open.get(to)??Infinity))continue;
          open.set(to,cost);parent.set(to,{u,e});
        }
      }
    }
    s.pins.forEach((p,i)=>{
      if(p.tier===2)return;
      for(let a=i;parent.has(a);){
        const {u,e}=parent.get(a);a=u;
        e.priority=Math.min(e.priority??2,p.tier);
      }
    });
  }
  function merge(s,order,path){
    const stops=order.map(i=>s.pins[i].xy),i=order[0],j=order.at(-1),options=[],seen=new Set();
    const name=s.pins[i].name+" — "+s.pins[j].name;
    for(const key of ["balance","short","gentle"]){
      const points=[],corners=[];
      path.forEach((e,k)=>{
        const choice=e.options.find(v=>v.key===key)||e.options[0];
        const pts=e.i===order[k]?choice.line.points:[...choice.line.points].reverse();
        if(k)corners.push(points.length-1);
        points.push(...pts.slice(k?1:0));
      });
      if(points.length>A.nodes||seen.has(points.join()))continue;
      seen.add(points.join());
      let line={...A.fresh(s.kind,1),name,points};
      const ok=o=>routeTrunk.valid(o,stops)&&inside(s,o)&&(s.wet||P.safe(o,s.field));
      if(!ok(line)){line={...line,corners};if(!ok(line))continue;}
      const stats=P.summary(line,s.field,s.step,s.rivers);
      if(stats)options.push({line,stats,key,cost:stats.cost});
    }
    options.sort((a,b)=>a.cost-b.cost);
    if(options.length)return {i,j,name,stops,order,options,on:true,choice:0,priority:path[0].priority};
  }
  function lines(s,main,edges){
    // Extract the longest continuous paths in each tier. Keep through-stations
    // as exact nodes so that an attached branch can always be routed.
    const result=[],pool=new Set(main.filter(e=>!e.hit&&e.priority!=null));
    while(pool.size){
      const tier=pool.values().next().value.priority,adj=new Map();
      for(const e of pool)if(e.priority===tier)for(const i of [e.i,e.j]){
        if(!adj.has(i))adj.set(i,[]);
        adj.get(i).push(e);
      }
      function far(start){
        let best={v:start,path:[],order:[start],km:0};
        const stack=[best];
        while(stack.length){
          const t=stack.pop();
          const [x,y]=s.pins[t.v].xy,[sx,sy]=s.pins[start].xy;
          const air=Math.hypot(x-sx,y-sy)*s.step;
          const rank=air-.42*(t.km-air)+(s.pins[t.v].tier===0 ? .2*air:0);
          if(!best.path.length||rank>best.rank)best={...t,rank};
          for(const e of adj.get(t.v)){
            const v=e.i===t.v?e.j:e.i;
            if(t.order.includes(v))continue;
            if(t.order.length>1&&routeWeave.bend(s.pins[t.order.at(-2)].xy,s.pins[t.v].xy,s.pins[v].xy)>(s.kind==="rail"?1.08:1.3))continue;
            stack.push({v,path:[...t.path,e],order:[...t.order,v],km:t.km+e.options[0].stats.km});
          }
        }
        return best;
      }
      const {path,order}=far(far(adj.keys().next().value).v);
      if(!path.length){result.push(pool.values().next().value);pool.delete(result.at(-1));continue;}
      for(const e of path)pool.delete(e);
      const merged=path.length>1&&merge(s,order,path);
      if(merged)result.push(merged);else result.push(...path);
    }
    result.push(...main.filter(e=>e.hit||e.priority==null));
    if(s.kind==="road")result.push(...routeWeave.shortcuts(s,main,edges,result));
    // Reserve numbers for through routes. Short feeders remain in the map.
    const km=e=>e.options[0].stats.km;
    const long=result.filter(e=>e.priority===0).sort((a,b)=>km(b)-km(a));
    for(const e of long.slice(1))if(!e.order&&km(e)<Math.min(1.75*s.spacing*s.step,km(long[0])*.37))e.priority=1;
    const used=new Set(s.items.map(o=>o.ref?.toUpperCase()));let serial=0;
    for(const e of result.sort((a,b)=>(a.priority??2)-(b.priority??2)||km(b)-km(a))){
      const level=e.priority??2,rail=s.kind==="rail",prefix=rail?"R":"G";
      e.national=true;e.level=level;
      e.grade=rail?(level===0?s.grade:"rail"):["trunk","regional","local"][level];
      e.name=((e.shortcut?"补环":names[level])+" · "+e.name).slice(0,52);
      e.stops??=e.options[0].line.points.filter((_,i,a)=>!i||i===a.length-1);
      e.order??=e.hit?[e.i]:[e.i,e.j];
      let ref="";
      if(level===0){
        do{ref=prefix+(++serial);}while(used.has(ref));
        used.add(ref);
      }
      e.ref=ref;
      for(const v of e.options)v.line={...v.line,name:e.name,grade:e.grade,ref,netTier:level};
    }
    return result;
  }
  // Only called by the fresh, explicitly requested Cape Islands tour.
  function example(){
    const {items,grid}=districts.populationData(),M=settlementModel;
    const field=M.field(model,population.settings(),grid,items,[],model.rivers?.length?channelPixels():null);
    const {batch}=M.generate(field,[],M.settings({count:32,seed:"Atlas-five",density:78}),3);
    const labels=["海岬","北湾","镜湖","枫桥","澄海","长坪","青湾","榆林","西津","石堤","雪松","白溪","南浦","东林","林泉","望川","钟山","松溪","溪口","新埠","松岭","雁石","清源","灰崖","梧桐","杉镇","春山","白石","南堤","鹭湾","静水","青田"];
    studio.places.items=batch.map((p,i)=>placeArt.make({...p,...M.symbols[p.siteRole],name:labels[i],autoHalo:true,
      size:p.kind==="capital"?15:p.siteRole==="centre"?12:10,popTarget:i<5?(5-i)*80000:8000+(i*5032%14000)}));
    studio.places.visible=true;
  }
  return {catalogue,choose,boundary,inside,prioritize,lines,names,example};
})();
