# PptxGenJS 教程

## ⚠️ PptxGenJS v3.x 重要变更

本 Skill 所有代码基于 **PptxGenJS v3.x**。与 v2.x 相比有以下破坏性变更：

| 变更 | v2.x（旧） | v3.x（新） | 后果 |
|------|-----------|-----------|------|
| 形状 API | `pres.ShapeType.RECTANGLE` | `pres.shapes.RECTANGLE` | 用旧 API 会报 TypeError |
| 幻灯片背景 | `slide.background = { fill: "FFF" }` | `slide.background = { color: "FFF" }` | 用旧 API 静默忽略，背景透明 |
| 项目符号 | `bullet: { code: "•" }` | `bullet: true` | 用旧 API 无效果 |

```javascript
// 正确用法（v3.x）
slide.background = { color: "FFFFFF" };
slide.addShape(pres.shapes.ROUNDED_RECTANGLE, { ... });
// 项目符号
{ text: "项", options: { bullet: true } }
```

## 设置与基础结构

```javascript
const pptxgen = require("pptxgenjs");

let pres = new pptxgen();
pres.layout = 'LAYOUT_16x9';  // 或 'LAYOUT_16x10', 'LAYOUT_4x3', 'LAYOUT_WIDE'
pres.author = 'Your Name';
pres.title = 'Presentation Title';

let slide = pres.addSlide();
slide.addText("Hello World!", { x: 0.5, y: 0.5, fontSize: 36, color: "363636" });

pres.writeFile({ fileName: "Presentation.pptx" });
```

## 布局尺寸

幻灯片尺寸（坐标以英寸为单位）：
- `LAYOUT_16x9`：10" x 5.625"（默认）
- `LAYOUT_16x10`：10" x 6.25"
- `LAYOUT_4x3`：10" x 7.5"
- `LAYOUT_WIDE`：13.3" x 7.5"

---

## 文本与格式化

```javascript
// 基本文本
slide.addText("Simple Text", {
  x: 1, y: 1, w: 8, h: 2, fontSize: 24, fontFace: "Arial",
  color: "363636", bold: true, align: "center", valign: "middle"
});

// 字符间距（使用 charSpacing，不要用 letterSpacing，后者会被静默忽略）
slide.addText("SPACED TEXT", { x: 1, y: 1, w: 8, h: 1, charSpacing: 6 });

// 富文本数组
slide.addText([
  { text: "Bold ", options: { bold: true } },
  { text: "Italic ", options: { italic: true } }
], { x: 1, y: 3, w: 8, h: 1 });

// 多行文本（需要 breakLine: true）
slide.addText([
  { text: "Line 1", options: { breakLine: true } },
  { text: "Line 2", options: { breakLine: true } },
  { text: "Line 3" }  // 最后一项不需要 breakLine
], { x: 0.5, y: 0.5, w: 8, h: 2 });

// 文本框边距（内部填充）
slide.addText("Title", {
  x: 0.5, y: 0.3, w: 9, h: 0.6,
  margin: 0  // 当需要文本与形状或图标精确对齐时设为 0
});
```

**提示：** 文本框默认有内部边距。当需要文本与同一 x 位置的形状、线条或图标精确对齐时，设置 `margin: 0`。

---

## 列表与项目符号

```javascript
// 正确：多个项目符号
slide.addText([
  { text: "第一项", options: { bullet: true, breakLine: true } },
  { text: "第二项", options: { bullet: true, breakLine: true } },
  { text: "第三项", options: { bullet: true } }
], { x: 0.5, y: 0.5, w: 8, h: 3 });

// 错误：永远不要使用 unicode 项目符号
slide.addText("* 第一项", { ... });  // 会产生双重项目符号

// 子项和编号列表
{ text: "子项", options: { bullet: true, indentLevel: 1 } }
{ text: "第一", options: { bullet: { type: "number" }, breakLine: true } }
```

---

## 形状

```javascript
slide.addShape(pres.shapes.RECTANGLE, {
  x: 0.5, y: 0.8, w: 1.5, h: 3.0,
  fill: { color: "FF0000" }, line: { color: "000000", width: 2 }
});

slide.addShape(pres.shapes.OVAL, { x: 4, y: 1, w: 2, h: 2, fill: { color: "0000FF" } });

slide.addShape(pres.shapes.LINE, {
  x: 1, y: 3, w: 5, h: 0, line: { color: "FF0000", width: 3, dashType: "dash" }
});

// 带透明度
slide.addShape(pres.shapes.RECTANGLE, {
  x: 1, y: 1, w: 3, h: 2,
  fill: { color: "0088CC", transparency: 50 }
});

// 圆角矩形（rectRadius 只对 ROUNDED_RECTANGLE 有效，不是 RECTANGLE）
slide.addShape(pres.shapes.ROUNDED_RECTANGLE, {
  x: 1, y: 1, w: 3, h: 2,
  fill: { color: "FFFFFF" }, rectRadius: 0.1
});

// 带阴影
slide.addShape(pres.shapes.RECTANGLE, {
  x: 1, y: 1, w: 3, h: 2,
  fill: { color: "FFFFFF" },
  shadow: { type: "outer", color: "000000", blur: 6, offset: 2, angle: 135, opacity: 0.15 }
});
```

### 阴影选项

| 属性 | 类型 | 范围 | 说明 |
|------|------|-------|------|
| `type` | string | `"outer"`, `"inner"` | |
| `color` | string | 6 位十六进制（如 `"000000"`） | 不要加 # 前缀，不要用 8 位十六进制 |
| `blur` | number | 0-100 pt | |
| `offset` | number | 0-200 pt | **必须为非负** — 负值会损坏文件 |
| `angle` | number | 0-359 度 | 阴影方向（135 = 右下，270 = 向上） |
| `opacity` | number | 0.0-1.0 | 使用此属性实现透明度，永远不要编码在颜色字符串中 |

---

## 图片

### 图片源

```javascript
// 从文件路径
slide.addImage({ path: "images/chart.png", x: 1, y: 1, w: 5, h: 3 });

// 从 URL
slide.addImage({ path: "https://example.com/image.jpg", x: 1, y: 1, w: 5, h: 3 });

// 从 base64（更快，无文件 I/O）
slide.addImage({ data: "image/png;base64,iVBORw0KGgo...", x: 1, y: 1, w: 5, h: 3 });
```

### 图片选项

```javascript
slide.addImage({
  path: "image.png",
  x: 1, y: 1, w: 5, h: 3,
  rotate: 45,              // 0-359 度
  rounding: true,          // 圆形裁剪
  transparency: 50,        // 0-100
  flipH: true,             // 水平翻转
  flipV: false,            // 垂直翻转
  altText: "Description",  // 无障碍
  hyperlink: { url: "https://example.com" }
});
```

### 支持的格式

- **标准**：PNG, JPG, GIF（GIF 动画在 Microsoft 365 中可用）
- **SVG**：在现代化 PowerPoint/Microsoft 365 中可用

---

## 图标

使用 react-icons 生成 SVG 图标，然后光栅化为 PNG 以实现通用兼容性。

### 设置

```javascript
const React = require("react");
const ReactDOMServer = require("react-dom/server");
const sharp = require("sharp");
const { FaCheckCircle, FaChartLine } = require("react-icons/fa");

function renderIconSvg(IconComponent, color = "#000000", size = 256) {
  return ReactDOMServer.renderToStaticMarkup(
    React.createElement(IconComponent, { color, size: String(size) })
  );
}

async function iconToBase64Png(IconComponent, color, size = 256) {
  const svg = renderIconSvg(IconComponent, color, size);
  const pngBuffer = await sharp(Buffer.from(svg)).png().toBuffer();
  return "image/png;base64," + pngBuffer.toString("base64");
}
```

### 在幻灯片中添加图标

```javascript
const iconData = await iconToBase64Png(FaCheckCircle, "#4472C4", 256);

slide.addImage({
  data: iconData,
  x: 1, y: 1, w: 0.5, h: 0.5  // 尺寸以英寸为单位
});
```

### 图标库

安装：`npm install -g react-icons react react-dom sharp`

react-icons 中的流行图标集：
- `react-icons/fa` - Font Awesome
- `react-icons/md` - Material Design
- `react-icons/hi` - Heroicons
- `react-icons/bi` - Bootstrap Icons

---

## 幻灯片背景

```javascript
// 纯色
slide.background = { color: "F1F1F1" };

// 带透明度的颜色
slide.background = { color: "FF3399", transparency: 50 };

// 从 URL 加载图片
slide.background = { path: "https://example.com/bg.jpg" };

// 从 base64 加载图片
slide.background = { data: "image/png;base64,iVBORw0KGgo..." };
```

---

## 表格

```javascript
slide.addTable([
  ["Header 1", "Header 2"],
  ["Cell 1", "Cell 2"]
], {
  x: 1, y: 1, w: 8, h: 2,
  border: { pt: 1, color: "999999" }, fill: { color: "F1F1F1" }
});

// 进阶用法：合并单元格
let tableData = [
  [{ text: "Header", options: { fill: { color: "6699CC" }, color: "FFFFFF", bold: true } }, "Cell"],
  [{ text: "Merged", options: { colspan: 2 } }]
];
slide.addTable(tableData, { x: 1, y: 3.5, w: 8, colW: [4, 4] });
```

---

## 图表

```javascript
// 柱状图
slide.addChart(pres.charts.BAR, [{
  name: "Sales", labels: ["Q1", "Q2", "Q3", "Q4"], values: [4500, 5500, 6200, 7100]
}], {
  x: 0.5, y: 0.6, w: 6, h: 3, barDir: 'col',
  showTitle: true, title: 'Quarterly Sales'
});

// 折线图
slide.addChart(pres.charts.LINE, [{
  name: "Temp", labels: ["Jan", "Feb", "Mar"], values: [32, 35, 42]
}], { x: 0.5, y: 4, w: 6, h: 3, lineSize: 3, lineSmooth: true });

// 饼图
slide.addChart(pres.charts.PIE, [{
  name: "Share", labels: ["A", "B", "Other"], values: [35, 45, 20]
}], { x: 7, y: 1, w: 5, h: 4, showPercent: true });
```

### 更好看的图表

默认图表看起来过时。应用以下选项以获得现代、干净的外观：

```javascript
slide.addChart(pres.charts.BAR, chartData, {
  x: 0.5, y: 1, w: 9, h: 4, barDir: "col",

  // 自定义颜色（匹配你的调色板）
  chartColors: ["0D9488", "14B8A6", "5EEAD4"],

  // 干净的背景
  chartArea: { fill: { color: "FFFFFF" }, roundedCorners: true },

  // 柔和的坐标轴标签
  catAxisLabelColor: "64748B",
  valAxisLabelColor: "64748B",

  // 微妙的网格（仅数值轴）
  valGridLine: { color: "E2E8F0", size: 0.5 },
  catGridLine: { style: "none" },

  // 柱子上的数据标签
  showValue: true,
  dataLabelPosition: "outEnd",
  dataLabelColor: "1E293B",

  // 单系列隐藏图例
  showLegend: false,
});
```

**关键样式选项：**
- `chartColors: [...]` - 系列/分段颜色的十六进制值
- `chartArea: { fill, border, roundedCorners }` - 图表背景
- `catGridLine/valGridLine: { color, style, size }` - 网格线（`style: "none"` 隐藏）
- `lineSmooth: true` - 曲线（折线图）
- `legendPos: "r"` - 图例位置："b", "t", "l", "r", "tr"

---

## 幻灯片母版

```javascript
pres.defineSlideMaster({
  title: 'TITLE_SLIDE', background: { color: '283A5E' },
  objects: [{
    placeholder: { options: { name: 'title', type: 'title', x: 1, y: 2, w: 8, h: 2 } }
  }]
});

let titleSlide = pres.addSlide({ masterName: "TITLE_SLIDE" });
titleSlide.addText("My Title", { placeholder: "title" });
```

---

## 常见陷阱

这些问题会导致文件损坏、视觉错误或输出异常。**一定要避免。**

1. **永远不要用 "#" 标记十六进制颜色** — 会导致文件损坏
   ```javascript
   color: "FF0000"      // 正确
   color: "#FF0000"     // 错误
   ```

2. **永远不要用十六进制字符串编码透明度** — 8 位颜色（如 `"00000020"`）会损坏文件。改用 `opacity` 属性。
   ```javascript
   shadow: { color: "00000020" }                                       // 损坏文件
   shadow: { color: "000000", opacity: 0.12 }                          // 正确
   ```

3. **使用 `bullet: true`** — 永远不要用 unicode 符号如 "o"（会产生双重项目符号）

4. **在数组项之间使用 `breakLine: true`**

5. **避免 `lineSpacing` 与项目符号一起使用** — 会导致间距过大；改用 `paraSpaceAfter`

6. **每次演示需要新的实例** — 不要复用 `pptxgen()` 对象

7. **中文文本字符串用单引号包裹** — 中文文本常包含汉字双引号（如"关键"、'重要'），用 JS 双引号包裹外层时会被意外截断，导致 SyntaxError
   ```javascript
   // 正确
   slide.addText('模型判断"我对哪些样本最不确定"', { ... });

   // 错误 — SyntaxError: missing ) after argument list
   slide.addText("模型判断"我对哪些样本最不确定"", { ... });
   ```

8. **永远不要在调用间复用选项对象** — PptxGenJS 会原地修改对象（例如将阴影值转换为 EMU）。在多个调用间共享一个对象会损坏第二个形状。

9. **不要将 `ROUNDED_RECTANGLE` 与强调边线配对使用** — 矩形覆盖条无法覆盖圆角。改用 `RECTANGLE`。

---

## 快速参考

- **形状**：RECTANGLE, OVAL, LINE, ROUNDED_RECTANGLE
- **图表**：BAR, LINE, PIE, DOUGHNUT, SCATTER, BUBBLE, RADAR
- **布局**：LAYOUT_16x9 (10"x5.625"), LAYOUT_16x10, LAYOUT_4x3, LAYOUT_WIDE
- **对齐**："left", "center", "right"
- **图表数据标签位置**："outEnd", "inEnd", "center"
