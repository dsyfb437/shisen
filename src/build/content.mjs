import { cp, lstat, mkdir, readFile, readdir, writeFile } from "node:fs/promises"
import { dirname, join, relative, resolve, sep } from "node:path"
import { dependency, quartzPaths, requireQuartz } from "../quartz/engine.mjs"
import { siteFile, sitePath } from "./config.mjs"

export async function list(dir) {
  return (await readdir(dir, { withFileTypes: true, recursive: true }))
    .filter((f) => f.isFile())
    .map((f) => join(f.parentPath, f.name))
    .sort()
}

const slash = (s) => s.split(sep).join("/")
const escape = (text) =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
const plain = (node) => node.value ?? node.children?.map(plain).join("") ?? node.alt ?? ""

async function asset(root, name, where, source) {
  try {
    if ((!sitePath(name, "assets") && !sitePath(name, "sources")) || /\.md$/i.test(name))
      throw Error("请将文章放在 notes/，其他附件放在 assets/ 或 sources/ 下 " + name)
    const file = join(root, name)
    await siteFile(root, file)
    await mkdir(dirname(where), { recursive: true })
    await cp(file, where)
  } catch (err) {
    throw Error(source + " → " + err.message, { cause: err })
  }
}

// Use Quartz's exact slug rules. Two source paths may otherwise silently write
// to the same public file, especially after switching between Windows and Linux.
function outputNames(slugifyFilePath) {
  const known = new Map()
  return (name) => {
    const slug = slugifyFilePath(name)
    const key = slug.normalize("NFC").toLowerCase()
    const previous = known.get(key)
    if (previous && previous !== name)
      throw Error("网址冲突 " + previous + " 和 " + name + " 都指向 /" + slug)
    known.set(key, name)
  }
}

function parseHeader(yaml, tree, source) {
  if (tree.children[0]?.type !== "yaml") return {}
  try {
    const meta = yaml.parse(tree.children[0].value) ?? {}
    if (typeof meta !== "object" || Array.isArray(meta)) throw Error("应填写键值对")
    return meta
  } catch (err) {
    throw Error(source + " 的 YAML 文件头有误，" + err.message, { cause: err })
  }
}

function placeholder(node, ids) {
  const label = plain(node).trim()
  const number = label.match(/^§?\s*(\d+(?:\.\d+)+)\s/)?.[1]
  const base = number ? "section-" + number : "pending-" + node.position.start.line
  let id = base,
    suffix = 1
  while (ids.has(id)) id = base + "-" + ++suffix
  ids.add(id)
  return '<span class="pending" title="待写" id="' + id + '">' + escape(label) + "</span>"
}

// Edit only parsed link ranges, leaving code samples, formatting and the
// original Markdown (including the local source viewer) intact.
export async function exportContent(config, input) {
  const { root } = config
  const [{ unified }, { default: markdown }, { default: frontmatter }, { visit }, paths] =
    await Promise.all([
      ...["unified", "remark-parse", "remark-frontmatter", "unist-util-visit"].map(dependency),
      quartzPaths(),
    ])
  const claim = outputNames(paths.slugifyFilePath)
  const parser = unified().use(markdown).use(frontmatter)
  const yaml = requireQuartz("yaml")
  const directory = join(root, "notes")
  if (!(await lstat(directory).catch(() => null))?.isDirectory())
    throw Error("站点根目录需要 notes/ 文件夹")
  const files = [
    join(root, "index.md"),
    ...config.previewPages.map((name) => join(root, name)),
    ...(await list(directory)).filter(
      (path) => path.endsWith(".md") && sitePath(slash(relative(root, path)), "notes"),
    ),
  ]
  const pages = new Map()
  for (const path of files) {
    await siteFile(root, path)
    claim(slash(relative(root, path)))
    const source = (await readFile(path, "utf8")).replace(/^\uFEFF/, "").trimEnd()
    pages.set(path, source)
  }
  if (!pages.get(files[0])) throw Error("首页 index.md 不能为空")
  const attachments = new Map()
  const errors = []
  const live = []
  for (const [src, body] of pages) {
    if (!body) continue
    const rel = slash(relative(root, src))
    const tree = parser.parse(body)
    const hasHeader = tree.children[0]?.type === "yaml"
    const fm = parseHeader(yaml, tree, rel)
    const heading = tree.children[hasHeader ? 1 : 0]
    const edits = []
    const ids = new Set()
    let headerEnd = 0
    if (heading?.type === "heading" && heading.depth === 1) {
      if (!fm.title) fm.title = plain(heading)
      headerEnd = heading.position.end.offset
      edits.push([0, headerEnd, "---\n" + yaml.stringify(fm) + "---\n"])
    }
    if (fm.illustration) {
      const name = fm.illustration
      if (!sitePath(name, "assets")) throw Error(rel + " 的 illustration 应从 assets/ 开始")
      await asset(root, name, join(input, "../quartz/static/figures", name), rel)
    }
    const definitions = new Map()
    visit(tree, "definition", (node) => {
      if (!definitions.has(node.identifier)) definitions.set(node.identifier, node.url)
    })
    visit(tree, ["link", "image", "linkReference", "imageReference", "text", "html"], (node) => {
      const where = rel + ":" + node.position.start.line
      if (node.type === "text" || node.type === "html") {
        if (/(?:file:\/\/|(?:^|[\s(])[a-z]:[\\/]|\/mnt\/[a-z]\/)/im.test(node.value))
          errors.push(where + " 包含本机路径")
        return
      }
      if (node.position.start.offset < headerEnd) return
      const url = node.url ?? definitions.get(node.identifier)
      if (!url || /^(https?:|mailto:|tel:|#|\/\/)/i.test(url)) return
      let path
      try {
        path = decodeURIComponent(url.split(/[?#]/)[0])
      } catch {
        errors.push(where + " 无效链接编码 " + url)
        return
      }
      if (/^(?:[a-z][\w+.-]*:|\/)|[\\\0]/i.test(path)) {
        errors.push(where + " 请使用相对路径 " + url)
        return
      }
      const target = resolve(dirname(src), path)
      const name = slash(relative(root, target))
      if (pages.has(target)) {
        if (pages.get(target)) return
        edits.push([node.position.start.offset, node.position.end.offset, placeholder(node, ids)])
      } else if (sitePath(name, "assets") || sitePath(name, "sources")) {
        claim(name)
        attachments.set(name, where)
      } else {
        errors.push(where + " → " + url)
      }
    })
    let text = body
    for (const [from, to, value] of edits.sort((a, b) => b[0] - a[0]))
      text = text.slice(0, from) + value + text.slice(to)
    const dest = join(input, rel)
    await mkdir(dirname(dest), { recursive: true })
    await writeFile(dest, text + "\n")
    live.push(rel)
  }
  for (const item of [...config.navigation, config.volumesLink].filter(Boolean)) {
    if (item.url.startsWith("notes/") && !pages.get(join(root, item.url)))
      errors.push("shisen.config.ts 导航未指向有效页面 " + item.url)
  }
  if (errors.length) throw Error(errors.join("\n"))
  for (const [name, where] of attachments) await asset(root, name, join(input, name), where)
  console.log(
    "页面",
    live.length,
    "· 待写",
    pages.size - live.length,
    "· 引用附件",
    attachments.size,
  )
  return live
}
