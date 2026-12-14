// Use the same baseline positions for SVG, bitmap export and preview.
const markNum=n=>+n.toFixed(3);
function labelLayerOn(){return studio.layers.some(l=>l.id==="elevation-labels"&&l.on&&l.opacity>0);}
function markCuts(geo){
  const size=geo.size,paths=[];
  for(const l of geo.labels){
    if(l.type!=="line"||l.detached||l.tight)continue;
    const p=l.glyphs,a=p[0],b=p.at(-1),e=.34*size;
    let path="M"+markNum(a.x-e*Math.cos(a.a))+" "+markNum(a.y-e*Math.sin(a.a));
    for(const g of p)path+="L"+markNum(g.x)+" "+markNum(g.y);
    path+="L"+markNum(b.x+e*Math.cos(b.a))+" "+markNum(b.y+e*Math.sin(b.a));
    paths.push(path);
  }
  return paths.join("");
}
function markMask(d,geo){
  if(!d.cfg.markGap||!geo.labels.length)return "";
  const cuts=markCuts(geo);
  // Keep the editable mask when every label uses a leader. A white
  // mask lets the layer switch restore all contours without any cuts.
  const holes=cuts?'<path d="'+cuts+'" fill="none" stroke="black" stroke-linejoin="round" stroke-width="'+markNum(.68*geo.size)+'"/>':"";
  return '<mask id="number-cuts" maskUnits="userSpaceOnUse" x="0" y="0" width="'+w+'" height="'+h+'" mask-type="luminance">'+
    '<rect width="'+w+'" height="'+h+'" fill="white"/>'+holes+'</mask>';
}
function markSymbol(l,size){
  if(l.type==="line"&&!l.detached)return "";
  const r=size*(l.type==="peak"?.30:l.type==="line"?.105:.18),n=markNum;
  if(l.type==="peak")return "M"+n(l.x)+" "+n(l.y-r*1.16)+"l"+n(r)+" "+n(1.87*r)+"h"+n(-2*r)+"Z";
  return "M"+n(l.x-r)+" "+n(l.y)+"a"+n(r)+" "+n(r)+" 0 1 0 "+n(2*r)+" 0a"+n(r)+" "+n(r)+" 0 1 0 "+n(-2*r)+" 0";
}
function markLeader(l,size){
  if(!l.detached)return "";
  const dx=l.tx-l.x,dy=l.ty-l.y;
  const f=Math.max(0,1-Math.min((markWidth(l.iso,size)/2+size*.16)/(Math.abs(dx)||1e-6),size*.49/(Math.abs(dy)||1e-6)));
  return f>0?"M"+markNum(l.x)+" "+markNum(l.y)+"L"+markNum(l.x+dx*f)+" "+markNum(l.y+dy*f):"";
}
function markSVG(d,geo){
  if(!d.cfg.topoLines||!d.cfg.topoLabels)return "";
  const {labels,size}=geo,n=markNum;
  let out='<g id="elevation-labels" fill="'+d.theme.ink+'" font-family="Times New Roman,SimSun,serif" font-size="'+n(size)+'" font-weight="bold" font-kerning="none" paint-order="stroke" stroke-linejoin="round" stroke="#fffce8" stroke-width="'+n(size*.11)+'">';
  for(const l of labels){
    const a=markLeader(l,size);
    if(a)out+='<path d="'+a+'" fill="none" stroke="#293d3e" stroke-width="'+n(size*.065)+'"/>';
  }
  for(const l of labels){
    const symbol=markSymbol(l,size);
    if(symbol)out+='<path d="'+symbol+'" fill="#141c1b" stroke-width="'+n(size*.065)+'"/>';
    const digits=l.glyphs,coords=key=>digits.map(g=>n(g[key])).join(" ");
    out+='<text data-kind="'+l.type+'" data-altitude="'+l.iso+'" data-anchor-x="'+n(l.x)+'" data-anchor-y="'+n(l.y)+'" '+
      (l.pin!=null?'data-manual="1" ':"")+(l.type!=="line"?'fill="#171f1e" ':"")+
      'x="'+coords("baseX")+'" y="'+coords("baseY")+'" rotate="'+digits.map(g=>n(g.a*180/Math.PI)).join(" ")+'">'+l.iso+'</text>';
  }
  return out+"</g>";
}
function bitmapLabels(c,d,geo){
  const {size,labels}=geo;
  c.save();
  c.lineCap="round";c.lineJoin="round";c.strokeStyle="#293d3e";c.lineWidth=size*.065;
  for(const l of labels){
    const path=markLeader(l,size);if(path)c.stroke(new Path2D(path));
  }
  c.textAlign="left";c.textBaseline="alphabetic";c.font='bold '+size+'px "Times New Roman",SimSun,serif';
  c.strokeStyle="#fffce8";c.lineWidth=size*.11;
  for(const l of labels){
    const symbol=markSymbol(l,size);
    if(symbol){const path=new Path2D(symbol);c.fillStyle="#141c1b";c.lineWidth=size*.065;c.stroke(path);c.fill(path);c.lineWidth=size*.11;}
    c.fillStyle=l.type==="line"?d.theme.ink:"#171f1e";
    for(const paint of ["strokeText","fillText"])for(const g of l.glyphs){
      c.save();c.translate(g.baseX,g.baseY);c.rotate(g.a);c[paint](g.char,0,0);c.restore();
    }
  }
  c.restore();
}
function inkContours(c,d,geo){
  const cuts=d.cfg.markGap?markCuts(geo):"";
  let penLayer=c;
  if(cuts){
    const surface=document.createElement("canvas");surface.width=w;surface.height=h;
    penLayer=ctx(surface);
  }
  penLayer.save();penLayer.lineJoin="round";penLayer.lineCap="round";penLayer.strokeStyle=d.theme.ink;
  for(const main of [false,true]){
    const pen=lineSettings(d,main);
    penLayer.lineWidth=pen.width;penLayer.globalAlpha=pen.alpha;
    for(const g of geo.groups.values())if(g.major===main)penLayer.stroke(new Path2D(g.parts.join("")));
  }
  if(cuts){
    penLayer.globalAlpha=1;penLayer.globalCompositeOperation="destination-out";
    penLayer.lineCap="butt";penLayer.lineWidth=geo.size*.68;penLayer.stroke(new Path2D(cuts));
    c.drawImage(penLayer.canvas,0,0);
  }
  penLayer.restore();
  bitmapLabels(c,d,geo);
}
