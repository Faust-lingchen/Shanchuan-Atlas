// DOM for on-map tools. All edits are delegated to the same state and
// history as the inspector. No controls are part of the exported sheet.
const districtDesk=(()=>{
  const keys={v:"select",b:"brush",e:"erase",g:"fill",l:"lasso",p:"poly",i:"pick",r:"pull",s:"smooth",h:"pan"};
  let action,toolbar,menu;
  const icon=path=>'<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+path+'"/></svg>';
  function init(tools,onAction){
    action=onAction;toolbar=$("daToolbar");menu=$("daContext");
    for(const [letter,key] of Object.entries(keys)){
      const [name,path]=tools[key],b=document.createElement("button");
      b.dataset.dfloat=key;b.title=name+"（"+letter.toUpperCase()+"）";b.setAttribute("aria-label",name);
      b.innerHTML=icon(path)+"<span>"+name+"</span>";b.onclick=()=>action(key);
      $("daFloats").append(b);
    }
    $("daQuick").onclick=()=>action("new");
    $("daCurrent").onclick=()=>action("list");
    $("daStepBack").onclick=()=>action("undo");$("daStepNext").onclick=()=>action("redo");
    $("daMore").onclick=()=>action("more");
    $("daEditQuit").onclick=()=>$("daEditor").close();
    $("daCompareQuit").onclick=()=>$("daCompare").close();
    document.addEventListener("pointerdown",e=>{if(!menu.contains(e.target))menu.hidden=true;},true);
    window.addEventListener("blur",()=>{menu.hidden=true;});
    window.addEventListener("resize",()=>{menu.hidden=true;});
    menu.onkeydown=e=>{
      if(!["ArrowDown","ArrowUp"].includes(e.key))return;
      e.preventDefault();
      const list=[...menu.querySelectorAll("button:not(:disabled)")];
      list[(list.indexOf(document.activeElement)+(e.key==="ArrowDown"?1:-1)+list.length)%list.length]?.focus();
    };
  }
  function close(){if(toolbar)toolbar.hidden=menu.hidden=true;}
  function sync(live,mode,item,undo,redo,adding){
    if(!toolbar)return;
    toolbar.hidden=!live;if(!live){menu.hidden=true;return;}
    const b=$("daCurrent");b.querySelector("i").style.background=item?.color||"var(--edge)";
    b.querySelector("span").textContent=item?.name||"名录";
    b.title=(item?.name?item.name+" · ":"")+"打开政区名录";
    for(const t of $("daFloats").children){
      t.setAttribute("aria-pressed",t.dataset.dfloat===mode);
      t.disabled=adding&&!["pan","select","pick"].includes(t.dataset.dfloat);
    }
    $("daStepBack").disabled=!undo;$("daStepNext").disabled=!redo;$("daMore").disabled=!item;
    toolbar.inert=!!worker;
  }
  function context(o,x,y,at,canMerge,run){
    $("daContextTitle").textContent=o.name;
    for(const b of menu.querySelectorAll("button")){
      const cmd=b.dataset.dcmd;
      if(cmd==="merge")b.textContent=o.parent?"合并至其他省州…":"合并至其他国家…";
      b.disabled=(cmd==="child"||cmd==="split")&&!!o.parent||cmd==="capital"&&!at||cmd==="merge"&&!canMerge;
      b.onclick=()=>{menu.hidden=true;run(cmd);};
    }
    menu.hidden=false;
    const rect=menu.getBoundingClientRect();
    menu.style.left=clamp(x,6,innerWidth-rect.width-8)+"px";
    menu.style.top=clamp(y,6,innerHeight-rect.height-8)+"px";
    menu.querySelector("button").focus({preventScroll:true});
  }
  function properties(kind,o,candidates,onSubmit){
    const dlg=$("daEditor"),merge=kind==="merge",name=$("daEditName"),color=$("daEditColor"),dest=$("daMergeTarget");
    $("daEditorTitle").textContent=merge?"合并「"+o.name+"」":kind==="capital"?"标注首都":"修改政区";
    $("daEditText").hidden=name.disabled=merge;$("daEditTint").hidden=kind!=="rename";
    $("daEditTo").hidden=!merge;dest.replaceChildren(...candidates.map(t=>new Option(t.name,t.id)));
    $("daEditOK").textContent=merge?"确认合并":"保存";
    $("daEditNote").textContent=merge?(o.parent?"领土并入同级省州，原省州从名录移除。":"领土及所属省州将一并转入目标国家，原国家从名录移除。"):kind==="capital"?"写入「地名 → 城市与首都」，可在地名面板编辑或撤销。":"名称和颜色会同时更新到地图与名录。";
    name.value=kind==="capital"?"":o.name;color.value=o.color;
    $("daEditForm").onsubmit=e=>{
      e.preventDefault();if(!merge&&!name.value.trim()){name.focus();return;}
      dlg.close();onSubmit(name.value.trim(),color.value,+dest.value);
    };
    dlg.showModal();if(merge)dest.focus();else{name.focus();name.select();}
  }
  function preview(title,desc,items,grid,diff,spots,save){
    const dlg=$("daCompare"),el=$("daCompareMap"),flag=$("daDiff");
    const svg=districtView.preview(el,items,grid,diff,spots);
    $("daLens").hidden=!svg;
    flag.parentElement.parentElement.hidden=!diff;flag.checked=!!diff;
    $("daCompareTitle").textContent=title;
    $("daCompareText").textContent=desc+(svg?" 点击放大，滚轮缩放，拖动查看。":" 节点过密，已改用栅格预览。");
    const apply=$("daCompareOK");
    apply.hidden=!save;
    $("daCompareQuit").textContent=apply.hidden?"返回":"取消";
    apply.onclick=()=>{dlg.close();save?.();};
    dlg.showModal();
    const release=svg?districtView.lens(el,svg,flag):null;
    if(!svg&&diff)flag.onchange=()=>el.firstElementChild?.showChanges?.(flag.checked);
    dlg.onclose=()=>{release?.();flag.onchange=null;apply.onclick=null;el.replaceChildren();};
  }
  return {keys,init,close,sync,context,properties,preview};
})();
