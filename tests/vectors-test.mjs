import {clickExport,openExports} from "./helpers/exports.mjs";
import {chromium} from 'playwright';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const browser=await chromium.launch({channel:'chrome',headless:true});
const errors=[];
try{
const p=await browser.newPage({viewport:{width:1520,height:950}});
p.on('pageerror',e=>{console.error(e);errors.push(e.message)});
p.on('console',m=>{if(['error','warning'].includes(m.type()))console.log(m.text().slice(0,450))});
await p.goto(new URL('../dist/Shanchuan-Atlas-v4.12.0.html',import.meta.url).href);
await p.waitForFunction(()=>!!model&&!worker&&!dirtyMap);
await p.click('[data-tab="topo"]');
await p.waitForSelector('#vectorSheet svg',{timeout:7500});
const stats=()=>p.evaluate(()=>({
 w,h,tab,bands:document.querySelectorAll('#hypsometry path').length,contours:document.querySelectorAll('#contour-lines path').length,
 labels:document.querySelectorAll('#elevation-labels text').length, rivers:document.querySelectorAll('#rivers path').length,
 chars:svgBox.innerHTML.length,mode:$("topoMode").value,height:topoValues().peak,
 debug:[$("vectorSheet").getBoundingClientRect().width,canvas.getBoundingClientRect().width]
}));
console.log(await stats());
await p.screenshot({path:'preview.png'});
async function save(name,fn) {
 const event=p.waitForEvent("download",{timeout:22000});
 await fn();
 const file=await event; await file.saveAs(name);
}
await save('Demo-Vector-4.2.svg',()=>clickExport(p,'[data-file=atlasSVG]'));
await save('Demo-Atlas-4x.png',()=>clickExport(p,'[data-file=atlasHD]'));
const svg=fs.readFileSync('Demo-Vector-4.2.svg','utf8');
assert(!/<image|base64|NaN|undefined|Infinity/.test(svg));
assert(svg.includes('id="legend-atlas"')&&svg.includes("Q"));
const checks=await p.evaluate(svg=>{
 const doc=new DOMParser().parseFromString(svg,'image/svg+xml');
 return [!doc.querySelector('parsererror'),['500','1000','1500','2000'].every(k=>doc.getElementById('line-'+k).getAttribute('d')===doc.getElementById('band-'+k).getAttribute('d')),
 new Set([...doc.querySelectorAll('[id]')].map(o=>o.id)).size===doc.querySelectorAll('[id]').length];
},svg);
assert(checks.every(Boolean));
const png=fs.readFileSync('Demo-Atlas-4x.png');
console.log('PNG dimensions',png.readUInt32BE(16),png.readUInt32BE(20));assert(png.readUInt32BE(16)===6056);
await p.evaluate(()=>{zoom=7;const k=Math.min((stage.clientWidth-26)/w,(stage.clientHeight-26)/h)*zoom;left=(w/2-257)*k;topY=(h/2-229)*k;applyZoom()});
const stage=await p.locator('#stage');
await stage.screenshot({path:'zoom.png'});
await p.selectOption('#topoMode','raster');
await stage.screenshot({path:'pixel.png'});
await p.selectOption('#topoMode','vector');
if(!process.argv.includes("quick")){
await p.uncheck('#streams');
await p.uncheck('#topoLines');
await openExports(p,true);await p.uncheck('#topoKeyExport');await p.keyboard.press('Escape');
await p.selectOption('#topoFit','0');
assert(await p.evaluate(()=>!$("rivers")&&!$("contour-lines").children.length&&!$("elevation-labels")&&!$("coastline").getAttribute("d").includes("Q")));
await save('plain.svg',()=>clickExport(p,'[data-file=atlasSVG]'));
assert(!fs.readFileSync('plain.svg','utf8').includes('legend-atlas'));
await p.selectOption('#topoStyle','paper');
assert((await stats()).bands===1);
await p.selectOption('#topoStyle','alps');
await p.selectOption('#topoBands','equal');
await p.selectOption('#topoFit','2');
await p.selectOption('#topoStep','100');
await p.check('#topoOnly');await p.check('#streams');
console.log('equal',await stats());
assert(await p.evaluate(()=>[...$("contour-lines").children].every(el=>+el.dataset.elevationM%200===0)));
await openExports(p,true);await p.selectOption('#topoRatio','2');
await save('2x.png',()=>clickExport(p,'[data-file=atlasHD]'));
const png2=fs.readFileSync('2x.png');assert(png2.readUInt32BE(16)===3028&&png2.readUInt32BE(20)===1488);
await save('view.png',()=>p.evaluate(()=>save("view")));
assert(fs.readFileSync('view.png').readUInt32BE(16)===1514);
await p.click('#topoReset');
await p.click('[data-tab="relief"]');
assert(await p.evaluate(()=>svgBox.hidden&&getComputedStyle(canvas).visibility==="visible"));
await p.click('[data-tab="topo"]');
await p.setViewportSize({width:412,height:867});
await p.click('#fit');
await p.screenshot({path:'mobile.png'});
assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
}
assert.equal(errors.length,0);
console.log('Passed');
}finally{await browser.close()}