# 山川图志 · Shanchuan Atlas

**v4.2.0 正式版**　|　中文界面 · 单文件 · 离线运行　|　[地图示例](#地图示例)

从一张海陆轮廓图开始，生成山脉、河流、降水与生态分区，再用画笔精修地形、调整河道，导出带图例的分层设色地图。

![海岬群岛的地形、河流与海洋分层设色](assets/preview.png)

## 下载与使用

**[Shanchuan-Atlas-v4.2.0.html](dist/Shanchuan-Atlas-v4.2.0.html)**

在 GitHub 文件页点击右上角的 **Download raw file**（下载原始文件），用桌面版 Chrome 或 Edge 打开下载的 HTML 即可。首次打开会自动生成一张海岬群岛示例图，无需安装依赖或启动服务器。点击右上角的问号查看使用说明。

1. 在「底图」拖入 PNG、JPG、WebP 或工程 JSON。黑白轮廓、透明海洋和灰度高度图均可使用。
2. 检查海陆识别，调整种子、纬度和降水量。点击「生成地形与河流」。
3. 在「等高」选择陆地和海洋配色，在「模拟」开启近地风、洋流或气候联动。
4. 用「精修」调整海拔，用「河道」修改节点或绘制支流。下载工程 JSON 可以保留编辑结果。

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

### 近地风与表层洋流

打开「环流」，可切换年平均、一月和七月。下图为年平均，白色箭头表示近地风，橙色为暖流，蓝色为寒流，青绿色为中性或过渡流。

[![海岬群岛年平均近地风向与表层洋流](assets/gallery/circulation.webp)](assets/gallery/circulation.webp)

### 沿线测量与高程剖面

从南营地到北营地，直穿山地约 808 公里，向东绕行约 1,086 公里。绕行多走约 278 公里，沿途最高点却从 5,210 米降到了 2,773 米。

[![两条路线的地图和高程剖面对照，直穿路线需要翻过两处海拔超过 5,000 米的山地](assets/gallery/routes.webp)](assets/gallery/routes.webp)

图幅宽度设为 6,000 公里。两条路线在「测绘 → 沿线测量」中分别取样，营地名称与对照排版为示例标注。

## 更新旧地图

| 现有文件 | 可以恢复或计算的内容 |
| --- | --- |
| 工程 JSON | 恢复参数和已有快照。仅有底图与参数的早期工程按当前版本生成。 |
| 浮点高程 JSON | 保留米制高程，重新计算河网、气候和生态。 |
| 彩色地形 PNG | 识别海陆并重新估算地形。图片本身无法恢复原始参数和河道节点。 |

需要补齐旧图数据时，在「存档 → 图层重算」中选择「全部派生图层」。此操作保留现有高程、海岸、手绘河道、锁区和手动标注。也可以单独重算降水、气温、海洋水深或地形晕渲。重算河网或重新生成全图会替换已有数据，建议先下载工程备份。

海洋设色支持单色、5 级和 7 级。水深、降水和洋流强度为制图模拟值。海洋色带只用于与画幅边缘连通的水域，内陆湖保持单色。

## 从源码构建

使用 Node.js 24 或更高版本。在仓库根目录执行以下命令即可离线构建。

```sh
node build.mjs
```

生成的 [单文件应用](dist/Shanchuan-Atlas-v4.2.0.html) 可以独立复制。下载源码后，使用浏览器打开 [README.html](README.html) 查看完整操作指南。

运行测试需要 Google Chrome 和 Playwright。

```sh
npm install
node test-all.mjs
```

内置的「海岬群岛」为程序生成的虚构地图。运行 `node assets/create-sample.mjs` 可重建海陆轮廓。

使用 Python 3 运行 `python pack.py`，生成源码包 `Shanchuan-Atlas-v4.2.0-Source.zip`。打包脚本会在临时目录重新构建，并核对生成的 HTML 是否完全一致。

## 贡献者

- [Faust-lingchen](https://github.com/Faust-lingchen) · 项目发起与维护，负责功能设计、地图效果评估和版本发布。
- **OpenAI Codex**（AI 编程助手）· 协助实现功能、编写回归测试、整理文档和制作示例图。

## 项目与第三方代码

这是基于 [Azgaar’s Fantasy Map Generator](https://github.com/Azgaar/Fantasy-Map-Generator) 部分模块的独立制图工具，工程 JSON 与上游的 `.map` 格式不同。

- [FMG 模块及其修改](vendor/FMG) 取自 [65c74ff](https://github.com/Azgaar/Fantasy-Map-Generator/tree/65c74ff299b54c144b6aa0b4d66ac37285fd8abc)，保留 [MIT 许可](vendor/FMG/LICENSE)。
- [Delaunator 4.0.1](vendor/delaunator) 保留 [ISC 许可](vendor/delaunator/LICENSE)。

