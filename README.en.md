# Shanchuan Atlas · 山川图志

[简体中文](README.md) · **English**

**Turn a coastline sketch into a complete fictional world, completely offline in your browser.**  
Starting from your own landmass outline, Shanchuan Atlas generates mountain ranges, river networks, winds and ocean currents, seasonal climate, and biomes—then lets you draw countries and provinces, model population and settle towns, and plan national road, rail, port, and sea networks. Everything ships inside **a single ~1.8 MB HTML file** with no installation, no server, and zero cloud uploads.

**[Open English v4.12.0](dist/Shanchuan-Atlas-v4.12.0.en.html)** · [中文版](dist/Shanchuan-Atlas-v4.12.0.html) · [GitHub Releases](https://github.com/Faust-lingchen/Shanchuan-Atlas/releases/tag/v4.12.0) · [User Guide](GUIDE.en.md) · [4.12.0 Notes (CN)](Shanchuan-Atlas-v4.12.0-Release.html) · [Changelog](CHANGELOG.md)

![Shanchuan Atlas workbench showing hypsometric elevation tints, ocean depth bands, and contour labels](assets/preview.png)

---

## Key Capabilities

### 1. Terrain Generation & Meter-Scale Sculpting
- **Faithful to your coastline**: Import black-and-white masks, transparent PNGs, blue-water maps, grayscale heightmaps, or project JSONs—complete with color sampling, narrow-channel cleanup, and standalone `Float32` elevation packages.
- **Guide geology before generating**: Paint compression fronts, rifts, ridges, plateaus, lowlands, locked river channels, and wet/dry zones directly onto your landmass; use 6 landform presets with inline parameter help and a side-by-side preset comparison slider.
- **Non-destructive sculpting & river editing**: Shape relief with 9 brushes on meter-precision `Float32` grids, protect finished mountains with elevation locks and local regeneration, and adjust river nodes, tributaries, widths, and deltas in **Water**.

### 2. Geographic Bounds, Circulation & Rebuilt Rainfall
- **Scale-consistent rainfall & monsoons**: Transports atmospheric moisture and computes orographic lift by real map distance (keeping continental interiors consistent across 20k, 50k, and 100k meshes), with **Link circulation** to visualize windward rain, leeward rain shadows, and warm/cold coastal currents.
- **Custom coordinates & seasonal isotherms**: Define exact North/South/West/East bounds (including 180° antimeridian wraps and global presets) and compare annual, January, and July isotherms with a highlighted 0 °C line and leader-line avoidance.
- **Surface winds, ocean currents & biomes**: Solve planetary wind belts, monsoons, and western-intensified ocean currents, and blend continuous biomes or clean up boundary speckle.

### 3. Country & Province Vector Borders
- **Two-tier political cartography**: Manage countries and provinces across 4 map styles (World, Combined, Domestic, and Line) with shared coast-clipped borders in double dot-dash, dot-dash, short dash, or solid strokes.
- **River-bounded fills & region re-import**: Repaint across rivers with hover previews, gap checks, and temporary virtual seals; bring externally repainted political maps back into an existing project via the [region import wizard](GUIDE.en.md#region-import-wizard) while keeping country names and provinces intact.

### 4. Population Modeling & Settlement Placement
- **Global & national population density**: Enter a total world population and render density maps from elevation, water, climate, biomes, and cities using 4 presets or custom weights, plus per-country urbanization rates.
- **Suitability heatmaps & shoreline clearance**: Inspect terrain, water, transport, coastal, and climate scores anywhere on the map, generate or hand-place towns that stay clear of rivers and shores, and export urban/rural statistics by province and city to CSV.

### 5. National Road, Rail, Port & Sea Networks
- **National road & rail planning**: Select up to 128 towns to build hierarchical trunks, regional connectors, and local spurs—supporting trunk-first planning, cross-border links, automatic parallel road/rail offsetting, and automatic bridge/tunnel placement.
- **Ports, smart sea routes & mixed journeys**: Score and suggest up to three sheltered harbor sites per city, auto-build ports linked to nearby domestic roads and railways, sketch sea routes that automatically steer around land, and find shortest mixed-mode journeys across land and sea.
- **Terrain-aware route planner**: Compare Trace, Gentle, and Short options in the background against distance, maximum grade, elevation gain, river crossings, and live elevation profiles.

### 6. Place Names, Display Controls & 34+ Unified Exports
- **Clear separation & decluttering**: Manage cities in **Population → Settlements** and natural labels, landmarks, independent ports, airports, and ruins in **Places**, with automatic collision avoidance; coordinate layers and views in **Display**.
- **Faster dense previews & unified exports**: Background caching keeps zooming and panning smooth on dense contour maps and large networks; **Export map** offers searchable exports up to **16,384 px / 300 ppi PNG**, layered SVGs, `Float32` DEMs, CSVs, and cross-edition project JSONs.

---

## What's New in v4.12.0

- **Population & settlements**: New **Population** workspace with density maps, per-country urbanization, suitability heatmaps, shoreline clearance, and urban/rural CSV exports (see [Population map](GUIDE.en.md#population-map)).
- **National road & rail networks**: Plan multi-tier road and rail systems for up to 128 towns, cross-border connectors, parallel road/rail offsetting, and automatic bridges/tunnels—try the [Cape Federation example](dist/Shanchuan-Atlas-v4.12.0.en.html#national) or [7-city trunk demo](dist/Shanchuan-Atlas-v4.12.0.en.html#trunk).
- **Automatic ports & mixed land–sea journeys**: Suggest harbor sites, auto-connect ports to domestic roads/rails, route sea lanes around landmasses, and compute shortest multi-modal routes across roads, rails, and sea lanes.
- **Rebuilt rainfall model & faster previews**: Computes moisture transport by map distance so inland rainfall stays consistent across 20k/50k/100k grids, marks unsampled islets as estimates, and accelerates dense contour previews in the background (see [Rainfall and monsoons](GUIDE.en.md#rainfall-and-monsoons) and [Changelog](CHANGELOG.md)).

<table>
  <tr>
    <td width="50%" align="center">
      <a href="assets/route-rail-en.png"><img src="assets/route-rail-en.png" alt="Rail network planning with parallel road/rail offsetting and station sequence"></a>
      <br><strong>Rail networks & parallel road/rail offsetting</strong>
    </td>
    <td width="50%" align="center">
      <a href="assets/district-layers.png"><img src="assets/district-layers.png" alt="Countries and provinces styled together with curved labels"></a>
      <br><strong>Layered countries and provinces</strong>
    </td>
  </tr>
</table>

> **Upgrading older projects**: Export a project JSON via **Export map → Save project** in your older edition, then open it from **Base** in v4.12.0. Snapshots preserve original rainfall; to apply the new rainfall model while keeping terrain, rivers, temperature, and transport intact, choose **Climate → Recalculate rainfall**.

---

## Quick Start

Open either HTML file in `dist/` (or download from [GitHub Releases](https://github.com/Faust-lingchen/Shanchuan-Atlas/releases/tag/v4.12.0)) with desktop **Chrome** or **Edge**. Files ending in `.en.html` are in English; the other is in Simplified Chinese. On first launch, the app opens with the built-in **Cape Islands** map.

1. **Load a coastline or project**: Drop a PNG, JPG, or WebP into **Base** and check **Mask** (land should appear white), or drop a saved project JSON to resume work.
2. **Generate terrain & climate**: Set the seed, mesh resolution, and geographic bounds in **Base** and **Terrain**, then click **Generate terrain and rivers**. Style land and 5/7 ocean depth bands in **Lines**, and inspect winds, currents, and isotherms in **Climate**.
3. **Sculpt & survey**: Refine elevation or lock mountains in **Sculpt**, drag river nodes or add tributaries in **Water**, and measure elevation profiles and watersheds in **Survey**.
4. **Draw borders, settle towns & build routes**: Draw countries and provinces in **Regions**, model population and place cities in **Population**, plan roads, railways, ports, and sea routes in **Routes**, and add landmarks and natural labels in **Places**.
5. **Save & export**: Use **Export map → Save project** to download a JSON file for future editing, or export **Current view PNG**, **High-resolution PNG**, and layered **SVG** files (see [Save a project or export artwork](GUIDE.en.md#save-a-project-or-export-artwork)).

**Built-in demo presets** (append to the HTML URL to jump straight in):
[Population (`#population`)](dist/Shanchuan-Atlas-v4.12.0.en.html#population) · [National Network (`#national`)](dist/Shanchuan-Atlas-v4.12.0.en.html#national) · [Trunk Route (`#trunk`)](dist/Shanchuan-Atlas-v4.12.0.en.html#trunk) · [Regional Rail (`#rail`)](dist/Shanchuan-Atlas-v4.12.0.en.html#rail) · [Regions (`#districts`)](dist/Shanchuan-Atlas-v4.12.0.en.html#districts) · [Transport (`#transport`)](dist/Shanchuan-Atlas-v4.12.0.en.html#transport)

---

## Map Gallery

All examples below are generated from the same [black-and-white Cape Islands coastline](assets/sample.png). Click any image to view full size:

### Terrain, Hydrology, Climate & Biomes

<table>
  <tr>
    <td width="50%" align="center">
      <a href="assets/gallery/relief.webp"><img src="assets/gallery/relief.webp" alt="Shaded relief and river networks draining southwestern mountains into northern plains"></a>
      <br><strong>Shaded relief and rivers</strong>
    </td>
    <td width="50%" align="center">
      <a href="assets/gallery/bathymetry.webp"><img src="assets/gallery/bathymetry.webp" alt="Hypsometric elevation tints with seven ocean depth bands"></a>
      <br><strong>Elevation & seven ocean depth bands</strong>
    </td>
  </tr>
  <tr>
    <td align="center">
      <a href="assets/gallery/rainfall.webp"><img src="assets/gallery/rainfall.webp" alt="Relative precipitation index showing dry sand tones and wet blue-purple slopes"></a>
      <br><strong>Relative precipitation</strong>
    </td>
    <td align="center">
      <a href="assets/gallery/ecology.webp"><img src="assets/gallery/ecology.webp" alt="Biome distribution across grasslands, forests, wetlands, and alpine peaks"></a>
      <br><strong>Biomes</strong>
    </td>
  </tr>
  <tr>
    <td align="center">
      <a href="assets/gallery/basins.webp"><img src="assets/gallery/basins.webp" alt="Drainage basins colored by outlet and separated by dark divides"></a>
      <br><strong>Drainage basins and divides</strong>
    </td>
    <td align="center">
      <a href="assets/gallery/contours.webp"><img src="assets/gallery/contours.webp" alt="Clean contour map at 250 m intervals with peaks and rivers"></a>
      <br><strong>Contour map (250 m interval)</strong>
    </td>
  </tr>
</table>

### January vs. July Isotherms (Centered at 22° N · 5 °C Interval)

<table>
  <tr>
    <td width="50%" align="center">
      <a href="assets/gallery/isotherms-january.png"><img src="assets/gallery/isotherms-january.png" alt="January isotherms with the freezing line crossing the northern plains"></a>
      <br><strong>January isotherms (0 °C crosses the plains)</strong>
    </td>
    <td width="50%" align="center">
      <a href="assets/gallery/isotherms-july.png"><img src="assets/gallery/isotherms-july.png" alt="July isotherms with freezing temperatures confined to high peaks"></a>
      <br><strong>July isotherms (freezing confined to peaks)</strong>
    </td>
  </tr>
</table>

### Surface Winds & Ocean Currents (White: Wind · Orange: Warm · Blue: Cold · Teal: Transition)

[![Annual mean winds and surface ocean currents around the Cape Islands](assets/gallery/circulation.webp)](assets/gallery/circulation.webp)

### Transport Networks & Terrain Route Comparison

<table>
  <tr>
    <td width="50%" align="center">
      <a href="assets/route-planner.png"><img src="assets/route-planner.png" alt="Terrain route planner comparing Trace, Gentle, and Short options with live elevation profile"></a>
      <br><strong>Terrain route planner (Trace / Gentle / Short)</strong>
    </td>
    <td width="50%" align="center">
      <a href="assets/transport.svg"><img src="assets/transport.png" alt="Curved roads, railways, and shipping lanes over vector districts"></a>
      <br><strong>Roads, rail & sea lanes (click for SVG)</strong>
    </td>
  </tr>
</table>

Comparing two camp-to-camp routes in **Survey → Measure path** (6,000 km map width): the direct 808 km mountain crossing climbs two peaks above 5,000 m, while the 1,086 km eastern detour lowers the highest pass from 5,210 m down to 2,773 m:

[![Direct mountain crossing vs. eastern detour elevation profiles](assets/gallery/routes.webp)](assets/gallery/routes.webp)

---

## Build from Source

Requires **Node.js 24** or later. Run the build script from the repository root to generate both offline HTML editions inside `dist/`:

```sh
node build.mjs
```

See [User Guide · Testing and packaging](GUIDE.en.md#testing-and-packaging) for running the Playwright regression suite, running `node tests/helpers/rainfall-benchmark.mjs`, and packaging source archives.

### Localization

The build reads the Chinese UI source and applies the English string catalog in `src/locales/en.json` at build time (missing translations fail the build). English help content and layout tweaks live in `src/locales/guide.en.html` and `src/locales/en.css`. No online translation service is used, and both editions run completely offline.

---

## Contributors & Third-Party Code

- **[Faust-lingchen](https://github.com/Faust-lingchen)** · Creator and maintainer; feature design, cartographic review, and release management.
- **OpenAI Codex** (AI coding assistant) · Assisted with feature implementation, regression testing, documentation, and sample artwork.

Shanchuan Atlas is an independent mapping tool built using selected modules from [Azgaar’s Fantasy Map Generator](https://github.com/Azgaar/Fantasy-Map-Generator). It uses its own JSON project format (FMG `.map` files are not compatible):

- [Adapted FMG modules](vendor/FMG) from [commit 65c74ff](https://github.com/Azgaar/Fantasy-Map-Generator/tree/65c74ff299b54c144b6aa0b4d66ac37285fd8abc) retain the [MIT license](vendor/FMG/LICENSE).
- [Delaunator 4.0.1](vendor/delaunator) retains the [ISC license](vendor/delaunator/LICENSE).
