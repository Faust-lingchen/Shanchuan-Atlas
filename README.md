# 山川图志 · Shanchuan Atlas

**简体中文** · [English](README.en.md)

用一张海陆轮廓图绘制虚构世界。山川图志能生成山脉、河网、降水和生态分区。你可以沿河谷修改河道，对照一月和七月的等温线，或画两条路线，看看哪条更容易翻过山脊。

[下载中文版](https://github.com/Faust-lingchen/Shanchuan-Atlas/releases/download/v4.11.0/Shanchuan-Atlas-v4.11.0.html) · [English](https://github.com/Faust-lingchen/Shanchuan-Atlas/releases/download/v4.11.0/Shanchuan-Atlas-v4.11.0.en.html) · [操作指南](GUIDE.md) · [演示视频](https://github.com/Faust-lingchen/Shanchuan-Atlas/releases/download/v4.11.0/Shanchuan-Atlas-v4.11.0-Demo.mp4) · [正式版与源码](https://github.com/Faust-lingchen/Shanchuan-Atlas/releases/tag/v4.11.0) · [更新日志](CHANGELOG.md)

## 4.11.0 政区导入与省州继承

如果你重画了国界，或给国家换了颜色，可以把新图导回原工程，沿用原有国名和省州。先保存工程 JSON，再从「政区 → 绘制」导入彩色政区图。[导入向导](GUIDE.md#政区导入向导)会直接打开需要核对的步骤。

用「政区 → 体验多省政区图」载入海岬群岛，切回「绘制」，再任选一张练习图试试。

| 导入的图片 | 可以怎么处理 |
| --- | --- |
| [白色海洋的地图](assets/registration-white.png) | 在「底图」中确认白色没有被国家使用，再设为空白。旧图位置不准时可自动匹配海岸。 |
| [两国共用黄色](assets/split-example.png) | 在「地块」中按原归属拆分。5 个色块组还原为 6 国，20 个省州的边界都能保留。 |
| [国家交换颜色](assets/country-match-example.png) | 在「国界」中打开国家对应表，采用高重合建议，核对新旧国名。 |
| [边界变化](assets/border-example.png) | 逐处检查 7 处变化。进入「确认」查看 12 个原样保留和 8 个边界调整的省州。 |

![选中青屿公国的本土与离岛](assets/split-areas.png)

「应用到预览」只更新草稿。检查结果后点击「替换政区」，可按 Ctrl+Z 整次撤销。相连且同色的两个国家仍需手工划界。

## 政区绘制与地形工具

把旧政区图放到新海岸线上时，常会出现一圈空白。打开「政区 → 彩色政区图」导入图片，程序会从已有政区向相连的空白陆地扩展。白底或海色可手动指定，补齐范围可限定在 4、12、32 或 64 格内。点「放大预览」检查黄色地块，确认后替换。

![金色标出补齐的海岸与内陆缺口](assets/import-changes.png)

- **[导入旧图](GUIDE.md#导入时自动补齐空白)**　可以关闭补齐保留有意留白。未接触任何已知政区的独立岛屿保持空白。
- **[沿河划界](GUIDE.md#虚拟封口)**　用油漆桶替换已填色的地块，检查短缺口，临时试封后点另一岸切换预览。框选可限制编辑范围。
- **分层政区图**　国家和省州可分别调整颜色、界线和名称。按图式排字、拖动弧形国名、检查重叠。支持领土锁定和多选转移。
- **地形工作台**　山脉、高原、平原与侵蚀集中设置。悬停查看参数说明，用同一张底图并排比较预设。
- **中英文离线程序**　[中文示例](dist/Shanchuan-Atlas-v4.11.0.html#districts) 和 [英文示例](dist/Shanchuan-Atlas-v4.11.0.en.html#districts) 共用工程格式。

![同一张地图中的国家与省州](assets/district-layers.png)

## 交通网络

![城际公路和备用通道预览](assets/route-growth.png)

可在矢量政区图上用画笔铺设曲线公路，也可以选择 2 至 8 个地点，比较不同的旧路接入口，增设备用通道。切换到「城市环线」，选中心和半径后即可预览闭合环路。

初次体验时，等海岬群岛生成后打开「交通」，点击「体验海岬群岛交通示例」。再点「生成路网」，选择「示例城镇」或「城市环线 → 示例中心」。

[![海岬群岛的曲线公路、铁路与航线](assets/transport.png)](assets/transport.svg)

## 快速上手

用桌面版 Chrome 或 Edge 打开下载的 HTML 文件即可离线使用。文件名以 .en.html 结尾的是英文版，另一个是中文版，打开后会自动生成「海岬群岛」示例地图。

1. **导入轮廓。** 在「底图」拖入 PNG、JPG 或 WebP。切到「海陆」检查识别结果，白色代表陆地。也可直接打开工程 JSON。
2. **生成地图。** 设置种子和经纬度范围，点击「生成地形与河流」。在「图式」调整陆地和海洋配色，在「气候」查看风向、洋流和气候。
3. **精修与测绘。** 用「精修」调整海拔，用「水系」移动节点或绘制支流，在「测绘」查看流域和沿线高程。
4. **绘制政区与地名。** 在「政区」点「＋ 建国」直接绘制，按 R 拖动国界，或导入旧政区图检查预览。在「地名」添加城市、港口、山脉和水域名称。

**下次接着画**，请点「导出地图 → 保存工程」下载 JSON。**分享成图**，请选择「当前视图」导出整幅 PNG，或导出 SVG 继续编辑矢量图层。

## 地图示例

以「海岬群岛」的[黑白海陆轮廓](assets/sample.png)为底图，对照同一片山地的河网、降水和植被。点击图片可查看大图。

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

### 同一张地图的一月与七月

两图均以北纬 22° 为中心，等温距为 5 °C。观察北部大陆，一月的 0 °C 线穿过大片平原。到七月，低于 0 °C 的区域主要留在西南和中部的高山上。

<table>
  <tr>
    <td width="50%" align="center">
      <a href="assets/gallery/isotherms-january.png"><img src="assets/gallery/isotherms-january.png" alt="海岬群岛一月等温线，北部平原出现大范围负温"></a>
      <br><strong>一月等温线</strong>
    </td>
    <td width="50%" align="center">
      <a href="assets/gallery/isotherms-july.png"><img src="assets/gallery/isotherms-july.png" alt="海岬群岛七月等温线，零度线收缩至高山"></a>
      <br><strong>七月等温线</strong>
    </td>
  </tr>
</table>

### 近地风与表层洋流

打开「环流」，可切换年平均、一月和七月。下图为年平均，白色箭头表示近地风，橙色为暖流，蓝色为寒流，青绿色为中性或过渡流。

[![海岬群岛年平均近地风向与表层洋流](assets/gallery/circulation.webp)](assets/gallery/circulation.webp)

### 沿线测量与高程剖面

从南营地到北营地，直穿山地约 808 公里，向东绕行约 1,086 公里。绕行多走约 278 公里，沿途最高点却从 5,210 米降到了 2,773 米。

[![两条路线的地图和高程剖面对照，直穿路线需要翻过两处海拔超过 5,000 米的山地](assets/gallery/routes.webp)](assets/gallery/routes.webp)

图幅宽度设为 6,000 公里。两条路线在「测绘 → 沿线测量」中分别取样，营地名称与对照排版为示例标注。

## 从源码构建

使用 Node.js 24 或更高版本，在仓库根目录执行 `node build.mjs`。生成的 [HTML 文件](dist/Shanchuan-Atlas-v4.11.0.html) 可独立运行。另见[测试与打包](GUIDE.md#测试与打包)。

## 贡献者

- [Faust-lingchen](https://github.com/Faust-lingchen) · 项目发起与维护，负责功能设计、地图效果评估和版本发布。
- **OpenAI Codex**（AI 编程助手）· 协助实现功能、编写回归测试、整理文档和制作示例图。

## 项目与第三方代码

这是基于 [Azgaar’s Fantasy Map Generator](https://github.com/Azgaar/Fantasy-Map-Generator) 部分模块的独立制图工具，工程 JSON 与上游的 `.map` 格式不同。

- [FMG 模块及其修改](vendor/FMG) 取自 [65c74ff](https://github.com/Azgaar/Fantasy-Map-Generator/tree/65c74ff299b54c144b6aa0b4d66ac37285fd8abc)，保留 [MIT 许可](vendor/FMG/LICENSE)。
- [Delaunator 4.0.1](vendor/delaunator) 保留 [ISC 许可](vendor/delaunator/LICENSE)。
