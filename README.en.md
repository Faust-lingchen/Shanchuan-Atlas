# Shanchuan Atlas · 山川图志

[简体中文](README.md) · **English**

Turn a coastline sketch into a map of a fictional world. Shanchuan Atlas generates terrain, rivers, precipitation and biomes. Trace a river back to its headwaters, compare January and July temperatures, or plot two routes across a mountain range to find the lower pass.

[Download English](https://github.com/Faust-lingchen/Shanchuan-Atlas/releases/download/v4.11.0/Shanchuan-Atlas-v4.11.0.en.html) · [中文版](https://github.com/Faust-lingchen/Shanchuan-Atlas/releases/download/v4.11.0/Shanchuan-Atlas-v4.11.0.html) · [Guide](GUIDE.en.md) · [Demo video](https://github.com/Faust-lingchen/Shanchuan-Atlas/releases/download/v4.11.0/Shanchuan-Atlas-v4.11.0-Demo.mp4) · [Release and source](https://github.com/Faust-lingchen/Shanchuan-Atlas/releases/tag/v4.11.0) · [Changelog](CHANGELOG.md)

## 4.11.0 Region import and province inheritance

Bring a recoloured political map or revised borders back into an existing project while keeping country names and provinces. Save a project JSON first. Open **Colour map import** in the region editor. The [import wizard](GUIDE.en.md#region-import-wizard) takes you to the first step that needs attention.

Load the Cape Islands multi-province example in Regions, return to the editor and try one of these images.

| Image | What to try |
| --- | --- |
| [White ocean](assets/registration-white.png) | In Base, check that no country uses white before marking it as blank. Use coastline matching if the map is offset. |
| [Two countries in yellow](assets/split-example.png) | In Areas, split by prior owner to recover 6 countries from 5 colours. All 20 provinces retain their boundaries. |
| [Swapped colours](assets/country-match-example.png) | In Borders, open Match countries and check the suggested matches against the original names. |
| [Revised borders](assets/border-example.png) | Inspect 7 changes, then open Review. Twelve provinces are unchanged and 8 have adjusted boundaries. |

![The mainland and islands of a country selected together](assets/split-areas.png)

Apply to preview updates a draft. Select Replace regions to commit the changes. Ctrl+Z undoes the entire import. Adjacent countries of the same colour still need a manually drawn boundary.

## Political editing and terrain tools

When an older political map leaves a strip of unassigned land along a new coast, open **Regions → Colour map import**. Owners expand into gaps on connected land. Choose a background color if needed and limit the range to 4, 12, 32 or 64 cells. Inspect the yellow overlay before replacing your regions.

![Yellow marks newly filled land on the coast and inland](assets/import-changes.png)

- **[Import older maps](GUIDE.en.md#fill-gaps-on-import)**. Preserve intentional blank areas by turning off the fill. Islands with no known owner stay empty.
- **[River boundaries](GUIDE.en.md#virtual-seal)**. Repaint occupied regions, check short gaps, test temporary barriers and click to switch banks. Drag a box to limit edits.
- **Political layers**. Style countries and provinces separately. Arrange curved labels per map style, check overlaps, lock territory and transfer multiple regions.
- **Terrain**. Adjust mountains, plateaus, plains and erosion in one place. Hover for explanations and compare two presets on the same base map.
- **Two offline editions**. The [English example](dist/Shanchuan-Atlas-v4.11.0.en.html#districts) and [Chinese example](dist/Shanchuan-Atlas-v4.11.0.html#districts) share one project format.

![Countries and provinces on the same map](assets/district-layers.png)

## Transport

![Preview of new and alternate road links](assets/route-growth.png)

Draw curved roads over vector districts or select 2–8 sites to compare access points and add shortcuts. Plan a closed ring road around a location of your choice. Preview and edit each proposed link before saving.

After the Cape Islands loads, open **Routes → Try the Cape Islands network → Build network**. Choose **Sample towns** for intercity roads or **Ring road → Example centre** for a ring road.

[![Cape Islands roads, railways and shipping lanes](assets/transport.png)](assets/transport.svg)

## Quick start

Open the downloaded HTML file in desktop Chrome or Edge. The app runs offline and starts with a fictional map of the Cape Islands. The English and Chinese editions share the same project format. Choose **Export map → Save project** before switching editions, then open the JSON in **Base**.

1. **Load a coastline.** Drop a PNG, JPG or WebP into **Base**. Check **Mask** and check that the land appears white. You can also open a project JSON file here.
2. **Generate the map.** Set the seed and geographic bounds, then click **Generate terrain and rivers**. Choose land and ocean colors in **Lines**. Explore wind, currents and climate in **Climate**.
3. **Edit and measure.** Reshape terrain in **Sculpt**, move river nodes or draw tributaries in **Water**, and inspect basins and elevation profiles in **Survey**.
4. **Draw borders and label the map.** In **Regions**, click **+ Country** to draw a country, press R to drag a shared border, or preview a political map import. Use **Places** to add cities, ports, mountains and bodies of water.

**To keep editing later**, choose **Export map → Save project** and keep the JSON file. **To share the map**, choose **Current view** for a full-map PNG or export SVG layers for use in a vector editor.

## Map gallery

All examples use the same [black-and-white coastline mask](assets/sample.png). Follow the mountain ridges from the relief map to the rainfall and biome maps. Click any image for a larger view.

<table>
  <tr>
    <td width="50%" align="center">
      <a href="assets/gallery/relief.webp"><img src="assets/gallery/relief.webp" alt="Rivers drain the southwestern mountains and cross the northern plains."></a>
      <br><strong>Shaded relief and rivers</strong>
    </td>
    <td width="50%" align="center">
      <a href="assets/gallery/bathymetry.webp"><img src="assets/gallery/bathymetry.webp" alt="Seven shades of blue mark relative depth from the coast to the open sea."></a>
      <br><strong>Elevation and seven ocean depth bands</strong>
    </td>
  </tr>
  <tr>
    <td align="center">
      <a href="assets/gallery/rainfall.webp"><img src="assets/gallery/rainfall.webp" alt="Sand tones show drier areas. Blue and purple show wetter areas."></a>
      <br><strong>Relative precipitation</strong>
    </td>
    <td align="center">
      <a href="assets/gallery/ecology.webp"><img src="assets/gallery/ecology.webp" alt="Grasslands, forests, wetlands and alpine habitats across the islands."></a>
      <br><strong>Biomes</strong>
    </td>
  </tr>
  <tr>
    <td align="center">
      <a href="assets/gallery/basins.webp"><img src="assets/gallery/basins.webp" alt="Drainage basins in different colors, separated by dark divides."></a>
      <br><strong>Drainage basins and divides</strong>
    </td>
    <td align="center">
      <a href="assets/gallery/contours.webp"><img src="assets/gallery/contours.webp" alt="Contour lines at 250 m intervals with peaks and rivers on a white background."></a>
      <br><strong>Contour map</strong>
    </td>
  </tr>
</table>

### January and July

Both maps are centered on 22° N and use a 5 °C interval. In January, the 0 °C line crosses the northern plains. By July, subzero temperatures are largely confined to the high peaks in the southwest and center of the map.

<table>
  <tr>
    <td width="50%" align="center">
      <a href="assets/gallery/isotherms-january.png"><img src="assets/gallery/isotherms-january.png" alt="The January freezing line crosses the northern plains."></a>
      <br><strong>January isotherms</strong>
    </td>
    <td width="50%" align="center">
      <a href="assets/gallery/isotherms-july.png"><img src="assets/gallery/isotherms-july.png" alt="In July, freezing temperatures persist mainly at high elevations."></a>
      <br><strong>July isotherms</strong>
    </td>
  </tr>
</table>

### Surface winds and ocean currents

Select **Flow** to compare the annual mean, January and July. In this annual view, white arrows show near-surface winds. Orange marks warm currents, blue marks cold currents and teal marks transitions.

[![Annual mean wind and surface currents around the Cape Islands](assets/gallery/circulation.webp)](assets/gallery/circulation.webp)

### Which route crosses the lower pass?

The direct route between the two camps covers 808 km and climbs to 5,210 m. The eastern detour adds 278 km but lowers the highest point to 2,773 m. Both profiles use **Survey → Measure path** with the map width set to 6,000 km.

[![The 808 km crossing and the 1,086 km detour with their elevation profiles](assets/gallery/routes.webp)](assets/gallery/routes.webp)

The camp names and side-by-side layout were added for this comparison.

## Build from source

Run `node build.mjs` from the repository root with Node.js 24 or later. The [resulting HTML file](dist/Shanchuan-Atlas-v4.11.0.en.html) runs on its own. See [Testing and packaging](GUIDE.en.md#testing-and-packaging) for development instructions.

### Localisation

The build reads the Chinese UI source and applies the English catalogue in `src/locales/en.json` only to authored application content. Missing strings stop the build. English help and layout adjustments live in `src/locales/guide.en.html` and `src/locales/en.css`. There is no online translation service. Both editions run independently.

## Contributors

- [Faust-lingchen](https://github.com/Faust-lingchen) founded and maintains the project, designs features, reviews map output and manages releases.
- **OpenAI Codex**, an AI coding assistant, helped implement features, write regression tests, prepare documentation and produce example maps.

## Origins and third-party code

Shanchuan Atlas is an independent mapping tool built with selected modules from [Azgaar’s Fantasy Map Generator](https://github.com/Azgaar/Fantasy-Map-Generator). It uses its own JSON project format. FMG `.map` files are incompatible.

- [Adapted FMG modules](vendor/FMG) from [commit 65c74ff](https://github.com/Azgaar/Fantasy-Map-Generator/tree/65c74ff299b54c144b6aa0b4d66ac37285fd8abc) retain the [MIT license](vendor/FMG/LICENSE).
- [Delaunator 4.0.1](vendor/delaunator) retains the [ISC license](vendor/delaunator/LICENSE).
