// A linked state retains the original grids. Applying twice never compounds a correction.
const climateUI=(()=>{
  const toggle=$("climateLink"),strength=$("climateStrength"),detail=$("climateDetail");
  const fields=["rain","temp","eco"],modes=["base","linked","change"];
  const palette={
    temp:["#4b4486","#4382ba","#82c2dc","#ebedc7","#f2c16e","#d96139","#8f2735"],
    rain:rainColors,
    wet:["#94421c","#da8e39","#f3d693","#f7f4df","#8cd6cf","#3098aa","#184374"],
    heat:["#264387","#639fcd","#b7dce2","#fbf8e9","#f7c583","#df734b","#952d40"]
  };
  const colors=Object.fromEntries(Object.entries(palette).map(([k,v])=>[k,ramp(v)]));
  const grids=m=>({rainfall:m.rainfall,temperature:m.temperature,biome:m.biome,habitat:m.habitat,ecoSpec:m.ecoSpec});
  const seasonName=v=>v>0?"七月":v<0?"一月":"年平均";
  const signed=n=>(n>0?"+":"")+n;
  let field="rain",mode="change",pending=null,summarySource=null,summary="";
  function config(climate=model.climate){
    const flow=circulation.settings();
    return {...latitudeBounds(climate),current:climate.current,season:flow.season==="map"?climate.season:+flow.season,
      turn:flow.turn,terrain:flow.terrain,monsoon:+$("monsoon").value,strength:+strength.value};
  }
  function ecoClimateFor(m,spec=m.link?.spec){
    const c=m.climate;
    return spec?{...c,season:c.season+(spec.season-c.season)*spec.strength/100}:c;
  }
  function statistics(){
    if(summarySource===model.biome)return summary;
    summarySource=model.biome;
    const ref=model.link.base;
    let n=0,more=0,less=0,changed=0;
    for(let i=0;i<w*h;i++)if(model.mask[i]){
      n++;more+=model.rainfall[i]>ref.rainfall[i];less+=model.rainfall[i]<ref.rainfall[i];
      changed+=model.biome[i]!==ref.biome[i];
    }
    const pct=x=>(100*x/Math.max(1,n)).toFixed(1)+"%";
    summary=[more,less,changed].map(pct);
    return summary;
  }
  function update(){
    const link=model?.link;
    toggle.disabled=!model||!!worker;
    toggle.checked=!!link||!!pending;
    detail.hidden=!link;
    $("climateIntro").hidden=!!link;
    strength.previousElementSibling.textContent=strength.value+"%";
    if(!link){summarySource=null;return;}
    for(const b of detail.querySelectorAll("[data-climate]"))b.setAttribute("aria-pressed",String(b.dataset.climate===field));
    for(const b of detail.querySelectorAll("[data-compare]"))b.setAttribute("aria-pressed",String(b.dataset.compare===mode));
    const stale=link.stale||Object.entries(config()).some(([k,v])=>link.spec[k]!==v);
    const label=seasonName(link.spec.season)+" · "+link.spec.strength+"%";
    $("climateState").textContent=label+(stale?"　参数或地形已改，请更新":"　已应用");
    $("climateState").classList.toggle("stale",!!stale);
    $("climateRefresh").disabled=!!worker;
    $("climateRefresh").textContent=stale?"应用新参数":"更新联动";
    const stats=statistics();
    detail.querySelectorAll(".climateStats b").forEach((b,i)=>b.textContent=stats[i]);
  }
  function request(){
    if(!model||worker||stroke||drawing){update();return;}
    probe(null);
    const spec=config(),base=model.link?.base||grids(model);
    pending={spec,base};
    const data={w,h,meters:model.meters,mask:model.mask,rivers:model.rivers,
      temperature:base.temperature,rainfall:base.rainfall,climate:model.climate,
      ecoClimate:ecoClimateFor(model,spec),ecology:model.ecoSpec,spec};
    run("climate",data);
  }
  function resetPending(){pending=null;update();}
  function commit(next,link){
    let previous={...grids(model),link:model.link};
    Object.assign(model,grids(next),{link});
    putEcoSpec(model.ecoSpec);
    record(()=>{
      const current={...grids(model),link:model.link};
      Object.assign(model,previous);previous=current;
      if(model.link)strength.value=model.link.spec.strength;
      putEcoSpec(model.ecoSpec);
    },w*h*7,"climate");
    refresh();
  }
  function refresh(){
    update();
    show(model.link?"climate":field==="eco"?"biome":"rain");
    historyButtons();updateRunButtons();queueSave();
  }
  function finish(result){
    if(!pending)return;
    const link=pending;pending=null;
    commit(result,link);
    hint("气候和生态已更新，地形与河网保持原样。",2300);
  }
  function load(options){
    field=fields.includes(options?.field)?options.field:"rain";
    mode=modes.includes(options?.mode)?options.mode:"change";
    strength.value=numIn(options?.strength,10,100,100);
    summarySource=null;
    probe(null);update();
  }
  function options(){return {field,mode,strength:+strength.value};}
  const tempRange=()=>model.link.spec.season===model.climate.season?5:15;
  function paintComparison(c,view=mode,kind=field){
    const ref=model.link?.base,src=view==="base"?ref:model,delta=view==="change",unit=delta?127.5/tempRange():0;
    const b=ctx(c),img=b.createImageData(w,h),d=img.data;
    const gradient=colors[delta?(kind==="rain"?"wet":"heat"):kind];
    for(let i=0,p=0;i<w*h;i++,p+=4){
      let col;
      if(!model.mask[i])col=[43,79,99];
      else if(kind==="eco"){
        col=delta&&model.biome[i]===ref.biome[i]?[210,218,209]:bios[src.biome[i]];
      }else{
        const v=kind==="rain"?(delta?127.5+12.75*(src.rainfall[i]-ref.rainfall[i]):rainIndex[src.rainfall[i]])
          :(delta?127.5+unit*(src.temperature[i]-ref.temperature[i]):(src.temperature[i]+30)*255/65);
        col=gradient[clamp(Math.round(v),0,255)];
      }
      const light=model.mask[i]?(model.shade[i]-128)*(delta ? .16:.25):0;
      d[p]=col[0]+light;d[p+1]=col[1]+light;d[p+2]=col[2]+light;d[p+3]=255;
    }
    b.putImageData(img,0,0);
  }
  function legend(){
    const delta=mode==="change",name=delta?"变化":mode==="base"?"原始":"联动";
    if(field==="eco")return delta?'<span><u style="background:#d2dad1"></u>不变</span> 彩色为新类型':name+"生态 · 主导类型";
    if(field==="rain"&&!delta)return rainLegend("降水"+name);
    const stops=palette[delta?(field==="rain"?"wet":"heat"):field];
    const [left,right]=field==="temp"?(delta?["−"+tempRange(),"＋"+tempRange()+" °C"]:["−30","35 °C"]):(delta?["减湿","增湿"]:["干","湿"]);
    return (field==="temp"?"气温":"降水")+name+"　"+left+'<em style="background:linear-gradient(to right,'+stops.join(",")+')"></em>'+right;
  }
  function probe(p){
    const out=$("climatePoint");
    if(!out.firstChild)out.append(document.createTextNode(""));
    if(!p||!model?.link||!model.mask[p.i]){out.firstChild.nodeValue="指向陆地查看原值与联动值";return;}
    const i=p.i,ref=model.link.base;
    const temp=ref.temperature[i]+" → "+model.temperature[i]+" °C";
    const rain=ref.rainfall[i]+" → "+model.rainfall[i]+rainSource(i);
    const text="气温 "+temp+"　降水 "+rain+"\n"+bioNames[ref.biome[i]]+" → "+bioNames[model.biome[i]];
    out.firstChild.nodeValue=text;
  }
  function readout(i){
    const ref=model.link.base;
    if(field==="eco")return bioNames[ref.biome[i]]+" → "+bioNames[model.biome[i]];
    const k=field==="temp"?"temperature":"rainfall",unit=field==="temp"?" °C":"";
    return ref[k][i]+" → "+model[k][i]+unit+" ("+signed(model[k][i]-ref[k][i])+")"+(field==="rain"?rainSource(i):"");
  }
  toggle.onchange=()=>{
    if(toggle.checked)request();
    else if(model?.link&&!worker){commit(model.link.base,null);hint("已恢复联动前的气候与生态。",2000);}
  };
  $("climateRefresh").onclick=request;
  // Two aligned reference maps and a full-width change map. No flow glyphs obscure the comparison.
  function plateSize(){
    const large=Math.round(Math.min(1570,1504*h/w)),small=Math.round(large*740/1504);
    return {W:1600,H:small+large+350,large,small};
  }
  function plateRenderer(hd){
    const {W,H,large,small}=plateSize(),inner=1504,half=740,ratio=h/w;
    const spec=model.link.spec,title={rain:"降水",temp:"气温",eco:"生态"}[field];
    const ink="#193841",muted="#546c70",accent="#117970";
    const tiles=new Map();
    const rivers=$("streams").checked?(hd?pngRivers(riverColor()):g=>g.drawImage(lines,0,0)):null;
    const draw=(b,offset,rows)=>{
      const section=offset/b.getTransform().d,end=(offset+rows)/b.getTransform().d;
      const text=(s,x,y,size,color=ink,bold=false,align="left")=>{
        b.font=(bold?"bold ":"")+size+'px "Times New Roman", SimSun, serif';b.textAlign=align;
        b.fillStyle=color;b.fillText(s,x,y);
      };
      const box=(x,y,width,height,color)=>{b.fillStyle=color;b.fillRect(x,y,width,height);};
      const legend=(x,y,delta)=>{
        if(field==="eco")return;
        const temp=field==="temp",key=delta?(temp?"heat":"wet"):field;
        const g=b.createLinearGradient(x+90,0,x+354,0),stops=palette[key];
        stops.forEach((v,i)=>g.addColorStop(i/(stops.length-1),v));
        box(x+90,y-12,264,12,g);
        if(!delta&&!temp){
          rainKnots.forEach((v,i)=>text(String(v)+(i===rainKnots.length-1?"+":""),
            x+90+i*264/(rainKnots.length-1),y-16,16,ink,false,"center"));
          return;
        }
        const range=delta?(temp?["−"+tempRange(),"+"+tempRange()+" °C"]:["−10","+10"]):["−30","35 °C"];
        text(range[0],x+76,y+1,19,ink,false,"right");
        text(range[1],x+367,y+1,19);
        if(delta)text("0",x+222,y-16,16,muted,false,"center");
      };
      function map(which,x,y,width,height){
        if(y>=end||y+height<=section)return;
        if(!tiles.has(which)){
          const tile=document.createElement("canvas");tile.width=w;tile.height=h;
          paintComparison(tile,which);tiles.set(which,tile);
        }
        const tile=tiles.get(which);
        const span=Math.min(width,height/ratio),left=x+(width-span)/2;
        box(x,y,width,height,"#e1e8e4");
        b.drawImage(tile,left,y,span,height);
        if(rivers){b.save();b.translate(left,y);b.scale(span/w,height/h);rivers(b);b.restore();}
      }
      box(0,0,W,H,"#f8f8f3");box(48,33,6,53,accent);
      text("双图对照　/　"+title+"与环流",72,66,40,ink,true);
      text(seasonName(spec.season)+"　·　联动强度 "+spec.strength+"%　·　风向偏转 "+signed(spec.turn)+"°　·　地形影响 "+spec.terrain+"%",1552,62,23,muted,false,"right");
      box(48,108,inner,1,"#b4c6c3");
      text("01　原始"+title,48,148,25,ink,true);
      text("02　联动后"+title,812,148,25,ink,true);
      if(field!=="eco")legend(1102,148,false);
      map("base",48,168,half,small);map("linked",812,168,half,small);
      const y=small+168;
      text("03　"+title+"变化",48,y+50,26,ink,true);
      text(field==="eco"?"灰色代表主导类型未变，彩色代表变化后的类型":field==="rain"?"棕色减湿，蓝色增湿　·　相对降水指数差值":"蓝色降温，红色升温　·　联动值减原值",274,y+49,21,muted);
      if(field!=="eco")legend(1102,y+50,true);
      map("change",48,y+72,inner,large);
      const bottom=y+72+large;
      if(field==="eco"){
        for(let i=1;i<=12;i++){
          const x=48+(i-1)*125;box(x,bottom+17,15,15,bioColors[i]);
          text(bioNames[i],x+21,bottom+31,17);
        }
      }else{
        const [a,d,e]=statistics();
        text("陆地格点占比　　降水增加 "+a+"　　 降水减少 "+d+"　　 主导生态类型改变 "+e,48,bottom+34,21,accent,true);
      }
      box(48,bottom+54,inner,1,"#b4c6c3");
      text("山川图志　/　SHANCHUAN ATLAS　4.3",48,bottom+87,19,ink,true);
      text("同一地形与河网　·　制图模拟",1552,bottom+87,19,muted,false,"right");
    };
    return {draw,name:"climate-"+field+"-comparison"};
  }

  detail.addEventListener("click",e=>{
    const btn=e.target.closest("[data-compare],[data-climate]");
    if(!btn||!model?.link||worker)return;
    field=btn.dataset.climate||field;mode=btn.dataset.compare||mode;
    show("climate");update();queueSave();
  });
  for(const id of ["flowTurn","flowSeason","flowRelief","monsoon","climateStrength"])
    $(id).addEventListener("input",update);
  $("flowReset").addEventListener("click",update);
  stage.addEventListener("pointerleave",()=>probe(null));
  const temperatureKey=()=>'气温　−30 <em style="background:linear-gradient(to right,'+palette.temp.join(",")+')"></em> 35 °C';
  return {config,plateRenderer,plateSize,temperatureKey,paintTemperature:c=>paintComparison(c,"linked","temp"),update,request,finish,resetPending,refresh,options,load,paintComparison,legend,probe,readout,ecoClimateFor};
})();

