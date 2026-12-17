// Water in the original snapshots stores a brightness index (higher is
// shallower). Its inverse is an ordering, not a sounding in metres.
const seaRamps={
  azure:["#c7edf1","#abddec","#8cc9e3","#70b4d9","#539bc8","#4183b4","#356c9c"],
  teal:["#d4f2e6","#ace5da","#86d2cf","#62babe","#489fae","#35849c","#286881"],
  indigo:["#c7e7f6","#a5d3f0","#82b9e0","#5e99cc","#487bb6","#365e99","#294674"]
};
let oceanCache=null;
function seaColors(cfg){
  if(cfg.topoStyle==="paper"||!+cfg.oceanBands)return [];
  const ramp=seaRamps[cfg.oceanPalette];
  return +cfg.oceanBands===5?[0,1,3,4,5].map(k=>ramp[k]):ramp;
}
function oceanData(cfg){
  const hex=seaColors(cfg);
  if(!hex.length)return null;
  if(oceanCache?.depth!==model.depth||oceanCache.mask!==model.mask){
    const sea=oceanMask(model.mask,w,h),z=new Float32Array(sea.length);
    for(let i=0;i<z.length;i++)if(sea[i])z[i]=256-model.depth[i];
    smoothNonzero(z,Math.max(1,Math.round(2.6*topoUnit())),2);
    oceanCache={depth:model.depth,mask:model.mask,z};
  }
  const cuts=hex.length===5?[.5,145.5,178.5,201.5,222.5]:[.5,131.5,153.5,176.5,195.5,212.5,227.5];
  return {hex,cuts,z:oceanCache.z};
}
function oceanSVG(d){
  const data=oceanData(d.cfg);
  if(!data)return "";
  const {hex,cuts,z}=data,key=[hex.length,d.cfg.topoFit].join("/");
  if(oceanCache.key!==key){
    const rings=cuts.map(()=>[]);
    // Extrapolate at the map frame only. Interior zero cells are dry land
    // or lakes and must never supply samples to a neighbouring marine band.
    const stride=w+4,grid=new Float32Array(stride*(h+4));
    for(let y=-1;y<=h;y++){
      const a=clamp(y,0,h-1)*w,p=(y+2)*stride+2;
      grid.set(z.subarray(a,a+w),p);
      grid[p-1]=z[a];grid[p+w]=z[a+w-1];
    }
    for(const ring of marching(grid,stride,h+4,1,cuts,2,true)){
      if(!ring.closed)throw Error("open-ocean-contour");
      rings[cuts.indexOf(ring.iso)].push(fitRing(ring,+d.cfg.topoFit));
    }
    oceanCache.paths=rings.map(a=>a.join(""));
    oceanCache.key=key;
  }
  return '<g id="bathymetry" fill-rule="evenodd">'+oceanCache.paths.map((path,i)=>path?
    '<path id="ocean-band-'+(i+1)+'" data-relative-depth="'+(i+1)+'" fill="'+hex[i]+'" d="'+path+'"/>':"").join("")+'</g>';
}
function oceanReadout(i){
  if(!oceanCache||oceanCache.depth!==model.depth||$("topoStyle").value==="paper"||!+$("oceanBands").value)return "水域";
  const {z,cuts}=oceanData(readTopo());
  return z[i]?"相对水深 "+cuts.filter(c=>c<=z[i]).length+" / "+cuts.length:"内陆湖";
}
function oceanKey(){
  const colors=seaColors(readTopo());
  $("oceanBands").disabled=$("topoStyle").value==="paper";
  $("oceanPalette").disabled=!colors.length;
  $("oceanKey").hidden=!colors.length;
  $("oceanKey").innerHTML=colors.length?'<div class="seaSwatches">浅<span>'+
    colors.map(c=>'<i style="background:'+c+'"></i>').join("")+'</span>深</div><small>相对水深 · 内陆湖保持单色</small>':"";
}
function seaLegendSVG(d){
  const colors=seaColors(d.cfg),swatches=colors.length?colors:[d.theme.water[1]],width=88/swatches.length;
  return swatches.map((c,i)=>'<rect x="'+vNum(318+i*width)+'" y="38" width="'+vNum(width+.1)+'" height="22" fill="'+c+'"/>').join("")+
    (colors.length?'<text x="362" y="28" font-size="14" text-anchor="middle">相对水深</text>':"")+
    '<text x="362" y="86" font-size="14" text-anchor="middle">'+(colors.length?"浅　→　深":"水域")+'</text>';
}
