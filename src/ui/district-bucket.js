// A wall lies BETWEEN two cells. A cell touched by a river always has an
// owner. Bit 1 blocks the left neighbour and bit 2 the neighbour above.
const districtBucket=(()=>{
  function segment(walls,w,h,a,b,added){
    if(!Number.isFinite(a[0]+a[1]+b[0]+b[1]))return;
    if(a[0]>b[0]||a[0]===b[0]&&a[1]>b[1])[a,b]=[b,a];
    const dx=b[0]-a[0],dy=b[1]-a[1],sy=dy<0?-1:1;
    let x=Math.round(a[0]),y=Math.round(a[1]);
    const X=Math.round(b[0]),Y=Math.round(b[1]);
    // Walk the nearest grid vertices in crossing order. At a tie take
    // one turn, then the other. Diagonals cannot leak or leave blanks.
    while(x<X||y!==Y){
      if(y===Y||x<X&&(x+.5-a[0])*Math.abs(dy)<=dx*sy*(y+.5*sy-a[1])){
        if(y>0&&y<h&&x>=0&&x<w){
          const i=y*w+x;
          if(added&&!(walls[i]&2))added.push(i,i-w);
          walls[i]|=2;
        }
        x++;
      }else{
        const row=sy>0?y:y-1;
        if(x>0&&x<w&&row>=0&&row<h){
          const i=row*w+x;
          if(added&&!(walls[i]&1))added.push(i,i-1);
          walls[i]|=1;
        }
        y+=sy;
      }
    }
  }
  function barriers(rivers,w,h,centerline){
    const walls=new Uint8Array(w*h);
    for(const river of rivers){
      const line=centerline(river);
      for(let i=1;i<line.length;i++)segment(walls,w,h,line[i-1],line[i]);
    }
    return walls;
  }

  // Scan a single owner. Hover yields to the browser between batches,
  // while a click can finish the very same search synchronously.
  function* region(grid,land,w,start,walls,labels=null,label=1){
    if(!land[start])return null;
    const source=grid[start],seen=labels||new Uint8Array(grid.length);
    const match=i=>land[i]&&grid[i]===source&&!seen[i];
    const stack=[start],runs=[];
    let count=0,x0=w,x1=0,y0=grid.length/w,y1=0,budget=0;
    while(stack.length){
      const seed=stack.pop();
      if(!match(seed))continue;
      const left=seed-seed%w,right=left+w,row=left/w;
      let a=seed,b=seed+1;
      while(a>left&&match(a-1)&&!(walls&&walls[a]&1))a--;
      while(b<right&&match(b)&&!(walls&&walls[b]&1))b++;
      seen.fill(label,a,b);runs.push(a,b);count+=b-a;
      x0=Math.min(x0,a-left);x1=Math.max(x1,b-left);
      y0=Math.min(y0,row);y1=Math.max(y1,row+1);
      for(let offset=-w;offset<=w;offset+=2*w){
        if(a+offset<0||a+offset>=grid.length)continue;
        let inRun=false;
        for(let j=a+offset;j<b+offset;j++){
          const found=match(j)&&!(walls&&walls[offset>0?j:j+w]&2);
          if(found&&(!inRun||walls&&walls[j]&1))stack.push(j);
          inRun=found;
        }
      }
      if((budget+=b-a+16)>=32768){budget=0;yield;}
    }
    // An open channel can be walked around. Require a wall with an
    // unreachable cell of this same owner on its far side. An unrelated
    // island, a coast, or a pre-existing border cannot qualify.
    let cut=false;
    if(walls&&!labels)for(let k=0;k<runs.length&&!cut;k+=2){
      const a=runs[k],b=runs[k+1];
      if((walls[a]&1)&&match(a-1)||b%w&&(walls[b]&1)&&match(b)){cut=true;break;}
      for(let i=a;i<b;i++){
        if((walls[i]&2)&&match(i-w)||(walls[i+w]&2)&&match(i+w)){cut=true;break;}
      }
      if((budget+=b-a+16)>=32768){budget=0;yield;}
    }
    return {seen,runs,count,cut,x0,x1,y0,y1};
  }
  function finish(search){
    let step;
    do{step=search.next();}while(!step.done);
    return step.value;
  }
  function apply(work,part,id){
    for(let k=0;k<part.runs.length;k+=2)work.fill(id,part.runs[k],part.runs[k+1]);
    return part.count;
  }

  // Keep the preview separate from both the political artwork and exports.
  // Stage at most 512 KiB of pixels per pass. The full native canvas is
  // kept hidden until every band is ready, including when the pointer moves.
  function* paint(layer,part,color,w,h){
    const {x0,y0,x1,y1,seen,runs}=part;
    const width=x1-x0,height=y1-y0,rgb=parseInt(color.slice(1),16);
    layer.hidden=true;
    if(layer.width!==width)layer.width=width;
    if(layer.height!==height)layer.height=height;
    const rows=Math.min(height,Math.max(1,Math.floor(131072/width)));
    const ctx=layer.getContext("2d"),img=ctx.createImageData(width,rows);
    const pixels=new Uint32Array(img.data.buffer,img.data.byteOffset,width*rows);
    const rgba=(r,g,b,a)=>new Uint32Array(Uint8Array.of(r,g,b,a).buffer)[0];
    const edge=rgba(255,219,87,255),stripe=rgba(255,255,255,179),fill=rgba(rgb>>16,rgb>>8&255,rgb&255,119);
    const bands=Array.from({length:Math.ceil(height/rows)},()=>[]);
    for(let k=0;k<runs.length;k+=2){
      const y=Math.floor(runs[k]/w);
      bands[Math.floor((y-y0)/rows)].push(k);
      if((k&65535)===65534)yield;
    }
    let count=0;
    for(let n=0;n<bands.length;n++){
      const top=n*rows;
      if(n)pixels.fill(0);
      for(const k of bands[n]){
        const a=runs[k],b=runs[k+1],y=Math.floor(a/w);
        let j=(y-y0-top)*width+a%w-x0,phase=(a%w+y)%10;
        const first=a%w===0||!seen[a-1],last=b%w===0||!seen[b];
        for(let i=a;i<b;i++){
          const rim=i===a&&first||i+1===b&&last||!seen[i-w]||!seen[i+w];
          pixels[j++]=rim?edge:phase<2?stripe:fill;
          if(++phase===10)phase=0;
        }
        if((count+=b-a+8)>=65536){count=0;yield;}
      }
      ctx.putImageData(img,0,top,0,0,width,Math.min(rows,height-top));
      if(n+1<bands.length)yield;
    }
    layer.style.cssText="left:"+100*x0/w+"%;top:"+100*y0/h+"%;width:"+100*width/w+"%;height:"+100*height/h+"%";
    layer.hidden=false;
  }
  function highlight(...args){finish(paint(...args));}
  return {barriers,region,finish,apply,highlight,paint,segment};
})();
