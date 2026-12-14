// Local gullies below the hydrology mesh. A bucket sweep accumulates
// downslope flow in linear time and smooths valley shoulders without
// blurring ridgelines. Never changes the shoreline.
function ravines(z,w,h,scale,cfg){
  if(!cfg.erosion)return;
  const n=w*h, head=new Int32Array(256).fill(-1),next=new Int32Array(n);
  const area=new Float32Array(n),cut=new Uint8Array(n);
  const offsets=[1,-1,w,-w,w+1,w-1,1-w,-1-w];
  for(let i=w+1;i<n-w-1;i++){
    if(z[i]<40||i%w===0||i%w===w-1)continue;
    next[i]=head[z[i]];head[z[i]]=i;area[i]=1;
  }
  const strength=Math.min(1.6,Math.sqrt(cfg.erosion/12))*(1.05-cfg.age/200);
  for(let level=255;level>=40;level--)for(let i=head[level];i>=0;i=next[i]){
    let j=i,slope=0;
    for(let t=0;t<8;t++){
      const k=i+offsets[t];
      const d=(level-z[k])*(t<4?1:.707);
      if(d>slope){slope=d;j=k;}
    }
    if(j!==i)area[j]+=area[i]*.973;
    const a=area[i]*scale*scale;
    const g=ease3((level-40)/95);
    cut[i]=Math.round(strength*g*Math.min(17,Math.log1p(a*.24)*4.6)*(.6+.4*ease3(slope/5)));
  }
  for(let i=w+1;i<n-w-1;i++)if(z[i]>40&&i%w&&i%w!==w-1){
    let amount=cut[i]*.54;
    for(let t=0;t<8;t++)amount+=cut[i+offsets[t]]*(t<4?.086:.029);
    z[i]-=Math.round(amount);
  }
}