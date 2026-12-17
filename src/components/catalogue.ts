import type { QuartzPluginData as Note } from "./quartz/plugins/vfile"
import type { Element, Root } from "hast"
import { visit } from "unist-util-visit"
import { simplifySlug } from "./quartz/util/path"

export const title = (note: Note) => String(note.frontmatter?.title || note.slug)
export const tagged = (note: Note, tag: string) => !!note.frontmatter?.tags?.includes(tag)
export const aliases = (note: Note): string[] =>
  Array.isArray(note.frontmatter?.aliases) ? note.frontmatter.aliases.map(String) : []
export const displayTitle = (note: Note) => {
  const name = title(note)
  const short = name.replace(/（[A-Za-z]+ [A-Za-z ]+）$/, "")
  return aliases(note).includes(short) ? short : name
}
function text(node: Element) {
  let s = ""
  visit(node, "text", (child) => {
    s += child.value
  })
  return s.trim()
}

// remark-rehype emits English footnote labels independent of the site locale.
export function localizeFootnotes(tree: Root) {
  if (!tree) return
  visit(tree, "element", (node) => {
    if (node.properties.id === "footnote-label" && node.children[0]?.type === "text") {
      node.children[0].value = "注释"
      node.properties.dataHeading = "注释"
    }
    if (node.properties.dataFootnoteBackref != null) node.properties.ariaLabel = "返回正文"
  })
}

interface Heading {
  name: string
  id: string
}
export function outline(tree: Root) {
  const sections: (Heading & { children: Heading[] })[] = []
  if (!tree) return sections
  visit(tree, "element", (node) => {
    if (!/^h[23]$/.test(node.tagName) || !node.properties.id) return
    const heading = { name: text(node), id: String(node.properties.id) }
    if (node.tagName === "h3" && sections.length) sections.at(-1)!.children.push(heading)
    else sections.push({ ...heading, children: [] })
  })
  return sections
}

type Item = { note: Note; caption: string; section?: string }
type Group = Heading & { items: Item[] }

// Quartz has resolved relative Markdown links by this point. Traverse the actual
// directory in reading order, preserving headings even in a still-empty course.
function groups(directory: Note, entries: Map<string, Note>) {
  const groups: Group[] = [{ id: "", name: "", items: [] }]
  const seen = new Set<Note>()
  if (!directory.htmlAst) return []
  visit(directory.htmlAst, "element", (node) => {
    if (node.tagName === "h2") {
      groups.push({ id: String(node.properties.id || ""), name: text(node), items: [] })
    }
    if (node.tagName !== "a") return
    const target = node.properties.dataSlug ?? node.properties["data-slug"]
    const item = entries.get(String(target))
    if (!item || seen.has(item)) return
    seen.add(item)
    const explicit = node.properties.title || item.frontmatter?.caption
    const heading = outline(item.htmlAst as Root).find(
      (h) =>
        h.name.length <= 20 &&
        !/^(概述|简介|背景|引言|目录|参见|参考资料|参考文献|相关条目|注释|Footnotes)$/.test(h.name),
    )
    groups.at(-1)!.items.push({
      note: item,
      caption: String(explicit || heading?.name || ""),
      section: explicit ? undefined : heading?.id,
    })
  })
  return groups.filter((g) => g.name || g.items.length)
}

const isVolume = (note: Note) => tagged(note, "分册") || tagged(note, "课程")

function compileCatalogue(files: Note[]) {
  const index = files.find((file) => file.slug === "index")
  const pages = files.filter(
    (f) => f.slug && f.slug !== "index" && f.slug !== "404" && !tagged(f, "样稿"),
  )
  const lookup = new Map<string, Note>(pages.map((f) => [simplifySlug(f.slug!), f]))
  const roots = (index?.links || [])
    .map((slug) => lookup.get(slug))
    .filter((f): f is Note => !!f && (tagged(f, "专题") || isVolume(f)))
  const rootSet = new Set(roots)
  const entries = pages.filter((f) => !rootSet.has(f) && !tagged(f, "随笔"))
  const bySlug = new Map<string, Note>(entries.map((f) => [simplifySlug(f.slug!), f]))
  const directories = [...rootSet].map((note) => ({
    note,
    volume: isVolume(note),
    groups: groups(note, bySlug),
  }))
  const parents = new Map<string, typeof directories>()
  for (const dir of directories) {
    for (const group of dir.groups) {
      for (const item of group.items) {
        const slug = item.note.slug!
        if (!parents.has(slug)) parents.set(slug, [])
        parents.get(slug)!.push(dir)
      }
    }
  }
  const incoming = new Map<string, Note[]>()
  for (const page of files) {
    if (!page.slug || tagged(page, "样稿")) continue
    for (const slug of new Set(page.links)) {
      if (slug === simplifySlug(page.slug)) continue
      if (!incoming.has(slug)) incoming.set(slug, [])
      incoming.get(slug)!.push(page)
    }
  }
  const incomingTo = (page: Note) => incoming.get(simplifySlug(page.slug!)) || []
  const parentOf = (page: Note) => parents.get(page.slug!) || []
  const isEntry = (page: Note) => bySlug.has(simplifySlug(page.slug!))
  const byPath = new Map(pages.map((f) => [String(f.relativePath).replaceAll("\\", "/"), f]))
  return { directories, entries, byPath, incomingTo, parentOf, isEntry }
}

// One immutable input snapshot per Quartz build. A rebuild receives new file data.
const catalogues = new WeakMap<Note, ReturnType<typeof compileCatalogue>>()
export function catalogue(files: Note[]) {
  const key = files[0]
  if (!key) return compileCatalogue(files)
  let result = catalogues.get(key)
  if (!result) {
    result = compileCatalogue(files)
    catalogues.set(key, result)
  }
  return result
}
