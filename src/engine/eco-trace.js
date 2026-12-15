// Multi-label boundaries, clockwise with the cell on the right. Each edge
// belongs to just one ring per label. Corners with three or more classes
// stay pinned; elsewhere adjacent labels share one quadratic in reverse.
// Coordinates are doubled to store all edge midpoints as integers.
function traceZones(a,w,h,budget,ringPath) {
  const done=new Uint8Array(a.length),parts=new Map();
  const dx=[1,0,-1,0],dy=[0,1,0,-1],delta=[1,w,-1,-w];
  function cell(x,y){return x<0||x>=w||y<0||y>=h?0:a[y*w+x];}
  for(let i=0;i<a.length;i++){
    const v=a[i];
    if(!v||done[i]||i>=w&&a[i-w]===v)continue;
    let x=i%w,y=(i/w)|0,d=0,at=i;
    const ring=ringPath?[]:null;
    let vx=x,vy=y;
    let text='M'+(2*x+1)+' '+2*y,len=0;
    do{
      if(--budget.edges<0)throw Error('density');
      if(ring){ring.push(vy*(w+1)+vx);vx+=dx[d];vy+=dy[d];}
      if(d===0)done[at]=1;
      const l=(d+3)&3,fx=x+dx[d],fy=y+dy[d],cx=fx+dx[l],cy=fy+dy[l];
      const forward=cell(fx,fy);
      if(forward===v&&cell(cx,cy)!==v){
        len+=2;x=fx;y=fy;at+=delta[d];continue;
      }
      if(!ring&&len){text+=(d%2?'v':'h')+(d>=2?-len:len);len=0;}
      const nd=forward===v?l:(d+1)&3;
      // Snap ambiguous diagonals and junctions exactly to the common vertex.
      if(!ring&&forward!==v&&(cell(cx,cy)!==forward||cell(x+dx[l],y+dy[l])!==forward)){
        text+=(d%2?'v':'h')+(d>=2?-1:1)+(nd%2?'v':'h')+(nd>=2?-1:1);
      }else if(!ring){
        const u=dx[d]+dx[nd],t=dy[d]+dy[nd];
        text+='q'+dx[d]+' '+dy[d]+' '+u+' '+t;
      }
      if(forward===v){x=cx;y=cy;at+=delta[d]+delta[l];}
      d=nd;
    }while(at!==i||d!==0);
    // A final straight run along the first edge closes with Z.
    if(!parts.has(v))parts.set(v,[]);
    parts.get(v).push(ring?ringPath(ring,cell,w+1):text+'Z');
  }
  for(const [key,rings] of parts)parts.set(key,rings.join(''));
  return parts;
}