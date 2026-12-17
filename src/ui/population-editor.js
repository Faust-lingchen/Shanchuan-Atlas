const populationEditor=(()=>{
  const P=populationPlan,fmt=n=>n.toLocaleString("en-US");
  const name=g=>g.id?g.name:"未分配";
  const dialog=$("censusDialog");
  let draft,active,apply,recount,buttons,results;
  function value(input){
    return input.validity.badInput?NaN:input.value===""?null:input.valueAsNumber;
  }
  function refresh(){
    // With no fixed countries the map uses raster-order rounding. Refresh
    // that baseline only on a world-total change, never per city keystroke.
    if(draft.total!==draft.original&&P.valid(draft.total)&&draft.countries.every(g=>g.target==null)){
      const rows=recount(draft.total);
      for(const g of draft.countries)g.original=rows.get(g.id).people;
      draft.original=draft.total;
    }
    const res=P.solve(draft),err=res.error;
    const here=draft.countries.find(g=>g.id===res.id);
    $("ceApply").disabled=!!err;
    $("ceStatus").classList.toggle("ceError",!!err);
    $("ceStatus").textContent=err?(here?name(here)+" · ":"")+err:
      "已指定国家人口"+" "+fmt(res.fixed)+"  /  "+"自动分配"+" "+fmt(res.people-res.fixed);
    for(const [g,b] of buttons){
      b.classList.toggle("ceError",here===g);
      b.setAttribute("aria-pressed",String(active===g));
      b.lastChild.textContent=(g.target!=null?"指定":"自动")+" · "+(err?"—":fmt(g.people));
    }
    const g=active;
    $("ceAllocated").textContent=err?"—":fmt(g.people);
    $("ceUrban").textContent=err?"—":fmt(g.urban);
    $("ceRural").textContent=err?"—":fmt(g.rural);
    $("ceBar").firstElementChild.style.width=(!err&&g.people?100*g.urban/g.people:0)+"%";
    $("ceOther").hidden=!!err||!g.other;
    $("ceOther").lastElementChild.textContent=err?"—":fmt(g.other);
    for(const [c,el] of results)el.textContent=err?"—":fmt(c.people);
    return !err;
  }
  function show(g){
    const invalid=dialog.open&&[...dialog.querySelectorAll("input")].find(input=>input.validity.badInput);
    if(invalid&&active!==g){
      $("ceSelect").value=active.id;
      invalid.reportValidity();
      return;
    }
    active=g;
    $("ceName").textContent=name(g);
    $("ceSelect").value=g.id;
    $("cePeople").value=Number.isFinite(g.target)?g.target:"";
    $("ceRate").value=Number.isFinite(g.rate)?g.rate:"";
    $("ceRate").disabled=$("cePeople").disabled=!g.id;
    $("ceHelp").textContent=g.id?$("ceHelp").dataset.defaultHelp:
      "未分配陆地按地理权重分得人口。绘制政区后，这里的城市会自动归入所在国家。";
    $("ceEmpty").hidden=!!g.cities.length;
    results=new Map();
    const list=document.createDocumentFragment();
    for(const c of g.cities){
      const row=document.createElement("div"),label=document.createElement("label"),sub=document.createElement("small");
      const input=document.createElement("input"),out=document.createElement("strong");
      row.className="ceRow";input.type="number";input.min=0;input.step=1;input.max=1e11;
      input.id="ceCity"+results.size;input.placeholder=g.rate!=null?"自动":"—";
      label.htmlFor=input.id;
      label.textContent=c.source.name;
      sub.textContent=(c.source.kind==="capital"?"首都":"城市")+" · "+(!g.id?name(g):c.part.direct?"国家直辖":c.part.name);
      label.append(sub);
      input.value=Number.isFinite(c.target)?c.target:"";
      input.oninput=()=>{c.target=value(input);refresh();};
      row.append(label,input,out);list.append(row);results.set(c,out);
    }
    $("ceCities").replaceChildren(list);
    dialog.querySelector(".ceBody").scrollTop=0;
    refresh();
  }
  function open(plan,scope,onTotal,onApply){
    if(dialog.open||!plan.countries.length)return;
    // Clone only editable fields. Sources stay linked to their actual records.
    draft={...plan,countries:plan.countries.map(g=>({...g,cities:g.cities.map(c=>({...c}))}))};
    apply=onApply;recount=onTotal;
    buttons=new Map();
    $("ceSearch").value="";$("ceTotal").value=draft.total;
    $("ceList").replaceChildren();$("ceSelect").replaceChildren();
    for(const g of draft.countries){
      const b=document.createElement("button"),title=document.createElement("span");
      title.textContent=name(g);b.type="button";b.dataset.id=g.id;
      b.style.setProperty("--ceColor",g.source?.color||"var(--muted)");
      b.append(title,document.createElement("small"));
      b.onclick=()=>{if(active!==g)show(g);};
      $("ceList").append(b);buttons.set(g,b);
      $("ceSelect").add(new Option(name(g),g.id));
    }
    show(draft.countries.find(g=>g.id===scope)||draft.countries.find(g=>g.id)||draft.countries[0]);
    dialog.showModal();buttons.get(active).scrollIntoView({block:"nearest"});
  }
  function init(){
    $("ceHelp").dataset.defaultHelp=$("ceHelp").textContent;
    $("ceSelect").onchange=e=>show(draft.countries.find(g=>g.id===+e.target.value));
    $("ceSearch").oninput=e=>{
      for(const [g,b] of buttons)b.hidden=!name(g).toLowerCase().includes(e.target.value.trim().toLowerCase());
    };
    $("cePeople").oninput=e=>{active.target=value(e.target);refresh();};
    $("ceRate").oninput=e=>{
      active.rate=value(e.target);
      for(const input of $("ceCities").querySelectorAll("input"))input.placeholder=active.rate!=null?"自动":"—";
      refresh();
    };
    $("ceTotal").oninput=e=>{draft.total=value(e.target);refresh();};
    $("ceReset").onclick=()=>{
      active.target=active.rate=null;for(const c of active.cities)c.target=null;
      show(active);
    };
    $("ceCancel").onclick=()=>dialog.close();
    $("ceApply").onclick=()=>{
      if(!refresh())return;
      apply(draft);dialog.close();
    };
    dialog.onclose=()=>{
      if(dialog.open)return;
      draft=active=apply=recount=buttons=results=null;
      $("ceList").replaceChildren();$("ceCities").replaceChildren();
    };
  }
  return {init,open};
})();
