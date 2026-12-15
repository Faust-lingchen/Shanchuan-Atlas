// Shared cartography for the editor, isolated SVG and composited sheets.
const routeStyle=(()=>{
  const A=routeArt,W=routeWorks,{fmt,esc}=placeArt;
  const grades={
    road:{express:["高速公路","#dd573b",4.6],trunk:["国家干线","#e78a2c",3.6],
      road:["普通公路","#c36b2e",2.4],regional:["地区公路","#f5d58b",2.2],local:["乡间道路","#88684e",1.6]},
    rail:{rail:["普通铁路","#354058",3],fast:["高速铁路","#155d88",3.8]},
    sea:{sea:["海上航线","#236699",2],ferry:["轮渡","#087c90",2.2]}
  };
  const sanitize=s=>typeof s==="string"?s.replace(/[\u0000-\u001f\u007f]/g," ").trim().slice(0,12).toWellFormed():"";
  function restore(o,src){
    if(typeof src.grade==="string"&&Object.hasOwn(grades[o.kind],src.grade))o.grade=src.grade;
    o.ref=sanitize(src.ref);
    o.refPos=Number.isInteger(src.refPos)&&src.refPos>0&&src.refPos<100?src.refPos:0;
    o.badge=src.badge!==false;
    o.works=W.read(src.works,o);
  }
  const gradeName=o=>grades[o.kind][o.grade||o.kind][0];
  const size=(o,u)=>u*(o.width+({express:3.2,trunk:2.6,regional:1.4,local:1.4,fast:2.4}[o.grade]??1.8));
  const xy=p=>fmt(p[0])+" "+fmt(p[1]);
  const dash=(a,b)=>'stroke-linecap="butt" stroke-dasharray="'+fmt(a)+' '+fmt(b)+'"';
  function pen(d){
    return (c,width,more="")=>'<path d="'+d+'" stroke="'+c+'" stroke-width="'+fmt(width)+'" '+more+'/>';
  }
  function strokes(o,d,u){
    const s=pen(d),w=o.width*u,c=o.color;
    switch(o.grade||o.kind){
      case "express":return s("#803728",w+3.2*u)+s("#fff4d5",w+1.65*u)+s(c,w)+s("#fff2bf",w*.22);
      case "trunk":return s("#8d552c",w+2.6*u)+s("#fff5dd",w+1.45*u)+s(c,w);
      case "regional":return s("#966f49",w+1.4*u)+s(c,w);
      case "local":return s("#fff7e7",w+1.4*u)+s(c,w,dash(3.4*w,1.8*w));
      case "fast":return s("#fffdf4",w+2.4*u)+s(c,w)+s("#e1f7ff",w*.42);
      case "rail":return s("#fff8eb",w+1.6*u)+s(c,w)+s("#fff9ec",w*.56,dash(w*2.15,w*2.15));
      case "ferry":return s("#ecfbff",w+1.7*u,dash(w*1.1,w*1.5))+s(c,w,dash(w*1.1,w*1.5));
      case "sea":return s("#ecfbff",w+1.5*u,dash(w*3.5,w*2.65))+s(c,w,dash(w*3.5,w*2.65));
      default:return s("#fff6d9",w+1.8*u)+s(c,w);
    }
  }
  function work(o,r,u){
    const {d,start,end}=W.slice(o,r.from,r.to),s=pen(d);
    const bridge=r.kind==="bridge",a=size(o,u),outer=bridge?"#2c4350":"#5b5264";
    const portals=(m,dir)=>{
      const b=fmt((a/2+2*u)/u);
      const bar=bridge?'M'+(-dir*2)+' -'+b+'L0 -'+(b-.9)+'V'+(b-.9)+'L'+(-dir*2)+' '+b:
        'M0 -'+b+'H'+dir*2.8+'V'+b+'H0';
      return '<g transform="translate('+xy(m.pt)+') rotate('+fmt(m.angle)+') scale('+fmt(u)+')">'+pen(bar)("#fffdf2",3.4)+pen(bar)(outer,1.7)+'</g>';
    };
    const body=bridge?s(outer,a+2*u)+s("#fffcf1",a)+s(o.color,o.width*u):
      s("#fffdf7",a+1.5*u)+s(outer,a)+s("#f3eede",Math.max(a-1.7*u,u))+
      s(o.color,Math.max(o.width*.7,1)*u,dash(4.2*u,2.8*u));
    return '<g data-structure="'+r.kind+'" stroke-linecap="butt"><title>'+W.title[r.kind]+'</title>'+
      body+'<g stroke-linecap="round">'+portals(start,1)+portals(end,-1)+'</g></g>';
  }
  function badge(o,u,taken){
    if(!o.badge||!o.ref||o.points.length<2)return "";
    const {length}=A.track(o),{at,offsetAt}=W.index(o);
    if(!length)return "";
    const chars=Array.from(o.ref).reduce((n,c)=>n+(c.charCodeAt(0)>255?11:7.3),0);
    const width=Math.max(28,chars+12),x=width/2;
    const color=({express:"#13755c",trunk:"#a34230",road:"#984826",regional:"#865729",
      local:"#715231",rail:"#354058",fast:"#10588a",sea:"#1b6187",ferry:"#096775"})[o.grade];
    // Pick a position clear of the name, structures, and earlier shields.
    const half=x*u,rise=10*u,avoid=o.works.map(r=>[offsetAt(r.from)-half,offsetAt(r.to)+half]);
    let best=-Infinity,p;
    const options=o.refPos?[o.refPos/100]:[.5,.35,.66,.22,.79,.12,.88,.42,.58,.27,.73,.46,.54,.16,.84,.32,.62];
    for(const f of options){
      const m=f*length,q=at(m).pt;
      let score=Math.min(m,length-m,half*1.6)/half-Math.abs(.5-f);
      if(o.label&&Math.abs(m-length/2)<half+o.name.length*6*u)score-=8;
      if(avoid.some(([a,b])=>a<m&&b>m))score-=12;
      if(o.points.some(n=>Math.abs(n[0]-q[0])<half+4*u&&Math.abs(n[1]-q[1])<rise+4*u))score-=3;
      if(taken.some(t=>Math.abs(t.x-q[0])<t.w+half+3*u&&Math.abs(t.y-q[1])<2*rise))score-=14;
      if(q[0]<half||q[1]<rise||q[0]+half>w||q[1]+rise>h)score-=20;
      if(score>best){best=score;p=q;}
    }
    // On a small map even the best position can land under a node.
    // Offset just the shield, keeping the leader on the chosen road station.
    let leader="";
    const onNode=q=>o.points.some(n=>Math.abs(n[0]-q[0])<half+5*u&&Math.abs(n[1]-q[1])<rise+5*u);
    if(onNode(p)){
      const anchor=p;
      for(const [dx,dy] of [[0,-1],[0,1],[1,0],[-1,0],[1,-1],[-1,-1],[1,1],[-1,1]]){
        const q=[anchor[0]+dx*(half+10*u),anchor[1]+dy*(rise+10*u)];
        if(q[0]<half||q[0]+half>w||q[1]<rise||q[1]+rise>h||onNode(q))continue;
        if(taken.some(t=>Math.abs(t.x-q[0])<t.w+half+2*u&&Math.abs(t.y-q[1])<2*rise))continue;
        const l=pen("M"+xy(anchor)+"L"+xy(q));
        leader=l("#fffdf7",2.8*u)+l(color,1.2*u);p=q;break;
      }
    }
    taken.push({x:p[0],y:p[1],w:half});
    const radius=o.kind==="sea"?8:3;
    return leader+'<g data-route-ref="'+esc(o.ref)+'" transform="translate('+xy(p)+') scale('+fmt(u)+')">'+
      '<rect x="'+(-x)+'" y="-9" width="'+width+'" height="18" rx="'+radius+'" fill="'+color+'" stroke="#fffdf5" stroke-width="1.6"/>'+
      '<text y="4" text-anchor="middle" font-family="Times New Roman,SimSun,serif" font-weight="bold" font-size="12" fill="#fffefa">'+esc(o.ref)+'</text></g>';
  }
  function sample(o){
    return '<svg viewBox="0 0 129 24" aria-hidden="true" fill="none" stroke-linecap="round" stroke-linejoin="round">'+strokes(o,"M7 12H122",1.22)+'</svg>';
  }
  return {grades,gradeName,restore,sanitize,size,strokes,work,badge,sample};
})();

