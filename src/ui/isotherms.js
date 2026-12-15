// A display field only. The source is signed, and zero is a meaningful land
// temperature. Do not use the elevation extractor's zero-as-water convention.
function temperatureField(raw,land,W,H,smooth){
  const field=new Float32Array(raw.length);
  for(let i=0;i<raw.length;i++)field[i]=land[i]?raw[i]:NaN;
  if(!smooth)return field;
  const radius=clamp(Math.round(Math.max(W,H)/460),1,8);
  const row=new Float32Array(Math.max(W,H));
  // Filter one continuous stretch of land at a time. Even very narrow
  // channels break the window instead of blending opposite shores.
  function pass(length,count,stride,pitch){
    for(let q=0;q<count;q++){
      const base=q*pitch;
      for(let j=0;j<length;j++)row[j]=field[base+j*stride];
      let start=0;
      while(start<length){
        if(Number.isNaN(row[start])){start++;continue;}
        let end=start;
        while(end<length&&!Number.isNaN(row[end]))end++;
        let left=start,right=start,sum=0;
        for(let j=start;j<end;j++){
          while(right<end&&right<=j+radius)sum+=row[right++];
          if(left<j-radius)sum-=row[left++];
          field[base+j*stride]=sum/(right-left);
        }
        start=end;
      }
    }
  }
  for(let round=0;round<2;round++){pass(W,H,1,W);pass(H,W,W,1);}
  return field;
}

function traceIsotherms(raw,land,W,H,step,smooth){
  if(!Number.isInteger(step)||step<=0)throw new RangeError("Invalid temperature interval");
  const z=temperatureField(raw,land,W,H,smooth);
  let low=Infinity,high=-Infinity;
  for(let i=0;i<z.length;i++)if(land[i]){
    low=Math.min(low,raw[i]);high=Math.max(high,raw[i]);
  }
  const levels=[];
  for(let t=Math.ceil(low/step)*step;t<=high;t+=step)levels.push(t);
  // With explicit thresholds marching skips any cell containing NaN:
  // the upper bound of such a cell is NaN. No sea or lake is interpolated.
  const lines=levels.length?marching(z,W,H,step,levels):[];
  return {low,high,lines};
}

// A rotated, padded label box against the actual stroke segments. Only
// the local arc of the labelled path is exempt, never a nearby loop at
// the same temperature or a different part of a folded contour.
function thermalClear(a,room,unit){
  const co=Math.cos(a.angle),si=Math.sin(a.angle),height=10*unit+.55;
  const radius=Math.hypot(a.half,height)+2*unit+.6;
  return !room.visit(a.tx,a.ty,radius,(line,i,p,q)=>{
    const pen=thermalWeight(line.iso)*unit*.5;
    const u=a.half+pen,v=height+pen;
    const x=p[0]-a.tx,y=p[1]-a.ty,dx=q[0]-p[0],dy=q[1]-p[1];
    const X=x*co+y*si,Y=y*co-x*si,D=dx*co+dy*si,E=dy*co-dx*si;
    // Separating axes are the two box axes and the segment normal.
    if(Math.abs(2*X+D)>2*u+Math.abs(D)||Math.abs(2*Y+E)>2*v+Math.abs(E)||
       Math.abs(X*E-Y*D)>u*Math.abs(E)+v*Math.abs(D))return false;
    if(a.detached||line!==a.chain.line)return true;
    const f=clamp(-(x*dx+y*dy)/(dx*dx+dy*dy||1),0,1);
    const s=a.chain.s,delta=Math.abs(s[i]+f*(s[i+1]-s[i])-a.t);
    return (line.closed?Math.min(delta,a.chain.len-delta):delta)>a.half+6*unit+pen;
  });
}
const thermalWeight=t=>t===0?2.7:t%10===0?1.5:1;

function thermalLabels(lines,room,W,H,unit,leaders,land,water){
  const size=15*unit,chosen=[],buckets=new Map(),quota=new Map();
  const pen=document.createElement("canvas").getContext("2d");
  pen.font='bold 100px "Times New Roman",serif';
  function fits(a,offshore=false){
    const {tx:x,ty:y,angle,half}=a;
    const pad=Math.hypot(half,10*unit);
    if(x-pad<50*unit||x+pad>W-6*unit||y-pad<34*unit||y+pad>H-6*unit||
       x-pad<235*unit&&y+pad>H-74*unit)return false;
    if(!thermalClear(a,room,unit))return false;
    if(!land&&!water)return true;
    const onLand=!land||land[Math.floor(y)*W+Math.floor(x)];
    if(!onLand&&!offshore)return false;
    const co=Math.cos(angle),si=Math.sin(angle);
    const steps=Math.ceil(2*half/Math.max(1,1.6*unit));
    for(let j=0;j<=steps;j++)for(let k=-5;k<=5;k++){
      const u=half*(2*j/steps-1),v=k*1.75*unit;
      const idx=Math.floor(x+u*co-v*si)+W*Math.floor(y+u*si+v*co);
      if(land&&land[idx]!==onLand||water&&water[idx]>45)return false;
    }
    return true;
  }
  function blocked(a){
    return chosen.some(b=>Math.hypot(a.tx-b.tx,1.55*(a.ty-b.ty))<(a.iso===b.iso?174:79)*unit||
      Math.hypot(a.x-b.x,a.y-b.y)<(a.iso===b.iso?140:43)*unit||leaderConflict(a,b,size));
  }
  function take(a){
    if(!quota.get(a.chain)||blocked(a))return false;
    chosen.push(a);quota.set(a.chain,quota.get(a.chain)-1);
    return true;
  }
  for(const line of lines){
    const {iso,len}=line;
    // A small freezing loop may be the only 0°C line on a summer map.
    // It is too short for inline text, but can still anchor a leader.
    const short=len<52*unit;
    if(short&&(!leaders||iso!==0))continue;
    const chain=chainOf(line);
    if(!buckets.has(iso)){
      const half=pen.measureText(iso+"°C").width*size/200+3*unit+.6;
      buckets.set(iso,{iso,half,sites:[],anchors:[]});
    }
    const {half,sites,anchors}=buckets.get(iso);
    quota.set(chain,Math.min(8,Math.ceil(len/(380*unit))));
    const n=Math.ceil(len/(10*unit));
    for(let j=0;j<n;j++){
      const t=len*(j+.5)/n,[x,y]=chain.at(t);
      if(x<1||x>=W-1||y<1||y>=H-1)continue;
      const a={x,y,tx:x,ty:y,t,chain,iso,half,angle:0};
      if(leaders&&j%2===0)anchors.push(a);
      if(short||!line.closed&&Math.min(t,len-t)<half+3*unit)continue;
      const A=chain.at(t-half),B=chain.at(t+half),dx=B[0]-A[0],dy=B[1]-A[1];
      const run=Math.hypot(dx,dy);
      if(run<1.86*half||Math.abs(dy)>2*Math.abs(dx))continue;
      const bend=Math.abs((x-A[0])*dy-(y-A[1])*dx)/run;
      if(bend>3.2*unit)continue;
      a.angle=Math.atan2(dx<0?-dy:dy,Math.abs(dx));
      a.score=bend/unit+Math.abs(a.angle)+.4*(1-run/(2*half))+60*unit/len;
      if(fits(a))sites.push(a);
    }
  }
  // Prioritise the freezing line and give each band a chance before
  // repeating labels along the longest curves.
  const order=[...buckets.values()].sort((a,b)=>(b.iso===0)-(a.iso===0)||
    (b.iso%10===0)-(a.iso%10===0)||a.sites.length-b.sites.length);
  // Among short leaders favour a clear route. Count crossed contours
  // once each even where a segment is indexed in two adjacent cells.
  function crossings(a){
    const dx=a.tx-a.x,dy=a.ty-a.y,hit=new Set();
    room.visit((a.x+a.tx)/2,(a.y+a.ty)/2,Math.hypot(dx,dy)/2,(line,i,p,q)=>{
      const px=p[0]-a.x,py=p[1]-a.y,u=q[0]-p[0],v=q[1]-p[1],det=dx*v-dy*u;
      if(!det)return;
      const t=(px*v-py*u)/det,s=(px*dy-py*dx)/det;
      if(t>.015&&t<1&&s>=0&&s<=1)hit.add(line);
    });
    return hit.size;
  }
  function leader(anchors,spans,extra=false){
    const n=Math.min(16,anchors.length);
    let best=null,cost=Infinity;
    for(const span of spans)for(let j=0;j<n;j++){
      const l=anchors[Math.floor((j+.5)*anchors.length/n)];
      for(let k=0;k<16;k++){
        const theta=k*Math.PI/8;
        const a={...l,tx:l.x+Math.cos(theta)*span*size,ty:l.y+Math.sin(theta)*span*size,angle:0,detached:true};
        if(!quota.get(a.chain)||blocked(a)||!fits(a,true))continue;
        const hits=crossings(a);
        if(extra&&hits>4)continue;
        const sea=land&&!land[Math.floor(a.ty)*W+Math.floor(a.tx)];
        const score=span+hits*1.2+(sea?.55:0);
        if(score<cost){cost=score;best=a;}
        if(!hits&&!sea)return take(best);
      }
    }
    return best&&take(best);
  }
  for(const group of order){
    group.sites.sort((a,b)=>a.score-b.score);
    if(!group.sites.some(take)&&leaders)leader(group.anchors,group.iso===0?[1.6,2.2,2.9,3.7,4.6,5.5,6.4]:[1.6,2.2,2.9,3.7,4.6]);
  }
  for(const a of order.flatMap(g=>g.sites).sort((a,b)=>a.score-b.score))take(a);
  // A long, isolated loop can be far from the label of the same
  // temperature on another island. Cover unlabelled areas sparingly.
  if(leaders){
    const spare=order.flatMap(g=>g.anchors).sort((a,b)=>
      (b.iso===0)-(a.iso===0)||(b.iso%10===0)-(a.iso%10===0)||b.chain.len-a.chain.len);
    const tried=new Set();
    let left=Math.ceil(W*H/(78000*unit*unit));
    for(const a of spare){
      if(left<=0||tried.size>=240)break;
      if(!quota.get(a.chain)||chosen.some(b=>Math.hypot(a.x-b.x,a.y-b.y)<(b.iso===a.iso?244:112)*unit))continue;
      const cell=Math.floor(a.x/(32*unit))+128*Math.floor(a.y/(32*unit));
      if(tried.has(cell))continue;
      tried.add(cell);
      if(leader([a],[1.7,2.4,3.2,4.1],true))left--;
    }
  }
  return chosen;
}

function isothermArt(result,W,H,labels,leaders=true,land,water){
  const unit=Math.max(W,H)/1440,fmt=x=>+x.toFixed(2);
  const color=t=>t===0?"#082f59":t<0?"#164e78":"#8c3218";
  const lines=result.lines.filter(l=>l.len>=unit*5),groups=new Map();
  for(const line of lines){
    if(!groups.has(line.iso))groups.set(line.iso,[]);
    groups.get(line.iso).push(isoString(line));
  }
  const room={fit:0,visit:strokeIndex(lines,W,Math.max(8,Math.ceil(unit*15)))};
  const paths=[],tags=[],links=[];
  for(const [t,pieces] of groups){
    paths.push('<g data-celsius="'+t+'"><path d="'+pieces.join("")+'" stroke="'+color(t)+'" stroke-width="'+fmt(thermalWeight(t)*unit)+'"/></g>');
  }
  const placed=labels?thermalLabels(lines,room,W,H,unit,leaders,land,water):[];
  for(const a of placed){
    const {iso,x,y,tx,ty,angle,half,detached}=a,ink=color(iso);
    if(detached){
      const dx=tx-x,dy=ty-y;
      const f=1-Math.min(half/(Math.abs(dx)||1e-6),10*unit/(Math.abs(dy)||1e-6));
      const path='M'+fmt(x)+' '+fmt(y)+'L'+fmt(x+dx*f)+' '+fmt(y+dy*f);
      links.push('<path d="'+path+'" stroke="#fffdf6" stroke-opacity=".8" stroke-width="'+fmt(1.85*unit)+'"/>'+
        '<path d="'+path+'" stroke="#253843" stroke-width="'+fmt(.85*unit)+'"/>'+
        '<circle cx="'+fmt(x)+'" cy="'+fmt(y)+'" r="'+fmt(1.55*unit)+'" fill="'+ink+'" stroke="#fffdf6" stroke-width="'+fmt(.7*unit)+'"/>');
    }
    tags.push('<text transform="translate('+fmt(tx)+' '+fmt(ty)+') rotate('+fmt(angle*180/Math.PI)+')" fill="'+ink+'"'+
      (detached?' data-callout="1"':'')+' data-anchor-x="'+fmt(x)+'" data-anchor-y="'+fmt(y)+'">'+iso+'°C</text>');
  }
  const markup='<g id="isotherms" fill="none" stroke-linecap="round" stroke-linejoin="round">'+paths.join("")+'</g>'+
    (links.length?'<g id="temperature-leaders" fill="none" stroke-linecap="round">'+links.join("")+'</g>':"")+
    '<g id="temperature-labels" font-family="Times New Roman,serif" font-weight="bold" font-size="'+fmt(15*unit)+'" text-anchor="middle" dominant-baseline="central" stroke="#fffdf6" stroke-width="'+fmt(2.2*unit)+'" stroke-linejoin="round" paint-order="stroke">'+tags.join("")+'</g>';
  return {markup,levels:groups.size,room,placed,count:placed.length};
}
