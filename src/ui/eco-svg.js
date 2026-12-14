let ecoExportJob=null;
function exportEcoSVG(){
  if(!model||worker)return hint("请先完成当前计算。",2400);
  if(ecoExportJob)return hint("生态图正在导出，请稍候。",2200);
  const addr=URL.createObjectURL(new Blob([$("ecoSvgEngine").textContent],{type:"text/javascript"}));
  const token=readID,flat=ecologyFlat,key=$("ecoKey").checked;
  const finish=()=>{
    ecoExportJob?.terminate();ecoExportJob=null;
    $("ecoSvg").disabled=false;$("ecoSvg").textContent="导出 SVG ↓";
  };
  function fail(reason){
    finish();
    hint(reason==="density"?"矢量边界过密。可选分区纯色，或降低地形明暗、过渡带宽度后重试。":"生态图导出失败，请尝试分区纯色或降低底图尺寸。",6500);
  }
  try{
    const job=ecoExportJob=new Worker(addr);
    $("ecoSvg").disabled=true;$("ecoSvg").textContent="导出中…";
    hint("正在绘制生态矢量图…");
    job.onerror=()=>fail();
    job.onmessage=({data})=>{
      if(token!==readID){finish();return;}
      if(data.phase)return hint(data.phase+"…");
      if(data.error||!data.file)return fail(data.error);
      finish();
      download(data.file,flat?"ecology-zones.svg":"ecology.svg");
      hint("生态 SVG 已导出　·　"+(data.file.size/1048576).toFixed(2)+" MB",3000);
    };
    // Snapshot the selected mode, current widths, stream visibility and scale.
    // Structured cloning leaves all live arrays and the undo stack intact.
    const rivers=$("streams").checked?model.rivers.map(r=>'<path id="river-'+r.id+'" data-parent="'+r.parent+'" d="'+ribbon(r)+'"/>').join(""):null;
    job.postMessage({w,h,flat,key,rivers,scale:scaleMarkup(w,h),palette:bioColors,names:bioNames,
      mask:model.mask,biome:model.biome,width:+$("ecoWidth").value/100,light:+$("ecoShade").value/100,
      ...(!flat?{habitat:model.habitat,depth:model.depth,shade:model.shade,sea:water}:{} )});
  }catch(e){fail(e.message);}
  finally{URL.revokeObjectURL(addr);}
}
$("ecoSvg").onclick=exportEcoSVG;