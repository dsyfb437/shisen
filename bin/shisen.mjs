#!/usr/bin/env node
import { parseArgs } from "node:util"
import { cp, mkdir, readFile, readdir, realpath, writeFile } from "node:fs/promises"
import { join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { build } from "../src/build/build.mjs"
import { serve } from "../src/build/serve.mjs"
import { readConfig } from "../src/build/config.mjs"

const help = `Shisen · Markdown 静态百科

  shisen init [目录] [--empty]        将示例复制到空目录，--empty 只建骨架
  shisen dev [目录] [--port 8787]     在本机预览，监听内容变化
  shisen check [目录]                 完整构建并校验，不写入 dist/
  shisen build [目录]                 校验成功后输出到站点目录下的 dist/

  --base /books/                     覆盖 dev、check 和 build 的站点路径
  -v, --version                      显示版本
  -h, --help                         显示帮助

省略目录时使用当前目录。仅在信任的站点中运行，shisen.config.ts 会作为代码执行。`

async function initialize(dest, empty) {
  await mkdir(dest, { recursive: true })
  if ((await readdir(dest)).some((name) => name !== ".git"))
    throw Error("目标目录不为空，未写入任何文件")
  const write = (path, text) => writeFile(join(dest, path), text, { flag: "wx" })
  if (empty) {
    await mkdir(join(dest, "notes"))
    await mkdir(join(dest, "assets"))
    await write("index.md", "# 我的百科\n")
    await write(
      "shisen.config.ts",
      'export default {\n  title: "我的百科",\n  subtitle: "个人百科全书",\n}\n',
    )
    // Keep the required directory when the empty starter is committed.
    await write("notes/.gitkeep", "")
  } else {
    const source = fileURLToPath(new URL("../example", import.meta.url))
    for (const name of ["shisen.config.ts", "index.md", "notes", "assets"]) {
      await cp(join(source, name), join(dest, name), {
        recursive: true,
        force: false,
        errorOnExist: true,
        verbatimSymlinks: true,
      })
    }
  }
  await write(".gitignore", "dist/\n.shisen-stage-*/\nnode_modules/\n.DS_Store\n.obsidian/\n")
  console.log(empty ? "已创建空白百科" : "已创建示例百科", dest)
  if (empty) console.log("在 notes/ 下新建第一篇 Markdown，开头写一级标题即可。")
}

async function main() {
  const {
    positionals: [command, directory = ".", ...extra],
    values,
  } = parseArgs({
    allowPositionals: true,
    options: {
      port: { type: "string" },
      base: { type: "string" },
      empty: { type: "boolean" },
      version: { type: "boolean", short: "v" },
      help: { type: "boolean", short: "h" },
    },
  })
  if (values.version) {
    const pkg = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"))
    return console.log("Shisen " + pkg.version)
  }
  if (!command || values.help || command === "help") return console.log(help)
  if (extra.length || !["init", "dev", "check", "build"].includes(command)) throw Error(help)
  if (values.port !== undefined && command !== "dev") throw Error("--port 仅用于 dev")
  if (values.empty && command !== "init") throw Error("--empty 仅用于 init")
  if (values.base !== undefined && command === "init") throw Error("init 不使用 --base")
  const dest = resolve(directory)
  if (command === "init") return initialize(dest, values.empty)
  const [major, minor] = process.versions.node.split(".").map(Number)
  if (major < 22 || (major === 22 && minor < 22) || major === 23)
    throw Error("请使用 Node.js 22.22+（22.x）或 24 及以上版本")
  const port = Number(values.port ?? 8787)
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error("无效端口")
  const root = await realpath(dest).catch((err) => {
    if (err.code === "ENOENT") throw Error("站点目录不存在 " + dest + "。可用 shisen init 创建。")
    throw err
  })
  const options = { preview: command === "dev", port, base: values.base }
  if (command === "dev") return serve(root, options)
  await build(await readConfig(root, options), command)
}
main().catch((err) => {
  console.error("Shisen ·", err.message)
  if (process.env.SHISEN_DEBUG) console.error(err.stack)
  process.exitCode = 1
})
