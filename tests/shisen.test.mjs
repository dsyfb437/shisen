import test from "node:test"
import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { createServer } from "node:http"
import { once } from "node:events"
import { setTimeout as pause } from "node:timers/promises"
import { startPreview } from "../src/build/serve.mjs"
import {
  access,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  realpath,
  rm,
  symlink,
  writeFile,
} from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { fileURLToPath } from "node:url"

delete process.env.SHISEN_SITE_URL
const bin = fileURLToPath(new URL("../bin/shisen.mjs", import.meta.url))
const read = (dir, file) => readFile(join(dir, file), "utf8")
function cli(...args) {
  const result = spawnSync(process.execPath, [bin, ...args], { encoding: "utf8" })
  assert.ifError(result.error)
  return result
}
function ok(...args) {
  const result = cli(...args)
  assert.equal(result.status, 0, result.stdout + result.stderr)
}
async function fixture(t) {
  const dir = await realpath(await mkdtemp(join(tmpdir(), "shisen-")))
  t.after(() => rm(dir, { recursive: true, force: true }))
  return dir
}

test("init copies the example once, without build output", async (t) => {
  const dir = await fixture(t)
  ok("init", dir)
  assert(!(await readdir(dir)).includes("dist"))
  assert.equal(await read(dir, "notes/跨专题索引.md"), "")
  await writeFile(join(dir, "index.md"), "# 私人草稿")
  assert.notEqual(cli("init", dir).status, 0)
  assert.equal(await read(dir, "index.md"), "# 私人草稿")
})

test("static site, section links, draft promotion, backreferences and isolated assets", async (t) => {
  const dir = await fixture(t)
  ok("init", dir)
  await mkdir(join(dir, "sources"))
  await writeFile(join(dir, "sources/unlinked.txt"), "not for publication")
  await writeFile(
    join(dir, "notes/书签.md"),
    "# 书签\n\n[直达小节](超文本.md#阅读路径)\n\n另见[索引](跨专题索引.md)。\n\n- [2.2 跨专题索引](跨专题索引.md)\n\n`[示例](未写.md)`",
  )
  ok("build", dir, "--base", "/demo/")
  const dist = join(dir, "dist")
  const home = await read(dist, "index.html")
  assert.match(home, /11 篇条目/)
  assert.doesNotMatch(home, /data-notes|data-record/)
  assert.match(home, /其他条目/)
  assert.match(await read(dist, "404.html"), /href="\/demo\/">回到首页/)
  assert.match(await read(dist, "notes/超文本.html"), /id="incoming"[^]*?>书签<\/a>/)
  assert.match(await read(dist, "notes/超文本.html"), />注释<\/a>/)
  assert.match(await read(dist, "notes/插图与公式.html"), /mjx-container/)
  await access(join(dist, "assets/paths.svg"))
  for (const path of [
    "sources/unlinked.txt",
    "notes/跨专题索引.html",
    "static/markdown",
    "shisen.config.ts",
  ])
    await assert.rejects(access(join(dist, path)))
  const index = () => read(dist, "static/contentIndex.json").then(JSON.parse)
  const data = await index()
  assert.equal(Object.values(data).filter((p) => p.record?.entry).length, 11)
  assert.deepEqual(data["notes/超文本"].record.aliases, ["Hypertext"])
  assert.equal(data["notes/超文本"].record.url, "/demo/notes/超文本")
  assert.equal(data["notes/编写与编排"].record.kind, "使用手册")
  assert.match(await read(dist, "notes/编写与编排.html"), /aria-current="page">使用手册</)
  assert.equal(data["notes/编写与编排"].record.directory, true)
  assert.equal(data["notes/书签"].record.directory, false)
  assert.match(data["notes/书签"].content, /索引/)
  assert(!data["notes/书签"].sections.some((s) => s.pending))
  const pending = data["notes/编写与编排"].sections.filter((s) => s.pending)
  assert.deepEqual(
    pending.map((s) => s.id),
    ["section-2.2"],
  )
  await writeFile(join(dir, "notes/跨专题索引.md"), "# 2.2 跨专题索引\n\n[超文本](超文本.md)")
  ok("build", dir)
  assert.match(await read(dist, "index.html"), /12 篇条目/)
  assert((await index())["notes/跨专题索引"])
  assert(!(await index())["notes/编写与编排"].sections.some((s) => s.pending))
  const bad = join(dir, "notes/书签.md")
  await writeFile(bad, "# 书签\n\n[坏链接](超文本.md#不存在的标题)")
  const failed = cli("build", dir)
  assert.notEqual(failed.status, 0)
  assert.match(failed.stderr, /不存在的标题/)
  assert.match(await read(dist, "index.html"), /12 篇条目/)
  await writeFile(bad, "# 书签\n\n[坏链接](不存在的页面.md)")
  assert.match(cli("check", dir).stderr, /书签\.md:3 → 不存在的页面.md/)
})

test("a minimal site needs neither configuration nor any directory pages", async (t) => {
  const dir = await fixture(t)
  await mkdir(join(dir, "notes"))
  await writeFile(join(dir, "index.md"), "# 百科\n")
  await writeFile(join(dir, "notes/纸张.md"), "# 纸张\n\n纸张是书写材料。")
  ok("check", dir)
  await assert.rejects(access(join(dir, "dist")))
  await mkdir(join(dir, "dist"))
  await writeFile(join(dir, "dist/manual.txt"), "keep this")
  assert.match(cli("build", dir).stderr, /未覆盖/)
  assert.equal(await read(dir, "dist/manual.txt"), "keep this")
})

test("CLI rejects misapplied options and corrupt source archives without writing a site", async (t) => {
  const dir = await fixture(t)
  assert.match(cli("--version").stdout, /^Shisen \d+\.\d+\.\d+/)
  assert.match(cli("-h").stdout, /--empty/)
  for (const args of [
    ["init", dir, "--port", "1234"],
    ["dev", dir, "--port", "0"],
    ["build", dir, "--empty"],
    ["check", dir, "--base", "/a/../b/"],
  ]) {
    assert.notEqual(cli(...args).status, 0)
  }
  assert.deepEqual(await readdir(dir), [])
  const file = join(dir, "invalid.tgz")
  await writeFile(file, "untrusted content")
  const result = spawnSync(process.execPath, [bin, "check", dir], {
    encoding: "utf8",
    env: { ...process.env, SHISEN_CACHE_DIR: join(dir, "cache"), SHISEN_QUARTZ_ARCHIVE: file },
  })
  assert.notEqual(result.status, 0)
  assert.match(result.stderr, /校验失败，未解压/)
  assert.deepEqual(await readdir(join(dir, "cache")), [])
})

test("empty starter, Git preservation, and a first article without any configuration changes", async (t) => {
  const dir = await fixture(t)
  await mkdir(join(dir, ".git"))
  await writeFile(join(dir, ".git/HEAD"), "keep")
  ok("init", dir, "--empty")
  assert.equal(await read(dir, ".git/HEAD"), "keep")
  assert.deepEqual(await readdir(join(dir, "notes")), [".gitkeep"])
  await writeFile(join(dir, "package.json"), '{"private":true,"type":"commonjs"}')
  ok("build", dir)
  assert.match(await read(dir, "dist/index.html"), /暂无条目/)
  await writeFile(join(dir, "notes/第一篇.md"), "# 第一篇\n\n第一行。")
  ok("build", dir)
  const home = await read(dir, "dist/index.html")
  assert.match(home, /1 篇条目/)
  assert.match(home, /第一篇/)
  assert.doesNotMatch(home, /data-record|超文本与写作|暂无条目/)
})

test("multiple directories preserve first mention, section order, and Unicode paths", async (t) => {
  const dir = await fixture(t)
  ok("init", dir, "--empty")
  await mkdir(join(dir, "notes/装订"))
  await mkdir(join(dir, "sources"))
  const write = (path, text) => writeFile(join(dir, path), text)
  await write(
    "shisen.config.ts",
    'export default {title:"纸本", url:"https://example.org/read/", repository:"https://github.com/example/book", branch:"docs/main", navigation:[{label:"书",url:"notes/装订/第一 册.md"}]}',
  )
  await write("index.md", "# 纸本\n\n[排版](notes/排版.md)\n\n[印刷](notes/印刷.md)")
  await write(
    "notes/排版.md",
    "---\ntags: [专题]\n---\n# 排版\n\n## 甲\n\n[末页](末页.md) [书](装订/第一%20册.md)\n\n## 乙\n\n[另见](末页.md)",
  )
  await write("notes/印刷.md", "---\ntags: [专题]\n---\n# 印刷\n\n## 丙\n\n[书](装订/第一%20册.md)")
  await write(
    "notes/装订/第一 册.md",
    "# 书\n\n[参考][a]\n\n[a]: ../末页.md#阅读\n\n[附件](../../sources/纸%20张.txt)",
  )
  await write("notes/末页.md", "# 末页\n\n## 阅读\n\n正文\n\n## 阅读\n\n下文")
  await write("sources/纸 张.txt", "referenced")
  ok("build", dir)
  const home = await read(dir, "dist/index.html")
  assert.match(home, /2 篇条目/)
  assert.match(home, /<h3>甲<\/h3>[^]*?>末页<\/a>[^]*?>书<\/a>/)
  assert.doesNotMatch(home, /<h3>乙<\/h3>/)
  const index = JSON.parse(await read(dir, "dist/static/contentIndex.json"))
  assert.equal(index["notes/装订/第一-册"].record.kind, "排版 / 印刷")
  assert.deepEqual(
    index["notes/末页"].sections.map((s) => s.id),
    ["阅读", "阅读-1"],
  )
  const article = await read(dir, "dist/notes/装订/第一-册.html")
  assert.match(article, /github\.com\/example\/book\/blob\/docs\/main\/notes\//)
  assert.match(article, /href="\.\.\/末页#阅读"/)
  assert.match(article, /class="categories"[^]*?>排版<\/a>[^]*?>印刷<\/a>/)
  assert.equal(await read(dir, "dist/sources/纸-张.txt"), "referenced")
})

test("invalid configuration, ambiguous paths and missing references report the source", async (t) => {
  const dir = await fixture(t)
  ok("init", dir, "--empty")
  const write = (path, text) => writeFile(join(dir, path), text)
  const rejects = (pattern) => {
    const result = cli("check", dir)
    assert.notEqual(result.status, 0)
    assert.match(result.stderr, pattern)
  }
  for (const value of [
    { logo: "assets/../private.svg" },
    { navigation: [null] },
    { navigation: [{ label: "x", url: "notes/absent.md" }] },
    { url: "file:///tmp/" },
    { linkColor: "red" },
  ]) {
    await write("shisen.config.ts", "export default " + JSON.stringify(value))
    rejects(/图标|navigation|导航|url|颜色/)
  }
  await write("shisen.config.ts", "export default {}")
  await write("notes/甲.md", "# 甲\n\n[图](../assets/missing.png)")
  rejects(/甲\.md:3 → 缺少文件 assets[\\/]missing.png/)
  await write("notes/甲.md", "# 甲\n\n[隐藏](../assets/.private.txt)")
  rejects(/\.private/)
  await write("notes/甲.md", "# 甲\n\n[原稿](../../outside.pdf)")
  rejects(/outside\.pdf/)
  const outside = await fixture(t)
  await writeFile(join(outside, "secret.txt"), "private")
  await symlink(outside, join(dir, "assets/external"), "junction")
  await write("notes/甲.md", "# 甲\n\n[外部](../assets/external/secret.txt)")
  rejects(/不读取符号链接/)
  await write("notes/甲.md", "---\ntags: [\n---\n# 甲")
  rejects(/甲.md 的 YAML/)
  await write("notes/甲.md", "# 甲\n\n$$\\notACommand{1}$$")
  rejects(/公式错误/)
  await write("notes/课 程.md", "# 课 程")
  await write("notes/课-程.md", "# 课-程")
  rejects(/网址冲突.*课 程.*课-程/)
  await assert.rejects(access(join(dir, "dist")))
})

test(
  "preview keeps the previous revision on failure, then recovers on edit",
  { timeout: 90000 },
  async (t) => {
    const dir = await fixture(t)
    ok("init", dir, "--empty")
    const file = join(dir, "notes/草纸.md")
    await writeFile(file, "# 草纸\n\n原文")
    const probe = createServer()
    probe.listen(0, "127.0.0.1")
    await once(probe, "listening")
    const { port } = probe.address()
    await new Promise((resolve) => probe.close(resolve))
    const { url, close } = await startPreview(dir, { preview: true, port, base: "/demo/" })
    t.after(close)
    const get = async (path) => {
      const result = await fetch(new URL(path, url))
      assert.equal(result.status, 200, path)
      return result.text()
    }
    assert.match(await get(""), /1 篇条目/)
    assert.equal(await get("static/markdown/notes/草纸.md.txt"), "# 草纸\n\n原文")
    assert.match(await get("notes/草纸"), /原文/)
    const missing = await fetch(new URL("notes/不存在", url))
    assert.equal(missing.status, 404)
    assert.match(await missing.text(), /找不到这一页/)
    await writeFile(file, "# 草纸\n\n[断链](缺页.md)")
    await pause(1850)
    assert.match(await get("notes/草纸"), /原文/)
    await writeFile(file, "# 草纸\n\n修订后的条目")
    const until = Date.now() + 30000
    while (!(await get("notes/草纸")).includes("修订后的条目")) {
      assert(Date.now() < until, "预览没有刷新")
      await pause(200)
    }
    await assert.rejects(access(join(dir, "dist")))
  },
)
