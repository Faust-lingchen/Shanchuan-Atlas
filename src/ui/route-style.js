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
    if([0,1,2].includes(src.netTier)&&o.kind!=="sea")o.netTier=src.netTier;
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
    // Keep a short deck legible without covering nearby rivers and stations.
    const ix=W.index(o),length=(ix.offsetAt(r.to)-ix.offsetAt(r.from))/u;
    const weight=clamp(length/10,.42,1);
    const portals=(m,dir)=>{
      if(length<2.5)return "";
      const b=fmt(a/(2*u)+.55+1.45*weight);
      const bar=bridge?'M'+(-dir*2)+' -'+b+'L0 -'+(b-.9)+'V'+(b-.9)+'L'+(-dir*2)+' '+b:
        'M0 -'+b+'H'+dir*2.8+'V'+b+'H0';
      const line=pen(bar);
      return '<g transform="translate('+xy(m.pt)+') rotate('+fmt(m.angle)+') scale('+fmt(u*weight)+' '+fmt(u)+')">'+line("#fffdf2",2.8+weight*.6)+line(outer,1.3+.4*weight)+'</g>';
    };
    const body=bridge?s(outer,a+2*u)+s("#fffcf1",a)+s(o.color,o.width*u):
      s("#fffdf7",a+1.5*u)+s(outer,a)+s("#f3eede",Math.max(a-1.7*u,u))+
      s(o.color,Math.max(o.width*.7,1)*u,dash(4.2*u,2.8*u));
    return '<g data-structure="'+r.kind+'" fill="none" stroke-linecap="butt"><title>'+W.title[r.kind]+'</title>'+
      body+'<g stroke-linecap="round">'+portals(start,1)+portals(end,-1)+'</g></g>';
  }
  // Legacy generated lines have localized prefixes but no persisted tier.
  function tier(o){
    if(o.netTier!=null)return o.netTier;
    if(o.kind==="sea")return;
    const tag=o.name?.split(" · ")[0];
    if(tag===o.name)return;
    if(tag==="\u56fd\u5bb6\u5e72\u7ebf"||tag==="Trunk road")return 0;
    if(tag==="\u533a\u57df\u8054\u7edc\u7ebf"||tag==="Regional link")return 1;
    if(tag==="\u5730\u65b9\u652f\u7ebf"||tag==="Local branch")return 2;
  }
  function appearance(o,detail){
    const t=detail&&tier(o);
    if(t==null||detail.stage===2||o.id===detail.focus)return {factor:1,alpha:1};
    const mid=detail.stage===1;
    return {factor:(mid?[.88,.78,.69]:[.81,.63,.54])[t],
      alpha:(mid?[1,.94,.78]:[1,.82,.55])[t]};
  }
  function badge(o,u,taken,pins=[],detail=null,space=null,shields=null){
    if(!o.badge||!o.ref||o.points.length<2)return "";
    const {length}=A.track(o),{at,offsetAt}=W.index(o);
    if(!length)return "";
    const adaptive=detail&&detail.stage<2&&tier(o)!=null;
    const thin=adaptive&&!detail.print&&o.id!==detail.focus&&!o.refPos;
    if(adaptive){
      if(thin&&detail.seen.has(o.kind)&&length*detail.k<(detail.stage?93:165))return "";
      u*=detail.print ? .90:detail.stage ? .82:.86;
    }
    const chars=Array.from(o.ref).reduce((n,c)=>n+(c.charCodeAt(0)>255?11:7.3),0);
    const width=Math.max(28,chars+12),x=width/2;
    const color=({express:"#13755c",trunk:"#a34230",road:"#984826",regional:"#865729",
      local:"#715231",rail:"#354058",fast:"#10588a",sea:"#1b6187",ferry:"#096775"})[o.grade];
    // Reserve administrative text, fixed names, station discs, line names
    // and the actual leaders of previous shields before choosing a station.
    const half=x*u,rise=10*u,avoid=o.works.map(r=>[offsetAt(r.from)-half,offsetAt(r.to)+half]);
    const nodes=o.nodes||o.points;
    const scoreAt=q=>{
      if(space)return space.count(q[0],q[1],half+1.6*u,rise+1.6*u)+shields.count(q[0],q[1],half+2*u,rise+2*u);
      let count=0;
      for(const b of pins)if(Math.abs(b.cx-q[0])<b.rx+half+1.6*u&&Math.abs(b.cy-q[1])<b.ry+rise+1.6*u)count++;
      for(const t of taken)if(Math.abs(t.x-q[0])<t.w+half+2*u&&Math.abs(t.y-q[1])<t.h+rise+2*u)count++;
      return count;
    };
    const margin=q=>q[0]<half||q[1]<rise||q[0]+half>w||q[1]+rise>h;
    const options=o.refPos?[o.refPos/100]:[.5,.35,.66,.22,.79,.12,.88,.42,.58,.27,.73,.46,.54,.16,.84,.32,.62,.06,.94];
    const anchors=options.map(f=>{
      const m=f*length,q=at(m).pt;
      const node=nodes.some(n=>Math.abs(n[0]-q[0])<half+3*u&&Math.abs(n[1]-q[1])<rise+3*u);
      const cost=Math.abs(f-.5)*1.6+Math.max(0,1-Math.min(m,length-m)/(half*1.45))+
        (node?1.3:0)+(avoid.some(([a,b])=>a<m&&b>m)?2.5:0);
      return {q,cost};
    }).sort((a,b)=>a.cost-b.cost);
    let best;
    function offer(row,dx=0,dy=0){
      const q=[row.q[0]+dx,row.q[1]+dy],d=Math.hypot(dx,dy);
      let score=(d?.85+row.cost*.18+d/(80*u):row.cost)+(margin(q)?250:0);
      if(best&&score>=best.score)return;
      const conflict=scoreAt(q);
      score+=conflict*100;
      if(best&&score>=best.score)return;
      const trail=[];
      if(d){
        const cut=1-Math.min(half/(Math.abs(dx)||1e-8),rise/(Math.abs(dy)||1e-8));
        for(let z=1.6*u;z<d*cut;z+=2.2*u){
          const cx=row.q[0]+dx*z/d,cy=row.q[1]+dy*z/d;
          if(space?space.count(cx,cy,1.3*u,1.3*u,1):pins.some(b=>Math.abs(b.cx-cx)<b.rx+1.3*u&&Math.abs(b.cy-cy)<b.ry+1.3*u))score+=3;
          if(best&&score>=best.score)return;
          trail.push({cx,cy,rx:1.6*u,ry:1.6*u});
        }
      }
      if(!best||score<best.score)best={score,conflict,p:q,anchor:row.q,trail};
    }
    for(const row of anchors)offer(row);
    if(best.score>.84){
      for(const gap of [6,16,29,46,67,96]){
        if(best.score<.85+gap/80)break;
        for(const row of anchors){
          for(const [dx,dy] of [[0,-1],[0,1],[1,0],[-1,0],[1,-1],[-1,-1],[1,1],[-1,1]]){
            offer(row,dx*(half+gap*u),dy*(rise+gap*u));
          }
        }
      }
    }
    const {p,anchor,trail}=best;
    if(thin&&best.conflict)return "";
    let leader="";
    if(p[0]!==anchor[0]||p[1]!==anchor[1]){
      const l=pen("M"+xy(anchor)+"L"+xy(p));
      leader=l("#fffdf7",2.8*u)+l(color,1.2*u);
    }
    if(thin&&detail.seen.has(o.kind)&&taken.some(q=>
      Math.abs(q.x-p[0])<q.w+half+(detail.stage?12:44)*u&&
      Math.abs(q.y-p[1])<q.h+rise+(detail.stage?7:22)*u))return "";
    if(adaptive)detail.seen.add(o.kind);
    taken.push({x:p[0],y:p[1],w:half,h:rise,anchor,trail});
    const radius=o.kind==="sea"?8:3;
    return leader+'<g data-route-ref="'+esc(o.ref)+'" transform="translate('+xy(p)+') scale('+fmt(u)+')">'+
      '<rect x="'+(-x)+'" y="-9" width="'+width+'" height="18" rx="'+radius+'" fill="'+color+'" stroke="#fffdf5" stroke-width="1.6"/>'+
      '<text y="4" text-anchor="middle" font-family="Times New Roman,SimSun,serif" font-weight="bold" font-size="12" fill="#fffefa">'+esc(o.ref)+'</text></g>';
  }
  function sample(o){
    return '<svg viewBox="0 0 129 24" aria-hidden="true" fill="none" stroke-linecap="round" stroke-linejoin="round">'+strokes(o,"M7 12H122",1.22)+'</svg>';
  }
  return {grades,gradeName,restore,sanitize,size,strokes,work,badge,sample,appearance};
})();

