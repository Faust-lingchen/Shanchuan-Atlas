// A district has one owner. Its focused-country placement belongs to that
// district and follows it on reassignment. Zoom and language never select slots.
const districtLayouts=(()=>{
  const keys=["world","atlas","local","outline","focus"];
  const names={world:"世界图",atlas:"综合图",local:"国内图",outline:"白底图",focus:"单国图",original:"原工程"};
  const key=s=>s.focus?"focus":s.layers.mode==="legacy"?"atlas":s.layers.mode;
  function read(raw){
    if(!raw||typeof raw!=="object"||Array.isArray(raw))return;
    const slots={};
    for(const k of keys){
      if(!Object.hasOwn(raw,k)||!Array.isArray(raw[k]))continue;
      const points=districtType.read(raw[k]);
      if(!raw[k].length||points.length)slots[k]=points;
    }
    if(Object.keys(slots).length)return slots;
  }
  // Missing means inherit a pre-Beta 5 placement. An explicit empty array
  // asks the layout engine to place this name automatically on this map.
  function effective(o,s){
    const points=o?.captionLayouts?.[key(s)];
    if(!points)return o;
    return {...o,captions:points.length?points:undefined};
  }
  function write(o,k,points){
    const slots={...o.captionLayouts};
    if(points===undefined)delete slots[k];else slots[k]=points;
    if(Object.keys(slots).length)o.captionLayouts=slots;
    else delete o.captionLayouts;
  }
  function sources(o,s){
    if(!o)return [];
    const k=key(s),slots=o.captionLayouts||{},choices=[];
    if(o.captions&&Object.hasOwn(slots,k))choices.push({key:"original",points:o.captions});
    for(const id of keys)if(id!==k&&slots[id]?.length)choices.push({key:id,points:slots[id]});
    return choices;
  }
  return {key,names,read,effective,write,sources};
})();
