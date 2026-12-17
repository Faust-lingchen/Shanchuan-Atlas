// User-traced compression fronts and rifts. The direction controls which
// side moves over the boundary. Angle is clockwise from geographic north.
function applyFaults(fields,cfg,noise) {
  const {cells:c,points:p,spacing}=grid;
  const angle=cfg.bearing*Math.PI/180, ux=Math.sin(angle),uy=-Math.cos(angle);
  for(const key of ['collision','rift']){
    const f=fields[key];if(!f)continue;
    let sources=[], owner=new Int32Array(c.i.length).fill(-1);
    for(const i of c.i) if(f[i]>.025&&c.h[i]>=20){owner[i]=i;sources.push(i);}
    for(const i of sources){
      const root=owner[i], [x,y]=p[root];
      for(const j of c.c[i]){
        if(c.h[j]<20||owner[j]>=0)continue;
        if(Math.hypot(p[j][0]-x,p[j][1]-y)>105)continue;
        owner[j]=root; sources.push(j);
      }
    }
    for(const i of sources){
      const j=owner[i], [x,y]=p[i], dx=x-p[j][0],dy=y-p[j][1],d=Math.hypot(dx,dy);
      const facing=(ux*dx+uy*dy)/Math.max(spacing,d);
      const n=noise(x/49,y/46), width=31+facing*15+n*6;
      const bend=1+.16*n+.14*noise(y/12,x/14);
      let dh=key==='collision' ? (42*bell3(d/width)+12*bell3((d-width*1.4)/14))*bend
          : -23*bell3(d/15)+11*bell3((d-29)/17)*bend*(1+facing*.55);
      c.h[i]=minmax(Math.round(c.h[i]+dh*f[j]),20,97);
    }
  }
}
// Transport atmospheric moisture beyond the first coast. A spatially
// smoothed secondary supply comes from recycled continental moisture.
function regionalRain(cfg,fields,pix,sea,scale,noise){
  const c=grid.cells,values=c.prec;
  // Read all neighbours from the same unrounded seasonal field. The final
  // grid is also consumed by the lake, erosion and river solvers.
  const result=new Uint8Array(values.length);
  for(const i of c.i){
    if(c.h[i]<20){result[i]=minmax(Math.round(values[i]),0,255);continue;}
    const [x,y]=grid.points[i], d=sea[pix[i]]*scale;
    const dry=1-.97*(fields.dry?.[i]||0);
    const wet=1+.7*(fields.wet?.[i]||0);
    const moisture=(.78+.38*noise(x/200+40,y/200)+.17*noise(x/84,y/84))*
      (cfg.rain/100)*(.35+.65*ease3((c.temp[i]+15)/24));
    const inland=1-Math.exp(-d/43);
    const avg=c.c[i].reduce((s,j)=>s+(c.h[j]<20?values[i]:values[j]),0)/Math.max(1,c.c[i].length);
    // Keep a partial continental source, with less recycling in the rain shadow.
    const available=.85+.15*values[i]/(values[i]+4);
    const recycle=moisture*(1.65+inland*5.7)*available*(cfg.runoff/100)*dry*wet;
    const supply=(values[i]*.84+avg*.16)*(.69+.16*inland)+recycle;
    result[i]=minmax(Math.round(supply),0,255);
  }
  c.prec=result;
}
// Accumulation uses the floating-point runoff in the packed graph. A
// saturating response avoids oversized lowland canyons. Draw banks around
// the final meander path and taper the incision along the floodplain.
function incise(elev,rivers,w,h,scale,cfg){
  const strength=cfg.erosion/12;
  if(!strength)return;
  const cut=new Uint8Array(elev.length);
  for(const r of rivers){
    if(r.delta)continue;
    for(let k=1;k<r.path.length;k++){
      const [x,y]=r.path[k-1],[u,v]=r.path[k],dx=u-x,dy=v-y,len=dx*dx+dy*dy||1;
      const width=(2.7+Math.min(11,Math.sqrt(r.flux[k]/19)))/scale;
      for(let b=Math.max(0,Math.floor(Math.min(y,v)-width));b<=Math.min(h-1,Math.max(y,v)+width);b++)
        for(let a=Math.max(0,Math.floor(Math.min(x,u)-width));a<=Math.min(w-1,Math.max(x,u)+width);a++){
          const i=b*w+a;if(!elev[i])continue;
          const t=sat3(((a-x)*dx+(b-y)*dy)/len);
          const d=Math.hypot(a-x-dx*t,b-y-dy*t)/width;
          if(d>=1) continue;
          const amount=Math.min(24,(1.5+elev[i]*.095)*Math.sqrt(strength));
          cut[i]=Math.max(cut[i],Math.round(amount*(1-d)**1.65));
        }
    }
  }
  for(let i=0;i<elev.length;i++)if(cut[i])elev[i]=Math.max(1,elev[i]-cut[i]);
}
