// Overrides belong to a single import. Colour is the stable key for a source
// region even after sampling changes the order of its transient numeric ids.
// A zero override explicitly creates a new country. Provinces are never targets.
function districtCountryMatch(oldItems,items,choices=new Map()){
  const countries=oldItems.filter(o=>!o.parent);
  const byId=new Map(countries.map(o=>[o.id,o]));
  const byOld=new Uint16Array(1+Math.max(0,...byId.keys()));
  const byNew=new Uint16Array(1+Math.max(0,...items.map(o=>o.id)));
  const unique=list=>{
    const map=new Map();
    for(const o of list){
      const key=o.color.toLowerCase();
      map.set(key,map.has(key)?0:o.id);
    }
    return map;
  };
  const existing=unique(countries),source=unique(items),mode=new Map(),conflicts=new Set();
  let linked=0,manual=0,created=0;
  function assign(t,id,how){
    byNew[t.id]=id;byOld[id]=t.id;mode.set(t.id,how);linked++;
  }
  // Manual choices take precedence over the colour heuristic in both directions.
  for(const t of items){
    const key=t.color.toLowerCase();
    if(!choices.has(key))continue;
    const id=choices.get(key);
    if(id===0){mode.set(t.id,"new");created++;continue;}
    if(!source.get(key)||!byId.has(id)||byOld[id]){
      conflicts.add(t.id);mode.set(t.id,"conflict");continue;
    }
    assign(t,id,"manual");manual++;
  }
  for(const t of items)if(!mode.has(t.id)){
    const key=t.color.toLowerCase(),id=existing.get(key);
    if(id&&source.get(key)&&!byOld[id])assign(t,id,"auto");
    else mode.set(t.id,"unmatched");
  }
  return {byOld,byNew,mode,linked,manual,created,conflicts,unmatched:items.length-linked-created};
}

// Compare raw coloured land with current country footprints. Exclude water,
// province boundaries and the importer’s inferred fill. Never auto-apply IoU.
function districtCountryOverlap(oldItems,previous,items,source,land){
  const countries=oldItems.filter(o=>!o.parent),cols=countries.length+1;
  const oldIndex=new Uint16Array(1+Math.max(0,...oldItems.map(o=>o.id)));
  const newIndex=new Uint16Array(1+Math.max(0,...items.map(o=>o.id)));
  countries.forEach((o,i)=>oldIndex[o.id]=i+1);
  for(const o of oldItems)if(o.parent)oldIndex[o.id]=oldIndex[o.parent];
  items.forEach((o,i)=>newIndex[o.id]=i+1);
  const a=new Uint32Array(cols),b=new Uint32Array(items.length+1),both=new Uint32Array(cols*b.length);
  if(previous)for(let i=0;i<land.length;i++)if(land[i]){
    const x=oldIndex[previous[i]],y=newIndex[source[i]];
    if(x)a[x]++;if(y)b[y]++;if(x&&y)both[y*cols+x]++;
  }
  function score(id,old){
    const x=oldIndex[old],y=newIndex[id],n=both[y*cols+x]||0;
    return n?n/(a[x]+b[y]-n):0;
  }
  const best=new Map();
  for(const t of items){
    let value=0,target=0;
    for(const o of countries){
      const s=score(t.id,o.id);
      if(s>value){value=s;target=o.id;}
    }
    best.set(t.id,{target,value,strong:value>=.8&&b[newIndex[t.id]]>=8});
  }
  return {best,score};
}

function districtCountrySuggestions(items,links,overlap){
  const suggestions=new Map();
  for(const t of items){
    const mode=links.mode.get(t.id),best=overlap.best.get(t.id);
    if(mode!=="auto"&&mode!=="unmatched"||!best.strong||links.byNew[t.id]===best.target)continue;
    const taken=links.byOld[best.target];
    if(taken&&links.mode.get(taken)==="manual")continue;
    suggestions.set(t.color.toLowerCase(),best.target);
  }
  return suggestions;
}
