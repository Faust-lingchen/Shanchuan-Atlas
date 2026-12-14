// Shared between the canvas and the SVG exporter. Coefficients sum to one.
function ecoFade(x,center,radius){
  const k=Math.max(0,Math.min(1,.5+.5*(x-center)/radius));return k*k*(3-2*k);
}
function ecoWeights(code,width,out){
  const T=(code&4095)/40-45,M=((code>>>12)&4095)/112,E=ecoLimits;
  const tropical=ecoFade(T,E.tropical,3.6*width),tree=ecoFade(T,E.taiga,2.9*width);
  const ice=1-ecoFade(T,E.ice,2.35*width),tundra=1-ecoFade(T,E.tundra,2.1*width);
  const steppe=ecoFade(M,E.arid,1.9*width),forest=ecoFade(M,E.steppe,2.25*width);
  const humid=ecoFade(M,E.forest,3.15*width),flood=ecoFade((code>>>24)/255,.5,.48*width);
  const warm=(1-ice)*(1-tundra),dryland=warm*(1-flood);
  const boreal=dryland*(1-tree),south=dryland*tree;
  const dry=south*(1-forest)*(1-steppe),savanna=south*(1-forest)*steppe;
  const woods=south*forest*(1-humid),rainforest=south*forest*humid;
  out[1]=dry*tropical;out[2]=dry*(1-tropical);
  out[3]=savanna*tropical;out[4]=savanna*(1-tropical);
  out[5]=woods*tropical;out[6]=woods*(1-tropical);
  out[7]=rainforest*tropical;out[8]=rainforest*(1-tropical);
  out[9]=boreal*steppe;out[10]=(1-ice)*tundra+boreal*(1-steppe);
  out[11]=ice;out[12]=warm*flood;
}