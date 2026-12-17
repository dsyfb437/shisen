# 开发说明

## 构建过程

| 位置 | 职责 |
| --- | --- |
| [bin/shisen.mjs](../bin/shisen.mjs) | 参数校验，初始化示例或空白站 |
| [src/build/config.mjs](../src/build/config.mjs) | 读取可信的 TypeScript 配置，校验站点地址、导航和标志 |
| [src/build/content.mjs](../src/build/content.mjs) | 解析原稿，校验文件与网址冲突，收集被引用附件，处理待写链接 |
| [src/quartz](../src/quartz/) | 固定引擎版本和校验摘要，注册页面框架并调用 Quartz |
| [src/components](../src/components/) | 从目录正文和链接关系生成首页、章节、反链和导航框 |
| [src/build/audit.mjs](../src/build/audit.mjs) | 核对输出的页面、锚点和资源，将条目及小节信息并入搜索索引 |
| [src/build/build.mjs](../src/build/build.mjs) | 隔离工作目录，替换已通过检查的构建产物 |
| [src/build/serve.mjs](../src/build/serve.mjs) | 在回环地址预览，监听内容与配置变化 |
| [src/scripts](../src/scripts/) 和 [src/styles](../src/styles/) | 搜索、历史、链接预览、外观、印刷样式和默认图标 |
| [example](../example/) | 可独立复制的示例百科和使用手册 |
| [tests](../tests/) | 使用临时站点测试 CLI 和预览服务 |

Shisen 调用固定版本的 Quartz 及其插件。每次构建在临时目录装配所需源码、页面组件、配置和内容，依赖通过目录链接共享。原始站点和已安装的 Quartz 源码在构建时保持不变。

空文件不会交给 Markdown 渲染器。引用它们的链接变成目录中的待写标记。解析后的目录树决定归属和顺序。每篇文章只在 HTML 中附带自身的检索信息。构建器遍历最终网页，将这些信息和实际锚点合并到 `static/contentIndex.json`。浏览器加载这份索引后即可按标题、别名、小节或正文检索。

### 挂载其它站点

[旧站接入示例](configuration.md)使用 `afterRender`，在渲染完成、发布校验开始之前把快照放入临时目录。只遍历渲染器生成的 HTML 以建立本站索引。回调抛出异常、挂载的本地索引缺失或校验失败时，会保留上一次成功的预览或正式产物。旧站同时用到 `Notes/` 和 `notes/` 等路径时，缓存与最终输出都需要区分大小写。

附属站点的搜索逻辑见 [companion.js](../src/scripts/companion.js)。配置了 `previousStoragePrefix` 时，[migrate.js](../src/scripts/migrate.js) 会在本站阅读脚本之前运行。未配置的站点不会加载这两项功能。

## 缓存与首次安装

默认缓存位于 `$XDG_CACHE_HOME/shisen`，没有设置该变量时使用 `~/.cache/shisen`。不同引擎版本、摘要、平台和处理器架构使用独立目录。安装先在临时目录完成，成功后再改名。安装器在解压副本中将 `minimatch` 从 11.0.9 固定到 11.0.10，详见[第三方说明](../THIRD_PARTY_NOTICES.md)。补丁也参与缓存键计算。随后使用修补后的锁文件执行 `npm ci`，禁用安装脚本。

| 环境变量 | 用途 |
| --- | --- |
| `SHISEN_CACHE_DIR` | 指定 Shisen 缓存目录，建议使用仅当前用户可写的站点外目录 |
| `SHISEN_QUARTZ_ARCHIVE` | 用已经下载的 [Quartz v5.5.0 源码归档](https://codeload.github.com/jackyzha0/quartz/tar.gz/refs/tags/v5.5.0) 进行首次安装，仍会校验 SHA-256 |
| `SHISEN_SITE_URL` | 给 CI 指定正式站点的完整网址，参见[部署](deployment.md) |
| `SHISEN_DEBUG` | 设成 `1` 以打印调用栈，公开报告前检查其中的本机路径 |

首次安装包含源码下载和 npm 依赖安装两个步骤。手头只有 Quartz 压缩包时仍需要 npm 仓库或相应的 npm 缓存。校验失败时请核对[版本与预期摘要](../src/quartz/engine.mjs)，不要跳过检查。缓存不完整时先停止预览，移走报错中指定的引擎目录再重试。

## 运行检查

```sh
npm ci
npm run verify
```

`verify` 顺序执行以下检查。

1. `npm run typecheck` 在与构建一致的 Quartz 工作目录中校验 TypeScript。
2. `npm test` 创建临时站点，检查初始化保护、站内链接、空页转正文、附件隔离、配置、目录排序、预览和失败恢复。
3. `npm run build` 构建示例并检查最终 HTML。
4. `npm run test:package` 用 `npm pack` 打包，在临时项目中离线安装这个包，调用安装后的命令初始化和构建子路径站点。

修改 Markdown、配置、样式或页面组件后等待预览更新。修改 CLI、构建器或引擎加载逻辑后重启进程。

## 发布前

- 按[贡献指南](../CONTRIBUTING.md)做一次浏览器检查。核对示例内容、截图和更新记录，确认改变的行为都有测试。
- 检查 `package.json` 和锁文件的版本，执行 `npm pack --dry-run` 查看文件清单。执行 `npm run test:package -- --save` 保存通过测试的包。`release/`、缓存和 `dist/` 均不进入源码。
- 从干净的源码副本复跑 `npm ci` 和 `npm run verify`。更新 Quartz 时还需核对上游许可、下载地址、摘要、依赖锁文件和接口变化，使用新的空缓存复测。
- 仓库公开、示例部署和包分发为独立步骤。发布到公共包仓库前，先核实包名、仓库地址和发布权限。
