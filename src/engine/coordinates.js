// Older projects specify just a centre and cover 42 degrees on either side.
// Keep the midpoint for older readers, but derive all row positions from edges.
function latitudeBounds(cfg){
  const {lat=0,latN=lat+42,latS=lat-42}=cfg;
  if(!Number.isFinite(latN)||!Number.isFinite(latS)||latN>90||latS< -90||latN<=latS)
    throw Error("Invalid latitude bounds");
  return {lat:(latN+latS)/2,latN,latS};
}
