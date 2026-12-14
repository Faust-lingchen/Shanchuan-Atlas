// Build a painter once, then reuse it for each output band. Source coordinates
// are pixel centres. All interpolation uses absolute (not band-relative) rows.
function pngSurface(source,width,height,land){
  const W=source.width,H=source.height;
  const src=ctx(source).getImageData(0,0,W,H).data;
  const xs=new Uint32Array(width),fx=new Float32Array(width);
  for(let x=0;x<width;x++){
    const X=clamp((x+.5)*W/width-.5,0,W-1);
    xs[x]=Math.min(W-2,Math.floor(X));fx[x]=X-xs[x];
  }
  const sharpness=Math.min(width/W,height/H);
  return (g,offset,rows)=>{
    rows=Math.min(rows,height-offset);
    if(rows<=0)return;
    const im=g.createImageData(width,rows),out=im.data;
    for(let y=offset,j=0;y<offset+rows;y++){
      const Y=clamp((y+.5)*H/height-.5,0,H-1);
      const row=Math.min(H-2,Math.floor(Y)),dy=Y-row;
      for(let x=0;x<width;x++,j+=4){
        const p=row*W+xs[x],q=p+W,dx=fx[x];
        let a=(1-dx)*(1-dy),b=dx*(1-dy),c=(1-dx)*dy,d=dx*dy;
        // Interpolate the two sides of a shoreline independently, keeping
        // the antialiased transition about one output pixel wide.
        const m=land[p],n=land[p+1],r=land[q],s=land[q+1];
        if(m!==n||m!==r||m!==s){
          const cover=a*m+b*n+c*r+d*s;
          if(cover>0&&cover<1){
            const t=Math.min(1,Math.max(0,.5+sharpness*(cover-.5)));
            const dry=t/cover,wet=(1-t)/(1-cover);
            a*=m?dry:wet;b*=n?dry:wet;c*=r?dry:wet;d*=s?dry:wet;
          }
        }
        const i=4*p,k=4*q;
        for(let ch=0;ch<3;ch++)out[j+ch]=src[i+ch]*a+src[i+4+ch]*b+src[k+ch]*c+src[k+4+ch]*d;
        out[j+3]=255;
      }
    }
    g.putImageData(im,0,0); // putImageData ignores the band's canvas transform
  };
}

// River outlines are already width-aware paths. Clip at the map boundary
// before filling, so only the river layer is affected by the land mask.
function pngRivers(color){
  const land=new Path2D(coastlineClip()),rivers=model.rivers.map(r=>new Path2D(ribbon(r)));
  return g=>{
    g.save();g.clip(land);g.fillStyle=color;
    for(const path of rivers)g.fill(path);
    g.restore();
  };
}

// Size the SVG viewport before decoding. Drawing a native-size cached bitmap
// would magnify the same pixels, especially on fine contours and text.
async function pngVector(svg,width,height){
  const xml=svg.replace(/^<svg\b[^>]*>/,tag=>tag
    .replace(/\s(?:width|height|preserveAspectRatio)="[^"]*"/g,"")
    .replace(/>$/, ' width="'+width+'" height="'+height+'" preserveAspectRatio="none">'));
  const img=new Image(),url=URL.createObjectURL(new Blob([xml],{type:"image/svg+xml;charset=utf-8"}));
  try{
    img.src=url;await img.decode();
    if(!img.naturalWidth||!img.naturalHeight)throw Error("SVG");
    return img;
  }finally{URL.revokeObjectURL(url);}
}
