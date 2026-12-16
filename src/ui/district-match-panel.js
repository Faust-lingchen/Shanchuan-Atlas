const districtMatchPanel=(()=>{
  let active=null;
  function close(){active?.();}
  function open({oldItems,previous,items,next,choices,overlap,edited,apply}){
    close();
    const dlg=$("daCountries"),el=k=>$("cm"+k);
    const abort=new AbortController();
    const on=(k,ev,fn)=>el(k).addEventListener(ev,fn,{signal:abort.signal});
    const old=oldItems.filter(o=>!o.parent),byId=new Map(old.map(o=>[o.id,o]));
    const byNew=new Map(items.map(o=>[o.id,o]));
    const {root}=districtData.graph(oldItems),prior=previous.map(id=>root[id]);
    const draft=new Map(choices),start=districtCountryMatch(oldItems,items,draft);
    const colour=t=>t.color.toLowerCase();
    const pct=s=>+(s*100).toFixed(1)+"%";
    const labels={auto:"同色对应",manual:"手动对应",new:"作为新国家",
      unmatched:"未对应",conflict:"对应冲突"};
    const all=items.slice().sort((a,b)=>Number(flagged(b,start))-Number(flagged(a,start))||a.id-b.id);
    let selected=all[0],links=start,suggestions,release;
    function flagged(t,l){
      const mode=l.mode.get(t.id);
      return mode==="unmatched"||mode==="conflict"||mode==="auto"&&overlap.score(t.id,l.byNew[t.id])<.5;
    }
    function chip(o){
      const swatch=document.createElement("i");
      swatch.style.setProperty("--swatch",o.color);return swatch;
    }
    function status(msg,alert=false){
      el("Status").textContent=msg;el("Status").dataset.alert=String(alert);
    }
    function quit(){
      if(active!==quit)return;
      active=null;release?.();abort.abort();dlg.close();
      for(const k of ["List","NewMap","OldMap","Pick"])el(k).replaceChildren();
    }
    function focus(id){
      const t=byNew.get(id);if(!t)return;
      selected=t;
      el("Scope").value=el("Search").value="";
      display();
      const box=el("List"),row=box.querySelector('[aria-pressed="true"]');
      if(row&&box.scrollHeight>box.clientHeight)box.scrollTop=row.getBoundingClientRect().top-box.getBoundingClientRect().top+box.scrollTop-5;
    }
    function link(id){
      const occupied=links.byOld[id];
      if(occupied&&occupied!==selected.id&&links.mode.get(occupied)==="manual"){
        status("该国家已手动对应 "+byNew.get(occupied).color+"，请先解除原对应。",true);return;
      }
      if(id===-1)draft.delete(colour(selected));else draft.set(colour(selected),id);
      display();
    }
    function makeMap(k,regions,grid,select){
      const box=el(k),svg=districtView.preview(box,regions,grid,null,[],true);
      const labels=new Map(regions.map(o=>[o.id,o.name+" · "+o.color]));
      if(svg)for(const path of svg.querySelectorAll("[data-ih]")){
        const title=document.createElementNS("http://www.w3.org/2000/svg","title");
        title.textContent=labels.get(+path.dataset.ih);path.append(title);
      }
      on(k,"click",e=>{
        const id=+e.target.closest("[data-ih]")?.dataset.ih;
        if(id)return select(id);
        if(svg)return;
        const b=box.getBoundingClientRect(),s=Math.min(b.width/w,b.height/h);
        const x=Math.floor((e.clientX-b.left-b.width/2)/s+w/2),y=Math.floor((e.clientY-b.top-b.height/2)/s+h/2);
        if(x>=0&&x<w&&y>=0&&y<h&&grid[y*w+x])select(grid[y*w+x]);
      });
      return svg;
    }
    function highlight(k,id){
      const box=el(k);
      box.querySelector(".cmChosen")?.classList.remove("cmChosen");
      const path=box.querySelector('[data-ih="'+id+'"]');
      if(path){path.classList.add("cmChosen");path.parentElement.append(path);}
    }
    function list(){
      const query=el("Search").value.trim().toLowerCase(),scope=el("Scope").value,box=el("List");
      const fragment=document.createDocumentFragment();
      for(const t of all){
        const o=byId.get(links.byNew[t.id]),mode=links.mode.get(t.id),check=flagged(t,links);
        if(scope&&(scope==="check"?!check:mode!==scope))continue;
        const target=o?o.name:labels[mode];
        if(query&&!(target+" "+t.color+" "+(o?.color||"")+" "+(o?.alias||"")).toLowerCase().includes(query))continue;
        const b=document.createElement("button"),text=document.createElement("span"),name=document.createElement("b");
        const sub=document.createElement("small"),tag=document.createElement("em");
        b.dataset.id=t.id;b.setAttribute("aria-pressed",String(t.id===selected.id));
        name.textContent=target;sub.textContent=t.color+(o?" → "+o.color:"");
        tag.textContent=check?"需要核对":labels[mode];tag.dataset.alert=String(check);
        if(o){const note=document.createElement("small");note.textContent=pct(overlap.score(t.id,o.id));tag.append(note);}
        text.append(name,sub);b.append(chip(t),text);if(o)b.append(chip(o));b.append(tag);fragment.append(b);
      }
      if(!fragment.childNodes.length)fragment.append("没有符合条件的色块");
      box.replaceChildren(fragment);
    }
    function display(){
      links=districtCountryMatch(oldItems,items,draft);
      suggestions=districtCountrySuggestions(items,links,overlap);
      const {id,color}=selected,o=byId.get(links.byNew[id]),mode=links.mode.get(id),best=overlap.best.get(id);
      const manual=draft.get(colour(selected)),pick=el("Pick");
      el("Colour").replaceChildren(chip(selected),color);
      el("Source").textContent=color;el("Target").textContent=o?o.name+" · "+o.color:labels[mode];
      el("Method").textContent=labels[mode];el("Method").dataset.alert=String(flagged(selected,links));
      el("Score").lastElementChild.textContent=o?pct(overlap.score(id,o.id)):"—";
      highlight("NewMap",id);highlight("OldMap",o?.id||0);
      const options=[new Option("自动按国色对应","-1"),new Option("作为新国家，不继承","0")];
      for(const target of old){
        const taken=links.byOld[target.id];
        const occupied=taken&&taken!==id&&links.mode.get(taken)==="manual";
        const option=new Option(target.name+" · "+target.color+" · ID "+target.id+(occupied?"（已对应）":""),target.id);
        option.disabled=!!occupied;options.push(option);
      }
      pick.replaceChildren(...options);pick.value=String(manual??-1);
      const propose=el("Suggest");
      propose.hidden=!best.target||best.target===o?.id;
      if(!propose.hidden)propose.textContent="选用 "+byId.get(best.target).name+" · "+pct(best.value);
      el("Hint").textContent=mode==="new"?"保留导入色，跳过原国家名称和省州。":
        mode==="conflict"?"对应失效，请重新选择国家。":
        flagged(selected,links)?"请核对两图位置。可直接点击下图选定现有国家。":
        "保留导入色。领土重合率按两国陆地交集与并集计算。";
      el("Batch").textContent="采用高重合建议"+" ("+suggestions.size+")";
      el("Batch").disabled=!suggestions.size;
      el("Reset").disabled=!draft.size;
      el("Summary").textContent="已对应 "+links.linked+" / "+items.length+" · "+"手动 "+links.manual+" · "+"新国家 "+links.created;
      const changed=items.some(t=>links.byNew[t.id]!==start.byNew[t.id]);
      el("Apply").disabled=!!links.conflicts.size;
      if(links.conflicts.size)status("请先处理对应冲突。",true);
      else if(changed&&edited)status("应用新对应会清除本次导入的国界修正。取消可保留原修正。",true);
      else status("建议仅含重合率至少 80% 的色块，不覆盖手动选择。");
      list();
    }
    on("List","click",e=>{
      const b=e.target.closest("button[data-id]");if(!b)return;
      selected=byNew.get(+b.dataset.id);display();
      if(innerWidth<=750)el("Side").scrollTop=0;
    });
    on("Pick","change",e=>link(+e.target.value));
    on("Reset","click",()=>{draft.clear();display();});
    on("Search","input",list);on("Scope","change",list);
    on("Suggest","click",()=>link(overlap.best.get(selected.id).target));
    on("Batch","click",()=>{
      for(const [key,id] of suggestions)draft.set(key,id);
      display();
    });
    on("Apply","click",()=>{if(!links.conflicts.size){apply(new Map(draft),links);quit();}});
    for(const k of ["Close","Cancel"])on(k,"click",quit);
    dlg.addEventListener("cancel",e=>{e.preventDefault();quit();},{signal:abort.signal});
    dlg.addEventListener("keydown",e=>e.stopPropagation(),{signal:abort.signal});
    active=quit;el("Search").value=el("Scope").value="";
    const upper=makeMap("NewMap",items,next,focus),lower=makeMap("OldMap",old,prior,link);
    el("Zoom").hidden=!(upper&&lower);
    if(upper&&lower)release=districtView.lens(el("NewMap"),upper,null,{},lower);
    display();dlg.showModal();el("Side").scrollTop=el("List").scrollTop=0;
  }
  return {open,close};
})();
