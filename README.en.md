# Shanchuan Atlas · 山川图志

[简体中文](README.md) · **English**

Turn a coastline sketch into a map of a fictional world. Shanchuan Atlas generates terrain, rivers, precipitation and biomes. Trace a river back to its headwaters, compare January and July temperatures, or plot two routes across a mountain range to find the lower pass.

**[Download the offline app (v4.9.0)](https://github.com/Faust-lingchen/Shanchuan-Atlas/releases/download/v4.9.0/Shanchuan-Atlas-v4.9.0.html)** · [User guide](GUIDE.en.md) · [Walkthrough](https://github.com/Faust-lingchen/Shanchuan-Atlas/releases/download/v4.9.0/Shanchuan-Atlas-v4.9.0-Demo.mp4) · [Release notes](https://github.com/Faust-lingchen/Shanchuan-Atlas/releases)

![Preview of new and alternate road links](assets/route-growth.png)

**v4.9.0** · Draw curved roads over vector districts or select 2–8 sites to compare access points and add shortcuts. Plan a closed ring road around a location of your choice. Preview and edit each proposed link before saving.

After the Cape Archipelago loads, open **交通 → 体验海岬群岛交通示例 → 生成路网**. Choose **示例城镇** for intercity roads or **城市环线 → 示例中心** for a ring road.

[![Cape Archipelago roads, railways and shipping lanes](assets/transport.png)](assets/transport.svg)

## Quick start

Open the downloaded HTML file in desktop Chrome or Edge. The app runs offline and starts with a fictional map of the Cape Archipelago (海岬群岛). **The interface is in Simplified Chinese.** The Chinese labels below match the controls in the app.

1. **Load a coastline.** Drop a PNG, JPG or WebP into **底图** (Base map). Check **海陆** (Land and sea) and check that the land appears white. You can also open a project JSON file here.
2. **Generate the map.** Set the seed and geographic bounds, then click **生成地形与河流** (Generate terrain and rivers). Choose land and ocean colors in **等高** (Contours). Explore wind, currents and climate in **模拟** (Simulation).
3. **Edit and measure.** Reshape terrain in **精修** (Sculpt), move river nodes or draw tributaries in **河道** (Rivers), and inspect basins and elevation profiles in **测绘** (Survey).
4. **Draw borders and label the map.** In **政区** (Districts), click **＋ 建国** to draw a country, press R to drag a shared border, or preview a political map import. Use **地名** (Place names) to add cities, ports, mountains and bodies of water.

**To keep editing later**, choose **导出地图 → 保存工程** (Export map → Save project) and keep the JSON file. **To share the map**, choose **当前视图** (Current view) for a full-map PNG or export SVG layers for use in a vector editor.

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

Select **环流** (Circulation) to compare the annual mean, January and July. In this annual view, white arrows show near-surface winds. Orange marks warm currents, blue marks cold currents and teal marks transitions.

[![Annual mean wind and surface currents around the Cape Archipelago](assets/gallery/circulation.webp)](assets/gallery/circulation.webp)

### Which route crosses the lower pass?

The direct route between the two camps covers 808 km and climbs to 5,210 m. The eastern detour adds 278 km but lowers the highest point to 2,773 m. Both profiles use **测绘 → 沿线测量** (Survey → Measure route) with the map width set to 6,000 km.

[![The 808 km crossing and the 1,086 km detour with their elevation profiles](assets/gallery/routes.webp)](assets/gallery/routes.webp)

The camp names and side-by-side layout were added for this comparison.

## Build from source

Run `node build.mjs` from the repository root with Node.js 24 or later. The [resulting HTML file](dist/Shanchuan-Atlas-v4.9.0.html) runs on its own. See [Testing and packaging](GUIDE.en.md#testing-and-packaging) for development instructions.

## Contributors

- [Faust-lingchen](https://github.com/Faust-lingchen) founded and maintains the project, designs features, reviews map output and manages releases.
- **OpenAI Codex**, an AI coding assistant, helped implement features, write regression tests, prepare documentation and produce example maps.

## Origins and third-party code

Shanchuan Atlas is an independent mapping tool built with selected modules from [Azgaar’s Fantasy Map Generator](https://github.com/Azgaar/Fantasy-Map-Generator). It uses its own JSON project format. FMG `.map` files are incompatible.

- [Adapted FMG modules](vendor/FMG) from [commit 65c74ff](https://github.com/Azgaar/Fantasy-Map-Generator/tree/65c74ff299b54c144b6aa0b4d66ac37285fd8abc) retain the [MIT license](vendor/FMG/LICENSE).
- [Delaunator 4.0.1](vendor/delaunator) retains the [ISC license](vendor/delaunator/LICENSE).
