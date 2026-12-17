// The terrain worker has already searched each pair in both profiles. Here a
// circuit is a single editable railway, including the return to its first stop.
const railCircuit=(()=>{
  const A=routeArt,P=routePlanner,S=routeSegments;
  function plan(s,edges){
    const stops=s.pins.map(p=>p.xy),n=stops.length;
    if(n<3||n>24||new Set(stops.map(p=>p.join())).size!==n)return [];
    const center=stops.reduce((a,p)=>[a[0]+p[0]/n,a[1]+p[1]/n],[0,0]);
    const radius=Math.max(1,...stops.map(p=>Math.hypot(p[0]-center[0],p[1]-center[1])));
    const name=s.pins[0].name.slice(0,28)+" · "+"区域铁路环线";
    const edge={regional:true,i:0,j:0,center,radius,stops,name,contacts:[],on:true,grade:s.grade||"rail",options:[],choice:0};
    const pairs=Array.from({length:n},()=>Array(n));
    for(const e of edges)if(!e.hit&&e.options.length)pairs[e.i][e.j]=pairs[e.j][e.i]=e;
    // Every stop has degree two. Fix the first stop and discard the reverse
    // traversal. Eight selected places give at most 2,520 distinct orders.
    const orders=[],path=[0];
    function visit(i,mask){
      if(path.length===n){
        if(pairs[i][0]&&path[1]<i)orders.push([...path,0]);
        return;
      }
      for(let j=1;j<n;j++)if(!(mask&(1<<j))&&pairs[i][j]){
        path.push(j);visit(j,mask|(1<<j));path.pop();
      }
    }
    if(n<=8)visit(0,1);
    else{
      const seen=new Set();
      for(const path of [...s.cycles||[],...routeScale.cycles(s.pins,pairs)]){
        if(seen.has(path.join())||path.slice(1).some((j,k)=>!pairs[path[k]][j]))continue;
        seen.add(path.join());orders.push(path);
      }
    }
    if(!orders.length)return [];
    const tried=new Map(),seen=new Set();
    const score=(v,key)=>key==="short"?v.stats.km+.15*v.cost:key==="gentle"?
      v.cost+.04*(v.stats.up+v.stats.down)+Math.min(2,v.stats.max*.1)*v.stats.km:v.cost;
    for(const key of ["balance","short","gentle"]){
      const choice=new Map();
      for(const e of edges)choice.set(e,e.options.reduce((a,b)=>score(a,key)<=score(b,key)?a:b));
      const ranked=orders.map(order=>{
        let cost=0;
        for(let k=0;k<n;k++){
          const a=order[k],b=order[k+1],c=order[(k+2)%n];
          cost+=score(choice.get(pairs[a][b]),key);
          const p=stops[a],q=stops[b],r=stops[c],x=q[0]-p[0],y=q[1]-p[1],u=r[0]-q[0],v=r[1]-q[1];
          const turn=1-(x*u+y*v)/(Math.hypot(x,y)*Math.hypot(u,v));
          cost+=s.step*radius*.095*turn*turn;
        }
        return {cost,order};
      }).sort((a,b)=>a.cost-b.cost);
      // Limit expensive spline validation on maps with many blocked routes.
      for(const {cost,order} of ranked.slice(0,24)){
        const points=[stops[0]],stations=[];
        let signature=order.join();
        for(let j=0;j<n;j++){
          const i=order[j],e=pairs[i][order[j+1]],option=choice.get(e);
          signature+="/"+option.key;
          stations.push(points.length-1);
          const part=option.line.points;
          if(i===e.i)points.push(...part.slice(1));
          else for(let k=part.length-2;k>=0;k--)points.push(part[k]);
        }
        if(tried.get(signature))break;
        if(tried.has(signature))continue;
        tried.set(signature,false);
        const base={...A.fresh("rail",1),grade:edge.grade,name,points};
        if(!S.valid(base)||new Set(points.slice(0,-1).map(p=>p.join())).size!==points.length-1)continue;
        // At the shore a long spline tangent can leave the surveyed route.
        // Shorten station tangents without ever moving a stop.
        let line;
        for(const f of [1,.33,0]){
          const o=roadOptions.smoothLoop(base);
          if(f<1){
            const guides=[],last=points.length-1;
            for(const j of stations){
              const p=points[j],prev=points[(j||last)-1],next=points[j+1];
              const shorten=q=>A.point(p[0]+f*(q[0]-p[0]),p[1]+f*(q[1]-p[1]));
              const l=shorten(A.handle(p,prev,next)),r=shorten(A.handle(p,next,prev));
              if(j===0){guides.push([0,null,r,false],[last,l,null,false]);}
              else guides.push([j,l,r,false]);
            }
            o.guides=guides.sort((a,b)=>a[0]-b[0]);
          }
          if((s.wet||P.safe(o,s.field))&&roadOptions.validLoop(edge,o)){line=o;break;}
        }
        if(!line)continue;
        tried.set(signature,true);
        const d=A.track(line).d;
        if(seen.has(d))break;
        const stats=P.summary(line,s.field,s.step,s.rivers);
        if(!stats)continue;
        seen.add(d);edge.options.push({line,stats,key,cost,order});break;
      }
    }
    return edge.options.length?[edge]:[];
  }
  return {plan};
})();
