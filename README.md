# 山川图志 · Shanchuan Atlas

**简体中文** · [English](README.en.md)

**从一张海陆轮廓图出发，在浏览器离线构建完整的虚构世界。**  
《山川图志》不仅能忠实沿用你手绘的海岸线生成山脉、河网、季风、洋流与生态分区，还内置了国家与省州矢量政区、双语地名排版以及能沿地形避让陡坡的交通路网规划——全部引擎与中文界面打包在**单个约 1.4 MB 的离线 HTML 文件**里，无需安装依赖、无需启动服务器、不上传你的任何草图，用桌面版 Chrome 或 Edge 双击即可开始制图。

**[下载中文版 v4.11.0](https://github.com/Faust-lingchen/Shanchuan-Atlas/releases/download/v4.11.0/Shanchuan-Atlas-v4.11.0.html)** · [English Edition](https://github.com/Faust-lingchen/Shanchuan-Atlas/releases/download/v4.11.0/Shanchuan-Atlas-v4.11.0.en.html) · [演示视频](https://github.com/Faust-lingchen/Shanchuan-Atlas/releases/download/v4.11.0/Shanchuan-Atlas-v4.11.0-Demo.mp4) · [详细操作指南](GUIDE.md) · [正式版与源码](https://github.com/Faust-lingchen/Shanchuan-Atlas/releases/tag/v4.11.0) · [更新日志](CHANGELOG.md)

![山川图志主工作台：海岬群岛的地形分层设色、海洋水深与等高线注记](assets/preview.png)

---

## 核心功能一览

### 1. 地形构造与米制高程雕刻
- **忠实还原你的海岸线**：支持拖入黑白轮廓图、透明背景图、蓝色水域图、灰度高度图或工程 JSON；自带吸管取色与细水道清理，并支持单独导入和导出 `Float32` 浮点高程包。
- **用画笔和预设指挥地质演化**：生成前可在陆地上绘制**挤压带、裂谷带、山脊、高原、低地、锁定河道、增湿与减湿区**；「地形」面板内置 6 种地貌预设与悬停参数说明，并支持同一底图下的**双预设并排拉帘对比**。
- **后期非破坏式精修**：基于按米存储的高程栅格提供 9 种地形画笔（抬升、降低、定高、平滑、粗糙、取高、山脊、河谷、侵蚀），配合**锁区斜纹保护**与局部高程重生成；在「水系」面板可直接拖拽河道节点、增删支流、命名河流并调节河宽与三角洲分汊。

### 2. 经纬网、风向洋流与气候生态
- **真地理坐标与季节等温线**：支持自定义北、南、西、东四界经纬度（含跨 180° 经线与全球范围预设），查看年平均、一月、七月等温线图（突出 0 °C 线，密集处自动拉引线避让）。
- **近地风与表层洋流模拟**：在独立求解网格上计算行星风带、季风与地形偏转，以及受海盆西边界强化驱动的暖流、寒流与过渡流，支持动态流线预览和指针悬停读数。
- **环流气候联动与连续生态**：开启联动后沿风场逆向追踪水汽与热量输送，直观对照迎风坡多雨、背风坡雨影及沿岸暖寒流对降水和气温的影响；生态支持自然渐变混色、分区纯色与全图碎斑边界整理。

### 3. 国家与省州矢量政区
- **两级分层政区图**：支持国家与省州两级划分，提供世界、综合、国内、白底四种图式，以及细双点划线、单点划线、短虚线、细实线等共享国界线型，遇海岸与湖岸自动截断。
- **高效画布编辑与沿河划界**：集成多边形、画笔、套索、局部推界、自动分省、领土锁定、多选批量转移，以及**沿河填色油漆桶**（含悬停条纹预览、边界缺口自动定位与临时虚拟试封）。
- **弧形国名排版与旧图导回**：同一政区可在不同图式下独立保存位置、弧度、字号与锁定状态；支持统计各国面积、平均海拔、气温、森林覆盖与陆地邻接表（可导出 CSV），并能将外部重绘或改色的政区图完整导回原工程。

### 4. 交通网络与地形辅助选线
- **五档公路、铁路与航线**：覆盖高速公路至乡村公路、普通铁路、高速铁路、海上航线与轮渡；支持画笔自由拖画、双层描边、自定义编号与号牌、续画、区间重绘及桥梁/隧道标注。
- **地形辅助选线（贴线 / 缓坡 / 短程）**：沿既有道路在后台搜索走廊内的最优路线，同步对照里程、最大坡度、累计爬升变化、跨河次数、跨水里程与沿线高程剖面。
- **城际路网、环线与最短路径**：点选 2 至 8 座城市即可按地形批量生成城际连接与备用通道，或生成闭合城市环线；支持路网连通性检查及跨公路/铁路的最短路查询。

### 5. 地名库、流域测绘与 34 项统一导出
- **10 类双语地名与图层合成**：支持城市、港口、山峰、河湖、海峡等曲线文字排布与自动避让，并在同一面板管理叠加图层、混合模式与上下排序。
- **沿线剖面与流域分水岭**：校准图幅宽度后可拉取任意折线的高程剖面（导出 SVG/CSV），或一键划分全图汇水区与分水岭。
- **34 项统一导出菜单**：右上角「导出地图」集中提供搜索与格式筛选，涵盖**最高 16,384 px / 300 ppi 印刷级超清 PNG**、可二次编辑的分层矢量 SVG（分层设色、政区、交通、生态、地名、等高线、等温线等）、Float32 高程包以及跨中英文版本完全互通的 JSON 工程文件。

---

## v4.11.0 正式版主要更新：政区导入与省州继承

如果你在外部绘图软件里重画了国界、微调了海岸，或者给国家换了新配色，现在不用推倒重来——先把原工程保存为 JSON，再通过「政区 → 彩色政区图」把新图导回原工程，即可沿用原有的国名、省州划分与边界设置。程序内的[政区导入向导](GUIDE.md#政区导入向导)会自动跳过无需处理的步骤，带你依次核对：

- **自动配准海岸与空白补齐**：支持 1–24 对控制点校正或后台自动匹配海岸轮廓，识别白底/不透明海洋，并将新海岸线边的一圈空白陆地按设定范围（4–64 格或全连通）自动补齐归属（详见 [导入时自动补齐空白](GUIDE.md#导入时自动补齐空白)）。
- **同色地块拆分**：当外部图片用同一种颜色表示多个不接壤国家时，可在「地块」步骤一键按原归属拆分，或将本土与离岛合并、飞地重新划归所属国家。
- **国家对应表与国界差异核查**：国家改了配色也不用重新建国，在两张同步缩放的矢量图上点选即可建立对应（支持按领土重合率自动匹配）；确认替换前可逐处查看国界变动、新增着色与空白区，决定保留原归属还是采用新边界。
- **省州继承与新增领土分配**：仍属于原国家的省州地块默认原样继承；国家扩张得到的新领土可选择保持国家直辖，或一键按最短陆地距离就近划入相邻省州。替换后支持按 `Ctrl+Z` 整次撤销。

<table>
  <tr>
    <td width="50%" align="center">
      <a href="assets/district-layers.png"><img src="assets/district-layers.png" alt="同一张地图中的国家与省州分层设色及弧形国名"></a>
      <br><strong>国家与省州分层设色</strong>
    </td>
    <td width="50%" align="center">
      <a href="assets/split-areas.png"><img src="assets/split-areas.png" alt="导入预览中选中青屿公国的本土与离岛进行同色地块拆分"></a>
      <br><strong>同色地块拆分与离岛归并</strong>
    </td>
  </tr>
</table>

<details>
<summary>想直接动手试试导入向导？点此查看仓库内置的 4 组练习图</summary>

在内置「海岬群岛」地图上点击「政区 → 体验多省政区图」，然后切回「绘制」并导入下列任意练习图即可体验完整流程：

| 练习图 | 体验重点 |
| --- | --- |
| [白色海洋的地图](assets/registration-white.png) | 在「底图」确认没有国家使用白色后再设为空白，并测试位置偏移时的「自动匹配海岸」。 |
| [两国共用黄色](assets/split-example.png) | 西岬联盟与青屿公国共用黄色；在「地块」选择「按原归属拆分」后，可从 5 组色块还原出 6 国并完整保留 20 个省州。 |
| [国家交换颜色](assets/country-match-example.png) | 西岬联盟与云脊王国互换颜色、海岬联邦改为紫色；在「国界」打开国家对应表采用高重合建议即可无损恢复原名与省州。 |
| [边界变化图](assets/border-example.png) | 在差异核查中逐处查看 7 处领土变动（共 5,801 格），并在「确认」步查看 12 个保持不变与 8 个边界微调的省州。 |

</details>

---

## 快速上手

从 [Releases 页面](https://github.com/Faust-lingchen/Shanchuan-Atlas/releases/tag/v4.11.0) 下载任意版本（或克隆仓库后直接打开 `dist/` 内的 HTML 文件），使用桌面版 **Chrome** 或 **Edge** 打开即可离线运行。文件名以 `.en.html` 结尾为英文版，另一个为中文版，首次打开会自动生成内置示例「海岬群岛」。

1. **载入底图或工程**：在左侧「底图」拖入 PNG / JPG / WebP 轮廓图，切换到顶部「海陆」检查识别结果（白色为陆地）；也可以直接拖入以前保存的工程 JSON。
2. **生成自然地形与气候**：在「底图」和「地形」设置种子、网格精度与经纬度范围，点击「生成地形与河流」。之后可在「图式」切换陆地与 5/7 级海洋配色，在「气候」开启近地风、洋流与季节等温线。
3. **精修与测绘**：在「精修」调整局部海拔或画锁区，在「水系」拖拽河道节点或添加支流，在「测绘」查看高程剖面与流域分水岭。
4. **绘制政区、交通与地名**：在「政区」点击「＋ 建国」绘制疆界或按 `R` 拖动共享边界，在「交通」用画笔铺设公路、铁路和航线并做地形选线，在「地名」添加城市、山川与水域标注。
5. **保存与出图**：点击右上角「导出地图 → 保存工程」下载 JSON 以便下次继续编辑；分享成图可导出「当前视图 PNG」「高清 PNG」或分层「SVG」（详见 [保存工程与导出图层](GUIDE.md#保存工程与导出图层)）。

> 提示：在离线 HTML 路径后追加 `#districts` 或 `#transport`（例如 [中文政区示例](dist/Shanchuan-Atlas-v4.11.0.html#districts) / [英文政区示例](dist/Shanchuan-Atlas-v4.11.0.en.html#districts)），可直接载入对应的政区或交通示例工程。中英文离线版共用同一套 JSON 工程格式，可随时互通打开。

---

## 地图效果示例

以下示例均基于同一张「海岬群岛」[黑白海陆轮廓](assets/sample.png) 生成，点击任意图片可查看原图：

### 自然地貌、水系、气候与生态

<table>
  <tr>
    <td width="50%" align="center">
      <a href="assets/gallery/relief.webp"><img src="assets/gallery/relief.webp" alt="地形晕渲图，西南山地的河流沿山谷汇入北部平原"></a>
      <br><strong>地形晕渲与河网</strong>
    </td>
    <td width="50%" align="center">
      <a href="assets/gallery/bathymetry.webp"><img src="assets/gallery/bathymetry.webp" alt="分层设色图，以深海靛配色展示近岸浅水到外海的七级相对水深"></a>
      <br><strong>分层设色与七级水深</strong>
    </td>
  </tr>
  <tr>
    <td align="center">
      <a href="assets/gallery/rainfall.webp"><img src="assets/gallery/rainfall.webp" alt="相对降水指数分布，沙黄色较干，蓝紫色较湿"></a>
      <br><strong>相对降水指数</strong>
    </td>
    <td align="center">
      <a href="assets/gallery/ecology.webp"><img src="assets/gallery/ecology.webp" alt="生态分布图，展示草原、森林、湿地和高山生境"></a>
      <br><strong>生态分区</strong>
    </td>
  </tr>
  <tr>
    <td align="center">
      <a href="assets/gallery/basins.webp"><img src="assets/gallery/basins.webp" alt="流域分区图，不同颜色表示汇水区，深色边界表示分水岭"></a>
      <br><strong>流域与分水岭</strong>
    </td>
    <td align="center">
      <a href="assets/gallery/contours.webp"><img src="assets/gallery/contours.webp" alt="白底等高线图，等高距 250 米，标出主要山峰与河道"></a>
      <br><strong>白底等高线</strong>
    </td>
  </tr>
</table>

### 一月与七月等温线对照（北纬 22° 为中心 · 5 °C 间隔）

<table>
  <tr>
    <td width="50%" align="center">
      <a href="assets/gallery/isotherms-january.png"><img src="assets/gallery/isotherms-january.png" alt="海岬群岛一月等温线，北部平原出现大范围负温"></a>
      <br><strong>一月等温线（0 °C 线横穿北部平原）</strong>
    </td>
    <td width="50%" align="center">
      <a href="assets/gallery/isotherms-july.png"><img src="assets/gallery/isotherms-july.png" alt="海岬群岛七月等温线，零度线收缩至高山"></a>
      <br><strong>七月等温线（负温区退缩至高山峰顶）</strong>
    </td>
  </tr>
</table>

### 近地风与表层洋流（白色风向 · 橙色暖流 · 蓝色寒流 · 青色过渡流）

[![海岬群岛年平均近地风向与表层洋流](assets/gallery/circulation.webp)](assets/gallery/circulation.webp)

### 交通网络、地形选线与高程剖面

<table>
  <tr>
    <td width="50%" align="center">
      <a href="assets/route-planner.png"><img src="assets/route-planner.png" alt="南岭公路的地形选线与沿线剖面"></a>
      <br><strong>地形辅助选线（贴线 / 缓坡 / 短程三方案比选）</strong>
    </td>
    <td width="50%" align="center">
      <a href="assets/transport.svg"><img src="assets/transport.png" alt="海岬群岛的曲线公路、铁路与航线"></a>
      <br><strong>矢量政区上的曲线公路、铁路与航线（点击看 SVG）</strong>
    </td>
  </tr>
</table>

在「测绘 → 沿线测量」中对比同一对营地的两套走线（图幅宽度 6,000 公里）：直穿山地约 808 km 需翻越两座 5,000 m 以上雪山；向东绕行虽多走 278 km，最高点却从 5,210 m 降至 2,773 m：

[![两条路线的地图和高程剖面对照](assets/gallery/routes.webp)](assets/gallery/routes.webp)

---

## 从源码构建

需要 **Node.js 24** 或更高版本，在仓库根目录执行以下命令即可离线构建中英文单文件 HTML（输出至 `dist/`）：

```sh
node build.mjs
```

如需运行 Playwright 浏览器回归测试或打包校验源码包，请参阅 [操作指南 · 测试与打包](GUIDE.md#测试与打包)。

---

## 贡献者与开源致谢

- **[Faust-lingchen](https://github.com/Faust-lingchen)** · 项目发起与维护，负责功能设计、地图效果评估与版本发布。
- **OpenAI Codex**（AI 编程助手）· 协助实现功能模块、编写回归测试、整理文档与制作示例图。

本项目基于 [Azgaar’s Fantasy Map Generator](https://github.com/Azgaar/Fantasy-Map-Generator) 部分核心模块构建，采用独立的工程 JSON 格式（不兼容上游 `.map` 文件）：

- [FMG 模块及其修改](vendor/FMG) 取自 [65c74ff](https://github.com/Azgaar/Fantasy-Map-Generator/tree/65c74ff299b54c144b6aa0b4d66ac37285fd8abc)，保留 [MIT 许可](vendor/FMG/LICENSE)。
- [Delaunator 4.0.1](vendor/delaunator) 保留 [ISC 许可](vendor/delaunator/LICENSE)。
