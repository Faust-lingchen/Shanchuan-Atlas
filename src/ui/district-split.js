// Components refer to the unextended import only. Anchors are stable cell
// indices within that exact grid. Province borders never split a component.
function districtSplitScan(W,grid,previous,oldItems=[]){
  if(!W||grid.length%W||previous&&previous.length!==grid.length)throw Error("Grid mismatch");
  const labels=new Uint16Array(grid.length),rows=[],bySource=new Map();
  const root=new Uint16Array(1+Math.max(0,...oldItems.map(o=>o.id)));
  for(const o of oldItems)root[o.id]=o.parent||o.id;
  const votes=new Uint32Array(root.length),used=[];
  let q=new Uint32Array(Math.min(4096,grid.length));
  for(let at=0;at<grid.length;at++){
    const source=grid[at];
    if(!source||labels[at])continue;
    if(rows.length===60000)return {fragmented:true};
    const id=rows.length+1;
    let x0=W,y0=grid.length,x1=0,y1=0,n=0;
    function visit(i){
      if(labels[i]||grid[i]!==source)return;
      if(n===q.length){
        const next=new Uint32Array(Math.min(grid.length,2*n));next.set(q);q=next;
      }
      labels[i]=id;q[n++]=i;
    }
    visit(at);
    for(let j=0;j<n;j++){
      const i=q[j],x=i%W,y=Math.floor(i/W);
      if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;
      const owner=previous&&root[previous[i]];
      if(owner&&votes[owner]++===0)used.push(owner);
      if(x)visit(i-1);if(x+1<W)visit(i+1);
      if(i>=W)visit(i-W);if(i+W<grid.length)visit(i+W);
    }
    let owner=0,top=0;
    for(const k of used){
      if(votes[k]>top){owner=k;top=votes[k];}
      votes[k]=0;
    }
    used.length=0;
    const row={id,at,source,x0,y0,x1,y1,n,owner,share:top/n};
    rows.push(row);
    if(!bySource.has(source))bySource.set(source,[]);
    bySource.get(source).push(row);
  }
  for(const parts of bySource.values())parts.sort((a,b)=>b.n-a.n||a.at-b.at);
  return {rows,bySource,labels};
}

// A strong majority for a whole component is required. Unknown or ambiguous
// pieces stay with the original colour. Small islands can follow a mainland.
function districtSplitProposal(parts,anchor,existing,blocked){
  const totals=new Map();
  for(const r of parts)if(r.share>=.8)totals.set(r.owner,(totals.get(r.owner)||0)+r.n);
  const eligible=[...totals].filter(([,n])=>n>=8).sort((a,b)=>b[1]-a[1]);
  const result=new Map();
  if(eligible.length<2)return result;
  const keep=anchor||eligible[0][0];
  if(!eligible.some(([k])=>k===keep))return result;
  const colours=new Map(),reserved=new Set(blocked);
  for(const [key] of eligible){
    const c=existing.get(key)?.color.toLowerCase();
    if(c&&key!==keep&&!reserved.has(c)){
      colours.set(key,c);reserved.add(c);
    }
  }
  for(const r of parts)if(r.share>=.8&&colours.has(r.owner))result.set(r.at,colours.get(r.owner));
  return result;
}

// Every new group has a unique output colour, so the usual matcher, gap
// filling, border review and saved PNG masks all see the same countries.
function districtSplitBuild(raw,scan,changes){
  if(!changes.size)return raw;
  const {items,grid}=raw,byId=new Map(items.map(o=>[o.id,o]));
  const taken=new Set(items.map(o=>o.color.toLowerCase()));
  const groups=new Map(),targets=new Uint16Array(scan.rows.length+1),kept=new Set();
  const entries=items.slice();
  let found=0;
  for(const row of scan.rows){
    const source=byId.get(row.source);
    if(!source||grid[row.at]!==row.source)throw Error("Stale area");
    if(!changes.has(row.at)){targets[row.id]=row.source;kept.add(row.source);continue;}
    found++;
    const colour=changes.get(row.at);
    if(!/^#[a-f0-9]{6}$/.test(colour)||taken.has(colour))throw Error("Colour conflict");
    if(!groups.has(colour)){
      if(entries.length>=512)throw Error("Country limit");
      const id=entries.length+1;
      groups.set(colour,{id,source:row.source});
      entries.push(districtData.entry({color:colour},id));
    }
    const out=groups.get(colour);
    if(out.source!==row.source)throw Error("Conflicting groups");
    targets[row.id]=out.id;
  }
  if(found!==changes.size||[...groups.values()].some(g=>!kept.has(g.source)))throw Error("Invalid split");
  const next=new Uint16Array(grid.length);
  for(let i=0;i<grid.length;i++)next[i]=targets[scan.labels[i]];
  return {...raw,items:entries,grid:next};
}
