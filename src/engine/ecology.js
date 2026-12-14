// Ecology is a separate, deterministic pass. Never write to any source climate,
// river, height, mask, lock, or annotation field.
function ecoClimate(cfg){
  return {...latitudeBounds(cfg),season:Number(cfg.season)||0,current:Number(cfg.current)||0};
}
function ecoSmooth(field,mask,w,h,radius){
  // Reset on water so that a strait or lake is never a shortcut between
  // climate samples. Two bidirectional passes approximate a smooth kernel.
  const a=Math.exp(-1/Math.max(.4,radius)),b=1-a;
  for(let pass=0;pass<2;pass++){
    for(let y=0;y<h;y++){
      const start=y*w,end=start+w;
      for(let i=start+1;i<end;i++)if(mask[i]&&mask[i-1])field[i]=field[i]*b+field[i-1]*a;
      for(let i=end-2;i>=start;i--)if(mask[i]&&mask[i+1])field[i]=field[i]*b+field[i+1]*a;
    }
    for(let i=w;i<field.length;i++)if(mask[i]&&mask[i-w])field[i]=field[i]*b+field[i-w]*a;
    for(let i=field.length-w-1;i>=0;i--)if(mask[i]&&mask[i+w])field[i]=field[i]*b+field[i+w]*a;
  }
  return field;
}
function ecoRivers(rivers,w,h,mask,meters,scale){
  // Per-channel bank influence. Relief limits its reach onto valley walls.
  const field=new Float32Array(w*h);
  for(const r of rivers){
    const pts=r.path;
    for(let j=1;j<pts.length;j++){
      const [x0,y0]=pts[j-1],[x1,y1]=pts[j];
      const flow=Math.sqrt(Math.max(0,r.flux?.[j]??r.discharge)/1400);
      const power=.34+.66*Math.min(1,flow),radius=Math.max(1.6,(2.1+6.7*power)/scale);
      const dx=x1-x0,dy=y1-y0,len2=dx*dx+dy*dy||1;
      const loY=Math.max(0,Math.floor(Math.min(y0,y1)-radius)),hiY=Math.min(h-1,Math.ceil(Math.max(y0,y1)+radius));
      for(let y=loY;y<=hiY;y++){
        // Only visit a narrow corridor, including for long hand-drawn segments.
        const u0=dy?minmax((y+.5-radius-y0)/dy,0,1):0,u1=dy?minmax((y+.5+radius-y0)/dy,0,1):1;
        const loX=Math.max(0,Math.floor(x0+Math.min(dx*u0,dx*u1)-radius));
        const hiX=Math.min(w-1,Math.ceil(x0+Math.max(dx*u0,dx*u1)+radius));
        for(let x=loX;x<=hiX;x++){
          const i=y*w+x;if(!mask[i]||field[i]>=power)continue;
          const t=minmax(((x+.5-x0)*dx+(y+.5-y0)*dy)/len2,0,1);
          const a=x0+t*dx,b=y0+t*dy,d2=((x+.5-a)**2+(y+.5-b)**2)/(radius*radius);
          if(d2>=1)continue;
          const k=minmax(Math.floor(b),0,h-1)*w+minmax(Math.floor(a),0,w-1);
          if(!mask[k])continue;
          const rise=Math.max(0,meters[i]-meters[k]-10);
          const v=power*(1-d2)**2/(1+rise/52);
          if(v>field[i])field[i]=v;
        }
      }
    }
  }
  return field;
}
function buildEcology({w,h,mask,meters,rivers,temperature,rainfall,climate,ecology}){
  const {latN,latS,season,current}=ecoClimate(climate),n=w*h,unit=1800/Math.max(w,h);
  const params={seed:"314159",warmth:0,moisture:100,banks:100,variation:55,boundary:2,...ecology};
  const noise=roughness("habitat-"+params.seed),strength=params.variation/55;
  const habitat=new Uint32Array(n),biome=new Uint8Array(n);
  emit("连续化温度与降水");
  const rain=ecoSmooth(Float32Array.from(rainfall),mask,w,h,3.7/unit);
  const thermal=ecoSmooth(Float32Array.from(temperature),mask,w,h,2.6/unit);
  // Analytic latitude / altitude trend keeps steep terrain sharp even after editing.
  const coast=(season||current)?distanceField(mask,w,h):null;
  emit("追踪河岸与湿地");
  const banks=params.banks?ecoRivers(rivers,w,h,mask,meters,unit):null;
  const stride=Math.max(1,Math.round(2.6/unit));
  emit("计算森林、草原和高山过渡带");
  for(let y=0;y<h;y++){
    const latitude=latN-(latN-latS)*(y+.5)/h;
    const seaT=latitude>16?25.6-(latitude-16)*51.6/74:latitude< -20?25+(latitude+20)*41/70:28-Math.abs(latitude)*.15;
    const seasonT=season*Math.sin(latitude*Math.PI/180);
    for(let x=0,i=y*w;x<w;x++,i++){
      if(!mask[i])continue;
      const z=meters[i],X=x*unit,Y=y*unit;
      const sea=coast?Math.exp(-coast[i]*unit/125):0;
      const base=seaT-.0065*z+seasonT*(19-11*sea)+current*.05*sea;
      const regional=noise(X/170+75,Y/150+2),valley=noise(X/62+9,Y/54+36);
      const medium=noise(X/21+23,Y/22+6),fine=noise(X/6+5,Y/6+54);
      const variation=strength*(.90*regional+.58*valley+.25*medium+.10*fine);
      const reliefNoise=.17*noise(X/3+5,Y/3+7);
      const t=.76*base+.24*thermal[i]+params.warmth+
        strength*(2.45*noise(X/162+68,Y/141+4)+1.02*valley+.48*medium+.2*fine+reliefNoise);
      const bank=(banks?.[i]||0)*params.banks/100;
      const l=x>=stride&&mask[i-stride]?meters[i-stride]:z;
      const r=x+stride<w&&mask[i+stride]?meters[i+stride]:z;
      const u=y>=stride&&mask[i-stride*w]?meters[i-stride*w]:z;
      const v=y+stride<h&&mask[i+stride*w]?meters[i+stride*w]:z;
      const slope=(Math.abs(z-l)+Math.abs(z-r)+Math.abs(z-u)+Math.abs(z-v))*.25;
      const reservoir=1/(1+slope/22);
      const floor=ease3(.50+((l+r+u+v)*.25-z)/24);
      const available=rain[i]*params.moisture/100;
      const m=Math.max(0,available*(1+.235*variation)+.55*variation+bank*(.95+3.05*reservoir)*(.6+.66*floor)
        -Math.max(0,t-17)*.078+Math.min(1.4,Math.max(0,12-t)*.09));
      const flat=1-ease3((slope-3)/28),low=1-ease3((z-90)/520);
      const seepage=ease3(.48+.50*strength*medium+.33*strength*fine+.37*(floor-.5));
      const wet=flat*low*ease3((t+2)/6)*ease3((m-7.2)/7)*
        (.9*ease3((m-14.5)/6.5)+(.28+.58*seepage)*ease3(bank*1.2));
      habitat[i]=packHabitat(t,m,wet);
      biome[i]=dominantHabitat(habitat[i]);
    }
  }
  if(params.boundary>0){
    emit("整理生态交界处的碎斑和斜线");
    tidyEcotones({w,h,mask,meters,habitat,biome,banks},params.boundary);
  }else if(params.boundary===0)mendWetlands({w,h,mask,meters,habitat,biome});
  return {habitat,biome,ecoSpec:params,climate:ecoClimate(climate)};
}
