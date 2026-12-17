const portEditor=(()=>{
    let source=null,city=null,choices=[],pick=0,maskRef=null;
    const named=()=>current()?.kind==="port"&&!towns;
    const snapping=()=>named()&&$("hpSnap").checked;
    function clear(){
      choices=[];pick=0;$("hpOptions").hidden=true;
    }
    function attach(o,t){
      if(!t){delete o.portOf;return;}
      t.townKey??=townRef(t).id??=crypto.randomUUID();
      o.portOf=t.townKey;
    }
    function options(el,rows,empty,active){
      el.replaceChildren(new Option(empty,""),...rows.map(([o,i])=>new Option(o.name,String(i))));
      el.value=active?String(items().indexOf(active)):"";
    }
    function panel(){
      const o=current(),live=named(),placed=selected>=0;
      $("pnCreatePort").hidden=!towns||!placed||!o.on;
      $("pnPort").hidden=!live;
      if(!live){source=null;clear();return;}
      if(source!==o||maskRef!==mask){
        source=o;maskRef=mask;clear();
        city=harbors.owner(o)||null;
        $("hpSnap").checked=!placed||!!o.dock;
        $("hpLake").checked=false;
      }else if(placed)city=harbors.owner(o)||null;
      if(!items().includes(city))city=null;
      const list=items().map((t,i)=>[t,i]).sort(([a],[b])=>a.name.localeCompare(b.name));
      const ports=list.filter(([t])=>t.kind==="port");
      $("hpListRow").hidden=!ports.length;
      options($("hpList"),ports,"＋ 新建港口",placed?o:null);
      options($("hpOwner"),list.filter(([t])=>placeRoom.city(t)),"独立港口",city);
      const fixed=locked(o);
      $("hpOwner").disabled=$("hpLake").disabled=fixed;
      $("hpFind").disabled=fixed||!city;
      $("hpSnap").disabled=fixed||placed&&!!o.dock;
      $("hpApply").disabled=fixed;
      $("hpLinks").hidden=!placed||!harbors.valid(o);
      $("hpRoad").disabled=$("hpRail").disabled=!city?.on||!o.on;
      $("hpSea").disabled=!o.on;
      status();
    }
    function status(){
      const o=current(),c=choices[pick],el=$("hpStatus");
      if(c){
        el.textContent=(c.lake?"湖岸":"海岸")+" · "+routeArt.distance(c.length*kmStep())+"\n"+quality(c);
      }else if(selected>=0&&harbors.valid(o)){
        const counts={road:0,rail:0,sea:0},gate=harbors.xy(o);
        for(const line of routes.settings().items)if(line.on&&
          (line.kind==="sea"?[line.points[0],line.points.at(-1)].some(q=>routeArt.same(q,o.dock)):
            line.points.some(q=>routeArt.same(q,gate))))counts[line.kind]++;
        const q=harbors.grade(o);
        el.textContent="港址 "+q.score+" / 100\n"+quality(q)+"\n"+
          "公路 "+counts.road+"　铁路 "+counts.rail+"　航线 "+counts.sea;
      }else if(o.dock&&selected>=0)el.textContent="岸线已改变，请重新定位港口。";
      else if(selected>=0)el.textContent="普通港口标记。勾选吸附岸线后重新定位，或推荐港址。";
      else el.textContent=city?"可比较最多三个港址，也可手动点选岸线。":"选择所属城市以推荐港址，或在岸边直接放置。";
    }
    const quality=c=>"遮蔽 "+c.sheltered+" · 通道 "+c.approach+" · 陆岸 "+c.shore;
    function open(t){
      if(!model||worker)return;
      if(pane!=="places")switchPane("places");
      fresh({kind:"port",name:t?defaultName(t):""});
      if(t){city=t;panel();}
      $("panelScroll").scrollTop=0;
    }
    const defaultName=t=>(t.name.slice(0,44)+"港").slice(0,48);
    function choose(i){
      pick=i;
      for(const [j,b] of [...$("hpChoices").children].entries())b.setAttribute("aria-pressed",j===i);
      status();handles();
    }
    function focusSites(list){
      const xs=list.map(t=>t.x),ys=list.map(t=>t.y);
      const x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys);
      const k=Math.min((stage.clientWidth-26)/w,(stage.clientHeight-26)/h);
      if(k<=0)return;
      zoom=clamp(Math.min(.55*stage.clientWidth/(x1-x0+72),.5*stage.clientHeight/(y1-y0+72))/k,1,18);
      left=(w-x1-x0)*k*zoom/2;topY=(h-y1-y0)*k*zoom/2;applyZoom();
    }
    function find(){
      if(!city||locked(current())||worker||!model)return;
      armed=false;targetAt(null,true);instruction();clear();
      if(!S.active())show("relief");
      choices=harbors.suggest(city,selected>=0?current():null,$("hpLake").checked);
      if(!choices.length){
        handles();$("hpStatus").textContent="附近未找到合适的连续岸线，请手动选址或包含湖岸。";return;
      }
      $("hpChoices").replaceChildren(...choices.map((c,i)=>{
        const b=document.createElement("button"),small=document.createElement("small");
        b.textContent=String.fromCharCode(65+i)+" · "+c.score;
        small.textContent=routeArt.distance(c.length*kmStep());
        b.append(small);b.onclick=()=>choose(i);return b;
      }));
      $("hpOptions").hidden=false;focusSites([city,...choices]);choose(0);
    }
    function put(p){
      const o=current(),placed=selected>=0;
      if(locked(o)||!o.name.trim())return hint("请填写港口名称并解锁设施图层。");
      if(!placed&&items().length>=1500)return hint("本图最多保存 1500 个地名。");
      const c=p.dock?p:harbors.nearby(p,placed?o:null);
      if(!c||!harbors.valid({...c,kind:"port"}))return hint("附近没有空闲岸线，请靠近海岸或湖岸。");
      const next={...o,x:c.x,y:c.y,dock:c.dock.slice(),dx:0,dy:0,manual:false,on:true};
      const lines=placed?routes.portChange(o,next):null;
      if(lines===false)return blocked();
      const action=remember(false);
      attach(next,city);
      if(placed){if(!next.portOf)delete o.portOf;Object.assign(o,next);}else{
        selected=items().push(next)-1;draftName=A.make({kind:"port"});
      }
      armed=false;state().visible=true;clear();
      routes.portCommit(lines,action);changed();
      hint("已设置岸上出入口和水上泊位。");
    }
    function blocked(){hint("无法安全移动相连线路。请先完成草稿，或调整港口附近的线路。");}
    function drag(d,p,x,y){
      const o=d.m.o,c=harbors.nearby({...p,x,y},o);
      d.coastal=true;d.site=c;
      if(c)Object.assign(o,c,{dx:0,dy:0,manual:false});
      $("pnHint").textContent=c?"松开鼠标确认港址，关联线路将同步校验。":"附近没有空闲岸线，请靠近海岸或湖岸。";
    }
    function drop(d){
      const o=d.m.o,lines=d.site&&routes.portChange(d.old,o);
      if(!d.site||lines===false){
        if(!d.old.dock)delete o.dock;
        Object.assign(o,d.old);book(false).past.pop();
        if(lines===false)blocked();else hint("未找到岸线，已还原。");
      }else routes.portCommit(lines,book(false).past.at(-1));
    }
    function guides(k){
      if(!named())return "";
      const o=current(),c=choices[pick],site=c||(selected>=0&&harbors.valid(o)?o:null);
      if(!site)return "";
      const pos=t=>t.x+" "+t.y;
      let body="";
      if(city){
        const d="M"+pos(city)+"L"+pos(site);
        body+='<path d="'+d+'" stroke="#fff" stroke-width="'+3*k+'"/><path d="'+d+'" stroke="#126b63" stroke-width="'+1.6*k+'" stroke-dasharray="'+4*k+' '+3*k+'"/>';
      }
      body+='<path d="M'+pos(site)+'L'+site.dock.join(" ")+'" stroke="#126b63" stroke-width="'+2*k+'"/>';
      body+='<circle cx="'+site.dock[0]+'" cy="'+site.dock[1]+'" r="'+4*k+'" fill="#126c9b" stroke="#fff" stroke-width="'+1.5*k+'"/>';
      // Fan out close alternatives so even a fitted map can show all labels.
      for(const [i,s] of choices.entries()){
        const slot=choices.slice().sort((a,b)=>a.x-b.x).indexOf(s);
        const x=s.x+(slot-(choices.length-1)/2)*30*k,y=s.y-(slot===1?46:26)*k;
        body+='<g data-harbor="'+i+'" stroke="#fff" stroke-width="'+1.5*k+'"><path d="M'+pos(s)+'L'+x+' '+y+'" stroke="#116b69"/>'+
          '<circle cx="'+s.x+'" cy="'+s.y+'" r="'+3*k+'" fill="#0a766e"/>'+
          '<circle cx="'+x+'" cy="'+y+'" r="'+11*k+'" fill="'+(s===c?"#08746b":"#334759")+'"/>'+
          '<text x="'+x+'" y="'+(y+4.5*k)+'" stroke="none" fill="white" text-anchor="middle" font-size="'+13*k+'" font-family="Times New Roman" font-weight="bold">'+String.fromCharCode(65+i)+'</text></g>';
      }
      return body;
    }
    function bind(){
      $("pnCreatePort").onclick=()=>open(current());
      $("hpList").onchange=e=>{
        const id=e.target.value;if(id==="")return open();
        select(+id);changeView("edit");focusSites([current(),city].filter(Boolean));
      };
      $("hpOwner").onchange=e=>{
        const o=current();
        if(locked(o))return;
        const t=e.target.value===""?null:items()[+e.target.value];
        clear();
        if(selected<0){
          if(t&&(!o.name||city&&o.name===defaultName(city)))o.name=defaultName(t);
          city=t;ui();handles();
        }else{remember(false);attach(o,t);changed();}
      };
      $("hpFind").onclick=find;
      $("hpApply").onclick=()=>{if(choices[pick])put(choices[pick]);};
      $("hpLake").onchange=$("hpSnap").onchange=()=>{clear();status();handles();};
      for(const [id,kind] of [["hpRoad","road"],["hpRail","rail"],["hpSea","sea"]]){
        $(id).onclick=()=>{if(selected>=0){clear();routes.fromPort(current(),city,kind);}};
      }
    }
    function preview(p){
      if(!p.inMap)return;
      const s=harbors.nearby(p,selected>=0?current():null);
      if(!s){$("pnHint").textContent="附近没有空闲岸线，请靠近海岸或湖岸。";return;}
      const k=p.k,[x,y]=s.dock,dx=x-s.x,dy=y-s.y;
      const cx=s.x-dx*6*k,cy=s.y-dy*6*k;
      handlesBox.insertAdjacentHTML("beforeend",'<svg data-snap-hover viewBox="0 0 '+w+' '+h+'" style="position:absolute;inset:0" stroke="#fff" stroke-width="'+1.8*k+'">'+
        '<path d="M'+x+' '+y+'L'+cx+' '+cy+'"/><circle cx="'+cx+'" cy="'+cy+'" r="'+4*k+'" fill="#08746b"/>'+
        '<circle cx="'+x+'" cy="'+y+'" r="'+4*k+'" fill="#126c9b"/></svg>');
      $("pnHint").textContent="绿色为陆侧，蓝色为泊位。点击确认港址。";
    }
    return {open,panel,put,clear,bind,drag,drop,guides,snapping,choose,preview};
  })();
