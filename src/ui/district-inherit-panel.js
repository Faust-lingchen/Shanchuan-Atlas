const districtInheritPanel=(()=>{
  let active=null;
  function close(){active?.();}
  function open({oldItems,previous,initial,grow,calculate,apply}){
    close();
    const dlg=$("daInheritance"),el=id=>$("ih"+id);
    const fmt=n=>n.toLocaleString("en-US"),camera={};
    const parents=new Map(oldItems.filter(o=>!o.parent).map(o=>[o.id,o.name]));
    const names=Object.fromEntries(Array.from(el("Filter").options,t=>[t.value,t.text]));
    const flag=el("Highlight"),list=el("List"),map=el("Map"),search=el("Search"),filter=el("Filter");
    const abort=new AbortController(),on=(id,ev,fn)=>el(id).addEventListener(ev,fn,{signal:abort.signal});
    let plan=initial,before=false,selected=0,release=null,svg=null;
    function quit(){
      if(active!==quit)return;
      active=null;release?.();abort.abort();dlg.close();list.replaceChildren();map.replaceChildren();
    }
    function mark(locate=false){
      const row=plan.rows.find(r=>r.id===selected);
      for(const b of list.children)if(b.dataset.id)b.setAttribute("aria-pressed",String(+b.dataset.id===selected));
      svg?.querySelector(".selected")?.classList.remove("selected");
      const shape=selected&&svg?.querySelector('[data-ih="'+selected+'"]');
      if(shape){
        shape.classList.add("selected");
        if(locate)camera.locate(shape.getBBox());
      }
      el("Locate").textContent=!svg?"边缘过密，已改用栅格预览。":
        row?row.name+" · "+fmt(row.before)+" → "+fmt(row.after)+" 格":
        "点选名录定位省州，滚轮缩放";
    }
    function renderMap(){
      release?.();release=null;
      const items=before?oldItems:plan.items,grid=before?previous:plan.grid;
      svg=districtView.preview(map,items,grid,plan.acquired?plan.changes:null,[],true);
      el("Zoom").hidden=!svg;
      if(svg)release=districtView.lens(map,svg,flag,camera);
      else map.firstElementChild?.showChanges?.(flag.checked);
      el("Before").setAttribute("aria-pressed",String(before));
      el("After").setAttribute("aria-pressed",String(!before));
      mark();
    }
    function choose(row){
      selected=selected===row.id?0:row.id;
      if(selected&&((!before&&!row.after&&row.before)||(before&&!row.before&&row.after))){
        before=!before;renderMap();
      }
      mark(!!selected);
    }
    function directory(){
      const q=search.value.trim().toLowerCase(),order=["missing","empty","adjusted","intact"];
      const rows=plan.rows.filter(r=>(!filter.value||filter.value===r.kind)&&
        (r.name+" "+parents.get(r.parent)).toLowerCase().includes(q));
      rows.sort((a,b)=>order.indexOf(a.kind)-order.indexOf(b.kind)||a.parent-b.parent||a.id-b.id);
      const node=(tag,text)=>{const n=document.createElement(tag);n.textContent=text;return n;};
      list.replaceChildren();
      for(const row of rows){
        const b=node("button",""),left=node("span",""),right=node("span","");
        b.dataset.id=row.id;b.dataset.kind=row.kind;
        left.append(node("b",row.name),node("small",parents.get(row.parent)));
        right.append(node("span",names[row.kind]),node("small",fmt(row.before)+" → "+fmt(row.after)));
        b.append(left,right);list.append(b);
      }
      if(!rows.length)list.append(node("p","没有匹配的省州"));
      if(!rows.some(r=>r.id===selected))selected=0;
      mark();
    }
    function update(){
      const stats=el("Stats");stats.replaceChildren();
      for(const key of ["intact","adjusted","empty","missing"]){
        const div=document.createElement("div"),n=document.createElement("strong");
        n.textContent=fmt(plan[key]);div.append(n,names[key]);stats.append(div);
      }
      el("Summary").textContent="保留省州 "+fmt(plan.kept)+" / "+fmt(plan.rows.length);
      el("Areas").textContent="新增领土 "+fmt(plan.acquired)+" 格"+" · "+"划入省州 "+fmt(plan.allocated)+" · "+"国家直辖 "+fmt(plan.direct);
      el("Note").textContent=plan.overflow?"超过 512 个政区上限，无法保留全部省州。":
        plan.missing?"未对应国家的省州将被移除。可返回国家对应表调整。":
        "黄色标出有省州国家的新增领土。无相邻省州的地块由国家直辖。";
      el("Grow").disabled=flag.disabled=!plan.acquired;
      renderMap();directory();
    }
    on("List","click",e=>{
      const b=e.target.closest("[data-id]");if(!b)return;
      const row=plan.rows.find(r=>r.id===+b.dataset.id);if(row)choose(row);
    });
    on("Before","click",()=>{before=true;renderMap();});
    on("After","click",()=>{before=false;renderMap();});
    on("Grow","change",()=>{plan=calculate(el("Grow").checked);before=false;update();});
    on("Highlight","change",()=>{if(!svg)map.firstElementChild?.showChanges?.(flag.checked);});
    on("Search","input",directory);on("Filter","change",directory);
    on("Apply","click",()=>{apply(el("Grow").checked,plan);quit();});
    for(const id of ["Cancel","Close"])on(id,"click",quit);
    dlg.addEventListener("cancel",e=>{e.preventDefault();quit();},{signal:abort.signal});
    dlg.addEventListener("keydown",e=>e.stopPropagation(),{signal:abort.signal});
    active=quit;search.value=filter.value="";el("Grow").checked=grow;flag.checked=true;
    dlg.showModal();update();el("Side").scrollTop=list.scrollTop=0;
  }
  return {open,close};
})();
