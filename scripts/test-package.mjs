import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { bootstrap } from "../src/quartz/engine.mjs"

await bootstrap()
const root = fileURLToPath(new URL("../", import.meta.url))
const temp = await mkdtemp(join(tmpdir(), "shisen-package-"))
const env = { ...process.env, npm_config_offline: "true", npm_config_update_notifier: "false" }
delete env.SHISEN_SITE_URL
const client = join(temp, "consumer")
const site = join(client, "新 站点")
function npm(cwd, ...args) {
  if (!process.env.npm_execpath) throw Error("请使用 npm run test:package")
  return execFileSync(process.execPath, [process.env.npm_execpath, ...args], {
    cwd,
    env,
    encoding: "utf8",
  })
}
try {
  // npm 10/11 return an array. npm 12 keys the result by package name.
  const packed = JSON.parse(
    npm(root, "pack", "--ignore-scripts", "--json", "--pack-destination", temp),
  )
  const [pack] = Object.values(packed)
  assert.equal(pack?.name, "shisen", "未找到 Shisen 安装包")
  const tarball = join(temp, pack.filename)
  const files = new Set(pack.files.map((f) => f.path))
  for (const name of [
    "LICENSE",
    "THIRD_PARTY_NOTICES.md",
    "docs/Quartz-LICENSE.txt",
    "src/styles/mark.svg",
    "src/scripts/companion.js",
    "src/scripts/migrate.js",
    "bin/shisen.mjs",
    "example/notes/跨专题索引.md",
  ])
    assert(files.has(name), "打包遗漏 " + name)
  for (const file of files) {
    assert.match(
      file,
      /^(?:bin\/|src\/|example\/|docs\/|package\.json$|README(?:\.en)?\.md$|(?:CONTRIBUTING|SECURITY|CHANGELOG)\.md$|LICENSE$|THIRD_PARTY_NOTICES\.md$)/,
    )
    assert.doesNotMatch(
      file,
      /(?:^|\/)(?:\.|node_modules\/|dist\/|sources\/)|\.(?:log|pdf|zip|tgz|map)$/i,
    )
  }
  assert(pack.unpackedSize < 512 * 1024, "发现意外的大文件")
  await mkdir(client)
  await writeFile(
    join(client, "package.json"),
    JSON.stringify({ name: "shisen-consumer", private: true, type: "commonjs" }),
  )
  npm(client, "install", "--ignore-scripts", "--no-audit", "--no-fund", "--no-save", tarball)
  const cli = (...args) => npm(client, "exec", "--offline", "--", "shisen", ...args)
  assert.equal(cli("--version").trim(), "Shisen " + pack.version)
  cli("init", site)
  assert.equal(await readFile(join(site, "notes/跨专题索引.md"), "utf8"), "")
  cli("build", site, "--base", "/books/")
  const index = JSON.parse(await readFile(join(site, "dist/static/contentIndex.json"), "utf8"))
  assert.equal(index["notes/超文本"].record.url, "/books/notes/超文本")
  assert(index["notes/编写与编排"].sections.some((s) => s.pending))
  assert.match(await readFile(join(site, "dist/404.html"), "utf8"), /href="\/books\/"/)
  const hash = createHash("sha256")
    .update(await readFile(tarball))
    .digest("hex")
  console.log(
    "安装包已通过离线安装与独立构建",
    pack.filename,
    pack.size + " B",
    files.size + " 个文件",
  )
  console.log("SHA-256", hash)
  if (process.argv.includes("--save")) {
    const out = join(root, "release", pack.filename)
    await mkdir(dirname(out), { recursive: true })
    await copyFile(tarball, out)
    await writeFile(out + ".sha256", hash + "  " + pack.filename + "\n")
  }
} finally {
  await rm(temp, { recursive: true, force: true, maxRetries: 3 })
}
