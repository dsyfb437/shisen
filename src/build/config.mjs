import { randomUUID } from "node:crypto"
import { existsSync } from "node:fs"
import { realpath, stat } from "node:fs/promises"
import { registerHooks } from "node:module"
import { isAbsolute, join, relative, sep } from "node:path"
import { pathToFileURL } from "node:url"

function webAddress(value, field) {
  try {
    const url = new URL(value)
    if (/^https?:\/\//i.test(value) && !url.username && !url.password) return url
  } catch {}
  throw Error(field + " 必须是无账号信息的 HTTP 或 HTTPS 网址")
}

export function sitePath(value, folder) {
  return (
    typeof value === "string" &&
    value.startsWith(folder + "/") &&
    !/[\\?#\0]/.test(value) &&
    value.split("/").every((segment) => segment && !segment.startsWith("."))
  )
}

// Resolve symlinks before reading anything intended for public output. The root
// passed by the CLI is already canonical, including on a junction-backed drive.
export async function siteFile(root, path) {
  const name = relative(root, path)
  if (!name || isAbsolute(name) || name.split(sep).some((s) => s.startsWith(".")))
    throw Error("只读取站点内的非隐藏文件 " + name)
  try {
    if ((await realpath(path)) !== path) throw Error("不读取符号链接 " + name)
    if (!(await stat(path)).isFile()) throw Error("需要文件 " + name)
  } catch (err) {
    if (err.code === "ENOENT") throw Error("缺少文件 " + name)
    throw err
  }
}

function navigationLink(item, field) {
  if (!item || typeof item.label !== "string" || !item.label.trim() || typeof item.url !== "string")
    throw Error(field + " 需要 label 和 url")
  if (sitePath(item.url, "notes") && item.url.endsWith(".md"))
    return { label: item.label, url: item.url }
  return { label: item.label, url: webAddress(item.url, field + ".url").href }
}

// Mounted sites follow the main site's deployment prefix. A remote companion
// needs its own explicit origin and a root URL, never a protocol-relative URL.
function companionSite(item, prefix) {
  if (item === undefined) return null
  if (!item || typeof item.label !== "string" || !item.label.trim() || typeof item.url !== "string")
    throw Error("companion 需要 label 和 url")
  const { label, url, search = false, footer = "{link}" } = item
  if (typeof search !== "boolean") throw Error("companion.search 应为布尔值")
  if (typeof footer !== "string" || footer.split("{link}").length !== 2)
    throw Error("companion.footer 中需要一个 {link}")
  if (/^(?:[\w-]+\/)+$/.test(url)) return { label, url: prefix + "/" + url, search, footer }
  const external = webAddress(url, "companion.url")
  if (external.search || external.hash || !external.pathname.endsWith("/"))
    throw Error("companion.url 应为以 / 结尾的站点根地址")
  return { label, url: external.href, search, footer }
}

function fileList(files = [], field, folder) {
  if (!Array.isArray(files) || files.some((name) => !sitePath(name, folder)))
    throw Error(field + " 需要 " + folder + "/ 下的文件路径数组")
  return [...new Set(files)]
}

export async function readConfig(root, { preview = false, port = 8787, base } = {}) {
  const file = join(root, "shisen.config.ts")
  let raw = {}
  if (existsSync(file)) {
    await siteFile(root, file)
    // The site's parent project may use CommonJS. Treat just the config
    // as ESM TypeScript, preserving normal resolution for everything it imports.
    // Consecutive reloads can share a millisecond, but must never share an ESM cache key.
    const target = pathToFileURL(file).href + "?v=" + randomUUID()
    const hooks = registerHooks({
      load(url, context, nextLoad) {
        return nextLoad(url, url === target ? { ...context, format: "module-typescript" } : context)
      },
    })
    try {
      raw = (await import(target)).default
    } catch (err) {
      throw Error("无法读取 shisen.config.ts，" + err.message, { cause: err })
    } finally {
      hooks.deregister()
    }
  }
  if (typeof raw === "function") raw = await raw({ preview, port, base })
  if (!raw || typeof raw !== "object" || Array.isArray(raw))
    throw Error("shisen.config.ts 应使用 export default 导出一个对象")
  for (const field of [
    "title",
    "subtitle",
    "signature",
    "previousStoragePrefix",
    "volumesTitle",
    "url",
    "repository",
    "branch",
    "logo",
    "linkColor",
    "darkLinkColor",
  ]) {
    if (raw[field] !== undefined && typeof raw[field] !== "string")
      throw Error(field + " 必须是字符串")
  }
  const address = webAddress(
    (!preview && process.env.SHISEN_SITE_URL) || raw.url || "https://localhost/",
    "url",
  )
  if (address.search || address.hash) throw Error("url 不能包含查询参数或片段")
  const path = base ?? (preview ? "/" : address.pathname)
  if (
    !/^\/(?:[\w.-]+\/)*[\w.-]*$/.test(path) ||
    path.split("/").some((s) => s === "." || s === "..")
  )
    throw Error("站点路径应以 / 开头，如 /shisen/")
  const prefix = path.replace(/\/+$/, "")
  if (raw.navigation !== undefined && !Array.isArray(raw.navigation))
    throw Error("navigation 必须是数组")
  const navigation = (raw.navigation || []).map((item, index) =>
    navigationLink(item, "navigation[" + index + "]"),
  )
  const volumesLink =
    raw.volumesLink === undefined ? null : navigationLink(raw.volumesLink, "volumesLink")
  const companion = companionSite(raw.companion, prefix)
  const siteAssets = fileList(raw.siteAssets, "siteAssets", "assets")
  for (const name of siteAssets) await siteFile(root, join(root, name))
  const previewPages = preview ? fileList(raw.previewPages, "previewPages", "example") : []
  if (previewPages.some((name) => !name.endsWith(".md")))
    throw Error("previewPages 只接受 Markdown 文件")
  if (raw.afterRender !== undefined && typeof raw.afterRender !== "function")
    throw Error("afterRender 需要一个函数")
  if (raw.repository) {
    const repo = webAddress(raw.repository, "repository")
    if (repo.search || repo.hash) throw Error("仓库网址不能包含查询参数或片段")
  }
  if (raw.logo) {
    if (!sitePath(raw.logo, "assets")) throw Error("图标请放在 assets/ 下")
    await siteFile(root, join(root, raw.logo))
  }
  const { linkColor = "#3059a0", darkLinkColor = "#88b2ff" } = raw
  for (const color of [linkColor, darkLinkColor])
    if (!/^#[0-9a-f]{6}$/i.test(color)) throw Error("链接颜色请使用六位十六进制色值")
  return {
    linkColor,
    darkLinkColor,
    root,
    preview,
    prefix,
    port,
    host: preview ? "127.0.0.1:" + port : address.host,
    title: raw.title || "Shisen",
    subtitle: raw.subtitle ?? "个人百科全书",
    signature: raw.signature || "",
    volumesTitle: raw.volumesTitle || "分册目录",
    navigation,
    volumesLink,
    companion,
    previousStoragePrefix: raw.previousStoragePrefix || "",
    siteAssets,
    previewPages,
    afterRender: raw.afterRender,
    logo: raw.logo || "",
    repository: raw.repository?.replace(/\/+$/, "") || "",
    branch: raw.branch || "main",
    scope: prefix + "/" + (raw.title || "Shisen"),
  }
}
