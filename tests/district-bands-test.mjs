import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
import assert from "node:assert/strict";
const B=runInNewContext(readFileSync(new URL("../src/ui/district-bucket.js",import.meta.url),"utf8")+"\ndistrictBucket");
// Wide map, uneven last band, an interior hole, an irregular coast and
// alternating passages. Check every pixel without browser color conversion.
const w=4096,h=513,n=w*h,grid=new Uint16Array(n),land=new Uint8Array(n).fill(1);
grid.fill(1);
for(let y=1;y<h-1;y++){
  const i=y*w;
  if(y%4===0)grid.fill(2,i+43,i+810);
  if(y>66&&y<333)grid.fill(2,i+1221,i+1995);
  if(y%3===0)land.fill(0,i+3501,i+4010);
}
const part=B.finish(B.region(grid,land,w,0,null));
let peak=0,writes=0,allocs=0,bytes=new Uint8ClampedArray(n*4).fill(71);
const ctx={
  createImageData(x,y){peak=Math.max(peak,x*y*4);allocs++;return {data:new Uint8ClampedArray(x*y*4)}},
  putImageData(img,x,y,dx,dy,width,height){
    assert.equal(x+dx+dy,0);assert.equal(width,w);assert.ok(y+height<=h);
    bytes.set(img.data.subarray(0,width*height*4),y*w*4);writes++;
  }
};
const layer={width:0,height:0,hidden:false,style:{},getContext:()=>ctx};
const interrupted=B.paint(layer,part,"#abcdef",w,h);
while(!writes)assert.ok(!interrupted.next().done);
interrupted.return();assert.equal(layer.hidden,true);
B.highlight(layer,part,"#6892b3",w,h);
assert.equal(layer.hidden,false);assert.equal(allocs,2);assert.ok(peak<=512*1024);assert.ok(writes>10);
const edge=[255,219,87,255],stripe=[255,255,255,179],fill=[104,146,179,119],zero=[0,0,0,0];
for(let i=0;i<n;i++){
  const x=i%w,y=Math.floor(i/w),s=part.seen;
  const want=!s[i]?zero:!x||x===w-1||!s[i-1]||!s[i+1]||!s[i-w]||!s[i+w]?edge:(x+y)%10<2?stripe:fill;
  for(let k=0;k<4;k++)if(bytes[i*4+k]!==want[k])assert.fail("Preview mismatch at "+x+","+y);
}
console.log("Verified striped preview, transparent holes, cancellation and staging limit",peak,part.count);
