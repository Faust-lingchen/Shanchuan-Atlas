// Colour is a category, not a distance. Two broad areas with nearly
// identical colours can be different countries. Look at spatial support.
const districtImport=(()=>{
  const hex=c=>"#"+c.toString(16).padStart(6,"0");
  function detect(bytes,W,H,land,policy="auto",exclude=[]){
    const n=W*H,rank=new Uint32Array(n),table=new Map(),colors=[null];
    const row=new Uint16Array(W+1);
    let count=0;
    // Maximal homogeneous square ending at this pixel, using one padded row.
    for(let y=0,i=0;y<H;y++){
      let diag=0;
      for(let x=0;x<W;x++,i++){
        const up=row[x+1],j=4*i;
        if(!land[i]||bytes[j+3]<128){diag=up;row[x+1]=0;continue;}
        const c=(bytes[j]<<16)|(bytes[j+1]<<8)|bytes[j+2];
        let o=table.get(c);
        if(!o){
          if(table.size>=65536)throw Error("颜色过多，请使用平涂政区图，避免渐变或地形阴影。");
          o={c,id:colors.length,n:0,span:0,core:0,edges:0};colors.push(o);table.set(c,o);
        }
        rank[i]=o.id;o.n++;count++;
        const left=x&&rank[i-1]===o.id,above=y&&rank[i-W]===o.id;
        const d=left&&above&&rank[i-W-1]===o.id?1+Math.min(row[x],up,diag):1;
        diag=up;row[x+1]=d;o.span=Math.max(o.span,d);
        if(d>=4)o.core++;
        o.edges+=4-2*left-2*above;
      }
    }
    if(!count)throw Error("陆地范围内没有不透明的分区颜色。");
    const sorted=colors.slice(1).sort((a,b)=>b.n-a.n),broad=sorted.filter(o=>o.span>=5);
    const limit=clamp(Math.round(Math.max(W,H)/500),3,9);
    // A thin line touches two different broad colours on opposite sides.
    // Do not infer a line from darkness alone (dark nations are legitimate).
    const thin=new Set(sorted.filter(o=>o.n>=12&&o.span<=limit+2&&o.edges/o.n>.27).map(o=>o.id));
    if(thin.size&&broad.length>=2){
      const probe=(i,step,id)=>{
        for(let d=1;d<=limit+2;d++){
          const k=i+step*d;
          if(k<0||k>=n||Math.abs(step)===1&&(k/W|0)!==(i/W|0))break;
          const v=rank[k];if(!v)break;
          if(v!==id&&colors[v].span>=5)return v;
        }
        return 0;
      };
      for(let i=0;i<n;i++)if(thin.has(rank[i])){
        const id=rank[i];
        for(const step of [1,W]){
          const a=probe(i,step,id),b=a&&probe(i,-step,id);
          if(a&&b&&a!==b){colors[id].across=(colors[id].across||0)+1;break;}
        }
      }
    }
    const likely=o=>o.across>o.n*.33&&o.span<=limit+1&&o.n>=Math.max(18,Math.sqrt(count)*.08);
    const noisy=sorted.length>512||sorted.length>Math.max(16,broad.length*3)&&sorted.some(o=>o.span>=8);
    const suspicious=sorted.some(likely);
    const clean=policy==="clean"||policy==="auto"&&(noisy||suspicious);
    const blocked=new Set(exclude),seeds=new Uint16Array(colors.length),items=[];
    const omitted=[];
    for(const o of sorted){
      // Retain isolated solid islands even if too small to contain a large core.
      const fringe=o.span<Math.max(3,limit)&&o.core<o.n*.25;
      const ink=likely(o)||noisy&&fringe||policy==="clean"&&(o.span<=2||o.core<o.n*.1);
      const color=hex(o.c);
      if(blocked.has(color)||clean&&ink){omitted.push(o);continue;}
      if(items.length>=512)throw Error("超过 512 个分区，请改用「清除旧界线」或使用纯色分区图。");
      const id=items.length+1;seeds[o.id]=id;
      items.push(districtData.entry({name:"政区 "+id,color},id));
    }
    if(!items.length||clean&&count>1024&&omitted.reduce((a,o)=>a+o.n,0)>count*.6)
      throw Error("没有足够的稳定色块。请改用「保留原色」或导入纯色分区图。");
    const grid=new Uint16Array(n);
    let repair=0;
    for(let i=0;i<n;i++)if(rank[i]){
      const o=colors[rank[i]];
      grid[i]=seeds[o.id];
      if(!grid[i]){
        repair++;
      }
    }
    let vacant=0;
    if(repair){
      const q=new Uint32Array(repair);
      let end=0;
      function pop(i){
        let v=i%W&&grid[i-1]||(i%W!==W-1&&grid[i+1])||grid[i-W]||grid[i+W];
        if(v){q[end++]=i;return v;}
        return 0;
      }
      // Queue whole rings before writing any of them to avoid scan bias.
      for(let i=0;i<n;i++)if(rank[i]&&!grid[i])rank[i]=pop(i)||0;
      const add=i=>{
        if(i>=0&&i<n&&!grid[i]&&!rank[i]&&land[i]&&bytes[i*4+3]>=128)rank[i]=pop(i);
      };
      for(let start=0;start<end;){
        const boundary=end;
        for(let k=start;k<boundary;k++)grid[q[k]]=rank[q[k]];
        for(;start<boundary;start++){
          const i=q[start];if(i%W)add(i-1);if(i%W!==W-1)add(i+1);add(i-W);add(i+W);
        }
      }
      // Majority smoothing is restricted to interpolated cells. Never
      // rewrite a single confirmed country pixel, water or blank pixel.
      const votes=new Uint8Array(513),near=new Uint16Array(9);
      for(let pass=0;pass<2;pass++){
        for(let k=0;k<end;k++){
          const i=q[k],x=i%W;let best=grid[i],m=0;
          for(let y=i-W;y<=i+W;y+=W)for(let j=y-(x>0);j<=y+(x<W-1);j++){
            const id=grid[j];if(!id)continue;
            near[m++]=id;votes[id]++;
          }
          for(let j=0;j<m;j++)if(votes[near[j]]>votes[best])best=near[j];
          for(let j=0;j<m;j++)votes[near[j]]=0;
          rank[i]=best;
        }
        for(let k=0;k<end;k++)grid[q[k]]=rank[q[k]];
      }
      vacant=repair-end;
      if(vacant){
        // A small, isolated landmass may have been classified as fringe.
        // Restore its own colour if possible, otherwise leave it unassigned.
        for(let i=0;i<n;i++)if(!grid[i]&&land[i]&&bytes[4*i+3]>=128){
          const c=(bytes[4*i]<<16)|(bytes[4*i+1]<<8)|bytes[4*i+2],o=table.get(c);
          if(blocked.has(hex(c))||o.n<2||likely(o))continue;
          if(!seeds[o.id]&&items.length<512){
            const id=items.length+1;seeds[o.id]=id;items.push(districtData.entry({color:hex(c)},id));
          }
          if(seeds[o.id]){grid[i]=seeds[o.id];vacant--;}
        }
      }
      repair=end;
    }
    return {grid,items,count:count-vacant,merged:sorted.length-items.length,repair,vacant,clean,noisy,suspicious,
      rejected:omitted.filter(o=>!seeds[o.id]).slice(0,8).map(o=>hex(o.c))};
  }
  // A uniform sea colour is a suggestion only. A real country may be white
  // or blue too. Never remove a visible colour without an explicit choice.
  function seaColor(bytes,land){
    const step=Math.max(1,Math.floor(land.length/80000));
    let total=0,lead=0,candidate=-1,agree=0;
    const color=i=>bytes[i*4+3]<128?-1:(bytes[4*i]<<16)|(bytes[4*i+1]<<8)|bytes[4*i+2];
    for(let i=0;i<land.length;i+=step)if(!land[i]){
      const c=color(i);total++;
      if(!lead)candidate=c;
      lead+=c===candidate?1:-1;
    }
    if(candidate<0||total<12)return "";
    for(let i=0;i<land.length;i+=step)if(!land[i]&&color(i)===candidate)agree++;
    return agree>=.8*total?hex(candidate):"";
  }

  // Multi-source flood in synchronous rings. An unassigned island is
  // unreachable. There are no diagonal shortcuts through sea or lakes.
  // Imported IDs are 1..512. The high bit marks a pending vote for this
  // ring. Pending votes are invisible to other cells until the ring closes.
  function extend(grid,land,W,limit=Infinity){
    const n=grid.length,waiting=32768;
    let empty=0;
    for(let i=0;i<n;i++)if(land[i]&&!grid[i])empty++;
    if(!empty||!(limit>0))return {grid,filled:0,left:empty};
    const out=grid.slice(),q=new Uint32Array(empty),near=new Uint16Array(4);
    let end=0;
    function offer(i){
      if(i<0||i>=n||!land[i]||out[i])return;
      const x=i%W;
      near[0]=x?out[i-1]:0;near[1]=x<W-1?out[i+1]:0;
      near[2]=out[i-W]||0;near[3]=out[i+W]||0;
      let winner=0,score=0;
      for(let k=0;k<4;k++){
        const id=near[k];
        if(!id||id>=waiting)continue;
        const votes=(near[0]===id)+(near[1]===id)+(near[2]===id)+(near[3]===id);
        if(votes>score||votes===score&&id<winner){winner=id;score=votes;}
      }
      if(winner){out[i]=winner|waiting;q[end++]=i;}
    }
    for(let i=0;i<n;i++)if(land[i]&&!grid[i])offer(i);
    for(let at=0,distance=1;at<end;distance++){
      const stop=end;
      for(let j=at;j<stop;j++)out[q[j]]&=waiting-1;
      if(distance>=limit||end===empty)break;
      for(;at<stop;at++){
        const i=q[at];
        if(i%W)offer(i-1);
        if(i%W!==W-1)offer(i+1);
        offer(i-W);offer(i+W);
      }
    }
    return {grid:end?out:grid,filled:end,left:empty-end};
  }
  return {detect,extend,seaColor};
})();
