# Shanchuan Atlas user guide

[Back to the README](README.en.md) · [简体中文](GUIDE.md)

[Import](#import-a-base-map) · [Coordinates](#set-geographic-bounds) · [Climate](#map-temperature-and-circulation) · [Labels](#read-crowded-lines) · [Export](#save-a-project-or-export-artwork) · [Older maps](#restore-an-older-map)

## Import a base map

Start with the [sample coastline](assets/sample.png) or drop your own PNG, JPG or WebP into **底图** (Base map). The easiest inputs to recognize have white land on black water, transparent oceans or blue water.

Check **海陆** (Land and sea). Land should appear white. If land and water are swapped, click **反转海陆** (Invert land and sea). For a colored map, choose **拾取海色** (Pick sea color), click the ocean in the source image and adjust the tolerance.

If you already have a grayscale heightmap, select **灰度高度图** to preserve its terrain. If you start with an outline, draw ridges, lowlands or river paths in **约束** (Constraints) before clicking **生成地形与河流** (Generate terrain and rivers).

Scroll to zoom and drag to pan. While editing, hold Space and drag to pan. Click the zoom percentage to fit the whole map.

## Set geographic bounds

Open **底图 → 生成参数** (Base map → Generation settings) or **测绘 → 经纬网** (Survey → Graticule). Enter decimal degrees. North and east are positive. South and west are negative. The north edge must lie above the south edge.

| Example | North 北界 | South 南界 | West 西界 | East 东界 |
| --- | ---: | ---: | ---: | ---: |
| Northern Hemisphere | 52 | 25 | 95 | 140 |
| Southern Hemisphere | -10 | -45 | -80 | -35 |
| Across the antimeridian | 51 | 19 | 160 | -145 |
| Whole world | 90 | -90 | -180 | 180 |

Longitude increases eastward. The third example runs from 160° E across 180° to 145° W, a span of 55°. **全球** (World) fills in global coordinates. Ocean currents still use open boundaries. **默认** (Default) restores 64° N to 20° S and derives longitude from the aspect ratio.

- **New map.** Set bounds before generating terrain.
- **Existing map.** After changing latitude, click **应用范围，重算气候与生态** to recalculate temperature, rainfall, biomes and circulation. Elevations and rivers stay in place. The grid and readouts use the previous latitudes until you apply the change.
- **Distance.** Longitude changes update coordinates immediately. For distances and the scale bar, set **图幅宽度** (Map width) in kilometers.

Project JSON and floating-point elevation files store the bounds. When importing older projects, the app derives the latitude limits from the old center latitude plus or minus 42° and converts the longitude center and span into west and east limits.

## Map temperature and circulation

Choose **等温线** (Isotherms) on the top bar. In **模拟** (Simulation), choose **年平均** (Annual mean), **一月** (January) or **七月** (July). Click **应用季节，重算气候与生态** to apply the season while keeping elevations and rivers.

- The default interval is 5 °C. You can also choose 2 °C or 10 °C. Warm colors indicate positive temperatures, blue indicates negative temperatures and the thick dark blue line marks 0 °C. Lines stop at the shores of oceans and lakes because the model samples air temperature over land.
- Choose a temperature color scale, shaded relief or plain land as the background. Smoothing affects the drawing only. The status bar shows coordinates, grid temperature and elevation under the pointer.
- Use **经纬网** (Graticule) above the map to toggle the grid. Set spacing and degree labels in **测绘** (Survey). Automatic spacing works well for small regions.
- **环流** (Circulation) controls the arrows. To let winds and currents affect temperature, rainfall and biomes, enable **环流气候联动** in **模拟**. Set **环流季节** to **跟随地图** to synchronize the seasons. Click **更新联动** after adjusting settings. Turning coupling off restores the previous climate and biomes.

## Read crowded lines

For temperature labels, open **模拟 → 等温线图** (Simulation → Isotherm map). For elevation labels, open **等高 → 高程注记与山峰** (Contours → Elevation labels and peaks).

| Option | How it works |
| --- | --- |
| 密集处引线 · Leader lines | When a label will not fit, the app moves it to nearby open space. A thin line points to a dot on the contour or a triangle at the summit. If no space remains, the app skips the label. |
| 悬停读数 · Hover readings | Hover over a line to compare its value with the underlying grid value in the status bar. Matching lines light up in the vector preview, even with numbers hidden. |
| 温度注记 · Temperature labels | Hide the numbers and their leaders while keeping the isotherms visible. |
| 移动文字 · Move text | Drag a manually placed elevation label away from a busy slope. Its leader points back to the original position. |

The layout accounts for the full label, including its outline, minus sign and unit. A temperature label may sit offshore to make space. Follow its leader to the land location it describes. PNG and SVG exports retain label positions and leaders. Hover highlights appear only in the preview.

## Edit terrain and measure routes

Use **精修** (Sculpt) to adjust elevations or lock an area. In **河道** (Rivers), move nodes or draw a tributary without changing the underlying terrain. Recalculating the drainage network replaces hand-edited channels, so download a project backup first.

In **测绘** (Survey), set **图幅宽度** to the east–west distance across your map. Select **沿线测量** (Measure route), then click points along a route to see its elevation profile. Distances use a flat map scale.

## Save a project or export artwork

| Goal | Control |
| --- | --- |
| Resume editing or move to another computer | **导出地图 → 保存工程** downloads a project JSON file. Clearing site data can remove browser history and local saves. |
| Share the complete map | **导出地图 → 当前视图** exports a PNG with the visible layers across the full map, regardless of pan and zoom. |
| Edit vector layers | Export the full elevation map, biomes, contours or rivers as SVG. The isotherm and graticule panels also offer separate transparent SVGs. |
| Keep elevation values in meters | Choose **浮点高程包** (Floating-point elevation package). |

### High-resolution PNG

Open **导出地图 → PNG 分辨率**. Choose 1×, 2×, 4×, 8× or a custom long edge. Hover over a PNG option to check the final dimensions, including any legend.

- For print, try 4× first. A custom long edge can be 64–16,384 pixels. The app scales down proportionally if the image would exceed 134,217,728 pixels. Enlarged and custom PNGs include 300 ppi metadata. You can cancel during rendering.
- Lines and text are redrawn at the target size. Terrain and climate data retain their original grid resolution. Separate land masks and grayscale heightmaps preserve their pixel values.
- The isotherm, biome, drainage basin and climate comparison panels share the export resolution. At 1×, **高清矢量渲染** uses the scale set in **等高**. The **高清 PNG** button inside that panel always uses its own scale.

## Restore an older map

| Input | What you can recover |
| --- | --- |
| Project JSON | Saved parameters and available snapshots. Early projects with only a base map and settings are generated again. |
| Floating-point elevation JSON | Elevations in meters. The app rebuilds drainage, climate and biomes. |
| Colored terrain PNG | An estimate of land, sea and terrain. A flat image cannot recover the original settings or river nodes. |

In **存档 → 图层重算** (Archive → Recalculate layers), select **全部派生图层** to rebuild derived layers while preserving elevations, coastlines, hand-drawn rivers, locked areas and manual labels. You can also rebuild rainfall, temperature, ocean depth or shaded relief individually. Back up your project before regenerating rivers or the entire map.

Under **等高 → 海洋分层**, choose a single color or five or seven depth bands. Only water connected to a map edge receives ocean depth bands. Inland lakes keep a single color. Depth, rainfall and current strength are simulated estimates for mapmaking.

## Testing and packaging

With Node.js 24 or later, run the following from the repository root to build the [standalone HTML app](dist/Shanchuan-Atlas-v4.3.4.html) offline.

```sh
node build.mjs
```

The browser tests require Google Chrome and Playwright. Install the development dependencies, then run the test suite.

```sh
npm install
node test-all.mjs
```

Run `node assets/create-sample.mjs` to regenerate the fictional coastline. With Python 3, run `python pack.py` to build the source archive. The script rebuilds the app in a temporary directory and checks that both HTML files are byte-for-byte identical.

The source package also includes a [Chinese offline manual](README.html). Open it in a browser after unpacking the archive.
