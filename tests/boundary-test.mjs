// node boundary-test.mjs [3.8-example.json]
// Tests use a fixed input. A lot of genuine features are small, so measure
// changes on land only and also check the survival of known synthetic features.
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const src=readFileSync(new URL('../dist/engine.js',import.meta.url),'utf8');
const {packHabitat,dominantHabitat,tidyEcotones,buildEcology,makeMap}=
 new Function('self','Math',src+';return {packHabitat,dominantHabitat,tidyEcotones,buildEcology,makeMap}')({postMessage(){}},Object.create(Math));
function metrics({biome:b,w,h}){
 const n=w*h,d=[1,-1,w,-w,w-1,-w+1,w+1,-w-1];let spots=0,cross=0,thin=0;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=y*w+x,c=b[i];if(!c)continue;
  if(x+1<w&&y+1<h&&c===b[i+w+1]&&b[i+1]&&b[i+1]===b[i+w]&&b[i+1]!==c)cross++;
  if(!x||!y||x>=w-1||y>=h-1)continue;
  let own=0,between=0,land=0;
  for(let j=0;j<8;j++){
   const v=b[i+d[j]];if(v)land++;
   if(v===c)own++;
   if(j%2&&v!==c&&v===b[i+d[j-1]])between++;
  }
  if(land===8&&!own)spots++;
  if(land===8&&own<=2&&between>=2)thin++;
 }
 return {spots,cross,thin};
}
function synthetic(level){
 const w=73,h=33,n=w*h,mask=new Uint8Array(n).fill(1),meters=new Float32Array(n).fill(120);
 const trees=packHabitat(13,7.1,0),grass=packHabitat(13,6.53,0),habitat=new Uint32Array(n).fill(trees);
 const banks=new Float32Array(n),p=(x,y)=>y*w+x;
 const streak=[];
 for(let i=0;i<9;i++){const k=p(i+6,i+5);streak.push(k);habitat[k]=grass;}
 for(let y=0;y<h;y++)for(let x=48;x<w;x++){
   const i=p(x,y);mask[i]=x>49?1:0;habitat[i]=mask[i]?grass:0;
 }
 // A narrow longitudinal feature, supported by underlying hydrology.
 for(let y=4;y<29;y++){const i=p(36,y);habitat[i]=packHabitat(14,12,.9);banks[i]=1;}
 const peak=p(22,12);meters[peak]=3700;habitat[peak]=packHabitat(-11,13,0);
 const island=p(25,25);habitat[island]=grass;
 for(const d of [-1,1,w,-w]){mask[island+d]=0;habitat[island+d]=0;}
 const biome=Uint8Array.from(habitat,dominantHabitat),before=biome.slice(),high=meters.slice();
 tidyEcotones({w,h,mask,meters,habitat,biome,banks},level);
 assert.equal(biome[island],before[island]);assert.equal(biome[peak],11);
 for(let y=4;y<29;y++)assert.equal(biome[p(36,y)],12);
 assert.ok(streak.every(i=>biome[i]===6));
 for(let y=0;y<h;y++)for(let x=48;x<w;x++)assert.equal(biome[p(x,y)],before[p(x,y)]);
 assert.deepEqual(high,meters);
 assert.ok(biome.every((v,i)=>v===dominantHabitat(habitat[i])&&!!v===!!mask[i]));
}
function snapshot(name){
 const s=JSON.parse(readFileSync(name,'utf8')).studio.snapshot,n=s.w*s.h;
 let buf=Buffer.from(s.fields.data,'base64');if(s.fields.gzip)buf=gunzipSync(buf);
 let offset=0;
 for(const [key,T] of Object.entries({meters:Float32Array,elevation:Uint8Array,mask:Uint8Array,shade:Uint8Array,biome:Uint8Array,rainfall:Uint8Array,temperature:Int8Array,depth:Uint8Array,locks:Uint8Array,habitat:Uint32Array})){
   const end=offset+n*T.BYTES_PER_ELEMENT;
   s[key]=new T(buf.buffer.slice(buf.byteOffset+offset,buf.byteOffset+end));offset=end;
 }
 return s;
}
for(const level of [1,2,3])synthetic(level);
const w=640,h=420,mask=Uint8Array.from({length:w*h},(_,i)=>Math.hypot((i%w-315)/299,((i/w|0)-210)/191)<1);
const base=process.argv[2]?snapshot(process.argv[2]):makeMap({w,h,mask,dem:null,layers:{},cfg:{points:20000,seed:'314159',lat:22,rain:110,density:95,amplitude:100,lakes:0}});
const digest=()=>createHash('sha256').update(base.mask).update(base.meters).update(base.temperature).update(base.rainfall).update(JSON.stringify(base.rivers)).digest('hex');
const sig=digest();
const referenceSeed=base.ecoSpec?.seed||'314159';
const cases=[[referenceSeed,0,100,100,55],['alpine',-8,85,75,100],['dry',7,48,20,85],['monsoon',3,155,155,92],['quiet',0,110,65,0]];
for(const [seed,warmth,moisture,banks,variation] of cases){
  const generate=boundary=>({...base,...buildEcology({...base,ecology:{seed,warmth,moisture,banks,variation,boundary}})});
  const ref=generate(0),next=generate(2),before=metrics(ref),after=metrics(next);
  const edits=next.biome.reduce((s,b,i)=>s+(ref.biome[i]!==b),0);
  const count=base.mask.reduce((a,b)=>a+b,0);
  console.log(seed,before,'->',after,'changed',edits+'/'+count);
  assert.equal(digest(),sig);
  assert.ok(next.biome.every((v,i)=>v===dominantHabitat(next.habitat[i])&&!!v===!!base.mask[i]));
  assert.ok(edits<count*.10);
  assert.ok(after.cross+after.spots<=Math.max(5,.25*(before.cross+before.spots)));
  if(seed===referenceSeed){
    const replay=generate(2);assert.deepEqual(next.habitat,replay.habitat);
    if(process.argv[2]&&base.ecoSpec?.seed===referenceSeed&&base.ecoSpec?.cleanWetlands===true&&base.ecoSpec?.moisture===100){
      assert.deepEqual(ref.biome,base.biome);assert.deepEqual(ref.habitat,base.habitat);
    }
    for(const level of [1,3]){const other=generate(level);console.log('strength',level,metrics(other));}
  }
}
console.log('Boundary, coast, peak, channels, field integrity and repeatability checks passed');