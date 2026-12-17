import { statSync } from "node:fs"
import { readFile, writeFile } from "node:fs/promises"
import { join, relative, sep } from "node:path"
import { dependency, quartzPaths } from "../quartz/engine.mjs"

// Check Quartz's actual output as well as Markdown, including the custom home and navigation.
export async function audit(out, html, prefix = "", live = []) {
  const [{ fromHtml }, { visit }, { slugifyFilePath }] = await Promise.all([
    dependency("hast-util-from-html"),
    dependency("unist-util-visit"),
    quartzPaths(),
  ])
  const indexPath = join(out, "static/contentIndex.json")
  const index = JSON.parse(await readFile(indexPath, "utf8"))
  const errors = new Set(),
    links = [],
    ids = new Map()
  for (const file of html) {
    const path = "/" + relative(out, file).split(sep).join("/")
    const root = fromHtml(await readFile(file, "utf8"))
    const base = "http://localhost" + prefix + encodeURI(path)
    const anchors = new Set()
    const page = index[path.slice(1).replace(/\.html$/, "")]
    if (page) page.sections = []
    const lines = page ? "\n" + page.content + "\n" : ""
    let cursor = 0
    ids.set(path, anchors)
    visit(root, "element", (node) => {
      const { href, src, id } = node.properties
      if (page && id) {
        // Use the rendered anchor, not a second implementation of Quartz's slug rules.
        // An article can mention a forthcoming chapter many times. Only its
        // directory declares a pending section; prose remains ordinary full text.
        const pending = page.record?.directory && node.properties.className?.includes("pending")
        const name = pending ? node.children[0]?.value : node.properties.dataHeading
        if (name) {
          let start = lines.indexOf(
            "\n" + (id === "footnote-label" ? "Footnotes" : name) + "\n",
            cursor,
          )
          if (start < 0 && pending) {
            const inline = lines.indexOf(name, cursor)
            if (inline > 0) start = inline - 1
          }
          if (start >= 0) {
            page.sections.push({ id, name, start, ...(pending && { pending: true }) })
            cursor = start + name.length
          }
        }
      }
      if (node.properties.dataRecord && id === "top") {
        const record = JSON.parse(String(node.properties.dataRecord))
        if (!page || record.slug !== path.slice(1, -5) || ["404", "index"].includes(record.slug))
          errors.add(path + " 的条目索引与页面不符")
        else page.record = record
      }
      const { dataMmlNode, fill, stroke } = node.properties
      if (
        dataMmlNode === "merror" ||
        (dataMmlNode === "mtext" &&
          fill === "red" &&
          stroke === "red" &&
          node.children[0]?.properties?.dataC === "5C")
      )
        errors.add(path + " 存在公式错误，检查括号和未定义的命令")
      if (id && anchors.has(id)) errors.add(path + " 重复锚点 #" + id)
      if (id) anchors.add(id)
      const link = node.tagName === "a" || node.tagName === "link" ? href : src
      if (!link || typeof link !== "string" || /^(https?:|mailto:|tel:|data:|\/\/)/.test(link))
        return
      try {
        const url = new URL(link, base)
        const dest = decodeURIComponent(url.pathname)
        if (
          url.origin !== "http://localhost" ||
          dest.includes("\\") ||
          dest.split("/").includes("..") ||
          (prefix && !dest.startsWith(prefix + "/"))
        )
          errors.add(path + " → " + link + " 超出站点路径")
        else links.push([path, dest.slice(prefix.length), decodeURIComponent(url.hash.slice(1))])
      } catch {
        errors.add(path + " → " + link + " 链接编码无效")
      }
    })
  }
  for (const name of live) {
    const slug = slugifyFilePath(name)
    if (!ids.has("/" + slug + ".html") || !Object.hasOwn(index, slug))
      errors.add(name + " 未正确生成页面或索引")
  }
  const targets = new Map()
  for (const [source, path, hash] of links) {
    const dest = path.endsWith("/")
      ? path + "index.html"
      : ids.has(path + ".html")
        ? path + ".html"
        : path
    if (!targets.has(dest))
      targets.set(
        dest,
        ids.has(dest) || statSync(join(out, dest), { throwIfNoEntry: false })?.isFile(),
      )
    if (!targets.get(dest) || (hash && ids.has(dest) && !ids.get(dest).has(hash)))
      errors.add(source + " → " + path + (hash ? "#" + hash : ""))
  }
  if (
    !ids.has("/index.html") ||
    !(await readFile(join(out, "index.html"), "utf8")).includes("shisen-home")
  )
    throw Error("未生成 Shisen 首页")
  if (errors.size) throw Error("站点校验失败\n" + [...errors].join("\n"))
  await writeFile(indexPath, JSON.stringify(index))
  console.log("校验通过 · " + html.length + " 页 · " + links.length + " 个站内链接与资源")
}
