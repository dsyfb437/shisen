# 配置与写作

## 一个最小站点

```text
my-wiki/
├── index.md
├── notes/
│   └── 星图.md
├── assets/              可选，插图和标志
├── sources/             可选，正文引用的附件
└── shisen.config.ts     可选，站点设置
```

`index.md` 至少写一个标题。`notes/` 可以留空，也可以创建子目录。开始写作时直接在里面增加 Markdown 文件。没有归属专题或分册的条目会出现在首页的普通条目列表里。

## 站点设置

`shisen.config.ts` 使用 Node.js 加载。只运行可信的站点配置。下面把「星图」放在页头，把「观测日志」放在主菜单中。

```ts
export default {
  title: "纸上天文台",
  subtitle: "个人百科全书",
  signature: "编者",
  volumesTitle: "观测手册",
  url: "https://example.org/sky/",
  navigation: [
    { label: "星图", url: "notes/星图.md" },
    { label: "观测日志", url: "https://example.org/log/" },
  ],
}
```

| 字段 | 默认值 | 用途 |
| --- | --- | --- |
| `title` | `Shisen` | 页头和首页的站名 |
| `subtitle` | 个人百科全书 | 标志旁的小字，传入空字符串可隐藏 |
| `signature` | 空 | 首页署名，显示为纯文字 |
| `volumesTitle` | 分册目录 | 分册栏标题及目录页签、检索结果中的分册名称 |
| `url` | `https://localhost/` | 正式站点的完整 HTTPS 网址，包含子路径 |
| `navigation` | `[]` | 第一项位于页头，其余在主菜单。链接填写 `notes/` 下的非空原文路径或外部网址 |
| `logo` | 书形标志 | 站点根目录下的图片路径，如 `assets/logo.svg` |
| `linkColor`、`darkLinkColor` | `#3059a0`、`#88b2ff` | 浅色和深色链接颜色，六位十六进制 |
| `repository` | 空 | 存放内容的 GitHub 仓库网址。站点文件需在该仓库根目录 |
| `branch` | `main` | 源文件和全站修订链接使用的分支 |

「查看源代码」在预览中读取当前页的 Markdown。正式构建只有设置了 `repository` 才提供 GitHub 源文件链接，预览专用的源文件副本不会放进正式产物。

## 从条目到专题

假设 `notes/星图.md` 的内容如下。

```markdown
---
aliases: [Star chart, 天图]
caption: 图上的方向
tags: [待核对]
---

# 星图

星图把天体的位置画在平面上。

## 看图的方向

把星图举过头顶，对准实际天空，再比较星座的位置。
```

可以用一个一级标题命名条目，也可以用 YAML 的 `title`。两者都有时优先使用 `title`。搜索会匹配标题、别名、章节和正文。`待核对` 标签会在条目页显示。

现在新建 `notes/观星.md`。

```markdown
---
tags: [专题]
---

# 观星

## 认识天空

开始观测前，可以先在[星图](星图.md)上认出几颗亮星。
```

最后在 `index.md` 添加 `[观星](notes/观星.md)`。首页就会有「观星」专题和「认识天空」分组。

- 首页按 `index.md` 中链接的顺序分别列出专题和分册。首页原稿中的普通段落不会作为开场白显示。
- 二级标题负责分组。同一专题第一次引用一篇条目的地方决定它的位置。一个条目可以归属多个专题。条目计数只算一次。
- 首页的条目说明优先采用链接标题，例如 `[星图](星图.md "读图")`。其次使用 `caption`。两者都没有时，尝试选取正文中的简短小标题作为直达链接。
- 一篇条目没有目录归属时仍可搜索。正文中的相对链接也会产生「链入页面」，同一来源只列一次。

## 分册与待写小节

分册使用 `tags: [分册]`，也接受 `课程` 标签。在 `index.md` 中链接到分册目录。每个二级标题是一章，小节各占一行。

```markdown
## 第一章 观测准备

- [1.1 星图](星图.md)
- [1.2 星等](星等.md)
```

正文提及待写小节时，只有目录中的位置会作为待写结果列出。一般提及仍可在正文中搜索。

如果 `星等.md` 为空，网页会保留「1.2 星等」的位置，搜索结果带「待写」字样。写入正文后重新构建，该链接变为普通条目链接。若希望首页分册栏也带编号，在目标页中写 `# 1.2 星等`。文件不存在会按断链报错。参考[示例分册](../example/notes/编写与编排.md)。

## 链接、插图和附件

- 使用相对路径和 `.md` 后缀。跨目录可以写 `[星图](../星图.md#看图的方向)`。链接中的空格写成 `%20`。网页地址由 Quartz 规范化，`Star Chart.md` 和 `star-chart.md` 会产生网址冲突。
- 图片使用 `![图注](../assets/sky.svg)`，附件使用 `[观测记录](../sources/record.pdf)`。正文引用的附件要放在 `assets/` 或 `sources/` 中。只有被引用的文件会被复制。请把 Markdown 文章放在 `notes/`。
- 开头的浮动插图使用 `illustration: assets/sky.svg` 和 `figureCaption`。路径相对站点根目录。参考[超文本](../example/notes/超文本.md)。
- 示例中的[插图与公式](../example/notes/插图与公式.md)、[脚注](../example/notes/脚注.md)和 [Markdown](../example/notes/Markdown.md) 展示了片段链接、数学公式、表格和代码块。
- 建议在站点的子目录之间使用普通 Markdown 相对链接。Obsidian 风格语法由 Quartz 解析，附件收集及待写替换使用标准 Markdown 链接。

## 接入已有站点

把站点原有的文章保留在 `notes/`。已有课程目录可继续用 `课程` 标签。把专题和分册的链接写在 `index.md`，再设置站名、导航和资料入口。不要在已有目录里运行 `init`。

```ts
export default ({ preview }: { preview: boolean }) => ({
  title: "观测手册",
  volumesTitle: "观测课程",
  volumesLink: { label: "图表与数据", url: "notes/资料目录.md" },
  siteAssets: ["assets/print.css", "assets/diagram.js", "assets/type/label.woff2"],
  previewPages: ["example/试读.md"],
  navigation: [
    { label: "观测日志", url: preview ? "http://127.0.0.1:4321/" : "https://example.org/log/" },
  ],
})
```

以上路径是示例。只保留自己用到的选项。配置既可以导出对象，也可以导出返回配置对象的函数，函数接收 `preview`、`port` 和命令行传入的 `base`。

- `volumesLink` 在分册列表下方显示一个链接，写法同 `navigation`。只有分册存在时才显示。
- `siteAssets` 逐一指定要发布的站点资源。构建器把 `assets/` 下列出的文件复制到 `static/site/`，保留子目录。每页加载其中的 `.css`，在阅读脚本之后按顺序执行 `.js`。CSS 中引用的字体、背景图也要列出。只使用可信脚本。
- `previewPages` 仅在 `dev` 加入指定的 `example/` 下的 Markdown。给试读页加上 `tags: [样稿]` 可以从条目统计和检索结果中排除它。正式构建和 `check` 都跳过这些文件。提交到公开仓库的样稿依然可读。
- `previousStoragePrefix` 可填写旧站存储键的公共前缀。例如旧键名为 `manual.tone`，填 `"manual."`。浏览器只导入有效的颜色、字号、宽度、侧栏开关和最近 50 个阅读位置，保留旧键和已有的新设置。只有协议、主机和端口相同的页面才共用这份存储。

## 同时查阅另一座 Wiki

设置 `companion` 后，首页显示入口和页尾链接，内页的主菜单也能前往另一座站。默认只提供链接。启用 `search` 后，读者第一次实际搜索时才会加载对方的 `static/contentIndex.json`。匹配范围包括 `notes/` 下的标题、别名和正文，结果单独列出。搜索词留在浏览器中，另一座站的条目不会加入本站条目数、随机阅读和历史记录。

```ts
export default {
  companion: {
    label: "前一版",
    url: "https://example.org/edition/",
    search: true,
    footer: "往年数据见{link}。",
  },
}
```

`footer` 可省略。填写时保留一个 `{link}` 表示链接位置。网址以斜杠结尾。跨域读取索引需要对方允许 CORS，加载失败时仍可点击入口前往。浏览器请求固定的索引文件，不会附带登录凭据。

### 把静态快照放在同一域名

假设已有一份能从 `/edition/` 访问的静态站点，完整文件放在 `snapshot/`。使用相对于站点根目录的 `edition/`，Shisen 会为链接加上部署路径。下面的配置把快照复制到每次新构建的输出中。

```ts
import { cp, mkdir } from "node:fs/promises"
import { join } from "node:path"

export default {
  companion: { label: "前一版", url: "edition/", search: true },
  async afterRender({ root, out }: { root: string; out: string }) {
    const target = join(out, "edition")
    await mkdir(target)
    await cp(join(root, "snapshot"), target, { recursive: true })
  },
}
```

`afterRender` 在三个命令中都会执行。参数 `root` 是原稿目录，`out` 是当前构建的临时输出，还可读取 `prefix` 和 `preview`。在此处补充要发布的静态文件。不要覆盖已有页面。快照内部的链接、大小写与跳转规则由站点维护，Shisen 会检查本站页面指向的本地资源，启用联合搜索时也会检查同站索引文件。挂载的旧网页不参与本站索引生成。修改配置引入的脚本或快照后，请重启预览。

## 公开范围

把每一篇非空文章、每个被链接的附件都视为公开内容。`样稿`、`随笔` 等标签会影响索引，无法阻止页面生成。私人资料请保存在站点和公开仓库之外。构建器仅检查站内路径及部分渲染错误，无法判断内容是否适合分享，也不会逐个请求外部网站。
