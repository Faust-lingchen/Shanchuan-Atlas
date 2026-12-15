const districtPanel=(()=>{
  const L=districtLayers,levels=["大陆","区域","国家","局部","手动"];
  const notes=["国名、国界与首都","显示省界、城市、铁路与主干道","显示省名与普通公路","显示小型聚落、渡口和支路"];
  const descriptions={world:"按国家合色，隐藏省级图层。",atlas:"省州沿用国色，深浅区分。原始省色保留。",local:"突出各省原色，未分省的区域淡化。",outline:"白底描边，适合打印或后期设色。",legacy:"沿用旧工程的配色与标注。选择「综合」试用新图式。"};
  function swatch(mode){
    const white=mode==="outline",world=mode==="world",local=mode==="local";
    return '<svg viewBox="0 0 64 40" aria-hidden="true"><rect width="64" height="40" rx="5" fill="'+(white?'#fcfbf8':local?'#e7e4dd':'#e7b297')+'"/>'+
      '<path d="M0 0H43L34 12 40 22 28 40H0Z" fill="'+(white?'white':local?'#ebc773':'#7fb9ae')+'"/>'+
      (world?'':'<path d="M0 23L12 17 25 21 34 12 40 22 28 40H0Z" fill="'+(white?'white':local?'#9fb2d7':'#aed6c8')+'"/><path d="M0 23L12 17 25 21 34 12" stroke="#4c5b59" stroke-dasharray="3 2" fill="none"/>')+
      '<path d="M43 0L34 12 40 22 28 40" fill="none" stroke="#363f45" stroke-width="1.8"/><circle cx="22" cy="10" r="2.6" stroke="#324149" fill="#fff"/></svg>';
  }
  function init(api){
    for(const [key,name] of Object.entries(L.modes)){
      const b=document.createElement("button");b.dataset.mapMode=key;b.title=descriptions[key];
      b.innerHTML=swatch(key)+"<span>"+name+"</span>";b.onclick=()=>api.mode(key);$("daPresets").append(b);
    }
    $("daNation").onchange=e=>api.focus(+e.target.value);
    $("daSpot").onclick=()=>api.focus();
    $("daUnfocus").onclick=()=>api.focus(0);
    const fields={daAutoLevel:"auto",daPaint:"paint",daProvAlpha:"provinceOpacity",daSubInk:"provinceInk"};
    for(const [id,key] of Object.entries(fields))$(id).dataset.layer=key;
    for(const [key,label] of [["country","国名"],["province","省名"]]){
      const block=document.createElement("div");block.className="daTypography";
      const range=(text,id,min,max,step)=>'<label class="slider">'+text+'<output></output><input type="range" data-layer="'+key+'.'+id+'" min="'+min+'" max="'+max+'" step="'+step+'"></label>';
      block.innerHTML='<label class="row">'+label+'字体<select data-layer="'+key+'.font"><option value="serif">宋体 / Times</option><option value="sans">黑体 / Arial</option><option value="kai">楷体 / Georgia</option></select></label>'+
        range("字号","size",50,200,5)+range("字距","gap",0,60,2)+range("角度","angle",-90,90,5);
      for(const el of block.querySelectorAll("[data-layer]")){
        el.id="da"+el.dataset.layer.split(".").map(part=>part[0].toUpperCase()+part.slice(1)).join("");
      }
      $("daFonts").append(block);
    }
    for(const el of $("daStyle").querySelectorAll("[data-layer]")){
      el.oninput=()=>api.change(el.dataset.layer,el.type==="checkbox"?el.checked:el.type==="range"?+el.value:el.value);
    }
  }
  function status(s,focus){
    const k=L.tier(s,zoom,focus);
    $("daTier").textContent=focus?"聚焦中":levels[k];
    $("daScaleNote").hidden=!focus&&!s.layers.auto;
    $("daScaleNote").textContent=focus?"聚焦期间可临时调整图式。退出后恢复原视图。":k===4?"":"本级可见 · "+notes[k]+"。已关闭的图层保持隐藏。";
  }
  function sync(s,items,focus){
    const l=s.layers;
    for(const b of $("daPresets").children)b.setAttribute("aria-pressed",b.dataset.mapMode===l.mode);
    $("daModeNote").textContent=l.mode==="legacy"?descriptions.legacy:
      !s.subs?"省级图层已隐藏，整图按国家显示。":s.skin==="paper"?descriptions.outline:
      !l.provinceFill||!l.provinceOpacity?"省州不单独设色，边界和名称可独立开关。":
      l.paint==="tint"?descriptions.atlas:l.mode==="local"?descriptions.local:"使用各省州单独设置的原色。";
    for(const el of $("daStyle").querySelectorAll("[data-layer]")){
      const k=el.dataset.layer,v=k.split(".").reduce((a,b)=>a[b],l);
      if(el.type==="checkbox")el.checked=v;else el.value=v;
      if(el.type==="range")el.previousElementSibling.value=v+(k.endsWith(".angle")?"°":"%");
      el.disabled=k==="auto"&&!!focus;
      if(el.closest(".daLayerGrid")&&(k.startsWith("province")&&!s.subs||k.endsWith("Text")&&!s.labels
        ||k==="countryFill"&&s.opacity===0||k==="provinceFill"&&l.provinceOpacity===0
        ||k.endsWith("Line")&&s.width===0||k==="provinceLine"&&s.subWeight===0)){
        el.checked=false;
      }
    }
    const select=$("daNation"),countries=items.filter(o=>!o.parent);
    const sig=JSON.stringify(countries.map(o=>[o.id,o.name]));
    if(select.dataset.entries!==sig){
      select.replaceChildren(new Option("全部国家",0),...countries.map(o=>new Option(o.name,o.id)));
      select.dataset.entries=sig;
    }
    select.disabled=!countries.length;select.value=String(focus);
    $("daFocusBar").hidden=!focus;
    $("daFocusName").textContent=focus?"聚焦 · "+(countries.find(o=>o.id===focus)?.name||""):"";
    status(s,focus);
  }
  return {init,sync,status};
})();
