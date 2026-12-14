"use strict";
// Diagnostic perturbations, independent of terrain generation and river routing.
// Distances are fractions of the image extent. Rain keeps the map's relative units.
function climateTransport(f,meters,spec,baseSeason){
  const {nx,ny,w,h,wet,wx,wy,heat,ux,uy}=f;
  const n=nx*ny,grid=()=>new Float32Array(n);
  const landZ=grid(),oceanHeat=grid(),near=grid(),seaT=grid(),z=grid();
  const dT=grid(),factor=grid(),shower=grid(),reach=grid();
  const clamp=(x,l,h)=>Math.min(h,Math.max(l,x));
  const scale=Math.max(nx,ny)/196, gain=spec.strength/100;
  const relief=spec.terrain/100;
  const cell=(x,y)=>clamp(x,0,nx-1)+nx*clamp(y,0,ny-1);
  for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
    const k=i+j*nx;
    if(wet[k]){
      // The legacy current offset is already part of the reference temperature.
      const speed=Math.min(1,Math.hypot(ux[k],uy[k])*2);
      oceanHeat[k]=clamp(f.thermal?.[k]??(heat[k]-spec.current*.025),-6,6)*speed;
      continue;
    }
    let sum=0,samples=0;
    for(let y=Math.floor(j*h/ny);y<Math.floor((j+1)*h/ny);y++)
      for(let x=Math.floor(i*w/nx);x<Math.floor((i+1)*w/nx);x++){
        const alt=meters[y*w+x];if(alt>0){sum+=alt;samples++;}
      }
    landZ[k]=sum/Math.max(1,samples);
  }
  // Extend marine heat anomalies a short distance inland even under offshore winds.
  // Only open water can supply heat or moisture, never an enclosed lake.
  const radius=Math.max(2,Math.ceil(10*scale));
  const kernel=[];
  for(let y=-radius;y<=radius;y++)for(let x=-radius;x<=radius;x++){
    const distance=Math.hypot(x,y);
    if(distance<=radius)kernel.push([x,y,Math.exp(-.5*(distance/(radius*.47))**2)]);
  }
  for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
    const i=x+y*nx;
    z[i]=landZ[i]*.5+.125*(landZ[cell(x-1,y)]+landZ[cell(x+1,y)]+landZ[cell(x,y-1)]+landZ[cell(x,y+1)]);
    let count=0,total=0,weighted=0;
    for(const [dx,dy,q] of kernel){
      const a=x+dx,b=y+dy;
      if(a<0||b<0||a>=nx||b>=ny)continue;
      total+=q;
      const k=a+b*nx;
      if(wet[k]){count+=q;weighted+=oceanHeat[k]*q;}
    }
    near[i]=Math.min(1,2*count/total);
    seaT[i]=weighted/Math.max(.0001,count);
  }
  function sample(a,x,y){
    const i=Math.floor(x),j=Math.floor(y),p=x-i,q=y-j;
    return (a[cell(i,j)]*(1-p)+a[cell(i+1,j)]*p)*(1-q)+
      (a[cell(i,j+1)]*(1-p)+a[cell(i+1,j+1)]*p)*q;
  }
  // Follow trajectories backwards. Integrate moisture lost on successive
  // upwind slopes. A single tall ridge and multiple ridges both cast a shadow.
  for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
    const i=x+nx*y;
    const phi=flowLatitude(spec,y+.5,ny);
    const lat=Math.sin(phi*Math.PI/180);
    const velocity=Math.hypot(wx[i],wy[i]), speed=Math.min(1.3,velocity);
    let a=x,b=y,previous=z[i],lift=0,barrier=0,fetch=0,marine=0,plume=0;
    let hops=0,oceanSteps=0;
    for(let s=0;s<64;s++){
      const u=sample(wx,a,b),v=sample(wy,a,b);
      const norm=Math.hypot(u,v);
      if(norm<.055)break;
      a-=.85*u/norm;b-=.85*v/norm;
      if(a<0||a>=nx||b<0||b>=ny)break;
      const k=Math.round(b)*nx+Math.round(a);
      if(wet[k]){
        if(!oceanSteps){
          fetch=hops/Math.max(.25,scale);
          if(s<4)lift+=previous*(1-s/4);
        }
        oceanSteps++;
        plume+=seaT[k];
        if(oceanSteps>=7)break;
        continue;
      }
      if(oceanSteps)break;
      const upstream=sample(z,a,b);
      if(s<4)lift+=(previous-upstream)*(1-s/4);
      if(s>0)barrier+=Math.max(0,previous-upstream-15)*Math.exp(-s/32);
      previous=upstream;hops++;
    }
    const pass=Math.exp(-relief*barrier/1650);
    if(oceanSteps)marine=Math.exp(-fetch/(12+15*speed))*Math.min(1,.27+.14*oceanSteps);
    const salt=marine*pass;
    reach[i]=salt;
    const coastal=near[i],thermal=(coastal*seaT[i]*.65+salt*plume/Math.max(1,oceanSteps)*.8)/(1+.55*coastal*salt);
    const forcing=clamp(thermal,-5,5);
    const rise=relief*Math.tanh(lift/560)*Math.min(1,speed*1.4);
    const shadow=(1-pass)*Math.min(1,hops/4);
    const seasonal=(spec.season-baseSeason)*lat*(16-9*coastal);
    dT[i]=gain*(seasonal+forcing*Math.exp(-z[i]/2800)-.8*rise);
    const monsoon=(spec.season-baseSeason)*Math.tanh(phi/10)*spec.monsoon/100;
    const moisture=.34*salt*speed+.115*forcing+.34*monsoon*(.32+.68*salt);
    const mountain=rise*(.27+.51*salt)-.43*shadow;
    factor[i]=1+gain*clamp(moisture+mountain-.09*(1-coastal)*(1-salt),-.78,1.25);
    shower[i]=gain*(Math.max(0,rise)*salt*5+.7*salt*speed);
  }
  return {dT,factor,shower,reach,sample};
}

function applyClimate({w,h,mask,meters,temperature,rainfall,climate,spec},flow){
  const f=flow||solveFlow({w,h,mask,meters,...spec});
  const {dT,factor,shower,sample}=climateTransport(f,meters,spec,climate.season||0);
  const t=temperature.slice(),r=rainfall.slice();
  for(let y=0;y<h;y++){
    const b=(y+.5)*f.ny/h-.5;
    for(let x=0,i=y*w;x<w;x++,i++){
      if(!mask[i])continue;
      const a=(x+.5)*f.nx/w-.5;
      t[i]=Math.max(-70,Math.min(48,Math.round(temperature[i]+sample(dT,a,b))));
      r[i]=Math.max(0,Math.min(255,Math.round(rainfall[i]*sample(factor,a,b)+sample(shower,a,b))));
    }
  }
  return {temperature:t,rainfall:r};
}

if(typeof self!=="undefined")self.onmessage=({data})=>{
  try{
    emit("追踪海洋热量与水汽输送");
    const fields=applyClimate(data);
    emit("根据新气候计算生态分区");
    const ecology=buildEcology({...data,...fields,climate:data.ecoClimate});
    const {biome,habitat,ecoSpec}=ecology;
    self.postMessage({result:{...fields,biome,habitat,ecoSpec}},
      [fields.temperature.buffer,fields.rainfall.buffer,biome.buffer,habitat.buffer]);
  }catch(e){self.postMessage({error:"气候联动未完成，原图已保留。",debug:e.stack});}
};

