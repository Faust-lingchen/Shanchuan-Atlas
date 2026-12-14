function sampleFlow(f,x,y,wind){
  const {nx,ny,w,h}=f;
  if(x<0||y<0||x>=w||y>=h||(!wind&&!f.sea[Math.floor(y)*w+Math.floor(x)]))return null;
  const X=Math.max(0,Math.min(nx-1.001,x*nx/w-.5)),Y=Math.max(0,Math.min(ny-1.001,y*ny/h-.5));
  const a=Math.floor(X),b=Math.floor(Y),i=b*nx+a,dx=X-a,dy=Y-b;
  function val(g){
    return ((1-dx)*g[i]+dx*g[i+1])*(1-dy)+((1-dx)*g[i+nx]+dx*g[i+nx+1])*dy;
  }
  if(!wind&&val(f.wet)<.5)return null;
  const u=val(wind?f.wx:f.ux),v=val(wind?f.wy:f.uy);
  const phi=f.lat+42-84*y/h;
  let heat=wind?0:val(f.heat);
  // Interpolating adjacent water samples can reintroduce a wrong sign at turns.
  if(!wind&&heat*(-v*Math.sign(phi))<=0)heat=0;
  return {u,v,speed:Math.hypot(u,v),heat};
}
