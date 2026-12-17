const population=(()=>{
  const M=populationModel,P=populationPlan;
  const presets={balanced:[50,55,35,65],river:[43,100,8,25],coast:[38,12,100,30],urban:[28,22,14,100]};
  const params={focus:"popFocus",river:"popRiver",coast:"popCoast",city:"popCity"};
  const colors=["#f1f0d6","#e2dfaf","#f4ca77","#ed9750","#d85d3d","#a33340","#5b1737"];
  const palette=ramp(colors),integer=new Intl.NumberFormat("en-US");
  const fmt=n=>integer.format(n);
  const short=n=>n>=1e8?n.toExponential(2):n>=1000?fmt(Math.round(n)):n>0&&n<.01?n.toExponential(1):String(+n.toFixed(n<10?2:1));
  const density=row=>row.cells?row.people/(row.cells*kmStep()**2):0;
  const name=r=>!r.id?"未分配":r.direct?"国家直辖":r.name;
  let cfg=M.settings(),plan,undo,surface,summary,owners,scope=-1,highlight=-1,start;
  function clear(){
    settlements.close();
    plan=undo=surface=summary=owners=start=null;scope=highlight=-1;
  }
  function reset(saved){
    clear();cfg=M.settings(saved);sync();
  }
  function sync(){
    $("popTotal").value=cfg.total;
    $("popBorders").checked=cfg.borders;
    const keys=Object.keys(params);
    $("popPreset").value=Object.keys(presets).find(k=>keys.every((p,i)=>cfg[p]===presets[k][i]))||"custom";
    for(const [k,id] of Object.entries(params)){
      $(id).value=cfg[k];
      $(id+"Val").value=cfg[k]+"%";
    }
  }
  function distribution(){
    return M.surface(model,studio.places.items,cfg);
  }
  function calculate(s,grid,items,map){
    const base=M.tally(s,grid,items,cfg.total);
    const draft=P.prepare(base,s,items,grid,studio.places.items,w);
    if(map)plan=draft;
    return P.settle(base,draft,P.solve(draft),s,grid,w,map);
  }
  // Read the saved urban allocation without changing the population panel.
  function cityCounts(){
    const result=new Map(),{grid,items}=districts.populationData();
    if(!items.some(o=>o.urbanRate>0))return result;
    const surface=distribution(),base=M.tally(surface,grid,items,cfg.total);
    const draft=P.prepare(base,surface,items,grid,studio.places.items,w);
    if(!P.solve(draft).error)for(const group of draft.countries)for(const c of group.cities)result.set(c.source,c.people);
    return result;
  }
  function compute(reweight){
    if(!model||tab!=="population")return;
    if(!surface||reweight)surface=distribution();
    const {grid,items}=districts.populationData();
    owners={grid,...districtData.graph(items)};
    summary=calculate(surface,grid,items,true);
    if(!summary.rows.has(scope))scope=-1;
    if(scope===-1)highlight=-1;
    panel();draw();settlements.redraw();
  }
  function draw(){
    if(!summary)return;
    const {field,mass,land}=summary.mapped||surface,{grid,root}=owners;
    const image=ctx(canvas).createImageData(w,h),pixels=image.data;
    const mult=mass&&cfg.total?land/mass:0;
    for(let i=0,p=0;i<field.length;i++,p+=4){
      let color,fade=0;
      if(!mask[i])color=water[model.depth[i]];
      else{
        const id=grid?.[i]||0,parent=root[id]||0;
        const level=Math.min(255,Math.round(127.5*Math.sqrt(field[i]*mult)));
        color=palette[level];
        if(scope>=0&&(scope!==parent||highlight>=0&&highlight!==id))fade=.79;
        if(grid&&cfg.borders){
          const a=i%w&&mask[i-1]?grid[i-1]:id,b=i>=w&&mask[i-w]?grid[i-w]:id;
          if(root[a]!==parent||root[b]!==parent)color=[48,56,65];
          else if(parent===scope&&(id!==a||id!==b))color=[124,101,79];
        }
      }
      pixels[p]=color[0]*(1-fade)+fade*213;
      pixels[p+1]=color[1]*(1-fade)+fade*216;
      pixels[p+2]=color[2]*(1-fade)+fade*201;
      pixels[p+3]=255;
    }
    ctx(canvas).putImageData(image,0,0);
    const mean=land?summary.people/(land*kmStep()**2):0;
    const strip=document.createElement("em");
    strip.style.background="linear-gradient(to right,"+colors.join(",")+")";
    if(mean){
      strip.title="色带中点为全图陆地平均密度，深色端为平均值的四倍及以上。";
      $("legend").replaceChildren("人口密度", " 0 ",strip,short(4*mean)+"+ "+"人/km²");
    }
    else $("legend").textContent=land?"人口密度为零":"没有可分配人口的陆地。";
  }
  function pick(id,part=-1){
    scope=id;highlight=part;panel();draw();
  }
  function panel(){
    const {rows,people,land}=summary;
    const active=rows.get(scope),parts=active&&scope>0;
    const has=owners.byId.size>0;
    const unit=kmStep()**2;
    $("popArea").textContent=short(land*unit);
    $("popDensity").textContent=land?short(people/(land*unit)):"—";
    $("popWidth").textContent="图宽 "+fmt(kmStep()*w)+" km";
    $("popBorders").disabled=!has;
    $("popBasis").textContent=!land?"没有可分配人口的陆地。":!surface.cities?
      "尚无陆地城市。添加城市或首都标注后，城市吸引力才会生效。":
      "参与分配的城市与首都"+" · "+surface.cities;
    if(plan.offshore)$("popBasis").textContent+=" · "+"已忽略水面标注"+" "+fmt(plan.offshore);
    const selectedPart=parts&&active.parts.find(o=>o.id===highlight);
    const stats=selectedPart||active||summary;
    $("popCensus").hidden=!land||!has&&!surface.cities;
    $("popUrban").textContent="城镇人口"+" "+fmt(stats.urban);
    $("popRural").textContent="乡村人口"+" "+fmt(stats.rural);
    $("popRate").textContent="城市化率"+" "+rate(stats)+"%";
    $("popConflict").hidden=!summary.error;
    $("popConflict").textContent=summary.error?
      (summary.invalid!=null?name(rows.get(summary.invalid))+" · ":"")+summary.error+" "+"暂按地理权重预览，请调整人口设定。":"";
    $("popUndo").hidden=!undo;
    $("popSampleCities").hidden=!has||!isSampleMap(label)||w!==1514||h!==744||surface.cities>0||
      plan.countries.length!==6||plan.countries.some((g,i)=>g.id!==i+1||!g.weight);
    $("popDemo").hidden=has||!isSampleMap(label)||w!==1514||h!==744;
    $("popInfo").hidden=has;
    $("popInfo").textContent="已按地理条件分配人口。绘制或导入政区后可查看各国统计。";
    $("popRank").hidden=$("popTip").hidden=!has;
    $("popWorld").hidden=scope<0;
    if(!has){$("popRows").replaceChildren();$("popScope").replaceChildren();return;}
    const select=$("popScope");
    select.replaceChildren(new Option("全球统计","-1"));
    for(const r of rows.values())if(r.id)select.add(new Option(r.name,r.id));
    select.value=parts?scope:-1;
    $("popSelection").hidden=!active;
    if(active)$("popSelection").textContent=name(stats)+" · "+fmt(stats.people)+" 人"+" · "+short(stats.cells*unit)+" km²";
    const byDensity=$("popSort").value==="density";
    const value=r=>byDensity?density(r):r.people;
    const list=(parts?[...active.parts]:[...rows.values()]).sort((a,b)=>value(b)-value(a)||a.id-b.id);
    $("popLevel").textContent=parts?"省州 / 直辖":"国家";
    const host=$("popRows"),entries=document.createDocumentFragment(),max=value(list[0]||{people:0,cells:0})||1;
    for(const r of list){
      const b=document.createElement("button");
      b.type="button";b.dataset.id=r.id;
      b.setAttribute("aria-pressed",String(parts?highlight===r.id:scope===r.id));
      const percent=people?short(100*r.people/people):"0";
      const den=short(density(r));
      b.title=name(r)+" · "+fmt(r.people)+" 人"+" · "+percent+"% · "+short(r.cells*unit)+" km² · "+"城市化率"+" "+rate(r)+"%";
      for(const v of [name(r),fmt(r.people),r.cells?den:"—"]){
        const span=document.createElement("span");span.textContent=v;b.append(span);
      }
      const bar=document.createElement("i");bar.style.width=(100*value(r)/max)+"%";b.append(bar);
      b.onclick=()=>parts?pick(scope,highlight===r.id?-1:r.id):pick(scope===r.id?-1:r.id);
      entries.append(b);
    }
    if(!list.length)entries.append("该国家暂无陆地。");
    host.replaceChildren(entries);
  }
  function probe(i){
    if(settlements.active())return settlements.probe(i);
    if(!surface||!surface.field[i])return "";
    const {field,mass}=summary.mapped||surface;
    const rho=mass?field[i]*summary.people/(mass*kmStep()**2):0;
    const id=owners.grid?.[i],o=owners.byId.get(id);
    const prefix=o?(o.parent?owners.byId.get(o.parent).name+" · ":"")+o.name+" · ":"";
    return prefix+short(rho)+" "+"人/km²";
  }
  const rate=r=>r.people?Math.round(10000*r.urban/r.people)/100:0;
  function exportData(){
    if(tab==="population"&&summary)return summary;
    const {grid,items}=districts.populationData();
    return calculate(distribution(),grid,items,false);
  }
  function csv(){
    const data=exportData();
    if(data.error)return hint(data.error);
    const rows=[["国家编号","国家","省州编号","省州 / 直辖","人口","陆地面积_km²","人口密度_人每km²","城镇人口","乡村人口","城市化率_%"]];
    for(const r of data.leaf)rows.push([r.parent,r.id?data.rows.get(r.parent).name:"未分配",
      r.direct||!r.id?"":r.id,r.id?name(r):"",r.people,+(r.cells*kmStep()**2).toPrecision(10),+density(r).toPrecision(10),r.urban,r.rural,rate(r)]);
    send(rows,"Population.csv");
  }
  function cityCsv(){
    const data=exportData();
    if(data.error)return hint(data.error);
    const rows=[["国家编号","国家","省州 / 直辖","类别","地名","城镇人口","指定人口","x","y"]];
    for(const g of data.countries){
      for(const c of g.cities)rows.push([g.id,name(g),g.id?name(c.part):"",c.source.kind==="capital"?"首都":"城市",
        c.source.name,c.people,c.target??"",c.source.x,c.source.y]);
      if(g.other)rows.push([g.id,name(g),"","其他城镇","",g.other,"","",""]);
    }
    send(rows,"Cities.csv");
  }
  function send(rows,filename){
    const quote=v=>typeof v==="number"?v:'"'+String(v).replace(/^(?=\s*[=+@-])/,"'").replaceAll('"','""')+'"';
    const text=rows.map(row=>row.map(quote).join(",")).join("\r\n");
    download(new Blob(["\uFEFF",text],{type:"text/csv;charset=utf-8"}),filename);
  }
  function edit(){
    if(!plan||worker)return;
    const recount=total=>{
      const {grid,items}=districts.populationData();
      return M.tally(surface,grid,items,total).rows;
    };
    populationEditor.open(plan,summary.invalid??scope,recount,draft=>{
      undo=plan;
      P.save(draft);cfg.total=draft.total;sync();compute(false);queueSave();
    });
  }
  function example(){
    if(!plan||worker||$("popSampleCities").hidden)return;
    const names=[["西岬","松溪","双港"],["云京","鹭湾","石桥"],["海岬","青湾","镜湖"],
      ["白桦","栖风","岚山"],["青屿","东浦","潮山"],["南溟","临海","安平"]];
    const batch=[],{grid,root}=owners;
    // Pick three separated land cells in each sample country.
    for(let k=0;k<3;k++){
      const best=new Map();
      for(let i=0;i<grid.length;i++){
        if(!surface.field[i])continue;
        const id=root[grid[i]],x=i%w,y=Math.floor(i/w);
        let score=surface.field[i];
        for(const p of batch)score*=Math.min(1,((x-p.x)**2+(y-p.y)**2)/9000);
        if(score>(best.get(id)?.score||0))best.set(id,{id,x,y,score,name:names[id-1][k],kind:k?"city":"capital"});
      }
      batch.push(...best.values());
    }
    if(places.addDemoCities(batch)===true){undo=null;compute(true);edit();}
  }
  function init(){
    populationEditor.init();
    settlements.init(()=>scope,townsChanged,draw);
    $("popEdit").onclick=edit;
    $("popReset").title="恢复地理权重和界线显示。已设定国家或城市时保留总人口。";
    $("popSampleCities").onclick=example;
    $("popUndo").onclick=()=>{
      if(!undo)return;
      P.save(undo);cfg.total=undo.total;undo=null;sync();compute(false);queueSave();
    };
    $("popTotal").onchange=()=>{
      const v=$("popTotal").valueAsNumber;
      if(!P.valid(v))hint("总人口需为 0 至 1000 亿之间的整数。");
      else{
        const err=plan?.countries.length&&P.solve({...plan,total:v}).error;
        if(err)hint(err);else{cfg.total=v;undo=null;}
      }
      sync();compute(false);
    };
    $("popTotal").onkeydown=e=>{if(e.key==="Enter")e.target.blur();};
    $("popReset").onclick=()=>{
      const defaults=M.settings();
      if(plan?.countries.some(g=>g.target!=null||g.rate!=null||g.cities.some(c=>c.target!=null)))defaults.total=cfg.total;
      cfg=defaults;undo=null;sync();compute(true);queueSave();
    };
    $("popPreset").onchange=e=>{
      const values=presets[e.target.value];
      if(values)Object.keys(params).forEach((k,i)=>cfg[k]=values[i]);
      sync();compute(true);
    };
    for(const [k,id] of Object.entries(params)){
      $(id).oninput=()=>{$(id+"Val").value=$(id).value+"%";};
      $(id).onchange=()=>{cfg[k]=+$(id).value;sync();compute(true);};
    }
    $("popBorders").onchange=()=>{cfg.borders=$("popBorders").checked;draw();};
    $("popWorld").onclick=()=>pick(-1);
    $("popScope").onchange=e=>pick(+e.target.value);
    $("popSort").onchange=panel;
    $("popExample").onclick=()=>{
      if(!isSampleMap(label)||districts.has()||worker)return;
      switchPane("districts");$("daLayerExample").click();switchPane("population");
    };
    stage.addEventListener("pointerdown",e=>{
      start=pane==="population"&&!places.editingTowns()&&summary&&(owners.byId.size||settlements.active())&&e.button===0&&!e.target.closest("button,#legend")?[e.clientX,e.clientY,e.pointerId]:null;
    });
    stage.addEventListener("pointerup",e=>{
      if(!start||start[2]!==e.pointerId||!summary||tab!=="population")return;
      const [x,y]=start;start=null;
      if(Math.hypot(x-e.clientX,y-e.clientY)>4)return;
      const p=mouse(e);
      if(settlements.active())return settlements.pick(p);
      if(!p||!mask[p.i])return pick(-1);
      const id=owners.grid?.[p.i]||0,parent=owners.root[id]||0;
      if(scope===parent&&scope>0)pick(parent,id===highlight?-1:id);
      else pick(parent);
    });
  }
  function townsChanged(){undo=null;compute(true);}
  return {init,reset,clear,townsChanged,csv,cityCsv,cityCounts,probe,render:()=>compute(true),settings:()=>({...cfg})};
})();
