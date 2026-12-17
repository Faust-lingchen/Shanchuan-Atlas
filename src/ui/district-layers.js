// Display decisions never change owner IDs, province colours or network topology.
const districtLayers=(()=>{
  const modes={world:"世界",atlas:"综合",local:"国内",outline:"白底"};
  const fonts={serif:"Times New Roman,SimSun,Songti SC,serif",sans:"Arial,Microsoft YaHei UI,sans-serif",kai:"Georgia,KaiTi,STKaiti,serif"};
  const flags=["countryFill","provinceFill","countryLine","provinceLine","countryText","provinceText","capitals","cities","roads","rails","ships"];
  function read(s){
    const a=s?.layers,legacy=!!s&&!a;
    const l={mode:legacy?"legacy":typeof a?.mode==="string"&&Object.hasOwn(modes,a.mode)?a.mode:a?.mode==="legacy"?"legacy":"atlas",
      auto:a?.auto===true,paint:legacy||a?.paint==="own"?"own":"tint",
      provinceOpacity:numIn(a?.provinceOpacity,0,100,legacy?s.opacity??100:100),
      provinceInk:/^#[\da-f]{6}$/i.test(a?.provinceInk)?a.provinceInk:legacy&&/^#[\da-f]{6}$/i.test(s.ink)?s.ink:"#675c55"};
    for(const key of flags)l[key]=a?.[key]!==false;
    for(const level of ["country","province"]){
      const v=a?.[level];
      l[level]={font:typeof v?.font==="string"&&Object.hasOwn(fonts,v.font)?v.font:"serif",size:numIn(v?.size,50,200,100),
        gap:numIn(v?.gap,0,60,level==="country"&&!legacy?16:8),angle:numIn(v?.angle,-90,90,0)};
    }
    return l;
  }
  function preset(s,mode){
    if(!Object.hasOwn(modes,mode))return;
    const white=mode==="outline",local=mode==="local",L=s.layers;
    Object.assign(L,{mode,paint:local?"own":"tint",countryFill:!white,provinceFill:!white,
      countryLine:true,provinceLine:true,countryText:!local,provinceText:true});
    if(white)delete s.shading;
    s.labels=true;s.subs=mode!=="world";
    if(!s.subWeight)s.subWeight=100;
    if(!s.width)s.width=1.4;
    if(!s.opacity)s.opacity=100;
    if(!L.provinceOpacity)L.provinceOpacity=100;
    if(white||s.skin==="paper"){
      s.skin=white?"paper":"school";
      [s.sea,s.ink]=districtData.styles[s.skin].slice(1,3);
    }
  }
  const step=z=>z<1.6?0:z<3?1:z<6?2:3;
  const tier=(s,z,focus)=>s.layers.auto&&!focus?step(z):4;
  function resolve(s,z,focus=0){
    const level=tier(s,z,focus),layers={...s.layers};
    if(level<2)layers.provinceText=false;
    return {...s,focus,level,subs:s.subs&&level>0,layers};
  }
  const mix=(a,b,f)=>a.map((v,i)=>Math.round(v+(b[i]-v)*f));
  function colors(items,s){
    const l=s.layers,base=rgb(districtData.styles[s.skin][3]),out=[base],by=districtData.graph(items).byId;
    const seq=new Map();
    const ink=c=>s.skin==="vintage"?mix(c,[239,218,177],.32):c;
    const white=s.skin==="paper";
    for(const o of items)if(!o.parent){
      let c=ink(rgb(o.color));
      if(s.focus&&s.focus!==o.id)c=[222,225,224];
      else if(l.mode==="local"&&!s.focus)c=mix(base,c,.34);
      out[o.id]=white||!l.countryFill?base:mix(base,c,s.opacity/100);
    }
    // Stable across zoom, colour changes and reordering of the directory.
    // The stored province colour is reserved for the independent colour view.
    const shades=[.23,-.14,.09,-.23,.32,-.07,.16,-.185];
    for(const o of items.filter(o=>o.parent).sort((a,b)=>a.id-b.id)){
      const parent=by.get(o.parent),n=seq.get(o.parent)||0;
      seq.set(o.parent,n+1);
      const backdrop=out[o.parent]||base;
      if(!s.subs||white||!l.provinceFill||!parent||s.focus&&s.focus!==o.parent){out[o.id]=backdrop;continue;}
      const shade=shades[n%shades.length];
      const c=l.paint==="own"?ink(rgb(o.color)):mix(ink(rgb(parent.color)),shade<0?[33,40,52]:[255,255,255],Math.abs(shade));
      out[o.id]=mix(backdrop,c,l.provinceOpacity/100);
    }
    return out;
  }
  function route(o,s){
    const l=s.layers;
    if(!(o.kind==="rail"?l.rails:o.kind==="sea"?l.ships:l.roads))return false;
    if(s.level===0)return false;
    const g=o.grade||o.kind;
    return s.level>=3||!["regional","local","ferry"].includes(g)&&(s.level>=2||g!=="road");
  }
  function place(o,s){
    if(o.kind==="capital")return s.layers.capitals;
    if(o.kind!=="city")return true;
    return s.layers.cities&&s.level>0&&(s.level>=3||o.symbol!=="town");
  }
  return {modes,fonts,read,preset,tier,resolve,colors,route,place};
})();
