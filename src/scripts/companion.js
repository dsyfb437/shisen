// This is a separate, optional catalogue. Results never join local history,
// random navigation, title counts, or page previews. No query goes over the wire.
export async function loadCompanion(base, normalize, score) {
  const response = await fetch(base + "static/contentIndex.json", {
    credentials: "omit",
    referrerPolicy: "no-referrer",
    signal: AbortSignal.timeout(10000),
  })
  if (!response.ok) throw Error("无法读取附属站点索引")
  const index = await response.json()
  if (!index || typeof index !== "object" || Array.isArray(index)) throw Error("无效的索引")
  const pages = []
  for (const [slug, page] of Object.entries(index)) {
    // Never follow an arbitrary URL from a third-party index, even a record.url.
    if (!slug.startsWith("notes/") || typeof page?.title !== "string") continue
    const parts = slug.split("/")
    if (parts.some((part) => !part || part.startsWith(".") || /[\\\0]/.test(part))) continue
    const aliases = page.record?.aliases ?? page.aliases
    const names = [page.title, ...(Array.isArray(aliases) ? aliases : [])]
    pages.push({
      title: page.title,
      keys: names.filter((name) => typeof name === "string").map(normalize),
      text: typeof page.content === "string" ? normalize(page.content) : "",
      url: base + parts.map(encodeURIComponent).join("/"),
    })
  }
  return (q) => {
    const hits = []
    for (const page of pages) {
      let rank = 0
      for (const key of page.keys) rank = Math.max(rank, score(key, q))
      if (!rank && page.text.includes(q)) rank = 1
      if (rank) hits.push({ title: page.title, url: page.url, rank })
    }
    return hits.sort((a, b) => b.rank - a.rank)
  }
}
