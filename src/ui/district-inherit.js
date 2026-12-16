// Use the same resolved country identities as border review.
// An old province id remains stable even when the importer changes colour order.
function districtInheritance({W,land,previous,oldItems,next,items,retain=true,extend=false,links=null}){
  const n=land.length;
  if(!W||n%W||previous.length!==n||next.length!==n)throw Error("Grid mismatch");
  const maximum=Math.max(0,...oldItems.map(o=>o.id),...items.map(o=>o.id));
  const owner=new Uint16Array(maximum+1),parents=new Set(),reserved=new Set();
  const {byNew}=links||districtCountryMatch(oldItems,items);
  const prior=new Map(oldItems.filter(o=>!o.parent).map(o=>[o.id,o]));
  for(const o of oldItems){
    owner[o.id]=o.parent||o.id;reserved.add(o.id);
    if(o.parent)parents.add(o.parent);
  }
  const remap=new Uint16Array(maximum+1),matched=new Set();
  let free=1;
  const countries=items.map(t=>{
    const old=prior.get(byNew[t.id]);
    let id;
    if(old){id=old.id;matched.add(id);}
    else{
      while(reserved.has(free))free++;
      id=free++;reserved.add(id);
    }
    remap[t.id]=id;
    return old&&retain?{...old,color:t.color}:{...t,id};
  });
  const rows=[],byId=[],kept=[];
  for(const o of oldItems)if(o.parent){
    const keep=matched.has(o.parent);
    const row={id:o.id,parent:o.parent,name:o.name,color:o.color,keep,before:0,retained:0,gained:0};
    byId[o.id]=row;rows.push(row);
    if(keep)kept.push({...o});
  }
  const grid=new Uint16Array(n);
  // State 1 is newly acquired land in a country with a provincial system.
  // State 2 is that same land after assignment. Existing direct rule stays put.
  const changes=new Uint8Array(n);
  let acquired=0,allocated=0,restored=0;
  for(let i=0;i<n;i++)if(land[i]){
    const oldId=previous[i],row=byId[oldId],dest=remap[next[i]];
    if(row)row.before++;
    if(!dest)continue;
    if(row?.keep&&row.parent===dest){
      grid[i]=oldId;row.retained++;restored++;
    }else{
      grid[i]=dest;
      if(owner[oldId]!==dest&&parents.has(dest)){
        changes[i]=1;acquired++;
      }
    }
  }
  if(extend&&acquired){
    // Multi-source breadth first search. Stage each wave before writing so
    // traversal order cannot break ties. Lowest original province id wins.
    const queue=new Uint32Array(acquired),staged=new Uint16Array(n);
    let end=0;
    function offer(i,id,country){
      if(changes[i]!==1||grid[i]!==country)return;
      if(!staged[i])queue[end++]=i;
      if(!staged[i]||id<staged[i])staged[i]=id;
    }
    function spread(i){
      const id=grid[i],p=byId[id];
      if(!p)return;
      const x=i%W;
      if(x)offer(i-1,id,p.parent);
      if(x+1<W)offer(i+1,id,p.parent);
      if(i>=W)offer(i-W,id,p.parent);
      if(i+W<n)offer(i+W,id,p.parent);
    }
    for(let i=0;i<n;i++)if(byId[grid[i]])spread(i);
    for(let start=0;start<end;){
      const stop=end;
      for(let k=start;k<stop;k++){
        const i=queue[k],id=staged[i];
        grid[i]=id;changes[i]=2;byId[id].gained++;allocated++;
      }
      for(let k=start;k<stop;k++)spread(queue[k]);
      start=stop;
    }
  }
  let intact=0,adjusted=0,empty=0,missing=0;
  for(const r of rows){
    r.after=r.retained+r.gained;
    if(!r.keep){missing++;r.kind="missing";}
    else if(!r.after){empty++;r.kind="empty";}
    else if(r.before!==r.retained||r.gained){adjusted++;r.kind="adjusted";}
    else{intact++;r.kind="intact";}
  }
  const result=countries.concat(kept);
  return {grid,items:result,changes,rows,acquired,allocated,direct:acquired-allocated,
    intact,adjusted,missing,empty,restored,kept:kept.length,overflow:result.length>512};
}
