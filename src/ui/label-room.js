// Index only the displayed contour strokes, including unlabelled minor lines.
// Segments that cross a tile edge belong to both tiles. A single query never
// needs to walk all the contours of a mountain range.
function strokeIndex(paths,width,cell){
  const cols=Math.ceil(width/cell)+4,bins=new Map();
  for(const line of paths){
    const n=isoCount(line);
    for(let i=0;i<n-1+Number(line.closed);i++){
      const a=isoPoint(line,i),b=isoPoint(line,(i+1)%n);
      const x0=Math.floor(Math.min(a[0],b[0])/cell),x1=Math.floor(Math.max(a[0],b[0])/cell);
      const y0=Math.floor(Math.min(a[1],b[1])/cell),y1=Math.floor(Math.max(a[1],b[1])/cell);
      for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
        const k=x+y*cols;
        let list=bins.get(k);
        if(!list)bins.set(k,list=[]);
        list.push(line,i);
      }
    }
  }
  function visit(x,y,r,hit){
    const x1=Math.floor((x+r)/cell),y1=Math.floor((y+r)/cell);
    for(let row=Math.floor((y-r)/cell);row<=y1;row++)for(let col=Math.floor((x-r)/cell);col<=x1;col++){
      const list=bins.get(col+row*cols);
      if(!list)continue;
      for(let k=0;k<list.length;k+=2){
        const line=list[k],i=list[k+1];
        if(hit(line,i,isoPoint(line,i),isoPoint(line,(i+1)%isoCount(line))))return true;
      }
    }
    return false;
  }
  // Label placement can ask tens of thousands of yes/no questions. Keep
  // this hot path scalar, without per-segment point pairs or callbacks.
  visit.touches=(x,y,r)=>{
    const col0=Math.floor((x-r)/cell),col1=Math.floor((x+r)/cell);
    const row0=Math.floor((y-r)/cell),row1=Math.floor((y+r)/cell);
    for(let row=row0;row<=row1;row++)for(let col=col0;col<=col1;col++){
      const list=bins.get(col+row*cols);
      if(!list)continue;
      for(let j=0;j<list.length;j+=2){
        const line=list[j],i=list[j+1],xy=line.xy;
        const end=(i+1)%isoCount(line);
        const ax=xy?xy[i*2]:line.points[i][0],bx=xy?xy[2*end]:line.points[end][0];
        if(x+r<=Math.min(ax,bx)||x-r>=Math.max(ax,bx))continue;
        const ay=xy?xy[i*2+1]:line.points[i][1],by=xy?xy[2*end+1]:line.points[end][1];
        if(y+r<=Math.min(ay,by)||y-r>=Math.max(ay,by))continue;
        const vx=bx-ax,vy=by-ay,t=clamp(((x-ax)*vx+(y-ay)*vy)/(vx*vx+vy*vy||1),0,1);
        if(Math.hypot(x-ax-vx*t,y-ay-vy*t)<r)return true;
      }
    }
    return false;
  };
  return visit;
}
function contourIndex(d,paths){
  const visit=strokeIndex(paths,w,Math.max(8,Math.ceil(9*d.scale)));
  const minor=lineSettings(d,false).width/2,major=lineSettings(d,true).width/2;
  const fit=d.byLevel?+d.cfg.topoFit:0;
  // Reserve the ink and halo of every rotated digit. Only the short arc
  // underneath the number is exempt, including across a closed ring's seam.
  function clear(l,size){
    const host=l.detached?null:l.chain;
    const extent=markWidth(l.iso,size)*.5+size*.62;
    const radius=.54*size+(fit?.4:.04),search=radius+Math.max(minor,major);
    const digits=glyphsFor(l,size);
    for(const g of digits){
      if(visit(g.x,g.y,search,(line,i,a,b)=>{
        const r=radius+(line.iso%d.major?minor:major);
        if(Math.min(a[0],b[0])>g.x+r||Math.max(a[0],b[0])<g.x-r||
           Math.min(a[1],b[1])>g.y+r||Math.max(a[1],b[1])<g.y-r)return false;
        const dx=b[0]-a[0],dy=b[1]-a[1];
        const f=clamp(((g.x-a[0])*dx+(g.y-a[1])*dy)/(dx*dx+dy*dy||1),0,1);
        if((a[0]+f*dx-g.x)**2+(a[1]+f*dy-g.y)**2>=r*r)return false;
        if(line!==host?.line)return true;
        const dist=Math.abs(host.s[i]+f*(host.s[i+1]-host.s[i])-l.t);
        return (line.closed?Math.min(dist,host.len-dist):dist)>extent;
      }))return false;
    }
    return true;
  }
  return {clear,visit,fit};
}

// A leader is allowed only when the digits have a clear landing point.
// Do not route it through another number, anchor, or across a prior leader.
function leaderConflict(a,b,size){
  const ra=a.half??markWidth(a.iso,size)*.5,rb=b.half??markWidth(b.iso,size)*.5;
  if(Math.abs(a.tx-b.tx)<ra+rb+size*.55&&Math.abs(a.ty-b.ty)<size*1.25)return true;
  if(!a.detached&&!b.detached)return false;
  function near(u,v,r){
    if(!u.detached)return false;
    const dx=u.tx-u.x,dy=u.ty-u.y;
    const f=clamp(((v.tx-u.x)*dx+(v.ty-u.y)*dy)/(dx*dx+dy*dy||1),0,1);
    return Math.hypot(u.x+dx*f-v.tx,u.y+dy*f-v.ty)<r+size*.45;
  }
  if(near(a,b,rb)||near(b,a,ra))return true;
  if(!a.detached||!b.detached)return false;
  const side=(p,x,y)=>(p.tx-p.x)*(y-p.y)-(p.ty-p.y)*(x-p.x);
  return side(a,b.x,b.y)*side(a,b.tx,b.ty)<=0&&side(b,a.x,a.y)*side(b,a.tx,a.ty)<=0;
}
function calloutFits(l,size){
  if(nearLand(l.tx,l.ty))return markFits(l,size);
  // A coastal range can use the whitespace offshore. Keep the text wholly
  // outside the coastline, inside the sheet and clear of the printed scale.
  const pad=markWidth(l.iso,size)*.5+size*.15,unit=Math.min(w/1100,h/400);
  if(l.tx<pad||l.tx>w-pad||l.ty<size*.6||l.ty>h-size*.6)return false;
  if(l.tx-pad<190*unit&&l.ty+size*.6>h-60*unit)return false;
  for(let x=l.tx-pad;x<=l.tx+pad;x+=2)
    for(let y=l.ty-size*.55;y<=l.ty+size*.55;y+=2)if(nearLand(x,y))return false;
  return true;
}
function openCallout(anchors,size,room,water,chosen,maxRange){
  // Try short leaders first and distribute trials around the contour.
  const n=Math.min(12,anchors.length);
  for(let r=1.7;r<=maxRange;r+=.65){
    const count=Math.ceil(6*r);
    for(let j=0;j<n;j++){
      const l=anchors[Math.floor(j*anchors.length/n)];
      if(chosen.some(b=>Math.hypot(l.x-b.x,l.y-b.y)<size*1.75))continue;
      for(let i=0;i<count;i++){
        const t=i*2*Math.PI/count;
        const tx=l.x+Math.cos(t)*r*size,ty=l.y+Math.sin(t)*r*size;
        if(tx<0||tx>w||ty<0||ty>h)continue;
        const a={...l,tx,ty,angle:0,curve:false,detached:true};
        if(!room.clear(a,size)||!calloutFits(a,size)||overStream(a,size,water))continue;
        if(chosen.some(b=>leaderConflict(a,b,size)||Math.hypot(b.x-a.tx,b.y-a.ty)<size*1.9))continue;
        return a;
      }
    }
  }
}

// Read the line level, independent of the local DEM value or label density.
// Vector corners use the midpoint quadratics of fitRing. Subdivide only the
// handful of candidates under the pointer, never the full map.
function nearestContour(room,x,y,radius,hit=null){
  let best=radius*radius,iso=null;
  let candidate;
  function test(level,ax,ay,bx,by){
    const dx=bx-ax,dy=by-ay;
    const t=clamp(((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy||1),0,1);
    const d=(ax+dx*t-x)**2+(ay+dy*t-y)**2;
    if(d<best){best=d;iso=level;if(hit)hit.line=candidate;}
  }
  room.visit(x,y,radius+(room.fit?1:0),(line,i,b,c)=>{
    candidate=line;
    const n=isoCount(line);
    if(!room.fit||!line.closed||n<3){test(line.iso,b[0],b[1],c[0],c[1]);return;}
    const a=isoPoint(line,(i+n-1)%n),pull=room.fit===2?.12:0;
    const sx=(a[0]+b[0])/2,sy=(a[1]+b[1])/2,ex=(b[0]+c[0])/2,ey=(b[1]+c[1])/2;
    const qx=b[0]+pull*(a[0]+c[0]-2*b[0]),qy=b[1]+pull*(a[1]+c[1]-2*b[1]);
    let px=sx,py=sy;
    for(let j=1;j<=4;j++){
      const t=j/4,u=1-t;
      const nx=u*u*sx+2*t*u*qx+t*t*ex,ny=u*u*sy+2*t*u*qy+t*t*ey;
      test(line.iso,px,py,nx,ny);px=nx;py=ny;
    }
  });
  return iso;
}
let probePath=null;
function clearContourProbe(){
  probePath?.classList.remove("reading");
  terrainView.highlight(null,null);
  probePath=null;
}
function highlightContour(node){
  if(node!==probePath){clearContourProbe();probePath=node;node?.classList.add("reading");}
}
function contourReadout(e){
  const room=previewMarks?.room;
  if(!room||!$("markProbe").checked||!$("topoLines").checked||
    (!svgBox.hidden&&!studio.layers.some(l=>l.id==="contour-lines"&&l.on&&l.opacity>0))){
    clearContourProbe();return null;
  }
  const {x,y,k}=markMouse(e);
  const hit={},iso=nearestContour(room,x,y,Math.min(5,3*k),hit);
  const node=iso!=null&&!svgBox.hidden?$("line-"+iso):null;
  highlightContour(node);terrainView.highlight(hit.line,node);
  return iso;
}
