# Shisen · 私撰

**用 Markdown 编纂自己的百科全书。** [English](README.en.md)

Shisen 是一个基于 [Quartz](https://github.com/jackyzha0/quartz/tree/v5.5.0) 的静态 Wiki 生成器，阅读界面参考了维基百科。你可以在任意编辑器中写作，提交到 Git，用静态文件服务器发布。

![Shisen 首页，左侧是从专题正文提取的条目，右侧是按章编排的使用手册](docs/images/home.jpg)

## 目录本身就是一篇文章

例如在[超文本与写作](example/notes/超文本与写作.md)里，先讲链接，再谈排版。

```markdown
---
tags: [专题]
---

# 超文本与写作

## 链接与导航

[超文本](超文本.md)允许读者沿不同的路径阅读。
要让读者接着读某一段，可以把链接指向那一节的[锚点](锚点.md)。

## 文本与排版

[Markdown](Markdown.md)用少量符号在纯文本里标出文档的结构。
```

从 [index.md](example/index.md) 链接到这篇专题，首页就会按二级标题分组，照着正文中第一次提到各条目的顺序排列。每个条目下方也会出现相应的分类和导航框。同一篇文章可以属于多个专题。

有先后顺序的内容可以编成[分册](example/notes/编写与编排.md)。小节只写了标题、还没开始写正文时，可以先把链接写在分册目录里，留一个空文件。搜索能直接定位到这行目录。填上内容后，条目会自动加入索引和随机阅读。

![超文本条目，包含本页目录、链入页面、插图和阅读外观设置](docs/images/article.jpg)

## 在本地试读

准备 Node.js 22.22 以上的 22.x 版本或 Node.js 24 及以上版本、npm 10.9.2 及以上版本、curl 和 tar。推荐 Node.js 24。拿到源码后，在项目根目录执行以下命令。

```sh
npm ci
npm run dev
```

第一次构建会下载 Quartz 5.5.0，校验 SHA-256，再按[经过一处修补的上游锁文件](THIRD_PARTY_NOTICES.md)安装依赖。之后会复用本机缓存。打开 [127.0.0.1:8787](http://127.0.0.1:8787/)，试试这三处。

- 搜 `Hypertext`，进入《超文本》，展开「链入页面」。
- 搜「跨专题索引」，跳到《编写与编排》的待写小节。
- 打开「查看源代码」，对照当前页的 Markdown。按 `/` 搜索，`Esc` 返回阅读。

保存修改，等终端显示「已更新」再刷新浏览器。按 `Ctrl+C` 结束预览。

## 从自己的第一篇开始

```sh
node bin/shisen.mjs init ../my-wiki --empty
node bin/shisen.mjs dev ../my-wiki --port 8788
```

在 `../my-wiki/notes/` 中新建 `书签.md`，写一段正文，刷新 [8788 端口的预览](http://127.0.0.1:8788/)。暂时没有专题时，首页会直接列出条目。想复制完整示例，初始化时去掉 `--empty` 即可。

```sh
node bin/shisen.mjs check ../my-wiki
node bin/shisen.mjs build ../my-wiki
```

`check` 在临时目录完整构建，检查文件、网址冲突、锚点和渲染错误。`build` 通过同一套校验后，更新站点下的 `dist/`。只部署 `dist/` 的内容。所有非空文章都可能公开，标签不会提供访问控制。

## 继续阅读

| 想做的事 | 从这里开始 |
| --- | --- |
| 跟着示例写一篇 | [第一篇条目](example/notes/第一篇条目.md) · [插图与公式](example/notes/插图与公式.md) |
| 设置站名、导航、目录和附件 | [配置与写作](docs/configuration.md) |
| 独立安装 CLI、发布到 GitHub Pages | [安装与部署](docs/deployment.md) |
| 了解构建流程、排查故障 | [开发说明](docs/development.md) |
| 参与项目 | [贡献指南](CONTRIBUTING.md) · [更新记录](CHANGELOG.md) |

## 许可

Shisen 与随附的示例内容采用 [MIT 许可](LICENSE)。底层引擎及依赖见[第三方说明](THIRD_PARTY_NOTICES.md)和 [Quartz 许可](docs/Quartz-LICENSE.txt)。
