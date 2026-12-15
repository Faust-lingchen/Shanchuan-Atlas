// Half-open bounds in native cells. Keep the clip independent of the
// coastline, zoom, saved project and undo snapshots.
function districtBox(){
  let rect=null,local=null,armed=false;
  function bounds(a,b){
    const x=clamp(Math.floor(b.x),0,w-1),y=clamp(Math.floor(b.y),0,h-1);
    return {x0:Math.min(a.x,x),x1:Math.max(a.x,x)+1,y0:Math.min(a.y,y),y1:Math.max(a.y,y)+1};
  }
  function show(r=rect){
    const layer=$("daBoxLayer"),label=$("daBoxReadout");
    $("daBoxStart").setAttribute("aria-pressed",String(armed));
    $("daBoxStart").textContent=armed?"取消框选":rect?"重新框选":"框选编辑";
    $("daBoxClear").hidden=!rect;
    layer.hidden=!r;
    if(!r){label.textContent=armed?"拖动框选地块":"全图";return;}
    rescale(lastFitScale*zoom);
    const {x0,x1,y0,y1}=r;
    layer.firstElementChild.style.cssText="left:"+100*x0/w+"%;top:"+100*y0/h+"%;width:"+100*(x1-x0)/w+"%;height:"+100*(y1-y0)/h+"%";
    label.textContent=(x1-x0)+" × "+(y1-y0);
  }
  // Cancel the paper transform on the outline so it stays two screen pixels wide.
  function rescale(k){
    $("daBoxLayer").style.setProperty("--box-scale",String(k>0?k:1));
  }
  function clear(){
    rect=local=null;armed=false;show();
  }
  function arm(value){
    if(armed!==value){armed=value;show();}
  }
  function begin(p){
    const anchor={x:Math.floor(p.x),y:Math.floor(p.y)};
    show(bounds(anchor,p));
    return {anchor,end:p};
  }
  function move(d,p){
    d.end=p;show(bounds(d.anchor,p));
  }
  function finish(d,commit){
    if(commit){
      rect=bounds(d.anchor,d.end);
      local=null;
    }
    armed=false;show();
  }
  function land(){
    if(!rect)return mask;
    if(local)return local;
    local=new Uint8Array(mask.length);
    for(let y=rect.y0;y<rect.y1;y++){
      const i=y*w+rect.x0;
      local.set(mask.subarray(i,y*w+rect.x1),i);
    }
    return local;
  }
  function contains(i){
    return !rect||i>=rect.y0*w&&i<rect.y1*w&&i%w>=rect.x0&&i%w<rect.x1;
  }
  return {arm,begin,move,finish,clear,land,contains,rescale,get armed(){return armed;},get limited(){return !!rect;}};
}
