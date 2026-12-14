// Decode the two relief palettes only, leaving blue river strokes on land.
// One RGB unit of tolerance accommodates browser colour rounding.
let reliefWater;
function reliefPalette(){
  if(reliefWater)return reliefWater;
  const set=reliefWater=new Set();
  for (const colors of [waterColors,["#214c6d","#2b6280","#397c94","#528fa2","#78adb4","#9ecac7"]])
    for(const [r,g,b] of ramp(colors))for(let x=-1;x<=1;x++)for(let y=-1;y<=1;y++)for(let z=-1;z<=1;z++)
      set.add(((Math.round(r)+x)<<16)|((Math.round(g)+y)<<8)|(Math.round(b)+z));
  return set;
}
function clearReliefSpots(m,w,h){
  // Tiny isolated false matches occur at antialiased river edges.
  const seen=new Uint8Array(m.length),q=new Int32Array(m.length);
  for(let i=0;i<m.length;i++){
    if(m[i]||seen[i])continue;
    let n=1;q[0]=i;seen[i]=1;
    function add(j){if(!seen[j]&&!m[j]){seen[j]=1;q[n++]=j;}}
    for(let k=0;k<n;k++){
      const j=q[k];
      if(j%w)add(j-1);if(j%w<w-1)add(j+1);
      if(j>=w)add(j-w);if(j+w<m.length)add(j+w);
    }
    if(n<6)for(let k=0;k<n;k++)m[q[k]]=1;
  }
}