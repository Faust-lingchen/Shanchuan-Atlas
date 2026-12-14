// Ecology settings have their own seed. Display-only controls never change the
// classifications, or the stored temperature and precipitation grids.
const ecoDefaults={seed:"314159",warmth:0,moisture:100,banks:100,variation:55,boundary:2};
const ecoInputs={warmth:"ecoWarmth",moisture:"ecoMoisture",banks:"ecoBanks",variation:"ecoVariation"};
let ecologyFlat=false,ecoFrame=0,areaSource=null;
function validEcoSpec(data){
  const out={...ecoDefaults};
  if(data?.seed!=null)out.seed=String(data.seed).trim().slice(0,45)||ecoDefaults.seed;
  for(const [key,id] of Object.entries(ecoInputs))out[key]=numIn(data?.[key],+$(id).min,+$(id).max,ecoDefaults[key]);
  out.boundary=Math.round(numIn(data?.boundary,-1,3,ecoDefaults.boundary));
  return out;
}
function ecoSettings(){
  const out={seed:$("ecoSeed").value,boundary:+$("ecoBoundary").value};
  for(const [key,id] of Object.entries(ecoInputs))out[key]=+$(id).value;
  return validEcoSpec(out);
}
function putEcoSpec(spec){
  const v=validEcoSpec(spec);
  $("ecoSeed").value=v.seed;$("ecoBoundary").value=v.boundary;
  for(const [key,id] of Object.entries(ecoInputs))$(id).value=v[key];
  ecoOutputs();
}
function ecoUiState(){
  return {flat:ecologyFlat,key:$("ecoKey").checked,width:+$("ecoWidth").value,shade:+$("ecoShade").value,settings:ecoSettings()};
}
function loadEcoPanel(state,seed){
  cancelAnimationFrame(ecoFrame);areaSource=null;
  ecologyFlat=state?.flat===true;$("ecoKey").checked=state?.key===true;
  $("ecoWidth").value=numIn(state?.width,0,160,100);
  $("ecoShade").value=numIn(state?.shade,0,100,38);
  putEcoSpec(state?.settings||{seed:seed||ecoDefaults.seed});
}
function ecoOutputs(){
  $("ecoBoundaryInfo").textContent=[
    "按原始阈值分区，保留所有细碎变化。",
    "沿用 3.8 版的湿地补缝，其他边界不调整。",
    "优先保留细窄林带和小片生境。",
    "整理所有陆地生态的碎斑、窄缝和交错斜线。",
    "加强合并。小片林地、山顶或狭长生态带可能缩小。"
  ][+$("ecoBoundary").value+1];
  for(const name of ["ecoWidth","ecoShade",...Object.values(ecoInputs)]){
    const el=$(name),v=+el.value;
    el.previousElementSibling.textContent=name==="ecoWarmth"?(v>0?"+":"")+v+" °C":v+"%";
  }
}
function ecoAreas(){
  if(!model||areaSource===model.biome)return;
  areaSource=model.biome;
  const counts=new Uint32Array(bioNames.length);
  for(const id of model.biome)counts[id]++;
  const total=w*h-counts[0]||1;
  const ids=Array.from(counts.keys()).filter(id=>id&&counts[id]).sort((a,b)=>counts[b]-counts[a]);
  $("ecoAreas").innerHTML=ids.map(id=>{
    const ratio=100*counts[id]/total;
    return '<span><i style="background:'+bioColors[id]+'"></i>'+bioNames[id]+'</span><b><em style="background:'+bioColors[id]+';width:'+ratio+'%"></em></b><output>'+ (ratio<.1?"&lt;0.1":ratio.toFixed(1))+'%</output>';
  }).join("");
}
function ecoPanelState(){
  if(!model)return;
  ecoOutputs();ecoAreas();
  const has=!!model.habitat;
  $("ecoSoft").setAttribute("aria-pressed",String(!ecologyFlat));
  $("ecoFlat").setAttribute("aria-pressed",String(ecologyFlat));
  $("ecoWidth").disabled=ecologyFlat||!has;
  $("ecoShade").disabled=ecologyFlat;
  $("ecoUndo").disabled=!!worker||changes.at(-1)?.kind!=="eco";
  $("ecoRedo").disabled=!!worker||future.at(-1)?.kind!=="eco";
  const pending=JSON.stringify(ecoSettings())!==JSON.stringify(validEcoSpec(model.ecoSpec));
  const state=!has?"旧工程保留原分区。点击“按当前种子应用”即可生成过渡带。":
    model.ecoSpec?.boundary!==+$("ecoBoundary").value?"点击“按当前种子应用”更新生态边界。":
    pending?"参数已改，点击“按当前种子应用”更新分布。":
    ecologyFlat?"分区纯色 · 每个位置显示主导生态。":"温度和水分变化越快，过渡带越窄。";
  const noVariation=+$("ecoVariation").value===0?"\n局地差异为 0，换种子不会改变分布。":"";
  $("ecoReport").textContent=state+noVariation+(dirtyMap?"\n全图参数尚未应用，按已生成的气候计算。":"");
}
function ecoStart(randomize){
  if(!model||worker||stroke||drawing)return;
  const spec=ecoSettings();
  if(randomize){
    do{spec.seed=String(crypto.getRandomValues(new Uint32Array(1))[0]);}
    while(spec.seed===model.ecoSpec?.seed);
  }
  run("eco",spec);
}
function finishEcology(result){
  const old={biome:model.biome,habitat:model.habitat,ecoSpec:model.ecoSpec};
  let total=0,diff=0;
  for(let i=0;i<result.biome.length;i++)if(model.mask[i]){
    total++;if(old.biome[i]!==result.biome[i])diff++;
  }
  if(!diff&&old.habitat&&JSON.stringify(old.ecoSpec)===JSON.stringify(result.ecoSpec)&&
      old.habitat.every((v,i)=>v===result.habitat[i])){
    putEcoSpec(old.ecoSpec);ecoPanelState();queueSave();
    hint("种子与生境条件相同，生态分布保持不变。",2600);return;
  }
  for(const key in old)model[key]=result[key];
  putEcoSpec(model.ecoSpec);
  record(()=>{
    for(const key in old)[old[key],model[key]]=[model[key],old[key]];
    putEcoSpec(model.ecoSpec);
  },old.biome.byteLength+(old.habitat?.byteLength||0),"eco");
  refreshEcology();
  hint("生态已更新　·　"+(100*diff/Math.max(1,total)).toFixed(1)+"% 的陆地主导类型改变。地形与河道已保留。",3700);
}
function refreshEcology(){
  if(model.link&&tab==="climate")show("climate");
  if(tab==="biome")show("biome");
  else if(pane==="ecology")ecoPanelState();
  historyButtons();updateRunButtons();queueSave();
}
function previewEcology(){
  cancelAnimationFrame(ecoFrame);
  ecoFrame=requestAnimationFrame(()=>{if(model&&tab==="biome")paint(canvas,"biome");});
}
function initEcology(){
  $("ecoOpen").onclick=()=>model?switchPane("ecology"):hint("请先生成地形。");
  $("ecoUndo").onclick=()=>{if(changes.at(-1)?.kind==="eco")historyStep(false);};
  $("ecoRedo").onclick=()=>{if(future.at(-1)?.kind==="eco")historyStep(true);};
  $("ecoRoll").onclick=()=>ecoStart(true);
  $("ecoApply").onclick=()=>ecoStart(false);
  $("ecoReset").onclick=()=>{putEcoSpec({...ecoDefaults,seed:$("ecoSeed").value});ecoPanelState();queueSave();};
  $("ecoProject").onclick=()=>save("project");
  $("ecoDownload").onclick=()=>{
    if(!model||worker)return;
    const c=document.createElement("canvas");c.width=w;c.height=h;
    const b=ctx(c);paint(c,"biome");
    if($("streams").checked)b.drawImage(lines,0,0);
    printScale(b,w,h);
    c.toBlob(blob=>blob?download(blob,"ecology.png"):hint("图片导出失败，请降低底图尺寸。"));
  };
  for(const id of ["ecoSeed","ecoBoundary",...Object.values(ecoInputs)])$(id).oninput=ecoPanelState;
  for(const id of ["ecoWidth","ecoShade"])$(id).oninput=()=>{ecoOutputs();previewEcology();};
  for(const key of ["ecoSoft","ecoFlat"])$(key).onclick=()=>{
    ecologyFlat=key==="ecoFlat";ecoPanelState();previewEcology();queueSave();
  };
}
// Blend biome suitability, not image pixels. No colour can cross a coastline.
// The height shading and river outlines are composited separately afterwards.
function paintEcology(c){
  const b=ctx(c),im=b.createImageData(w,h),a=im.data;
  const width=ecologyFlat?0:+$("ecoWidth").value/100,shade=ecologyFlat?0:+$("ecoShade").value/100;
  const weights=new Float64Array(13),codes=model.habitat;
  for(let i=0,p=0;i<w*h;i++,p+=4){
    a[p+3]=255;
    if(!model.mask[i]){
      const col=ecologyFlat?bios[0]:water[model.depth[i]];
      a[p]=col[0];a[p+1]=col[1];a[p+2]=col[2];continue;
    }
    const light=(model.shade[i]-128)*shade,code=codes?.[i];
    if(!code||!width){
      const col=bios[model.biome[i]];
      a[p]=col[0]+light;a[p+1]=col[1]+light;a[p+2]=col[2]+light*.91;continue;
    }
    ecoWeights(code,width,weights);
    let r=0,g=0,bv=0;
    for(let id=1;id<=12;id++)if(weights[id]){
      const value=weights[id],color=bios[id];
      r+=value*color[0];g+=value*color[1];bv+=value*color[2];
    }
    a[p]=r+light;a[p+1]=g+light;a[p+2]=bv+light*.91;
  }
  b.putImageData(im,0,0);
}
