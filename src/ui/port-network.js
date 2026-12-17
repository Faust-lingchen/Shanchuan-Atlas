// The water planner owns the exact calls. Work back from a call to a
  // reachable dry bank so an old sailing never has to move to gain a port.
  const dockNetwork=(()=>{
    const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
    const country=(s,i)=>s.root?.[s.grid?.[i]]||0;
    const at=(s,q)=>country(s,routeLandCell(q,s.field));
    const town=p=>p?.kind==="city"||p?.kind==="capital";
    function gate(s,city,dock,busy){
      const {land,W,H}=s.field,start=routeLandCell(harbors.xy(city),s.field);
      if(start<0)return;
      const owner=country(s,start),x0=start%W,y0=Math.floor(start/W);
      const x=Math.floor(dock[0]),y=Math.floor(dock[1]),cells=new Map();
      const radius=Math.ceil(Math.hypot(x-x0,y-y0))+8;
      for(const [u,v] of [[x-1,y],[x+1,y],[x,y+1],[x,y-1]]){
        const i=v*W+u,pt=[u+.5,v+.5];
        if(u<0||v<0||u>=W||v>=H||!land[i]||busy.has(pt.join()))continue;
        cells.set(i,pt);
      }
      if(!cells.size)return;
      const queue=[start],seen=new Set(queue);
      let best,score=-Infinity;
      for(let j=0;j<queue.length&&cells.size;j++){
        const k=queue[j],a=k%W,b=Math.floor(k/W);
        const q=cells.get(k);
        if(q){
          cells.delete(k);
          const rank=harbors.grade({x:q[0],y:q[1],dock}).score-4*dist(q,[city.x,city.y]);
          if(rank>score){best=q;score=rank;}
        }
        for(const n of [k-1,k+1,k-W,k+W]){
          if(!land[n]||seen.has(n)||Math.abs(n%W-a)>1)continue;
          if(Math.abs(n%W-x0)>radius||Math.abs(Math.floor(n/W)-y0)>radius)continue;
          if(country(s,n)!==owner)continue;
          seen.add(n);queue.push(n);
        }
      }
      return best;
    }
    function eligible(s){
      const ids=new Set(s.served);
      for(const e of s.edges)if(e.on){ids.add(e.i);ids.add(e.j);}
      return ids;
    }
    function collect(s){
      const places=studio.places.items,used=eligible(s),busy=new Set(),byDock=new Map();
      const linked=new Set(),names=new Set(places.map(p=>p.name));
      for(const o of places)if(o.kind==="port"){
        if(o.portOf)linked.add(o.portOf);
        if(o.dock){
          byDock.set(o.dock.join(),o);
          busy.add(harbors.xy(o).join());
        }
      }
      const rows=[],locked=placeSheet.layer("facility").locked||placeSheet.layer("settlement").locked;
      const modes=["road","rail"].filter(kind=>$(kind==="rail"?"rbSeaRail":"rbSeaRoad").checked);
      const plan=s.harborPlan={rows,modes,skipped:[],places};
      for(const [i,pin] of s.pins.entries()){
        if(!used.has(i)||!pin.place)continue;
        const p=pin.place,dock=pin.xy;
        let port=byDock.get(dock.join())||(p.kind==="port"?p:null),city,create=false;
        if(port){
          if(!port.on||port.dock&&!harbors.valid(port)||routeLandCell(harbors.xy(port),s.field)<0){
            plan.skipped.push({i,reason:"港口隐藏或泊位无效"});continue;
          }
          city=harbors.owner(port);
        }else{
          if(!town(p)||$("rbSeaSource").value==="ports")continue;
          if(locked||p.townKey&&linked.has(p.townKey)){
            plan.skipped.push({i,reason:locked?"图层锁定":"已有归属港口"});continue;
          }
          const q=gate(s,p,dock,busy);
          if(!q){plan.skipped.push({i,reason:"无境内可达岸位"});continue;}
          const stem=p.name.slice(0,38)+"港";
          let name=stem;
          for(let n=2;names.has(name);n++)name=stem+" "+n;
          port=placeArt.make({kind:"port",x:q[0],y:q[1],dock,name});
          if(!harbors.valid(port)){plan.skipped.push({i,reason:"泊位无效"});continue;}
          city=p;create=true;names.add(name);busy.add(q.join());
        }
        const xy=harbors.xy(port);
        rows.push({i,create,port,city,xy,area:at(s,xy),on:true,links:{}});
      }
      return plan;
    }
    // Screen routes by their drawn bounds before projecting to a real
    // junction. Work interiors, hidden lines and foreign banks are excluded.
    function candidates(s,plan,kind){
      const rail=kind==="rail",grade=rail?"rail":"regional";
      const task={field:s.field,step:s.step,wet:false,kind,grade,items:s.items};
      const reach=clamp(Math.min(w,h)*.065,28,144);
      const roads=[];
      for(const o of s.items)if(o.on&&o.kind===kind){
        let l=w,t=h,r=0,b=0;
        for(const [x,y] of A.track(o).samples){l=Math.min(x,l);t=Math.min(y,t);r=Math.max(x,r);b=Math.max(y,b);}
        roads.push({o,l:l-reach,r:r+reach,t:t-reach,b:b+reach});
      }
      const tasks=[];
      for(const row of plan.rows){
        const {xy,area,city,port}=row,[x,y]=xy;
        const near=roads.filter(v=>v.l<=x&&v.r>=x&&v.t<=y&&v.b>=y).map(v=>v.o);
        if(!near.length)continue;
        const hits=roadOptions.gates(task,{xy},near).filter(hit=>hit.d<=reach&&at(s,hit.pt)===area);
        if(hits[0]?.d===0){
          row.links[kind]={hit:hits[0],shared:true};
          continue;
        }
        // Favour a city junction over a tiny shortcut onto a parallel
        // segment, but never invent an isolated road to an unserved city.
        if(city?.on){
          const q=harbors.xy(city),d=dist(xy,q);
          if(d>0&&d<=reach&&at(s,q)===area&&d<=(hits[0]?.d??reach)*1.5+3){
            const hub=roadOptions.gates(task,{xy:q},near).find(hit=>hit.d===0);
            if(hub){
              for(let i=hits.length-1;i>=0;i--)if(A.same(hits[i].pt,q))hits.splice(i,1);
              hits.unshift({...hub,d,city:true});
            }
          }
        }
        for(const hit of hits.slice(0,3)){
          if(!hit.d)continue;
          const name=port.name+(rail?" · 港区铁路":" · 疏港公路");
          tasks.push({row,hit,path:[xy,hit.pt],name});
        }
      }
      return {tasks,task,reach};
    }
    function accept(s,mode,job,results){
      const {task,reach}=mode,{kind}=task,{row,hit}=job;
      if(!results?.length)return;
      const base={...A.fresh(kind,1),grade:task.grade,name:job.name.slice(0,52),points:job.path};
      for(const result of results){
        const {line}=P.fit(base,[{a:0,b:1,path:job.path}],result,A.nodes,s.field,false);
        if(!line||!A.same(line.points[0],row.xy)||!A.same(line.points.at(-1),hit.pt))continue;
        const {samples,length}=A.track(line);
        if(!length||length>Math.min(reach*1.55,hit.d*2.5+3))continue;
        if(!samples.every((p,i)=>!i||P.visitCells(samples[i-1],p,s.field,k=>country(s,k)===row.area)))continue;
        const cost=length*(hit.city ? .65 : 1)*(Number.isInteger(hit.pos) ? .92 : 1);
        if(row.links[kind]?.cost<=cost)continue;
        row.links[kind]={line,hit,cost};
      }
    }
    function run(s,done){
      if(!$("rbSeaPorts").checked)return done();
      const plan=collect(s),queue=plan.modes.slice();
      const next=()=>{
        if(!buildValid(s))return stopTool();
        if(!queue.length)return done();
        const kind=queue.shift(),mode=candidates(s,plan,kind),{task,tasks}=mode;
        if(!tasks.length)return next();
        const meter=$("rbMeter");
        $("rbProgress").textContent=kind==="rail"?"正在规划港区铁路…":"正在规划疏港公路…";
        meter.max=tasks.length;meter.value=0;
        let worker,completed=0;
        const end=failed=>{
          if(builder!==s||s.job!==worker)return;
          worker.terminate();s.job=null;
          if(failed)plan.interrupted=true;
          next();
        };
        try{
          worker=s.job=G.worker(task,tasks,r=>{
            if(s.job!==worker||builder!==s)return;
            if(!buildValid(s))return stopTool();
            try{accept(s,mode,tasks[r.index],r.results);}catch(err){console.error(err);plan.interrupted=true;}
            meter.value=++completed;
            if(completed===tasks.length)end(false);
          },()=>end(true));
        }catch(err){plan.interrupted=true;next();return;}
        builderPanel();
      };
      next();
    }
    const changedLink=l=>!!l&&(!l.shared||!Number.isInteger(l.hit.pos));
    const useful=row=>row.create||Object.values(row.links).some(changedLink);
    function chosenRows(s){
      if(!s.harborPlan)return [];
      const use=eligible(s);
      return s.harborPlan.rows.filter(r=>use.has(r.i)&&r.on);
    }
    function summary(s){
      const rows=chosenRows(s),ports=rows.filter(r=>r.create);
      const links=rows.flatMap(r=>Object.values(r.links)).filter(l=>l.line);
      return {rows,ports,links,any:rows.some(useful),
        full:studio.places.items.length+ports.length>1500||s.items.length+s.report.count+links.length>A.max};
    }
    function panel(s,notes){
      const box=$("rbPortPreview"),plan=s.harborPlan;
      box.hidden=!plan;
      if(!plan)return;
      const {rows,ports,links,any,full}=summary(s);
      const ids=eligible(s),list=$("rbPortList"),scroll=list.scrollTop;
      const visible=plan.rows.filter(r=>ids.has(r.i));
      const roads=links.filter(l=>l.line.kind==="road").length;
      $("rbPortTotal").textContent="建港 "+ports.length+" · 复用 "+(rows.length-ports.length)+" · 新公路 "+roads+" · 新铁路 "+(links.length-roads);
      const details=$("rbPortDetails");details.hidden=!visible.length;
      list.replaceChildren();
      const missing=[];
      for(const k of plan.modes){
        const n=rows.filter(row=>!row.links[k]).length;
        if(n)missing.push((k==="road"?"公路未接入 ":"铁路未接入 ")+n);
      }
      const skipped=plan.skipped.filter(t=>ids.has(t.i));
      if(skipped.length){
        const names=skipped.slice(0,2).map(t=>s.pins[t.i].name+"（"+t.reason+"）");
        missing.push("跳过 "+skipped.length+" · "+names.join("、")+(skipped.length>2?"…":""));
      }
      if(plan.interrupted)missing.push("部分接驳计算中断");
      $("rbPortNote").textContent=missing.join(" · ");
      for(const row of visible){
        const label=document.createElement("label"),check=document.createElement("input"),name=document.createElement("span"),modes=document.createElement("small");
        check.type="checkbox";check.checked=row.on;check.disabled=!useful(row);
        check.onchange=()=>{row.on=check.checked;buildUpdate();};
        name.textContent=row.port.name;name.title=name.textContent;
        const parts=[row.create?"新建":"复用"];
        for(const k of plan.modes){
          const l=row.links[k];
          parts.push((k==="road"?"公":"铁")+(l?.line?"+":l?"✓":"–"));
        }
        modes.textContent=parts.join(" · ");
        const entry=document.createElement("div"),show=document.createElement("button");
        show.type="button";show.textContent="定位";show.title=show.textContent+" · "+row.port.name;
        show.onclick=()=>{
          const points=[row.xy,s.pins[row.i].xy];
          if(row.city)points.push(harbors.xy(row.city));
          for(const l of Object.values(row.links))points.push(...(l.line?.points||[l.hit.pt]));
          buildFit(false,points);
        };
        label.append(check,name,modes);entry.append(label,show);list.append(entry);
      }
      list.scrollTop=scroll;
      if(!visible.length&&!skipped.length)box.hidden=true;
      if(any){
        $("rbApply").hidden=false;
        $("rbApply").disabled=false;
        $("rbApply").textContent=s.report.count?"应用航线与港口方案":"补建港口与接驳";
      }
      if(full){
        $("rbApply").disabled=true;
        notes.push("超过地名或线路上限，请取消部分港口或航段。");
      }
    }
    function overlay(s,k,path,circle){
      let body="";
      for(const row of chosenRows(s)){
        for(const {line,hit} of Object.values(row.links)){
          if(!line)continue;
          const d=A.track(line).d,rail=line.kind==="rail",ink=rail?"#394b77":"#ce6b20";
          body+=path(d,"#fffdf6",5)+path(d,ink,3)+(rail?path(d,"white",1.3,'stroke-dasharray="'+4/k+' '+4/k+'"'):"");
          body+=circle(hit.pt,3,ink,"#fff",1.3);
        }
        if(row.create){
          const [x,y]=row.xy;
          body+='<g data-port-preview="1" transform="translate('+x+' '+y+') scale('+1/k+')">'+
            '<path d="M0 0v-14" stroke="#fff" stroke-width="4"/><path d="M0 0v-14" stroke="#07675f" stroke-width="2"/>'+
            '<path d="M0-27l7 7-7 7-7-7Z" stroke="white" fill="#08776b" stroke-width="1.6"/></g>';
        }
      }
      return body;
    }
    // Stage every split against the original curve before replacing any
    // project state. Multiple spurs can hit the same original segment.
    function append(s,items,rows){
      const cuts=new Map(),spurs=[],ids=new Set(items.map(o=>o.id));
      for(const row of rows)for(const {hit,line} of Object.values(row.links)){
        if(!Number.isInteger(hit.pos)){
          if(!cuts.has(hit.id))cuts.set(hit.id,new Map());
          cuts.get(hit.id).set(hit.pt.join(),hit);
        }
        if(line)spurs.push(line);
      }
      const out=[];
      for(let o of items){
        const points=cuts.get(o.id);
        if(points){
          if(o.points.length+points.size>A.nodes)return;
          o=routeTrunk.split(o,points.values());
          if(!o||![...points.values()].every(t=>o.points.some(p=>A.same(p,t.pt))))return;
        }
        out.push(o);
      }
      let id=1;
      for(const line of spurs){
        while(ids.has(id))id++;
        const [,color,width]=F.grades[line.kind][line.grade];
        const o={...line,id:id++,color,width};
        if(o.kind==="rail")o.stationNodes=[0,o.points.length-1];
        out.push(o);
      }
      if(out.length>A.max||out.reduce((n,o)=>n+o.points.length,0)>A.total)return;
      return out;
    }
    function apply(s){
      const {rows,ports,links,any,full}=summary(s);
      if(full||!any&&!s.report.count)return;
      if(s.harborPlan.places!==studio.places.items)return hint("地名已改变，请重新预览。");
      let items=s.report.count?G.commit(s):s.items;
      if(items)items=append(s,items,rows);
      if(!items)return hint("无法插入接入点或节点已满，请减少勾选后重试。");
      const token={};
      if(ports.length&&!places.addPorts(ports,token))return hint("无法添加港口，请检查设施图层和地名上限。");
      remember();
      if(ports.length)back.at(-1).portMove=token;
      selected=items[data.items.length]?.id||0;data.items=items;
      stopTool();recent=null;node=-1;changed();
      hint("新增航线 "+s.report.count+" · 港口 "+ports.length+" · 接驳线 "+links.length+"，可整批撤销。");
    }
    return {run,panel,overlay,apply};
  })();
