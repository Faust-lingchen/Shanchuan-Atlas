// Keep the numeric controls as the only saved source of terrain settings.
;(() => {
  const keys = ["amplitude","plates","continuity","branches","margin","plateau","basin","age","erosion","sediment"];
  const presets = [
    keys.map(id => +$(id).defaultValue),
    [130,115,96,90,43,51,38,12,6,39],
    [85,78,69,71,34,43,83,87,26,87],
    [122,80,84,50,20,96,38,36,10,49],
    [61,29,43,45,35,28,79,69,19,74],
    [39,12,30,18,23,8,100,78,20,97],
    [110,104,92,63,96,35,63,26,10,55]
  ];
  const preset = $("landPreset");
  function syncPreset() {
    const match = presets.findIndex(values => keys.every((k,i) => +$(k).value === values[i]));
    preset.selectedIndex = match < 0 ? presets.length : match;
    const fixed = $("amplitude").disabled;
    preset.disabled = $("geoReset").disabled = fixed;
    $("landCompare").disabled = fixed || !!worker || !originalMask;
    $("landFixed").hidden = !fixed;
    $("landAdvice").hidden = fixed;
  }
  function apply(index) {
    if (preset.disabled || !presets[index]) return;
    keys.forEach((k,i) => $(k).value = presets[index][i]);
    update(); outputs(); syncPreset();
    outOfDate("amplitude");
  }
  initTerrainCompare({keys,presets,apply});
  $("openTerrain").onclick = () => switchPane("terrain");
  $("rainOnly").onclick = () => requestRebuild("rain");
  $("geoReset").onclick = () => apply(0);
  preset.onchange = () => apply(+preset.value);
  $("terrain").addEventListener("input", e => {
    if (keys.includes(e.target.id)) syncPreset();
  });
  // Project restoration also updates outputs without input events.
  const observer = new MutationObserver(syncPreset);
  observer.observe($("terrain"), {subtree:true, childList:true});
  observer.observe($("amplitude"), {attributes:true, attributeFilter:["disabled"]});
  syncPreset();

  const rail = $("switcher");
  const groups = new Map();
  for (const heading of rail.querySelectorAll(".railGroup")) {
    const tools = [];
    for (let el=heading.nextElementSibling; el?.dataset.pane; el=el.nextElementSibling) {
      el.id = "paneButton-" + el.dataset.pane;
      tools.push(el);
      groups.set(el,heading);
    }
    heading.setAttribute("aria-controls", tools.map(el => el.id).join(" "));
    heading.onclick = () => {
      const hide = heading.getAttribute("aria-expanded") === "true";
      heading.setAttribute("aria-expanded", String(!hide));
      for (const tool of tools) tool.hidden = hide;
      heading.classList.toggle("hasCurrent", hide && tools.some(b => b.classList.contains("selected")));
    };
  }
  new MutationObserver(records => {
    if (!records.some(r => r.target.dataset.pane)) return;
    const current = rail.querySelector("[data-pane].selected");
    if (!current) return;
    if (current.hidden) groups.get(current).click();
    for (const h of rail.querySelectorAll(".hasCurrent")) h.classList.remove("hasCurrent");
    current.scrollIntoView({block:"nearest",inline:"nearest"});
  }).observe(rail, {attributes:true, subtree:true, attributeFilter:["class"]});
})();

;(() => {
  const stages = {site:"预览选址",generate:"生成全图",live:"实时预览",weather:"重算气候与生态",rain:"重算降水",water:"重算水系",eco:"重算生态",flow:"更新联动",paint:"绘制时",area:"局部生成",bounds:"应用范围",edit:"调整时",importMap:"导入预览",plan:"线路比选",inspect:"路网检查"};
  const tip = document.createElement("div");
  tip.id = "paramTip";
  tip.setAttribute("role","tooltip");
  tip.innerHTML = "<div><strong></strong><span></span></div><p></p>";
  tip.hidden = true;
  document.body.append(tip);
  let active = null, pinned = null, pending = null, timer;
  function close() {
    clearTimeout(timer);
    if (pinned) pinned.icon?.setAttribute("aria-expanded","false");
    pinned = pending = active = null;
    tip.hidden = true;
  }
  function showHelp(item, pin=false) {
    close();
    const {label,icon,stage,description} = item;
    const rect = label.getBoundingClientRect();
    if (!rect.width || !rect.height || ($("propertyPanel").inert && $("propertyPanel").contains(label))) return;
    item.anchor = rect;
    active = item;
    if (pin) {
      pinned = item;
      icon?.setAttribute("aria-expanded","true");
    }
    tip.dataset.stage = stage;
    tip.querySelector("strong").textContent = item.name();
    tip.querySelector("span").textContent = stages[stage];
    tip.querySelector("p").textContent = description;
    tip.hidden = false;
    const w = tip.offsetWidth, h = tip.offsetHeight, gap = 10;
    const side = $("propertyPanel").getBoundingClientRect().right + gap;
    const fit = (v,max) => Math.max(gap, Math.min(max-gap,v));
    let x = side, y = rect.top + (rect.height-h)/2;
    if (side+w+gap > innerWidth || innerWidth <= 810 || !$("propertyPanel").contains(label)) {
      x = (rect.left+rect.right-w)/2;
      y = rect.top > h + gap*2 ? rect.top-h-gap : rect.bottom+gap;
    }
    tip.style.left = Math.round(fit(x,innerWidth-w)) + "px";
    tip.style.top = Math.round(fit(y,innerHeight-h)) + "px";
  }
  for (const [id,[stage,description]] of Object.entries(parameterHelp)) {
    const control = $(id);
    const label = control.closest("label") || control.labels?.[0] || control;
    // A preceding output element would otherwise receive the implicit label.
    if (label.matches("label.slider")) label.htmlFor = id;
    if (label.hasAttribute("title") && (label !== control || control.hasAttribute("aria-label"))) label.removeAttribute("title");
    if (control!==label && control.hasAttribute("title"))control.removeAttribute("title");
    const name = () => {
      if (id==="rbReuse") return $("rbReuseText").textContent;
      if (id==="rbRadius") return control.getAttribute("aria-label");
      if (label.closest("h2")) return label.closest("h2").firstChild.textContent.trim();
      if (label === control) return control.getAttribute("aria-label") || control.title || control.textContent.trim();
      if (id === "threshold") return $("thresholdName").textContent;
      return [...(label.querySelector(".paramName") || label).childNodes].filter(n => n.nodeType === Node.TEXT_NODE).map(n => n.textContent.trim()).join("").replace(/(?<!\/)°$/,"").trim() || control.getAttribute("aria-label");
    };
    const item = {control,label,stage,description,name};
    const text = document.createElement("span");
    text.hidden = true;
    text.id = "explain-" + id;
    text.textContent = stages[stage] + " · " + description;
    document.body.append(text);
    control.setAttribute("aria-describedby", [control.getAttribute("aria-describedby"),text.id].filter(Boolean).join(" "));
    if (label !== control && !label.closest(".edgeInputs,.pen") && control.type !== "checkbox" &&
        id!=="rtGrade" && (!label.contains(control) || label.matches(".slider"))) {
      const icon = item.icon = document.createElement("span");
      icon.className = "paramHint";
      icon.setAttribute("role","button");
      icon.setAttribute("aria-label", "参数说明" + " · " + name());
      icon.setAttribute("aria-describedby",text.id);
      icon.setAttribute("aria-expanded","false");
      icon.tabIndex = 0;
      if (label.matches(".slider")) {
        label.classList.add("withHint");
        const caption = document.createElement("span");
        caption.className = "paramName";
        while (label.firstChild && label.firstChild !== label.querySelector("output")) caption.append(label.firstChild);
        caption.append(icon);
        label.prepend(caption);
      } else label.append(icon);
      icon.onclick = e => {
        e.preventDefault(); e.stopPropagation();
        if (pinned === item) close();
        else showHelp(item,true);
      };
      icon.onkeydown = e => {
        if (e.key==="Enter" || e.key===" ") {
          e.preventDefault(); e.stopPropagation();
          if (!e.repeat) icon.click();
        }
      };
    }
    function inside(node) {
      return node && (label.contains(node) || control.contains(node));
    }
    for (const node of label.contains(control) ? [label] : [control,label]) {
      node.addEventListener("pointerenter", e => {
        if (pinned || e.pointerType === "touch" || e.buttons || active === item) return;
        clearTimeout(timer);
        pending = item;
        timer = setTimeout(() => showHelp(item),240);
      });
      node.addEventListener("pointerleave", e => {
        if (!pinned && !inside(e.relatedTarget) && (pending === item || active === item)) close();
      });
      node.addEventListener("focusin", e => {
        if (e.target.matches(":focus-visible") && !pinned) showHelp(item);
      });
      node.addEventListener("focusout", e => {
        if (active === item && !inside(e.relatedTarget)) close();
      });
    }
  }
  document.addEventListener("pointerdown", e => {
    if (!e.target.closest(".paramHint")) close();
  },true);
  window.addEventListener("keydown", e => {
    if (e.key==="Escape" && active) {
      close(); e.preventDefault(); e.stopPropagation();
    }
  },true);
  // A queued scroll event may arrive after a tap or keyboard focus.
  document.addEventListener("scroll", () => {
    if (!active) return;
    const rect = active.label.getBoundingClientRect();
    if (Math.abs(active.anchor.top - rect.top) < 1 && Math.abs(active.anchor.left - rect.left) < 1) return;
    if (active.label.contains(document.activeElement) && document.activeElement.matches(":focus-visible")
        && rect.bottom > 0 && rect.top < innerHeight && !pinned) showHelp(active);
    else close();
  },true);
  window.addEventListener("resize",close);
  window.addEventListener("blur",close);
  new MutationObserver(() => {
    if (active && (!active.label.offsetWidth || ($("propertyPanel").inert && $("propertyPanel").contains(active.label)))) close();
  }).observe($("propertyPanel"),{subtree:true,attributes:true,attributeFilter:["hidden","inert"]});
})();
