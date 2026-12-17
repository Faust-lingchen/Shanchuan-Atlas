// Run after node build.mjs with Playwright and Chrome installed.
import assert from "node:assert/strict";
import {chromium} from "playwright";

const browser = await chromium.launch({channel:"chrome", headless:true});
const page = await browser.newPage({viewport:{width:1512,height:940}});
const errors = [];
page.on("pageerror",e=>errors.push(e.message));
const click = selector => page.click(selector);
const ready = () => page.waitForFunction(()=>!!model&&!dirtyMap&&!worker&&!svgBox.hidden);
const settled = () => page.evaluate(async()=>{
  await new Promise(requestAnimationFrame);
  await Promise.all(document.getAnimations().filter(a=>a.effect.getTiming().iterations===1).map(a=>a.finished.catch(()=>{})));
  await new Promise(requestAnimationFrame);
});
const checkRanges = async () => {
  const bad = await page.evaluate(()=>[...document.querySelectorAll("input[type=range]")].filter(el=>{
    const pct = parseFloat(el.style.getPropertyValue("--pct"));
    const expected = (el.valueAsNumber-Number(el.min))*100/(Number(el.max||100)-Number(el.min));
    return !Number.isFinite(pct) || Math.abs(pct-expected)>.001;
  }).map(el=>el.id||el.outerHTML));
  assert.deepEqual(bad,[]);
};
const checkLayout = async (width,height) => {
  await page.setViewportSize({width,height});
  await settled();
  const bad = await page.evaluate(()=>{
    const failures=[];
    const bounds=s=>document.querySelector(s).getBoundingClientRect();
    const visible=[".identity","#tabs",".utilities",".tools","#north","#legend","#scaleBar",".zoom","footer","#switcher",".go"];
    for(const [i,a] of visible.entries()){
      const x=bounds(a);
      if(x.right>innerWidth+.6||x.left<-.6||x.top<-.6||x.bottom>innerHeight+.6) failures.push(a+" out of viewport");
      for (const b of visible.slice(i+1)){
        const y=bounds(b);
        if(Math.min(x.right,y.right)-Math.max(x.left,y.left)>.6 && Math.min(x.bottom,y.bottom)-Math.max(x.top,y.top)>.6) failures.push(a+" overlaps "+b);
      }
    }
    for (const id of ["panelScroll","tabs","propertyPanel"]) {
      if($(id).scrollWidth>$(id).clientWidth+1)failures.push(id+" overflow");
    }
    if(document.documentElement.scrollWidth>innerWidth)failures.push("page overflow");
    if(innerWidth<=810){
      const r=bounds("#map");
      if(r.top<bounds(".tools").bottom || r.bottom>bounds("#legend").top) failures.push("map obscured at fit");
    }
    return failures;
  });
  assert.deepEqual(bad,[],width+"x"+height+" "+bad.join(", "));
};
try {
  await page.goto(new URL("../dist/Shanchuan-Atlas-v4.12.0.html",import.meta.url).href);
  await ready();
  assert.deepEqual(await page.evaluate(()=>[
    document.documentElement.dataset.theme,document.querySelector("header").offsetHeight,
    $("switcher").offsetWidth,$("propertyPanel").offsetWidth,document.querySelector("footer").offsetHeight,
    document.querySelectorAll("#switcher [data-pane] svg").length,document.querySelectorAll("header #tabs [data-tab]").length,
    ...["PNG","SVG","F32","JSON","CSV"].map(f=>document.querySelectorAll("#menu ."+f).length)
  ]),["dark",48,56,304,28,14,10,14,14,1,2,8]);
  assert.match(await page.title(), /山川图志 4\.12\.0 · Shanchuan Atlas/);
  await checkRanges();
  await click("#markShortcut");
  assert.ok(await page.evaluate(()=>Math.abs($("annotationTools").getBoundingClientRect().top-$("panelScroll").getBoundingClientRect().top-10)<1));
  await click('[data-pane="atlas"]');
  await settled();
  assert.ok(await page.evaluate(()=>$("propertyPanel").inert&&stage.clientWidth===innerWidth-56));
  await click("#drawerToggle");await settled();
  assert.ok(await page.evaluate(()=>!$("propertyPanel").inert&&stage.clientWidth===innerWidth-360));
  await click("#themeToggle");
  await page.reload();
  await ready();
  assert.equal(await page.evaluate(()=>document.documentElement.dataset.theme),"light");
  await click("#save");
  await page.keyboard.press("ArrowDown");
  assert.equal(await page.evaluate(()=>document.activeElement.dataset.file),"view");
  await page.keyboard.press("Escape");
  assert.equal(await page.isVisible("#menu"),false);
  await click("#help");
  assert.ok(await page.isVisible("#guide"));
  await click("#close");
  await click('[data-tab="relief"]');
  await page.focus("#weight");await page.keyboard.press("ArrowRight");
  assert.equal(await page.innerText("#weightReadout"),"95%");
  await checkRanges();
  await click("#reset");await checkRanges();
  assert.equal(await page.innerText("#weightReadout"),"95%");
  await click('[data-pane="channels"]');await click("#waterDefault");await checkRanges();
  assert.equal(await page.innerText("#weightReadout"),"94%");
  console.log("Layout, drawer, shortcut, theme persistence, export groups, dialogs and range sync OK");
  await page.reload();await ready();
  await click('[data-tab="biome"]');
  const sizes=[[320,568],[360,740],[375,812],[390,844],[412,867],[540,320],[568,320],[610,360],[667,375],[768,1024],[810,710],[811,600],[920,600],[926,570],[1000,700],[1091,713],[1120,810],[1280,720],[1440,900],[1920,1080]];
  for (const size of sizes) await checkLayout(...size);
  console.log("Checked",sizes.length,"viewport sizes");
  for (const size of [[568,320],[390,844],[1366,768]]) {
    await page.setViewportSize({width:size[0],height:size[1]});
    await settled();
    for (const key of ["setup","terrain","design","simulation","ecology","atlas","sculpt","channels","survey","population","routes","places","organize"]) {
      await click('[data-pane="'+key+'"]');
      await settled();
      const problems=await page.evaluate(()=>{
        const scroll=$("panelScroll");
        const list=[scroll,...scroll.querySelectorAll("section,.layer,.row,.toolGrid,button")];
        return list.filter(el=>el.clientWidth&&el.scrollWidth>el.clientWidth+1).map(el=>[el.id||el.className,el.scrollWidth,el.clientWidth]);
      });
      assert.deepEqual(problems,[],key+" "+size.join("x")+" "+JSON.stringify(problems));
      await checkRanges();
    }
  }
  assert.deepEqual(errors,[]);
  console.log("Inspector layouts OK at phone, landscape and desktop widths");
}finally{await browser.close()}

