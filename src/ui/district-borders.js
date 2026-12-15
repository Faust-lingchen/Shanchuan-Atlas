// Only a land/land interface can be an administrative line. The closed
// polygons used to paint the fills include coasts, and cannot serve as strokes.
const districtBorders=(()=>{
  const patterns={
    atlas:["双点划线",[8.5,3.65,.32,3.1,.32,3.65]],
    dashdot:["单点划线",[7.6,3.4,.32,3.4]],
    dash:["短虚线",[4,2.8]],
    solid:["细实线",[]]
  };
  const types=["auto","atlas","dashdot","dash","solid"];
  const fmt=placeArt.fmt;
  // Each vertex stores its east and south edges, four bits apiece.
  // Leave the grid intact. All coordinates below are in source pixels.
  function trace(a,land,W,H,items,root){
    const stride=W+1,E=new Uint8Array(stride*(H+1)),seen=new Uint8Array(E.length);
    const overrides=new Uint8Array(root.length);
    for(const item of items)overrides[item.id]=Math.max(0,types.indexOf(item.stroke));
    function code(i,j){
      const x=root[i],y=root[j],sub=x===y;
      // A province may provide the domestic style but never styles its
      // country's international border. Resolve explicit conflicts by ID.
      const m=sub?(i===x?0:i):x,n=sub?(j===y?0:j):y;
      const pick=overrides[Math.min(m,n)]||overrides[Math.max(m,n)];
      return (sub?6:1)+pick;
    }
    let count=0;
    for(let y=0,i=0;y<H;y++){
      for(let x=0;x<W;x++,i++){
        if(!land[i])continue;
        const v=i+y;
        if(x&&land[i-1]&&a[i-1]!==a[i]){E[v]|=code(a[i-1],a[i])<<4;count++;}
        if(y&&land[i-W]&&a[i-W]!==a[i]){E[v]|=code(a[i-W],a[i]);count++;}
      }
    }
    const bands=new Map();
    // Walk in both directions from a seed. Stop at junctions rather than
    // pairing arbitrary countries across a T or a diagonal contact.
    function extend(prev,v,key,pts){
      for(;;){
        let next=-1,num=0;
        if((E[v]&15)===key&&v+1!==prev){next=v+1;num++;}
        if((E[v-1]&15)===key&&v-1!==prev){next=v-1;num++;}
        if((E[v]>>4)===key&&v+stride!==prev){next=v+stride;num++;}
        if((E[v-stride]>>4)===key&&v-stride!==prev){next=v-stride;num++;}
        if(num!==1)return;
        const at=Math.min(next,v),bit=Math.abs(next-v)===1?1:2;
        if(seen[at]&bit)return;
        seen[at]|=bit;
        pts.push(next);prev=v;v=next;
      }
    }
    function emit(v,key,bit){
      const end=v+(bit===1?1:stride),pts=[v];
      seen[v]|=bit;
      extend(end,v,key,pts);
      pts.reverse();pts.push(end);extend(v,end,key,pts);
      // Only the display curve is filtered. Keep land/sea endpoints,
      // junctions and ordinary straight runs pinned to their grid vertices.
      const x=t=>t%stride,y=t=>(t/stride)|0;
      const last=pts.length-1,closed=pts[last]===pts[0];
      const get=i=>pts[closed?(i+last)%last:Math.min(last,Math.max(i,0))];
      function smooth(i,f){
        if(last<=4||!closed&&(i===0||i===last))return f(pts[i]);
        return (f(get(i-2))+4*f(get(i-1))+6*f(pts[i])+4*f(get(i+1))+f(get(i+2)))/16;
      }
      const xy=(a,b)=>fmt(a)+" "+fmt(b);
      let px=smooth(0,x),py=smooth(0,y);
      let line="M"+xy(px,py),straight=true;
      for(let j=1;j<last;j++){
        const bx=smooth(j,x),by=smooth(j,y),qx=smooth(j+1,x),qy=smooth(j+1,y);
        if(bx-px===qx-bx&&by-py===qy-by)straight=true;
        else{
          if(straight)line+="L"+xy((px+bx)/2,(py+by)/2);
          line+="Q"+xy(bx,by)+" "+xy((bx+qx)/2,(by+qy)/2);
          straight=false;
        }
        px=bx;py=by;
      }
      line+=closed?"Z":"L"+xy(x(pts[last]),y(pts[last]));
      if(!bands.has(key))bands.set(key,[]);
      bands.get(key).push(line);
    }
    if(count)for(let v=0;v<E.length;v++){
      const e=E[v];if(!e)continue;
      if((e&15)&&!(seen[v]&1))emit(v,e&15,1);
      if((e>>4)&&!(seen[v]&2))emit(v,e>>4,2);
    }
    for(const [k,arcs] of bands)bands.set(k,arcs.join(""));
    return {bands,count};
  }
  // A single path carries each boundary. Its faint, identically dashed
  // casing improves contrast over dark colors without filling the gaps.
  function metrics(style,sub,pattern,u){
    const pen=style.width*(sub?.46*(style.subWeight??100)/100:.72);
    const scale=Math.max(1,pen*.78)*(sub?.70:1);
    const dash=patterns[pattern][1].map(n=>fmt(u*scale*n)).join(" ");
    return {weight:fmt(pen*u),casing:fmt((pen+Math.min(pen*1.12,sub?.60:1.03))*u),dash};
  }
  function draw(shape,style,u){
    if(!style.width||!shape?.count)return "";
    let ink="";
    for(const [key,d] of [...shape.bands].sort((a,b)=>b[0]-a[0])){
      const sub=key>=6;
      if(sub?style.subWeight===0||style.subs===false||style.layers?.provinceLine===false:style.layers?.countryLine===false)continue;
      const pattern=types[(key-1)%5]==="auto"?(sub?style.subBorder||"dash":style.border):types[(key-1)%5];
      const {weight,casing,dash}=metrics(style,sub,pattern,u),id="da-line-"+key;
      ink+='<g data-boundary="'+(sub?"province":"country")+'" data-pattern="'+pattern+'" stroke="'+(sub?style.layers?.provinceInk||style.ink:style.ink)+'" stroke-width="'+weight+'"'+
           (dash?' stroke-dasharray="'+dash+'"':"")+'>'+
           '<use href="#'+id+'" stroke="#fffdf4" opacity="'+(sub?.36:.52)+'" stroke-width="'+casing+'"/>'+
           '<path id="'+id+'" stroke-opacity="'+(sub?.82:1)+'" d="'+d+'"/></g>';
    }
    if(!ink)return '';
    return '<g id="district-borders" stroke="'+style.ink+'" fill="none" stroke-linecap="round" stroke-linejoin="round">'+ink+'</g>';
  }
  // The stage zooms an HTML parent, so non-scaling-stroke alone cannot
  // hold line weights. Change just the live attributes, never the print SVG.
  function rescale(layer,style,k){
    if(!style||!style.width||layer.hidden||!(k>0))return;
    const u=clamp(k*placeArt.unit(),.97,1.40)/k;
    if(+layer.dataset.penUnit===u)return;
    layer.dataset.penUnit=u;
    for(const group of layer.querySelectorAll("[data-boundary]")){
      const {weight,casing,dash}=metrics(style,group.dataset.boundary==="province",group.dataset.pattern,u);
      group.setAttribute("stroke-width",weight);
      group.querySelector("use").setAttribute("stroke-width",casing);
      if(dash)group.setAttribute("stroke-dasharray",dash);
    }
  }
  return {trace,draw,rescale,patterns};
})();
