// Local operations on district IDs. Coast, rivers and height are read-only.
const districtOps=(()=>{
  function flood(work,start,destination){
    if(!mask[start]||work[start]===destination)return 0;
    const part=districtBucket.finish(districtBucket.region(work,mask,w,start));
    return districtBucket.apply(work,part,destination);
  }
  function edge(grid,p,root,subs,allowed,land=mask){
    const reach=Math.ceil(9*p.k)+1;
    let best=null,d=(9*p.k+1)**2;
    const test=(a,b,x,y)=>{
      if(!land[a]||!land[b]||grid[a]===grid[b])return;
      if(!subs&&root[grid[a]]===root[grid[b]])return;
      if(allowed&&!allowed(grid[a],grid[b]))return;
      const r=(p.x-x)**2+(p.y-y)**2;
      if(r<d){best={a:grid[a],b:grid[b],x,y};d=r;}
    };
    for(let y=Math.max(0,(p.y|0)-reach);y<=Math.min(h-1,(p.y|0)+reach);y++){
      for(let x=Math.max(0,(p.x|0)-reach);x<=Math.min(w-1,(p.x|0)+reach);x++){
        const i=y*w+x;
        if(x)test(i-1,i,x,y+.5);
        if(y)test(i-w,i,x+.5,y);
      }
    }
    return best;
  }
  function snap(p,kind,radius){
    if(kind==="off")return p;
    let best=radius**2,point=p;
    if(kind==="river"){
      for(const r of model.rivers)for(let j=1;j<r.path.length;j++){
        const [x,y]=r.path[j-1],dx=r.path[j][0]-x,dy=r.path[j][1]-y;
        const t=clamp(((p.x-x)*dx+(p.y-y)*dy)/(dx*dx+dy*dy||1),0,1);
        const u=x+dx*t,v=y+dy*t,d=(u-p.x)**2+(v-p.y)**2;
        if(d<best&&mask[(v|0)*w+(u|0)]){point={...p,x:u,y:v,river:r,station:j-1+t};best=d;}
      }
    }else if(kind==="ridge"){
      for(let y=Math.max(1,Math.floor(p.y-radius));y<=Math.min(h-2,p.y+radius);y++)
        for(let x=Math.max(1,Math.floor(p.x-radius));x<=Math.min(w-2,p.x+radius);x++){
          const i=y*w+x,z=model.meters[i],d=(x+.5-p.x)**2+(y+.5-p.y)**2;
          if(!mask[i]||d>radius**2)continue;
          for(const s of [1,w,w-1,w+1]){
            const diff=Math.min(z-model.meters[i-s],z-model.meters[i+s]);
            if(!mask[i-s]||!mask[i+s]||diff<=0)continue;
            const cost=d/(1+Math.sqrt(diff));
            if(cost<best){best=cost;point={...p,x:x+.5,y:y+.5};}
          }
        }
    }
    return point;
  }
  function follow(points,closed){
    const result=[];
    for(let i=0;i<points.length;i++){
      const a=points[i],b=points[(i+1)%points.length];result.push(a);
      if(!a.river||a.river!==b.river||!closed&&i===points.length-1)continue;
      const step=a.station<b.station?1:-1;
      const start=step===1?Math.floor(a.station)+1:Math.ceil(a.station)-1;
      for(let j=start;(b.station-j)*step>0;j+=step){
        const [x,y]=a.river.path[j];result.push({x,y});
        if(result.length>16000)return points;
      }
    }
    return result;
  }
  // Pull the original two-region interface through a compact, decaying
  // displacement field. Never sample a third owner or a pixel in water.
  function pull(grid,work,e,p,r,kind,land=mask){
    const dx=p.x-e.x,dy=p.y-e.y,len=Math.hypot(dx,dy),size=Math.max(r,5);
    const tx=dx/(len||1),ty=dy/(len||1),L=Math.min(len,size*2);
    const x1=e.x+tx*L,y1=e.y+ty*L;
    const pair=v=>v===e.a||v===e.b;
    const lo=Math.max(0,Math.floor(Math.min(e.x,x1)-size)),hi=Math.min(w-1,Math.ceil(Math.max(e.x,x1)+size));
    for(let y=Math.max(0,Math.floor(Math.min(e.y,y1)-size));y<=Math.min(h-1,Math.max(e.y,y1)+size);y++)
      for(let x=lo;x<=hi;x++){
        const i=y*w+x;if(!land[i]||!pair(grid[i]))continue;
        const along=clamp((x+.5-e.x)*tx+(y+.5-e.y)*ty,0,L);
        const q=1-((x+.5-e.x-tx*along)**2+(y+.5-e.y-ty*along)**2)/(size*size);
        if(q<=0)continue;
        if(kind==="smooth"){
          let a=0,b=0;
          for(let v=Math.max(0,y-2);v<=Math.min(h-1,y+2);v++)
            for(let u=Math.max(0,x-2);u<=Math.min(w-1,x+2);u++){
              const j=v*w+u;if(!land[j])continue;
              if(grid[j]===e.a)a++;if(grid[j]===e.b)b++;
            }
          if(Math.abs(a-b)>=3)work[i]=a>b?e.a:e.b;
          continue;
        }
        const shift=L*q*q*(3-2*q);
        const u=Math.floor(x+.5-tx*shift),v=Math.floor(y+.5-ty*shift),j=v*w+u;
        if(u<0||u>=w||v<0||v>=h||!land[j]||!pair(grid[j])||grid[i]===grid[j])continue;
        // Do not pull across straits, lakes or intervening neighbours.
        let ok=true;
        for(let k=1;k<shift;k++){
          const t=Math.floor(y+.5-ty*k)*w+Math.floor(x+.5-tx*k);
          if(!land[t]||!pair(grid[t])){ok=false;break;}
        }
        if(ok)work[i]=grid[j];
      }
  }
  // Small continuous terrain-biased warp, applied only where exactly two
  // owners meet. Require a wide, dry neighbourhood and leave junctions fixed.
  function natural(grid,id,root,land=mask){
    const out=grid.slice(),r=clamp(Math.round(w/850),2,5),province=root[id]!==id;
    const own=v=>province?v===id:root[v]===id;
    const stride=Math.max(8,w/125);
    for(let y=r+1;y<h-r-1;y++)for(let x=r+1;x<w-r-1;x++){
      const i=y*w+x,a=grid[i];
      if(!land[i]||!a)continue;
      const t=x/stride,u=y/stride;
      const dx=Math.round(r*(.62*Math.sin(u+1.6*t)+.32*Math.sin(u*3.2-t)));
      const dy=Math.round(r*(.58*Math.sin(1.8*t-u)+.32*Math.cos(3.4*t+u)));
      const j=i+dy*w+dx,b=grid[j];
      if(!b||!mask[j]||own(a)===own(b)||province&&root[a]!==root[b])continue;
      let wet=false,left=0,right=0,ridge=false;
      const m=model.meters;
      for(let v=y-r-1;v<=y+r+1&&!wet;v++)for(let z=x-r-1;z<=x+r+1;z++){
        const k=v*w+z;
        if(!mask[k]||grid[k]!==a&&grid[k]!==b){wet=true;break;}
        if(grid[k]===a)left++;else right++;
        if(Math.abs(m[k]-m[i])>240)ridge=true;
      }
      if(wet||Math.min(left,right)<r*3||ridge&&Math.abs(m[i]-m[j])>90)continue;
      out[i]=b;
    }
    return out;
  }
  // Audit disconnected land, enclosed holes and specks. Disconnected
  // islands, large enclaves and the largest part of each owner survive.
  function inspect(grid,root,threshold){
    const n=grid.length,q=new Uint32Array(n),seen=new Uint8Array(n),largest=new Map(),parts=[];
    let loose=0,holes=0;
    for(let i=0;i<n;i++){
      if(seen[i]||!mask[i])continue;
      let end=1,coast=false;q[0]=i;seen[i]=1;
      const id=grid[i],votes=new Map();
      function touch(j){
        if(!mask[j]){coast=true;return;}
        if(grid[j]!==id){
          const k=grid[j];
          if(k&&(!id||root[id]===id||root[k]===root[id]))votes.set(k,(votes.get(k)||0)+1);
        }else if(!seen[j]){seen[j]=1;q[end++]=j;}
      }
      for(let j=0;j<end;j++){
        const t=q[j],x=t%w;
        if(x)touch(t-1);else coast=true;
        if(x<w-1)touch(t+1);else coast=true;
        if(t>=w)touch(t-w);else coast=true;
        if(t<n-w)touch(t+w);else coast=true;
      }
      if(!id&&(coast||!votes.size||end>threshold))continue;
      let dest=0,max=0;
      for(const [k,v] of votes)if(v>max){dest=k;max=v;}
      if(parts.length>50000)throw Error("碎片过多，请从原图重新导入并清除旧界线。");
      const part={id,dest,at:i,n:end,coast,cells:!coast&&dest&&end<=threshold?q.slice(0,end):null};
      if(id&&end>(largest.get(id)?.n||0))largest.set(id,part);
      parts.push(part);
    }
    const out=grid.slice(),spots=[];
    for(const a of parts)if(a!==largest.get(a.id)){
      if(a.id)loose++;else holes++;
      if(a.cells)for(const j of a.cells)out[j]=a.dest;
      if(spots.length<500)spots.push({at:a.at,n:a.n,changed:!!a.cells,id:a.id});
    }
    return {grid:out,loose,holes,spots};
  }
  // Approximate provincial centres by farthest-point sampling, then grow
  // along land by travel cost. Crossing a river or steep slope costs extra.
  function provinces(grid,id,ids){
    const cells=[],n=grid.length,dist=new Float32Array(n).fill(Infinity);
    let cx=0,cy=0;
    for(let i=0;i<n;i++)if(mask[i]&&grid[i]===id){cells.push(i);cx+=i%w;cy+=i/w|0;}
    if(cells.length<ids.length*4)throw Error("当前国家的空白领土不足，请减少省州数量。");
    const out=grid.slice(),seeds=[],rivers=new Uint8Array(n);
    for(const r of model.rivers)for(let k=1;k<r.path.length;k++){
      const [x,y]=r.path[k-1],dx=r.path[k][0]-x,dy=r.path[k][1]-y,num=Math.ceil(Math.hypot(dx,dy)*1.5)||1;
      for(let j=0;j<=num;j++)rivers[(y+dy*j/num|0)*w+(x+dx*j/num|0)]=1;
    }
    // A farthest coastal pixel may be a detached skerry. Prefer seeds with
    // enough continuous land around them, then assign small islands as usual.
    const margin=Math.min(16,Math.floor(Math.sqrt(cells.length/ids.length)*.13));
    const inland=margin?cells.filter(i=>{
      if(i%w<margin||i%w+margin>=w)return false;
      for(let j=1;j<=margin;j++){
        if(grid[i-j]!==id||grid[i+j]!==id||grid[i-j*w]!==id||grid[i+j*w]!==id)return false;
      }
      return true;
    }):[];
    const candidates=inland.length>=Math.max(ids.length*4,cells.length*.12)?inland:cells;
    cx/=cells.length;cy/=cells.length;
    let seed=candidates[0],min=Infinity;
    for(const i of candidates){const d=(i%w-cx)**2+((i/w|0)-cy)**2;if(d<min){min=d;seed=i;}}
    for(const v of ids){
      seeds.push(seed);out[seed]=v;
      const x=seed%w,y=seed/w|0;let best=-1;
      for(const i of candidates){
        dist[i]=Math.min(dist[i],(i%w-x)**2+((i/w|0)-y)**2);
        if(dist[i]>best){seed=i;best=dist[i];}
      }
    }
    const buckets=Array.from({length:9},()=>[]);let pending=0;
    dist.fill(Infinity);
    for(const s of seeds){dist[s]=0;buckets[0].push(s);pending++;}
    for(let step=0;pending;step++){
      const q=buckets[step%9];
      while(q.length){
        const i=q.pop();pending--;if(dist[i]!==step)continue;
        for(const j of [i-1,i+1,i-w,i+w]){
          if(grid[j]!==id||!mask[j]||Math.abs(i%w-j%w)>1)continue;
          const next=step+1+3*rivers[j]+Math.min(4,Math.floor(Math.abs(model.meters[i]-model.meters[j])/100));
          if(next>=dist[j])continue;
          dist[j]=next;out[j]=out[i];buckets[next%9].push(j);pending++;
        }
      }
    }
    for(const i of cells)if(out[i]===id){
      let best=Infinity;
      for(const s of seeds){
        const d=(i%w-s%w)**2+((i/w|0)-(s/w|0))**2;
        if(d<best){best=d;out[i]=out[s];}
      }
    }
    return out;
  }
  return {edge,pull,snap,follow,natural,inspect,provinces,flood};
})();
