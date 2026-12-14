// Regularize the derived habitat only. All distances are in the map's grid.
// A land pixel always has the same class in statistics, the picker and SVG.
function tidyEcotones({w,h,mask,meters,habitat:H,biome:B,banks},level){
  if(!level)return;
  const n=w*h,scale=Math.max(.75,Math.min(2.25,Math.max(w,h)/1514));
  const preset=[
    null,
    {passes:1,blend:.32,area:4,conf:.79,lead:.23,purity:.65},
    {passes:2,blend:.48,area:12,conf:.91,lead:.15,purity:.56},
    {passes:3,blend:.61,area:30,conf:.975,lead:.09,purity:.49}
  ][level];
  const limit=Math.max(3,Math.round(preset.area*scale*scale));
  const dx=[-1,1,0,0,-1,1,-1,1],dy=[0,0,-1,1,-1,1,1,-1];
  const dir=dx.map((v,k)=>v+dy[k]*w);
  const tmp=new Uint32Array(n),state=new Uint8Array(n),support=new Float64Array(13);
  const sums=new Float64Array(13),sample=new Int32Array(13),best=new Float64Array(13);
  const temp=c=>c&4095,wet=c=>c>>>24,moist=c=>(c>>>12)&4095;
  const join=(t,m,q)=>((Math.round(q)<<24)|(Math.round(m)<<12)|Math.round(t))>>>0;
  const mix=(a,b,f)=>join(temp(a)+(temp(b)-temp(a))*f,moist(a)+(moist(b)-moist(a))*f,wet(a)+(wet(b)-wet(a))*f);
  function neighbour(i,x,k){
    if(x+dx[k]<0||x+dx[k]>=w)return -1;
    const j=i+dir[k];
    if(!mask[j])return -1;
    // No diagonal transfer across a shore, strait or corner-touching islands.
    if(k>=4&&(!mask[i+dx[k]]||!mask[i+dy[k]*w]))return -1;
    return j;
  }
  function similarity(i,j,a,b){
    const dz=(meters[i]-meters[j])/(52+.065*Math.min(meters[i],meters[j]));
    const dt=(temp(a)-temp(b))/100,dm=(moist(a)-moist(b))/320,dq=(wet(a)-wet(b))/112;
    return 1/(1+dz*dz+dt*dt+dm*dm+dq*dq);
  }
  // Edge-aware diffusion precedes thresholding. Re-read the previous pass,
  // so scans in opposite directions give the same field.
  for(let pass=0;pass<preset.passes;pass++){
    for(let i=0;i<n;i++){
      if(!mask[i])continue;
      const a=H[i],x=i%w;let t=0,m=0,q=0,total=0,dev=0;
      for(let k=0;k<8;k++){
        const j=neighbour(i,x,k);if(j<0)continue;
        const b=H[j],weight=(k<4?1:.64)*similarity(i,j,a,b);
        total+=weight;t+=weight*temp(b);m+=weight*moist(b);q+=weight*wet(b);dev+=weight*Math.abs(wet(b)-wet(a));
      }
      const f=preset.blend/Math.max(total,3.5);
      const bank=banks?.[i]||0;
      // A river is a thin source of moisture. Limit loss toward the banks,
      // favouring wetter neighbours only within the modelled river corridor.
      const qStep=(q-wet(a)*total+dev*.52*Math.min(1,bank*3))*f;
      tmp[i]=join(temp(a)*(1-total*f)+t*f,moist(a)*(1-total*f)+m*f,wet(a)+qStep*(qStep<0?1-Math.min(.83,bank*1.1):1));
    }
    H.set(tmp);
  }
  for(let i=0;i<n;i++)if(mask[i])B[i]=dominantHabitat(H[i]);
  // Strong habitat evidence, narrow floodplains and steep ridges have priority.
  function protectedSite(i,region=false){
    const id=B[i],c=H[i];
    if(!region&&id===12&&banks?.[i]>.46&&wet(c)>=146)return true;
    // Keep an existing continuous ribbon supported for two cells both ways.
    if(!region){
      const x=i%w;
      for(let k=0;k<8;k+=2){
        if(x<2*Math.abs(dx[k])||x+2*Math.abs(dx[k])>=w)continue;
        const d=dir[k];
        if(B[i+d]===id&&B[i-d]===id&&B[i+d*2]===id&&B[i-d*2]===id&&
          (k<4||id===12&&banks?.[i]>.4))return true;
      }
    }
    ecoWeights(c,.65,support);
    if(support[id]>=preset.conf&&(!region||id!==12||wet(c)>=209))return true;
    const x=i%w;let high=-Infinity,low=Infinity;
    for(let k=0;k<4;k++){
      const j=neighbour(i,x,k);if(j<0)continue;
      high=Math.max(high,meters[j]);low=Math.min(low,meters[j]);
    }
    return meters[i]-high>45+meters[i]*.028||low-meters[i]>45+meters[i]*.028;
  }
  // Preserve the original gradient as far as possible when changing labels.
  // Stop on the target side of the actual threshold, never invent a third class.
  function toward(i,j){
    const a=H[i],b=H[j],id=B[j];
    let lo=0,hi=1;
    for(let t=0;t<7;t++){
      const f=(lo+hi)*.5;
      if(dominantHabitat(mix(a,b,f))===id)hi=f;else lo=f;
    }
    const value=mix(a,b,hi+(1-hi)*.53);
    return dominantHabitat(value)===id?value:b;
  }
  // Mark 4-connected patches with insufficient area. Each component is visited
  // once. A long chain of diagonally touching pixels cannot serve as its own core.
  function regions(){
    state.fill(0);
    let weak=0;
    for(let root=0;root<n;root++){
      if(!mask[root]||state[root])continue;
      const id=B[root];tmp[0]=root;state[root]=1;
      let size=1;
      for(let a=0;a<size;a++){
        const i=tmp[a],x=i%w;
        for(let k=0;k<4;k++){
          const j=neighbour(i,x,k);
          if(j<0||state[j]||B[j]!==id)continue;
          state[j]=1;tmp[size++]=j;
        }
      }
      if(size<=limit){
        for(let a=0;a<size;a++){
          const i=tmp[a];
          if(!protectedSite(i,true)){state[i]=2;weak++;}
        }
      }
    }
    return weak;
  }
  function ballot(i,restricted){
    const x=i%w;
    sums.fill(0);best.fill(0);
    let winner=0,total=0;
    for(let k=0;k<8;k++){
      const j=neighbour(i,x,k);if(j<0||restricted&&state[j]!==1)continue;
      const id=B[j],s=similarity(i,j,H[i],H[j]);
      if(s<.08)continue;
      const v=(k<4?1:.62)*s;
      total+=v;sums[id]+=v;
      if(v>best[id]){best[id]=v;sample[id]=j;}
      if(sums[id]>sums[winner])winner=id;
    }
    if(!winner||winner===B[i])return -1;
    if(restricted)return sums[winner]>=.26?sample[winner]:-1;
    if(total<1.45||sums[winner]<preset.purity*total||sums[winner]-sums[B[i]]<preset.lead*total)return -1;
    return sample[winner];
  }
  function commit(){
    let edits=0;
    for(let i=0;i<n;i++)if(tmp[i]){
      H[i]=tmp[i];B[i]=dominantHabitat(tmp[i]);state[i]=1;edits++;
    }
    return edits;
  }
  function absorb(){
    let weak=regions();
    // Grow from stable neighbours in simultaneous waves. Leave isolated
    // islands unchanged when there is no eligible core on the same landmass.
    for(let step=0;weak&&step<=Math.ceil(Math.sqrt(limit));step++){
      tmp.fill(0);
      for(let i=0;i<n;i++)if(state[i]===2){
        const j=ballot(i,true);
        if(j>=0)tmp[i]=toward(i,j);
      }
      const count=commit();if(!count)break;weak-=count;
    }
  }
  absorb();
  // Remove short spurs and open one-cell cuts. Straight edges have enough
  // support on both sides to stay in place, even in the strongest preset.
  for(let pass=0;pass<preset.passes;pass++){
    tmp.fill(0);
    for(let i=0;i<n;i++){
      if(!mask[i])continue;
      const x=i%w;let unlike=0;
      for(let k=0;k<4;k++){
        const j=neighbour(i,x,k);if(j>=0&&B[i]!==B[j])unlike++;
      }
      if(unlike<2||protectedSite(i))continue;
      const j=ballot(i,false);
      if(j>=0)tmp[i]=toward(i,j);
    }
    if(!commit())break;
  }
  absorb();
  // Resolve ambiguous 2x2 saddles in the categorical image. Choose one
  // low-confidence corner, avoiding changes that introduce another saddle.
  function saddle(i){
    return i>=0&&i<n-w-1&&i%w!==w-1&&B[i]&&B[i+1]&&B[i]!==B[i+1]&&
      B[i]===B[i+w+1]&&B[i+w]===B[i+1];
  }
  for(let i=0;i<n-w-1;i++)if(saddle(i)){
    let score=-Infinity,corner=-1,ref=-1;
    for(const j of [i,i+1,i+w,i+w+1]){
      if(protectedSite(j))continue;
      const x=j%w,id=B[j],alt=id===B[i]?B[i+1]:B[i];
      let pick=-1,match=0,loss=0;
      for(let k=0;k<8;k++){
        const p=neighbour(j,x,k);if(p<0)continue;
        const a=similarity(j,p,H[j],H[p]),v=k<4?a:.62*a;
        if(B[p]===alt){
          if(a>match){match=a;pick=p;}
          loss+=v;
        }else if(B[p]===id)loss-=v;
      }
      if(match<.12)continue;
      B[j]=alt;
      const bad=[j,j-1,j-w,j-w-1].some(k=>k!==i&&saddle(k));
      B[j]=id;
      if(!bad&&loss>score){corner=j;ref=pick;score=loss;}
    }
    if(corner>=0){H[corner]=toward(corner,ref);B[corner]=dominantHabitat(H[corner]);}
  }
}
