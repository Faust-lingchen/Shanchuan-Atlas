// Read-only diagnostics. Extend likely open ends on a disposable edge
// grid, then prove that the proposed seams actually partition this fill.
const districtGaps=(()=>{
  const bucket=districtBucket;
  const maxRiver=12,maxLand=8,maxTrials=128,maxShown=12;
  function* channels(part,w,h,walls,rivers,add){
    const {seen,x0,x1,y0,y1}=part;
    // Incident edges of the vertex (x,y), in the bucket's wall encoding.
    function degree(x,y){
      const i=y*w+x;
      return (walls[i]&1)+(walls[i-w]&1)+((walls[i]&2)>>1)+((walls[i-1]&2)>>1);
    }
    function interior(x,y){
      const i=y*w+x;
      return x>0&&y>0&&x<w&&y<h&&seen[i]&&seen[i-1]&&seen[i-w]&&seen[i-w-1];
    }
    // A meander may return to its head after a long detour. Trace the
    // same unbranched strand to its first junction, even far past 12 cells.
    // Stop at forks so a legitimate nearby tributary can still be a target.
    function ownBend(start){
      const local=new Set([start]),queue=[start];
      for(let j=0;j<queue.length&&j<2*(w+h);j++){
        const i=queue[j];
        function visit(next){
          if(local.has(next))return;
          local.add(next);
          const x=next%w,y=Math.floor(next/w);
          if(interior(x,y)&&degree(x,y)===2)queue.push(next);
        }
        if(walls[i]&1)visit(i+w);
        if(walls[i-w]&1)visit(i-w);
        if(walls[i]&2)visit(i+1);
        if(walls[i-1]&2)visit(i-1);
      }
      return local;
    }
    function tip(path,k,step){
      const a=path[k],x=Math.round(a[0]),y=Math.round(a[1]);
      if(x<x0||x>x1||y<y0||y>y1||!interior(x,y)||degree(x,y)!==1)return;
      let vx=0,vy=0,len=0;
      for(let j=k+step;j>=0&&j<path.length;j+=step){
        vx=a[0]-path[j][0];vy=a[1]-path[j][1];len=Math.hypot(vx,vy);
        if(len>=4)break;
      }
      if(!len)return;
      // Only look forward. A neighbouring bend behind the tip, or a
      // parallel bank alongside the river, is not an extension.
      const local=ownBend(y*w+x);
      let best=null,score=Infinity;
      for(let dy=-maxRiver;dy<=maxRiver;dy++)for(let dx=-maxRiver;dx<=maxRiver;dx++){
        const dist2=dx*dx+dy*dy,dot=dx*vx+dy*vy;
        if(!dist2||dist2>maxRiver*maxRiver||dot<=0||dot*dot<.5*dist2*len*len)continue;
        const bx=x+dx,by=y+dy;
        if(bx<0||bx>w||by<0||by>h)continue;
        const bank=!interior(bx,by);
        if(!bank&&(local.has(by*w+bx)||!degree(bx,by)))continue;
        const d=Math.sqrt(dist2),cost=d*(2.6-1.6*dot/(len*d));
        if(cost<score){
          score=cost;best={a:[x,y],b:[bx,by],kind:bank?"bank":"join",width:d,
            head:k===0&&path.length>2&&(bank||degree(bx,by)>1)};
        }
      }
      if(best)add(best);
    }
    let n=0;
    for(const {path} of rivers){
      if(path?.length>=2){tip(path,0,1);tip(path,path.length-1,-1);}
      if(++n%24===0)yield;
    }
  }

  // Ordinary paint can leave a narrow neck between the two ends of a
  // brush stroke. Require dry banks and wider land beyond BOTH mouths.
  function* necks(part,w,h,land,add){
    const {runs,seen}=part;
    function test(i,n,step){
      const horizontal=step===1,axis=horizontal?w:1;
      const x=i%w,y=Math.floor(i/w);
      if(horizontal?x===0||x+n>=w:y===0||y+n>=h)return;
      if(!land[i-step]||!land[i+n*step])return;
      const mid=i+Math.floor(n/2)*step;
      function mouth(sign){
        for(let d=1;d<=24;d++){
          const j=mid+sign*d*axis;
          if(!seen[j]||!horizontal&&Math.floor(j/w)!==y+Math.floor(n/2))break;
          let width=1;
          for(const s of [-step,step]){
            for(let t=1;t<=n+1;t++){
              const k=j+t*s;
              if(!seen[k]||horizontal&&Math.floor(k/w)!==Math.floor(j/w))break;
              width++;
            }
          }
          if(width>=n+2)return d;
        }
        return 0;
      }
      const before=mouth(-1);if(!before)return;
      const after=mouth(1);if(!after)return;
      // A thick stroke has many equivalent cross-sections. Keep its middle.
      if(after-before<0||after-before>1)return;
      const a=horizontal?[x,y+1]:[x+1,y],b=horizontal?[x+n,y+1]:[x+1,y+n];
      add({a,b,kind:"neck",width:n});
    }
    let budget=0;
    for(let k=0;k<runs.length;k+=2){
      const a=runs[k],b=runs[k+1];
      if(b-a<=maxLand)test(a,b-a,1);
      for(let i=a;i<b;i++)if(!seen[i-w]){
        let n=1;
        while(n<=maxLand&&seen[i+n*w])n++;
        if(n<=maxLand)test(i,n,w);
      }
      if((budget+=b-a+32)>=16384){budget=0;yield;}
    }
  }

  function* inspect(part,start,land,w,walls,rivers){
    const h=land.length/w,sx=start%w+.5,sy=Math.floor(start/w)+.5;
    const trials=[],keys=new Set();
    function add(g){
      const {a,b}=g;
      const key=[a.join(","),b.join(",")].sort().join("/");
      if(keys.has(key))return;
      keys.add(key);
      g.x=(a[0]+b[0])/2;g.y=(a[1]+b[1])/2;
      g.distance=Math.hypot(g.x-sx,g.y-sy);
      trials.push(g);
    }
    if(walls)yield* channels(part,w,h,walls,rivers,add);
    else yield* necks(part,w,h,land,add);
    if(!trials.length)return [];
    trials.sort((a,b)=>a.distance-b.distance);
    if(trials.length>maxTrials)trials.length=maxTrials;
    const test=walls?walls.slice():new Uint8Array(land.length);
    for(const g of trials){
      g.edges=[];
      bucket.segment(test,w,h,g.a,g.b,g.edges);
    }
    // Label once with all tentative seams in place. Two breaks on a
    // single loop can thus be detected even if either alone still leaks.
    const labels=new Uint16Array(land.length),size=[0],{seen}=part;
    function* label(i){
      const group=yield* bucket.region(seen,seen,w,i,test,labels,size.length);
      size.push(group.count);
    }
    yield* label(start);
    for(const g of trials){
      for(const i of g.edges)if(seen[i]&&!labels[i])yield* label(i);
    }
    const found=[];
    for(const g of trials){
      for(let k=0;k<g.edges.length;k+=2){
        const a=labels[g.edges[k]],b=labels[g.edges[k+1]];
        if(!a||!b||a===b||Math.min(size[a],size[b])<4)continue;
        g.direct=a===1||b===1;
        found.push(g);
        break;
      }
    }
    found.sort((a,b)=>Number(b.direct)-Number(a.direct)||a.distance-b.distance);
    return found.slice(0,maxShown);
  }
  return {inspect};
})();

// Checking is a distinct, read-only state of the bucket. Zoom and pan
// keep the pins attached to map coordinates. Editing invalidates the scan.
function districtGapView(syncTip,sealPlan){
  let active=false,frame=0,pins=[],index=0,oldBrush=null;
  let source=null,seedIndex=0,riverMode=false,trial=null,plan=null;
  function clearPlan(){
    cancelAnimationFrame(frame);plan=null;
    const glow=$("daSealGlow");glow.hidden=true;
    if(glow.width)glow.width=glow.height=0;
    $("daSealConfirm").disabled=true;
  }
  function endTrial(){
    clearPlan();trial=null;
    $("daSealBar").hidden=$("daSealBack").hidden=true;
    $("daGapQuit").hidden=false;
    $("daGapDock").removeAttribute("data-sealing");
  }
  function back(){
    endTrial();syncTip();show();
  }
  function seed(i){
    if(!source?.seen[i])return hint("请在刚才检查的连片区域内选点。");
    seedIndex=i;refresh();
  }
  function refresh(){
    if(!trial)return;
    clearPlan();show();
    const status=$("daSealStatus");
    if(!trial.size){status.textContent="请先选择要试封的缺口。";return;}
    status.textContent="正在计算填色范围…";
    function* preview(){
      const result=yield* sealPlan(seedIndex,source,riverMode,[...trial].map(j=>pins[j]));
      if(!result.problem)yield* districtBucket.paint($("daSealGlow"),result.part,result.color,w,h);
      return result;
    }
    const search=preview();
    function advance(){
      const until=performance.now()+6;
      do{
        const step=search.next();
        if(step.done){
          const result=step.value;
          if(result.problem){status.textContent=result.problem;return;}
          status.textContent=result.label;
          plan=result;$("daSealConfirm").disabled=false;
          return;
        }
      }while(performance.now()<until);
      frame=requestAnimationFrame(advance);
    }
    frame=requestAnimationFrame(advance);
  }
  function openTrial(){
    if(!pins.length||!source)return;
    trial=new Set([index]);
    $("daSealBar").hidden=$("daSealBack").hidden=false;
    $("daGapQuit").hidden=true;
    $("daGapDock").setAttribute("data-sealing","");
    syncTip();refresh();
  }
  function brushSize(value){
    $("daBrush").value=value;
    $("daBrush").dispatchEvent(new Event("input",{bubbles:true}));
  }
  function guide(g){
    oldBrush=$("daBrush").value;
    brushSize(2);pins=[g];index=0;
    draw();syncTip();
  }
  function stop(){
    if(!active&&oldBrush===null)return;
    if(oldBrush!==null){brushSize(oldBrush);oldBrush=null;}
    active=false;endTrial();pins=[];source=null;
    $("daGapCheck").setAttribute("aria-pressed","false");
    $("daGapCheck").textContent="检查边界缺口";syncTip();
    $("daGapDock").hidden=$("daGapLayer").hidden=true;
    $("daGapLayer").replaceChildren();
  }
  function message(title,detail){
    $("daGapTitle").textContent=title;
    $("daGapInfo").textContent=detail;
    $("daGapPrev").hidden=$("daGapNext").hidden=pins.length<2;
    $("daSealOpen").hidden=$("daGapBrush").hidden=!!trial||!pins.length;
    $("daGapFocus").hidden=!pins.length;
  }
  function begin(){
    endTrial();source=null;pins=[];index=0;active=true;hint("");
    $("daGapCheck").setAttribute("aria-pressed","true");
    $("daGapCheck").textContent="退出检查";syncTip();
    $("daGapDock").hidden=false;$("daGapLayer").hidden=true;
    $("daGapLayer").replaceChildren();
    message("点击要检查的地块",$("daRiverFill").checked?"查找距边界或其他河段 12 格以内的河道端点。检查时不会改色。":"查找画笔边界上 8 格以内的窄口。检查时不会改色。");
  }
  function draw(){
    if(!pins.length)return;
    const k=canvas.getBoundingClientRect().width/w;
    if(!(k>0))return;
    const parts=pins.map((g,j)=>{
      const {x,y,a,b}=g,selected=j===index;
      const marked=trial?.has(j);
      const color=marked?"#36efd1":selected?"#ff792b":"#ffc160",r=Math.max(selected?15:10,g.width*k/2+5);
      const path="M"+(a[0]-x)*k+" "+(a[1]-y)*k+"L"+(b[0]-x)*k+" "+(b[1]-y)*k;
      const bx=(x>w/2?-1:1)*r*.85,by=(y>h/2?-1:1)*r*.85;
      return '<g transform="translate('+x+' '+y+') scale('+(1/k)+')" data-gap="'+(j+1)+'" data-kind="'+g.kind+'">'+
        '<circle r="'+r+'" fill="none" stroke="#432415" stroke-width="4"/>'+
        '<circle r="'+r+'" fill="none" stroke="'+color+'" stroke-width="2.5"/>'+
        '<path d="'+path+'" stroke="#fff" stroke-width="6" stroke-linecap="round"/>'+
        '<path d="'+path+'" stroke="'+(marked?"#00635a":"#cc390f")+'" stroke-width="3" stroke-dasharray="'+(marked?"none":"4 3")+'" stroke-linecap="round"/>'+
        '<circle cx="'+bx+'" cy="'+by+'" r="10" fill="'+color+'" stroke="#432415" stroke-width="1.5"/>'+
        '<text x="'+bx+'" y="'+(by+4)+'" text-anchor="middle" font-size="12" font-family="Arial" font-weight="700" fill="#301606">'+(j+1)+'</text></g>';
    });
    parts.push(parts.splice(index,1)[0]);
    if(trial)parts.push('<circle cx="'+(seedIndex%w+.5)+'" cy="'+(Math.floor(seedIndex/w)+.5)+'" r="'+6/k+'" fill="#163f43" stroke="#fff" stroke-width="'+2/k+'"/>');
    const el=$("daGapLayer");el.hidden=false;
    el.innerHTML='<svg viewBox="0 0 '+w+' '+h+'">'+parts.join("")+'</svg>';
  }
  function show(){
    const g=pins[index];
    if(trial){
      const on=trial.has(index);
      message("虚拟封口 · "+(index+1)+" / "+pins.length+" · 已选 "+trial.size,
        [...trial].some(j=>pins[j].head)?"所选位置可能含天然河源。请核对条纹，点击另一侧换边。":"青色线为临时边界。点击另一侧切换填色范围。");
      $("daSealToggle").hidden=$("daSealAll").hidden=pins.length===1;
      $("daSealToggle").setAttribute("aria-pressed",String(on));
      $("daSealToggle").textContent=on?"取消此处":"试封此处";
      $("daSealAll").disabled=trial.size===pins.length;
      draw();return;
    }
    const names={bank:"河道与边界",join:"两段河道",neck:"边界窄口"};
    message("疑似缺口 "+(index+1)+" / "+pins.length+" · "+names[g.kind]+" · "+(+g.width.toFixed(1))+" 格",
      g.head?"这里可能是天然河源，请确认是否需要封口。":"检查时不会改色。需要补画时，沿虚线画一笔政区边界。");
    draw();
  }
  function focus(delta){
    if(!pins.length)return;
    index=(index+pins.length+delta)%pins.length;
    const g=pins[index];
    const k=Math.min((stage.clientWidth-26)/w,(stage.clientHeight-26)/h);
    zoom=clamp(Math.max(zoom,Math.min(13,100/g.width)/k),1,48);
    left=(w/2-g.x)*k*zoom;topY=(h/2-g.y)*k*zoom;
    applyZoom();show();return g;
  }
  function check(start,river,search,ready,getWalls,land){
    begin();
    if(river&&!$("streams").checked)return message("河流已隐藏","请先在地图上方勾选「河流」。");
    if(!mask[start])return message("请选择陆地","点击要检查的地块");
    message("正在检查边界","检查时不会改色。");
    function* inspect(){
      const part=ready||(yield* search());
      const found=yield* districtGaps.inspect(part,start,land,w,river?getWalls():null,model.rivers);
      if(found.length){source=part;seedIndex=start;riverMode=river;}
      return found;
    }
    const task=inspect();
    function advance(){
      const until=performance.now()+6;
      do{
        const step=task.next();
        if(step.done){
          pins=step.value;
          if(pins.length)show();
          else message("未找到明显的短缺口",river?"请核对更远的河道端点和交汇处。检查时不会改色。":"请检查较宽的开口或沿岸通道。检查时不会改色。");
          return;
        }
      }while(performance.now()<until);
      frame=requestAnimationFrame(advance);
    }
    frame=requestAnimationFrame(advance);
  }
  function init(){
    $("daSealOpen").onclick=openTrial;
    $("daSealToggle").onclick=()=>{
      if(trial.has(index))trial.delete(index);else trial.add(index);
      refresh();
    };
    $("daSealAll").onclick=()=>{trial=new Set(pins.keys());refresh();};
    $("daSealBack").onclick=back;
    $("daSealConfirm").onclick=()=>plan?.commit();
    $("daGapPrev").onclick=()=>focus(-1);
    $("daGapNext").onclick=()=>focus(1);
    $("daGapFocus").onclick=()=>focus(0);
    $("daGapQuit").onclick=stop;
    for(const name of ["pointerdown","dblclick","wheel"])$("daGapDock").addEventListener(name,e=>e.stopPropagation());
  }
  return {init,begin,stop,check,draw,guide,seed,refresh,back,get sealing(){return !!trial;},current:()=>focus(0),
    get active(){return active;},get guiding(){return oldBrush!==null;}};
}
