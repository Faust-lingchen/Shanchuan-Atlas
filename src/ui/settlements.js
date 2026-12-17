// The two preview overlays are deliberately outside the project and export layers.
const settlements=(()=>{
  const M=settlementModel;
  const colors=["#e5decf","#e7dfc4","#d6dbaa","#a6c88c","#6aaf87","#348d80","#176469","#10394e"];
  const palette=ramp(colors);
  const factors=["地形","水资源","人口基础","交通","海岸","气候生态"];
  const flags=["河口","河流交汇","窄水道","山口"];
  const roleName={capital:"首都",centre:"省会",city:"城市"};
  const items=()=>studio.places.items;
  const locked=()=>placeSheet.layer("settlement").locked;
  const active=()=>!!data;
  const repairing=()=>$("stMode").value==="repair";
  const waterNames=["","河道","湖泊","海域"];
  const bankNames=["","河岸留白","湖岸留白","海岸留白"];
  function exclusion(i){
    if(i<0||!data)return "";
    const type=data.bank[i],d=data.clearance[i];
    if(!d)return waterNames[type];
    return d<data.limits.city?bankNames[type]:"";
  }
  let data,preview,config=M.settings(),scope=-1,selected=-1,getScope,recount,redrawBase;
  const fmt=n=>n.toLocaleString("en-US");
  const mapIndex=o=>Math.floor(o.x)+Math.floor(o.y)*w;
  const region=i=>data.grid?.[i]||0;
  function nav(on,auto=false){
    $("popStats").hidden=on;$("settlements").hidden=!auto;
    $("stModes").hidden=!on;
    $("stAuto").setAttribute("aria-pressed",auto);
    $("stManual").setAttribute("aria-pressed",false);
    if(auto)$("stManual").textContent="手动添加";
    $("stDirectory").setAttribute("aria-pressed",false);
    $("stBack").setAttribute("aria-pressed",!on);$("stOpen").setAttribute("aria-pressed",on);
    paper.classList.toggle("siting",auto);
  }
  function manage(view,city=null){
    if(!model||worker||pane!=="population"||tab!=="population")return;
    if(preview)return ask("切换将丢弃未应用的选址预览。继续？",()=>{clearDraft();manage(view,city);});
    if(data){close();redrawBase();}
    picking=false;nav(true);
    places.openTowns(view,city);
    $("panelScroll").scrollTop=0;
  }
  function close(){
    if(places.editingTowns()){places.closeTowns();nav(false);placeSheet.refresh();}
    if(!data)return;
    nav(false);
    data=preview=null;selected=-1;
    $("stMap").hidden=$("stMarks").hidden=true;
    $("stMap").width=$("stMap").height=0;
    $("stMarks").replaceChildren();
    $("stEditCity").onclick=$("stLock").onclick=null;
  }
  function message(text,bad=false){
    $("stStatus").textContent=text;$("stStatus").dataset.alert=String(bad);
  }
  function sync(){
    $("stCount").value=config.count||"";
    $("stSystem").value=config.system;
    $("stDensity").value=config.density;$("stFocus").value=config.focus;
    $("stCap").checked=config.capitals;$("stRegional").checked=config.centres;
    $("stSeed").value=config.seed;
    labels();
  }
  function labels(){
    $("stDensityVal").value=config.density+"%";$("stFocusVal").value=config.focus+"%";
    $("stFocusRow").hidden=config.system==="even";
    $("stGeneration").hidden=repairing();
    $("stPreview").textContent=repairing()?"预览修正":"预览选址";
    $("stAddLabel").textContent=repairing()?"移动":"新增";
    $("stKeepLabel").textContent=repairing()?"受保护":"保留";
    $("stRemoveLabel").textContent=repairing()?"无合适位置":"移除";
    $("stRule").textContent=repairing()?"只在原政区内就近移动临水的自动城市。保留手工城市、锁定城市及指定人口的城市。虚线连接原位置和新位置。":$("stMode").value==="replace"?
      "只替换范围内未锁定的自动城市。手工城市和指定了人口的城市始终保留。":
      "目标总数包含已有城市。留空时按人口、面积和密集度估算。";
  }
  function reset(saved){
    close();config=M.settings(saved);sync();
    $("stHeat").checked=true;$("stMode").value="fill";$("stOptions").open=false;
  }
  function open(){
    if(!model||worker||tab!=="population"||data)return;
    if(places.editingTowns())close();
    const {grid,items:areas}=districts.populationData();
    const paths=routes.settings().items.map(o=>routeArt.track(o).samples);
    data=M.field(model,population.settings(),grid,areas,paths,model.rivers?.length?channelPixels():null);
    data.byId=new Map(areas.map(o=>[o.id,o]));
    scope=data.groups.has(getScope())?getScope():-1;
    const list=$("stScope");
    list.replaceChildren(new Option("全图","-1"));
    for(const g of data.groups.values())list.add(new Option(g.id?g.name:"未分配",g.id));
    list.value=scope;list.disabled=!areas.length;
    $("stMode").value="fill";
    $("stCap").disabled=!areas.length;$("stRegional").disabled=!areas.some(o=>o.parent);
    sync();nav(true,true);$("panelScroll").scrollTop=0;
    clearDraft();paint();
  }
  function paint(){
    if(!data)return;
    const el=$("stMap");
    el.hidden=!$("stHeat").checked;
    redrawBase();
    if(!el.hidden){
      el.width=w;el.height=h;
      const c=ctx(el),im=c.createImageData(w,h),buf=im.data,{score,root,grid}=data;
      for(let i=0,j=0;i<score.length;i++,j+=4){
        if(!mask[i])continue;
        const id=grid?.[i]||0,home=root[id],dim=scope!==-1&&scope!==home;
        const left=i%w&&mask[i-1]?grid?.[i-1]||0:id,above=i>=w&&mask[i-w]?grid?.[i-w]||0:id;
        let rgb=palette[Math.min(255,Math.round(score[i]*2.55))];
        if(!data.clearance[i])rgb=[44,118,158];
        else if(root[left]!==home||root[above]!==home)rgb=[61,67,69];
        else if(data.clearance[i]<data.limits.city)rgb=[183,216,228];
        else if(id!==left||id!==above)rgb=[141,147,129];
        for(let k=0;k<3;k++)buf[j+k]=dim?rgb[k]*.25+167:rgb[k];
        buf[j+3]=255;
      }
      c.putImageData(im,0,0);
      const strip=document.createElement("em");
      strip.style.background="linear-gradient(to right,"+colors.join(",")+")";
      $("legend").replaceChildren("城市适宜度"," 0 ",strip," 100");
    }
    marks();
  }
  function markerScale(){
    const scale=canvas.getBoundingClientRect().width/w||1;
    return Math.min(2.7*Math.max(w,h)/1250,Math.max(.64,Math.min(1.75,Math.max(w,h)/1250*scale))/scale);
  }
  function marks(){
    const host=$("stMarks"),u=markerScale();
    host.hidden=false;
    const svg=['<svg width="100%" height="100%" viewBox="0 0 '+w+' '+h+'" xmlns="http://www.w3.org/2000/svg">'];
    function stamp(p,kept){
      const role=p.siteRole||p.kind;
      const extent=role==="capital"?10.8:role==="centre"?6.8:5.2;
      const free=data.clearance[mapIndex(p)]/Math.sqrt(10)-Math.SQRT1_2;
      const size=kept?(free>1?Math.min(u,free/6.8):u):Math.min(u,Math.max(.001,free/extent));
      svg.push('<g transform="translate('+p.x+' '+p.y+') scale('+size+')" stroke="#fffdf1" stroke-width="1.55" stroke-linejoin="round">');
      if(kept)svg.push('<path d="M0 -6L6 0 0 6 -6 0Z" fill="#273745"/>');
      else if(role==="capital")svg.push('<path d="M0 -10 2.65 -3.25 9.6 -3 4.25 1.55 5.95 8.3 0 4.5 -5.95 8.3 -4.25 1.55 -9.6 -3 -2.65 -3.25Z" fill="#e9601e"/>');
      else if(role==="centre")svg.push('<circle r="6" fill="#8045a4"/><circle r="2" fill="white" stroke="none"/>');
      else svg.push('<circle r="4.4" fill="#156dc2"/>');
      if(kept&&(p.siteLocked||p.popTarget!=null||p.manual))svg.push('<circle r="1.6" fill="#fff" stroke="none"/>');
      svg.push('</g>');
    }
    if(preview?.moves)for(const [from,to] of preview.moves){
      const r=2.7*u,line="M"+from.x+" "+from.y+"L"+to.x+" "+to.y;
      svg.push('<g fill="none" stroke-linecap="round"><path d="'+line+'" stroke="white" stroke-width="'+3*u+'"/><path d="'+line+'" stroke="#9d4528" stroke-width="'+1.5*u+'" stroke-dasharray="'+2*u+' '+2*u+'"/><circle cx="'+from.x+'" cy="'+from.y+'" r="'+r+'" stroke="#9d4528" stroke-width="'+1.4*u+'" fill="#fff4db"/></g>');
    }
    for(const p of preview?.kept||items())if(M.city(p)&&mask[mapIndex(p)])stamp(p,true);
    if(preview)for(const p of preview.batch)stamp(p,false);
    if(selected>=0){
      const xy=' cx="'+(selected%w+.5)+'" cy="'+(Math.floor(selected/w)+.5)+'" r="'+u*13+'" fill="none"';
      svg.push('<circle'+xy+' stroke="#092f37" stroke-width="'+u*4+'"/><circle'+xy+' stroke="#fff" stroke-width="'+u*2+'"/>');
    }
    host.innerHTML=svg.join("")+"</svg>";
  }
  function probe(i){return exclusion(i)||"适宜度"+" "+data.score[i]+"/100";}
  function inspect(i,p=null){
    selected=i;
    const btn=$("stLock"),name=$("stName"),why=$("stReason"),list=$("stFactors");
    btn.hidden=true;btn.onclick=null;list.replaceChildren();
    const edit=$("stEditCity");
    edit.hidden=!p||!!preview||!items().includes(p);
    edit.onclick=edit.hidden?null:()=>manage("edit",p);
    const valid=i>=0&&mask[i],id=valid?region(i):0,part=data.byId.get(id),blocked=exclusion(i);
    const value=document.createElement("strong");
    value.textContent=valid?data.score[i]+"/100":"";
    name.replaceChildren(p?p.name:valid?part?.name||"未分配":blocked||"选址评分",value);
    const chain=[];
    if(valid){
      if(part?.parent)chain.push(data.byId.get(part.parent)?.name);
      if(p)chain.push(part?.name||"未分配",roleName[p.siteRole||p.kind]);
      if(blocked)chain.push(blocked,"不参与自动选址");
      else if(p&&data.clearance[i]<M.setback(Math.max(w,h),p.siteRole||p.kind,p))chain.push("标记距水面过近");
      else if(!data.score[i])chain.push("已排除极端地形或气候");
      else for(let b=0;b<4;b++)if(data.bonus[i]&(1<<b))chain.push(flags[b]+" +"+M.extra(1<<b));
      if(!chain.length)chain.push("海拔"+" "+Math.round(model.meters[i])+" m");
    }else chain.push(blocked?"不参与自动选址":"各项满分与选址权重相同。");
    why.textContent=chain.filter(Boolean).join(" · ");
    if(!blocked)factors.forEach((title,k)=>{
      const row=document.createElement("div"),v=document.createElement("b"),max=M.weights[k];
      const r=valid?data.factors[k][i]/255:1;
      row.style.setProperty("--value",100*r+"%");
      v.textContent=valid?(r*max).toFixed(1)+" / "+max:max+"%";row.append(title,v);list.append(row);
    });
    if(p?.siteRole&&items().includes(p)){
      btn.hidden=false;
      btn.disabled=locked()||p.popTarget!=null||!!p.manual;
      btn.textContent=p.popTarget!=null||p.manual?"已保护手动设定":p.siteLocked?"解除位置锁定":"锁定位置";
      btn.onclick=()=>{
        if(!places.pinSite(p,!p.siteLocked))return;
        clearDraft();inspect(i,p);marks();
      };
    }
  }
  function pick(q){
    if(!q)return;
    const hit=Math.max(11*markerScale(),13*w/Math.max(1,canvas.getBoundingClientRect().width));
    let near=null,dist=hit;
    for(const p of [...(preview?.kept||items()),...(preview?.batch||[])]){
      if(!M.city(p)||!mask[mapIndex(p)])continue;
      const r=Math.hypot(p.x-q.x,p.y-q.y);
      if(r<dist){near=p;dist=r;}
    }
    inspect(near?mapIndex(near):q.i,near);marks();
  }
  function clearDraft(){
    preview=null;
    $("stPreview").hidden=false;$("stResult").hidden=true;
    $("stUndo").hidden=!places.canUndoSites();
    const note=locked()?"请先在地名面板解锁城市与首都图层。":!data.eligible?"没有适合选址的陆地。":data.error||"";
    $("stPreview").disabled=!!note;
    message(note,!!note);inspect(-1);marks();
  }
  function read(){
    const count=$("stCount");
    config=M.settings({count:count.valueAsNumber,system:$("stSystem").value,
      density:+$("stDensity").value,focus:+$("stFocus").value,capitals:$("stCap").checked,
      centres:$("stRegional").checked,seed:$("stSeed").value.trim()});
    labels();
    if(preview)clearDraft();
    else if(data&&!$("stPreview").disabled)message("");
  }
  function propose(){
    if(!data||worker||locked())return;
    if(!repairing()&&!$("stCount").reportValidity())return;
    read();
    const options={...config,seed:config.seed||$("seed").value};
    const draft=repairing()?M.repair(data,items(),scope):M.generate(data,items(),options,scope,$("stMode").value==="replace");
    const {batch,kept,removed,existing,target,missing}=draft;
    if(!batch.length){
      if(draft.moves){
        message((missing?"原政区附近没有足够的安全陆地。":"没有需要修正的自动城市。")+
          (draft.protectedCount?" "+"受保护"+" "+draft.protectedCount:""),!!missing);
        return;
      }
      const reason=existing>=target?"保留的城市已达到目标总数。":kept.length>=1500?"地名数量已达上限。":"范围内没有同时满足水岸留白和城市间距的候选点。";
      message(reason,true);return;
    }
    const names=new Set(kept.map(o=>o.name)),counts={city:0,centre:0,capital:0};
    if(!draft.moves)for(const p of batch){
      const role=p.siteRole;
      do{p.name=roleName[role]+" "+String(++counts[role]).padStart(2,"0");}while(names.has(p.name));
      names.add(p.name);
      Object.assign(p,M.symbols[role]);
      if(role==="city"&&batch.length+existing>80)p.min=1.5;
    }
    // A new attraction kernel can shift automatic country totals. Validate
    // fixed populations against exactly the draft that will be committed.
    const {grid,items:areas}=districts.populationData(),cfg=population.settings();
    const points=draft.moves?items().map(o=>draft.moves.get(o)||o):kept.concat(batch),s=populationModel.surface(model,points,cfg);
    const base=populationModel.tally(s,grid,areas,cfg.total);
    const solved=populationPlan.solve(populationPlan.prepare(base,s,areas,grid,points,w));
    preview=draft;
    $("stPreview").hidden=true;$("stResult").hidden=false;$("stUndo").hidden=true;
    $("stAdded").textContent=fmt(batch.length);
    if(draft.moves){
      $("stKept").textContent=fmt(draft.protectedCount);$("stRemoved").textContent=fmt(missing);
      $("stApply").disabled=!!solved.error;
      message(solved.error||(missing?"无合适位置的城市会保留原位。":"仅调整坐标，名称和政区保持不变。"),!!solved.error||!!missing);
      inspect(mapIndex(batch[0]),batch[0]);marks();return;
    }
    $("stKept").textContent=fmt(existing);
    $("stRemoved").textContent=fmt(removed.length);
    $("stApply").disabled=!!solved.error;
    const note=Object.keys(roleName).map(role=>roleName[role]+" "+batch.filter(p=>p.siteRole===role).length).join(" · ");
    message(solved.error||note+(missing?" · "+"未达目标，缺少"+" "+missing:""),!!solved.error||!!missing);
    inspect(batch[0].index,batch[0]);marks();
  }
  function apply(){
    if(!data||!preview||worker||$("stApply").disabled)return;
    const {kept,batch}=preview;
    if(!places.commitSites(kept,batch,preview.moves))return message("未应用，请检查图层锁定和地名上限。",true);
    clearDraft();recount();
    const assigned=districts.populationData().items.some(g=>g.urbanRate!=null);
    message("已应用，可在「城市名录」中编辑。"+" "+(!data.byId.size?"添加政区后可设定各国城市化率。":assigned?"按已有城市化率分配人口。":"尚未设定城市化率，可在「人口分布」中填写。"));
  }
  function init(get,rebuild,draw){
    getScope=get;recount=rebuild;redrawBase=draw;
    $("stOpen").onclick=()=>{if(!places.editingTowns())open();};
    $("stAuto").onclick=open;
    $("stManual").onclick=()=>{if($("stManual").getAttribute("aria-pressed")!=="true")manage("edit");};
    $("stDirectory").onclick=()=>manage("index");
    $("stBack").onclick=()=>{if(data||places.editingTowns()){close();draw();$("panelScroll").scrollTop=0;}};
    $("stPreview").onclick=propose;$("stCancel").onclick=clearDraft;$("stApply").onclick=apply;
    $("stUndo").onclick=()=>{
      if(!data||!places.canUndoSites())return;
      places.undoSites();clearDraft();recount();message("已撤销上次选址。");
    };
    $("stReset").onclick=()=>{
      config=M.settings();$("stMode").value="fill";sync();clearDraft();queueSave();
    };
    $("stScope").onchange=()=>{scope=+$("stScope").value;clearDraft();paint();};
    $("stHeat").onchange=paint;
    for(const id of ["stMode","stSystem","stCount","stDensity","stFocus","stCap","stRegional","stSeed"]){
      $(id).oninput=$(id).onchange=read;
    }
    $("stRoll").onclick=()=>{
      $("stSeed").value=crypto.getRandomValues(new Uint32Array(1))[0];read();queueSave();
      if(!$("stPreview").disabled)propose();
    };
    document.addEventListener("keydown",e=>{
      if(!data||document.querySelector("dialog[open]")||e.target.matches("input,select,textarea"))return;
      if(e.key==="Escape"&&preview)clearDraft();
      if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="z"&&!e.shiftKey){
        e.preventDefault();
        if(preview)clearDraft();else $("stUndo").click();
      }
    });
  }
  return {init,open,manage,close,active,probe,pick,reset,rescale:()=>{if(data)marks();},redraw:paint,settings:()=>({...config})};
})();
