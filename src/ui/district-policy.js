// Scope governs drawing, independent of export visibility. Lock inheritance is
// computed on demand so unlocking a country restores its provinces' own locks.
const districtPolicy=(()=>{
  function rules(items,scope="auto"){
    const {root,byId}=districtData.graph(items);
    const frozen=new Uint8Array(root.length),dependants=new Set();
    for(const o of items){
      frozen[o.id]=Number(o.locked||byId.get(o.parent)?.locked||false);
      if(o.parent&&o.locked)dependants.add(o.parent);
    }
    const blocked=id=>!!frozen[id];
    const whole=id=>blocked(id)||dependants.has(id);
    const pair=(i,j)=>{
      if(blocked(i)||blocked(j))return false;
      if(scope==="country")return root[i]!==root[j];
      if(scope==="province")return !!root[i]&&root[i]===root[j];
      return true;
    };
    // The provincial brush always uses a child owner. Its parent bounds
    // are enforced in the paint operation, including erases and fills.
    function canPaint(o){
      return !!o&&!blocked(o.id)&&(scope==="auto"||!!o.parent===(scope==="province"));
    }
    function filter(old,next){
      let changes=0;
      for(let i=0;i<next.length;i++)if(old[i]!==next[i]){
        if(!pair(old[i],next[i]))next[i]=old[i];
        else changes++;
      }
      return changes;
    }
    return {root,byId,blocked,whole,pair,canPaint,filter};
  }
  // The preview and the JSON commit share a plan. Reparenting a province
  // changes country ownership without changing any of its leaf IDs.
  function plan(items,grid,chosen,dest){
    const r=rules(items),sources=items.filter(o=>chosen.has(o.id)),target=r.byId.get(dest);
    if(!sources.length||sources.length!==chosen.size||!target||target.parent||chosen.has(dest))
      throw Error("请重新选择来源政区和目标国家。");
    const subs=!!sources[0].parent;
    if(sources.some(o=>!!o.parent!==subs))throw Error("一次只能转移同一级政区。");
    if(sources.some(o=>r.whole(o.id))||r.blocked(dest))throw Error("请先解锁涉及的领土和上级国家。");
    if(subs&&sources.some(o=>o.parent===dest))throw Error("目标国家已包含所选省州。");
    const entries=[];
    for(const o of items){
      if(!subs&&chosen.has(o.id))continue;
      const move=chosen.has(subs?o.id:o.parent);
      entries.push(move?{...o,parent:dest}:{...o});
    }
    const work=grid.slice(),before=new Uint16Array(grid.length),after=new Uint16Array(grid.length);
    let count=0;
    for(let i=0;i<grid.length;i++){
      const id=grid[i],old=r.root[id];
      before[i]=old;
      if(!chosen.has(subs?id:old)){after[i]=old;continue;}
      if(!subs&&chosen.has(id))work[i]=dest;
      after[i]=dest;
      if(mask[i])count++;
    }
    return {entries,work,before,after,count,subs};
  }
  // Export the parent colour even if all land belongs to children. Duplicate
  // checks operate on visible country colours only, excluding lakes and seas.
  function countryGrid(items,grid){
    const {root}=districtData.graph(items),visible=new Set(),out=new Uint16Array(grid.length);
    for(let i=0;i<grid.length;i++)if(mask[i]&&grid[i]){
      const id=root[grid[i]];out[i]=id;visible.add(id);
    }
    const ids=items.filter(o=>visible.has(o.id));
    if(new Set(ids.map(t=>t.color)).size!==ids.length)throw Error("有多个国家使用同一颜色。请先改色，以免重新导入时被合并。");
    return out;
  }
  return {rules,plan,countryGrid};
})();

