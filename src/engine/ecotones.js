// The ecology layer stores a continuous habitat and a separate categorical ID.
// Packed field (little-endian u32): 12-bit T, 12-bit effective moisture, 8-bit wetland affinity.
// Zero is reserved for water or an older snapshot without continuous data.
function packHabitat(t,m,q){
  return (Math.round(Math.min(4095,Math.max(1,(t+45)*40))) |
    (Math.round(Math.min(4095,Math.max(0,m*112)))<<12) |
    (Math.round(Math.min(1,Math.max(0,q))*255)<<24))>>>0;
}
const ecoLimits={ice:-5.5,tundra:-1.8,taiga:2.65,tropical:20.6,arid:3.4,steppe:6.7,forest:13.25};
function dominantHabitat(code){
  if(!code)return 0;
  const t=(code&4095)/40-45,m=((code>>>12)&4095)/112,q=code>>>24,L=ecoLimits;
  if(t<L.ice)return 11;
  if(t<L.tundra)return 10;
  if(q>=128)return 12;
  if(t<L.taiga)return m<L.arid?10:9;
  const hot=t>=L.tropical;
  return m<L.arid?(hot?1:2):m<L.steppe?(hot?3:4):m<L.forest?(hot?5:6):(hot?7:8);
}
