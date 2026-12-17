import assert from "node:assert/strict"
import { once } from "node:events"
import { access, mkdir, mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises"
import { createServer } from "node:http"
import { tmpdir } from "node:os"
import { join } from "node:path"
import test from "node:test"
import { runInNewContext } from "node:vm"
import { build } from "../src/build/build.mjs"
import { readConfig } from "../src/build/config.mjs"
import { startPreview } from "../src/build/serve.mjs"
import { loadCompanion } from "../src/scripts/companion.js"

async function site(t) {
  const dir = await realpath(await mkdtemp(join(tmpdir(), "shisen-site-")))
  t.after(() => rm(dir, { recursive: true, force: true, maxRetries: 3 }))
  return dir
}

test("an opt-in migration copies valid preferences once and keeps rollback data", async () => {
  const prelude = await readFile(new URL("../src/scripts/migrate.js", import.meta.url), "utf8")
  const current = "shisen:/手册:"
  const data = new Map([
    ["v1.history", JSON.stringify([10, null, ...Array.from({ length: 54 }, (_, n) => "p" + n)])],
    ["v1.size", '"large"'],
    ["v1.tone", '"dark"'],
    ["v1.width", '"invalid"'],
    ["v1.toc", "{bad-json"],
    ["v1.rail", "false"],
    ["v1.other", "1"],
    [current + "tone", '"light"'],
  ])
  const book = {
    dataset: { previousStorage: "v1.", scope: "/手册" },
    querySelectorAll: () => [
      { name: "size", value: "large" },
      { name: "tone", value: "dark" },
    ],
  }
  const run = (store) =>
    runInNewContext(prelude, {
      document: { querySelector: () => book },
      localStorage: store,
    })
  const storage = { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) }
  run(storage)
  assert.equal(JSON.parse(data.get(current + "history")).length, 50)
  assert.equal(JSON.parse(data.get(current + "history"))[0], "p0")
  assert.equal(data.get(current + "size"), '"large"')
  assert.equal(data.get("v1.size"), '"large"')
  assert.equal(data.get(current + "tone"), '"light"')
  assert.equal(data.get(current + "rail"), "false")
  for (const key of ["width", "toc", "other"]) assert(!data.has(current + key))
  data.set("v1.rail", "true")
  run(storage)
  assert.equal(data.get(current + "rail"), "false")
  assert.doesNotThrow(() =>
    run({
      getItem: () => {
        throw Error("blocked")
      },
    }),
  )
})

test("companion search fetches only the static index and confines result URLs to its site", async (t) => {
  const paths = []
  const server = createServer((req, res) => {
    paths.push(req.url)
    if (req.url !== "/v1/static/contentIndex.json") {
      res.writeHead(404)
      return res.end()
    }
    res.end(
      JSON.stringify({
        index: { title: "写作" },
        "tags/news": { title: "写作" },
        "notes/../outside": { title: "写作" },
        "notes/\\other": { title: "写作" },
        "notes/missing-title": { content: "写作" },
        "notes/文 章": { title: "导航", content: "写作" },
        "notes/书#1": {
          title: "写作",
          record: { aliases: ["notes"], url: "https://elsewhere.invalid/" },
        },
      }),
    )
  })
  server.listen(0, "127.0.0.1")
  await once(server, "listening")
  t.after(() => new Promise((resolve) => server.close(resolve)))
  const base = "http://127.0.0.1:" + server.address().port + "/v1/"
  const search = await loadCompanion(
    base,
    (s) => s.toLowerCase(),
    (s, q) => (s === q ? 2 : 0),
  )
  const items = search("写作")
  assert.deepEqual(
    items.map((n) => n.title),
    ["写作", "导航"],
  )
  assert.equal(items[0].url, base + "notes/" + encodeURIComponent("书#1"))
  assert.equal(search("notes")[0].title, "写作")
  assert.equal(search("missing").length, 0)
  assert.deepEqual(paths, ["/v1/static/contentIndex.json"])
  await assert.rejects(loadCompanion(base + "missing/"), /无法读取/)
})

test("invalid mounting paths and asset lists fail early", async (t) => {
  // Read each new configuration even if all writes land in one clock tick.
  t.mock.method(Date, "now", () => 1_700_000_000_000)
  const dir = await site(t)
  for (const url of [
    "../old/",
    "//example.org/",
    "old/../",
    "javascript:alert(1)",
    "https://u@example.org/",
    "old#foo",
  ]) {
    await writeFile(
      join(dir, "shisen.config.ts"),
      "export default " + JSON.stringify({ companion: { label: "旧站", url } }),
    )
    await assert.rejects(readConfig(dir), /companion/)
  }
  for (const options of [
    { siteAssets: ["assets/../secret"] },
    { previewPages: ["notes/secret.md"] },
    { companion: { label: "旧站", url: "edition/", footer: "missing the link" } },
    { companion: { label: "旧站", url: "edition/", search: 1 } },
    { volumesLink: { url: "//example.org", label: "附件" } },
    { afterRender: true },
  ]) {
    await writeFile(join(dir, "shisen.config.ts"), "export default " + JSON.stringify(options))
    await assert.rejects(
      readConfig(dir, { preview: true }),
      /siteAssets|previewPages|companion|volumesLink|afterRender/,
    )
  }
  await writeFile(
    join(dir, "shisen.config.ts"),
    'export default {companion:{label:"副刊",url:"https://example.org/journal/"}}',
  )
  const { companion } = await readConfig(dir, { base: "/book/" })
  assert.equal(companion.url, "https://example.org/journal/")
  assert.equal(companion.search, false)
})

test(
  "mounted tree stays separate, respects the base path, and survives a failed rebuild",
  { timeout: 90000 },
  async (t) => {
    const dir = await site(t)
    const write = (name, value) => writeFile(join(dir, name), value)
    const read = (name) => readFile(join(dir, "dist", name), "utf8")
    for (const folder of ["notes", "example", "assets"]) await mkdir(join(dir, folder))
    await write("index.md", "# 手册\n\n[读本Ⅰ](notes/volumeI.md)")
    await write(
      "notes/volumeI.md",
      "---\ntitle: 读本Ⅰ\naliases: [读本I]\ntags: [课程]\n---\n# 读本Ⅰ\n\n## 第一章 纸张\n\n- [1.1 书页](书页.md)",
    )
    await write("notes/书页.md", "# 书页\n\n见目录。")
    await write("example/样稿.md", "---\ntags: [样稿]\n---\n# 试读\n\n仅本地查看。")
    await write("assets/版 面.css", "body{margin:auto}")
    await write("assets/plot.js", "void 0")
    await write("assets/private.txt", "never copy")
    await write("assets/preview.js", "void 1")
    const config = `import {mkdir,writeFile} from "node:fs/promises"
import {join} from "node:path"
export default ({preview})=>({
  title: "手册", url:"https://example.org/read/",
  companion:{label:"副刊",url:"v1/",search:true,footer:"前往{link}查阅。"},
  volumesLink:{label:"材料",url:"notes/书页.md"},
  previousStoragePrefix:"v1.",
  siteAssets:["assets/版 面.css","assets/plot.js",...(preview?["assets/preview.js"]:[])],
  previewPages:["example/样稿.md"],
  async afterRender({out,prefix}){
    if(prefix!=="/read") throw Error("wrong prefix")
    await mkdir(join(out,"v1/static"),{recursive:true})
    await writeFile(join(out,"v1/index.html"),"<title>other</title>")
    await writeFile(join(out,"v1/static/contentIndex.json"),'{"notes/旧文":{"title":"旧文"}}')
  },
})`
    await write("shisen.config.ts", config)
    await build(await readConfig(dir), "build")
    const home = await read("index.html")
    assert.match(home, /data-companion="\/read\/v1\/"/)
    assert.match(home, /data-previous-storage="v1\."/)
    assert.match(home, /1 篇条目/)
    assert.match(home, /材料/)
    assert.match(home, /分册目录/)
    // The public URL follows the filename. Keep the authored Roman numeral in every label.
    assert.match(home, /href="\.\/notes\/volumei">读本Ⅰ<\/a>/)
    assert.match(home, /aria-label="读本Ⅰ，1 章"/)
    const volume = JSON.parse(await read("static/contentIndex.json"))["notes/volumei"]
    assert.equal(volume.title, "读本Ⅰ")
    assert.deepEqual(volume.record.aliases, ["读本I"])
    assert.match(home, /前往<a href="\/read\/v1\/">副刊<\/a>查阅。/)
    assert.match(home, /static\/site\/plot.js/)
    assert.match(home, /static\/site\/%E7%89%88%20%E9%9D%A2.css/)
    assert.equal(await read("static/site/版 面.css"), "body{margin:auto}")
    assert.match(await read("static/companion.js"), /loadCompanion/)
    assert.match(await read("static/book.js"), /previousStorage/)
    assert.doesNotMatch(await read("static/contentIndex.json"), /旧文|试读/)
    for (const name of [
      "example/样稿.html",
      "static/markdown",
      "static/site/preview.js",
      "static/site/private.txt",
    ])
      await assert.rejects(access(join(dir, "dist", name)))
    await write(
      "shisen.config.ts",
      config.replace("v1/static/contentIndex.json", "v1/static/missing.json"),
    )
    await assert.rejects(build(await readConfig(dir), "build"), /副刊.*不可用/)
    assert.equal(await read("index.html"), home)
    await write("shisen.config.ts", config)
    const probe = createServer()
    probe.listen(0, "127.0.0.1")
    await once(probe, "listening")
    const { port } = probe.address()
    await new Promise((resolve) => probe.close(resolve))
    const { url, close } = await startPreview(dir, { preview: true, port, base: "/read/" })
    try {
      const get = (path) => fetch(new URL(path, url), { redirect: "manual" })
      const redirected = await get("v1?query=yes")
      assert.equal(redirected.status, 308)
      assert.equal(redirected.headers.get("location"), "/read/v1/?query=yes")
      assert.match(await (await get("v1/")).text(), /other/)
      assert.match(await (await get("example/样稿")).text(), /仅本地查看/)
      assert.match(await (await get("")).text(), /static\/site\/preview.js/)
      assert.equal((await get("static/contentIndex.json")).status, 200)
    } finally {
      await close()
    }
  },
)
