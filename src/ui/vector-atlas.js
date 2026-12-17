// Shared contour geometry for native SVG preview, SVG export and supersampled PNG.
// Work on the model heights directly. Never infer altitude by tracing colours.
let vectorCache = null, topoRelease = 0;
const fractionText=Array.from({length:100},(_,i)=>String(i/100).slice(1));
function fittedNumber(x){
  const n=Math.round(x*100);
  return n<0?String(n/100):String(Math.floor(n/100))+fractionText[n%100];
}
const vNum = v => Math.round(v * 100) / 100;
const svgBox = $("vectorSheet");
function hideVectorSheet() {
  svgBox.hidden = true;
  paper.classList.remove("vector-active");
}
function clearVectorSheet() {
  terrainView.reset();
  clearTimeout(topoRelease);topoRelease=0;
  if(probePath&&svgBox.contains(probePath))clearContourProbe();
  hideVectorSheet();
  svgBox.replaceChildren();
  vectorCache=null;
}
function manageTopoCache(t){
  if(t==="topo"){
    clearTimeout(topoRelease);topoRelease=0;
    if($("topoMode").value==="raster"&&(vectorCache||svgBox.firstChild))clearVectorSheet();
    return;
  }
  // Keep geometry across quick comparisons, then let go of rendered and
  // derived data together. Source heights and manual edits live elsewhere.
  if(topoRelease||!(vectorCache||topoCache||markCache||previewMarks||svgBox.firstChild))return;
  topoRelease=setTimeout(()=>{
    topoRelease=0;
    if(tab==="topo")return;
    clearVectorSheet();
    topoCache=markCache=previewMarks=oceanCache=streamAvoid=null;
  },2000);
}
function vectorPanel() {
  const vector = $("topoMode").value === "vector";
  $("reliefRow").hidden = vector;
  $("curveRow").hidden = !vector;

}
// Add a zero-valued frame even where land reaches an edge of the image.
// Extrapolate one cell past the coastline to keep high bands from dropping
// to zero at a cliff. Clip all levels back to one shared coast with holes.
function paddedField(z, W, H, coast) {
  const stride = W + 4;
  const p = new Float32Array(stride*(H+4));
  for (let y=0;y<H;y++) {
    const row = (y+2)*stride+2;
    if (!coast) p.set(z.subarray(y*W,(y+1)*W),row);
    else for(let x=0;x<W;x++) p[row+x] = z[y*W+x] ? 1 : 0;
  }
  if (!coast) {
    for(let y=-1;y<=H;y++) for(let x=-1;x<=W;x++) {
      const i=(y+2)*stride+x+2;
      if(p[i])continue;
      let total=0,n=0;
      for(let b=Math.max(0,y-1);b<=Math.min(H-1,y+1);b++)
        for(let a=Math.max(0,x-1);a<=Math.min(W-1,x+1);a++) {
          const v=z[b*W+a];
          if(v){total+=v;n++;}
        }
      if(n)p[i]=total/n;
    }
  }
  return p;
}
// Round each vertex within the triangle of its adjacent half-edges.
// Midpoints are shared, so the tangent is continuous and the curve does
// not overshoot the neighbouring segment endpoints.
function fitRing(line,kind) {
  const n=isoCount(line);
  if(!kind||!line.closed||n<3)return isoString(line);
  const pull=kind===2?.12:0,xy=(x,y)=>fittedNumber(x)+" "+fittedNumber(y);
  let a=isoPoint(line,n-1),b=isoPoint(line,0);
  const parts=["M"+xy((a[0]+b[0])/2,(a[1]+b[1])/2)];
  for(let j=0;j<n;j++){
    const c=isoPoint(line,(j+1)%n);
    const x=(b[0]+c[0])/2,y=(b[1]+c[1])/2;
    const area=(c[0]-b[0])*(b[1]-a[1])-(c[1]-b[1])*(b[0]-a[0]);
    if(Math.abs(area)<.0001)parts.push("L"+xy(x,y));
    else parts.push("Q"+xy(b[0]+pull*(a[0]+c[0]-2*b[0]),b[1]+pull*(a[1]+c[1]-2*b[1]))+" "+xy(x,y));
    a=b;b=c;
  }
  parts.push("Z");return parts.join("");
}
function fittedData() {
  const d=topoData(true), fit=+d.cfg.topoFit;
  const levels=new Set(d.cfg.topoStyle==="paper"?[]:d.cuts.slice(1));
  if(d.cfg.topoLines) for(let v=d.step;v<=d.peak;v+=d.step)
    if(!d.cfg.topoOnly || v%d.major===0)levels.add(v);
  const cuts=[...levels].sort((a,b)=>a-b);
  const lineKey=d.cfg.topoLines?[d.step,d.cfg.topoOnly?d.major:0].join("/"):0;
  const key=fit+"|"+lineKey+"|"+cuts.join(",");
  if(vectorCache?.z!==d.z || vectorCache.key!==key) {
    const coast=marching(paddedField(d.z,w,h,true),w+4,h+4,1,[.5],2,true)
      .map(l=>fitRing(l,fit)).join("");
    const rings=cuts.length ? marching(paddedField(d.z,w,h,false),w+4,h+4,1,cuts,2,true) : [];
    const grouped=new Map();
    for(const ring of rings) {
      if(!ring.closed)throw Error("open-contour");
      const iso=ring.iso;
      if(!grouped.has(iso))grouped.set(iso,[]);
      grouped.get(iso).push(fitRing(ring,fit));
    }
    const paths=new Map();
    for(const [iso,parts] of grouped)paths.set(iso,parts.join(""));
    // Bands need the fitted path only. Retain vertices for labels and
    // contour picking exclusively on levels with visible isolines.
    const lines=d.cfg.topoLines?rings.filter(l=>l.iso%d.step===0&&(!d.cfg.topoOnly||l.iso%d.major===0)):[];
    const bytes=[...paths.values()].reduce((n,s)=>n+s.length,coast.length);
    vectorCache={z:d.z,key,coast,rings:lines,paths,bytes};
  }
  return {...d,paths:vectorCache.rings,coast:vectorCache.coast,byLevel:vectorCache.paths};
}
function vectorCoastWidth(d) {
  return vNum(.57*d.scale*(Number(d.cfg.topoCoastWidth)/100));
}
function vectorLegend(d,bottom,streams) {
  const paperMode=d.cfg.topoStyle==="paper";
  let s='<g id="legend-atlas" transform="translate(0 '+h+') scale('+(w/1200)+' '+(bottom/122)+')" fill="#193c43" font-family="Times New Roman, SimSun, serif">'+
    '<rect width="1200" height="122" fill="#faf9f1"/><rect width="1200" height="2" fill="#244950"/>'+
    '<text x="28" y="43" font-size="23" font-weight="bold">'+(paperMode?"等高线地形图":"分层设色地形图")+'</text>'+
    '<text x="28" y="74" font-size="16">'+(d.cfg.topoLines?(d.cfg.topoOnly?"仅计曲线 "+d.major+" m":"等高距 "+d.step+" m　计曲线 "+d.major+" m"):"海拔分层 / m")+'</text>'+
    '<text x="28" y="100" font-size="12" letter-spacing="1">山川图志　/　SHANCHUAN ATLAS　4.4</text>'+
    '<path d="M300 20V101" stroke="#bac9c2"/>'+seaLegendSVG(d);
  if(streams&&!seaColors(d.cfg).length)s+='<path d="M331 49 C351 30 374 65 393 49" fill="none" stroke="#146698" stroke-width="2"/>';
  if(!paperMode) {
    const unit=730/d.hex.length;
    s+='<text x="435" y="28" font-size="14">海拔 / m</text><text x="1165" y="28" text-anchor="end" font-size="14">最高约 '+Math.round(d.peak)+' m</text>';
    for(let j=0;j<d.hex.length;j++)
      s+='<rect x="'+vNum(435+j*unit)+'" y="38" width="'+vNum(unit+.08)+'" height="22" fill="'+d.hex[j]+'"/>';
    s+='<rect x="435" y="38" width="730" height="22" fill="none" stroke="#67796c" stroke-width=".6"/>';
    for(const {i,v} of keyEntries(d)) {
      const x=vNum(435+i*unit);
      s+='<path d="M'+x+' 60v6" stroke="#33483d"/><text x="'+x+'" y="86" text-anchor="middle" font-size="15">'+v+'</text>';
    }
  } else {
    for(let j=d.cfg.topoOnly?1:0;j<2;j++)
      s+='<path d="M'+(470+j*340)+' 52h110" stroke="'+d.theme.ink+'" stroke-width="'+vNum(lineSettings(d,!!j).width*1200/w)+'"/><text x="'+(610+j*340)+'" y="57" font-size="17">'+(j?"计曲线":"首曲线")+'</text>';
  }
  return s+"</g>";
}
function atlasSVG(d,withLegend=false,includeNames=true,preview=null) {
  // Compose the small layer template separately from multi-megabyte paths.
  // Exports always receive the complete, self-contained geometry.
  const attr=path=>preview?'d="" data-curve="'+(preview.push(path)-1)+'"':'d="'+path+'"';
  const coast=attr(d.coast);
  const bottom=withLegend?Math.round(w*122/1200):0;
  const width=w,height=h+bottom;
  const streams=$("streams").checked;
  const geo=isoDrawing(d,true),maskCode=markMask(d,geo);
  const parts=['<svg xmlns="http://www.w3.org/2000/svg" width="'+width+'" height="'+height+'" viewBox="0 0 '+w+' '+(h+bottom)+'" shape-rendering="geometricPrecision">',
    '<title>山川图志 4.4 · '+(d.cfg.topoStyle==="paper"?"等高线":"分层设色")+'地形图</title>',
    '<defs><clipPath id="clip-land" clipPathUnits="userSpaceOnUse"><path clip-rule="evenodd" fill-rule="evenodd" '+coast+'/></clipPath>',
    maskCode,'<clipPath id="map-extent"><rect width="'+w+'" height="'+h+'"/></clipPath></defs>',
    '<g id="map-sheet" clip-path="url(#map-extent)">',
    '<rect id="sea" width="'+w+'" height="'+h+'" fill="'+d.theme.water[1]+'"/>',
    oceanSVG(d),
    '<g id="hypsometry" fill-rule="evenodd">',
    '<path id="band-0" data-min-m="0" fill="'+d.hex[0]+'" '+coast+'/>',
    '<g clip-path="url(#clip-land)">'];
  // Stack superlevel sets. Holes expose lower layers and never a white seam.
  if(d.cfg.topoStyle!=="paper")for(let j=1;j<d.cuts.length;j++){
    const v=d.cuts[j], path=d.byLevel.get(v);
    if(path)parts.push('<path id="band-'+v+'" data-min-m="'+v+'" fill="'+d.hex[j]+'" '+attr(path)+'/>');
  }
  parts.push('</g></g><g id="contour-lines" '+(maskCode&&labelLayerOn()?'mask="url(#number-cuts)" ':"")+'clip-path="url(#clip-land)" fill="none" stroke="'+d.theme.ink+'" stroke-linejoin="round" stroke-linecap="round">');
  if(d.cfg.topoLines)for(const [v,path] of d.byLevel){
    if(v%d.step || (d.cfg.topoOnly && v%d.major))continue;
    const pen=lineSettings(d,v%d.major===0);
    parts.push('<path id="line-'+v+'" data-elevation-m="'+v+'" opacity="'+pen.alpha.toFixed(3)+'" stroke-width="'+pen.width.toFixed(3)+'" '+attr(path)+'/>');
  }
  parts.push('</g><path id="coastline" fill="none" stroke="#326874" stroke-width="'+vectorCoastWidth(d)+'" stroke-linejoin="round" '+coast+'/>');
  if(streams){
    parts.push('<g id="rivers" clip-path="url(#clip-land)" fill="#146698">');
    for(const r of model.rivers)parts.push('<path id="channel-'+r.id+'" data-parent="'+r.parent+'" d="'+ribbon(r)+'"/>');
    parts.push('</g>');
  }
  parts.push(markSVG(d,geo));
  parts.push(scaleMarkup(w,h),"</g>");
  if(bottom)parts.push(vectorLegend(d,bottom,streams));
  const composed=arrangeLayers(parts.join("")+"</svg>",coast);
  if(!includeNames||!places.has()&&!routes.has())return composed;
  const at=composed.indexOf('<g id="km-scale"');
  const stop=at>=0?at:composed.lastIndexOf('</g>',bottom?composed.indexOf('<g id="legend-atlas"'):composed.length);
  return composed.slice(0,stop)+routes.markup()+placeSheet.atlas(geo,d)+composed.slice(stop);
}
function refreshVectorInk(){
  if(tab!=="topo"||svgBox.hidden)return false;
  if(vectorCache)vectorCache.template=null;
  const d=topoData(true);
  for(const path of svgBox.querySelectorAll("#contour-lines path")){
    const pen=lineSettings(d,+path.dataset.elevationM%d.major===0);
    path.setAttribute("opacity",pen.alpha.toFixed(3));
    path.setAttribute("stroke-width",pen.width.toFixed(3));
  }
  svgBox.querySelector("#coastline")?.setAttribute("stroke-width",vectorCoastWidth(d));
  terrainView.restyle();
  return true;
}
function previewVector(){
  try {
    if(topoCache?.paths){topoCache.paths=null;topoCache.step=0;}
    const d=fittedData(),curves=[];
    const template=atlasSVG(d,false,false,curves);
    if(vectorCache.template!==template||!svgBox.firstChild){
      const holder=document.createElement("template");
      holder.innerHTML=template;
      for(const path of holder.content.querySelectorAll("[data-curve]")){
        path.setAttribute("d",curves[+path.dataset.curve]);
        path.removeAttribute("data-curve");
      }
      svgBox.replaceChildren(holder.content);
      vectorCache.template=template;
    }
    svgBox.hidden=false;
    paper.classList.add("vector-active");
    topoLegend(d);
    terrainView.update(d);
  } catch(e) {
    clearVectorSheet();
    $("topoMode").value="raster";
    updateTopoPanel();
    if(e.message==="vector-density"){
      $("topoSmooth").value="2";
      if(+$("topoStep").value<250)$("topoStep").value="250";
      hint("矢量节点过多，已切换到概括地形和像素预览。可调大等高距后重新选择矢量。",8000);
    }else{
      console.error(e);hint("矢量预览未能绘制，已切回像素预览。",5000);
    }
    const d=topoData(false,true);
    renderTopo(ctx(canvas),d);
    topoLegend(d);
  }
}
function exportVector(type){
  if(!model||dirtyMap)return hint("请先生成地形。");
  if(type==="atlasHD")return pngExport.run(type,$("topoRatio").value);
  if(type==="view")return pngExport.run(type);
  try{
    const svg=atlasSVG(fittedData(),$("topoKeyExport").checked);
    download(new Blob([svg],{type:"image/svg+xml;charset=utf-8"}),"atlas.svg");
  }catch(e){
    console.warn(e);
    hint(e.message==="vector-density"?"矢量节点过多，请增大等高距或提高高程平滑。":"矢量导出失败。");
  }
}
