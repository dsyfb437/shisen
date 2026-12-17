# 安装与部署

## 从源码运行

要求 Node.js 22.22 以上的 22.x 版本或 24 及以上版本、npm 10.9.2 及以上版本、curl 和 tar。下面的命令在 Shisen 源码根目录运行。Windows 可用 PowerShell，或在 WSL 中完成整套操作。

```sh
npm ci
node bin/shisen.mjs --version
node bin/shisen.mjs init ../my-wiki --empty
node bin/shisen.mjs dev ../my-wiki
```

如果 Node.js 和 npm 安装在 WSL 内，可以直接从 Windows 的源码目录启动示例。

```powershell
wsl.exe --exec bash -lc "npm ci && npm run dev"
```

默认地址是 [127.0.0.1:8787](http://127.0.0.1:8787/)。可以用 `--port 8788` 更换端口。预览只监听本机，修改文件后等待终端提示更新，再刷新浏览器。原始 Markdown 可以在本机预览中查看。

如果想直接读示例，运行 `npm run dev`。命令 `npm run check` 和 `npm run build` 也都以 `example/` 为目标。使用自己的内容目录时，给 CLI 明确传入目录。

## 从本地安装包运行

如果手中已有 `shisen-0.1.0.tgz`，可以单独建一个工具目录，把安装包放在里面。以下命令在工具目录执行。

```sh
npm init -y
npm install --save-dev ./shisen-0.1.0.tgz
npm exec --offline -- shisen --version
npm exec --offline -- shisen init ../my-wiki --empty
npm exec -- shisen dev ../my-wiki
```

已有站点时跳过 `init`。运行 `npm exec -- shisen build ../my-wiki` 即可构建。使用本地安装包不依赖同名的 npm 公共包。第一次构建仍需要准备 Quartz，在已有缓存的机器上可以离线运行。

从源码制作这个安装包时，先运行 `npm run verify`，再运行 `npm run test:package -- --save`。已验证的压缩包和 SHA-256 校验文件会放在 `release/`。详见[开发说明](development.md)。

## 站点地址和子路径

将目标地址写入站点的 `shisen.config.ts`。

```ts
export default {
  title: "纸上天文台",
  url: "https://example.org/sky/",
}
```

```sh
node bin/shisen.mjs dev ../my-wiki --base /sky/
node bin/shisen.mjs check ../my-wiki
node bin/shisen.mjs build ../my-wiki
```

先在 [127.0.0.1:8787/sky/](http://127.0.0.1:8787/sky/) 查看效果，按 `Ctrl+C` 结束预览，再执行后两条命令。`check` 完整构建到临时目录。`build` 也会执行相同检查，成功后更新 `../my-wiki/dist/`。

- `dev` 默认从 `/` 开始。`check` 和 `build` 默认使用 `url` 中的路径。`--base` 可以显式覆盖路径。
- CI 可以设置完整的 `SHISEN_SITE_URL`，其优先级高于配置的 `url`，只对 `check` 和 `build` 生效。正式构建时请提供实际网址，以便生成网页分享信息。
- 仅将 `dist/` 的内容放到对应路径。服务器需要支持把 `/notes/example` 映射到 `/notes/example.html`，并把未找到的请求交给 `404.html`。直接双击本地 HTML 文件无法完整测试导航和搜索。
- `dist/` 由 Shisen 管理，重建会替换其中的所有内容。没有生成标记的同名目录会保留。请勿把手工维护的文件放进产物目录。

## GitHub Pages

源码中的 [Pages 工作流](../.github/workflows/pages.yml) 使用 GitHub 返回的站点地址构建 `example/`，只上传 `example/dist/`，由单独的部署任务发布。日常的推送和拉取请求只做[验证](../.github/workflows/ci.yml)。

1. 在自己的仓库中打开 **Settings → Pages**，将发布来源设为 **GitHub Actions**。
2. 确认工作流已经位于默认分支。在 **Actions → Publish example** 中选择 **Run workflow**。
3. 部署成功后打开该次运行给出的地址。检查首页、中文条目、搜索、章节跳转、插图和不存在的地址。

如果内容和生成器放在同一仓库的不同目录（例如 `site/`），把构建命令换成 `node bin/shisen.mjs build site`，同时把上传路径换成 `site/dist`。如果在独立内容仓库内安装 CLI，提交安装包和锁文件以供 `npm ci` 重建，把构建命令换成 `npm exec -- shisen build .`，上传路径换成 `dist`。

部署前确认仓库本身的可见性。即使某个附件不会进入站点，只要文件提交到了公开仓库，别人仍然可以从仓库读取。

参阅 GitHub 的[自定义 Pages 工作流](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)与[发布来源配置](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)。
