// View state only. This module never writes map settings or dispatches form events.
;(() => {
  const root = document.documentElement;
  const main = document.querySelector("main");
  const drawer = $("propertyPanel"), toggle = $("drawerToggle"), theme = $("themeToggle");
  const rail = $("switcher"), tabs = $("tabs"), menu = $("menu");
  const title = (el, text) => {
    el.title = text;
    el.setAttribute("aria-label", text);
  };
  function describeTheme() {
    title(theme, root.dataset.theme === "dark" ? "切换到浅色主题" : "切换到深色主题");
  }
  theme.addEventListener("click", () => {
    root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark";
    try { localStorage.setItem("azgaar-relief-theme", root.dataset.theme); } catch {}
    describeTheme();
  });
  describeTheme();

  function expand(open) {
    main.classList.toggle("folded", !open);
    drawer.inert = !open;
    toggle.setAttribute("aria-expanded", String(open));
    title(toggle, open ? "收起属性面板" : "展开属性面板");
    for (const b of rail.querySelectorAll("[data-pane]")) {
      const current = b.classList.contains("selected");
      b.setAttribute("aria-pressed", String(current));
      b.setAttribute("aria-expanded", String(open && current));
    }
  }
  toggle.addEventListener("click", () => expand(drawer.inert));
  $("flowOpen").addEventListener("click", () => { if (pane === "simulation" && $("flowOpen").getAttribute("aria-pressed")==="true") expand(true); });
  // Re-clicks only fold the inspector. Re-entering the editor would discard an unfinished stroke.
  rail.addEventListener("click", event => {
    const button = event.target.closest("[data-pane]");
    if (!button) return;
    if (button.classList.contains("selected")) {
      event.stopPropagation();
      expand(drawer.inert);
    } else expand(true);
  }, true);
  new MutationObserver(() => expand(!drawer.inert)).observe(rail, {
    subtree: true, attributes: true, attributeFilter: ["class"]
  });
  expand(true);
  tabs.addEventListener("click", e => {
    if (e.target.closest('[data-tab="topo"],[data-tab="biome"],[data-tab="temp"]')) expand(true);
  });
  function positionTab() {
    const active = tabs.querySelector(".active");
    tabs.style.setProperty("--tab-w", (active?.offsetWidth || 0) + "px");
    tabs.style.setProperty("--tab-x", (active?.offsetLeft || 0) + "px");
    for (const button of tabs.children) button.setAttribute("aria-pressed", String(active === button));
  }
  new MutationObserver(positionTab).observe(tabs, {subtree:true, attributes:true, attributeFilter:["class"]});
  const tabSizes = new ResizeObserver(positionTab);
  for (const el of [tabs, ...tabs.children]) tabSizes.observe(el);
  positionTab();

  const weight = $("weight"), readout = $("weightReadout");
  function progress(el) {
    const min = Number(el.min || 0), max = Number(el.max || 100);
    const pct = max > min ? (el.valueAsNumber - min) * 100 / (max - min) : 0;
    const value = pct + "%";
    if (el.style.getPropertyValue("--pct") !== value) el.style.setProperty("--pct",value);
    if (el === weight && readout.value !== el.value + "%") readout.value = el.value + "%";
  }
  const panel = $("panelScroll");
  function refreshRanges() {
    for (const el of panel.querySelectorAll('input[type="range"]')) progress(el);
    progress(weight);
  }
  document.addEventListener("input", e => {
    if (e.target.matches('input[type="range"]')) progress(e.target);
  }, true);
  // Reset, restored snapshots, brushes and dynamic layer rows also update without input events.
  new MutationObserver(refreshRanges).observe(panel, {childList:true, subtree:true, attributes:true, attributeFilter:["hidden","min","max"]});
  refreshRanges();

  const status = $("saveStatus");
  function statusBadge() {
    const label = status.textContent || ($("autoSave").checked ? "自动保存已开启" : "自动保存已关");
    title(status,label);
    status.classList.toggle("off",label.includes("已关"));
    status.classList.toggle("error",label.includes("失败"));
    status.classList.toggle("pending",label.includes("待保存"));
  }
  new MutationObserver(statusBadge).observe(status,{childList:true});
  statusBadge();

  new MutationObserver(() => $("save").setAttribute("aria-expanded",String(!menu.hidden)))
    .observe(menu,{attributes:true,attributeFilter:["hidden"]});
  $("downloads").addEventListener("keydown", e => {
    if (e.key === "Escape" && !menu.hidden) {
      e.stopPropagation();
      menu.hidden = true;
      $("save").focus();
    }
    if (e.target.matches("input,select")) return;
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    menu.hidden = false;
    pngExport.preview();
    const choices = [...menu.querySelectorAll("button:enabled")];
    const i = choices.indexOf(document.activeElement);
    const down = e.key === "ArrowDown";
    choices[i < 0 ? (down ? 0 : choices.length-1) : (i + (down ? 1 : -1) + choices.length) % choices.length]?.focus();
  });
  document.addEventListener("focusin", e => {
    if (!menu.hidden && !e.target.closest("#downloads")) menu.hidden = true;
  });
  const pick = $("pick");
  pick.addEventListener("dragenter", () => pick.classList.add("dragging"));
  pick.addEventListener("dragleave", e => {
    if (!pick.contains(e.relatedTarget)) pick.classList.remove("dragging");
  });
  window.addEventListener("drop", () => pick.classList.remove("dragging"));

  // Small, self-contained stroke icons. Preserve each button's text and original event target.
  const paths = {
    raise: "M3 18l5-6 4 4 4-4 5 6M12 12V3m-4 4 4-4 4 4",
    lower: "M3 6l5 6 4-4 4 4 5-6M12 12v9m-4-4 4 4 4-4",
    grade: "M2 18l6-10h8l6 10M6 4h12M8 15h8",
    soft: "M2 15c6 0 6-7 11-7s4 6 9 6M2 20c6 0 6-7 11-7s4 6 9 6",
    rough: "M2 15l4-9 4 6 4-9 4 12 3-6M3 20h18",
    pick: "M4 16 15 5l4 4L8 20H4ZM13 3l8 8M3 21l2-2M16 6l3-3 2 2-3 3",
    ridge: "M2 19 10 4l5 9 3-5 5 11H2ZM7 10l3 2 3-2",
    valley: "M2 6l6 8 4-4 4 4 6-8M3 19h18",
    erode: "M3 6h9l7 6M3 11h6l7 6M3 16h4l3 4m8-15 3 3",
    box: "M8 3H3v5m13-5h5v5M3 16v5h5m8 0h5v-5M12 3h.1M3 12h.1M21 12h.1M12 21h.1",
    lock: "M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3m-4 5v2",
    unlock: "M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0m-4 8v2",
    node: "M2 18l7-5m6-2 7-5M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z",
    add: "M2 18l7-5m6-2 7-5M12 8v8m-4-4h8",
    cut: "M2 19l5-4m10-6 5-4M9 9l6 6m0-6-6 6",
    draw: "M3 6q2-4 7-2c9 3-9 10-3 15q3 3 8 0M18 10v8m-4-4h8",
    branch: "M4 3c0 8 6 6 6 18M20 4c0 8-10 4-10 13",
    finishRiver: "M4 12l5 5L20 6",
    line: "M2 16l6-6m8 0 6 6M10 5h4v10h-4z",
    spot: "M12 22S4 14 4 9a8 8 0 0 1 16 0c0 5-8 13-8 13ZM15 9a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z",
    move: "M3 12h18M12 3v18m-3-15 3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3m12-6 3 3-3 3",
    remove: "M4 6h16M6 6l1 15h10l1-15M9 6V3h6v3M10 10v7m4-7v7",
    pan: "M6 12V6a1.5 1.5 0 0 1 3 0v5-7a1.5 1.5 0 0 1 3 0v7-6a1.5 1.5 0 0 1 3 0v7-4a1.5 1.5 0 0 1 3 0v7q0 6-6 6H9q-3 0-7-8 0-4 4 1Z",
    markUndo: "M4 11h11a6 6 0 0 1 6 6v2M9 6l-5 5 5 5"
  };
  for (const b of document.querySelectorAll(".toolGrid button")) {
    const d = paths[b.dataset.edit || b.dataset.river || b.dataset.mark || b.id];
    if (!d) continue;
    b.insertAdjacentHTML("afterbegin", '<svg class="icon" aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-linejoin="round" stroke-linecap="round" stroke-width="1.7"><path d="'+d+'"/></svg>');
  }
})();
