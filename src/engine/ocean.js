// Only edge-connected water is ocean. Inland lakes do not depress the
// continental surface. On fully inland crops no coastal ramp is applied.
function oceanMask(mask,w,h){
  const seen=new Uint8Array(mask.length), queue=new Int32Array(mask.length);
  let first=0,last=0;
  function add(i){if(!mask[i]&&!seen[i]){queue[last++]=i;seen[i]=1;}}
  for(let x=0;x<w;x++){add(x);add((h-1)*w+x);}
  for(let y=0;y<h;y++){add(y*w);add(y*w+w-1);}
  while(first<last){
    const i=queue[first++];
    if(i%w)add(i-1);if(i%w<w-1)add(i+1);
    if(i>=w)add(i-w);if(i+w<mask.length)add(i+w);
  }
  return seen;
}