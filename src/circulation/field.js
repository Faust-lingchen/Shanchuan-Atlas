"use strict";
// A diagnostic surface model on an independent grid. x points east, y south.
// All speeds are dimensionless. The input grids belong to the message clone.
function connectedSea(mask,w,h) {
  const sea=new Uint8Array(w*h), queue=new Uint32Array(w*h);
  let head=0,tail=0;
  function push(i){ if(!mask[i]&&!sea[i]){sea[i]=1;queue[tail++]=i;} }
  for(let i=0;i<w;i++){push(i);push(i+(h-1)*w);}
  for(let i=0;i<w*h;i+=w){push(i);push(i+w-1);}
  while(head<tail){
    const i=queue[head++],x=i%w;
    if(x)push(i-1);
    if(x<w-1)push(i+1);
    if(i>=w)push(i-w);
    if(i<w*(h-1))push(i+w);
  }
  return sea;
}

function solveFlow({mask,meters,w,h,lat=0,latN,latS,season=0,monsoon=35,current=0,turn=0,terrain=85}) {
  const bounds={lat,latN,latS};
  const sea=connectedSea(mask,w,h);
  const size=Math.max(w,h), target=Math.min(size,196);
  const nx=Math.max(12,Math.round(target*w/size)),ny=Math.max(12,Math.round(target*h/size));
  const n=nx*ny,sx=w/nx,sy=h/ny,zero=()=>new Float32Array(n);
  const land=zero(),height=zero(),wet=new Uint8Array(n),latitude=zero();
  const clamp=(a,l=0,r=1)=>Math.max(l,Math.min(r,a));
  for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
    const i=y*nx+x, start=Math.floor(x*sx),end=Math.floor((x+1)*sx);
    let count=0,ocean=0;
    for(let b=Math.floor(y*sy);b<Math.floor((y+1)*sy);b++){
      for(let a=start;a<end;a++){
        const j=b*w+a;
        land[i]+=mask[j];ocean+=sea[j];height[i]+=Math.min(6000,meters[j]);count++;
      }
    }
    land[i]/=count||1;height[i]/=(count||1)*2000;
    wet[i]=ocean>.55*count && sea[Math.floor((y+.5)*sy)*w+Math.floor((x+.5)*sx)] ? 1:0;
    latitude[i]=flowLatitude(bounds,y+.5,ny);
  }
  // Separable smoothing keeps the coastline gradient distinct from mountain relief.
  function smooth(src,r){
    const a=zero(),b=zero();
    for(let pass=0;pass<2;pass++){
      for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
        let t=0;
        for(let k=-r;k<=r;k++)t+=src[y*nx+clamp(x+k,0,nx-1)];
        a[y*nx+x]=t/(2*r+1);
      }
      for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
        let t=0;
        for(let k=-r;k<=r;k++)t+=a[clamp(y+k,0,ny-1)*nx+x];
        b[y*nx+x]=t/(2*r+1);
      }
      src=b;
    }
    return b;
  }
  const broad=smooth(land,Math.max(2,Math.round(target/28))), hills=smooth(height,1);
  const zonalStress=new Float64Array(ny);
  const wx=zero(),wy=zero(),tx=zero(),ty=zero(),rad=Math.PI/180;
  const rot=turn*rad,c=Math.cos(rot),s=Math.sin(rot);
  const bell=(a,b,d)=>Math.exp(-((a-b)**2)/(d*d));
  for(let i=0;i<n;i++){
    const x=i%nx, l=x?i-1:i, r=x<nx-1?i+1:i, t=i>=nx?i-nx:i, b=i<n-nx?i+nx:i;
    const phi=latitude[i], shifted=phi-season*6, ab=Math.abs(shifted);
    // Trades, westerlies and polar easterlies with continuous transitions.
    const west=bell(ab,45,13),trade=bell(ab,15,14),pole=bell(ab,76,15);
    const zonal=1.2*west-.93*trade-.65*pole;
    const cross=Math.tanh(shifted/6)*(.48*trade-.48*west+.26*pole);
    const mon=season*Math.tanh(phi/9)*monsoon*.01*14;
    let u=zonal*c-cross*s+mon*(broad[r]-broad[l]);
    let v=zonal*s+cross*c+mon*(broad[b]-broad[t]);
    const gx=(hills[r]-hills[l])*.5, gy=(hills[b]-hills[t])*.5;
    const along=(u*gx+v*gy)/(.008+gx*gx+gy*gy);
    const relief=terrain*.01,drag=1/(1+.15*land[i]+.45*relief*hills[i]);
    u=(u-relief*along*gx*.93)*drag;
    v=(v-relief*along*gy*.93)*drag;
    wx[i]=u;wy[i]=v;
    // Surface stress uses planetary winds, never the terrain-perturbed display wind.
    // Limit the seasonal migration of the oceanic belts and spread the monsoon
    // anomaly over several ocean cells before taking its curl. tx/ty store
    // the perturbation. The zonal part is integrated exactly below.
    const belt=Math.abs(phi-2*season);
    const drift=Math.tanh((belt-27.5)/7)*Math.tanh((62-belt)/7);
    const background=drift*(.86+.14*bell(belt,44,15))*(.7+.3*c);
    const seaMonsoon=.21*mon;
    const east=seaMonsoon*(broad[r]-broad[l]);
    const south=seaMonsoon*(broad[b]-broad[t]);
    const stressScale=.5+.5*Math.abs(background);
    tx[i]=east*stressScale;
    ty[i]=(south+.2*s*east)*stressScale;
    if(!x)zonalStress[Math.floor(i/nx)]=background;
  }
  // The face stress is the imposed zonal transport. Integrating it makes the
  // discrete curl of the zonal stress exactly -Dyy(psiBg), including at the jets.
  const psiBg=new Float64Array(ny);
  for(let y=1;y<ny;y++)psiBg[y]=psiBg[y-1]+.5*(zonalStress[y-1]+zonalStress[y]);
  const curl=zero();
  for(let y=1;y<ny-1;y++)for(let x=1;x<nx-1;x++){
    const i=y*nx+x;
    curl[i]=.5*(ty[i+1]-ty[i-1]-tx[i+nx]+tx[i-nx]);
  }
  const anomaly=smooth(curl,Math.max(2,Math.round(target/36)));
  const {psi,convergence}=oceanStreamfunction(nx,ny,wet,latitude,psiBg,anomaly);
  const ux=zero(),uy=zero(),heat=zero(),thermal=zero(),magnitude=[];
  for(let i=0;i<n;i++)if(wet[i]){
    const x=i%nx,y=Math.floor(i/nx);
    // One-sided differences at OPEN faces, zero normal velocity only at solid faces.
    const l=x?i-1:i,r=x<nx-1?i+1:i,t=y?i-nx:i,b=y<ny-1?i+nx:i;
    if(wet[l]&&wet[r])ux[i]=(psi[b]-psi[t])/(y&&y<ny-1?2:1);
    if(wet[t]&&wet[b])uy[i]=(psi[l]-psi[r])/(x&&x<nx-1?2:1);
    magnitude.push(Math.hypot(ux[i],uy[i]));
  }
  magnitude.sort((a,b)=>a-b);
  const scale=Math.max(.08,magnitude[Math.floor(magnitude.length*.95)]||0);
  for(let i=0;i<n;i++){ux[i]/=scale;uy[i]/=scale;}
  const field={w,h,nx,ny,...bounds,wx,wy,ux,uy,heat,thermal,wet,sea,convergence};
  const temp=phi=>28-48*Math.sin((clamp(phi,-90,90)-4*season)*rad)**2;
  for(let i=0;i<n;i++)if(wet[i]){
    const phi=latitude[i],upstream=sourceLatitude(field,i,zonalStress,scale);
    // The unbiased anomaly drives the climate module. The existing coastal
    // setting can tint a marginal current, but cannot reverse its direction.
    thermal[i]=temp(upstream)-temp(phi);
    heat[i]=currentHeat(ux[i],uy[i],phi,thermal[i]+current*.025);
  }
  return field;
}

// One equipotential per connected dry component. The coastline average counts
// exposed faces, so an inland lake or an inland mountain gets no extra weight.
function coastConstants(nx,ny,wet,background,regional=null){
  const seen=new Uint8Array(wet.length),queue=new Int32Array(wet.length);
  const coast=new Float64Array(wet.length);
  const small=new Uint8Array(wet.length);
  const minArea=Math.max(4,Math.ceil(nx*ny*.0012));
  for(let start=0;start<wet.length;start++){
    if(wet[start]||seen[start])continue;
    let tail=1,sum=0,faces=0,local=0;
    queue[0]=start;seen[start]=1;
    function visit(i,j){
      if(wet[j]){
        // Faces aligned with the jet (zonal coasts) represent the northern
        // and southern transport limits. Weight them by the available transport.
        const y=Math.floor(i/nx);
        const speed=Math.abs(background[Math.min(ny-1,y+1)]-background[Math.max(0,y-1)])*.5;
        const weight=(Math.abs(i-j)===1?1:2)*(.08+speed*speed);
        sum+=weight*.5*(background[y]+background[Math.floor(j/nx)]);
        if(regional)local+=weight*.5*(regional[i]+regional[j]);
        faces+=weight;
      }else if(!seen[j]){seen[j]=1;queue[tail++]=j;}
    }
    for(let k=0;k<tail;k++){
      const i=queue[k],x=i%nx;
      if(x)visit(i,i-1);
      if(x<nx-1)visit(i,i+1);
      if(i>=nx)visit(i,i-nx);
      if(i<wet.length-nx)visit(i,i+nx);
    }
    // An islet below the coarse resolution must not pin a coastal jet to
    // the undisturbed offshore level. Use the coarse regional background there.
    const islet=tail<minArea;
    const constant=(sum+(islet?local:0))/Math.max(1,faces);
    for(let k=0;k<tail;k++){
      coast[queue[k]]=constant;
      small[queue[k]]=islet;
    }
  }
  return {coast,small};
}

// Screen coordinates: u=psi_y, v=-psi_x. Solve -lap(psi)-beta*psi_x=curl(tau).
// Subtract the exact zonal solution. This leaves only the smooth monsoon curl
// and each island's boundary anomaly. Open water relaxes to psiBg. Positive
// beta gives an exp(-beta*x) western layer, in BOTH hemispheres.
function oceanStreamfunction(nx,ny,wet,latitude,psiBg,forcing){
  const boundary=coastConstants(nx,ny,wet,psiBg),small=boundary.small;
  let coast=boundary.coast;
  function solve(width,height,previous){
    const dx=(nx-1)/(width-1),dy=(ny-1)/(height-1);
    const X=1/(dx*dx),Y=1/(dy*dy),diag=2*(X+Y);
    const q=new Float64Array(width*height),rhs=new Float64Array(q.length);
    // 0 = solid, 1 = interior unknown, 2 = open edge.
    const free=new Uint8Array(q.length),beta=new Float64Array(height);
    // For q=psi-psiBg, use weak Robin radiation q_edge=r*q_inner.
    // It transmits a coastal anomaly out of frame without squeezing the entire
    // background transport through a narrow gap at the top/bottom of the crop.
    const rw=1/(1+dx*1.6/ny),re=1/(1+dx*6/ny),ry=1/(1+dy*3/ny);
    const fine=!!previous;
    for(let y=0;y<height;y++){
      const row=Math.round(y*dy);
      beta[y]=Math.min(.41,17/ny)*Math.cos(latitude[row*nx]*Math.PI/180)/(2*dx);
      for(let x=0;x<width;x++){
        const i=x+y*width,k=Math.round(x*dx)+row*nx;
        if(!wet[k]&&(fine||!small[k])){q[i]=coast[k]-psiBg[row];continue;}
        if(!x||!y||x===width-1||y===height-1){free[i]=2;continue;}
        free[i]=1;rhs[i]=forcing[k];
        if(fine)q[i]=previous[i];
      }
    }
    // Eliminate open neighbours from the stencil. Keep their coefficients
    // on the diagonal so the residual covers exactly the radiation problem.
    const diagonal=new Float64Array(q.length);
    for(let y=1;y<height-1;y++)for(let i=y*width+1;i<(y+1)*width-1;i++){
      diagonal[i]=diag-(free[i-1]===2?(X-beta[y])*rw:0)-(free[i+1]===2?(X+beta[y])*re:0)
        -(free[i-width]===2?Y*ry:0)-(free[i+width]===2?Y*ry:0);
    }
    // Estimate SOR damping from the symmetrized zonal stencil. Verify the full
    // residual after each batch, not just the update size of one grid point.
    const mid=beta[height>>1];
    const rho=(Math.sqrt(X*X-mid*mid)*Math.cos(Math.PI/(width-1))+Y*Math.cos(Math.PI/(height-1)))/(X+Y);
    const omega=Math.min(1.955,2/(1+Math.sqrt(1-rho*rho)));
    const tolerance=fine?1e-5:5e-5;
    let residual=Infinity,sweeps=0;
    while(sweeps<2600&&residual>tolerance){
      for(let pass=0;pass<9;pass++){
        const check=pass===8;
        if(check)residual=0;
        for(let y=1;y<height-1;y++){
          const west=X-beta[y],east=X+beta[y];
          for(let i=y*width+1;i<(y+1)*width-1;i++)if(free[i]){
            const divisor=diagonal[i];
            const r=west*q[i-1]+east*q[i+1]+Y*(q[i-width]+q[i+width])+rhs[i]-divisor*q[i];
            if(check)residual=Math.max(residual,Math.abs(r));
            else q[i]+=omega*r/divisor;
          }
        }
      }
      sweeps+=8;
    }
    for(let y=1;y<height-1;y++){
      const l=y*width,r=l+width-1;
      if(free[l]===2)q[l]=rw*q[l+1];
      if(free[r]===2)q[r]=re*q[r-1];
    }
    for(let x=0;x<width;x++){
      const b=x+(height-1)*width;
      if(free[x]===2)q[x]=ry*q[x+width];
      if(free[b]===2)q[b]=ry*q[b-width];
    }
    return {q,width,dx,dy,stats:{sweeps,residual}};
  }
  const coarse=solve(Math.ceil(nx/2),Math.ceil(ny/2));
  const initial=new Float64Array(nx*ny);
  for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
    const p=coarse.q,m=coarse.width,a=x/coarse.dx,b=y/coarse.dy;
    const j=Math.min(m-2,Math.floor(a)),l=Math.min(p.length/m-2,Math.floor(b));
    const fx=a-j,fy=b-l,t=j+l*m;
    initial[x+y*nx]=(1-fy)*((1-fx)*p[t]+fx*p[t+1])+fy*((1-fx)*p[t+m]+fx*p[t+m+1]);
  }
  if(small.includes(1))coast=coastConstants(nx,ny,wet,psiBg,initial).coast;
  const fine=solve(nx,ny,initial);
  const psi=fine.q;
  for(let i=0;i<psi.length;i++)psi[i]+=psiBg[Math.floor(i/nx)];
  return {psi,convergence:{coarse:coarse.stats,fine:fine.stats}};
}

// Backtrack without sampling through dry cells. Outside the chart, continue
// the exiting parcel while relaxing its velocity to the zonal background.
function sourceLatitude(f,i,bands,scale){
  const {nx,ny,wet,ux,uy}=f;
  let x=i%nx,y=Math.floor(i/nx),u=ux[i],v=uy[i],outside=false;
  const steps=Math.max(12,Math.round(ny*.19));
  for(let k=0;k<steps;k++){
    if(outside){
      const row=Math.min(ny-1,Math.max(0,Math.round(y)));
      u+=.22*(bands[row]/scale-u);v*=.78;
    }else{
      const a=Math.min(nx-2,Math.floor(x)),b=Math.min(ny-2,Math.floor(y));
      const j=a+nx*b,px=x-a,py=y-b;
      const l=(1-px)*(1-py),r=px*(1-py),bl=(1-px)*py,br=px*py;
      if(l*wet[j]+r*wet[j+1]+bl*wet[j+nx]+br*wet[j+nx+1]<.5)break;
      u=l*ux[j]+r*ux[j+1]+bl*ux[j+nx]+br*ux[j+nx+1];
      v=l*uy[j]+r*uy[j+1]+bl*uy[j+nx]+br*uy[j+nx+1];
    }
    const speed=Math.hypot(u,v);
    if(speed<.012)break;
    const dt=.7/Math.max(.34,speed);
    x-=u*dt;y-=v*dt;
    outside=outside||x<0||x>nx-1||y<0||y>ny-1;
  }
  return flowLatitude(f,y+.5,ny);
}

// Classification uses both advected temperature and the local meridional
// direction. A strictly zonal jet is neutral, even under an imposed warm bias.
function currentHeat(u,v,phi,anomaly){
  const speed=Math.hypot(u,v);
  if(speed<.018)return 0;
  const poleward=-v*Math.sign(phi)/speed;
  const sign=Math.sign(poleward),ratio=Math.abs(poleward);
  const transported=Math.max(0,sign*anomaly);
  return sign*Math.min(9,Math.min(1,ratio/.24)*(1.12+.73*transported)+.55*ratio);
}

// Classify EDGES, then share the split vertex. The moving mean suppresses
// isolated thermal flips; the final geometric check is never smoothed away.
function splitCurrent(f,points){
  const n=points.length-1,edges=[],kinds=new Int8Array(n);
  const latitude=y=>flowLatitude(f,y,f.h);
  for(let i=0;i<n;i++){
    const [x,y]=points[i],[X,Y]=points[i+1];
    const m=sampleFlow(f,(x+X)*.5,(y+Y)*.5,false);
    const p=latitude(y),q=latitude(Y);
    const sense=p*q>0?Math.sign(Math.abs(q)-Math.abs(p)):0;
    edges.push({sense,speed:m?.speed||0,heat:m?.heat||0});
  }
  for(let i=0;i<n;i++){
    const {sense,heat}=edges[i];
    if(!sense||heat*sense<=0)continue;
    let total=0,weights=0;
    for(let j=Math.max(0,i-2);j<=Math.min(n-1,i+2);j++){
      const weight=3-Math.abs(j-i);
      total+=weight*edges[j].heat;weights+=weight;
    }
    if(total*sense>weights&&heat*sense>.65)kinds[i]=sense;
  }
  // Very short coloured excursions are neutral connectors, not new currents.
  for(let i=0;i<n;){
    let j=i+1;while(j<n&&kinds[j]===kinds[i])j++;
    if(j-i<7)kinds.fill(0,i,j);
    i=j;
  }
  const segments=[];
  for(let i=0;i<n;){
    const sign=kinds[i];
    let j=i,sum=0,peak=0,heat=0;
    while(j<n&&kinds[j]===sign){
      const edge=edges[j++];
      sum+=edge.speed;peak=Math.max(peak,edge.speed);heat+=edge.heat;
    }
    const speed=.6*sum/(j-i)+.4*peak;
    segments.push({points:points.slice(i,j+1),kind:sign>0?"warm":sign<0?"cold":"neutral",
      heat:sign*Math.max(1.01,Math.abs(heat)/(j-i)),speed});
    i=j;
  }
  return segments;
}

// Deterministic, bidirectional midpoint traces with a spatial occupancy grid.
function traceFlow(f,wind,density){
  const {w,h,sea}=f, unit=Math.max(w,h)/1514;
  const gap=unit*(wind?116:106)*Math.sqrt(100/density), cell=gap*(wind ? .27:.44);
  const cols=Math.ceil(w/cell),rows=Math.ceil(h/cell),used=new Array(cols*rows);
  const bin=(x,y)=>Math.floor(y/cell)*cols+Math.floor(x/cell);
  function blocked(x,y){
    const col=Math.floor(x/cell),row=Math.floor(y/cell);
    for(let v=Math.max(0,row-1);v<=Math.min(rows-1,row+1);v++)
      for(let u=Math.max(0,col-1);u<=Math.min(cols-1,col+1);u++){
        const points=used[v*cols+u];
        if(points?.some(([a,b])=>(x-a)**2+(y-b)**2<cell*cell))return true;
      }
    return false;
  }
  const enough=v=>v&&v.speed>(wind ? .105:.057);
  const paths=[], seeds=[], step=unit*4;
  // Prevent a path from stepping over a thin island between model cells.
  function waterSegment(x,y,X,Y){
    // Walk every grid edge touched by the segment, including diagonal corners.
    let a=Math.floor(x),b=Math.floor(y);
    const endX=Math.floor(X),endY=Math.floor(Y),sx=Math.sign(X-x),sy=Math.sign(Y-y);
    const dx=Math.abs(X-x),dy=Math.abs(Y-y);
    while(a!==endX||b!==endY){
      const tx=a===endX?Infinity:Math.abs(a+(sx>0?1:0)-x)*dy;
      const ty=b===endY?Infinity:Math.abs(b+(sy>0?1:0)-y)*dx;
      if(tx===ty&&(!sea[b*w+a+sx]||!sea[(b+sy)*w+a]))return false;
      if(tx<=ty)a+=sx;
      if(ty<=tx)b+=sy;
      if(!sea[b*w+a])return false;
    }
    return true;
  }
  function extend(x,y,sign,steps,opposite=[]){
    const line=[];
    for(let k=0;k<steps;k++){
      const a=sampleFlow(f,x,y,wind);if(!enough(a))break;
      const dt=sign*step/a.speed;
      const mid=sampleFlow(f,x+a.u*dt*.5,y+a.v*dt*.5,wind);
      if(!enough(mid))break;
      const X=x+mid.u*sign*step/mid.speed,Y=y+mid.v*sign*step/mid.speed;
      if(X<3*unit||Y<3*unit||X>=w-3*unit||Y>=h-3*unit||blocked(X,Y))break;
      if(!wind&&!waterSegment(x,y,X,Y))break;
      if(k>4){
        const near=([a,b])=>(a-X)**2+(b-Y)**2<(step*4)**2;
        let loop=opposite.some(near);
        for(let m=0;m<line.length-4&&!loop;m++)loop=near(line[m]);
        if(loop)break;
      }
      line.push([X,Y]);x=X;y=Y;
    }
    return line;
  }
  // A fast point next to a cape is not necessarily a major route. Rank
  // candidates by a short bidirectional pilot trace before reserving space.
  function priority(x,y,v){
    if(wind)return v.speed;
    let reach=0;
    for(const dir of [-1,1]){
      let a=x,b=y;
      for(let k=0;k<24;k++){
        const vel=sampleFlow(f,a,b,false);
        if(!enough(vel))break;
        const dt=dir*step*3/vel.speed;
        a+=vel.u*dt;b+=vel.v*dt;
        reach+=Math.min(1.3,.6+vel.speed);
      }
    }
    return Math.sqrt(Math.min(1.6,v.speed))*(6+reach);
  }
  const pitch=gap*(wind ? .8:.43);
  for(let j=0;j*pitch<h;j++)for(let k=0;k*pitch<w;k++){
    const x=(k+.38+(j%2)*.4+.11*Math.sin(23*k+19*j))*pitch;
    const y=(j+.45+.14*Math.cos(27*k-13*j))*pitch;
    const v=sampleFlow(f,x,y,wind);
    if(enough(v)&&(wind||v.speed>.15))seeds.push({x,y,v,score:priority(x,y,v)});
  }
  seeds.sort((a,b)=>b.score-a.score);
  for(const {x,y,v} of seeds){
    if(blocked(x,y))continue;
    const count=wind?Math.round(3+4*Math.min(v.speed,1.5)):Math.round(100+91*Math.min(v.speed,1.3));
    const back=extend(x,y,-1,count).reverse();
    const points=[...back,[x,y],...extend(x,y,1,count,back)];
    if(points.length<(wind?7:30))continue;
    if(!wind){
      let span=0;
      for(const [X,Y] of points)span=Math.max(span,(X-x)**2+(Y-y)**2);
      if(span<(unit*72)**2)continue;
      const [X,Y]=points[0],[endX,endY]=points.at(-1);
      if((X-endX)**2+(Y-endY)**2<(unit*64)**2&&points.length<90)continue;
    }
    for(const [X,Y] of points)(used[bin(X,Y)]??=[]).push([X,Y]);
    if(wind){
      const m=sampleFlow(f,...points[Math.floor(points.length/2)],true)||v;
      paths.push({points,heat:0,speed:m.speed});
    }else paths.push(...splitCurrent(f,points));
  }
  return paths;
}
if(typeof self!=="undefined")self.onmessage=({data})=>{
  const f=solveFlow(data);
  const wind=traceFlow(f,true,data.density),ocean=traceFlow(f,false,data.density);
  self.postMessage({f,wind,ocean},Object.values(f).filter(ArrayBuffer.isView).map(a=>a.buffer));
};
