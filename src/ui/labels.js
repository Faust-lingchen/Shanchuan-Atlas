// Heights use the unrounded DEM for point readings and visible contour levels for line labels.
// Distances below are measured along the traced polyline in source image pixels.
const chainCache=new WeakMap();
function chainOf(line){
  if(chainCache.has(line))return chainCache.get(line);
  const n=isoCount(line), m=n-1+Number(line.closed), s=new Float64Array(m+1);
  for(let i=1;i<=m;i++){
    const a=isoPoint(line,i-1),b=isoPoint(line,i%n);
    s[i]=s[i-1]+Math.hypot(b[0]-a[0],b[1]-a[1]);
  }
  function at(t){
    const D=s[m];
    t=line.closed?((t%D)+D)%D:clamp(t,0,D);
    let lo=0,hi=m;
    while(hi-lo>1){const mid=(lo+hi)>>1;if(s[mid]<=t)lo=mid;else hi=mid;}
    const a=isoPoint(line,lo),b=isoPoint(line,hi%n),r=(t-s[lo])/(s[hi]-s[lo]||1);
    return [a[0]+r*(b[0]-a[0]),a[1]+r*(b[1]-a[1])];
  }
  const chain={line,at,s,m,len:s[m]};
  chainCache.set(line,chain);return chain;
}
const markSize=d=>Math.max(5,+d.cfg.markFont*d.scale);
const markLevel=d=>{
  const visible=d.cfg.topoOnly?d.major:d.step,n=Number(d.cfg.markEvery);
  return !n?d.major:n===1?visible:Math.ceil(n/visible)*visible;
};
const nearLand=(x,y)=>x>=0&&x<w&&y>=0&&y<h&&!!model.mask[(y|0)*w+(x|0)];
const markWidth=(v,size)=>String(v).length*.534*size;
const rotDiff=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
function lineCandidate(c,t,size,curve,force=false){
  const iso=c.line.iso,half=markWidth(iso,size)*.5;
  if(!force&&(c.len<half*3.4||(!c.line.closed&&(t<half*1.15||c.len-t<half*1.15))))return;
  const [x,y]=c.at(t),[ax,ay]=c.at(t-half),[bx,by]=c.at(t+half);
  const dx=bx-ax,dy=by-ay,run=Math.hypot(dx,dy);
  if(!nearLand(x,y)||(!force&&run<half*(curve?1.68:1.89)))return;
  const dir=dx<0?-1:1, angle=Math.atan2(dir*dy,dir*dx);
  const bend=Math.abs((x-ax)*dy-(y-ay)*dx)/(size*(run||1));
  if(!force&&bend>(curve?.34:.14))return;
  let turn=0,prev=null;
  for(const j of [-.72,0,.72]){
    const a=c.at(t+half*(j-.36)),b=c.at(t+half*(j+.36));
    const rot=Math.atan2(b[1]-a[1],b[0]-a[0]);
    if(prev!=null)turn=Math.max(turn,Math.abs(rotDiff(rot,prev)));
    prev=rot;
  }
  if(!force&&turn>(curve?.95:.54))return;
  const score=Math.abs(angle)*.62+turn*.6+bend*1.7+Math.max(0,1-run/(2*half))*3+Math.min(1,9*size/c.len)*.42;
  return {type:"line",iso,x,y,tx:x,ty:y,angle,dir,t,chain:c,score,curve:curve&&turn<1.06&&run>=half*1.58};
}
// Each digit has its own baseline point and tangent. Smooth small pixel-scale
// turns while keeping the centre attached to the measured contour.
function glyphsFor(l,size){
  const text=String(l.iso),letters=[],step=size*.534;
  for(let j=0;j<text.length;j++){
    const shift=(j-(text.length-1)/2)*step;
    let a=l.angle||0,x=l.tx+shift*Math.cos(a),y=l.ty+shift*Math.sin(a);
    if(l.curve&&l.chain&&!l.detached){
      const t=l.t+l.dir*shift,r=size*.47,A=l.chain.at(t-l.dir*r),B=l.chain.at(t+l.dir*r),P=l.chain.at(t);
      const target=Math.atan2(B[1]-A[1],B[0]-A[0]);
      a+=clamp(rotDiff(target,a),-.46,.46)*.88;
      x=.82*P[0]+.09*(A[0]+B[0]);y=.82*P[1]+.09*(A[1]+B[1]);
    }
    const cos=Math.cos(a),sin=Math.sin(a);
    letters.push({char:text[j],x,y,a,baseX:x-size*(.25*cos+.326*sin),baseY:y+size*(.326*cos-.25*sin)});
  }
  return letters;
}
function markFits(l,size){
  const half=markWidth(l.iso,size)*.5+.11*size,angle=l.angle||0;
  const co=Math.cos(angle),si=Math.sin(angle);
  for(const u of [-half,0,half])for(const v of [-.47*size,.47*size])
    if(!nearLand(l.tx+u*co-v*si,l.ty+u*si+v*co))return false;
  return true;
}
function placePoint(x,y,iso,type,size,occupied){
  const offset=markWidth(iso,size)*.5+size*.68;
  for(const [dx,dy] of [[offset,0],[-offset,0],[0,-size*1.1],[0,size*1.1],[offset,-size*.85],[-offset,size*.85]]){
    const a={type,iso,x,y,tx:x+dx,ty:y+dy,angle:0};
    if(markFits(a,size)&&!occupied(a))return a;
  }
}
function findSummits(d,size){
  if(!d.cfg.markPeaks)return [];
  const z=model.meters,low=+d.cfg.markMin,cap=+d.cfg.markLimit,out=[];
  const dist=Math.max(5*size,Math.min(w,h)*.115),box=Math.max(2,dist*.45|0),cols=Math.ceil(w/box);
  // Retain the highest 8-neighbour maximum in each tile, then suppress
  // close neighbours globally so a ridge cannot monopolise the labels.
  const cells=new Map();
  for(let y=1;y<h-1;y++)for(let x=1,i=y*w+x;x<w-1;x++,i++){
    const v=z[i];
    if(!v||v<low||v<=z[i-1]||v<z[i+1]||v<=z[i-w]||v<z[i+w]||
       v<=z[i-w-1]||v<=z[i-w+1]||v<z[i+w-1]||v<z[i+w+1])continue;
    const slot=Math.floor(x/box)+cols*Math.floor(y/box);
    if(!cells.has(slot)||z[cells.get(slot)]<v)cells.set(slot,i);
  }
  for(const i of [...cells.values()].sort((a,b)=>z[b]-z[a])){
    const x=i%w+.5,y=Math.floor(i/w)+.5;
    if(out.some(a=>Math.hypot(a.x-x,a.y-y)<dist))continue;
    const a=placePoint(x,y,Math.round(z[i]),"peak",size,()=>false);
    if(a)out.push(a);
    if(out.length>=cap)break;
  }
  return out;
}
// Avoid hiding mapped watercourses, even in the separate contour export.
let streamAvoid=null;
function channelPixels(){
  if(streamAvoid?.source===model.rivers&&streamAvoid.width===$("weight").value&&streamAvoid.taper===$("taper").value)return streamAvoid.alpha;
  const surface=document.createElement("canvas");surface.width=w;surface.height=h;
  const c=ctx(surface),alpha=new Uint8Array(w*h);
  for(const river of model.rivers)c.fill(new Path2D(ribbon(river)));
  const pixels=c.getImageData(0,0,w,h).data;
  for(let i=0;i<alpha.length;i++)alpha[i]=pixels[i*4+3];
  streamAvoid={source:model.rivers,width:$("weight").value,taper:$("taper").value,alpha};
  return alpha;
}
function overStream(l,size,water){
  const cos=Math.cos(l.angle),sin=Math.sin(l.angle),extent=markWidth(l.iso,size)*.5+1;
  for(let u=-extent;u<=extent;u+=1.4)for(let v=-size*.47;v<=size*.47;v+=1.5){
    const x=Math.floor(l.tx+u*cos-v*sin),y=Math.floor(l.ty+u*sin+v*cos);
    if(water[y*w+x]>32)return true;
  }
  return false;
}
function autoMarks(d,paths,size,room){
  const every=markLevel(d),density=Number(d.cfg.markDensity)/100;
  const gap=size*Math.max(2.95,5.25/Math.sqrt(density)),step=Math.max(3,size*.88);
  const water=channelPixels(),chosen=[],levels=new Map(),quota=new Map(),filled=new Map();
  const leaders=[];
  for(const summit of findSummits(d,size)){
    const safe=placePoint(summit.x,summit.y,summit.iso,"peak",size,a=>
      !room.clear(a,size)||overStream(a,size,water)||chosen.some(b=>leaderConflict(a,b,size)));
    const peak=safe||(d.cfg.markLeaders&&openCallout([summit],size,room,water,chosen,10.4));
    if(peak)chosen.push(peak);
  }
  function reserve(l){
    if(l.detached)leaders.push(l);
    const key=Math.floor(l.tx/gap)+Math.floor(l.ty/gap)*100000;
    if(!filled.has(key))filled.set(key,[]);
    filled.get(key).push(l);
  }
  function blocked(l,priority){
    if(leaders.some(b=>leaderConflict(l,b,size)))return true;
    const col=Math.floor(l.tx/gap),row=Math.floor(l.ty/gap);
    for(let u=col-2;u<=col+2;u++)for(let v=row-2;v<=row+2;v++){
      const cell=filled.get(u+v*100000);
      if(!cell)continue;
      for(const a of cell){
        const same=a.iso===l.iso;
        const separation=same?gap*1.85:priority?size*(a.type==="peak"?1.75:2.55):Math.max(size*2.85,gap*.77);
        if(priority&&a.type==="peak"&&Math.hypot(a.tx-l.tx,a.ty-l.ty)<size*3.25){
          const peak=a.glyphs||glyphsFor(a,size),digits=glyphsFor(l,size);
          if(peak.some(p=>digits.some(q=>Math.hypot(p.x-q.x,p.y-q.y)<size*1.22)))return true;
        }
        if(Math.hypot(a.tx-l.tx,a.ty-l.ty)<separation)return true;
        if(a.type!=="line"&&Math.hypot(a.x-l.tx,a.y-l.ty)<size*(priority?1.75:2.1))return true;
      }
    }
    return false;
  }
  for(const a of chosen)reserve(a);
  for(const line of paths){
    if(line.iso%every||line.len<size*3.6)continue;
    const chain=chainOf(line),N=Math.max(4,Math.ceil(chain.len/(line.iso>=3000?step*.19:line.iso>=2000?step*.43:step)));
    if(!levels.has(line.iso))levels.set(line.iso,[]);
    const list=levels.get(line.iso);
    for(let j=0;j<N;j++){
      const l=lineCandidate(chain,chain.len*(j+.5)/N,size,d.cfg.markCurve);
      if(l&&markFits(l,size)&&!overStream(l,size,water))list.push(l);
    }
    quota.set(chain,Math.max(1,Math.round(line.len*density/(size*23))));
  }
  const buckets=[...levels].filter(([,a])=>a.length).sort((a,b)=>a[1].length-b[1].length||b[0]-a[0]);
  if(d.cfg.markBalance)buckets.sort(([a],[b])=>Number(a%d.major!==0)-Number(b%d.major!==0));
  for(const [,list] of buckets)list.sort((a,b)=>a.score-b.score);
  const limit=Math.min(850,Math.max(4,Math.round(w*h/(size*size)*.010*density)));
  const perLevel=new Map();
  function accept(l){
    perLevel.set(l.iso,(perLevel.get(l.iso)||0)+1);
    chosen.push(l);reserve(l);quota.set(l.chain,quota.get(l.chain)-1);return true;
  }
  function take(l,priority=false){
    return quota.get(l.chain)>0&&!blocked(l,priority)&&room.clear(l,size)&&accept(l);
  }
  const peaks=chosen.length,peakLeaders=leaders.length;
  const total=limit+peaks,calloutCap=d.cfg.markLeaders?Math.min(32,Math.ceil(limit*.24)):0;
  // Give scarce, high contours a chance before the long lowland rings.
  if(d.cfg.markBalance)for(const [,list] of buckets){
    if(chosen.length>=total)break;
    if(list.some(l=>take(l,true)))continue;
    // Only scarce levels get one callout. Never move every rejected
    // candidate off its line or fill an entire valley with leaders.
    if(leaders.length-peakLeaders>=Math.min(calloutCap,12))continue;
    const a=openCallout(list,size,room,water,chosen,8.3);
    if(a)accept(a);
  }
  const all=buckets.flatMap(([,list])=>list).sort((a,b)=>a.score-b.score);
  const cap=d.cfg.markBalance&&buckets.length>=3?Math.max(3,Math.round(limit*.16)):limit;
  for(const l of all){
    if(chosen.length>=total)break;
    if((perLevel.get(l.iso)||0)<cap)take(l);
  }
  // Fill unlabelled regions with short leaders only, once per vicinity.
  // Respect the density budget even when every minor contour is requested.
  const tried=new Set();
  for(const l of all){
    if(chosen.length>=total||leaders.length-peakLeaders>=calloutCap||tried.size>=500)break;
    if(!quota.get(l.chain)||(perLevel.get(l.iso)||0)>=cap||blocked(l,false))continue;
    const cell=Math.floor(l.x/(size*1.6))+100000*Math.floor(l.y/(size*1.6));
    if(tried.has(cell))continue;
    tried.add(cell);
    const a=openCallout([l],size,room,water,chosen,3.7);
    if(a&&!blocked(a,false))accept(a);
  }
  return chosen;
}
function closestMarkLine(paths,x,y,r,iso,size,curve){
  let best,dist=r;
  for(const line of paths){
    if(iso!=null&&line.iso!==iso)continue;
    const n=isoCount(line);
    for(let j=0;j<n-1+Number(line.closed);j++){
      const [a,b]=isoPoint(line,j),[u,v]=isoPoint(line,(j+1)%n);
      if(Math.min(a,u)-dist>x||Math.max(a,u)+dist<x||Math.min(b,v)-dist>y||Math.max(b,v)+dist<y)continue;
      const dx=u-a,dy=v-b,f=clamp(((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy||1),0,1);
      const q=Math.hypot(a+dx*f-x,b+dy*f-y);
      if(q>dist)continue;
      const c=chainOf(line),l=lineCandidate(c,c.s[j]+f*(c.s[j+1]-c.s[j]),size,curve,true);
      if(l){best=l;dist=q;}
    }
  }
  return best;
}
function applyManualMarks(d,paths,base,size){
  const manual=[];
  for(const [index,p] of markEdits.pins.entries()){
    if(!nearLand(p.x,p.y)||(p.type==="peak"&&!d.cfg.markPeaks))continue;
    let a;
    if(p.type==="line"){
      a=closestMarkLine(paths,p.x,p.y,Math.max(3,size*.72),p.iso,size,d.cfg.markCurve);
    }else{
      const v=Math.round(model.meters[Math.floor(p.y)*w+Math.floor(p.x)]);
      a=placePoint(p.x,p.y,v,p.type,size,()=>false)||{type:p.type,x:p.x,y:p.y,iso:v,tx:p.x,ty:p.y,angle:0};
    }
    if(!a)continue;
    if(p.tx!=null){
      a.tx=p.tx;a.ty=p.ty;a.angle=0;a.curve=false;a.detached=true;
    }
    a.pin=index;manual.push(a);
  }
  const keep=base.filter(a=>{
    if(markEdits.hidden.some(p=>p.iso===a.iso&&p.type===a.type&&Math.hypot(p.x-a.x,p.y-a.y)<size*2.3))return false;
    return !manual.some(p=>Math.hypot(p.tx-a.tx,p.ty-a.ty)<size*2.8||leaderConflict(p,a,size)||
       (a.type===p.type&&p.iso===a.iso&&Math.hypot(a.x-p.x,a.y-p.y)<size*3));
  });
  return keep.concat(manual);
}
let markCache=null;
function markLayout(d,paths){
  const size=markSize(d),cfg=d.cfg;
  if(!cfg.topoLines||!cfg.topoLabels)return {labels:[],size,paths};
  const key=[!!d.byLevel,d.step,d.major,cfg.topoOnly,cfg.markEvery,cfg.markDensity,cfg.markFont,cfg.markPeaks,
    cfg.markMin,cfg.markLimit,cfg.markBalance,cfg.markCurve,cfg.markLeaders,cfg.topoMinorWidth,cfg.topoMajorWidth,
    cfg.topoFit,$("weight").value,$("taper").value].join("|");
  const source=d.byLevel||d.paths;
  if(!markCache||markCache.source!==source||markCache.key!==key||markCache.rivers!==model.rivers){
    const room=contourIndex(d,paths);
    markCache={key,source,rivers:model.rivers,room,base:autoMarks(d,paths,size,room)};
  }
  const labels=applyManualMarks(d,paths,markCache.base,size);
  for(const l of labels){
    l.glyphs=glyphsFor(l,size);
    // Respect explicit pins, but never erase other lines for a forced pin.
    if(l.pin!=null&&l.type==="line"&&!l.detached)l.tight=!markCache.room.clear(l,size);
  }
  return {labels,size,paths,room:markCache.room};
}
