import type { PageFrame, PageFrameProps } from "./quartz/components/frames"
import type { QuartzPluginData as Note } from "./quartz/plugins/vfile"
import { pathToRoot, resolveRelative, simplifySlug } from "./quartz/util/path"
import type { Root } from "hast"
import {
  aliases,
  catalogue,
  displayTitle,
  localizeFootnotes,
  outline,
  tagged,
  title,
} from "./catalogue"
import settings from "./home.json"

type SiteLink = { label: string; url: string }
const home: Omit<typeof settings, "navigation" | "volumesLink" | "companion" | "siteAssets"> & {
  navigation: SiteLink[]
  volumesLink: SiteLink | null
  companion: (SiteLink & { search: boolean; footer: string }) | null
  siteAssets: string[]
} = settings

const icons = {
  menu: "M3 5h18M3 12h18M3 19h18",
  search: "M17 10a7 7 0 1 0-14 0 7 7 0 1 0 14 0Zm-2 5 6 6",
  close: "m5 5 14 14M5 19 19 5",
  glasses:
    "M10 14a4 4 0 1 0-8 0 4 4 0 1 0 8 0Zm12 0a4 4 0 1 0-8 0 4 4 0 1 0 8 0Zm-12 0q2-2 4 0M2 14 5 5h2m15 9-3-9h-2",
  list: "M2 5h2M2 12h2M2 19h2M8 5h14M8 12h14M8 19h14",
  book: "M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1Zm0 0v14",
  expand: "M3 8h13v12H3zM8 5V3h13v12h-2",
}
function Icon({ name, size = 20 }: { name: keyof typeof icons; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.9"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <path d={icons[name]} />
    </svg>
  )
}
function Chevron() {
  return (
    <svg width="12" height="8" viewBox="0 0 12 8" aria-hidden="true">
      <path d="m1 1.5 5 5 5-5" stroke="currentColor" fill="none" stroke-width="1.6" />
    </svg>
  )
}
const options = [
  ["size", "文本", ["small", "小"], ["standard", "标准"], ["large", "大"]],
  ["width", "宽度", ["standard", "标准"], ["wide", "宽"]],
  ["tone", "颜色", ["auto", "自动"], ["light", "浅色"], ["dark", "深色"]],
] as const
function Appearance() {
  return (
    <aside class="appearance" id="appearance" aria-label="外观">
      <div class="cap">
        外观{" "}
        <button data-hide="rail" aria-label="隐藏外观">
          隐藏
        </button>
      </div>
      {options.map(([name, label, ...items]) => (
        <fieldset key={name}>
          <legend>{label}</legend>
          {items.map(([value, caption]) => (
            <label key={value}>
              <input
                type="radio"
                name={name}
                value={value}
                checked={value === "standard" || value === "auto"}
              />
              {caption}
            </label>
          ))}
        </fieldset>
      ))}
    </aside>
  )
}
const encodedPath = (path: string) => path.split(/[\\/]/).map(encodeURIComponent).join("/")
const onGitHub = (path: string) =>
  home.repository + "/blob/" + encodedPath(home.branch) + "/" + encodedPath(path)
const fragment = (id: string) => "#" + encodeURIComponent(id)

function render({ componentData: data, pageBody: Content }: PageFrameProps) {
  const { fileData: note, allFiles, cfg } = data
  const slug = note.slug!
  const root = slug === "404" ? home.prefix : pathToRoot(slug)
  const href = (other: Note) =>
    slug === "404" ? root + "/" + simplifySlug(other.slug!) : resolveRelative(slug, other.slug!)
  const asset = (file: string) => root + "/static/" + file
  const atHome = slug === "index"
  localizeFootnotes(data.tree as Root)
  const toc = outline(data.tree as Root)
  const sample = tagged(note, "样稿")
  const { directories, entries, byPath, incomingTo, parentOf, isEntry } = catalogue(allFiles)
  const topics = directories.filter((d) => !d.volume)
  const volumes = directories.filter((d) => d.volume)
  const parents = parentOf(note)
  const incoming = incomingTo(note)
  const directory = directories.find((d) => d.note.slug === slug)
  const source =
    (home.preview || home.repository) &&
    slug !== "404" &&
    note.relativePath &&
    (home.preview
      ? asset("markdown/" + encodedPath(note.relativePath) + ".txt")
      : onGitHub(note.relativePath))
  // Each article publishes only its own metadata. The output auditor collects
  // it into Quartz's shared search index alongside rendered section anchors.
  const record =
    !atHome && slug !== "404" && !sample
      ? {
          title: title(note),
          label: displayTitle(note),
          url: home.prefix + "/" + simplifySlug(slug),
          slug,
          aliases: aliases(note),
          entry: isEntry(note),
          directory: Boolean(directory),
          kind: directory
            ? directory.volume
              ? home.volumesTitle
              : "专题"
            : parents.map((d) => title(d.note)).join(" / "),
        }
      : undefined
  const highlight = home.navigation[0]
  const navHref = (url: string) => {
    if (/^https?:\/\//.test(url)) return url
    const target = byPath.get(url)
    if (!target) throw new Error("导航链接没有对应页面 " + url)
    return href(target)
  }
  function DirectoryLinks() {
    return (
      <>
        {directories.map((d) => (
          <a key={d.note.slug} href={href(d.note)}>
            {title(d.note)}
          </a>
        ))}
      </>
    )
  }
  const random = entries.some((f) => f.slug !== slug) && (
    <button class="random" data-random>
      随机<span class="random-label">条目</span>
    </button>
  )
  const homeLink = !atHome && (
    <a class="tofront" href={root + "/"}>
      首页
    </a>
  )
  const { companion, volumesLink } = home
  const extraLink = companion && (
    <a class={atHome ? "companion" : undefined} href={companion.url}>
      {companion.label}
    </a>
  )
  const [before, after] = companion?.footer.split("{link}") || []
  const siteAssets = (home.siteAssets || []).map((name) =>
    asset("site/" + encodedPath(name.slice("assets/".length))),
  )
  const header = (
    <header class="header">
      <button
        class="ic menu-key"
        aria-controls="main-menu"
        aria-expanded="false"
        aria-label="主菜单"
        data-menu
      >
        <Icon name="menu" size={23} />
      </button>
      <div id="main-menu" class="primary popup" hidden>
        {directories.length > 0 && <div class="group-title">目录</div>}
        {homeLink}
        {slug === "404" && <button data-index>条目索引</button>}
        {random}
        <DirectoryLinks />
        <div class="group-title">记录</div>
        <button data-history>阅读历史</button>
        {home.repository && (
          <a href={home.repository + "/commits/" + encodedPath(home.branch) + "/"}>全站修订</a>
        )}
        {(home.repository || companion || home.navigation.length > 1) && (
          <div class="group-title">站点</div>
        )}
        {extraLink}
        {home.navigation.slice(1).map((item) => (
          <a key={item.url} href={navHref(item.url)}>
            {item.label}
          </a>
        ))}
        {home.repository && <a href={home.repository}>GitHub 仓库</a>}
      </div>
      <a class="site" href={root + "/"} aria-label={cfg.pageTitle + " 首页"}>
        <img src={asset("icon.png")} width="48" height="48" alt="" />
        <span class="logotype">
          {cfg.pageTitle}
          {home.subtitle && <small>{home.subtitle}</small>}
        </span>
      </a>
      <button class="ic lens" aria-label="打开搜索">
        <Icon name="search" />
      </button>
      <form class="lookup" role="search">
        <label>
          <Icon name="search" size={17} />
          <input
            type="search"
            aria-label="搜索条目"
            placeholder="搜索条目"
            autocomplete="off"
            aria-controls="matches"
          />
        </label>
        <button class="go" type="submit">
          搜索
        </button>
        <div id="matches" class="matches popup" hidden />
      </form>
      <button class="ic shut-search" aria-label="关闭搜索">
        <Icon name="close" />
      </button>
      <button class="ic glasses" data-show="rail" aria-label="显示外观" aria-controls="appearance">
        <Icon name="glasses" size={22} />
      </button>
      <nav class="headnav" aria-label="站点导航">
        {homeLink}
        {random}
        {atHome && extraLink}
        {highlight && <a href={navHref(highlight.url)}>{highlight.label}</a>}
      </nav>
    </header>
  )
  function Tabs() {
    return (
      <nav class="tabs" aria-label="页面导航">
        <a href={atHome ? "#shelves" : "#article"} aria-current="page">
          {atHome ? "首页" : directory ? (directory.volume ? home.volumesTitle : "专题") : "条目"}
        </a>
        <button data-index>条目索引</button>
        {!atHome && (
          <div class="related">
            <button class="more" data-menu aria-controls="incoming" aria-expanded="false">
              链入页面 <span>({incoming.length})</span>
              <Chevron />
            </button>
            <div id="incoming" class="related-list popup" hidden>
              {incoming.length ? (
                incoming.map((item) => (
                  <a href={href(item)} key={item.slug}>
                    {item.slug === "index" ? "首页" : title(item)}
                  </a>
                ))
              ) : (
                <span class="message">暂无链入页面</span>
              )}
            </div>
          </div>
        )}
        {!atHome && (
          <button class="more" data-menu aria-controls="tools" aria-expanded="false" hidden>
            工具
            <Chevron />
          </button>
        )}
        <div class="tools" id="tools">
          {source && (
            <a href={source} data-source>
              查看源代码
            </a>
          )}
          {!atHome && (
            <button id="read-mode" aria-pressed="false">
              专注阅读
            </button>
          )}
        </div>
      </nav>
    )
  }
  function Lesson({ page }: { page: Note }) {
    const [, number, name] = title(page).match(/^(\d+(?:\.\d+)+)\s+(.+)$/) || []
    return (
      <div class="lesson">
        {number && <span class="chapter">§ {number}</span>}
        <a href={href(page)}>{name || title(page)}</a>
      </div>
    )
  }
  function Homepage() {
    const others = entries
      .filter((f) => !parentOf(f).length)
      .sort((a, b) => title(a).localeCompare(title(b), "zh-CN"))
    return (
      <main class="shisen-home">
        <Tabs />
        <header class="masthead">
          <div class="title-line">
            <span class="ornament" aria-hidden="true" />
            <h1>{cfg.pageTitle}</h1>
            <span class="ornament" aria-hidden="true" />
          </div>
          <div class="byline">
            {home.signature && <span class="signature">{home.signature}</span>}
            <span class="tally">
              <button data-index>{entries.length} 篇条目</button>
            </span>
          </div>
        </header>
        <div id="shelves" class="shelves">
          {!directories.length && !entries.length && <p>暂无条目</p>}
          {(topics.length > 0 || others.length > 0) && (
            <div class="subjects">
              {topics.map(({ note: topic, groups }) => (
                <section key={topic.slug}>
                  <div class="headrow">
                    <h2>{title(topic)}</h2>
                    <a href={href(topic)}>专题总览</a>
                  </div>
                  {groups
                    .filter((g) => g.items.length)
                    .map((group) => (
                      <div class="subjectgroup" key={group.id}>
                        {group.name && <h3>{group.name}</h3>}
                        <ul>
                          {group.items.map(({ note: item, caption, section }) => (
                            <li key={item.slug} class="note">
                              <a href={href(item)}>{displayTitle(item)}</a>
                              {section ? (
                                <a
                                  class="caption"
                                  href={href(item) + fragment(section)}
                                  aria-label={displayTitle(item) + "，" + caption}
                                >
                                  {caption}
                                </a>
                              ) : caption ? (
                                <span class="caption">{caption}</span>
                              ) : null}
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                </section>
              ))}
              {others.length > 0 && (
                <section>
                  <div class="headrow">
                    <h2>{topics.length ? "其他条目" : "条目"}</h2>
                  </div>
                  <ul>
                    {others.map((item) => (
                      <li key={item.slug}>
                        <a href={href(item)}>{title(item)}</a>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>
          )}
          {volumes.length > 0 && (
            <section class="syllabus">
              <div class="headrow">
                <h2>{home.volumesTitle}</h2>
              </div>
              {volumes.map(({ note: volume, groups }, i) => {
                const chapters = groups.filter((g) => g.id)
                return (
                  <div class="subject-row" key={volume.slug}>
                    <div class="volume-name">
                      <a href={href(volume)}>{title(volume)}</a>
                      {chapters.length > 0 && (
                        <button
                          aria-expanded="false"
                          data-toggle
                          aria-controls={"volume-" + i}
                          aria-label={title(volume) + "，" + chapters.length + " 章"}
                        >
                          <span>{chapters.length} 章</span>
                          <Chevron />
                        </button>
                      )}
                    </div>
                    <div class="lessons">
                      {groups.flatMap((group) =>
                        group.items.map((i) => <Lesson key={i.note.slug} page={i.note} />),
                      )}
                    </div>
                    <ul id={"volume-" + i} class="chlist" hidden>
                      {groups.map((group) => (
                        <li key={group.id}>
                          {group.id && <a href={href(volume) + fragment(group.id)}>{group.name}</a>}
                          {group.items.map((i) => (
                            <Lesson key={i.note.slug} page={i.note} />
                          ))}
                        </li>
                      ))}
                    </ul>
                  </div>
                )
              })}
              {volumesLink && (
                <div class="resource-row">
                  <a href={navHref(volumesLink.url)}>
                    <Icon name="book" size={17} />
                    {volumesLink.label}
                  </a>
                </div>
              )}
            </section>
          )}
        </div>
        <footer class="bottom-strip">
          {companion ? (
            <span>
              {before}
              <a href={companion.url}>{companion.label}</a>
              {after}
            </span>
          ) : (
            <span>由 Shisen 构建</span>
          )}
          <a href="#top">回到页首</a>
        </footer>
      </main>
    )
  }
  function Outline() {
    return (
      <nav id="outline" class="contents" aria-label="本页目录">
        <div class="cap">
          目录{" "}
          <button data-hide="toc" aria-label="隐藏目录">
            隐藏
          </button>
        </div>
        <div class="chapters">
          <a href="#top" aria-current="location">
            序言
          </a>
          {toc.map((h, i) => (
            <div key={h.id}>
              <div class="group-label">
                {h.children.length > 0 && (
                  <button
                    class="disclose"
                    data-toggle
                    aria-controls={"subtoc-" + i}
                    aria-expanded="true"
                    aria-label={"展开或折叠" + h.name}
                  >
                    <Chevron />
                  </button>
                )}
                <a href={fragment(h.id)}>{h.name}</a>
              </div>
              {h.children.length > 0 && (
                <div class="subtoc" id={"subtoc-" + i}>
                  {h.children.map((child) => (
                    <a href={fragment(child.id)} key={child.id}>
                      {child.name}
                    </a>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      </nav>
    )
  }
  function Illustration() {
    const image = note.frontmatter?.illustration
    if (typeof image !== "string" || !image) return null
    const description = String(note.frontmatter?.figureCaption || title(note))
    return (
      <figure class="illustration">
        <button class="enlarge" data-enlarge aria-label={"放大插图 · " + description}>
          <img src={asset("figures/" + encodedPath(image))} alt={description} />
        </button>
        <figcaption>
          {description}
          <button data-enlarge aria-label="放大插图">
            <Icon name="expand" size={15} />
          </button>
        </figcaption>
      </figure>
    )
  }
  function Reading() {
    return (
      <main class="main-area">
        <div class="heading">
          {toc.length > 0 && (
            <button
              class="ic open-toc"
              data-show="toc"
              aria-label="显示目录"
              aria-controls="outline"
            >
              <Icon name="list" />
            </button>
          )}
          <h1>{title(note)}</h1>
        </div>
        <Tabs />
        <div class="entry" id="article">
          <div class="origin">
            出自 <a href={root + "/"}>{cfg.pageTitle}</a>
            {sample ? <span>· 样稿</span> : tagged(note, "待核对") ? <span>· 待核对</span> : null}
            <a class="back" hidden />
          </div>
          <Illustration />
          <Content {...data} />
          {parents.map(({ note: dir, groups }) => {
            const visible = groups.filter((g) => g.items.length)
            if (visible.reduce((n, g) => n + g.items.length, 0) < 2) return null
            return (
              <details class="series" open key={dir.slug}>
                <summary>{title(dir)}</summary>
                {visible.map((g) => (
                  <div key={g.id}>
                    <b>{g.name || title(dir)}</b>
                    <span>
                      {g.items.map(({ note: item }) =>
                        item.slug === slug ? (
                          <strong key={item.slug}>{displayTitle(item)}</strong>
                        ) : (
                          <a key={item.slug} href={href(item)}>
                            {displayTitle(item)}
                          </a>
                        ),
                      )}
                    </span>
                  </div>
                ))}
              </details>
            )
          })}
          {parents.length > 0 && (
            <div class="categories">
              分类
              {parents.map(({ note: dir }) => (
                <span key={dir.slug}>
                  <a href={href(dir)}>{title(dir)}</a>
                </span>
              ))}
            </div>
          )}
        </div>
        <footer class="bottom-strip">
          <a href={root + "/"}>首页</a>
          <a href="#top">回到页首</a>
        </footer>
      </main>
    )
  }

  const missing = slug === "404"
  return (
    <div
      class="book"
      id="top"
      style={{ "--link": "light-dark(" + home.linkColor + "," + home.darkLinkColor + ")" }}
      data-record={record && JSON.stringify(record)}
      data-scope={home.scope}
      data-previous-storage={home.previousStoragePrefix || undefined}
      data-companion={companion?.search ? companion.url : undefined}
      data-companion-label={companion?.search ? companion.label : undefined}
      data-view={atHome || missing ? "home" : "entry"}
      data-toc={toc.length ? "shown" : "hidden"}
    >
      {siteAssets
        .filter((src) => src.endsWith(".css"))
        .map((href) => (
          <link key={href} rel="stylesheet" href={href} />
        ))}
      {header}
      <div class="workspace">
        {atHome ? (
          <Homepage />
        ) : missing ? (
          <main>
            <h1>找不到这一页</h1>
            <a href={root + "/"}>回到首页</a>
          </main>
        ) : (
          <>
            {toc.length > 0 && <Outline />}
            <Reading />
          </>
        )}
        <Appearance />
      </div>
      <dialog aria-labelledby="dialog-title">
        <div class="dialog-head">
          <h2 id="dialog-title" />
          <button class="ic" aria-label="关闭">
            <Icon name="close" />
          </button>
        </div>
        <div class="dialog-body" />
      </dialog>
      <aside class="peek" hidden />
      <script defer src={asset("book.js")} />
      {siteAssets
        .filter((src) => src.endsWith(".js"))
        .map((src) => (
          <script key={src} defer src={src} />
        ))}
    </div>
  )
}
export const book: PageFrame = { name: "shisen", render }
