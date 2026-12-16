# Shanchuan Atlas · 山川图志

[简体中文](README.md) · **English**

**Turn a coastline sketch into a complete fictional world, completely offline in your browser.**  
Starting from your own landmass outline, Shanchuan Atlas generates mountain ranges, river networks, winds and ocean currents, seasonal climate, and biomes—then lets you draw countries and provinces, place bilingual labels, and plan terrain-aware roads, railways, and shipping lanes. Everything ships inside **a single ~1.4 MB HTML file** with no installation, no server, and zero cloud uploads.

**[Download English v4.11.0](https://github.com/Faust-lingchen/Shanchuan-Atlas/releases/download/v4.11.0/Shanchuan-Atlas-v4.11.0.en.html)** · [中文版](https://github.com/Faust-lingchen/Shanchuan-Atlas/releases/download/v4.11.0/Shanchuan-Atlas-v4.11.0.html) · [User Guide](GUIDE.en.md) · [Demo Video](https://github.com/Faust-lingchen/Shanchuan-Atlas/releases/download/v4.11.0/Shanchuan-Atlas-v4.11.0-Demo.mp4) · [Release & Source](https://github.com/Faust-lingchen/Shanchuan-Atlas/releases/tag/v4.11.0) · [Changelog](CHANGELOG.md)

![Shanchuan Atlas workbench showing hypsometric elevation tints, ocean depth bands, and contour labels](assets/preview.png)

---

## Key Capabilities

### 1. Terrain Generation & Meter-Scale Sculpting
- **Faithful to your coastline**: Import black-and-white masks, transparent PNGs, blue-water maps, grayscale heightmaps, or project JSONs—complete with color sampling, narrow-channel cleanup, and standalone `Float32` elevation packages.
- **Guide geology before generating**: Paint compression fronts, rifts, ridges, plateaus, lowlands, locked river channels, and wet/dry zones directly onto your landmass; use 6 landform presets with inline parameter help and a side-by-side preset comparison slider.
- **Non-destructive sculpting & river editing**: Shape relief with 9 brushes on meter-precision `Float32` grids, protect finished mountains with elevation locks and local regeneration, and adjust river nodes, tributaries, widths, and deltas in **Water**.

### 2. Geographic Bounds, Circulation & Biomes
- **Custom coordinates & seasonal isotherms**: Define exact North/South/West/East bounds (including 180° antimeridian wraps and global presets) and compare annual, January, and July isotherms with a highlighted 0 °C line and leader-line label avoidance.
- **Near-surface winds & ocean currents**: Solve planetary wind belts, seasonal monsoons, terrain deflection, and western-intensified warm/cold surface currents on an independent grid with animated streamlines and cursor readouts.
- **Climate linkage & continuous biomes**: Trace upwind ocean heat and moisture transport to visualize windward rain and leeward rain shadows, then refine natural biome blends or clean up boundary speckle.

### 3. Country & Province Vector Borders
- **Two-tier political cartography**: Manage countries and provinces across 4 map styles (World, Combined, Domestic, and Line) with shared coast-clipped borders in double dot-dash, dot-dash, short dash, or solid strokes.
- **Fast canvas tools & river-bounded fills**: Draw with polygons, brushes, and lassos; split provinces automatically; lock territories; batch-transfer regions; and repaint across river boundaries with hover previews, gap detection, and temporary virtual seals.
- **Per-style labels & round-trip image imports**: Save separate curved label positions, arcs, and locks per map style, inspect overlaps, export per-country statistics CSVs, and bring externally repainted political maps back into your project without losing names or provinces.

### 4. Transport Networks & Terrain Route Planning
- **Five road tiers, rail & sea lanes**: Lay down expressways to rural roads, standard and high-speed rail, shipping lanes, and ferries using freehand brushes or point-by-point drawing, complete with highway shields, bridges, and tunnels.
- **Terrain-aware route planner (Trace / Gentle / Short)**: Compare three terrain-routed alternatives in the background against distance, maximum grade, elevation gain, river crossings, water crossings, and an interactive elevation profile.
- **Intercity networks, ring roads & pathfinding**: Connect 2–8 cities along terrain with alternate links, generate closed ring roads, inspect network connectivity gaps, and compute shortest paths over roads and rails.

### 5. Place Names, Survey Tools & 34 Unified Exports
- **10 bilingual place categories & layer compositing**: Arrange curved labels for cities, ports, peaks, rivers, and straits with automatic collision avoidance alongside a unified layer stack with blend modes.
- **Elevation profiles & drainage basins**: Calibrate map width in kilometers to plot polyline elevation profiles (SVG/CSV) and delineate drainage basins and watershed divides.
- **Unified export menu (34 outputs)**: Search and filter exports from **Export map**—from **16,384 px / 300 ppi print-ready PNGs** and layered editable SVGs (relief, political, transport, biomes, labels, contours, isotherms) to `Float32` elevation packs, CSV tables, and cross-edition project JSONs.

---

## What's New in v4.11.0: Region Import & Province Inheritance

If you redrew borders in an external editor, adjusted a coastline, or recolored countries, you no longer have to rebuild your political setup from scratch. Save a project JSON first, then import the updated image via **Regions → Color map import**. The built-in [region import wizard](GUIDE.en.md#region-import-wizard) automatically skips irrelevant steps and walks you through what needs attention:

- **Coastline matching & gap autofill**: Align an offset map automatically to your coastline or pin 1–24 control points, confirm opaque sea backgrounds, and fill newly exposed coastal strips into adjacent countries (up to 4–64 cells or full connected land; see [Fill gaps on import](GUIDE.en.md#fill-gaps-on-import)).
- **Split same-color areas**: When an imported image uses one color for multiple disconnected states, split them back into separate countries by prior ownership or merge mainland and islands together.
- **Country matching & border review**: Re-link recolored countries on synchronized side-by-side vector maps (with land-overlap suggestions), then inspect territory transfers, newly filled land, and blanks patch by patch before committing.
- **Province inheritance & territory assignment**: Existing provinces on retained land stay intact automatically, while newly acquired land can stay under direct rule or flow into neighboring provinces by shortest overland distance. Replace commits everything in one undoable step (`Ctrl+Z`).

<table>
  <tr>
    <td width="50%" align="center">
      <a href="assets/district-layers.png"><img src="assets/district-layers.png" alt="Countries and provinces styled together with curved labels"></a>
      <br><strong>Layered countries and provinces</strong>
    </td>
    <td width="50%" align="center">
      <a href="assets/split-areas.png"><img src="assets/split-areas.png" alt="Selecting a country's mainland and islands together while splitting same-color areas"></a>
      <br><strong>Splitting same-color areas & islands</strong>
    </td>
  </tr>
</table>

<details>
<summary>Want to test the import wizard right away? Try these 4 bundled practice maps</summary>

Load the built-in Cape Islands map, open **Regions → Try the multi-province example**, return to the editor, and import any of the following practice images:

| Practice image | What it demonstrates |
| --- | --- |
| [White ocean map](assets/registration-white.png) | Verify no country uses white in **Base** before marking it as blank, and test **Match coastlines** on an offset image. |
| [Two countries in yellow](assets/split-example.png) | Westcape Union and Jade Isles share yellow; in **Areas → Split by prior owner**, recover 6 countries from 5 colors while keeping all 20 provinces intact. |
| [Swapped country colors](assets/country-match-example.png) | Westcape Union and Cloudridge swap colors and Cape Federation turns purple; in **Borders → Match countries**, accept strong matches to preserve original names and provinces. |
| [Revised borders](assets/border-example.png) | Step through 7 border transfers (5,801 cells) in **Border review**, then verify 12 unchanged and 8 adjusted provinces before replacing. |

</details>

---

## Quick Start

Download either edition from [Releases](https://github.com/Faust-lingchen/Shanchuan-Atlas/releases/tag/v4.11.0) (or open the HTML files directly from `dist/` after cloning) in desktop **Chrome** or **Edge**. Files ending in `.en.html` are in English; the other is in Simplified Chinese. On first launch, the app opens with the built-in fictional **Cape Islands** map.

1. **Load a coastline or project**: Drop a PNG, JPG, or WebP into **Base** and check **Mask** (land should appear white), or drop a saved project JSON to resume work.
2. **Generate terrain & climate**: Adjust the seed, mesh resolution, and geographic bounds in **Base** and **Terrain**, then click **Generate terrain and rivers**. Customize land/ocean palettes in **Lines** and inspect winds, currents, and isotherms in **Climate**.
3. **Sculpt & survey**: Refine elevation or lock mountain ranges in **Sculpt**, drag river nodes or add tributaries in **Water**, and measure elevation profiles and watersheds in **Survey**.
4. **Draw borders, routes & labels**: Click **+ Country** in **Regions** or press `R` to drag shared borders, sketch terrain-routed roads and railways in **Routes**, and label cities, mountains, and seas in **Places**.
5. **Save & export**: Use **Export map → Save project** to download a JSON file for future editing, or export **Current view PNG**, **High-resolution PNG**, and layered **SVG** files (see [Save a project or export artwork](GUIDE.en.md#save-a-project-or-export-artwork)).

> Tip: Append `#districts` or `#transport` to the HTML URL (such as the [English regions demo](dist/Shanchuan-Atlas-v4.11.0.en.html#districts) or [Chinese regions demo](dist/Shanchuan-Atlas-v4.11.0.html#districts)) to jump straight into a sample political or transport map. Both editions share one JSON project format.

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

See [User Guide · Testing and packaging](GUIDE.en.md#testing-and-packaging) for running the Playwright regression suite and packaging source archives.

### Localization

The build reads the Chinese UI source and applies the English string catalog in `src/locales/en.json` at build time (missing translations fail the build). English help content and layout tweaks live in `src/locales/guide.en.html` and `src/locales/en.css`. No online translation service is used, and both editions run completely offline.

---

## Contributors & Third-Party Code

- **[Faust-lingchen](https://github.com/Faust-lingchen)** · Creator and maintainer; feature design, cartographic review, and release management.
- **OpenAI Codex** (AI coding assistant) · Assisted with feature implementation, regression testing, documentation, and sample artwork.

Shanchuan Atlas is an independent mapping tool built using selected modules from [Azgaar’s Fantasy Map Generator](https://github.com/Azgaar/Fantasy-Map-Generator). It uses its own JSON project format (FMG `.map` files are not compatible):

- [Adapted FMG modules](vendor/FMG) from [commit 65c74ff](https://github.com/Azgaar/Fantasy-Map-Generator/tree/65c74ff299b54c144b6aa0b4d66ac37285fd8abc) retain the [MIT license](vendor/FMG/LICENSE).
- [Delaunator 4.0.1](vendor/delaunator) retains the [ISC license](vendor/delaunator/LICENSE).
