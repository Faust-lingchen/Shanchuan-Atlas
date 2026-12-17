// Render only the terrain on a separate thread. Paths, layer order, masks
// and line widths come from the same fitted curves as the SVG exporter.
function terrainPaintThread(){
  let coast,levels,ocean,rivers;
  const path=d=>new Path2D(d);
  function load(g){
    if(g.levels){
      coast=path(g.coast);
      levels=new Map(g.levels.map(([level,d])=>[level,path(d)]));
    }
    if(g.ocean)ocean=g.ocean.map(path);
    if(g.rivers)rivers=g.rivers.map(path);
  }
  function render(s,view){
    const {x,y,width,height,k}=view;
    const make=()=>{
      const c=new OffscreenCanvas(width,height).getContext("2d",{willReadFrequently:true});
      c.setTransform(k,0,0,k,-x*k,-y*k);
      c.lineJoin=c.lineCap="round";
      return c;
    };
    const c=make();
    c.fillStyle=s.water;c.fillRect(x,y,width/k,height/k);
    ocean.forEach((p,i)=>{c.fillStyle=s.ocean[i];c.fill(p,"evenodd");});
    c.fillStyle="#fffdf6";c.fill(coast,"evenodd");
    // One reusable transparent surface applies group opacity and clips a
    // layer just once, independent of its number of contour levels.
    const a=make();
    for(const l of s.layers){
      if(!l.on||!l.opacity)continue;
      a.save();a.resetTransform();a.clearRect(0,0,width,height);a.restore();
      a.save();
      let clip=false;
      switch(l.id){
        case "hypsometry":
          clip=true;
          a.fillStyle=s.land;a.fillRect(x,y,width/k,height/k);
          for(const [v,color] of s.bands){
            a.fillStyle=color;a.fill(levels.get(v),"evenodd");
          }
          break;
        case "contour-lines":
          clip=true;
          a.strokeStyle=s.ink;
          for(const [v,pen,alpha] of s.lines){
            if(!(pen>0))continue;
            a.lineWidth=pen;a.globalAlpha=alpha;a.stroke(levels.get(v));
          }
          if(s.holes){
            a.globalAlpha=1;a.globalCompositeOperation="destination-out";
            a.lineWidth=s.holes.width;a.lineCap="butt";a.stroke(path(s.holes.d));
          }
          break;
        case "coastline":
          if(s.coastWidth>0){
            a.strokeStyle="#326874";a.lineWidth=s.coastWidth;a.stroke(coast);
          }
          break;
        case "rivers":
          clip=true;a.fillStyle="#146698";
          for(const p of rivers)a.fill(p);
          break;
        case "elevation-labels":
          if(s.labels)bitmapLabels(a,{theme:{ink:s.ink}},s.labels);
          break;
      }
      a.restore();
      if(clip){
        a.save();a.globalCompositeOperation="destination-in";a.fill(coast,"evenodd");a.restore();
      }
      c.save();c.resetTransform();
      c.globalAlpha=l.opacity/100;
      if(l.blend&&l.blend!=="normal")c.globalCompositeOperation=l.blend;
      c.drawImage(a.canvas,0,0);c.restore();
    }
    const frame=c.canvas.transferToImageBitmap();
    a.canvas.width=c.canvas.width=1;
    return frame;
  }
  self.onmessage=({data:{geometry,style,view}})=>{
    if(geometry)load(geometry);
    const frame=render(style,view);
    self.postMessage(frame,[frame]);
  };
}

// The overview never grows with zoom. At large scales a second, bounded
// bitmap covers just the viewport with a small margin for short pans.
const terrainView=(()=>{
  let job=null,base=null,patch=null,layer=null,modelKey=null,style=null,revision=0;
  let active=null,next=null,geometry=null,source=null,styleTimer=0,viewTimer=0,failed=false;
  let locator=null,highlighted=null,camera=0;
  function discard(node){
    if(node){node.remove();node.width=node.height=1;}
    return null;
  }
  function reset(){
    clearTimeout(styleTimer);clearTimeout(viewTimer);styleTimer=viewTimer=0;
    job?.terminate();job=null;active=next=geometry=source=style=modelKey=layer=null;
    base=discard(base);patch=discard(patch);
    locator?.remove();locator=highlighted=null;
    svgBox.classList.remove("terrain-buffered","terrain-text");
  }
  function fallback(){
    reset();failed=true; // Native SVG remains in the sheet.
  }
  function start(){
    const code="const markNum="+markNum+",markWidth="+markWidth+";\n"+[markLeader,markSymbol,bitmapLabels,terrainPaintThread].join("\n")+"\nterrainPaintThread();";
    const url=URL.createObjectURL(new Blob([code],{type:"text/javascript"}));
    try{job=new Worker(url);}finally{URL.revokeObjectURL(url);}
    job.onerror=e=>{e.preventDefault();if(e.target===job)fallback();};
    job.onmessage=e=>{
      const frame=e.data;
      if(e.target!==job||!active){frame.close();return;}
      const {view,token}=active;active=null;
      if(token!==revision||view.detail&&(next||view.camera!==camera)){frame.close();pump();return;}
      try{
        if(view.detail)patch=present(patch,frame,view);
        else{
          patch=discard(patch);
          base=present(base,frame,view);
          svgBox.classList.add("terrain-buffered");
          svgBox.classList.toggle("terrain-text",style.liveText);
          refine();
        }
      }catch(err){frame.close();fallback();return;}
      pump();
    };
  }
  function present(node,frame,view){
    if(!node){
      node=document.createElement("canvas");
      node.className=view.detail?"terrain-detail":"terrain-overview";
      node.setAttribute("aria-hidden","true");
    }
    node.width=frame.width;node.height=frame.height;
    node.style.cssText="left:"+view.x+"px;top:"+view.y+"px;width:"+view.width/view.k+"px;height:"+view.height/view.k+"px";
    const c=node.getContext("bitmaprenderer");
    if(c)c.transferFromImageBitmap(frame);
    else{node.getContext("2d").drawImage(frame,0,0);frame.close();}
    if(!node.isConnected)svgBox.insertBefore(node,layer);
    node.mapView=view;
    return node;
  }
  function pump(){
    if(active||!next||!job)return;
    const view=next;
    active={view,token:revision};next=null;
    try{job.postMessage({geometry,style,view});geometry=null;}
    catch(err){fallback();}
  }
  // Cap the two retained surfaces at about 21 and 18 MiB regardless of
  // document resolution. Keep sharp details in the viewport on zoom-in.
  function overviewScale(){
    return Math.min(1,Math.sqrt(5500000/(w*h)),8192/Math.max(w,h));
  }
  function refine(){
    if(styleTimer||!job||!base||svgBox.hidden||tab!=="topo"||next&&!next.detail||active&&!active.view.detail)return;
    const k=lastFitScale*zoom,sw=stage.clientWidth,sh=stage.clientHeight;
    const scale=Math.min(k*devicePixelRatio,Math.sqrt(4800000/((sw+240)*(sh+240)))*k);
    if(!(scale>overviewScale()*1.02)){patch=discard(patch);return;}
    const x=w/2-(sw/2+left)/k,y=h/2-(sh/2+topY)/k;
    const x0=Math.max(0,x),y0=Math.max(0,y),x1=Math.min(w,x+sw/k),y1=Math.min(h,y+sh/k);
    if(x1<=x0||y1<=y0)return;
    const v=patch?.mapView;
    if(v&&Math.abs(v.k-scale)<1e-5&&x0>=v.x&&y0>=v.y&&x1<=v.x+v.width/v.k&&y1<=v.y+v.height/v.k)return;
    const pad=120/k,X=Math.max(0,x0-pad),Y=Math.max(0,y0-pad);
    next={detail:true,camera,x:X,y:Y,k:scale,width:Math.ceil((Math.min(w,x1+pad)-X)*scale),
      height:Math.ceil((Math.min(h,y1+pad)-Y)*scale)};
    pump();
  }
  function moved(){
    if(!job)return;
    camera++;
    if(next?.detail)next=null;
    clearTimeout(viewTimer);viewTimer=setTimeout(refine,145);
  }
  function readStyle(){
    const get=id=>layer.querySelector("#"+id),fill=n=>n.getAttribute("fill");
    const contours=get("contour-lines"),cut=contours.hasAttribute("mask")&&get("number-cuts")?.querySelector("path");
    const liveText=studio.layers[0].id==="elevation-labels"&&studio.layers[0].blend==="normal";
    const labels=!liveText&&get("elevation-labels")&&previewMarks?{
      size:previewMarks.size,labels:previewMarks.labels.map(({type,x,y,tx,ty,iso,glyphs,detached})=>
        ({type,x,y,tx,ty,iso,glyphs,detached}))}:null;
    return {liveText,labels,water:fill(get("sea")),land:fill(get("band-0")),
      ocean:[...layer.querySelectorAll("#bathymetry path")].map(fill),
      bands:[...layer.querySelectorAll("#hypsometry [data-min-m]")].slice(1).map(n=>[+n.dataset.minM,fill(n)]),
      lines:[...contours.children].map(n=>[+n.dataset.elevationM,+n.getAttribute("stroke-width"),+n.getAttribute("opacity")]),
      holes:cut?{width:+cut.getAttribute("stroke-width"),d:cut.getAttribute("d")}:null,
      coastWidth:+get("coastline").getAttribute("stroke-width"),ink:contours.getAttribute("stroke"),
      layers:studio.layers.slice().reverse().filter(l=>!(liveText&&l.id==="elevation-labels")&&get(l.id))};
  }
  function redraw(){
    if(!job||!layer)return;
    style=readStyle();
    const k=overviewScale();
    next={x:0,y:0,k,width:Math.ceil(w*k),height:Math.ceil(h*k)};
    pump();
  }
  function restyle(){
    if(!job)return;
    revision++;next=null;clearTimeout(styleTimer);
    styleTimer=setTimeout(()=>{styleTimer=0;redraw();},55);
  }
  function update(d){
    const root=svgBox.querySelector("svg");
    if(failed||typeof OffscreenCanvas==="undefined"||typeof Worker==="undefined"||
      vectorCache.bytes<4000000){if(job)reset();return;}
    if(layer===root&&job){moved();return;}
    if(modelKey!==model.elevation)reset();
    modelKey=model.elevation;layer=root;
    revision++;clearTimeout(styleTimer);styleTimer=0;next=null;
    locator?.remove();locator=highlighted=null;
    try{
      if(!job)start();
      if(base){svgBox.insertBefore(base,root);patch=discard(patch);}
      const rivers=root.querySelector("#rivers");
      const sea=root.querySelector("#bathymetry")?oceanCache.paths:null;
      // Rivers can be edited in place. Compare the actual outlines, and
      // send only changed families of paths when several edits overlap.
      const channels=rivers?[...rivers.children].map(n=>n.getAttribute("d")):[];
      if(source?.levels!==d.byLevel){
        geometry??={};geometry.coast=d.coast;geometry.levels=[...d.byLevel];
      }
      if(source?.sea!==sea){
        geometry??={};geometry.ocean=sea?.filter(Boolean)||[];
      }
      if(source?.channels.length!==channels.length||channels.some((d,i)=>source.channels[i]!==d)){
        geometry??={};geometry.rivers=channels;
      }
      source={levels:d.byLevel,sea,channels};
      redraw();
    }catch(err){fallback();}
  }
  function highlight(line,node){
    if(!node||!line||!base){locator?.remove();highlighted=null;return;}
    if(line===highlighted)return;
    highlighted=line;
    if(!locator){
      locator=document.createElementNS("http://www.w3.org/2000/svg","path");
      locator.setAttribute("fill","none");locator.setAttribute("stroke","#c21763");
      locator.setAttribute("clip-path","url(#clip-land)");
      locator.setAttribute("stroke-linejoin","round");
      locator.classList.add("terrain-probe");
    }
    locator.setAttribute("stroke-width",node.getAttribute("stroke-width"));
    locator.setAttribute("d",fitRing(line,+$("topoFit").value));
    if(!locator.isConnected)layer.append(locator);
  }
  return {reset,update,restyle,moved,highlight};
})();
