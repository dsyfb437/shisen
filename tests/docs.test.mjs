import test from "node:test"
import assert from "node:assert/strict"
import { access, readFile } from "node:fs/promises"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { bootstrap, dependency } from "../src/quartz/engine.mjs"

const root = fileURLToPath(new URL("../", import.meta.url))
const docs = [
  "README.md",
  "README.en.md",
  "SECURITY.md",
  "THIRD_PARTY_NOTICES.md",
  "CONTRIBUTING.md",
  "CHANGELOG.md",
  "docs/configuration.md",
  "docs/deployment.md",
  "docs/development.md",
]
test("local links and screenshots in the source distribution resolve", async () => {
  await bootstrap()
  const [{ unified }, { default: markdown }, { visit }] = await Promise.all(
    ["unified", "remark-parse", "unist-util-visit"].map(dependency),
  )
  const parser = unified().use(markdown)
  const missing = []
  // A guide copied or updated for a later release must name the packable version.
  const { version } = JSON.parse(await readFile(join(root, "package.json"), "utf8"))
  assert(
    (await readFile(join(root, "docs/deployment.md"), "utf8")).includes(
      "shisen-" + version + ".tgz",
    ),
  )
  for (const name of docs) {
    const file = join(root, name)
    const tree = parser.parse(await readFile(file, "utf8"))
    const references = []
    visit(tree, ["image", "link", "definition"], ({ url }) => {
      if (url && !/^(https?:|#)/.test(url)) references.push(url)
    })
    for (const url of references) {
      const target = resolve(dirname(file), decodeURIComponent(url.split("#")[0]))
      if (!target.startsWith(root)) missing.push(name + " → " + url)
      else await access(target).catch(() => missing.push(name + " → " + url))
    }
  }
  assert.deepEqual(missing, [])
})
