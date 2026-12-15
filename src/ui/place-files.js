// Table coordinates are pixels from the upper left of the source map.
// Keep dimensions in every CSV record so a renamed or sorted sheet is portable.
const placeFiles=(()=>{
  const A=placeArt;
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
    const translation=new Map([["地名","name"],["名称","name"],["副名","alias"],["类别","kind"],["类型","kind"],["横坐标","x"],["纵坐标","y"]]);
    const columns=records.shift().map(k=>translation.get(k.trim())||headers.find(t=>t.toLowerCase()===k.trim().toLowerCase()));
    if(!["name","x","y"].every(k=>columns.includes(k)))throw Error("CSV 表头至少需要 name、x 和 y。");
    return records.map(cells=>{
      if(cells.length!==columns.length)fail();
      const obj={};
      columns.forEach((key,j)=>{
        const s=cells[j];if(!key||!s.trim())return;
        if(flags.includes(key))obj[key]=["true","1","是"].includes(s.trim().toLowerCase());
        else obj[key]=s[0]==="'"&&risk.test(s.slice(1))?s.slice(1):s;
      });
      return obj;
    });
  }
  function parse(text,json){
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
      const kind=row.kind||"city",k=Object.keys(A.types).find(id=>id===kind||A.types[id][0]===kind);
      if(!k)bad();
      const o={...row,kind:k,x:x*(w/W),y:y*(h/H)};
      for(const a of numbers)if(Object.hasOwn(row,a)){
        o[a]=number(row[a]);if(!Number.isFinite(o[a]))bad();
      }
      if(o.dx)o.dx*=w/W;if(o.dy)o.dy*=h/H;
      return A.make(o);
    });
  }
  function send(items,json){
    if(!items.length)return hint("请先添加地名。");
    const text=json?JSON.stringify({format:"Shanchuan-Atlas/places",w,h,items},null,2):
      csv([headers,...items.map(o=>headers.map(k=>k==="w"?w:k==="h"?h:o[k]))]);
    download(new Blob([text],{type:json?"application/json":"text/csv;charset=utf-8"}),json?"places.json":"places.csv");
  }
  return {style,presets,csv,parse,send};
})();
