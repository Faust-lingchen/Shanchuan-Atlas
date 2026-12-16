// Match binary land silhouettes only. This function is also the worker body.
// Source and target are masks in the same fitted pixel grid as districtFit.
function districtCoastFit({source,target,W,H,start},progress=()=>{}){
  const N=W*H,rad=Math.PI/180,ratio=Math.sqrt(start.sx/start.sy);
  if(!Number.isInteger(W)||!Number.isInteger(H)||W<2||H<2||
    source.length!==N||target.length!==N||!(ratio>0))throw Error("Invalid masks");
  // Match moments and stratify samples over the entire shape, not just its
  // largest island. Ignore the frame itself as a coastline.
  function shape(mask,aspect){
    let n=0,edge=0,X=0,Y=0,XX=0,YY=0,XY=0;
    const d=new Uint8Array(N);d.fill(255);
    for(let i=0,y=0;y<H;y++)for(let x=0;x<W;x++,i++){
      if(!mask[i])continue;
      n++;X+=x;Y+=y;XX+=x*x;YY+=y*y;XY+=x*y;
      if((x&&!mask[i-1])||(x+1<W&&!mask[i+1])||(y&&!mask[i-W])||(y+1<H&&!mask[i+W])){
        d[i]=0;edge++;
      }
    }
    if(!n)return {n};
    X/=n;Y/=n;
    const a=(XX/n-X*X)*aspect*aspect,b=(YY/n-Y*Y)/(aspect*aspect);
    const angle=Math.atan2(2*(XY/n-X*Y),a-b)/2;
    const land=new Float64Array(2*Math.min(n,3072)),coast=new Float64Array(2*Math.min(edge,4096));
    // Even sampling with a coprime permutation keeps shorter prefixes useful.
    function samples(out,total,edgeOnly){
      const length=out.length/2;
      let count=0,k=0,stride=1543;
      while(stride>1){
        let a=stride,b=length;while(b)[a,b]=[b,a%b];
        if(a===1)break;
        stride--;
      }
      for(let i=0;i<N&&k<length;i++)if(edgeOnly?d[i]===0:mask[i]){
        if(++count*length<(k+.5)*total)continue;
        const j=2*((k++*stride)%length);
        out[j]=i%W-X;out[j+1]=Math.floor(i/W)-Y;
      }
    }
    samples(land,n,false);samples(coast,edge,true);
    return {mask,n,edge,x:X+.5,y:Y+.5,r:Math.sqrt(a+b),angle,d,land,coast};
  }
  const src=shape(source,ratio);
  if(src.n>N*.995)return {state:"opaque"};
  const dst=shape(target,1);
  const usable=o=>o.n>=Math.max(60,N*.002)&&o.edge>=24&&o.edge/o.n<.55&&o.n<N*.995;
  if(!usable(src)||!usable(dst))return {state:"sparse"};
  progress(12);
  // Two-pass chamfer distance in thirds of a cell, saturated 85 cells
  // offshore. Array storage stays at one byte per pixel per map.
  function distance(d){
    for(let i=0,y=0;y<H;y++)for(let x=0;x<W;x++,i++){
      if(!d[i])continue;
      let v=d[i];
      if(x)v=Math.min(v,d[i-1]+3);
      if(y){
        v=Math.min(v,d[i-W]+3);
        if(x)v=Math.min(v,d[i-W-1]+4);
        if(x+1<W)v=Math.min(v,d[i-W+1]+4);
      }
      d[i]=v;
    }
    for(let i=N-1,y=H-1;y>=0;y--)for(let x=W-1;x>=0;x--,i--){
      if(!d[i])continue;
      let v=d[i];
      if(x+1<W)v=Math.min(v,d[i+1]+3);
      if(y+1<H){
        v=Math.min(v,d[i+W]+3);
        if(x)v=Math.min(v,d[i+W-1]+4);
        if(x+1<W)v=Math.min(v,d[i+W+1]+4);
      }
      d[i]=v;
    }
  }
  function coefficients(p){
    const c=Math.cos(p.a),s=Math.sin(p.a),u=p.s*ratio,v=p.s/ratio;
    return [c*u,s*u,-s*v,c*v,c/u,-s/v,s/u,c/v];
  }
  // Use the target centroid as pivot to decouple translation and angle.
  const now={a:start.angle*rad,s:Math.sqrt(start.sx*start.sy),x:0,y:0};
  const [a,b,c,d]=coefficients(now);
  now.x=start.dx+W/2-dst.x+a*(src.x-W/2)+c*(src.y-H/2);
  now.y=start.dy+H/2-dst.y+b*(src.x-W/2)+d*(src.y-H/2);
  function output(p){
    const [a,b,c,d]=coefficients(p);
    const angle=Math.atan2(Math.sin(p.a),Math.cos(p.a))/rad;
    return {sx:p.s*ratio,sy:p.s/ratio,angle,
      dx:p.x+dst.x-W/2+a*(W/2-src.x)+c*(H/2-src.y),
      dy:p.y+dst.y-H/2+b*(W/2-src.x)+d*(H/2-src.y)};
  }
  // Exact, in-frame intersection over union (IoU) for the two displayed
  // scores. Assess the retained area separately to penalise cropped fits.
  function overlap(p){
    const [,,,,a,b,c,d]=coefficients(p);
    let hits=0,n=0;
    for(let y=0,i=0;y<H;y++){
      const u=.5-dst.x-p.x,v=y+.5-dst.y-p.y;
      const x0=src.x+a*u+c*v,y0=src.y+b*u+d*v;
      for(let x=0;x<W;x++,i++){
        const X=x0+a*x,Y=y0+b*x;
        if(X>=0&&X<W&&Y>=0&&Y<H&&source[(Y|0)*W+(X|0)]){
          n++;if(target[i])hits++;
        }
      }
    }
    return {iou:hits/(dst.n+n-hits),retained:n/(src.n*p.s*p.s)};
  }
  const before=overlap(now).iou;
  if(before===1)return {state:"same",before,after:before};
  if(ratio<.25||ratio>4)return {state:"weak",before};
  distance(src.d);distance(dst.d);
  progress(30);
  function measure(o,q,a,b,c,d,x,y,tol,limit){
    let interior=0,outline=0;
    const land=o.land,coast=o.coast,mask=q.mask,dist=q.d;
    const nl=Math.min(land.length,limit*2),ne=Math.min(coast.length,limit*2);
    const factor=1/(9*tol*tol);
    for(let i=0;i<nl;i+=2){
      const u=land[i],v=land[i+1],X=u*a+v*c+x,Y=u*b+v*d+y;
      if(X>=0&&X<W&&Y>=0&&Y<H&&mask[(Y|0)*W+(X|0)])interior++;
    }
    for(let i=0;i<ne;i+=2){
      const u=coast[i],v=coast[i+1],X=u*a+v*c+x,Y=u*b+v*d+y;
      if(X>=0&&X<W&&Y>=0&&Y<H){
        const z=dist[(Y|0)*W+(X|0)];
        outline+=1/(1+z*z*factor);
      }
    }
    return [interior*2/nl,outline*2/ne];
  }
  function rank(p,tol,limit=512){
    const [a,b,c,d,e,f,g,h]=coefficients(p);
    const [i,u]=measure(src,dst,a,b,c,d,dst.x+p.x,dst.y+p.y,tol,limit);
    const [j,v]=measure(dst,src,e,f,g,h,src.x-e*p.x-g*p.y,src.y-f*p.x-h*p.y,tol/p.s,limit);
    const fill=2*i*j/(i+j||1),coast=(u+v)/2;
    return {...p,score:fill*.43+coast*.57,coast};
  }
  const R=dst.r,tolerance=Math.max(1.5,Math.min(12,R*.012));
  const scale=Math.sqrt(dst.n/src.n),spread=R/src.r,axis=dst.angle-src.angle;
  const seeds=[];
  function add(p){
    if(p.s>=.35&&p.s<=3)seeds.push(rank(p,Math.max(2,.07*R)));
  }
  add(now);
  for(const s of [scale,spread,now.s]){
    for(const a of [axis,axis+Math.PI,now.a])add({x:0,y:0,a,s});
  }
  for(let k=-30;k<30;k++)add({x:0,y:0,a:k*Math.PI/30,s:spread});
  if(!seeds.length)return {state:"weak",before};
  const angular=(p,q)=>Math.abs(Math.atan2(Math.sin(p.a-q.a),Math.cos(p.a-q.a)));
  const chosen=[];
  for(const p of seeds.sort((u,v)=>v.score-u.score)){
    if(!chosen.some(q=>angular(p,q)<.27))chosen.push(p);
    if(chosen.length===5)break;
  }
  // A partial image can bias its centroid. Also start directly from the
  // current manual fit, without moving either centroid first.
  if(now.s>=.35&&now.s<=3)chosen.push(now);
  progress(40);
  function refine(seed){
    let best=seed;
    for(let step=Math.max(1,R/18);step>.09;step/=2){
      const tol=Math.max(1,step*1.9),limit=step<1?2500:700;
      best=rank(best,tol,limit);
      for(let pass=0;pass<5;pass++){
        const previous=best;
        for(const key of ["x","y","a","s"]){
          const p=best,delta=key==="a"?step/R:key==="s"?step/R*p.s:step;
          for(const sign of [-1,1]){
            const trial={...p,[key]:p[key]+sign*delta};
            if(trial.s<.35||trial.s>3)continue;
            const q=rank(trial,tol,limit);
            if(q.score>best.score+1e-8)best=q;
          }
        }
        if(previous===best)break;
      }
    }
    return rank(best,tolerance,4096);
  }
  const fits=chosen.map((p,i)=>{
    const fit=refine(p);progress(40+Math.round(49*(i+1)/chosen.length));return fit;
  }).sort((p,q)=>q.score-p.score);
  const best=fits[0],other=fits.find(p=>angular(p,best)>.18||Math.hypot(p.x-best.x,p.y-best.y)>.08*R);
  const {iou:after,retained}=overlap(best);
  const info={before,after,coast:best.coast};
  if(after<.8||best.coast<.48||retained<.79||after<before-.00001)
    return {state:"weak",...info};
  if(after<=before+.00001)return {state:"same",...info};
  if(other&&best.score-other.score<.025)return {state:"ambiguous",...info};
  const t=output(best);
  if(Math.abs(t.dx)>2*W||Math.abs(t.dy)>2*H||Math.max(t.sx,t.sy)>20||Math.min(t.sx,t.sy)<.01)
    return {state:"weak",...info};
  return {state:"ready",...info,t};
}

// A new worker belongs to a single preview. Transfer scratch copies only.
function districtCoastWorker(payload,progress,finish){
  const url=URL.createObjectURL(new Blob(["onmessage=e=>postMessage((",districtCoastFit.toString(),
    ")(e.data,value=>postMessage(value)))"],{type:"text/javascript"}));
  let job;
  const cancel=()=>{
    if(job){job.onmessage=job.onerror=null;job.terminate();job=null;}
    URL.revokeObjectURL(url);
  };
  try{
    job=new Worker(url);
    job.onmessage=e=>{
      if(typeof e.data==="number")progress(e.data);
      else{cancel();finish(e.data);}
    };
    job.onerror=()=>{cancel();finish({state:"error"});};
    job.postMessage(payload,[payload.source.buffer,payload.target.buffer]);
  }catch(err){cancel();throw err;}
  return cancel;
}
