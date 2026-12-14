// Multiple-source priority flood. The final receivers prefer steepest descent;
// flats follow the flood tree towards a mapped channel or coastal outlet.
function delineate({w,h,mask,meters,rivers}) {
  const n=w*h, heap=new Int32Array(n), order=new Int32Array(n), rank=new Int32Array(n);
  const filled=meters.slice(), ids=new Int32Array(n), link=new Int32Array(n).fill(-1);
  let used=0,count=0;
  const map=new Map(rivers.map(r=>[r.id,r]));
  function root(r) {
    const seen=new Set();
    while(map.has(r.parent)&&!seen.has(r.parent)){seen.add(r.id);r=map.get(r.parent);}
    return r.id;
  }
  function push(i){
    let j=used++;
    while(j>0){
      const p=(j-1)>>1;
      if(filled[heap[p]]<=filled[i])break;
      heap[j]=heap[p];j=p;
    }
    heap[j]=i;rank[i]=-1;
  }
  function pop(){
    const result=heap[0],v=heap[--used];let j=0;
    while(2*j+1<used){
      let k=2*j+1;
      if(k+1<used&&filled[heap[k+1]]<filled[heap[k]])k++;
      if(filled[v]<=filled[heap[k]])break;
      heap[j]=heap[k];j=k;
    }
    heap[j]=v;return result;
  }
  for(const r of rivers){
    const basin=root(r);
    for(let a=1;a<r.path.length;a++){
      const [x,y]=r.path[a-1], [u,v]=r.path[a],m=Math.ceil(Math.hypot(u-x,v-y)*1.6)||1;
      for(let j=0;j<=m;j++){
        const X=Math.floor(x+(u-x)*j/m),Y=Math.floor(y+(v-y)*j/m);
        if(X>=0&&Y>=0&&X<w&&Y<h&&mask[Y*w+X])ids[Y*w+X]=basin;
      }
    }
  }
  for(let i=0;i<n;i++){
    if(!mask[i])continue;
    const x=i%w;
    if(ids[i]||!x||x===w-1||i<w||i>=n-w||!mask[i-1]||!mask[i+1]||!mask[i-w]||!mask[i+w]){
      if(!ids[i])ids[i]=-i-1;
      push(i);
    }
  }
  const offsets=[-w,w,-1,1,-w-1,-w+1,w-1,w+1];
  while(used){
    const i=pop(),x=i%w;order[count++]=i;rank[i]=count;
    for(const d of offsets){
      const j=i+d;
      if(!mask[j]||rank[j]||Math.abs(j%w-x)>1)continue;
      link[j]=i;filled[j]=Math.max(filled[j],filled[i]);push(j);
    }
  }
  for(let t=0;t<count;t++){
    const i=order[t];if(ids[i])continue;
    let best=link[i],max=0;
    for(let k=0;k<8;k++){
      const j=i+offsets[k];
      if(!mask[j]||rank[j]>=rank[i])continue;
      const grad=(filled[i]-filled[j])*(k<4?1:.70710678);
      if(grad>max){best=j;max=grad;}
    }
    ids[i]=ids[best];
  }
  return ids;
}