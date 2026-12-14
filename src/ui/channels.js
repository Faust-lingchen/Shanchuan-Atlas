const currentChannel=()=>model?.rivers.find(r=>r.id===activeId);
const channelName=r=>r?.name || (r?.delta?"分汊 ":r?.sink==="tributary"?"支流 ":"河流 ")+(r?.id??"");
const pathLength=path=>path.reduce((n,[x,y],i)=>i?n+Math.hypot(x-path[i-1][0],y-path[i-1][1]):0,0);
const riverNotes={
 node:"点河道选中，再拖动圆点改线。重合的汇流节点会一起移动。",
 add:"点击河道上的位置插入新节点。",cut:"点选内部节点删除，保留源头、汇流点和河口。",
 draw:"从源头向下游逐点点击，末端可落在水域。点完成绘制或按回车。",
 branch:"先选择干流，再从支流源头开始逐点点击。末点需靠近母河，完成时将吸附至河道。",
 pan:"拖动平移，点选工具继续。"
};
function selectWater(k){
  if(k!==waterTool)branch=[];
  waterTool=k;stage.style.cursor=k==="pan"?"grab":"crosshair";
  $("riverNote").textContent=riverNotes[k];
  for(const b of document.querySelectorAll("[data-river]"))b.classList.toggle("selected",b.dataset.river===k);
  redrawDraft();
}
function initChannels(){
  for(const b of document.querySelectorAll("[data-river]"))b.onclick=()=>{
    if(b.dataset.river==="branch"&&!currentChannel())return hint("请先在地图或列表中选择母河。");
    selectWater(b.dataset.river);
  };
  $("riverList").onchange=()=>{activeId=+$("riverList").value;branch=[];channelInfo();redrawDraft();};
  $("riverName").onchange=()=>{
    const r=currentChannel();if(!r)return;
    const before=structuredClone(model.rivers);r.name=$("riverName").value.trim().slice(0,48);commitRivers(before);
  };
  let widthBefore=null;
  $("riverFactor").oninput=()=>{
    const r=currentChannel();if(!r)return;
    widthBefore??=structuredClone(model.rivers);
    r.factor=+$("riverFactor").value/100;readSliders();drawLines();
  };
  $("riverFactor").onchange=()=>{if(widthBefore){commitRivers(widthBefore);widthBefore=null;}};
  $("riverPan").onclick=()=>{
    const r=currentChannel();if(!r)return;
    const [x,y]=r.path[r.path.length>>1];
    zoom=clamp(420/Math.max(1,pathLength(r.path)),2.5,11);
    const k=Math.min((stage.clientWidth-26)/w,(stage.clientHeight-26)/h)*zoom;
    left=(w/2-x)*k;topY=(h/2-y)*k;applyZoom();redrawDraft();
  };
  $("redrain").onclick=()=>{
    if(!model||worker)return;
    ask("按当前高程重算所有河道、气候和生态，将替换现有手动河线。可撤销此次重算。",()=>run("route"));
  };
  $("removeRiver").onclick=()=>{
    const r=currentChannel();if(!r)return;
    const before=structuredClone(model.rivers);
    model.rivers=model.rivers.filter(t=>t!==r);
    for(const t of model.rivers)if(t.parent===r.id){t.parent=0;t.sink="inland";t.delta=false;}
    activeId=null;selectWater("node");commitRivers(before);
  };
  $("finishRiver").onclick=finishChannel;
  $("abandon").onclick=()=>{branch=[];selectWater("node");};
}
function channelList(){
  const list=$("riverList");
  list.replaceChildren(new Option("点击地图或在此选河",""));
  for(const r of [...model.rivers].sort((a,b)=>b.discharge-a.discharge))
    list.add(new Option(channelName(r)+"　"+Math.round(pathLength(r.path)*kmStep())+" km",r.id));
  channelInfo();
}
function channelInfo(){
  const r=currentChannel();
  $("riverList").value=r?.id||"";
  for(const k of ["riverName","riverFactor","riverPan","removeRiver"])$(k).disabled=!r;
  $("riverName").value=r?.name||"";
  $("riverFactor").value=Math.round((r?.factor??1)*100);
  readSliders();
  const parent=model.rivers.find(t=>t.id===r?.parent&&r!==t);
  $("riverStats").textContent=r?pathLength(r.path)?(pathLength(r.path)*kmStep()).toFixed(1)+" km　·　"+r.path.length+" 个节点"+(parent?"　·　关联 "+channelName(parent):""):"零长度河段":"尚未选择河流";
}
function commitRivers(before){
  let other=before;
  record(()=>{[model.rivers,other]=[other,model.rivers];activeId=null;},Math.max(1024,other.reduce((n,r)=>n+r.path.length*120,0)));
  changedMap();
}
function nearSegment(p,rivers){
  let best={dist:Infinity};
  for(const r of rivers)for(let j=1;j<r.path.length;j++){
    const [x,y]=r.path[j-1],[u,v]=r.path[j],dx=u-x,dy=v-y;
    const t=clamp(((p.x-x)*dx+(p.y-y)*dy)/(dx*dx+dy*dy||1),0,1);
    const point=[x+t*dx,y+t*dy],dist=Math.hypot(p.x-point[0],p.y-point[1]);
    if(dist<best.dist)best={r,j,t,point,dist};
  }
  return best;
}
function linkedNodes(point){
  const links=[];
  for(const r of model.rivers)for(let i=0;i<r.path.length;i++){
    const [x,y]=r.path[i];if(Math.hypot(point[0]-x,point[1]-y)<.085)links.push([r,i]);
  }
  return links;
}
function insertChannelNode(hit,point){
  const {r,j,t}=hit;
  r.path.splice(j,0,point);
  r.flux.splice(j,0,r.flux[j-1]+t*(r.flux[j]-r.flux[j-1]));
}
function channelStart(p,e){
  if(waterTool==="draw"||waterTool==="branch"){
    if(!branch.length&&!mask[p.i])return hint("请在陆地上选择河源。");
    if(branch.length&&Math.hypot(p.x-branch.at(-1)[0],p.y-branch.at(-1)[1])<.1)return;
    branch.push([p.x,p.y]);redrawDraft();return;
  }
  const k=w/canvas.getBoundingClientRect().width,hit=nearSegment(p,model.rivers);
  if(hit.dist>10*k)return hint("请点击蓝色河线。放大后更容易调整节点。");
  const {r,j,t}=hit;activeId=r.id;channelInfo();redrawDraft();
  const i=t<.5?j-1:j,a=r.path[i];
  const before=structuredClone(model.rivers);
  if(waterTool==="add"){
    if(t<.02||t>.98)return hint("请在两个节点之间插入。");
    insertChannelNode(hit,hit.point);commitRivers(before);return;
  }
  const links=linkedNodes(a);
  if(waterTool==="cut"){
    if(i===0||i===r.path.length-1||links.length>1)return hint("端点和汇流节点受到保护。");
    r.path.splice(i,1);r.flux.splice(i,1);commitRivers(before);return;
  }
  if(Math.hypot(a[0]-p.x,a[1]-p.y)>9*k)return;
  stroke={k:"channel",before,links,id:e.pointerId,start:p};
  stage.setPointerCapture(e.pointerId);
}
function channelDrag(p){
  if(!mask[p.i]&&stroke.links.some(([r,i])=>i!==r.path.length-1))return;
  for(const [r,i] of stroke.links)r.path[i]=[p.x,p.y];
  stroke.moved=true;redrawDraft();
}
function finishChannel(){
  if(!model||branch.length<2)return hint("至少点击两个不同的位置。");
  const before=structuredClone(model.rivers),parent=waterTool==="branch"?currentChannel():null;
  if(waterTool==="branch"&&!parent)return hint("请选择支流接入的母河。");
  const path=branch.slice();
  if(parent){
    const [x,y]=path.at(-1),hit=nearSegment({x,y},[parent]);
    if(hit.dist>Math.max(5,22*w/canvas.getBoundingClientRect().width))return hint("请继续点击，延伸支流至所选母河。");
    path[path.length-1]=hit.t<.03?parent.path[hit.j-1].slice():hit.t>.97?parent.path[hit.j].slice():hit.point;
    if(pathLength(path)<1)return hint("河道过短。");
    if(hit.t>=.03&&hit.t<=.97)insertChannelNode(hit,hit.point);
  }
  const id=1+model.rivers.reduce((a,r)=>Math.max(a,r.id),0);
  const discharge=parent?clamp(parent.discharge*.28,20,600):clamp(pathLength(path)*6,100,3000);
  const [x,y]=path.at(-1);
  model.rivers.push({id,parent:parent?.id||0,discharge,path,flux:path.map((_,i)=>discharge*(i+1)/path.length),
    sink:parent?"tributary":mask[Math.floor(y)*w+Math.floor(x)]?"inland":"ocean",manual:true,sediment:0,drop:0});
  activeId=id;branch=[];selectWater("node");commitRivers(before);
}
function drawChannelHandles(c,k){
  const r=currentChannel();
  if(r){
    c.beginPath();for(const [x,y]of r.path)c.lineTo(x,y);
    c.lineWidth=k*2.2;c.strokeStyle="#ae4224";c.stroke();
    for(const [x,y] of r.path){
      c.beginPath();c.arc(x,y,2.4*k,0,Math.PI*2);c.lineWidth=k;
      c.fillStyle="#fffdf0";c.fill();c.stroke();
    }
  }
  drawTrace(c,k,branch);
}