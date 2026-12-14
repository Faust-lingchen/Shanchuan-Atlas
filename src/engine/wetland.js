// Only the wetland affinity byte is repaired. Preserve thermal/moisture bits,
// the shoreline, cold zones and high relief, and never edit source elevations.
function mendWetlands({w,h,mask,meters,habitat,biome}){
  const n=w*h,near=[-1,1,-w,w,-w-1,w+1,-w+1,w-1];
  const limit=Math.min(64,Math.max(12,Math.round(24*(Math.max(w,h)/1800)**2)));
  const work=new Uint8Array(n),patch=new Uint8Array(n);
  const inside=i=>i>=w&&i<n-w&&i%w!==0&&i%w!==w-1;
  const eligible=i=>inside(i)&&mask[i]&&biome[i]!==12&&
    biome[i]!==11&&biome[i]!==10&&meters[i]<550;
  function apply(){
    for(let i=0;i<n;i++)if(patch[i]){
      habitat[i]=((habitat[i]&0xffffff)|(patch[i]<<24))>>>0;
      biome[i]=dominantHabitat(habitat[i]);patch[i]=0;
    }
  }
  // Fill only tiny enclosed land components. Four neighbours let a one-pixel
  // diagonal be examined even if it touches the bank at a corner.
  // Abort a search at its size budget instead of flooding the whole continent.
  const q=new Int32Array(limit+1);
  for(let start=0;start<n;start++){
    if(work[start]||!eligible(start)||biome[start-1]!==12)continue;
    let ok=true,size=1,border=0,sum=0,high=0,low=Infinity;
    q[0]=start;work[start]=1;
    for(let j=0;j<size&&ok;j++){
      const i=q[j];high=Math.max(high,meters[i]);
      for(let k=0;k<8;k++){
        const a=i+near[k];
        if(!mask[a]){ok=false;break;}
        if(biome[a]===12){
          sum+=habitat[a]>>>24;border++;low=Math.min(low,meters[a]);continue;
        }
        if(k>=4||work[a]===1)continue;
        if(work[a]===2||!eligible(a)||size>=limit){ok=false;break;}
        work[a]=1;q[size++]=a;
      }
    }
    const fill=ok&&border&&high-low<=28?Math.max(128,Math.round(sum/border)):0;
    for(let j=0;j<size;j++){const i=q[j];work[i]=2;if(fill)patch[i]=fill;}
  }
  apply();
  // Narrow incisions open to the upland. Require wet support across the
  // incision on multiple axes. Read from a fixed field, never scan in-place.
  for(let i=0;i<n;i++){
    if(!eligible(i))continue;
    let count=0,pairs=0,low=Infinity,sum=0;
    for(let k=0;k<8;k++){
      const a=i+near[k];
      if(!mask[a]){count=0;break;}
      if(biome[a]!==12)continue;
      count++;sum+=habitat[a]>>>24;low=Math.min(low,meters[a]);
      if((k&1)&&biome[i+near[k-1]]===12)pairs++;
    }
    if(count>=6&&pairs>=2&&meters[i]-low<=22&&(habitat[i]>>>24)>=52)
      patch[i]=Math.max(128,Math.round(sum/count));
  }
  apply();
}