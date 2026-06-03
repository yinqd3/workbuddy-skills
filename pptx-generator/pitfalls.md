# QA 流程与常见陷阱

## 新版 v1.1 补充：PptxGenJS v3.x 关键陷阱

以下陷阱在 PptxGenJS v2.x → v3.x 升级中引入，极易导致文件损坏或功能失效：

### `slide.background = { fill: "COLOR" }` 被静默忽略
PptxGenJS v3.x 不再支持 `fill` 作为背景属性。文本不会报错，但背景会变透明：
```javascript
// 正确
slide.background = { color: "FFFFFF" };

// 错误 — 静默失败，背景透明
slide.background = { fill: "FFFFFF" };
```

### `pres.ShapeType.*` 不存在
v3.x 的 Shape API 路径变了：
```javascript
// 正确
pres.shapes.RECTANGLE
pres.shapes.OVAL
pres.shapes.ROUNDED_RECTANGLE

// 错误 — TypeError
pres.ShapeType.RECTANGLE
```

### `bullet: { code: "•" }` 不支持
PptxGenJS 不接受项目符号的自定义 code：
```javascript
// 正确
{ bullet: true }

// 错误
{ bullet: { code: "•" } }
```

### 中文文本字符串中的双引号
当中文文本包含汉字引号（如「关键」、「注意」）时，外层必须用单引号，否则 JS 解析为字符串结束：
```javascript
// 正确
slide.addText('模型判断"我对哪些样本最不确定"', { ... });

// 错误 — SyntaxError: missing ) after argument list
slide.addText("模型判断"我对哪些样本最不确定"", { ... });
```

### `NODE_OPTIONS` 环境变量冲突
用户的 NODE_OPTIONS 可能包含 `--use-system-ca`，这在新版 Node.js 中会报错：
```bash
# 运行 compile.js 前清空
cd slides && NODE_OPTIONS= node compile.js
```

---

## QA 流程

**假设存在问题。你的任务是找到它们。**

你的第一次渲染几乎从不是正确的。将 QA 视为 bug 追捕，而不是确认步骤。如果首次检查发现零问题，说明你看得不够仔细。

### 布局 QA（新增 v1.1）

**逐张幻灯片检查 Y 轴重叠：**

```python
from pptx import Presentation
from pptx.util import Inches, Emu

prs = Presentation("output.pptx")
for idx, slide in enumerate(prs.slides):
    print(f"--- Slide {idx+1} ---")
    for shape in slide.shapes:
        top = shape.top / 914400  # EMU to inches
        left = shape.left / 914400
        w = shape.width / 914400
        h = shape.height / 914400
        bottom = top + h
        print(f"  {shape.shape_type}: y={top:.2f}, h={h:.2f}, bottom={bottom:.2f}")
```

特别关注：
- 章节标签底部(y+h) 是否与标题顶部(y) 接近或重叠？
- 标题底部与副标题顶部之间是否有 ≥0.15" 间隙？
- 副标题底部与第一个内容块顶部之间是否有 ≥0.15" 间隙？
- 页码徽章(y≈5.1") 是否被其他元素遮挡？

如果发现 bottom > next_top，说明存在重叠，必须修复。

### 内容 QA

```bash
python -m markitdown output.pptx
```

检查：缺失内容、拼写错误、顺序错误。

**检查残留的占位符文本：**

```bash
python -m markitdown output.pptx | grep -iE "xxxx|lorem|ipsum|placeholder|this.*(page|slide).*layout"
```

如果 grep 返回结果，修复后再声明成功。

### 验证循环

1. 生成幻灯片 -> 用 `python -m markitdown output.pptx` 提取文本 -> 审查内容
2. **列出发现的问题**（如果未发现问题，更仔细地查看）
3. 修复问题
4. **重新验证受影响的幻灯片** — 一次修复常常创造另一个问题
5. 重复，直到完整通过未发现新问题

**在完成至少一次修复并验证之前，不要声明成功。**

### 逐张幻灯 QA（针对从零创建）

```bash
python -m markitdown slide-XX-preview.pptx
```

检查：缺失内容、占位符文本、缺少页码徽章。

---

## 常见错误

- **不要重复相同布局** — 在不同幻灯片上变换列、卡片和标注
- **不要居中正文** — 段落和列表左对齐；只居中标题
- **不要吝啬大小对比** — 标题需要 36pt+ 以区别于 14-16pt 的正文
- **不要默认使用蓝色** — 选择反映特定主题的颜色
- **不要随机混合间距** — 选择 0.3" 或 0.5" 的间距并一致使用
- **不要只美化一张幻灯片而其他保持平淡** — 要么完全投入，要么全篇保持简单
- **不要创建纯文本幻灯片** — 添加图像、图标、图表或视觉元素；避免纯标题 + 项目符号
- **不要忘记文本框内边距** — 在对齐线条或形状与文本边缘时，在文本框上设置 `margin: 0` 或偏移形状以考虑内边距
- **不要使用低对比度元素** — 图标和文本都需要与背景形成强烈对比
- **永远不要在标题下使用强调线** — 这是 AI 生成幻灯片的标志；改用留白或背景色
- **永远不要用 "#" 标记十六进制颜色** — 会导致 PptxGenJS 文件损坏
- **永远不要用十六进制字符串编码透明度** — 改用 `opacity` 属性
- **永远不要在 createSlide() 中使用 async/await** — compile.js 不会等待
- **永远不要在 PptxGenJS 调用间复用选项对象** — PptxGenJS 会原地修改对象

---

## 关键陷阱 — PptxGenJS

### 永远不要在 createSlide() 中使用 async/await

```javascript
// 错误 — compile.js 不会等待
async function createSlide(pres, theme) { ... }

// 正确
function createSlide(pres, theme) { ... }
```

### 永远不要用 "#" 标记十六进制颜色

```javascript
color: "FF0000"      // 正确
color: "#FF0000"     // 损坏文件
```

### 永远不要用十六进制字符串编码透明度

```javascript
shadow: { color: "00000020" }              // 损坏文件
shadow: { color: "000000", opacity: 0.12 } // 正确
```

### 防止标题中的文本换行

```javascript
// 对长标题使用 fit:'shrink'
slide.addText("这里是一个很长的标题", {
  x: 0.5, y: 2, w: 9, h: 1,
  fontSize: 48, fit: "shrink"
});
```

### 永远不要在调用间复用选项对象

```javascript
// 错误
const shadow = { type: "outer", blur: 6, offset: 2, color: "000000", opacity: 0.15 };
slide.addShape(pres.shapes.RECTANGLE, { shadow, ... });
slide.addShape(pres.shapes.RECTANGLE, { shadow, ... });

// 正确 — 工厂函数
const makeShadow = () => ({ type: "outer", blur: 6, offset: 2, color: "000000", opacity: 0.15 });
slide.addShape(pres.shapes.RECTANGLE, { shadow: makeShadow(), ... });
slide.addShape(pres.shapes.RECTANGLE, { shadow: makeShadow(), ... });
```
