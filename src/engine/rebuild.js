// This worker receives copies of the source fields. Only the requested
// products are returned. The UI commits all fields in a single history step.
function rebuildLayers(input){
  const {target,w,h,mask,meters,rivers,elevation,cfg,layers,climate,ecology,spec,flowParams}=input;
  const all=target==="all",both=all||target==="weather",weather=both||target==="rain"||target==="temp";
  const unit=1800/Math.max(w,h),result={};
  let flow;
  if(all||target==="depth"||target==="shade"){
    const noise=roughness(cfg.seed);
    if(all||target==="depth"){
      emit("估算近岸浅滩与相对水深");
      const depth=result.depth=new Uint8Array(w*h);
      oceanDepth(w,h,mask,oceanMask(mask,w,h),distanceField(mask,w,h),unit,noise,depth);
      deltaFans(w,h,mask,unit,rivers,depth,null,true,cfg);
    }
    if(all||target==="shade"){
      emit("按当前坡面重绘晕渲");
      result.shade=new Uint8Array(w*h);
      terrainShade(w,h,mask,elevation,unit,noise,result.shade);
    }
  }
  if(all||spec){
    emit("更新表层洋流与近地风");
    flow=solveFlow({w,h,mask,meters,...(spec||flowParams)});
  }
  if(weather){
    const fresh=makeMap({job:"weather",w,h,mask,routing:meters,layers,cfg});
    if(both||target==="rain"){
      result.rainfall=fresh.rainfall;
      result.rainEstimated=fresh.rainEstimated;
    }
    if(both||target==="temp")result.temperature=fresh.temperature;
    if(both)result.climate=climate;
  }
  const ecologyFor=(values,c)=>{
    const {biome,habitat,ecoSpec}=buildEcology({w,h,mask,meters,rivers,...values,climate:c,ecology});
    return {biome,habitat,ecoSpec};
  };
  if(spec){
    // The reference never contains a previous climate correction. Rebuild
    // both ecological partitions so switching the link off is reversible.
    const base={rainfall:result.rainfall||input.base.rainfall,temperature:result.temperature||input.base.temperature};
    emit("更新联动前的生态基准");
    Object.assign(base,ecologyFor(base,climate));
    const linked=applyClimate({w,h,mask,meters,...base,climate,spec},flow);
    result.link={base,spec,stale:input.stale};
    if(!both)linked[target==="rain"?"temperature":"rainfall"]=input.preserved;
    Object.assign(result,linked);
  }
  if(both||spec||target==="eco"){
    emit("计算生境与生态分区");
    Object.assign(result,ecologyFor({
      rainfall:result.rainfall||input.rainfall,temperature:result.temperature||input.temperature
    },input.ecoClimate));
  }
  if(all){
    emit("追踪流线与分水岭");
    result.flow={f:flow,ocean:traceFlow(flow,false,flowParams.density),wind:traceFlow(flow,true,flowParams.density)};
    result.basins=delineate({w,h,mask,meters,rivers});
  }
  return result;
}
self.onmessage=({data})=>{
  try{
    const result=rebuildLayers(data);
    const buffers=new Set();
    for(const obj of [result,result.link?.base,result.flow?.f])
      for(const v of Object.values(obj||{}))if(ArrayBuffer.isView(v))buffers.add(v.buffer);
    self.postMessage({result},[...buffers]);
  }catch(e){self.postMessage({error:"图层重算未完成，已保留原图。"+e.message,debug:e.stack});}
};
