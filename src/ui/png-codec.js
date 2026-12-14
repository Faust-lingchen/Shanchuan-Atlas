// PNG, non-interlaced RGBA8. Each band shares the same deflate stream.
// A narrow overlap keeps strokes and glyphs at band edges away from canvas clipping.
const pngCodec=(()=>{
  const table=Uint32Array.from({length:256},(_,v)=>{
    for(let j=0;j<8;j++)v=(v>>>1)^((v&1)?0xedb88320:0);
    return v;
  });
  function chunk(tag,bytes=new Uint8Array()){
    const header=new Uint8Array(8),tail=new Uint8Array(4);
    new DataView(header.buffer).setUint32(0,bytes.length);
    let crc=-1;
    for(let i=0;i<4;i++)header[i+4]=tag.charCodeAt(i);
    for(let i=4;i<8;i++)crc=(crc>>>8)^table[(crc^header[i])&255];
    for(let i=0;i<bytes.length;i++)crc=(crc>>>8)^table[(crc^bytes[i])&255];
    new DataView(tail.buffer).setUint32(0,~crc);
    return new Blob([header,bytes,tail]);
  }
  function header(width,height){
    const info=new Uint8Array(13),d=new DataView(info.buffer);
    d.setUint32(0,width);d.setUint32(4,height);info[8]=8;info[9]=6;
    const density=new Uint8Array(9),ppm=new DataView(density.buffer);
    ppm.setUint32(0,11811);ppm.setUint32(4,11811);density[8]=1; // 300 pixels/inch
    return [Uint8Array.of(137,80,78,71,13,10,26,10),chunk("IHDR",info),chunk("pHYs",density)];
  }
  function filter(data,stride,height){
    const out=new Uint8Array((stride+1)*height);
    let i=0,j=0;
    for(let y=0;y<height;y++){
      out[j++]=1; // Sub, first pixel has no left neighbour
      const end=i+stride;
      for(let k=0;k<4;k++)out[j++]=data[i++];
      for(;i<end;i++)out[j++]=data[i]-data[i-4];
    }
    return out;
  }
  async function encode(width,height,draw,signal,advance){
    const sheet=document.createElement("canvas");
    // Bound the working canvas independently of the final image height.
    const pad=8,step=Math.min(1024,Math.floor(1572864/width));
    sheet.width=width;sheet.height=Math.min(height,step+2*pad);
    const g=ctx(sheet);
    if(!g)throw Error("canvas");
    const pieces=header(width,height);
    const stream=new CompressionStream("deflate"),writer=stream.writable.getWriter();
    const done=stream.readable.pipeTo(new WritableStream({
      write(data){pieces.push(chunk("IDAT",data));}
    }));
    try{
      for(let y=0;y<height;y+=step){
        signal.throwIfAborted();
        const rows=Math.min(height-y,step),offset=Math.max(0,y-pad);
        g.clearRect(0,0,width,sheet.height);
        g.save();g.translate(0,-offset);
        draw(g,offset,Math.min(sheet.height,height-offset));
        g.restore();
        if(g.isContextLost?.())throw Error("canvas");
        const data=g.getImageData(0,y-offset,width,rows).data;
        await writer.write(filter(data,4*width,rows));
        advance(y+rows);
        await new Promise(resolve=>setTimeout(resolve,0));
      }
      await writer.close();await done;
      pieces.push(chunk("IEND"));
      return new Blob(pieces,{type:"image/png"});
    }catch(error){
      await Promise.allSettled([writer.abort(error),done]);
      throw error;
    }finally{sheet.width=sheet.height=0;}
  }
  return {encode};
})();
