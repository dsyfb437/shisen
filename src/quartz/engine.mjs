// The pinned upstream tree stays pristine. Each build gets its own frame,
// config, content and output, sharing only the installed dependencies.
import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import { existsSync } from "node:fs"
import { cp, mkdir, mkdtemp, readFile, rename, rm, symlink, writeFile } from "node:fs/promises"
import { createRequire } from "node:module"
import { homedir } from "node:os"
import { join, resolve } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

export const version = "5.5.0"
const sha256 = "165c81c35d4ec9c3a163ccce1aada77a8e0f239a8eb49ca46d8dc8f35f3a7c48"
const release = "quartz-" + version

// GHSA-3924-r96c-gp9w. Quartz 5.5.0 locks 11.0.9. The fixed release
// uses the same dependencies and is within Quartz's declared ^11.0.5.
const minimatch = {
  version: "11.0.10",
  resolved: "https://registry.npmjs.org/minimatch/-/minimatch-11.0.10.tgz",
  integrity:
    "sha512-L3/cjhQ5E6lft0VCp/2mO3Ic74RnutKy3rz7iGwp/6w1hKcO262g2rbfacFyw6eBig5OdI0nu5PpuA0/WQs9Tw==",
}
const revision = createHash("sha256")
  .update(sha256 + JSON.stringify(minimatch))
  .digest("hex")

async function patchLockfile(directory) {
  const file = join(directory, "package-lock.json")
  const lock = JSON.parse(await readFile(file, "utf8"))
  const entry = lock.packages["node_modules/minimatch"]
  if (entry?.version !== "11.0.9") throw Error("Quartz 依赖已变化，请复核 minimatch 补丁")
  Object.assign(entry, minimatch)
  await writeFile(file, JSON.stringify(lock, null, 2) + "\n")
}
const source = fileURLToPath(new URL("../", import.meta.url))
export const cache = resolve(
  process.env.SHISEN_CACHE_DIR ||
    join(process.env.XDG_CACHE_HOME || join(homedir(), ".cache"), "shisen"),
)
// A workspace can be shared between a Windows editor and a Linux builder.
// npm's native dependencies cannot.
const engine = join(
  cache,
  [release, revision.slice(0, 12), process.platform, process.arch].join("-"),
)
export const requireQuartz = createRequire(join(engine, "package.json"))
export const dependency = (name) => import(pathToFileURL(requireQuartz.resolve(name)).href)
// The path utilities expose an import-only entry point. Use the pinned copy that
// Quartz itself uses, so validation follows the same filename normalization.
export const quartzPaths = () =>
  import(pathToFileURL(join(engine, "node_modules/@quartz-community/utils/dist/path.js")).href)
const ready = () =>
  [
    ".shisen-ready",
    "quartz/bootstrap-cli.mjs",
    "node_modules/esbuild/package.json",
    "node_modules/sharp/package.json",
  ].every((file) => existsSync(join(engine, file)))

function run(exe, args, cwd, message = "Quartz 构建失败") {
  try {
    execFileSync(exe, args, { cwd, stdio: "inherit" })
  } catch (err) {
    throw Error(message + (err.code === "ENOENT" ? "，未找到 " + exe : ""), { cause: err })
  }
}

async function getSource(folder) {
  const archive = join(folder, "source.tar.gz")
  const local = process.env.SHISEN_QUARTZ_ARCHIVE
  if (local) await cp(resolve(local), archive)
  else
    run(
      "curl",
      [
        "-q",
        "-fsSL",
        "--retry",
        "2",
        "--connect-timeout",
        "20",
        "--max-time",
        "180",
        "https://codeload.github.com/jackyzha0/quartz/tar.gz/refs/tags/v" + version,
        "-o",
        "source.tar.gz",
      ],
      folder,
      "下载 Quartz 失败。请检查网络，或用 SHISEN_QUARTZ_ARCHIVE 指定本地发行归档",
    )
  const checksum = createHash("sha256")
    .update(await readFile(archive))
    .digest("hex")
  if (checksum !== sha256)
    throw Error("Quartz 归档校验失败，未解压。预期 SHA-256 " + sha256 + "，实际 " + checksum)
  run("tar", ["-xzf", "source.tar.gz"], folder, "无法解压 Quartz 发行归档")
}

function install(folder) {
  // Explicitly include the upstream build tools even under NODE_ENV=production.
  const args = [
    "ci",
    "--include=dev",
    "--include=optional",
    "--ignore-scripts",
    "--no-audit",
    "--no-fund",
    "--prefer-offline",
  ]
  const message = "安装 Quartz 依赖失败，请检查 npm 版本、网络和上方的 npm 日志"
  if (process.env.npm_execpath?.endsWith("npm-cli.js")) {
    run(process.execPath, [process.env.npm_execpath, ...args], folder, message)
  } else if (process.platform === "win32") {
    run("cmd.exe", ["/d", "/c", "npm.cmd", ...args], folder, message)
  } else run("npm", args, folder, message)
}

export async function bootstrap() {
  if (ready()) return
  if (existsSync(engine)) throw Error("Quartz 缓存不完整，请移走该目录再试 " + engine)
  await mkdir(cache, { recursive: true })
  const folder = await mkdtemp(join(cache, "install-"))
  try {
    console.log("准备 Quartz " + version)
    await getSource(folder)
    const extracted = join(folder, release)
    await patchLockfile(extracted)
    install(extracted)
    await writeFile(join(extracted, ".shisen-ready"), revision)
    try {
      // Simultaneous first builds race only on this final atomic rename.
      await rename(extracted, engine)
    } catch (err) {
      if (!ready()) throw err
    }
  } finally {
    await rm(folder, { recursive: true, force: true })
  }
}

export async function stage(work, config) {
  for (const name of ["quartz", "package.json", "tsconfig.json", "globals.d.ts", "index.d.ts"])
    await cp(join(engine, name), join(work, name), { recursive: true })
  await symlink(join(engine, "node_modules"), join(work, "node_modules"), "junction")
  for (const [file, to] of [
    ["quartz/quartz.ts", "quartz.ts"],
    ["components/Book.tsx", "Book.tsx"],
    ["components/catalogue.ts", "catalogue.ts"],
    ["styles/book.scss", "quartz/styles/custom.scss"],
  ]) {
    await cp(join(source, file), join(work, to))
  }

  const migration = config.previousStoragePrefix
    ? await readFile(join(source, "scripts/migrate.js"), "utf8")
    : ""
  const client = await readFile(join(source, "scripts/client.js"), "utf8")
  await writeFile(join(work, "quartz/static/book.js"), migration + client)
  if (config.companion?.search)
    await cp(join(source, "scripts/companion.js"), join(work, "quartz/static/companion.js"))

  const { parse, stringify } = requireQuartz("yaml")
  const yaml = parse(await readFile(join(source, "quartz/quartz.config.yaml"), "utf8"))
  yaml.configuration.pageTitle = config.title
  yaml.configuration.theme.colors.lightMode.secondary = config.linkColor
  yaml.configuration.theme.colors.darkMode.secondary = config.darkLinkColor
  yaml.configuration.baseUrl = config.host + config.prefix
  await writeFile(join(work, "quartz.config.yaml"), stringify(yaml))
  const { root, afterRender, previewPages, ...site } = config
  for (const name of config.siteAssets) {
    const dest = join(work, "quartz/static/site", name.slice("assets/".length))
    await cp(join(root, name), dest)
  }
  await writeFile(join(work, "home.json"), JSON.stringify(site))

  const sharp = requireQuartz("sharp")
  const mark = config.logo ? join(root, config.logo) : join(source, "styles/mark.svg")
  const icon = sharp(mark, { density: 300 }).resize(256, 256, {
    fit: "contain",
    background: "#0000",
  })
  await icon.png().toFile(join(work, "quartz/static/icon.png"))
  await sharp({ create: { width: 1200, height: 630, channels: 3, background: "#f9f9f8" } })
    .composite([{ input: await icon.toBuffer() }])
    .png()
    .toFile(join(work, "quartz/static/og-image.png"))
}

export async function render(work, config) {
  await stage(work, config)
  run(
    process.execPath,
    ["quartz/bootstrap-cli.mjs", "build", "--concurrency", "1", "-d", "content", "-o", "public"],
    work,
  )
}
