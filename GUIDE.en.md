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

## Draw a political map

**Edit one boundary level.** Select **国界** (country) to pick the parent country on the map and skip internal borders when dragging or smoothing. Select **省界** (province) to keep border edits within a country. Select a province before painting. **混合** enables both levels. The toolbar cycles through these modes. Set the province line pattern and relative weight under **地图图式**. A weight of zero hides provincial lines while preserving provincial fills. Turn **省界** off to combine fills by country.

**Protect a territory.** Click **锁定领土** or use the context menu. A lock protects ownership and boundaries. Names, colors and notes remain editable. A country lock also protects its provinces. Unlocking the parent preserves any separate province locks. Unlock all protected territories before replacing a map from a PNG. Project JSON stores individual locks. Selection and editing scope are temporary.

**Transfer provinces.** In the Cape Archipelago example, open **政区 → 名录**, click **多选**, and select 北湾州 and 镜湖州. Choose **转移至…**, select 云脊王国, then click **预览转移**. Review the highlighted area and apply. Both provinces keep their names, colors and boundaries. The former parent remains in the directory even if it has no territory. Ctrl+Z undoes the entire operation.

**Merge countries.** Press M or Shift-click with the selection tool. Toggle same-level regions on the map or in the directory. For countries, **合并至…** removes the source country entries and transfers their land and provinces to the target. Unlock the affected territories first. A search field appears for long destination lists. Esc exits multi-select. The selection bar also locks or unlocks multiple territories.

**Exchange maps.** After automatic subdivision the first new province is selected for naming. The flat-color PNG always uses the parent country color. Import with **保留原色**. Use project JSON for province boundaries, names, locks and place labels. A flattened image created in an older version cannot restore its hierarchy automatically.

**Import an older political map.** Back up your current project as JSON. Under **政区 → 彩色政区图**, load an aligned PNG or WebP. **智能识别** detects old strokes from the shape and spatial support of solid fills. **清除旧界线** filters thin colors more aggressively. For a flat district mask use **保留原色**, which preserves each distinct opaque color up to 512 regions. Click a swatch to exclude or restore it. Click **放大预览** to inspect small territories. Replacement can carry over custom names, aliases, notes and line styles for uniquely matching country colors. An image import rebuilds the region hierarchy. Areas obscured by old ink are estimates. Check the result before accepting, or undo the replacement.

**Edit on the map.** Click **＋ 建国** or press N to create a country and begin drawing. Click a region to select, double-click to rename or recolor it, or right-click to split, merge, add a province or label a capital. With a brush, eraser, fill tool or lasso, right-click picks another region and Alt + right-click opens the menu. Hold Space to pan. Click the color in the toolbar to open **名录**. In **批量命名**, use Tab to save and advance. Click a swatch to locate a region. Save the project as JSON to keep a portable copy.

| Key | Action |
|---|---|
| V / I / H | Select, sample, pan |
| B / E / G | Paint, erase, fill contiguous empty land |
| P / L | Polygon, lasso |
| R / S | Push a boundary, smooth locally |
| Shift + wheel or [ / ] | Resize the brush or border adjustment area |
| Esc / Ctrl+Z / Ctrl+Y | Cancel, undo, redo |

**Refine borders.** Start a drag on a shared border to push it. Polygon points and border drags can snap to nearby rivers or local ridges. Two consecutive vertices on the same river follow the stream between them. Expand **整理边界与领土** to preview terrain-based adjustments, inspect disconnected regions and small gaps, or subdivide unassigned parts of a country using slopes and rivers. Check proposed gold changes for real enclaves before applying. Capital labels use the Place names undo history.

Under **政区 → 地图图式 → 国界线型** (Districts → Map style → National borders), choose dash–dot–dot, dash–dot, short dashes or a fine solid line. The default uses dash–dot–dot for countries and finer short dashes for provinces. Borders stop at water, leaving coastlines, lakeshores and island outlines clear. Set **界线宽度** (Width) to zero to hide all borders. To remove a local override, open **绘制 → 副名、界线与备注**, select **跟随图式** (Follow map style) and click **保存属性** (Save properties).

Open **政区** (Districts) and choose **体验海岬群岛示例** to try six countries and two provinces. Under **地图图式** (Map style), turn off **省界** to see countries as a whole.

1. Enter a name and choose a color. Click **创建并绘制** (Create and draw). Place vertices on the map and drag to adjust. Click the first vertex or press Enter to close. Esc cancels the sketch.
2. Refine a border or paint islands with **画笔** (Brush). To protect existing regions, enable **仅填空白领土**. Use **整片** to fill connected unassigned land. Water stays clear.
3. Choose a country and click **下属省州** to add a province within it. Erasing a province returns its land to its parent. Click **保存属性** after editing a name, alias, color, line style or note.
4. Search the directory (**名录**) or download statistics as CSV under **导出地图 → 政区统计表**. Areas use the map width set in Survey and a constant pixel scale. They are planar estimates. Parent totals include provinces. City counts use city and capital labels. Neighbors share a land edge.

Use **当前视图 PNG** for the composite map and **政区图 SVG** for editable shapes, borders, district names and visible routes. **纯色分区 PNG** exports flat colors for exchange. Import an aligned PNG or WebP, review the preview, and confirm replacement. Each color becomes one country, including disconnected islands. Water and transparent areas are skipped. Use project JSON to preserve names and hierarchy.

## Draw transport on the vector map

**Draw freehand.** In **交通**, choose a road, railway or shipping lane. Click **画笔绘制** or press B, hold the left mouse button and draw. Release to select the new route. Light smoothing filters out small hand movements. Straight sections need fewer nodes than bends. Hold Alt to bypass endpoint snapping. Press Esc to cancel during a stroke or Ctrl+Z to undo after release.

**Choose the density before editing.** Switch **重算节点** between **精简** (sparse), **适中** (normal) and **细致** (fine) to refit the same stroke. Drag a node, double-click the line to insert one or press Delete to remove the selected node. Manual edits end refitting. Press B to draw another route. Project JSON stores the editable nodes and omits the raw stroke.

**Check the terrain.** With terrain analysis enabled, roads and railways show a provisional profile while drawing. The chart updates using the fitted curve on release. Check for water and steep ground and adjust the alignment by hand. Choose **逐点绘制** for precise point placement.

![画笔绘制 · Freehand route](assets/route-brush.png)

Open **政区** to import regions or load the example. Open **交通** and switch between political, contour and relief maps. Political fills, boundaries, names and rivers are SVG. Click to zoom in the import dialog, use the wheel to zoom up to 48×, drag to pan and click the percentage to reset. Ownership still uses the original grid. Shaded relief includes raster shading. Very dense edges trigger a visible raster fallback.

1. Press 1, 2 or 3 for roads, railways or shipping lanes. Click to add nodes. Right-click to undo one node, double-click or press Enter to finish, Esc to cancel and hold Space to pan.
2. Choose at least three points for a smooth curve through all anchors. Two points give a straight segment. Select an interior node and click **设为折角** to keep a sharp turn. Select **折线** for a polyline. Double-click a curve to insert a point and refit adjacent spans. Drag to move a node or press Delete to remove it.
3. Snap to visible cities, ports and existing nodes. Coincident nodes move together. Hold Alt to detach or suppress snapping. Crossing lines need coincident nodes to form a junction. City positions are copied at placement time. Moving a city later requires updating its roads. Ctrl+Z undoes edits and Ctrl+Y redoes them.
4. Length uses the planar curve and the map width under **测绘**. Check crossings and terrain manually. Limit each project to 500 routes and 48,000 points, with at most 2,048 points per route.

**交通线路 SVG** exports visible routes and their labels. **政区交通图 SVG** includes districts, their names and borders, visible rivers and place names. Compact labels at high zoom are preview-only. Shading and editing handles are omitted from SVG. JSON restores route geometry, corner flags, visibility and the current draft with at least one node.

## Generate a road network

Open **交通 → 生成路网**. On the initial map use **交通 → 体验海岬群岛交通示例** first, then select **示例城镇 → 生成候选路网**. The seven towns need four new roads. Deselect the link between 临湖 and 石桥 to see how the connected groups change.

![Four proposed roads and the existing roads they reuse](assets/route-growth.png)

**Choose sites.** Click 2–8 locations on the map or search cities, capitals and ports by name or alias. Click again or use × to remove a site. Drag to pan. Temporary sites become road geometry only. They do not create permanent labels.

**Reuse roads.** Each site can compare up to three nearby connections to a visible road. Bridge and tunnel interiors are excluded. Crossing lines still need shared junctions. Turn off reuse to plan a separate network. If the closest access point is unsuitable, try hiding that road or adding a site at a better junction.

**Review the proposal.** Green follows old roads. Orange shows new links. Red marks the active proposal and gray dashes indicate excluded links. Shared sections count once. Select a row or a link and click 定位 to zoom. Compare gentle and short paths when they differ. Double-click to add a point, drag a white handle to adjust a curve, or use 还原 to reset that option. Road classification controls the applied style.

**Apply and export.** 应用已选 commits checked links and the required junctions in one undo step. Use Ctrl+Z to undo, Ctrl+Y to redo, or Esc to discard the preview. Inspect intersections in 路网检查 and check distances in 路网寻路. Save project JSON or export SVG and PNG maps from 导出地图.

**Limits.** The terrain search considers distance, grade, elevation changes, river crossings and open water within bounded corridors. It can miss detours and does not guarantee a global optimum. New roads avoid raster water by default. Rivers are counted separately. Mark bridges manually and consider intermediate sites if groups remain disconnected.

### Access points and alternate links

Open 比选接入口 to choose a connection by road, direction and straight-line distance. The dashed preview indicates the chosen access. Automatic mode weighs terrain and construction costs.

备用通道 adds up to one or two extra links. The existing trip must be at least 1.08 times as long as the proposed link. The planner filters out substantial overlap with other roads and may return fewer links. Select a purple link to compare travel distances. Unchecking a primary connection can make an alternate route the only connection.

### Ring roads

![A ring road with three fixed junctions](assets/route-loop.png)

In 生成路网 choose 城市环线. Pick a centre and enter a target radius in kilometres. The minimum radius spans four grid cells. The maximum depends on distance to the map edge. The planner uses sampled road intersections and terrain waypoints to create a closed curve. Existing road connections are optional. Teal junctions are fixed. Drag white handles to adjust the alignment without crossing the ring or its centre.

Up to 16 spaced junctions are retained. Inspect other crossings after applying. A ring can be independent of other roads. A radial link to the centre is not created automatically. Check bridges manually if water crossings are enabled. Undo the whole operation with Ctrl+Z.

## Find the shortest path on existing routes

Open **交通 → 路网寻路**. In the initial sample, **试算示例路线** displays a trip from G12 to S6. It follows roughly 2,889 km of road. The straight-line distance between the two places is about 1,557.5 km.

![Routing over parts of G12 and S6](assets/route-path.png)

- Choose roads or railways. Click the map twice or search existing cities, capitals and ports by name or alias under **从城市或港口选择**. Select A or B to replace a stop. The swap button reverses the query.
- Each stop connects to the nearest visible line of the selected mode. Check the offset, especially when the network is far away. The dropdown under each stop lets you pick another route. Dashed offsets are shown separately and excluded from the network distance.
- Blue curves and arrows show the actual spans and direction of travel. Click a leg to zoom in. Use **查看全程** to fit the whole path. Forward and reverse refer to the drawing direction. Distances follow sampled curves at the map scale. Rounding can affect displayed totals.
- The graph treats each mode separately and allows both directions. Turns require shared nodes. An unconnected crossing or an interior bridge or tunnel node does not allow transfers. The search does not model travel time, traffic or one-way restrictions.
- For disconnected components, the app checks for potential crossings and gaps up to four map cells wide. Use **定位并复查** to inspect the first suggestion. Confirm a connection only if intended. **返回寻路并重算** restores the stops and runs the query again. Confirmed changes can be undone.
- While a nonzero trip is open, choose **导出地图** and search for **寻路** to export the transparent SVG or the CSV itinerary. The CSV lists route names, codes, segment and cumulative distances, map coordinates, stop names and access offsets. Projects store confirmed edits. Queries are temporary.

## Check network connectivity

Open **交通 → 路网检查**. In the untouched Cape Archipelago sample, click **加入练习支线** to add T8. This is an undoable edit to the sample. Imported projects receive no extra lines.

![Checking the T8 crossing and missing connection](assets/route-network.png)

- Select visible roads, railways or both. Each mode forms separate connected components. Hidden routes and sea routes are excluded. The endpoint search radius is 1, 4, 8 or 16 map cells, independent of zoom.
- Choose **端点缺口** to inspect the nearest missing link at an open endpoint. **待确认交点** identifies a crossing without a shared node. **自由端点** lists other open ends, including legitimate termini. **共用路口** identifies shared nodes. **桥隧跨越** and **公铁交会** remain separate. **独立路网** highlights one connected component and reports its length.
- Select a map marker or list entry. Use **地图定位** to zoom in. Select **预览接通** to inspect the proposed extension or junction. Check the distance, possible water crossing and whether the two lines already belong to one component. A crossing at a marked bridge or tunnel is protected. Explicit shared nodes at structure boundaries can connect consecutive parts of a split route.
- Click **确认接通** or press Enter to commit. Esc dismisses the preview. Ctrl+Z and Ctrl+Y undo and redo. Route identities, styles and structures remain separate. The network is checked again after each edit. Save the project as JSON from **导出地图**. Diagnostic markers are temporary.
- Checks compare different routes along sampled curves. Inspect tangencies, overlapping runs, tiny gaps and self-crossings manually. Up to 1,600 markers are drawn at once. The complete result list supports paging.
- With T8 at the default radius, connect its open end to G12 to reduce three components to two. Then create a junction with S6. The marked G12 bridge stays separate.

## Compare routes over terrain

In **交通**, choose **S6 南岭公路** and click **地形选线**. The dashed line shows the saved alignment, and the solid line follows the selected candidate. Toggle **沿线剖面** to inspect the elevation profile.

![Terrain comparison and elevation profile for S6](assets/route-planner.png)

- Choose **原线** for the original, **贴线** to follow the sketch, **缓坡** to favor gentler terrain or **短程** to favor shorter travel. Compare distance, maximum ground grade, river crossings and distance over water. Distance and water length are in km. The panel also reports the change in cumulative ascent. Options can coincide. Compare actual figures before choosing.
- Check **画完自动比选** to compare after drawing a road or railway. A brush stroke generates editable nodes. With point drawing, press Enter to finish. Intermediate clicks start as optional stops. Click a white point to require it, or a gold point to release it. **清除自选** clears optional stops.
- Green points stay fixed. These include endpoints, shared and repeated nodes, corners, coincident cities or ports and the ends of spans carrying bridges or tunnels. Entire marked spans retain their shape. A visual crossing alone does not create a junction.
- Increase **范围** to widen the search or check **允许跨水** to allow new open-water stretches for this comparison. River intersections are counted separately. Structures must be marked manually. Ground grades are map estimates and depend on grid resolution and scale.
- Press Enter to apply or Esc to keep the original. Ctrl+Z restores the original after applying. Finish comparing before exporting via **导出地图**. Project JSON stores the accepted alignment. No temporary alternatives or point colors are serialized. Split long lines if the search or node budget is exceeded.

## Style routes and mark structures

Select a route in **交通**. Under **当前线路**, choose a road class (expressway, trunk, ordinary, regional or rural), rail style (conventional or high-speed), or sea style (shipping lane or ferry). Changing class applies the preset colour and width. Override them afterwards as needed.

![G12 route shield, river crossing and mountain tunnel](assets/route-style.png)

- **编号** sets the text on the route shield. Press Enter to commit it. **号牌** toggles the shield without losing the reference. Search the directory by name, class or reference. The position slider uses the percentage of the full length from the start. Set it to the far left for automatic placement.
- **桥梁** (bridge) and **隧道** (tunnel) work on visible roads and railways. Drag along the selected route or click twice on it. Hold Alt to bypass snapping to nodes. Enter applies the preview and Esc cancels it. These symbols do not change the terrain or the slope calculation.
- To remove only part of a structure use **清除标记**. A new interval replaces an overlapping interval and adjacent intervals of the same type merge. Expand the list to locate a structure or remove it entirely. Each route supports 256 intervals. Undo with Ctrl+Z and redo with Ctrl+Y.
- Extending retains the original structures. Redrawing clears only the replaced interval. Splitting clips structures at the cut and both parts inherit the same reference. Joining uses the selected route's reference and styling while keeping structures from both lines. Check crossings after moving the route as the symbols follow the route, not the river.
- Export via **导出地图**. Route and political SVG exports and the current view PNG include visible markings. Store editable data in the project JSON and use 4.9.0 or a compatible later release to keep the new properties.

## Edit an existing route

Select a visible route in **交通**. The five tools appear just below the selection and undo buttons.

![Dashed original road and proposed road with editable nodes](assets/route-segments.png)

- **续画** (Extend). Drag outward from either highlighted endpoint. Extending from the start prepends the new section. Distance is measured from the new start.
- **重绘** (Redraw). Drag from one node to another on the same route in either direction. Double-click the line in selection mode to insert a node first if needed. The dashed line shows the old section. A warning flags connections that would be lost. Other routes stay in place.
- **拆分** (Split). Click an interior node. Both parts share this node. The second part inherits the style and gets a new ID.
- **合并** (Join). Pick a highlighted route or use the dropdown. Visible routes of the same type must share an endpoint. The selected route keeps its name, ID, colour, width and direction. The other route may be reversed.
- **框选** (Box select). Drag a rectangle from empty space. Shift adds a box or toggles individual nodes. Drag the selection to move it, hold Alt to detach shared nodes, or press Delete to remove it. Keep at least two points. Corner settings apply to selected interior nodes.

Extend and redraw support changing node density before committing. With terrain analysis on, compare the number of river crossings and maximum ground slope. To apply an extension, redraw or join, press Enter or click **应用**. Esc cancels the preview. Apply changes before switching tools, leaving the panel or exporting. Autosave keeps the last committed route. Undo and redo with Ctrl+Z and Ctrl+Y.

## Try the terrain profile

Open dist/Shanchuan-Atlas-v4.9.0.html for an instant tour of the Cape Archipelago. Use 体验海岬群岛交通示例 to load the sample roads. Select a visible road or railway in **交通** and click **沿线地形分析**.

- Move over the profile to read distance, elevation and signed terrain grade. Click the chart or an event to zoom to that position. Use **全线** to return. Click the same event category twice to clear its filter.
- Select **陡坡** and inspect the descent near km 695 on the example road. Change the grade threshold, switch to **地形** or **等高线** and move a road node. The analysis updates on release. Ctrl+Z restores the route.
- Blue dots indicate intersections with river centrelines. Purple bands mark open water. Ridge candidates drop by at least 200 m on each side within roughly 24 grid cells. Choose **导出地图 → 沿线地形** to export samples as CSV. Map artwork and saved project geometry stay independent of these annotations.

Distances use the calibrated map width. The app samples the displayed curve about twice per grid cell, capped at 24,000 intervals. Ground grade uses a window roughly four cells wide, clipped to continuous land. Narrow features may be missed. These estimates are for fictional mapping only and do not determine engineered grades, bridge lengths or construction feasibility.

## Place names and styles

In **地名**, select a category, enter a name and choose **在图上放置** to place it. Click **保存地名** to return to the index. Drag text to pin it. Click **自动避让** to resume automatic placement. Point symbols include capitals, settlements, ports, ruins and airports. Save reusable styles in **我的样式预设**. Local font names are saved with fallback fonts. Font files are not embedded.

Use **地名表** to import CSV or JSON and **导出地图** to export either format. Use a UTF-8 CSV with at least three columns named `name`, `x`, and `y`. Coordinates are pixels from the top left, increasing right and down. Export a sample for additional columns. Source width and height (w, h) allow rescaling. Imports append entries in a single undoable step. Each project supports up to 1,500 names, 32 style presets and 512 districts.

## Save a project or export artwork

All file downloads are in **导出地图** (Export map) at the top right. Search by name, filter by PNG, SVG, CSV or JSON and use the arrow keys to move through available items. Press Esc to close. Disabled entries explain what data they need.

- Choose a completed road or railway under **沿线地形** to export a terrain CSV from any panel. For manual elevation profiles, mark two points in Survey. Compute drainage basins before exporting their map or table.
- **手绘约束层** lists painted constraint layers. You can save a layer or a project before regenerating the map. Constraints and district colors keep the native grid size.
- Open **图例与倍率** to choose legends and the default scale for high-resolution vector rendering. Search for F32 to find the floating-point elevation package in JSON format.

| Goal | Control |
| --- | --- |
| Resume editing or move to another computer | **导出地图 → 保存工程** downloads a project JSON file. Clearing site data can remove browser history and local saves. |
| Share the complete map | **导出地图 → 当前视图** exports a PNG with the visible layers across the full map, regardless of pan and zoom. |
| Edit vector layers | Export the full elevation map, biomes, contours or rivers as SVG. Transparent isotherm and graticule SVGs are also available in the export menu. |
| Keep elevation values in meters | Choose **浮点高程包** (Floating-point elevation package). |

### High-resolution PNG

Open **导出地图 → PNG 分辨率**. Choose 1×, 2×, 4×, 8× or a custom long edge. Hover over a PNG option to check the final dimensions, including any legend.

- For print, try 4× first. A custom long edge can be 64–16,384 pixels. The app scales down proportionally if the image would exceed 134,217,728 pixels. Enlarged and custom PNGs include 300 ppi metadata. You can cancel during rendering.
- Lines and text are redrawn at the target size. Terrain and climate data retain their original grid resolution. Separate land masks and grayscale heightmaps preserve their pixel values.
- The isotherm, biome, drainage basin and climate comparison panels share the export resolution. At 1×, **高清矢量渲染** uses the scale set in **图例与倍率**.

## Restore an older map

| Input | What you can recover |
| --- | --- |
| Project JSON | Saved parameters and available snapshots. Early projects with only a base map and settings are generated again. |
| Floating-point elevation JSON | Elevations in meters. The app rebuilds drainage, climate and biomes. |
| Colored terrain PNG | An estimate of land, sea and terrain. A flat image cannot recover the original settings or river nodes. |

In **存档 → 图层重算** (Archive → Recalculate layers), select **全部派生图层** to rebuild derived layers while preserving elevations, coastlines, hand-drawn rivers, locked areas and manual labels. You can also rebuild rainfall, temperature, ocean depth or shaded relief individually. Back up your project before regenerating rivers or the entire map.

Under **等高 → 海洋分层**, choose a single color or five or seven depth bands. Only water connected to a map edge receives ocean depth bands. Inland lakes keep a single color. Depth, rainfall and current strength are simulated estimates for mapmaking.

## Testing and packaging

With Node.js 24 or later, run the following from the repository root to build the [standalone HTML app](dist/Shanchuan-Atlas-v4.9.0.html) offline.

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
