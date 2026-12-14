// Synthetic, deterministic binary land mask. No input assets, external data,
// user settings, embedded text, timestamps or ancillary PNG chunks.
import {crc32,deflateSync} from "node:zlib";
import {writeFileSync} from "node:fs";
const w=1514,h=744;
let seed=0x810cd73f;
const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/2147483648-1);
const noiseTable=Float32Array.from({length:65536},random);
const mix=(a,b,f)=>a+(b-a)*f*f*(3-2*f);
function noise(x,y,s,offset){
  x/=s;y/=s;
  const a=Math.floor(x),b=Math.floor(y),i=(a+b*257+offset)&65535;
  const v=n=>noiseTable[(i+n)&65535];
  return mix(mix(v(0),v(1),x-a),mix(v(257),v(258),x-a),y-b);
}
const land=[
  [449,315,305,211,-.3],[327,266,174,105,.67],[303,474,145,84,-.91],
  [484,504,116,184,-.28],[619,445,158,86,.72],[746,312,224,139,.32],
  [837,204,134,179,.96],[1054,149,169,101,-.14],[1126,240,77,149,-.43],
  [1288,273,53,96,-.4],[1353,378,42,72,-.11],[1393,474,31,43,.54],
  [1120,542,181,100,-.53],[964,625,96,50,-.4],[1203,603,42,30,-.3],
  [801,534,60,26,.52],[859,569,33,19,.75],[178,559,33,83,.57],
  [100,406,40,57,.58],[179,128,60,32,-.13],[647,88,75,30,.26]
];
const inlets=[
  [326,112,96,62,.87],[120,325,124,41,-.11],[321,605,56,154,.6],
  [707,85,61,123,-.46],[886,379,125,71,.16],[520,355,49,24,-.95],
  [1156,403,130,66,.42],[1011,602,19,16,.1],[421,200,19,10,-.47]
];
function shapes(list){
  const shapes=list.map(([x,y,r,s,t])=>[x,y,r,s,Math.cos(t),Math.sin(t)]);
  return (x,y)=>{
    let max=-Infinity;
    for(const [cx,cy,rx,ry,c,s] of shapes){
      const u=x-cx,v=y-cy;
      if(Math.abs(u)>rx+ry+40||Math.abs(v)>rx+ry+40)continue;
      const d=((u*c+v*s)/rx)**2+((v*c-u*s)/ry)**2;
      max=Math.max(max,(1-Math.sqrt(d))*Math.min(rx,ry));
    }
    return max;
  };
}
const islands=shapes(land),bays=shapes(inlets);
const scan=Buffer.alloc((w+1)*h);
for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  function warp(base){
    let sum=0;
    for(const size of [160,80,40,20,10,5,2.5])
      sum+=noise(x,y,size,base+Math.round(71*size))*(size**.78)*.96;
    return sum;
  }
  const u=x+warp(317),v=y+warp(19317);
  const d=Math.min(islands(u,v),-bays(u,v));
  const rim=Math.min(x,w-1-x,y,h-1-y);
  if(d+noise(x,y,53,199)*13+noise(x,y,19,754)*7+noise(x,y,7,178)*3>Math.max(0,29-rim)*2.8&&rim>6)
    scan[(w+1)*y+1+x]=255;
}
function chunk(type,b=Buffer.alloc(0)){
  const raw=Buffer.concat([Buffer.from(type),b]);
  const len=Buffer.alloc(4),crc=Buffer.alloc(4);
  len.writeUInt32BE(b.length);crc.writeUInt32BE(crc32(raw));
  return Buffer.concat([len,raw,crc]);
}
const header=Buffer.alloc(13);
header.writeUInt32BE(w);header.writeUInt32BE(h,4);header[8]=8;
writeFileSync(new URL("sample.png",import.meta.url),Buffer.concat([
  Buffer.from("89504e470d0a1a0a","hex"),chunk("IHDR",header),
  chunk("IDAT",deflateSync(scan,{level:9})),chunk("IEND")
]));

