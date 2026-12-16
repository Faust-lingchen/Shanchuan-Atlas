// Navigation never mutates an import. The importer owns the single draft used
// by the guided and expanded views. Re-evaluate the route after every edit.
function districtWizard(){
  const panels=["dwSource","dwLand","dwBorders","dwFinal"];
  let current=null,buttons=[],route=[],hints=[];
  const number=n=>n.toLocaleString("en-US");
  function reset(){
    current=null;route=[];hints=[];
    $("daRescue").append($("daSetup"));
    $("daReview").hidden=true;
  }
  function show(focus=false){
    if(!current)return;
    const step=current.step,all=$("daAllSteps").checked;
    $("dwNav").hidden=all;
    $("dwHint").hidden=all;
    $("dwHint").textContent=hints[step];
    $("dwHint").dataset.warn=String(step===3&&current.finalWarning);
    for(const [i,button] of buttons.entries()){
      const available=i!==2||current.hasPrevious;
      button.hidden=!available;
      if(i===step)button.setAttribute("aria-current","step");
      else button.removeAttribute("aria-current");
      $(panels[i]).hidden=!available||!all&&i!==step;
    }
    const next=route.find(i=>i>step);
    $("dwNext").hidden=all||next===undefined;
    $("dwNext").textContent=next===3?"前往确认":"下一步";
    $("dwBack").hidden=all||!step;
    $("daAccept").hidden=!all&&step!==3;
    $("dwRecheck").hidden=all||!current.hasPrevious||!current.reviewNeeded;
    if(focus){
      if(!all)buttons[step].focus({preventScroll:true});
      $("daReview").scrollIntoView({block:"start"});
    }
  }
  function go(step){
    if(!current||step===undefined||step===2&&!current.hasPrevious)return;
    current.step=step;show(true);
  }
  function init(){
    buttons=[...$("dwNav").querySelectorAll("button")];
    for(const [i,b] of buttons.entries())b.onclick=()=>go(i);
    $("dwNext").onclick=()=>go(route.find(i=>i>current.step));
    $("dwBack").onclick=()=>go(route.filter(i=>i<current.step).pop()??0);
    $("dwRecheck").onclick=()=>go(2);
    $("daAllSteps").onchange=()=>show(true);
  }
  function update(p,items,grid,inheritance){
    if($("daSetup").parentElement!==$("dwAlign"))$("dwAlign").append($("daSetup"));
    current=p;
    const {src,filled,left,links}=p;
    const prior=items.filter(o=>!o.parent).length;
    const old=p.hasPrevious=!!grid&&prior>0;
    const fewer=old&&prior>src.items.length;
    const suspect=old&&src.items.some(t=>links.mode.get(t.id)==="auto"&&p.overlap.score(t.id,links.byNew[t.id])<.5);
    // Compare final owners, not transient source ids or province colours.
    // A missing match is a change even if the new cell is also unassigned.
    let changed=0;
    if(old){
      const {root}=districtData.graph(items);
      for(let i=0;i<grid.length;i++)if(p.land[i]){
        const before=root[grid[i]],after=src.grid[i];
        if(before?(!links.byOld[before]||links.byOld[before]!==after):after)changed++;
      }
    }
    const missing=old?prior-links.linked:0;
    const issue=!!(old&&(links.unmatched||links.conflicts.size||suspect||missing));
    const review=p.reviewNeeded=old&&(issue||changed>0||p.edits.size>0);
    const sea=!$("daSeaGuess").hidden;
    const needSource=sea||!p.aligned&&(src.scaled||src.suspicious||src.noisy||filled+left>(src.count+left)*.02);
    const needLand=!!(left||filled||fewer||p.splits.size);
    route=[0];
    if(needLand)route.push(1);
    if(review)route.push(2);
    route.push(3);
    // No fixed tour. Clean imports can go straight to the final comparison.
    if(p.step==null)p.step=needSource?0:route[1];
    if(p.step===2&&!old)p.step=3;
    $("dwCountries").textContent=(old?prior+" → ":"")+src.items.length;
    $("dwFilled").textContent=number(filled);
    $("dwLeft").textContent=number(left);
    $("dwLeft").dataset.warn=String(left>0);
    const summary=$("dwChanges");
    summary.textContent=old?"已对应 "+links.linked+" / "+src.items.length+" · "+"归属变化 "+number(changed)+" 格"+
      (missing?"。替换将移除 "+missing+" 个未对应的原国家。":"")+
      (suspect?" 有同色国家的领土重合率偏低。":"")+
      (links.unmatched?" 未对应的导入色将新建国家。":""):"将按导入颜色建立国家。";
    summary.dataset.warn=String(issue);
    hints=[
      sea?"检测到疑似海色。先核实底色，再检查海岸。":"检查底色与海岸。位置不符时可配准旧图。",
      fewer?"国家数量减少。若有国家共用颜色，可先拆分地块。":"检查黄色补齐范围。可拆分同色地块或保留空白。",
      issue?"先核对国家对应，再处理国界差异。":changed?"归属变化 "+number(changed)+" 格。可逐处核查或继续。":"当前国界与原工程一致。",
      inheritance?.overflow?"超出政区上限，请先调整省州继承。":inheritance?.missing?"部分省州将丢失，请核对所属国家。":
        old&&items.some(o=>o.parent)&&!inheritance?"已关闭继承，原省州将全部移除。":
        issue?"请核对未对应的国家与领土。":"确认后才会写入工程，可整次撤销。"
    ];
    p.finalWarning=!!(issue||inheritance?.overflow||inheritance?.missing||old&&items.some(o=>o.parent)&&!inheritance);
    show();
  }
  return {init,update,reset};
}
