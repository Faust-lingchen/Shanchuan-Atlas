// Distribution for a fictional map. All distances use the drawing plane.
// District IDs are intentionally absent from the physical weighting pass.
const populationModel=(()=>{
  const defaults={total:30000000,river:55,coast:35,city:65,focus:50,borders:true};
  const limit=(n,a,b)=>Math.min(b,Math.max(a,n));
  function settings(raw){
    const value={...defaults};
    for(const k of ["total","river","coast","city","focus"]){
      const v=raw?.[k];
      if(Number.isFinite(v))value[k]=limit(Math.round(v),0,k==="total"?1e11:100);
    }
    value.borders=raw?.borders!==false;
    return value;
  }
  // Two passes approximate Euclidean distance in units of 1/3 of a cell.
  // Only one temporary buffer is used for all three proximity layers.
  function proximity(d,w,h,field,radius,strength){
    const n=w*h;
    for(let y=0,i=0;y<h;y++){
      for(let x=0;x<w;x++,i++){
        let v=d[i];
        if(x)v=Math.min(v,d[i-1]+3);
        if(y){
          v=Math.min(v,d[i-w]+3);
          if(x)v=Math.min(v,d[i-w-1]+4);
          if(x+1<w)v=Math.min(v,d[i-w+1]+4);
        }
        d[i]=v;
      }
    }
    const scale=field?1/(3*radius):0;
    for(let y=h-1,i=n-1;y>=0;y--){
      for(let x=w-1;x>=0;x--,i--){
        let v=d[i];
        if(x+1<w)v=Math.min(v,d[i+1]+3);
        if(y+1<h){
          v=Math.min(v,d[i+w]+3);
          if(x)v=Math.min(v,d[i+w-1]+4);
          if(x+1<w)v=Math.min(v,d[i+w+1]+4);
        }
        d[i]=v;
        if(field&&v*scale<1){
          const f=1-v*scale;
          field[i]*=1+strength*f*f;
        }
      }
    }
  }
  function surface(m,points,cfg){
    const {w,h,mask,meters,temperature,rainfall,biome,rivers}=m;
    const n=w*h,field=new Float32Array(n),span=Math.max(w,h);
    const growth=[.7,.12,.1,.78,1,.88,1,.55,.84,.44,.14,.014,.56];
    const power=.58+cfg.focus*.015;
    let land=0;
    for(let i=0;i<n;i++)if(mask[i]){
      land++;
      const z=meters[i],x=i%w;
      let slope=0;
      if(x&&mask[i-1])slope=Math.abs(z-meters[i-1]);
      if(x+1<w&&mask[i+1])slope=Math.max(slope,Math.abs(z-meters[i+1]));
      if(i>=w&&mask[i-w])slope=Math.max(slope,Math.abs(z-meters[i-w]));
      if(i+w<n&&mask[i+w])slope=Math.max(slope,Math.abs(z-meters[i+w]));
      const terrain=1/(1+(z/1450)**2)/(1+slope*span/155000);
      const climate=1/(1+((temperature[i]-16)/17)**2);
      const moisture=.32+.68*Math.min(1,rainfall[i]/15);
      field[i]=Math.pow(terrain*climate*moisture*(growth[biome[i]]??.7),power);
    }
    const d=new Uint16Array(n);
    if(cfg.coast&&land<n){
      for(let i=0;i<n;i++)d[i]=mask[i]?65535:0;
      proximity(d,w,h,field,Math.max(3,span*.033),cfg.coast*.055);
    }
    if(cfg.river&&rivers?.length){
      d.fill(65535);
      for(const {path} of rivers)for(let j=1;j<path.length;j++){
        const [x,y]=path[j-1],dx=path[j][0]-x,dy=path[j][1]-y;
        const steps=limit(Math.ceil(Math.max(Math.abs(dx),Math.abs(dy))),1,span*2);
        for(let a=0;a<=steps;a++){
          const u=Math.floor(x+dx*a/steps),v=Math.floor(y+dy*a/steps);
          if(u>=0&&u<w&&v>=0&&v<h)d[u+v*w]=0;
        }
      }
      proximity(d,w,h,field,Math.max(2,span*.016),cfg.river*.068);
    }
    d.fill(65535);
    let cities=0;
    for(const p of points){
      if(p.kind!=="city"&&p.kind!=="capital")continue;
      const x=Math.floor(p.x),y=Math.floor(p.y),i=x+y*w;
      if(x>=0&&y>=0&&x<w&&y<h&&mask[i]){
        d[i]=0;cities++;
      }
    }
    if(cities&&cfg.city)proximity(d,w,h,field,Math.max(3,span*.022),cfg.city*.46);
    let mass=0;
    for(let i=0;i<n;i++)mass+=field[i];
    return {field,land,mass,cities};
  }
  // Carry fractional people along the raster. The last occupied cell ends
  // exactly at the target, independent of borders or the order of the list.
  function tally(s,grid,items,total){
    const limitId=1+Math.max(0,...items.map(o=>o.id));
    const weights=new Float64Array(limitId),counts=new Float64Array(limitId),area=new Uint32Array(limitId);
    const {field,land,mass}=s;
    let acc=0,people=0;
    for(let i=0;i<field.length;i++)if(field[i]){
      acc+=field[i];
      const end=Math.round((acc/mass)*total);
      const id=grid?.[i]||0;
      counts[id]+=end-people;
      area[id]++;
      weights[id]+=field[i];
      people=end;
    }
    const rows=new Map(),leaf=[];
    for(const o of items)if(!o.parent)rows.set(o.id,{...o,people:0,cells:0,parts:[]});
    for(const o of items){
      const row=rows.get(o.parent||o.id),cells=area[o.id],p=counts[o.id];
      if(o.parent||cells){
        const part={id:o.id,parent:row.id,direct:!o.parent,name:o.name,people:p,cells,weight:weights[o.id]};
        row.parts.push(part);leaf.push(part);
      }
      row.cells+=cells;row.people+=p;
    }
    if(area[0]){
      const loose={id:0,parent:0,name:"",people:counts[0],cells:area[0],weight:weights[0]};
      leaf.push(loose);rows.set(0,{...loose,parts:[]});
    }
    return {rows,leaf,people,land};
  }
  return {settings,surface,tally,proximity};
})();
