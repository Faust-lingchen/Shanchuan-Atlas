// A land cell has exactly one owner. Provinces inherit their country's footprint
// through a parent lookup, never through a second, independently edited mask.
const districtData=(()=>{
  const colors=["#e8bd79","#88c3af","#de948a","#9caeda","#d4a3cb","#b6c87e","#efad74","#8ec4d6","#d3be97","#b5a4d5"];
  const styles={
    school:["现代设色","#b8d6e5","#342e3c","#efebdc"],
    vintage:["历史图册","#d4d8c7","#6f5037","#eee2c5"],
    relief:["地形叠加","#a0c4d8","#38343e","#e4e3ce"],
    paper:["白底线图","#e3edf2","#333b41","#ffffff"]
  };
  const validColor=(s,d)=>typeof s==="string"&&/^#[a-f0-9]{6}$/i.test(s)?s.toLowerCase():d;
  const text=(s,n)=>typeof s==="string"?s.replace(/[\u0000-\u001f\u007f]/g," ").trim().slice(0,n):"";
  function entry(t,id){
    const captions=districtType.read(t.captions),captionLayouts=districtLayouts.read(t.captionLayouts);
    return {id,locked:t.locked===true,name:text(t.name,40)||"政区 "+id,alias:text(t.alias,60),note:text(t.note,450),
      color:validColor(t.color,colors[(id-1)%colors.length]),parent:Number.isInteger(t.parent)?t.parent:0,
      stroke:typeof t.stroke==="string"&&Object.hasOwn(districtBorders.patterns,t.stroke)?t.stroke:"auto",
      ...(!t.parent&&Number.isSafeInteger(t.popTarget)&&t.popTarget>=0&&t.popTarget<=1e11?{popTarget:t.popTarget}:{}),
      ...(!t.parent&&Number.isFinite(t.urbanRate)&&t.urbanRate>=0&&t.urbanRate<=100?{urbanRate:Math.round(t.urbanRate*100)/100}:{}),
      ...(captions.length?{captions}:{}),...(captionLayouts?{captionLayouts}:{})};
  }
  function style(s){
    const skin=typeof s?.skin==="string"&&Object.hasOwn(styles,s.skin)?s.skin:"school";
    const border=typeof s?.border==="string"&&Object.hasOwn(districtBorders.patterns,s.border)?s.border:"atlas";
    const sea=skin==="paper"&&s?.border==null&&s?.sea==="#fafbfc"?styles.paper[1]:s?.sea;
    const subBorder=typeof s?.subBorder==="string"&&Object.hasOwn(districtBorders.patterns,s.subBorder)?s.subBorder:"dash";
    return {skin,...(typeof s?.shading==='boolean'?{shading:s.shading}:{}),border,subBorder,subWeight:numIn(s?.subWeight,0,200,100),sea:validColor(sea,styles[skin][1]),ink:validColor(s?.ink,styles[skin][2]),
      opacity:numIn(s?.opacity,0,100,100),width:numIn(s?.width,0,5,1.4),
      layers:districtLayers.read(s),labels:s?.labels!==false,subs:s?.subs!==false,bilingual:s?.bilingual!==false};
  }
  // Owner, run length (unsigned 16-bit values). Switch to raw for noisy maps.
  function pack(grid){
    let pairs=0;
    for(let i=0;i<grid.length;){
      const id=grid[i],end=Math.min(i+65535,grid.length);i++;
      while(i<end&&grid[i]===id)i++;
      if(++pairs*2>=grid.length)return {raw:true,values:grid.slice()};
    }
    const values=new Uint16Array(2*pairs);
    for(let i=0,j=0;i<grid.length;){
      const at=i,id=grid[i],end=Math.min(i+65535,grid.length);i++;
      while(i<end&&grid[i]===id)i++;
      values[j++]=id;values[j++]=i-at;
    }
    return {raw:false,values};
  }
  function unpack(block,ids){
    const data=block.values,n=w*h;
    if(block.raw){
      if(data.length!==n||ids&&data.some(v=>v&&!ids.has(v)))throw Error("invalid owner");
      return data.slice();
    }
    let at=0;const dest=new Uint16Array(n);
    for(let j=0;j<data.length;j+=2){
      const v=data[j],end=at+data[j+1];
      if(!(end>at&&end<=n)||v&&ids&&!ids.has(v))throw Error("invalid district run");
      dest.fill(v,at,end);at=end;
    }
    if(at!==n)throw Error("short district map");
    return dest;
  }
  function serialize(grid){
    const {raw,values}=pack(grid),bytes=new Uint8Array(values.length*2);
    for(let i=0;i<values.length;i++){bytes[i*2]=values[i];bytes[i*2+1]=values[i]>>8;}
    let code="";
    for(let i=0;i<bytes.length;i+=24000)code+=btoa(String.fromCharCode(...bytes.subarray(i,i+24000)));
    return {w,h,raw,code};
  }
  function read(data){
    if(!data?.items?.length)return {items:[],grid:null};
    if(!Array.isArray(data.items)||data.items.length>512||data.w!==w||data.h!==h||
       typeof data.code!=="string"||data.code.length>Math.ceil(w*h*2/3)*4)throw Error("invalid districts");
    const ids=new Set(),items=data.items.map(o=>{
      const id=o?.id;
      if(!Number.isInteger(id)||id<1||id>65534||ids.has(id))throw Error("invalid district id");
      ids.add(id);return entry(o,id);
    });
    const countries=new Set(items.filter(o=>!o.parent).map(o=>o.id));
    if(items.some(o=>o.parent&&!countries.has(o.parent)))throw Error("invalid district parent");
    const code=atob(data.code);
    if(code.length%2)throw Error("invalid district block");
    const values=new Uint16Array(code.length/2);
    for(let j=0;j<values.length;j++)values[j]=code.charCodeAt(2*j)|(code.charCodeAt(2*j+1)<<8);
    return {items,grid:unpack({raw:data.raw===true,values},ids)};
  }
  function graph(items){
    const byId=new Map(items.map(o=>[o.id,o])),root=new Uint16Array(1+Math.max(0,...byId.keys()));
    for(const o of items)root[o.id]=o.parent||o.id;
    return {root,byId};
  }
  function analyze(items,grid){
    const {root,byId}=graph(items);
    const stats=new Map(items.map(o=>[o.id,{n:0,sum:0,max:0,temp:0,forest:0,cities:0,near:new Set()}]));
    let total=0,land=0;
    function add(id,i){
      const s=stats.get(id);
      s.n++;s.sum+=model.meters[i];s.max=Math.max(s.max,model.meters[i]);s.temp+=model.temperature[i];
      if(model.biome[i]>=5&&model.biome[i]<=9)s.forest++;
    }
    function touch(a,b){
      if(!b||a===b)return;
      const A=root[a],B=root[b];
      if(A!==B){stats.get(A).near.add(B);stats.get(B).near.add(A);}
      if(a!==A)stats.get(a).near.add(b);
      if(b!==B)stats.get(b).near.add(a);
    }
    for(let i=0;i<mask.length;i++)if(mask[i]){
      land++;
      const id=grid?.[i];if(!id)continue;
      total++;add(id,i);if(root[id]!==id)add(root[id],i);
      if(i%w&&mask[i-1])touch(id,grid[i-1]);
      if(i>=w&&mask[i-w])touch(id,grid[i-w]);
    }
    for(const p of studio.places.items){
      if(p.kind!=="city"&&p.kind!=="capital")continue;
      const i=(p.y|0)*w+(p.x|0),id=grid?.[i];
      if(!id||!mask[i])continue;
      stats.get(id).cities++;if(root[id]!==id)stats.get(root[id]).cities++;
    }
    return {stats,total,land,root,byId};
  }
  // Only dominant solid colors become regions. Nearest-neighbor sampling avoids
  // introducing new colors at rescaled borders. No changes until user accepts.
  function clearBackground(bytes,background){
    const c=parseInt(background.slice(1),16);
    for(let i=0;i<bytes.length;i+=4)if(((bytes[i]<<16)|(bytes[i+1]<<8)|bytes[i+2])===c)bytes[i+3]=0;
  }
  async function importImage(file,W,H,land,policy="auto",exclude=[],background="",fit=null){
    if(!file||file.size>50*1024*1024||!/\.(png|webp)$/i.test(file.name))throw Error("请选择不超过 50 MB 的 PNG 或 WebP。");
    const pic=await createImageBitmap(file),canvas=document.createElement("canvas");
    const scaled=pic.width!==W||pic.height!==H;
    canvas.width=W;canvas.height=H;
    const g=canvas.getContext("2d",{willReadFrequently:true});g.imageSmoothingEnabled=false;
    // Sample the original file on every review. Uncovered pixels stay
    // transparent and nearest-neighbour sampling keeps district colours exact.
    try{
      if(fit)g.setTransform(...districtFit.matrix(fit.t,W,H));
      g.drawImage(pic,0,0,W,H);
    }finally{pic.close();}
    const bytes=g.getImageData(0,0,W,H).data;
    canvas.width=canvas.height=0;
    const sea=districtImport.seaColor(bytes,land);
    if(background)clearBackground(bytes,background);
    return {...districtImport.detect(bytes,W,H,land,policy,exclude),scaled,sea};
  }
  function demo(){
    const names=["西岬联盟","云脊王国","海岬联邦","白桦共和国","青屿公国","南溟群岛"];
    const items=names.map((name,i)=>entry({name},i+1));
    items.push(entry({name:"北湾州",parent:3,color:"#edac97"},7),entry({name:"镜湖州",parent:3,color:"#db8a85"},8));
    const points=[[.118,.53],[.31,.59],[.475,.29],[.715,.18],[.846,.6],[.5,.866]];
    const grid=new Uint16Array(w*h);
    for(let i=0;i<grid.length;i++)if(mask[i]){
      const x=i%w/w,y=Math.floor(i/w)/h,X=x+.018*Math.sin(17*y+5*x)+.006*Math.cos(61*y),
        Y=y+.04*Math.cos(19*x-3*y)+.009*Math.sin(96*x);
      let id=0,best=Infinity;
      for(let k=0;k<points.length;k++){
        const d=(X-points[k][0])**2+((Y-points[k][1])*h/w)**2;
        if(d<best){best=d;id=k+1;}
      }
      grid[i]=id===3?(X+.21*Y>.55?7:8):id;
    }
    return {items,grid};
  }
  return {entry,style,colors,styles,read,serialize,pack,unpack,graph,analyze,importImage,clearBackground,demo};
})();
