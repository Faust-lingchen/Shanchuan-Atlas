// Shared by the inspector and the map worker. All statistics use the full grid.
// The smaller raster is only for display. A single elevation scale makes the
// two sides comparable even when the current map uses a custom atlas palette.
function terrainPlate(source, fixed) {
  const {w,h} = source;
  const scale = Math.min(1,1120/w,880/h);
  const width = Math.max(1,Math.round(w*scale)), height = Math.max(1,Math.round(h*scale));
  const rgba = new Uint8ClampedArray(width*height*4);
  const stops = [
    [0,111,166,123],[100,154,191,130],[300,192,206,140],[600,220,210,147],
    [1000,221,184,122],[1500,197,143,96],[2300,164,106,80],
    [3100,153,117,104],[4200,213,197,177],[5300,251,251,246]
  ];
  const ramp = new Uint8Array(5301*3);
  for (let i=1;i<stops.length;i++) {
    const a=stops[i-1], b=stops[i];
    for (let z=a[0];z<=b[0];z++) {
      const t=(z-a[0])/(b[0]-a[0]);
      for(let k=0;k<3;k++) ramp[z*3+k]=Math.round(a[k+1]*(1-t)+b[k+1]*t);
    }
  }
  let count=0, sum=0, peak=0, high=0;
  let out=0;
  for(let row=0;row<height;row++) {
    const y0=Math.floor(row*h/height), y1=Math.floor((row+1)*h/height);
    for(let col=0;col<width;col++) {
      const x0=Math.floor(col*w/width), x1=Math.floor((col+1)*w/width);
      let r=0,g=0,b=0;
      for(let y=y0;y<y1;y++) for(let x=x0;x<x1;x++) {
        const j=y*w+x, m=fixed?.locks[j] ? fixed : source;
        if(m.mask[j]) {
          const z=m.meters[j];
          sum+=z;count++;
          if(z>peak)peak=z;
          if(z>=1500)high++;
          const k=Math.min(5300,Math.max(0,Math.round(z)))*3;
          const light=(m.shade[j]-128)*0.88;
          r+=ramp[k]+light;g+=ramp[k+1]+light;b+=ramp[k+2]+light;
        } else {
          const t=Math.sqrt(m.depth[j]/255);
          r+=174-120*t;g+=220-103*t;b+=227-63*t;
        }
      }
      const n=(x1-x0)*(y1-y0);
      rgba[out++]=r/n;rgba[out++]=g/n;rgba[out++]=b/n;rgba[out++]=255;
    }
  }
  return {width,height,rgba,mean:Math.round(sum/(count||1)),peak:Math.round(peak),high:(high*100/(count||1)).toFixed(1)};
}
