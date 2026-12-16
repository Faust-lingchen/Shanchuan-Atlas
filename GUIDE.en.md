# Shanchuan Atlas user guide

[Back to home](README.en.md) · [简体中文](GUIDE.md) · [Changelog](CHANGELOG.md)

This guide follows the natural map-making workflow—from **importing a coastline** through **terrain, climate, political borders, transport, and labels**, down to **exporting artwork and building from source**.

## Contents

- **Part 1: Getting Started & Base Maps**: [Choose an edition](#choose-an-edition) · [Import a base map](#import-a-base-map) · [Set geographic bounds](#set-geographic-bounds)
- **Part 2: Terrain, Climate & Contours**: [Terrain and parameter help](#terrain-and-parameter-help) · [Compare terrain presets](#compare-terrain-presets) · [Edit terrain and measure routes](#edit-terrain-and-measure-routes) · [Map temperature and circulation](#map-temperature-and-circulation) · [Read crowded lines](#read-crowded-lines)
- **Part 3: Political Maps, Labels & Region Import**: [Draw a political map](#draw-a-political-map) · [Political layers and single-country maps](#political-layers-and-single-country-maps) · [Position country and province names](#position-country-and-province-names) · [Give each map its own label layout](#give-each-map-its-own-label-layout) · [Check country and province labels](#check-country-and-province-labels)
- **Part 4: Transport Networks & Terrain Routing**: [Draw transport on the vector map](#draw-transport-on-the-vector-map) · [Style routes and mark structures](#style-routes-and-mark-structures) · [Edit an existing route](#edit-an-existing-route) · [Try the terrain profile](#try-the-terrain-profile) · [Compare routes over terrain](#compare-routes-over-terrain) · [Generate a road network](#generate-a-road-network) · [Check network connectivity](#check-network-connectivity) · [Find the shortest path on existing routes](#find-the-shortest-path-on-existing-routes)
- **Part 5: Place Names & Styles**: [Place names and styles](#place-names-and-styles)
- **Part 6: Projects, Exports & Older Maps**: [Save a project or export artwork](#save-a-project-or-export-artwork) · [Restore an older map](#restore-an-older-map)
- **Part 7: Build & Development**: [Testing and packaging](#testing-and-packaging)

---

> **Part 1: Getting Started & Base Maps** — Choose an offline edition, load your coastline or heightmap, and set geographic coordinates.

## Choose an edition

Open [English](dist/Shanchuan-Atlas-v4.11.0.en.html) or [简体中文](dist/Shanchuan-Atlas-v4.11.0.html). Each file runs independently in a browser without an internet connection. To change languages, use **Export map → Save project** and load the JSON from **Base** in the other edition. Browser history may be separate. A saved map keeps its original names and notes.

## Import a base map

Start with the [sample coastline](assets/sample.png) or drop your own PNG, JPG or WebP into **Base**. The easiest inputs to recognize have white land on black water, transparent oceans or blue water.

Check **Mask**. Land should appear white. If land and water are swapped, click **Invert**. For a colored map, choose **Pick sea**, click the ocean in the source image and adjust the tolerance.

If you already have a grayscale heightmap, select **Greyscale heightmap** to preserve its terrain. If you start with an outline, draw ridges, lowlands or river paths in **Draw** before clicking **Generate terrain and rivers**.

Scroll to zoom and drag to pan. While editing, hold Space and drag to pan. Click the zoom percentage to fit the whole map.

## Set geographic bounds

Open **Base → Generation** or **Survey → Graticule**. Enter decimal degrees. North and east are positive. South and west are negative. The north edge must lie above the south edge.

| Example | North North | South South | West West | East East |
| --- | ---: | ---: | ---: | ---: |
| Northern Hemisphere | 52 | 25 | 95 | 140 |
| Southern Hemisphere | -10 | -45 | -80 | -35 |
| Across the antimeridian | 51 | 19 | 160 | -145 |
| Whole world | 90 | -90 | -180 | 180 |

Longitude increases eastward. The third example runs from 160° E across 180° to 145° W, a span of 55°. **World** fills in global coordinates. Ocean currents still use open boundaries. **Default** restores 64° N to 20° S and derives longitude from the aspect ratio.

- **New map.** Set bounds before generating terrain.
- **Existing map.** After changing latitude, click **Apply bounds，Rebuild climate and biomes** to recalculate temperature, rainfall, biomes and circulation. Elevations and rivers stay in place. The grid and readouts use the previous latitudes until you apply the change.
- **Distance.** Longitude changes update coordinates immediately. For distances and the scale bar, set **Map width** in kilometers.

Project JSON and floating-point elevation files store the bounds. When importing older projects, the app derives the latitude limits from the old center latitude plus or minus 42° and converts the longitude center and span into west and east limits.

---

> **Part 2: Terrain, Climate & Contours** — Tune terrain presets, compare landforms side by side, sculpt rivers, and style isotherms and contours.

## Terrain and parameter help

Click a group heading in the sidebar to collapse or expand it. Open **Relief**, choose a terrain preset, then hover over a control or focus it with Tab. The tip describes the effect and when it applies. Tap a question mark to pin it. Tap again or press Esc to close it.

| Goal | Try this |
| --- | --- |
| A continuous mountain wall | Increase range continuity. Increase mountain uplift to raise the peaks. |
| Mountains near the sea | Start with Coastal mountains and increase coastal uplift. |
| High, flat land inland | Start with Inland plateau and raise the plateau setting. |
| Broad valleys between hills | Choose Rolling hills and increase valley plains. |
| Lower, rounded peaks | Open Geological evolution and increase geological age. |
| More small streams | Increase river density in Water and rebuild the river network. |
| Wetter interiors | Increase inland moisture in Climate and rebuild rainfall. |

A preset adjusts only the ten terrain controls. Fine-tuning them can change the selection to Custom. Keep the same base image and seed to compare combinations. Grayscale heightmaps keep their original elevations. Use Sculpt to reshape them after generation.

River taper previews immediately. Rebuilding rivers keeps elevations and replaces hand-edited channels. Changing mountain shapes or creating new lake basins requires regenerating the map. Save manual work first using **Export map → Save project**.

## Compare terrain presets

1. Check the land mask, seed and grid resolution in Base. Open **Relief → Compare terrain presets**. The left side starts with your existing map, or a preview of the current settings before first generation.
2. Select a thumbnail to change the right side. Selecting a queued option prioritizes it. The default terrain and six presets are available. A custom combination adds an eighth option.
3. Choose another completed option from the top left menu to compare two presets. Drag the divider or focus it with Tab and use the arrow keys. Double-click to center it.
4. **Use right preset** loads only the ten terrain controls. Cancel or press Esc to leave them unchanged. Save a project copy before regenerating if you want to retain edited river paths and labels.

![Compare two landscapes](assets/terrain-compare-en.png)

Candidates use identical source pixels, seed, grid resolution, guides and locks. The current map also shows existing manual edits. Each figure reads from left to right. The highland percentage counts land cells at or above 1,500 m divided by all land cells.

Both sides use the same elevation palette and omit river lines, labels and political overlays. Large maps may take longer to process. Closing cancels unfinished work. Grayscale heightmaps keep their source elevations, so terrain presets are disabled for them.

## Edit terrain and measure routes

Use **Sculpt** to adjust elevations or lock an area. In **Water**, move nodes or draw a tributary without changing the underlying terrain. Recalculating the drainage network replaces hand-edited channels, so download a project backup first.

In **Survey**, set **Map width** to the east–west distance across your map. Select **Measure path**, then click points along a route to see its elevation profile. Distances use a flat map scale.

## Map temperature and circulation

Choose **Isotherms** on the top bar. In **Climate**, choose **Annual**, **January** or **July**. Click **Apply season，Rebuild climate and biomes** to apply the season while keeping elevations and rivers.

- The default interval is 5 °C. You can also choose 2 °C or 10 °C. Warm colors indicate positive temperatures, blue indicates negative temperatures and the thick dark blue line marks 0 °C. Lines stop at the shores of oceans and lakes because the model samples air temperature over land.
- Choose a temperature color scale, shaded relief or plain land as the background. Smoothing affects the drawing only. The status bar shows coordinates, grid temperature and elevation under the pointer.
- Use **Graticule** above the map to toggle the grid. Set spacing and degree labels in **Survey**. Automatic spacing works well for small regions.
- **Flow** controls the arrows. To let winds and currents affect temperature, rainfall and biomes, enable **Link circulation** in **Climate**. Set **Flow season** to **Follow map** to synchronize the seasons. Click **Update link** after adjusting settings. Turning coupling off restores the previous climate and biomes.

## Read crowded lines

For temperature labels, open **Climate → Isotherms**. For elevation labels, open **Style → Heights and peaks**.

| Option | How it works |
| --- | --- |
| Leader lines · Leader lines | When a label will not fit, the app moves it to nearby open space. A thin line points to a dot on the contour or a triangle at the summit. If no space remains, the app skips the label. |
| Hover values · Hover readings | Hover over a line to compare its value with the underlying grid value in the status bar. Matching lines light up in the vector preview, even with numbers hidden. |
| Temperature labels · Temperature labels | Hide the numbers and their leaders while keeping the isotherms visible. |
| Move label · Move text | Drag a manually placed elevation label away from a busy slope. Its leader points back to the original position. |

The layout accounts for the full label, including its outline, minus sign and unit. A temperature label may sit offshore to make space. Follow its leader to the land location it describes. PNG and SVG exports retain label positions and leaders. Hover highlights appear only in the preview.

---

> **Part 3: Political Maps, Labels & Region Import** — Draw countries and provinces, trace river boundaries, re-import revised political maps, and arrange curved labels.

## Draw a political map

**Edit one boundary level.** Select **Borders** to pick the parent country on the map and skip internal borders when dragging or smoothing. Select **Provincial** to keep border edits within a country. Select a province before painting. **Both** enables both levels. The toolbar cycles through these modes. Set the province line pattern and relative weight under **Map style**. A weight of zero hides provincial lines while preserving provincial fills. Turn **Provinces** off to combine fills by country.

**Protect a territory.** Click **Lock territory** or use the context menu. A lock protects ownership and boundaries. Names, colors and notes remain editable. A country lock also protects its provinces. Unlocking the parent preserves any separate province locks. Unlock all protected territories before replacing a map from a PNG. Project JSON stores individual locks. Selection and editing scope are temporary.

**Transfer provinces.** In the Cape Islands example, open **Regions → List**, click **Multi-select**, and select North Bay and Mirror Lake. Choose **Transfer to…**, select Cloudridge, then click **Preview transfer**. Review the highlighted area and apply. Both provinces keep their names, colors and boundaries. The former parent remains in the directory even if it has no territory. Ctrl+Z undoes the entire operation.

**Merge countries.** Press M or Shift-click with the selection tool. Toggle same-level regions on the map or in the directory. For countries, **Merge into…** removes the source country entries and transfers their land and provinces to the target. Unlock the affected territories first. A search field appears for long destination lists. Esc exits multi-select. The selection bar also locks or unlocks multiple territories.

**Exchange maps.** After automatic subdivision the first new province is selected for naming. The flat-color PNG always uses the parent country color. Import with **Keep original colours**. Use project JSON for province boundaries, names, locks and place labels. A flattened image created in an older version cannot restore its hierarchy automatically.

### Drawing panel

Open **Regions → Draw** and choose the recipient. **Details** jumps to the name, color and parent fields. Enter a valid name and use **Back to drawing** to save your edits and return to the tools. To discard an unsaved edit, restore the previous values first. When you create a region, its fields appear above the tools.

1. Choose **River fill** next to **Draw territory**. If the bucket is already active, turn on **Use river boundaries**. Keep rivers visible on the map.
2. Hover over a pocket. Check the complete stripes, owner, recipient and area, then click to apply. Shift-click opens a comparison. Turn off **Use river boundaries** to resume ordinary fills.
3. When the banks still connect, inspect the candidate guides. Long meanders are traced along their unbranched course to reduce false gaps. Check possible headwaters, junctions and manually edited channels before sealing.

![The stripes show the transfer area in a river bend](assets/river-preview.png)

### Repaint an enclosed area with the Bucket

1. In **Regions → Draw**, select the destination country or province. Press G or click **Bucket**. Right-clicking a region samples it and keeps the bucket active.
2. To carve out part of existing territory, use the destination brush to paint a fully closed loop. Turn off **Fill unclaimed land only** and click inside. The original region stays in the directory.
3. Shift-click or enable **Preview before filling** to highlight affected land and check the source, destination, area and pixel count. Confirm or cancel the preview. Ctrl+Z undoes the fill and Ctrl+Y redoes it.

The bucket follows land with the same owner through shared edges. Corner contacts, disconnected enclaves, other owners with identical colours, lakes and oceans are excluded. In ordinary mode, rivers, roads and label paths do not seal a loop. Even a small gap may let the fill spread.

### River boundaries and hover previews

1. Choose the receiving country or province and press G. To transfer occupied land, turn off **Fill unclaimed land only**. Locks and province limits still apply.
2. Enable **Rivers** above the map and **Use river boundaries** in the Bucket options. Hover over the pocket. The stripes indicate the exact cells to be transferred. The tooltip shows the source, destination and area. Move across the river to inspect the other bank.
3. Click to apply, or Shift-click to review first. On touch screens, enable **Preview before filling** to confirm each change. Undo with Ctrl+Z and redo with Ctrl+Y.

![Previewing a river pocket in the built-in example](assets/river-fill.png)

A tributary with a free end can be crossed by going around its tip. A channel that cuts through the region separates the banks. If no channel divides the connected area, the operation stops. Check that the centerline reaches the boundary. Wider strokes may hide gaps. In a branching network, review the stripes carefully. Disable **Use river boundaries** for ordinary fills. **Hover preview** is on by default in both modes.

The tool uses river paths in the project. Lines baked into an image and roads do not affect it. The border follows the centerline at the resolution of the ownership grid. SVG borders use the usual smoothing. Display width has no effect on ownership. If you edit the river later, the border stays in place until you redraw it.

Provinces stay inside their parent country. National mode protects existing domestic provinces. Use Both to return a provincial patch to its parent. Territory locks also protect provinces of a locked country. Hidden borders still separate land owners.

**Edit on the map.** Click **+ Country** or press N to create a country and begin drawing. Click a region to select, double-click to rename or recolor it, or right-click to split, merge, add a province or label a capital. With a brush, eraser, fill tool or lasso, right-click picks another region and Alt + right-click opens the menu. Hold Space to pan. Click the color in the toolbar to open **List**. In **Batch rename**, use Tab to save and advance. Click a swatch to locate a region. Save the project as JSON to keep a portable copy.

| Key | Action |
|---|---|
| V / I / H | Select, sample, pan |
| B / E / G | Brush, Eraser, Bucket |
| P / L | Polygon, lasso |
| R / S | Push a boundary, smooth locally |
| Shift + wheel or [ / ] | Resize the brush or border adjustment area |
| Esc / Ctrl+Z / Ctrl+Y | Cancel, undo, redo |

**Refine borders.** Start a drag on a shared border to push it. Polygon points and border drags can snap to nearby rivers or local ridges. Two consecutive vertices on the same river follow the stream between them. Expand **Clean up boundaries** to preview terrain-based adjustments, inspect disconnected regions and small gaps, or subdivide unassigned parts of a country using slopes and rivers. Check proposed gold changes for real enclaves before applying. Capital labels use the Place names undo history.

Under **Regions → Map style → National line**, choose dash–dot–dot, dash–dot, short dashes or a fine solid line. The default uses dash–dot–dot for countries and finer short dashes for provinces. Borders stop at water, leaving coastlines, lakeshores and island outlines clear. Set **Line width** to zero to hide all borders. To remove a local override, open **Draw → Alias、boundary and notes**, select **Use map style** and click **Save changes**.

Open **Regions** and choose **Try Cape Islands** to try six countries and two provinces. Under **Map style**, turn off **Provinces** to see countries as a whole.

1. Enter a name and choose a color. Click **Create and draw**. Place vertices on the map and drag to adjust. Click the first vertex or press Enter to close. Esc cancels the sketch.
2. Refine a border or paint islands with **Brush**. To protect existing regions, enable **Fill unclaimed land only**. Use **Bucket** to fill blank land or replace an occupied patch. Water stays clear.
3. Choose a country and click **Province** to add a province within it. Erasing a province returns its land to its parent. Click **Save changes** after editing a name, alias, color, line style or note.
4. Search the directory (**List**) or download statistics as CSV under **Export map → Region statistics**. Areas use the map width set in Survey and a constant pixel scale. They are planar estimates. Parent totals include provinces. City counts use city and capital labels. Neighbors share a land edge.

Use **Current view PNG** for the composite map and **Political SVG** for editable shapes, borders, district names and visible routes. **Region mask PNG** exports flat colors for exchange. Import an aligned PNG or WebP, review the preview, and confirm replacement. Each color becomes one country, including disconnected islands. Water and transparent areas are skipped. Use project JSON to preserve names and hierarchy.

### Check for gaps

1. In **Regions → Draw**, choose the region you intend to paint with and press G. With **Use river boundaries** enabled, a click automatically checks the channel tips if the river fails to separate the banks.
2. You can also select **Check for gaps** and click a region. Your clicks only inspect the map until you leave the check. Ordinary mode looks for narrow openings in painted borders.
3. Use the arrows to navigate the numbered markers. **Zoom to gap** centers the selected guide. The length uses map cells and is independent of zoom and line width. Press Esc to exit.
4. To repair a border, verify the selected region and choose **Fine brush**. Trace one stroke over the dashed guide, covering both ends. The temporary 2 px brush returns to the Bucket on release and restores the previous brush size. Press Esc before or during the stroke to cancel. Locks, province limits and protection still apply.
5. Check the hover stripes before clicking to fill. Each stroke and fill has its own undo step. The river path stays in place.

![Numbered guides mark potential openings](assets/boundary-gaps.png)

The finder checks up to 12 cells ahead of a river tip. Ordinary mode checks openings up to 8 cells wide between land borders. It tests temporary barriers on a copy and shows up to 12 possible gaps where connectivity changes. Natural river sources and narrow territories can also match. Wider openings and coastal passages may still exist when there are no markers.

### Virtual seal

1. Choose the receiving region under **Regions → Draw** and press G. For a river, enable **Use river boundaries** and click where the banks still connect. For a break in a painted loop, turn river boundaries off, choose **Check for gaps** and click inside the loop.
2. Verify the numbered marker and choose **Virtual seal**. Teal lines show temporary barriers. The dot marks your starting point. The arrows only move the focus. Choose **Seal this gap**, **Unseal this gap** or **Seal all** to update the selection. If the sides still connect, you cannot confirm the fill.
3. Click another part of the same connected region to switch sides. Check the striped area, the original owner and the recipient. Choose **Confirm fill**. If you enabled a review before filling, accept the comparison too. Locks, province boundaries and empty-land protection still apply.
4. Press Esc to return to the check and again to leave. Ctrl+Z undoes the entire fill. The temporary barriers disappear and the river path stays unchanged.

![A temporary barrier between two river channels](assets/virtual-seal.png)

### Limit area

In **Regions → Draw**, choose **Limit area** or right-click land with the selection tool to find it in the menu. Drag in any direction. The dimensions are in map cells. Press Esc during a redraw to keep the previous box.

- Brush, eraser, push, smooth, lasso, polygon, split and border naturalization only change cells inside the box. The bucket checks connectivity inside the box, so a path around its outside cannot connect two parts of the fill. Virtual seals follow the same rule.
- The box can create a straight edge in a fill. Check the stripes before committing. Merging, deletion, enclave checks, full replacements and automatic province division still operate on their full scope.
- Panning, zooming and undo preserve the selection. Choose **Clear box** or leave **Draw** to restore the whole map. Projects and exports omit the box, markers and uncommitted previews.

![A fill that stops at the box boundary](assets/local-box.png)

### Region import wizard

Open Colour map import in the region editor. The wizard takes you to the first step that needs attention. Check the background under Base, separate countries that share a colour under Areas, and match countries or inspect changes under Borders. A clean import opens at Review. Select any available step to revisit it, or use Show all to see the tools together.

Apply to preview updates the draft. In Review, check which provinces will carry over and which original countries have no match. Only Replace regions changes the project. Ctrl+Z undoes the entire import.

### Align an older map

To follow the demo, open the built-in island map and import the [practice image](assets/registration-example.png). It was scaled to 89.5%, rotated 4° clockwise and shifted 37 cells right and 14 cells down. Choose Match coastlines, then compare capes in the northwest, east and south. The fitted rotation should approach −4° with width and height near 111.73%.

To practice with an opaque sea, import the [white background example](assets/registration-white.png) on the built-in island map. Choose white (#ffffff) when prompted. The six countries in this example all use other colors.

After importing a district image, choose Align source map → Match coastlines. The app compares land outlines to estimate translation, rotation and uniform scale. If the sea is opaque, check that no country uses the suggested background color before accepting it.

Toggle Before and After. Zoom in on capes, islands and narrow straits. Land overlap measures the intersection of visible land divided by its union. Check inland borders separately. Apply to preview uses the position on screen. Review the gaps before replacing districts. Press Ctrl+Z to undo.

![Automatic coastline matching](assets/coast-match.png)

If coasts are missing or several orientations look alike, use landmark pairs. Matching preserves the current aspect ratio. It cannot correct projection changes or local stretching.

To align manually, drag the overlay and adjust its opacity. Use the arrow keys to nudge it. Choose Add points, click a cape in the old image, then click the same cape on the terrain. One pair shifts the map. Two or more also fit scale and rotation. Choose Align using points and check the errors. Apply to preview, review the gaps and replace districts when ready.

The cyan outline shows the current coast. The dashed gold frame bounds the source. Zooming or panning the view never moves the map. Shift values are in terrain cells, positive right and down. Scale starts at the size of the terrain. Unlink scales to change width and height independently.

Use three or more well separated landmarks. The least-squares fit preserves the chosen aspect ratio. Remove a bad pair, pick it again and refit. Two pairs can fit with zero residual even if mismatched, so check additional coastlines. Reset keeps the points. Clear pairs removes them.

Reopening the dialog within the same import keeps the points. The image is sampled from the original each time. Opacity only affects the preview. Save a project JSON before replacing districts and check the province list.

### Fill gaps on import

1. Save a project JSON first. Use an image of the same extent and orientation. Import scales the image to the current map size. Correct shifts and rotations with Align source map. Different projections and local warping require separate correction.
2. Choose **Regions → Colour map import → Import region image** and select a flat PNG or WebP. Transparent areas are treated as gaps. If the old sea or a white background appears as a country, choose that exact color under **Background**. A uniform water color may be suggested. This choice removes every matching pixel, including any country of the same color.
3. Choose **All connected land** or set a maximum distance of 4, 12, 32 or 64 native map cells. Try 4 or 12 for a narrow coastal strip. Turn off **Fill unassigned land** to keep intentional blanks.
4. Yellow marks the new cells. Use **Enlarge** to zoom and pan. Turn off the overlay to see the actual colors. Check the province list before using **Replace regions**. Ctrl+Z undoes the whole replacement.

![Background and distance controls in the Chinese edition](assets/import-autofill.png)

Only unassigned land changes during this step. Expansion follows shortest four-neighbor land paths, without crossing seas, lakes or diagonal water gaps. At the same distance, the owner with more already assigned neighbors wins. A remaining tie goes to the smaller import ID. Islands with no known owner stay empty. Inferred boundaries need a visual check.

**Import an older political map.** Back up your current project as JSON. Under **Regions → Colour map import**, load an aligned PNG or WebP. **Smart** detects old strokes from the shape and spatial support of solid fills. **Remove old outlines** filters thin colors more aggressively. For a flat district mask use **Keep original colours**, which preserves each distinct opaque color up to 512 regions. Click a swatch to exclude or restore it. Click **Enlarge** to inspect small territories. Replacement can carry over custom names, aliases, notes and line styles for matched countries. Provinces can be retained on land that keeps the same country. Areas obscured by old ink are estimates. Check the result before accepting, or undo the replacement.

### Split same-colour areas

If a colour represents several disconnected countries in an imported image, select the mainland and its islands together or move an exclave between groups. The importer keeps each colour together until you choose to split it.

Open **Regions → Try the province map** on the built-in island map. Return to **Draw** and import the [island example](assets/split-example.png). Westcape Union and Jade Isles share a yellow fill. Choose **Split same-colour areas → Split by prior owner → Apply to preview**. The country count should rise from 5 to 6 and Province preview should show 20 unchanged provinces.

![Split same-colour areas](assets/split-areas.png)

1. Save a project JSON, align the image and confirm background and cleanup. Open **Split same-colour areas** and choose an imported colour at the top left. Areas are identified before gap filling. Only horizontal and vertical neighbours connect.
2. Click the map or list to select multiple areas. **Locate** zooms to an island. In the example, yellow covers 36 separate areas. Click one of the southeast islands, then **Select areas with the same prior owner**. The 12 selected areas cover 70,415 cells. White outlines show the selection.
3. Pick an unused colour and choose **Make one country**. Adding more islands to the selection keeps your chosen colour. Leave at least one area in the original colour. To move an island, select it and choose the original colour or another group split from that colour. Click **Move to this country**. Empty groups disappear. **Reset colour** restores the whole source group.
4. In a project with prior boundaries, the percentage shows how much of each area belonged to the named country. The related selection uses an 80% threshold. **Split by prior owner** also requires two or more owners with at least 8 qualifying cells each and available colours for the new groups. Review before applying. If there are no previous districts, group the areas manually.
5. **Apply to preview** recalculates gap filling and country matches. Review borders and provinces next. Changing the grouping clears pending border edits when applied. Cancel keeps them. Realignment or reprocessing asks before discarding groups. **Replace regions** commits the result. Ctrl+Z undoes the import.
6. Two countries touching along an edge with the same colour need a manual border or different source colours. There is no need to split every island. Up to 512 countries may be imported. The combined total including inherited provinces is also limited to 512.

### Match countries

Keep existing names and provinces when an imported map uses different country colours. Open **Match countries** after importing. Select a region on the upper map and its country on the lower map. Scroll over either vector map to zoom both together. Drag to pan and click the percentage to reset. The overlap percentage helps you spot countries that have traded colours.

Load **Regions → Try the province map** on the built-in island map. Return to **Draw** and import the [recoloured example](assets/country-match-example.png). Westcape Union and Cloudridge have swapped colours, and Cape Federation is now purple. Choose **Match countries → Use strong matches → Apply to preview**. Border review should show zero changes and Province preview should show 20 unchanged provinces. **Replace regions** commits the import. Ctrl+Z undoes it.

![Match countries](assets/country-matches.png)

1. Save a project JSON. Align the image and check its background and cleanup first. Automatic matching requires a colour unique on each side. The list flags unmatched regions and automatic matches with less than 50% overlap.
2. Select an imported colour, then click the lower map, pick a country by name and ID, or accept a single suggestion. Each country has one slot. A manual choice overrides colour matching. To free a manually assigned country, switch its region back to automatic. **New country, no inheritance** prevents a reused colour from taking over existing data.
3. Overlap divides the intersection of the two land areas by their union. It ignores water and provincial lines and uses the imported colours before gap filling. Batch suggestions require at least 8 imported land cells and 80% overlap. They take effect only on request, preserving manual choices and explicit new countries.
4. Apply to preview before reviewing borders and provinces. Applying a different country assignment clears pending border edits. Cancel or Esc keeps them. Realigning the same image preserves choices for colours still present. Selecting another file starts fresh.
5. Replacement keeps the imported colours. Country details and provinces can be retained independently. If countries share a colour, separate disconnected areas before matching countries.

### Border review

Import a district image into a project with existing districts. Align it and fill gaps before choosing Border review. Try the [border example](assets/border-example.png) with the built-in district sample. It has 7 transfers covering 5,801 cells.

Toggle Current, Imported and Changes without moving the view. Red marks transfers, teal marks new assignments, gold marks cleared land and purple marks colours to verify. Click a patch or use the left and right arrows to step through changes.

![Border review](assets/border-review.png)

Keep the current owner or select an imported country or unassigned land. White marks your edits. Use import resets the selected area. Apply to preview lets you reopen the review. Only replacing districts writes to the project.

Provinces are compared under their parent country. A transfer requires a match for the old owner and a matched or explicitly new destination. Review reused and duplicate colours in Match countries. Keeping current owners for all transfers overwrites individual choices in that category only.

Changing alignment, gap filling, background, cleanup or exclusions resets the edits. Save the project first. Check the province list before replacing districts. Undo it with Ctrl+Z. If there are more than 60,000 patches, check alignment or remove noise before reviewing.

### Province inheritance

When importing a district image into an existing project, provinces stay on land that still belongs to the same country. Open Province preview to search names, compare cell counts and switch between the previous and new boundaries without moving the map.

Start with the built-in island map and load the multi-province example in Regions. Return to Draw and import the [border example](assets/border-example.png). All 20 provinces remain. Under direct rule, 12 are unchanged and 8 have adjusted boundaries.

![Province inheritance](assets/province-inheritance.png)

Yellow marks land acquired by countries with provinces. It defaults to direct rule. Assign to neighbouring provinces finds the nearest province through newly acquired land in the same country. It never crosses water, borders, existing direct territory or diagonal corners. A tie favours the smaller original province ID.

Names, colours, aliases, notes, line styles and manual labels remain. Matched provinces that lose all land stay in the directory. Resolve changed or duplicate colours in Match countries. Provinces under unmatched countries are removed at replacement. Check for colours reused by other countries.

Save a project JSON first. Align the map, fill gaps and review borders before checking provinces. Apply to preview stages the choice. Replace regions commits it. Ctrl+Z undoes the whole import. Turn off province retention for a countries-only import. Locks prevent replacement. A combined total above 512 countries and provinces blocks replacement without discarding entries.

## Political layers and single-country maps

Choose **Regions → Try the province map** for a six-country example with 20 provinces. Under **Map style**, compare World (countries), Atlas (country-based tints), Local (original provincial colours) and Outline (outline). New maps default to Atlas. Earlier projects keep their existing colours until you select a preset.

![Political layers](assets/district-layers.png)

Toggle country and province fills, borders and labels independently. Use Name layout for fonts, size, spacing and rotation. The optional By zoom setting adds provincial boundaries and major transport links at 160%, provincial names and ordinary roads at 300%, and smaller settlements and secondary routes at 600%. Individual visibility settings and collision checks still apply.

Double-click a country in Map style or select it from Focus country. In the drawing view use the context menu instead. Export the focused country via Export map → Focus country. The transparent SVG uses clipping paths, so source lines can extend beyond the visible boundary. Exiting focus restores the prior style and camera. Temporary focus settings are excluded from the project. Save JSON to keep original ownership, colours and display options. The plain-colour PNG merges provinces using stored country colours.

## Position country and province names

Open **Regions → Try the province map → Labels** or select **Regions → Labels** in your project. Pick a label on the map or select its owner from the list.

1. Drag text to move it. Use the arrow keys for fine adjustments, Shift for larger steps and Space while dragging to pan.
2. Choose **Draw arc** and draw across the region in either direction. The editor fits one quadratic arc. Drag the gold circle to rotate and the teal diamond to bend. The four sliders adjust size, tracking, angle and curvature.
3. Choose **Duplicate** and click on an island to add a copy. Each region can have up to eight labels. They share the same name and have independent positions, sizes and locks.
4. Press Esc to cancel a gesture, Ctrl+Z to undo and Ctrl+Y to redo. **Straighten** straightens one label. Unlock all copies before using **Reset to auto** to remove custom placements for this region.

![A curved country name](assets/district-lettering.png)

Automatic labels yield to manual ones. If a small island has no room, select it in the list and choose **Place on map**. Turn hidden names back on with **Show names at this level**. Check the warnings for overlapping or cropped text.

Use **Export map** to save project JSON for further editing. Visible names appear in the current-view PNG and political SVG. The domestic preset hides country names on focus. Enable them before exporting an individual country if needed. Colour masks remain free of labels.

## Give each map its own label layout

Go to **Regions → Labels**. World, Atlas, Local and Outline are full-map styles. Focus opens the country that owns the selected region. Choose Focus again to return. Changing styles also activates the corresponding basemap and layer preset.

1. In Atlas, select Cape Federation and adjust the bend of its label. A dot marks each map with a custom placement for that region.
2. Switch to World, choose Atlas in the From list and select **Copy here**. Enlarge or lock the world label independently. Copying replaces all placements for the selected region in the destination and preserves each lock. Unlock all destination copies before replacing them.
3. Change to Local and move a province name. Choose Focus to position the name on the country map. Select the country and enable country names to place its name as well. On re-entry a country name with a custom focused placement is shown.
4. **Reset to auto** affects the selected region on this map only. Ctrl+Z and Ctrl+Y act on the original edit, even when you have switched maps. The current view stays in place.
5. Use **Export map → Save project** to keep every layout. Reopening the JSON returns to the full map. Focus the same country to resume its layout. Political, transport and country SVGs use the active layout.

Older projects keep existing manual placements as defaults across maps. The legacy style uses Atlas placements. Choose Original and copy it to restore the imported layout for one region. Keep an older JSON backup. Saving in a previous version discards the new placement sets.

Each map holds up to eight placements per region, with independent position, size, tracking, rotation, bend and lock state. Names and aliases are shared. The map style controls layer visibility, colours and global fonts. Detail levels within a style share the same manual placements.

## Check country and province labels

Open **Regions → Labels → Check labels**. The inspector scans the whole map at the current detail level. It includes visible aliases and duplicate labels, and skips hidden layers, regions outside the focused country, cities and transport lines.

1. Choose **Overlap**, **Outside** or **Unplaced**. Each overlapping pair counts once. Outside means the text extends beyond the canvas. Unplaced means automatic layout found no room.
2. Select a name to locate that copy. Gold marks your selection and a dashed red box marks its neighbour. Drag the text or step through the list with **Previous** and **Next**.
3. Choose **Preview move**. Green shows the proposed position and a dashed gold box marks the original. Press Esc to cancel. **Apply position** preserves size, spacing, angle and bend. Applying a move to an automatic label makes it manual. Other automatic names may reflow.
4. Use **Back to view** to restore the starting zoom and pan. Press Ctrl+Z to undo and Ctrl+Y to redo. Unlock a label before moving it. If no position fits nearby, try a smaller font or tighter spacing.

Checks use estimated glyph bounds including the outline. Fonts, rotation and curves can affect the result. A plus sign means more than 512 pairs overlap. Resolve some and run **Recheck**. Highlights and previews are excluded from exports.

---

> **Part 4: Transport Networks & Terrain Routing** — Sketch roads, railways, and sea lanes, compare terrain-routed paths, build road networks, and find shortest routes.

## Draw transport on the vector map

**Draw freehand.** In **Routes**, choose a road, railway or shipping lane. Click **Brush** or press B, hold the left mouse button and draw. Release to select the new route. Light smoothing filters out small hand movements. Straight sections need fewer nodes than bends. Hold Alt to bypass endpoint snapping. Press Esc to cancel during a stroke or Ctrl+Z to undo after release.

**Choose the density before editing.** Switch **Refit nodes** between **Sparse**, **Medium** and **Fine** to refit the same stroke. Drag a node, double-click the line to insert one or press Delete to remove the selected node. Manual edits end refitting. Press B to draw another route. Project JSON stores the editable nodes and omits the raw stroke.

**Check the terrain.** With terrain analysis enabled, roads and railways show a provisional profile while drawing. The chart updates using the fitted curve on release. Check for water and steep ground and adjust the alignment by hand. Choose **Points** for precise point placement.

![Brush · Freehand route](assets/route-brush.png)

Open **Regions** to import regions or load the example. Open **Routes** and switch between political, contour and relief maps. Political fills, boundaries, names and rivers are SVG. Click to zoom in the import dialog, use the wheel to zoom up to 48×, drag to pan and click the percentage to reset. Ownership still uses the original grid. Shaded relief includes raster shading. Very dense edges trigger a visible raster fallback.

1. Press 1, 2 or 3 for roads, railways or shipping lanes. Click to add nodes. Right-click to undo one node, double-click or press Enter to finish, Esc to cancel and hold Space to pan.
2. Choose at least three points for a smooth curve through all anchors. Two points give a straight segment. Select an interior node and click **Sharp corner** to keep a sharp turn. Select **Straight** for a polyline. Double-click a curve to insert a point and refit adjacent spans. Drag to move a node or press Delete to remove it.
3. Snap to visible cities, ports and existing nodes. Coincident nodes move together. Hold Alt to detach or suppress snapping. Crossing lines need coincident nodes to form a junction. City positions are copied at placement time. Moving a city later requires updating its roads. Ctrl+Z undoes edits and Ctrl+Y redoes them.
4. Length uses the planar curve and the map width under **Survey**. Check crossings and terrain manually. Limit each project to 500 routes and 48,000 points, with at most 2,048 points per route.

**Transport routes SVG** exports visible routes and their labels. **Transport map SVG** includes districts, their names and borders, visible rivers and place names. Compact labels at high zoom are preview-only. Shading and editing handles are omitted from SVG. JSON restores route geometry, corner flags, visibility and the current draft with at least one node.

## Style routes and mark structures

Select a route in **Routes**. Under **Current route**, choose a road class (expressway, trunk, ordinary, regional or rural), rail style (conventional or high-speed), or sea style (shipping lane or ferry). Changing class applies the preset colour and width. Override them afterwards as needed.

![G12 route shield, river crossing and mountain tunnel](assets/route-style.png)

- **Code** sets the text on the route shield. Press Enter to commit it. **Shield** toggles the shield without losing the reference. Search the directory by name, class or reference. The position slider uses the percentage of the full length from the start. Set it to the far left for automatic placement.
- **Bridge** and **Tunnel** work on visible roads and railways. Drag along the selected route or click twice on it. Hold Alt to bypass snapping to nodes. Enter applies the preview and Esc cancels it. These symbols do not change the terrain or the slope calculation.
- To remove only part of a structure use **Clear marks**. A new interval replaces an overlapping interval and adjacent intervals of the same type merge. Expand the list to locate a structure or remove it entirely. Each route supports 256 intervals. Undo with Ctrl+Z and redo with Ctrl+Y.
- Extending retains the original structures. Redrawing clears only the replaced interval. Splitting clips structures at the cut and both parts inherit the same reference. Joining uses the selected route's reference and styling while keeping structures from both lines. Check crossings after moving the route as the symbols follow the route, not the river.
- Export via **Export map**. Route and political SVG exports and the current view PNG include visible markings. Store editable data in the project JSON and use 4.9.0 or a compatible later release to keep the new properties.

## Edit an existing route

Select a visible route in **Routes**. The five tools appear just below the selection and undo buttons.

![Dashed original road and proposed road with editable nodes](assets/route-segments.png)

- **Extend**. Drag outward from either highlighted endpoint. Extending from the start prepends the new section. Distance is measured from the new start.
- **Redraw**. Drag from one node to another on the same route in either direction. Double-click the line in selection mode to insert a node first if needed. The dashed line shows the old section. A warning flags connections that would be lost. Other routes stay in place.
- **Split**. Click an interior node. Both parts share this node. The second part inherits the style and gets a new ID.
- **Join**. Pick a highlighted route or use the dropdown. Visible routes of the same type must share an endpoint. The selected route keeps its name, ID, colour, width and direction. The other route may be reversed.
- **Select**. Drag a rectangle from empty space. Shift adds a box or toggles individual nodes. Drag the selection to move it, hold Alt to detach shared nodes, or press Delete to remove it. Keep at least two points. Corner settings apply to selected interior nodes.

Extend and redraw support changing node density before committing. With terrain analysis on, compare the number of river crossings and maximum ground slope. To apply an extension, redraw or join, press Enter or click **Apply**. Esc cancels the preview. Apply changes before switching tools, leaving the panel or exporting. Autosave keeps the last committed route. Undo and redo with Ctrl+Z and Ctrl+Y.

## Try the terrain profile

Open [the English edition](dist/Shanchuan-Atlas-v4.11.0.en.html) for an instant tour of the Cape Islands. Use Try the Cape Islands network to load the sample roads. Select a visible road or railway in **Routes** and click **Terrain profile**.

- Move over the profile to read distance, elevation and signed terrain grade. Click the chart or an event to zoom to that position. Use **Fit route** to return. Click the same event category twice to clear its filter.
- Select **Steep** and inspect the descent near km 695 on the example road. Change the grade threshold, switch to **Relief** or **Contours** and move a road node. The analysis updates on release. Ctrl+Z restores the route.
- Blue dots indicate intersections with river centrelines. Purple bands mark open water. Ridge candidates drop by at least 200 m on each side within roughly 24 grid cells. Choose **Export map → Route terrain** to export samples as CSV. Map artwork and saved project geometry stay independent of these annotations.

Distances use the calibrated map width. The app samples the displayed curve about twice per grid cell, capped at 24,000 intervals. Ground grade uses a window roughly four cells wide, clipped to continuous land. Narrow features may be missed. These estimates are for fictional mapping only and do not determine engineered grades, bridge lengths or construction feasibility.

## Compare routes over terrain

In **Routes**, choose **S6 South Ridge Road** and click **Terrain routing**. The dashed line shows the saved alignment, and the solid line follows the selected candidate. Toggle **Profile** to inspect the elevation profile.

![Terrain comparison and elevation profile for S6](assets/route-planner.png)

- Choose **Original** for the original, **Close** to follow the sketch, **Gentle** to favor gentler terrain or **Short** to favor shorter travel. Compare distance, maximum ground grade, river crossings and distance over water. Distance and water length are in km. The panel also reports the change in cumulative ascent. Options can coincide. Compare actual figures before choosing.
- Check **Compare after drawing** to compare after drawing a road or railway. A brush stroke generates editable nodes. With point drawing, press Enter to finish. Intermediate clicks start as optional stops. Click a white point to require it, or a gold point to release it. **Clear via points** clears optional stops.
- Green points stay fixed. These include endpoints, shared and repeated nodes, corners, coincident cities or ports and the ends of spans carrying bridges or tunnels. Entire marked spans retain their shape. A visual crossing alone does not create a junction.
- Increase **Range** to widen the search or check **Allow water** to allow new open-water stretches for this comparison. River intersections are counted separately. Structures must be marked manually. Ground grades are map estimates and depend on grid resolution and scale.
- Press Enter to apply or Esc to keep the original. Ctrl+Z restores the original after applying. Finish comparing before exporting via **Export map**. Project JSON stores the accepted alignment. No temporary alternatives or point colors are serialized. Split long lines if the search or node budget is exceeded.

## Generate a road network

Open **Routes → Build network**. On the initial map use **Routes → Try the Cape Islands network** first, then select **Sample towns → Generate proposals**. The seven towns need four new roads. Deselect the link between Lakeside and Stonebridge to see how the connected groups change.

![Four proposed roads and the existing roads they reuse](assets/route-growth.png)

**Choose sites.** Click 2–8 locations on the map or search cities, capitals and ports by name or alias. Click again or use × to remove a site. Drag to pan. Temporary sites become road geometry only. They do not create permanent labels.

**Reuse roads.** Each site can compare up to three nearby connections to a visible road. Bridge and tunnel interiors are excluded. Crossing lines still need shared junctions. Turn off reuse to plan a separate network. If the closest access point is unsuitable, try hiding that road or adding a site at a better junction.

**Review the proposal.** Green follows old roads. Orange shows new links. Red marks the active proposal and gray dashes indicate excluded links. Shared sections count once. Select a row or a link and click Locate to zoom. Compare gentle and short paths when they differ. Double-click to add a point, drag a white handle to adjust a curve, or use Revert to reset that option. Road classification controls the applied style.

**Apply and export.** Apply selected commits checked links and the required junctions in one undo step. Use Ctrl+Z to undo, Ctrl+Y to redo, or Esc to discard the preview. Inspect intersections in Inspect network and check distances in Find a route. Save project JSON or export SVG and PNG maps from Export map.

**Limits.** The terrain search considers distance, grade, elevation changes, river crossings and open water within bounded corridors. It can miss detours and does not guarantee a global optimum. New roads avoid raster water by default. Rivers are counted separately. Mark bridges manually and consider intermediate sites if groups remain disconnected.

### Access points and alternate links

Open Compare junctions to choose a connection by road, direction and straight-line distance. The dashed preview indicates the chosen access. Automatic mode weighs terrain and construction costs.

Backup links adds up to one or two extra links. The existing trip must be at least 1.08 times as long as the proposed link. The planner filters out substantial overlap with other roads and may return fewer links. Select a purple link to compare travel distances. Unchecking a primary connection can make an alternate route the only connection.

### Ring roads

![A ring road with three fixed junctions](assets/route-loop.png)

In Build network choose Ring road. Pick a centre and enter a target radius in kilometres. The minimum radius spans four grid cells. The maximum depends on distance to the map edge. The planner uses sampled road intersections and terrain waypoints to create a closed curve. Existing road connections are optional. Teal junctions are fixed. Drag white handles to adjust the alignment without crossing the ring or its centre.

Up to 16 spaced junctions are retained. Inspect other crossings after applying. A ring can be independent of other roads. A radial link to the centre is not created automatically. Check bridges manually if water crossings are enabled. Undo the whole operation with Ctrl+Z.

## Check network connectivity

Open **Routes → Inspect network**. In the untouched Cape Islands sample, click **Practice branch** to add T8. This is an undoable edit to the sample. Imported projects receive no extra lines.

![Checking the T8 crossing and missing connection](assets/route-network.png)

- Select visible roads, railways or both. Each mode forms separate connected components. Hidden routes and sea routes are excluded. The endpoint search radius is 1, 4, 8 or 16 map cells, independent of zoom.
- Choose **Gaps** to inspect the nearest missing link at an open endpoint. **Crossings** identifies a crossing without a shared node. **Open ends** lists other open ends, including legitimate termini. **Junctions** identifies shared nodes. **Grade separation** and **Road–rail** remain separate. **Isolated networks** highlights one connected component and reports its length.
- Select a map marker or list entry. Use **Locate** to zoom in. Select **Preview link** to inspect the proposed extension or junction. Check the distance, possible water crossing and whether the two lines already belong to one component. A crossing at a marked bridge or tunnel is protected. Explicit shared nodes at structure boundaries can connect consecutive parts of a split route.
- Click **Connect** or press Enter to commit. Esc dismisses the preview. Ctrl+Z and Ctrl+Y undo and redo. Route identities, styles and structures remain separate. The network is checked again after each edit. Save the project as JSON from **Export map**. Diagnostic markers are temporary.
- Checks compare different routes along sampled curves. Inspect tangencies, overlapping runs, tiny gaps and self-crossings manually. Up to 1,600 markers are drawn at once. The complete result list supports paging.
- With T8 at the default radius, connect its open end to G12 to reduce three components to two. Then create a junction with S6. The marked G12 bridge stays separate.

## Find the shortest path on existing routes

Open **Routes → Find a route**. In the initial sample, **Try sample trip** displays a trip from G12 to S6. It follows roughly 2,889 km of road. The straight-line distance between the two places is about 1,557.5 km.

![Routing over parts of G12 and S6](assets/route-path.png)

- Choose roads or railways. Click the map twice or search existing cities, capitals and ports by name or alias under **Pick a city or port**. Select A or B to replace a stop. The swap button reverses the query.
- Each stop connects to the nearest visible line of the selected mode. Check the offset, especially when the network is far away. The dropdown under each stop lets you pick another route. Dashed offsets are shown separately and excluded from the network distance.
- Blue curves and arrows show the actual spans and direction of travel. Click a leg to zoom in. Use **Fit trip** to fit the whole path. Forward and reverse refer to the drawing direction. Distances follow sampled curves at the map scale. Rounding can affect displayed totals.
- The graph treats each mode separately and allows both directions. Turns require shared nodes. An unconnected crossing or an interior bridge or tunnel node does not allow transfers. The search does not model travel time, traffic or one-way restrictions.
- For disconnected components, the app checks for potential crossings and gaps up to four map cells wide. Use **Locate and review** to inspect the first suggestion. Confirm a connection only if intended. **Back to directions and recalculate** restores the stops and runs the query again. Confirmed changes can be undone.
- While a nonzero trip is open, choose **Export map** and search for **Find a route** to export the transparent SVG or the CSV itinerary. The CSV lists route names, codes, segment and cumulative distances, map coordinates, stop names and access offsets. Projects store confirmed edits. Queries are temporary.

---

> **Part 5: Place Names & Styles** — Place bilingual map labels, adjust typography presets, and import/export place tables.

## Place names and styles

In **Places**, select a category, enter a name and choose **Place on map** to place it. Click **Save place** to return to the index. Drag text to pin it. Click **Avoid overlaps** to resume automatic placement. Point symbols include capitals, settlements, ports, ruins and airports. Save reusable styles in **My style presets**. Local font names are saved with fallback fonts. Font files are not embedded.

Use **Place table** to import CSV or JSON and **Export map** to export either format. Use a UTF-8 CSV with at least three columns named `name`, `x`, and `y`. Coordinates are pixels from the top left, increasing right and down. Export a sample for additional columns. Source width and height (w, h) allow rescaling. Imports append entries in a single undoable step. Each project supports up to 1,500 names, 32 style presets and 512 districts.

---

> **Part 6: Projects, Exports & Older Maps** — Save JSON projects, export print-ready high-resolution PNGs and layered SVGs, and upgrade legacy maps.

## Save a project or export artwork

All file downloads are in **Export map** at the top right. Search by name, filter by PNG, SVG, CSV or JSON and use the arrow keys to move through available items. Press Esc to close. Disabled entries explain what data they need.

- Choose a completed road or railway under **Route terrain** to export a terrain CSV from any panel. For manual elevation profiles, mark two points in Survey. Compute drainage basins before exporting their map or table.
- **Drawn constraints** lists painted constraint layers. You can save a layer or a project before regenerating the map. Constraints and district colors keep the native grid size.
- Open **Legends and scale** to choose legends and the default scale for high-resolution vector rendering. Search for F32 to find the floating-point elevation package in JSON format.

| Goal | Control |
| --- | --- |
| Resume editing or move to another computer | **Export map → Save project** downloads a project JSON file. Clearing site data can remove browser history and local saves. |
| Share the complete map | **Export map → Current view** exports a PNG with the visible layers across the full map, regardless of pan and zoom. |
| Edit vector layers | Export the full elevation map, biomes, contours or rivers as SVG. Transparent isotherm and graticule SVGs are also available in the export menu. |
| Keep elevation values in meters | Choose **Elevation grid**. |

### High-resolution PNG

Open **Export map → PNG PNG resolution**. Choose 1×, 2×, 4×, 8× or a custom long edge. Hover over a PNG option to check the final dimensions, including any legend.

- For print, try 4× first. A custom long edge can be 64–16,384 pixels. The app scales down proportionally if the image would exceed 134,217,728 pixels. Enlarged and custom PNGs include 300 ppi metadata. You can cancel during rendering.
- Lines and text are redrawn at the target size. Terrain and climate data retain their original grid resolution. Separate land masks and grayscale heightmaps preserve their pixel values.
- The isotherm, biome, drainage basin and climate comparison panels share the export resolution. At 1×, **HD vector render** uses the scale set in **Legends and scale**.

## Restore an older map

| Input | What you can recover |
| --- | --- |
| Project JSON | Saved parameters and available snapshots. Early projects with only a base map and settings are generated again. |
| Floating-point elevation JSON | Elevations in meters. The app rebuilds drainage, climate and biomes. |
| Colored terrain PNG | An estimate of land, sea and terrain. A flat image cannot recover the original settings or river nodes. |

In **Project → Recalculate**, select **All derived layers** to rebuild derived layers while preserving elevations, coastlines, hand-drawn rivers, locked areas and manual labels. You can also rebuild rainfall, temperature, ocean depth or shaded relief individually. Back up your project before regenerating rivers or the entire map.

Under **Style → Ocean bands**, choose a single color or five or seven depth bands. Only water connected to a map edge receives ocean depth bands. Inland lakes keep a single color. Depth, rainfall and current strength are simulated estimates for mapmaking.

---

> **Part 7: Build & Development** — Build both offline HTML editions from source, run Playwright tests, and package source archives.

## Testing and packaging

After building and installing test dependencies, run `node tests/helpers/verify-legacy.mjs "old-map.json"` to open a project with a generated snapshot. You can pass more paths. The script uses an offline browser to save and reopen each project in memory, leaving inputs intact. For maps with regions, `peak` reports the largest temporary preview pixel buffer in bytes. The three drawing times in `ms` depend on the machine.

With Node.js 24 or later, run the following from the repository root to build the [standalone HTML app](dist/Shanchuan-Atlas-v4.11.0.en.html) offline.

```sh
node build.mjs
```

The browser tests require Google Chrome and Playwright. Install the development dependencies, then run the test suite.

```sh
npm install
node test-all.mjs
```

Run `node assets/create-sample.mjs` to regenerate the fictional coastline. With Python 3, run `python pack.py` to build the source archive. The script rebuilds the app in a temporary directory and checks that each rebuilt HTML file matches its packaged counterpart byte for byte.

The source package also includes a [Chinese offline manual](README.html). Open it in a browser after unpacking the archive.
