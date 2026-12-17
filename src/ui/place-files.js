// Table coordinates are pixels from the upper left of the source map.
// Keep dimensions in every CSV record so a renamed or sorted sheet is portable.
const placeFiles=(()=>{
  const A=placeArt;
  const aliases=new Map([["\u57ce\u5e02", "city"], ["\u9996\u90fd", "capital"], ["\u5c71\u5cf0", "peak"], ["\u5c9b\u5c7f", "island"], ["\u5c71\u8109", "range"], ["\u6cb3\u6d41", "river"], ["\u6d77\u6d0b", "sea"], ["\u6e56\u6cca", "lake"], ["\u6d77\u5ce1", "strait"], ["\u533a\u57df", "region"], ["\u5730\u6807","landmark"],["\u6e2f\u53e3","port"],["\u673a\u573a","airport"],["\u9057\u5740","ruin"],["rivers", "river"], ["ocean", "sea"]]);
  const appearance=["font","family","color","halo","bold","width","size","gap","min","symbol","autoHalo"];
  const headers=["name","alias","kind","x","y","w","h",...appearance,"angle","bend","manual","dx","dy","peak","snap","on"];
  const flags=["manual","bold","peak","snap","on","autoHalo"];
  const numbers=["size","width","gap","min","angle","bend","dx","dy"];
  function style(o){
    const safe=A.make(o);
    return Object.fromEntries(appearance.map(k=>[k,safe[k]]));
  }
  function presets(arr){
    if(!Array.isArray(arr))return [];
    const out=[];
    for(const t of arr.slice(0,32)){
      const title=typeof t?.title==="string"?t.title.trim().slice(0,24):"";
      if(title&&!out.some(x=>x.title===title))out.push({title,...style(t)});
    }
    return out;
  }
  const risk=/^[\s]*[=+\-@'＝＋－＠]/u;
  function csv(rows){
    function cell(a){
      const s=typeof a==="string"&&risk.test(a)?"'"+a:String(a??"");
      return '"'+s.replaceAll('"','""')+'"';
    }
    return "\ufeff"+rows.map(row=>row.map(cell).join(",")).join("\r\n")+"\r\n";
  }
  function table(text){
    const records=[];let row=[],field="",quote=false,closed=false;
    const fail=()=>{throw Error("请检查 CSV 的分隔符、双引号及列数。");};
    for(let i=0;i<=text.length;i++){
      const c=text[i]??"\n";
      if(quote){
        if(c!=='"')field+=c;
        else if(text[i+1]==='"'){field+='"';i++;}
        else{quote=false;closed=true;}
      }else if(c===","||c==="\n"||c==="\r"){
        row.push(field);field="";closed=false;
        if(row.length>80)fail();
        if(c!==","){
          if(row.some(s=>s.trim()))records.push(row);
          if(records.length>1501)throw Error("最多可导入 1500 个地名。");
          row=[];if(c==="\r"&&text[i+1]==="\n")i++;
        }
      }else if(closed)fail();
      else if(c==='"'){if(field)fail();quote=true;}
      else field+=c;
    }
    if(quote||!records.length)fail();
    // CSV headers are part of the interchange format in both languages.
    const translation=new Map([["\u5730\u540d", "name"], ["\u540d\u79f0", "name"], ["\u526f\u540d", "alias"], ["\u7c7b\u522b", "kind"], ["\u7c7b\u578b", "kind"], ["\u6a2a\u5750\u6807", "x"], ["\u7eb5\u5750\u6807", "y"], ["Name", "name"], ["Alias", "alias"], ["Type", "kind"], ["Category", "kind"], ["Place", "name"]]);
    const columns=records.shift().map(k=>translation.get(k.trim())||[...headers,"popTarget"].find(t=>t.toLowerCase()===k.trim().toLowerCase()));
    if(!["name","x","y"].every(k=>columns.includes(k)))throw Error("CSV 表头至少需要 name、x 和 y。");
    return records.map(cells=>{
      if(cells.length!==columns.length)fail();
      const obj={};
      columns.forEach((key,j)=>{
        const s=cells[j];if(!key||!s.trim())return;
        if(flags.includes(key))obj[key]=["true","1","yes","\u662f"].includes(s.trim().toLowerCase());
        else obj[key]=s[0]==="'"&&risk.test(s.slice(1))?s.slice(1):s;
      });
      return obj;
    });
  }
  function parse(text,json,defaultKind="city"){
    text=text.replace(/^\ufeff/,"");
    const doc=json?JSON.parse(text):table(text);
    const rows=Array.isArray(doc)?doc:doc?.items;
    if(!Array.isArray(rows)||!rows.length||rows.length>1500)throw Error("请选择含 1 至 1500 条地名的表格。");
    const number=v=>typeof v==="number"||typeof v==="string"&&v.trim()?Number(v):NaN;
    return rows.map((row,i)=>{
      const bad=()=>{throw Error("第 "+(i+1)+" 条地名的名称、类别或坐标无效，未导入。");};
      if(typeof row?.name!=="string"||!row.name.trim()||row.name.length>48)bad();
      const x=number(row.x),y=number(row.y),W=number(row.w??doc.w??w),H=number(row.h??doc.h??h);
      if(![W,H,x,y].every(Number.isFinite)||x<0||y<0||x>=W||y>=H)bad();
      const rawKind=String(row.kind||defaultKind).trim().toLowerCase(),kind=aliases.get(rawKind)||rawKind,k=Object.keys(A.types).find(id=>id===kind||A.types[id][0].toLowerCase()===kind);
      if(!k)bad();
      const o={...row,kind:k,x:x*(w/W),y:y*(h/H)};
      for(const a of numbers)if(Object.hasOwn(row,a)){
        o[a]=number(row[a]);if(!Number.isFinite(o[a]))bad();
      }
      if(row.popTarget!=null&&row.popTarget!==""){
        o.popTarget=number(row.popTarget);
        if(!Number.isSafeInteger(o.popTarget)||o.popTarget<0||o.popTarget>1e11)throw Error("城市人口需为 0 至 1000 亿之间的整数。");
      }
      if(o.dx)o.dx*=w/W;if(o.dy)o.dy*=h/H;
      if(W!==w||H!==h)delete o.dock;
      return A.make(o);
    });
  }
  function send(items,json){
    if(!items.length)return hint("请先添加地名。");
    const cols=items.some(o=>o.popTarget!=null)?[...headers,"popTarget"]:headers;
    const text=json?JSON.stringify({format:"Shanchuan-Atlas/places",w,h,items},null,2):
      csv([cols,...items.map(o=>cols.map(k=>k==="w"?w:k==="h"?h:o[k]))]);
    download(new Blob([text],{type:json?"application/json":"text/csv;charset=utf-8"}),json?"places.json":"places.csv");
  }
  return {style,presets,csv,parse,send};
})();
