// Political views share world coordinates with the terrain. Reuse cached
// ownership paths across zoom levels and keep the DOM free of raster tiles.
const districtView=(()=>{
  const A=districtArt,D=districtData;
  function base(style,shape,art,vacant){
    const bg='<rect width="'+w+'" height="'+h+'" fill="'+style.sea+'"/>';
    let land="";
    if(vacant){
      shape.outline??=A.contours(mask,{edges:1600000}).get(1)||"";
      land='<path data-land="unassigned" transform="scale(.5)" fill="'+D.styles[style.skin][3]+'" fill-rule="evenodd" d="'+shape.outline+'"/>';
    }
    return bg+land+art.faces;
  }
  function water(shape){
    const host=$("daWater");
    host.hidden=!$("streams").checked;
    if(host.hidden){host.replaceChildren();return;}
    host.innerHTML=A.svg(waterMarkup(shape));
  }
  function waterMarkup(shape){
    if(!$("streams").checked)return "";
    const clip=shape.outline??=A.contours(mask,{edges:1600000}).get(1)||"";
    return '<defs><clipPath id="da-water-land"><path transform="scale(.5)" clip-rule="evenodd" d="'+clip+'"/></clipPath></defs>'+
      '<g id="da-rivers" fill="'+riverColor()+'" clip-path="url(#da-water-land)">'+
      model.rivers.map(r=>'<path d="'+ribbon(r)+'"/>').join("")+'</g>';
  }
  // While the pointer is held update only dirty tiles. After pointer-up the
  // committed path set replaces these temporary runs, including on cancel.
  function paint(items,grid,work,style,box){
    const root=D.graph(items).root,palette=A.palette(items,style);
    const owner=id=>style.subs?id:root[id]||0;
    const host=$("daSurface").querySelector("svg");if(!host)return;
    for(let y0=Math.floor(box.y0/128)*128;y0<box.y1;y0+=128)
      for(let x0=Math.floor(box.x0/128)*128;x0<box.x1;x0+=128){
        const id="da-tile-"+x0+"-"+y0,runs=new Map();
        $(id)?.remove();
        for(let y=y0;y<Math.min(y0+128,h);y++){
          const stop=Math.min(x0+128,w);
          for(let x=x0;x<stop;){
            const i=y*w+x,t=owner(work[i]);
            if(!mask[i]||t===owner(grid[i])){x++;continue;}
            const first=x++;
            while(x<stop&&mask[y*w+x]&&owner(work[y*w+x])===t&&owner(grid[y*w+x])!==t)x++;
            if(!runs.has(t))runs.set(t,[]);
            runs.get(t).push("M"+first+" "+y+"H"+x+"v1H"+first+"Z");
          }
        }
        if(!runs.size)continue;
        const tile=document.createElementNS("http://www.w3.org/2000/svg","g");tile.id=id;
        tile.innerHTML=[...runs].map(([v,d])=>'<path fill="rgb('+palette[v].join(",")+')" d="'+d.join("")+'"/>').join("");
        host.append(tile);
      }
  }
  // Dialogs have their own independent SVG viewport, with no IDs shared
  // with the underlying map and no change to its camera or editable grid.
  function preview(el,items,grid,diff,spots=[],provinces=false){
    const s=D.style(),paths=[],colors=A.palette(items,s);
    const changedAt=provinces?i=>!!diff[i]:i=>diff[i]!==grid[i];
    if(provinces)s.sea="#193d51";
    let svg,changed="";
    try{
      const budget={edges:1600000},land=A.contours(mask,budget).get(1)||"";
      paths.push('<path fill="'+D.styles[s.skin][3]+'" d="'+land+'"/>');
      for(const [id,d] of A.contours(grid,budget)){
        if(colors[id])paths.push('<path '+(provinces?'data-ih="'+id+'" ':'')+'fill="rgb('+colors[id].join(",")+')" d="'+d+'"/>');
      }
      if(diff){
        const delta=new Uint8Array(grid.length);
        for(let i=0;i<delta.length;i++)delta[i]=+(mask[i]&&changedAt(i));
        changed=A.contours(delta,budget).get(1)||"";
      }
      el.innerHTML=A.svg('<rect width="'+w+'" height="'+h+'" fill="'+s.sea+'"/><g transform="scale(.5)" fill-rule="evenodd">'+paths.join("")+'</g>'+
        (diff?'<g data-changes=""><path transform="scale(.5)" fill="#ffc82c" fill-opacity=".78" fill-rule="evenodd" d="'+changed+'"/>'+
        spots.map(a=>'<circle cx="'+(a.at%w+.5)+'" cy="'+((a.at/w|0)+.5)+'" r="6" stroke="'+(a.changed?"#a42e03":"#28344a")+'" stroke-width="2" vector-effect="non-scaling-stroke" fill="none"/>').join("")+'</g>':""));
      svg=el.firstElementChild;
    }catch(error){
      if(error.message!=="density")throw error;
      // A noisy import must remain inspectable even past the path budget.
      const fallback=document.createElement("canvas");fallback.width=w;fallback.height=h;
      const g=fallback.getContext("2d");
      A.surface(items,grid,s,g);
      if(diff){
        const base=g.getImageData(0,0,w,h),overlay=g.getImageData(0,0,w,h);
        const pixels=overlay.data;
        for(let i=0;i<grid.length;i++)if(mask[i]&&changedAt(i)){
          pixels.set([255,200,44,255],4*i);
        }
        fallback.showChanges=on=>{
          g.putImageData(on?overlay:base,0,0);
          if(on)for(const a of spots){
            g.beginPath();g.arc(a.at%w+.5,(a.at/w|0)+.5,Math.max(6,w/135),0,Math.PI*2);
            g.strokeStyle=a.changed?"#a42e03":"#28344a";g.lineWidth=Math.max(2,w/410);g.stroke();
          }
        };
        fallback.showChanges(true);
      }
      el.replaceChildren(fallback);return null;
    }
    return svg;
  }
  function lens(el,svg,flag,camera=null,peer=null){
    if(!camera)svg.style.maxWidth=(53*w/h)+"vh";
    const prefix=camera?.prefix||(peer?"cm":camera?"ih":"da"),pick=!!peer||camera?.pick;
    let zoom=camera?.zoom??1,x=camera?.x??0,y=camera?.y??0,grab=null;
    const view=()=>{
      const width=w/zoom,height=h/zoom;
      x=clamp(x,0,w-width);y=clamp(y,0,h-height);
      const bounds=[x,y,width,height].join(" ");
      svg.setAttribute("viewBox",bounds);
      peer?.setAttribute("viewBox",bounds);
      const changes=svg.querySelector("[data-changes]");
      if(changes){
        changes.style.display=flag.checked?"":"none";
        for(const c of changes.querySelectorAll("circle"))c.setAttribute("r",7*width/Math.max(1,svg.getBoundingClientRect().width));
      }
      $(prefix+"Fit").textContent=Math.round(zoom*100)+"%";
      if(camera)Object.assign(camera,{zoom,x,y});
      el.style.cursor=zoom>1?"grab":pick?"default":"zoom-in";
      if(peer)peer.parentElement.style.cursor=el.style.cursor;
    };
    function magnify(value,u=.5,v=.5){
      const z=clamp(value,1,48);
      x+=u*w*(1/zoom-1/z);y+=v*h*(1/zoom-1/z);zoom=z;view();
    }
    if(camera)camera.locate=b=>{
      zoom=clamp(.72*Math.min(w/Math.max(.5,b.width/2),h/Math.max(.5,b.height/2)),1,48);
      x=(b.x+b.width/2)/2-w/(2*zoom);y=(b.y+b.height/2)/2-h/(2*zoom);view();
    };
    const relative=e=>{
      const b=e.currentTarget.getBoundingClientRect(),scale=Math.min(b.width/w,b.height/h);
      return [.5+(e.clientX-b.x-b.width/2)/(scale*w),.5+(e.clientY-b.y-b.height/2)/(scale*h)];
    };
    const controller=new AbortController(),signal=controller.signal;
    const listen=(node,event,fn)=>node.addEventListener(event,fn,{signal,passive:false});
    listen($(prefix+"Fit"),"click",()=>magnify(1));
    listen($(prefix+"Out"),"click",()=>magnify(zoom/1.6));
    listen($(prefix+"In"),"click",()=>magnify(zoom*1.6));
    if(flag)listen(flag,"change",view);
    // In picking mode a click is a selection. Keep both maps in one view
    // and suppress the synthetic click generated at the end of a drag.
    for(const pane of peer?[svg,peer]:[svg]){
      let dragged=false;
      if(pick)listen(pane,"click",e=>{if(dragged){e.stopPropagation();dragged=false;}});
      listen(pane,"wheel",e=>{
        e.preventDefault();magnify(zoom*(e.deltaY<0?1.22:1/1.22),...relative(e));
      });
      listen(pane,"pointerdown",e=>{
        if(e.button||grab)return;
        dragged=false;grab={p:relative(e),x,y,id:e.pointerId,moved:false};
        (pick?e.target:pane).setPointerCapture(e.pointerId);
      });
      listen(pane,"pointermove",e=>{
        if(grab?.id!==e.pointerId)return;
        const [u,v]=relative(e),dx=grab.p[0]-u,dy=grab.p[1]-v;
        if(!grab.moved&&Math.hypot(dx,dy)<.005)return;
        grab.moved=true;x=grab.x+dx*w/zoom;y=grab.y+dy*h/zoom;view();
        pane.parentElement.style.cursor="grabbing";
      });
      listen(pane,"pointerup",e=>{
        if(grab?.id!==e.pointerId)return;
        dragged=grab.moved;
        if(!dragged&&!pick)magnify(zoom===1?5:1,...grab.p);else view();
        grab=null;
      });
      listen(pane,"lostpointercapture",e=>{if(grab?.id===e.pointerId){grab=null;view();}});
    }
    view();return ()=>controller.abort();
  }
  return {base,water,waterMarkup,paint,preview,lens};
})();
