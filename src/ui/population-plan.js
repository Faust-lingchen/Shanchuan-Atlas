// Solve drafts over aggregates. Only applying a valid draft touches the raster.
const populationPlan=(()=>{
  const sum=(list,key)=>list.reduce((n,o)=>n+o[key],0);
  const valid=n=>Number.isSafeInteger(n)&&n>=0&&n<=1e11;
  function split(list,total,weight,key){
    const mass=sum(list,weight);
    let run=0,used=0;
    for(const obj of list){
      run+=obj[weight];
      const end=mass?Math.round(total*(run/mass)):0;
      obj[key]=end-used;
      used=end;
    }
  }
  function prepare(base,s,items,grid,points,w){
    const records=new Map(items.map(o=>[o.id,o])),owners=new Map(),countries=[];
    for(const row of base.rows.values()){
      const source=records.get(row.id),parts=row.id?row.parts:[base.leaf.find(o=>!o.id)];
      const g={id:row.id,name:row.name,source,parts,cities:[],weight:sum(parts,"weight"),
        original:row.people,target:source?.popTarget??null,rate:source?.urbanRate??null};
      countries.push(g);
      for(const part of parts)owners.set(part.id,{g,part});
    }
    let offshore=0;
    for(const source of points){
      if(source.kind!=="city"&&source.kind!=="capital")continue;
      const x=Math.floor(source.x),y=Math.floor(source.y),i=y*w+x;
      if(x<0||x>=w||y<0||!s.field[i]){offshore++;continue;}
      const {g,part}=owners.get(grid?.[i]||0);
      g.cities.push({source,part,x,y,weight:source.kind==="capital"?2:1,target:source.popTarget??null});
    }
    countries.sort((a,b)=>a.id-b.id);
    return {countries,original:base.people,total:base.people,offshore};
  }
  function solve(plan){
    const {countries,total}=plan;
    const fail=(error,group)=>({error,id:group?.id});
    if(!valid(total))return fail("总人口需为 0 至 1000 亿之间的整数。");
    let fixed=0,urban=0;
    const auto=[];
    for(const g of countries){
      if(g.target!=null&&!valid(g.target))return fail("国家人口需为 0 至 1000 亿之间的整数。",g);
      if(g.rate!=null&&(!Number.isFinite(g.rate)||g.rate<0||g.rate>100||Math.abs(g.rate*100-Math.round(g.rate*100))>1e-8))
        return fail("城市化率应在 0 到 100 之间，最多保留两位小数。",g);
      if(g.target&&!g.weight)return fail("该国没有陆地，请先清空国家人口。",g);
      if(g.target==null){auto.push(g);g.people=g.original;}
      else{g.people=g.target;fixed+=g.target;}
    }
    if(fixed>total)return fail("各国指定人口之和超过总人口，请调大总人口或减少指定人口。");
    if(!sum(auto,"weight")&&total!==fixed)return fail("还有人口待分配，请留一个有陆地的国家自动分配，或修改总人口。");
    const rebalanced=auto.length!==countries.length||total!==plan.original;
    if(rebalanced)split(auto,total-fixed,"weight","people");
    for(const g of countries){
      const free=[];
      let assigned=0;
      for(const c of g.cities){
        if(c.target==null)free.push(c);
        else{
          if(!valid(c.target))return fail("城市人口需为 0 至 1000 亿之间的整数。",g);
          assigned+=c.target;c.people=c.target;
        }
      }
      if(assigned>g.people)return fail("城市人口超过本区总人口，请提高本区人口或减少城市人口。",g);
      g.urban=g.rate==null?assigned:Math.round(g.people*Math.round(g.rate*100)/10000);
      if(assigned>g.urban)return fail("指定城市人口超过城镇人口，请提高城市化率或减少城市人口。",g);
      split(free,g.urban-assigned,"weight","people");
      g.other=free.length?0:g.urban-assigned;
      g.rural=g.people-g.urban;
      urban+=g.urban;
    }
    return {people:total,urban,rural:total-urban,fixed,rebalanced};
  }
  function save({countries}){
    const write=(o,k,v)=>{if(v==null)delete o[k];else o[k]=v;};
    for(const g of countries){
      if(g.source){write(g.source,"popTarget",g.target);write(g.source,"urbanRate",g.rate);}
      for(const c of g.cities)write(c.source,"popTarget",c.target);
    }
  }
  // A city's entire allocation belongs to its marker's province, even at
  // a coastline or a border. Normalize the clipped kernel independently.
  function spread(c,field,grid,weights,w){
    const h=field.length/w,r=Math.max(2,Math.min(20,Math.round(Math.max(w,h)*.009)));
    const cells=[];
    let mass=0;
    for(let y=Math.max(0,c.y-r);y<=Math.min(h-1,c.y+r);y++){
      for(let x=Math.max(0,c.x-r);x<=Math.min(w-1,c.x+r);x++){
        const i=y*w+x;
        if(!weights[i]||(grid?.[i]||0)!==c.part.id)continue;
        const f=1-((c.x-x)**2+(c.y-y)**2)/(r*r);
        if(f>0){cells.push(i,f*f);mass+=f*f;}
      }
    }
    for(let j=0;j<cells.length;j+=2)field[cells[j]]+=c.people*(cells[j+1]/mass);
  }
  function settle(base,plan,solved,s,grid,w,map=true){
    const {countries}=plan;
    if(solved.error){
      for(const row of [...base.rows.values(),...base.leaf]){row.urban=0;row.rural=row.people;}
      return {...base,error:solved.error,invalid:solved.id,urban:0,rural:base.people};
    }
    const cities=[],factors=new Float64Array(1+Math.max(0,...base.leaf.map(o=>o.id)));
    for(const g of countries){
      const {parts,people,urban,rural,other}=g,row=base.rows.get(g.id);
      Object.assign(row,{people,urban,rural,other});
      if(solved.rebalanced||urban!==other)split(parts,rural+other,"weight","people");
      split(parts,other,"people","urban");
      for(const p of parts){
        p.rural=p.people-p.urban;
        factors[p.id]=p.weight?p.people/p.weight:0;
      }
      for(const c of g.cities)if(c.people){
        c.part.people+=c.people;c.part.urban+=c.people;cities.push(c);
      }
    }
    if(map&&(solved.rebalanced||cities.length)){
      const field=new Float32Array(s.field.length);
      for(let i=0;i<field.length;i++)if(s.field[i])field[i]=s.field[i]*factors[grid?.[i]||0];
      for(const c of cities)spread(c,field,grid,s.field,w);
      base.mapped={field,mass:solved.people,land:s.land};
    }
    return {...base,...solved,countries};
  }
  return {valid,prepare,solve,save,settle};
})();
