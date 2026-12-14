// All dimensions refer to the unprojected, user-calibrated drawing plane.
let surveyMode="measure",basinBase=null;
function kmStep(){return numIn($("mapKm").value,1,100000,6000)/w;}
function scaleSize(px){
  const ideal=px*kmStep(),power=10**Math.floor(Math.log10(ideal));
  const km=power*(ideal/power>=5?5:ideal/power>=2?2:1);
  return {span:km/kmStep(),label:km<1?Math.round(km*1000)+" m":km+" km"};
}
function scaleMarkup(W,H){
  if(!$("barOn").checked)return "";
  const u=Math.min(W/1100,H/400),a=scaleSize(134*u*w/W),len=a.span*W/w/u;
  return '<g id="km-scale" transform="translate('+16*u+' '+(H-55*u)+') scale('+u+')" font-size="13" font-family="Times New Roman,serif" fill="#173b41">'+
    '<rect width="'+(len+28)+'" height="43" rx="4" fill="#fffef3" opacity=".9"/><text x="12" y="17">0</text><text text-anchor="end" x="'+(len+14)+'" y="17">'+a.label+'</text>'+
    '<rect x="13" y="24" width="'+len+'" height="6" fill="white" stroke="#173b41"/><path d="M13 24h'+len/4+'v6H13Z M'+(13+len/2)+' 24h'+len/4+'v6h-'+len/4+'Z"/></g>';
}
function scaleIndicator(k=canvas.getBoundingClientRect().width/w){
  if(!w||!k)return;
  const a=scaleSize(136/k),len=Math.round(k*a.span);
  $("scaleBar").hidden=!$("barOn").checked||!model;
  $("scaleBar").innerHTML='<span style="width:'+len+'px">'+a.label+'</span>';
  $("kmPixel").textContent=kmStep().toFixed(3)+" km / px";
  if(model&&special()&&!stroke)redrawDraft();
}
function printScale(c,W,H){
  if(!$("barOn").checked)return;
  const u=Math.min(W/1100,H/400),a=scaleSize(134*u*w/W),len=a.span*W/w/u;
  c.save();c.translate(16*u,H-55*u);c.scale(u,u);
  c.fillStyle="#fffef3ed";c.fillRect(0,0,len+28,43);c.fillStyle="#173b41";c.strokeStyle="#173b41";
  c.font='13px "Times New Roman"';c.textAlign="left";c.fillText("0",12,17);c.textAlign="right";c.fillText(a.label,len+14,17);
  c.strokeRect(13,24,len,6);c.fillRect(13,24,len/4,6);c.fillRect(13+len/2,24,len/4,6);c.restore();
}
function initSurvey(){
  $("mapKm").onchange=$("barOn").onchange=()=>{
    $("mapKm").value=numIn($("mapKm").value,1,100000,6000);
    scaleIndicator();renderProfile();updateBasinInfo();queueSave();
  };
  $("trace").onclick=()=>{surveyMode="measure";if(tab==="basin")show("relief");redrawDraft();surveyButtons();};
  $("shorten").onclick=()=>{profile.pop();renderProfile();redrawDraft();queueSave();};
  $("emptyTrace").onclick=()=>{profile=[];renderProfile();redrawDraft();queueSave();};
  $("profileCSV").onclick=()=>csvFile("profile.csv","距离_km,x_px,y_px,海拔_m",samples().map(([d,z,x,y])=>[d.toFixed(5),x,y,z.toFixed(3)]));
  $("chartExport").onclick=()=>download(new Blob([profileChart(samples())],{type:"image/svg+xml"}),"profile.svg");
  $("catchments").onclick=computeBasins;
  $("backView").onclick=$("trace").onclick;
  $("areaCut").oninput=$("showDivides").onchange=()=>{basinBase=null;surveyButtons();if(tab==="basin")paintBasins();};
  $("catchPNG").onclick=exportBasin;
  $("catchCSV").onclick=()=>csvFile("basins.csv","出口编号,像素数,面积_km2",basin.entries.map(([id,n])=>[id,n,(n*kmStep()**2).toFixed(4)]));
}
function surveyButtons(){
  $("areaCut").previousElementSibling.textContent=areaLimit()+" px²";
  $("catchPNG").disabled=$("catchCSV").disabled=!basin;
  $("trace").classList.toggle("selected",surveyMode==="measure"&&tab!=="basin");
}
function surveyPoint(p){
  if(tab==="basin"&&basin){chosen=basin.ids[p.i];paintBasins();return;}
  if(profile.length>=250)return hint("已达 250 个测量点，请清空或撤回部分点。");
  if(profile.at(-1)?.[0]===p.x&&profile.at(-1)?.[1]===p.y)return;
  profile.push([p.x,p.y]);renderProfile();redrawDraft();queueSave();
}
function csvFile(name,header,rows){
  const text=[header,...rows.map(row=>row.join(","))].join("\r\n");
  download(new Blob(["\ufeff"+text],{type:"text/csv;charset=utf-8"}),name);
}
function samples(){
  if(!model||profile.length<2)return [];
  const out=[],q=kmStep(),step=Math.max(1,pathLength(profile)/16000);
  let offset=0;
  for(let i=1;i<profile.length;i++){
    const [x,y]=profile[i-1],[u,v]=profile[i],dist=Math.hypot(u-x,v-y),n=Math.max(1,Math.ceil(dist/step));
    for(let j=i===1?0:1;j<=n;j++){
      const X=Math.round(x+(u-x)*j/n), Y=Math.round(y+(v-y)*j/n);
      out.push([(offset+dist*j/n)*q, model.meters[Y*w+X],X,Y]);
    }
    offset+=dist;
  }
  return out;
}
function profileChart(data){
  const end=data.at(-1)[0]||1,peak=data.reduce((a,b)=>Math.max(a,b[1]),0);
  const max=Math.max(100,Math.ceil(peak/100)*100),X=t=>80+680*t/end,Y=z=>288-226*z/max;
  let s='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 346" width="800" height="346" font-family="Times New Roman,SimSun,serif" font-size="23" fill="#16423e"><rect width="800" height="346" rx="12" fill="#f1f4ed"/><text x="24" y="34">海拔 / m</text>';
  for(let j=0;j<=2;j++)s+='<text text-anchor="end" x="71" y="'+(Y(j*max/2)+7)+'">'+j*max/2+'</text><path d="M80 '+Y(j*max/2)+'h680" stroke="#b9cbc3" stroke-width="1.6"/>';
  let path="";
  for(const [d,z] of data)path+=(path?"L":"M")+X(d).toFixed(2)+" "+Y(z).toFixed(2);
  s+='<path d="'+path+'V288H80Z" fill="#94b69b"/><path d="'+path+'" fill="none" stroke="#156358" stroke-width="3" stroke-linejoin="round"/>';
  for(let j=1;j<data.length;j++)if(!data[j][1])s+='<path d="M'+X(data[j-1][0])+' 288H'+X(data[j][0])+'" stroke="#357da8" stroke-width="6"/>';
  return s+'<text x="80" y="326">0</text><text x="760" y="326" text-anchor="end">'+end.toFixed(2)+' km</text></svg>';
}
function renderProfile(){
  const data=samples(),empty=!data.length;
  $("chartExport").disabled=$("profileCSV").disabled=empty;
  $("profileGraph").innerHTML=empty?"":profileChart(data);
  const stats=data.reduce((a,b)=>[Math.min(a[0],b[1]),Math.max(a[1],b[1])],[Infinity,0]);
  $("traceInfo").textContent=empty?profile.length?"再点击下一点生成剖面。":"逐点点击地图，测量折线距离。水域按 0 米绘制。":
   profile.length+" 点　·　"+data.at(-1)[0].toFixed(2)+" km　·　"+stats.map(v=>Math.round(v)).join("–")+" m";
}
function invalidateBasins(){
  siteWorker?.terminate();siteWorker=null;basin=basinBase=null;chosen=0;
  $("catchments").disabled=false;$("catchments").textContent="计算并查看流域";
  $("waterInfo").textContent="根据高程和河网估算。点击分区查看面积，未入河的沿海小汇水区单独统计。";
  surveyButtons();
}
function installBasins(ids){
  const counts=new Map();
  for(const id of ids)if(id)counts.set(id,(counts.get(id)||0)+1);
  basin={ids,counts,entries:[...counts].sort((a,b)=>b[1]-a[1])};
  $("catchments").disabled=false;$("catchments").textContent="查看流域图";
  surveyButtons();
}
function computeBasins(){
  if(!model||worker||siteWorker)return;
  if(basin){surveyMode="basin";show("basin");return;}
  const url=URL.createObjectURL(new Blob([$("engine").textContent],{type:"text/javascript"}));
  const task=siteWorker=new Worker(url);URL.revokeObjectURL(url);
  $("catchments").disabled=true;$("catchments").textContent="正在追踪汇水路径…";
  task.onmessage=({data})=>{
    if(task!==siteWorker)return;
    task.terminate();siteWorker=null;
    if(data.error){invalidateBasins();return hint(data.error);}
    installBasins(data.basin);
    if(pane==="survey"){surveyMode="basin";show("basin");}
  };
  task.onerror=()=>{invalidateBasins();hint("流域计算未完成，请重试。");};
  task.postMessage({job:"divide",w,h,mask,meters:model.meters,rivers:model.rivers});
}
const areaLimit=()=>Math.round(w*h*(+$("areaCut").value/100)**2*.012);
function updateBasinInfo(){
  if(!basin)return;
  const r=model.rivers.find(t=>t.id===chosen),list=basin.entries.filter(([id,n])=>n>=areaLimit());
  $("waterInfo").textContent=chosen?(r?channelName(r):"沿岸汇水区 "+(-chosen))+"　·　"+(basin.counts.get(chosen)*kmStep()**2).toFixed(2)+" km²。再点水域取消。":
    "显示 "+list.length+" 个汇水区。点选陆地查看出口和面积。小于阈值的区域以浅灰色显示。";
}
function paintBasins(){
  if(!basin)return;
  document.querySelectorAll("[data-tab]").forEach(b=>b.classList.remove("active"));
  const c=ctx(canvas),ids=basin.ids;
  if(!basinBase){
    const im=c.createImageData(w,h),a=im.data,colors=new Map(),limit=areaLimit(),edges=$("showDivides").checked;
    for(const [id,n] of basin.entries){
      const t=id*2.4;
      colors.set(id,n<limit?[222,226,213]:[185+49*Math.cos(t),184+39*Math.cos(t+2),161+56*Math.cos(t+4)]);
    }
    for(let i=0;i<ids.length;i++){
      const id=ids[i],z=colors.get(id)||[151,198,218];
      const edge=edges&&id&&basin.counts.get(id)>=limit&&((i%w&&ids[i-1]&&ids[i-1]!==id)||(ids[i-w]&&ids[i-w]!==id));
      const k=edge?.46:id?1+(model.shade[i]-128)*.0017:1;
      for(let j=0;j<3;j++)a[4*i+j]=z[j]*k;
      a[4*i+3]=255;
    }
    basinBase=im;
  }
  if(chosen){
    const im=new ImageData(new Uint8ClampedArray(basinBase.data),w,h);
    for(let i=0;i<ids.length;i++)if(ids[i]&&ids[i]!==chosen)for(let j=0;j<3;j++)im.data[i*4+j]=168+.31*im.data[i*4+j];
    c.putImageData(im,0,0);
  }else c.putImageData(basinBase,0,0);
  $("legend").textContent="流域分区"+($("showDivides").checked?"　·　深线为分水岭":"");
  drawLines();redrawDraft();surveyButtons();updateBasinInfo();
}
function exportBasin(){
  if(!basin)return;
  show("basin");
  const out=document.createElement("canvas");out.width=w;out.height=h;
  const c=ctx(out);c.drawImage(canvas,0,0);if(!lines.hidden)c.drawImage(lines,0,0);
  printScale(c,w,h);out.toBlob(b=>download(b,"basin.png"));
}