# 山川图志 · Shanchuan Atlas

**简体中文** · [English](README.en.md)

**从一张海陆轮廓图出发，在浏览器离线构建完整的虚构世界。**  
《山川图志》能忠实沿用你手绘的海岸线生成山脉、河网、季风、洋流与生态分区，并在同一张地图上继续绘制国家与省州、测算人口分布与城市选址、规划全国公路铁路与港口航线——全部引擎与界面打包在**单个约 1.8 MB 的离线 HTML 文件**里，无需安装依赖、无需启动服务器、不上传你的任何草图，用桌面版 Chrome 或 Edge 双击即可开始制图。

**[打开中文版 v4.12.0](dist/Shanchuan-Atlas-v4.12.0.html)** · [English Edition](dist/Shanchuan-Atlas-v4.12.0.en.html) · [GitHub Releases](https://github.com/Faust-lingchen/Shanchuan-Atlas/releases/tag/v4.12.0) · [操作指南](GUIDE.md) · [本版更新说明](Shanchuan-Atlas-v4.12.0-Release.html) · [更新日志](CHANGELOG.md)

![山川图志主工作台：海岬群岛的地形分层设色、海洋水深与等高线注记](assets/preview.png)

---

## 核心功能一览

### 1. 地形生成与米制高程雕刻
- **忠实还原你的海岸线**：支持拖入黑白轮廓图、透明背景图、蓝色水域图、灰度高度图或工程 JSON；自带吸管取色与细水道清理，并支持单独导入和导出 `Float32` 浮点高程包。
- **用画笔和预设指挥地质演化**：生成前可在陆地上绘制**挤压带、裂谷带、山脊、高原、低地、锁定河道、增湿与减湿区**；「地形」面板内置 6 种地貌预设、悬停参数说明与同底图下的**双预设并排拉帘对比**。
- **后期非破坏式精修**：基于按米存储的高程栅格提供 9 种地形画笔（抬升、降低、定高、平滑、粗糙、取高、山脊、河谷、侵蚀），配合**锁区斜纹保护**与局部高程重生成；在「水系」面板可直接拖拽河道节点、增删支流、命名河流并调节河宽与三角洲分汊。

### 2. 经纬网、风向洋流与气候生态
- **跨网格一致的降水与季风**：按地图实际距离计算水汽输送与山地抬升（2 万 / 5 万 / 10 万网格下内陆降水保持一致），并支持「环流气候联动」对照迎风坡多雨、背风坡雨影与沿岸暖寒流的影响。
- **真地理坐标与季节等温线**：支持自定义北、南、西、东四界经纬度（含跨 180° 经线与全球范围预设），查看年平均、一月、七月等温线图（突出 0 °C 线，密集处自动拉引线避让）。
- **近地风、表层洋流与连续生态**：计算行星风带与受海盆西边界强化驱动的暖/寒/过渡流；生态支持自然渐变混色、分区纯色与全图碎斑边界整理。

### 3. 国家与省州矢量政区
- **两级分层政区图**：支持国家与省州两级划分，提供世界、综合、国内、白底四种图式，以及双点划线、单点划线、短虚线、细实线等共享国界线型，遇海岸与湖岸自动截断。
- **沿河划界与旧图导回**：集成多边形、画笔、套索、局部推界、自动分省、领土锁定、多选转移与**沿河填色油漆桶**（含缺口定位与虚拟试封）；外部重绘或改色的政区图可通过[政区导入向导](GUIDE.md#政区导入向导)配准海岸、拆分同色地块并保留原有国名与省州。

### 4. 人口分布与聚落选址
- **全图与逐国人口密度**：输入总人口，结合地势、气候、生态、水系与城市标注绘制人口密度图，支持综合地理、沿河聚居、沿海聚居、城市集中 4 种预设与逐国城市化率设定。
- **适宜度热力图与城市选址**：点击地图即可查看地形、水资源、交通、海岸与气候生态综合评分，支持按国家或全图批量选址城镇（自动避让河岸与海岸线），并导出按省州和城市汇总的城乡人口 CSV。

### 5. 全国路网、港口航线与陆海换乘
- **全国公路与铁路规划**：支持按国家选取最多 128 座城镇，分级规划干线、区域联络与地方支线，支持**干线优先、公路补环、跨国联络、公铁并行自动错开**及按地形/水面**自动标注桥梁和隧道**。
- **独立港口、智能航线与综合换乘**：支持推荐并评分候选港址、自动为沿海城市建港并接入境内公路/铁路；手绘航线支持智能靠岸与自动绕陆，且支持跨公路、铁路、港口与航线的**陆海综合换乘寻路**。
- **地形辅助选线**：一键对比「贴线」「缓坡」「短程」三套走线方案，实时查看里程、最大坡度、累计爬升、跨河次数与沿线高程剖面。

### 6. 地名显示、性能加速与统一导出
- **地名与地标分工清晰**：「人口 → 聚落」管理城市与人口，「地名」管理自然地名与地标、独立港口、机场和遗址，并在密集区自动避让号牌与标注；右上角「显示」面板集中协调图层显隐与风格。
- **大图预览加速 & 34+ 项导出**：密集等高线与大路网支持后台分块缓存加速缩放；「导出地图」集中提供搜索筛选，涵盖**最高 16,384 px / 300 ppi 印刷级 PNG**、分层矢量 SVG、`Float32` 高程包、各类统计 CSV 与中英文互通 JSON 工程。

---

## v4.12.0 正式版主要更新

- **人口分布与聚落选址**：新增「人口」工作区与热力图选址，支持逐国设定人口与城市化率、城市临水避让与密集区自动避让（详见 [人口分布与统计](GUIDE.md#人口分布与统计)）。
- **全国路网与铁路体系**：新增全国分级公路/铁路规划（最多 128 城）、跨国联络、公铁并行错开与自动桥隧，可直接在[海岬联邦示例](dist/Shanchuan-Atlas-v4.12.0.html#national)或[七城干线示例](dist/Shanchuan-Atlas-v4.12.0.html#trunk)体验。
- **自动建港与陆海综合换乘**：支持为沿海城市自动选址建港并接驳公路/铁路，手绘航线自动绕陆，支持公路—铁路—航线联合寻路。
- **降水模型重构与大图预览加速**：按地图实际距离计算水汽输送与地形抬升，修复高网格精度下大陆腹地普遍偏干的问题，并新增未采样海岛估算标注；密集分层设色图改用后台渲染缓存加速缩放平移（详见 [降水与季风](GUIDE.md#降水与季风) 与 [更新日志](CHANGELOG.md)）。

<table>
  <tr>
    <td width="50%" align="center">
      <a href="assets/route-rail.png"><img src="assets/route-rail.png" alt="海岬群岛的铁路与公路并行错开及站序预览"></a>
      <br><strong>铁路网规划与公铁并行错开</strong>
    </td>
    <td width="50%" align="center">
      <a href="assets/district-layers.png"><img src="assets/district-layers.png" alt="同一张地图中的国家与省州分层设色及弧形国名"></a>
      <br><strong>国家与省州分层设色</strong>
    </td>
  </tr>
</table>

> **旧工程升级提示**：先在旧版「导出地图 → 保存工程」下载 JSON，再于新版「底图」打开。带快照的工程会保留原降水数据；如需启用新版降水算法，点击「气候 → 重算降水」（保留现有地形、河道、气温与路网；若开启了环流联动，生态会同步刷新）。

---

## 快速上手

打开 `dist/` 内的离线 HTML 文件（或从 [GitHub Releases](https://github.com/Faust-lingchen/Shanchuan-Atlas/releases/tag/v4.12.0) 下载），使用桌面版 **Chrome** 或 **Edge** 双击即可离线运行。文件名以 `.en.html` 结尾为英文版，另一个为中文版，首次打开自动载入内置示例「海岬群岛」。

1. **载入底图或工程**：在左侧「底图」拖入 PNG / JPG / WebP 轮廓图，切到顶部「海陆」核对白色陆地轮廓；也可以直接拖入旧版 JSON 工程。
2. **生成地形与气候**：在「底图」和「地形」设置种子、精度与经纬度范围，点击「生成地形与河流」。之后可在「图式」切换陆地与 5/7 级海洋配色，在「气候」查看风向、洋流与等温线。
3. **精修与测绘**：在「精修」雕琢海拔或画锁区，在「水系」拖拽河道节点或添加支流，在「测绘」拉取沿线高程剖面与流域分水岭。
4. **建国、选址与铺设路网**：在「政区」绘制国界与省界，在「人口」测算人口密度并选址城市，在「交通」规划公路、铁路、港口与航线，在「地名」添加山川地标。
5. **保存与出图**：点右上角「导出地图 → 保存工程」下载 JSON 以便下次继续编辑；分享成图可导出「当前视图 PNG」「高清 PNG」或分层「SVG」（详见 [保存工程与导出图层](GUIDE.md#保存工程与导出图层)）。

**内置快捷示例入口**（追加到离线 HTML 路径后即可直接体验）：
[人口分布 (`#population`)](dist/Shanchuan-Atlas-v4.12.0.html#population) · [全国路网 (`#national`)](dist/Shanchuan-Atlas-v4.12.0.html#national) · [七城干线 (`#trunk`)](dist/Shanchuan-Atlas-v4.12.0.html#trunk) · [区域铁路 (`#rail`)](dist/Shanchuan-Atlas-v4.12.0.html#rail) · [多省政区 (`#districts`)](dist/Shanchuan-Atlas-v4.12.0.html#districts) · [综合交通 (`#transport`)](dist/Shanchuan-Atlas-v4.12.0.html#transport)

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

如需运行 Playwright 浏览器回归测试、执行降水跨网格基准测试（`node tests/helpers/rainfall-benchmark.mjs`）或打包校验源码包，请参阅 [操作指南 · 测试与打包](GUIDE.md#测试与打包)。

---

## 贡献者与开源致谢

- **[Faust-lingchen](https://github.com/Faust-lingchen)** · 项目发起与维护，负责功能设计、地图效果评估与版本发布。
- **OpenAI Codex**（AI 编程助手）· 协助实现功能模块、编写回归测试、整理文档与制作示例图。

本项目基于 [Azgaar’s Fantasy Map Generator](https://github.com/Azgaar/Fantasy-Map-Generator) 部分核心模块构建，采用独立的工程 JSON 格式（不兼容上游 `.map` 文件）：

- [FMG 模块及其修改](vendor/FMG) 取自 [65c74ff](https://github.com/Azgaar/Fantasy-Map-Generator/tree/65c74ff299b54c144b6aa0b4d66ac37285fd8abc)，保留 [MIT 许可](vendor/FMG/LICENSE)。
- [Delaunator 4.0.1](vendor/delaunator) 保留 [ISC 许可](vendor/delaunator/LICENSE)。
