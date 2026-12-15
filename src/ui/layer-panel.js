// Shared list for the vector base and the cross-view overlay stack.
function renderLayerList(root,list,names,expanded,change){
  const vector=root.id==="mapLayers";
  const render=()=>renderLayerList(root,list,names,root.dataset.open,change);
  const icon=(title,path)=>{
    const b=document.createElement("button");b.title=title;b.setAttribute("aria-label",title);
    b.innerHTML='<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+path+'"/></svg>';
    return b;
  };
  const move=(i,j)=>{
    if(i===j||j<0||j>=list.length||list.slice(Math.min(i,j),Math.max(i,j)+1).some(l=>l.locked))return;
    list.splice(j,0,list.splice(i,1)[0]);change();render();
  };
  root.replaceChildren();
  list.forEach((l,i)=>{
    const row=document.createElement("div");row.className="layer pnLayer";row.dataset.key=l.id;
    const grip=icon("拖动排序","M8 5h.1M8 12h.1M8 19h.1M15 5h.1M15 12h.1M15 19h.1");
    grip.className="pnGrip";grip.disabled=!!l.locked;
    grip.onpointerdown=e=>{
      if(e.button!==0)return;
      e.preventDefault();grip.setPointerCapture(e.pointerId);
      const rows=[...root.children];let j=i;
      row.classList.add("pnMoving");
      grip.onpointermove=ev=>{
        j=rows.reduce((best,r,k)=>{
          const mid=el=>{const b=el.getBoundingClientRect();return Math.abs(b.top+b.height/2-ev.clientY);};
          return mid(r)<mid(rows[best])?k:best;
        },i);
        rows.forEach((r,k)=>r.classList.toggle("pnDrop",j===k&&k!==i));
      };
      const finish=commit=>{
        rows.forEach(r=>r.classList.remove("pnDrop","pnMoving"));
        grip.onpointermove=grip.onpointerup=grip.onlostpointercapture=null;
        if(commit)move(i,j);
      };
      grip.onpointerup=()=>finish(true);grip.onlostpointercapture=()=>finish(false);
    };
    const on=document.createElement("input");on.type="checkbox";on.checked=l.on;
    on.setAttribute("aria-label","显示"+names[l.id]);on.disabled=!!l.locked;
    on.onchange=()=>{l.on=on.checked;row.classList.toggle("pnOff",!l.on);change();if(!vector&&l.id.endsWith("Overlay"))render();};
    const title=document.createElement("button");title.textContent=names[l.id];title.className="pnLayerName";
    title.title="调整"+names[l.id]+"的透明度和混合模式";
    title.setAttribute("aria-expanded",String(expanded===l.id));
    title.onclick=()=>{root.dataset.open=expanded===l.id?"":l.id;render();};
    const lock=icon(l.locked?"解锁":"锁定",l.locked?"M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 15v2":"M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0M12 15v2");
    lock.classList.toggle("pnLocked",!!l.locked);
    lock.onclick=()=>{l.locked=!l.locked;change(true);render();};
    const up=icon("上移","M6 14l6-6 6 6"),down=icon("下移","M6 10l6 6 6-6");
    up.disabled=!i||!!l.locked||!!list[i-1]?.locked;
    down.disabled=i===list.length-1||!!l.locked||!!list[i+1]?.locked;
    up.onclick=()=>move(i,i-1);down.onclick=()=>move(i,i+1);
    const alpha=document.createElement("input"),out=document.createElement("output");
    alpha.type="range";alpha.min=0;alpha.max=100;alpha.value=l.opacity;alpha.disabled=!!l.locked;
    alpha.setAttribute("aria-label",names[l.id]+"透明度");out.textContent=l.opacity+"%";
    alpha.oninput=()=>{l.opacity=+alpha.value;out.textContent=l.opacity+"%";change();};
    const blend=document.createElement("select");blend.setAttribute("aria-label",names[l.id]+"混合模式");
    for(const [id,name] of Object.entries(placeArt.blends))blend.add(new Option(name,id));
    blend.value=l.blend||"normal";blend.disabled=!!l.locked;
    blend.onchange=()=>{l.blend=blend.value;change();};
    const options=document.createElement("div");options.className="pnMix";
    options.hidden=expanded!==l.id;
    options.append(blend);
    row.append(grip,on,title,lock,up,down);
    const fade=document.createElement("div");fade.className="pnFade";fade.append(alpha,out);
    // Other view-specific switches are still authoritative. Offer a direct
    // way to enable their source without relinquishing the inspector.
    if(!vector&&l.on&&l.id.endsWith("Overlay")&&$(l.id).hidden){
      const enable=document.createElement("button");enable.className="pnActivate";
      enable.textContent={gridOverlay:"开启经纬网",flowOverlay:"显示环流",isothermOverlay:"切到等温线图"}[l.id];
      enable.disabled=!!l.locked;
      enable.onclick=()=>{
        if(l.id==="gridOverlay"){
          if(!$("gridOn").checked)$("gridToggle").click();
          if(!placeSheet.active())show("relief");
        }else if(l.id==="isothermOverlay"){
          $("isoVisible").checked=true;show("temp");
        }else{
          if(!$("flowOcean").checked&&!$("flowWind").checked)$("flowOcean").checked=$("flowWind").checked=true;
          if(!placeSheet.active())show("relief");else circulation.sync();
        }
        queueSave();render();
      };
      row.append(enable);
    }
    if(vector)row.append(fade);
    else options.prepend(fade);
    row.append(options);row.classList.toggle("pnOff",!l.on);
    root.append(row);
  });
}
