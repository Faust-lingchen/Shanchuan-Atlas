// Standalone native SVG. The trace reads numeric classes and continuous habitat,
// never sampled display colours. All artwork stays in paths, rectangles and text.
function ecoVector(snapshot){
  const {w,h,mask,biome,habitat,depth,shade,names,palette,sea,flat,width,light,
         rivers,scale,key}=snapshot;
  const n=w*h,budget={edges:12600000},tag=flat?'分区纯色':'自然过渡';
  const extra=key?Math.round(w*118/1200):0;
  const hex=rgb=>'#'+rgb.map(v=>Math.round(v).toString(16).padStart(2,'0')).join('');
  const stage=phase=>self.postMessage({phase});
  const group=(id,title,attrs='')=>'<g id="'+id+'" inkscape:groupmode="layer" inkscape:label="'+title+'" '+attrs+'><title>'+title+'</title>';
  const trace=a=>traceZones(a,w,h,budget);
  const opacity=v=>+v.toFixed(4);
  const coast=trace(mask).get(1)||'';
  const out=['<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" width="'+w+'" height="'+(h+extra)+'" viewBox="0 0 '+w+' '+(h+extra)+'" shape-rendering="geometricPrecision">',
    '<title>山川图志 3.9 · 生态图 · '+tag+'</title>',
    '<desc>主导生态分区与水域、河道分别绘制。'+(flat?'': '自然过渡与地形明暗采用分级矢量色带。')+'</desc>',
    '<defs><clipPath id="eco-land" clipPathUnits="userSpaceOnUse"><path clip-rule="evenodd" fill-rule="evenodd" transform="scale(.5)" d="'+coast+'"/></clipPath></defs>',
    group('ecology-water','水域'),
    '<rect width="'+w+'" height="'+h+'" fill="'+(flat?palette[0]:hex(sea[65]))+'"/>'];
  const field=new Uint8Array(n);
  if(!flat){
    stage('绘制水深色带');
    for(let i=0;i<n;i++)if(!mask[i])field[i]=1+Math.round(depth[i]/8);
    out.push('<g transform="scale(.5)" fill-rule="evenodd" stroke-width="1" stroke-linejoin="round">');
    for(const [k,d] of trace(field)){
      const color=hex(sea[Math.min(255,(k-1)*8)]);
      out.push('<path fill="'+color+'" stroke="'+color+'" d="'+d+'"/>');
    }
    out.push('</g>');
  }
  out.push('</g>');
  stage('拟合生态边界');
  const base=trace(biome),ids=[...base.keys()].filter(Boolean).sort((a,b)=>a-b);
  const land='clip-path="url(#eco-land)"';
  out.push(group('biomes','主导生态',land),'<g transform="scale(.5)" fill-rule="evenodd" stroke-width="1" stroke-linejoin="round">');
  for(const id of ids){
    out.push('<path id="biome-'+id+'" inkscape:label="'+names[id]+'" data-biome="'+id+'" fill="'+palette[id]+'" stroke="'+palette[id]+'" d="'+base.get(id)+'"><title>'+names[id]+'</title></path>');
  }
  out.push('</g></g>');
  base.clear();
  if(!flat&&width&&habitat){
    stage('拟合生态过渡带');
    // Resolve the entire colour mixture before tracing. Independent
    // translucent overlays would reveal a dark hairline where their
    // underlying categorical fill changes. Opaque, mutually exclusive
    // bands let adjacent colours meet along the same geometric boundary.
    const weights=new Float64Array(13),tones=new Uint32Array(n);
    const rgb=palette.map(c=>[1,3,5].map(k=>parseInt(c.slice(k,k+2),16)));
    // Bucket close RGB values and use the true mean of each bucket. This
    // caps colour error while avoiding thousands of nearly identical layers.
    const paletteBins=new Map();
    for(let i=0;i<n;i++){
      if(!mask[i]||!habitat[i])continue;
      ecoWeights(habitat[i],width,weights);
      if(weights[biome[i]]>=.9999)continue;
      let r=0,g=0,b=0;
      for(let j=1;j<13;j++){
        const k=weights[j];if(!k)continue;
        r+=k*rgb[j][0];g+=k*rgb[j][1];b+=k*rgb[j][2];
      }
      const main=rgb[biome[i]];
      if(Math.max(Math.abs(main[0]-r),Math.abs(main[1]-g),Math.abs(main[2]-b))<1.6)continue;
      const bin=1+((Math.round(r/3)<<16)|(Math.round(g/3)<<8)|Math.round(b/3));
      tones[i]=bin;
      let p=paletteBins.get(bin);
      if(!p){p=[0,0,0,0];paletteBins.set(bin,p);}
      p[0]+=r;p[1]+=g;p[2]+=b;p[3]++;
    }
    out.push(group('ecotones','自然过渡',land),'<g transform="scale(.5)" fill-rule="evenodd" stroke-width="1.45" stroke-linejoin="round">');
    for(const [value,d] of trace(tones)){
      const [r,g,b,count]=paletteBins.get(value),color=hex([r/count,g/count,b/count]);
      out.push('<path fill="'+color+'" stroke="'+color+'" d="'+d+'"/>');
    }
    out.push('</g></g>');
  }
  if(!flat&&light){
    stage('绘制地形明暗');
    field.fill(0);
    const lum=palette.map(c=>(parseInt(c.slice(1,3),16)+parseInt(c.slice(3,5),16)+parseInt(c.slice(5),16))/3);
    for(let i=0;i<n;i++)if(mask[i]){
      const x=i%w;
      // Suppress sub-pixel shading noise only. The land classification is untouched.
      let sum=4*shade[i],num=4;
      if(x&&mask[i-1]){sum+=shade[i-1];num++;}
      if(x+1<w&&mask[i+1]){sum+=shade[i+1];num++;}
      if(mask[i-w]){sum+=shade[i-w];num++;}
      if(mask[i+w]){sum+=shade[i+w];num++;}
      const delta=(sum/num-128)*light;
      if(Math.abs(delta)<2.4)continue;
      const v=lum[biome[i]],alpha=Math.abs(delta)/Math.max(48,delta>0?255-v:v);
      const degree=Math.round(24*Math.min(.72,alpha));
      if(degree)field[i]=degree+(delta>0?32:0);
    }
    out.push(group('relief-shading','地形明暗',land),'<g transform="scale(.5)" fill-rule="evenodd">');
    for(const [k,d] of trace(field)){
      out.push('<path fill="'+(k>32?'#fff':'#000')+'" fill-opacity="'+opacity((k%32)/24)+'" d="'+d+'"/>');
    }
    out.push('</g></g>');
  }
  if(rivers!==null)out.push(group('rivers','河流',land+' fill="#146698"'),rivers,'</g>');
  if(scale)out.push(group('scale-layer','比例尺'),scale,'</g>');
  if(key){
    out.push(group('ecology-key','生态图例','font-family="Times New Roman, SimSun, 宋体, serif" transform="translate(0 '+h+') scale('+w/1200+' '+extra/118+')" fill="#193e3e"'),
      '<rect width="1200" height="118" fill="#fbfaf4"/><rect width="1200" height="2" fill="#234b4b"/>',
      '<text x="28" y="45" font-size="25" font-weight="bold">生态分布图</text><text x="29" y="79" font-size="17">'+tag+'</text>',
      '<path d="M182 19V99" stroke="#b5cbc2"/>');
    const keys=[0,...ids];if(rivers!==null)keys.push(-1);
    for(const [j,id] of keys.entries()){
      const x=210+(j%7)*140,y=j<7?28:70;
      const swatch=id<0?'<path d="M0 14Q9 -1 17 9T33 4" stroke="#146698" stroke-width="2.5" fill="none"/>':'<rect y="1" width="31" height="17" rx="2" fill="'+(id===0&&!flat?hex(sea[65]):palette[id])+'"/>';
      // Leave 100 units for a label, including space before the next swatch.
      const text=id<0?'河流':names[id];
      const breaks=Array.from(text.matchAll(/ /g),m=>m.index);
      const mid=breaks.sort((a,b)=>Math.abs(a-text.length/2)-Math.abs(b-text.length/2))[0];
      const words=text.length>12&&mid!==undefined
        ? '<text x="40" y="7" font-size="13"><tspan>'+text.slice(0,mid)+'</tspan> <tspan x="40" dy="15">'+text.slice(mid+1)+'</tspan></text>'
        : '<text x="40" y="16" font-size="'+(text.length>9?14:17)+'">'+text+'</text>';
      out.push('<g transform="translate('+x+' '+y+')">'+swatch+words+'</g>');
    }
    out.push('</g>');
  }
  out.push('</svg>');
  return new Blob(out,{type:'image/svg+xml;charset=utf-8'});
}
self.onmessage=({data})=>{
  try{self.postMessage({file:ecoVector(data)});}
  catch(e){self.postMessage({error:e.message||'export'});}
};