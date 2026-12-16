// Both coordinate systems use pixel edges, in target grid units. The initial
// full-frame fit maps (0,0)..(sourceWidth,sourceHeight) to (0,0)..(W,H).
const districtFit=(()=>{
  const radians=Math.PI/180;
  const identity=()=>({dx:0,dy:0,sx:1,sy:1,angle:0});
  function matrix(t,W,H){
    const c=Math.cos(t.angle*radians),s=Math.sin(t.angle*radians);
    const a=c*t.sx,b=s*t.sx,k=-s*t.sy,d=c*t.sy;
    return [a,b,k,d,t.dx+(W-a*W-k*H)/2,t.dy+(H-b*W-d*H)/2];
  }
  function inverse([a,b,c,d,x,y]){
    const det=a*d-b*c;
    if(!Number.isFinite(det)||det<=1e-12)throw Error("比例无效，请重设旧图。");
    return [d/det,-b/det,-c/det,a/det,(c*y-d*x)/det,(b*x-a*y)/det];
  }
  const map=([a,b,c,d,x,y],p)=>({x:a*p.x+c*p.y+x,y:b*p.x+d*p.y+y});
  const error=(m,{from,to})=>{const q=map(m,from);return Math.hypot(q.x-to.x,q.y-to.y)};
  // Fit a rotation and a common scale on top of the chosen aspect ratio.
  // Centering keeps the least-squares system stable on large maps.
  function solve(pairs,t,W,H){
    const n=pairs.length;
    if(!n)throw Error("请先添加一对控制点。");
    let u=0,v=0,x=0,y=0;
    for(const {from,to} of pairs){
      u+=from.x;v+=from.y;x+=to.x;y+=to.y;
    }
    u/=n;v/=n;x/=n;y/=n;
    const result={...t,dx:0,dy:0};
    if(n>1){
      let den=0,dot=0,cross=0,spread=0;
      for(const {from,to} of pairs){
        const a=(from.x-u)*t.sx,b=(from.y-v)*t.sy,c=to.x-x,d=to.y-y;
        den+=a*a+b*b;spread+=c*c+d*d;
        dot+=a*c+b*d;cross+=a*d-b*c;
      }
      if(den<1e-5||spread<1e-5)throw Error("控制点重合，请改选相距较远的地标。");
      const scale=Math.hypot(dot,cross)/den;
      result.angle=Math.atan2(cross,dot)/radians;
      result.sx*=scale;result.sy*=scale;
    }
    const p=map(matrix(result,W,H),{x:u,y:v});
    result.dx=x-p.x;result.dy=y-p.y;
    if(!valid(result,W,H))throw Error("配准结果超出范围，请检查点对顺序或距离。");
    return result;
  }
  const valid=(t,W,H)=>Math.abs(t.dx)<=2*W&&Math.abs(t.dy)<=2*H&&
    t.sx>=.01&&t.sy>=.01&&t.sx<=20&&t.sy<=20&&Math.abs(t.angle)<=180;
  return {identity,matrix,inverse,map,error,solve,valid};
})();
