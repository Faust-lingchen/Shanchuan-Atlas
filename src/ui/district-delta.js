// Both directions are resolved in the import preview before starting the worker.
function districtDelta({W,land,oldItems,previous,items,next,base,match=null,created=[]}){
  const N=land.length;
  if(!W||N%W||previous.length!==N||next.length!==N||base.length!==N)throw Error("Grid mismatch");
  const root=new Uint16Array(1+Math.max(0,...oldItems.map(t=>t.id)));
  for(const t of oldItems)root[t.id]=t.parent||t.id;
  match??=districtCountryMatch(oldItems,items).byOld;
  const known=new Set([...match,...created]);
  // Mark only changed cells. Flood each ordered owner pair in four
  // directions, so diagonally touching islands and opposite swaps stay separate.
  const labels=new Uint32Array(N),regions=[null],counts=[0,0,0,0,0];
  let count=0;
  for(let i=0;i<N;i++)if(land[i]){
    const a=root[previous[i]],b=next[i];
    if(a?(!match[a]||match[a]!==b):b){labels[i]=0xffffffff;count++;}
  }
  const q=new Uint32Array(count);
  for(let i=0;i<N;i++)if(labels[i]===0xffffffff){
    const id=regions.length;
    if(id>60000)return {fragmented:true,count};
    const from=root[previous[i]],to=next[i],keep=from?match[from]||null:0;
    const kind=!from?2:!to?3:keep&&known.has(to)?1:4;
    let x0=W,x1=0,y0=N,y1=0,filled=0,n=1;
    q[0]=i;labels[i]=id;
    function visit(j){
      if(labels[j]===0xffffffff&&next[j]===to&&root[previous[j]]===from){
        labels[j]=id;q[n++]=j;
      }
    }
    for(let k=0;k<n;k++){
      const j=q[k],x=j%W,y=(j/W)|0;
      x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);
      if(to&&!base[j])filled++;
      if(x)visit(j-1);if(x+1<W)visit(j+1);
      if(j>=W)visit(j-W);if(j+W<N)visit(j+W);
    }
    counts[kind]+=n;
    regions.push({id,kind,from,to,keep,n,x0,x1,y0,y1,filled});
  }
  counts[0]=count;
  return {labels,regions,counts,match};
}

// Edits are sparse decisions per component. Applying them always starts
// from the same post-fill candidate, never from an already edited copy.
function districtDeltaApply(next,report,edits,items){
  const allowed=new Set([0,...items.map(t=>t.id)]);
  const result=next.slice(),{regions,labels}=report;
  for(const [id,value] of edits){
    if(!allowed.has(value)||!regions[id])throw Error("Invalid assignment");
  }
  for(let i=0;i<result.length;i++)if(labels[i]&&edits.has(labels[i]))result[i]=edits.get(labels[i]);
  return result;
}
