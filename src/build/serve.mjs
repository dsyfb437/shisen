import { once } from "node:events"
import { createServer } from "node:http"
import { mkdtemp, rm, stat } from "node:fs/promises"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { bootstrap, cache, dependency, requireQuartz } from "../quartz/engine.mjs"
import { build } from "./build.mjs"
import { readConfig } from "./config.mjs"

export async function startPreview(root, options) {
  const config = await readConfig(root, options)
  await bootstrap()
  const handler = requireQuartz("serve-handler")
  const { watch } = await dependency("chokidar")
  const path = await mkdtemp(join(cache, "preview-"))
  const url = "http://127.0.0.1:" + config.port + config.prefix + "/"
  let current,
    watcher,
    timer,
    refreshing,
    pending = false,
    closed = false
  const server = createServer(async (req, res) => {
    res.setHeader("Cache-Control", "no-store")
    if (!/^(?:localhost|127\.0\.0\.1)(?::\d+)?$/i.test(req.headers.host ?? "")) {
      res.writeHead(403)
      return res.end()
    }
    const [pathname] = req.url.split("?")
    const query = req.url.slice(pathname.length)
    if (config.prefix && pathname === config.prefix) {
      res.writeHead(308, { Location: config.prefix + "/" + query })
      return res.end()
    }
    if (config.prefix && !req.url.startsWith(config.prefix + "/")) {
      res.writeHead(302, { Location: config.prefix + "/" })
      return res.end()
    }
    req.url = req.url.slice(config.prefix.length)
    try {
      const out = join(current, "public")
      // Relative assets on a mounted index page need the final slash.
      const local = pathname.slice(config.prefix.length)
      if (!local.endsWith("/") && !local.startsWith("//")) {
        let decoded
        try {
          decoded = decodeURIComponent(local)
        } catch {}
        if (
          decoded?.startsWith("/") &&
          !/[\\:\0]/.test(decoded) &&
          decoded
            .slice(1)
            .split("/")
            .every((part) => part && part !== "." && part !== "..") &&
          (await stat(join(out, decoded, "index.html")).catch(() => null))?.isFile()
        ) {
          res.writeHead(308, { Location: pathname + "/" + query })
          return res.end()
        }
      }
      await handler(req, res, {
        public: out,
        cleanUrls: true,
        directoryListing: false,
      })
    } catch {
      if (!res.headersSent) res.writeHead(500)
      res.end()
    }
  })

  // Only switch the server to a revision after the complete build passes.
  async function rebuild() {
    do {
      pending = false
      try {
        const next = await build(await readConfig(root, options), "dev", path)
        const previous = current
        current = next
        await rm(previous, { recursive: true, force: true, maxRetries: 3 })
        console.log("已更新 · " + url)
      } catch (err) {
        console.error("预览保留上次成功构建", err.message)
      }
    } while (!closed && pending)
  }
  function refresh() {
    if (closed) return
    if (refreshing) pending = true
    else
      refreshing = rebuild().finally(() => {
        refreshing = undefined
      })
  }
  async function close() {
    closed = true
    clearTimeout(timer)
    await watcher?.close()
    if (server.listening) await new Promise((resolve) => server.close(resolve))
    await refreshing
    await rm(path, { recursive: true, force: true, maxRetries: 3 })
  }

  try {
    current = await build(config, "dev", path)
    const paths = ["index.md", "notes", "assets", "sources", "example", "shisen.config.ts"].map(
      (name) => join(root, name),
    )
    for (const code of [
      "components",
      "styles",
      "scripts",
      "quartz/quartz.ts",
      "quartz/quartz.config.yaml",
    ])
      paths.push(fileURLToPath(new URL("../" + code, import.meta.url)))
    watcher = watch(paths, {
      ignoreInitial: true,
      followSymlinks: false,
      usePolling: true,
      interval: 750,
    })
    watcher.on("all", () => {
      clearTimeout(timer)
      timer = setTimeout(refresh, 340)
    })
    await once(watcher, "ready")
    watcher.on("error", (err) => console.error("文件监听失败", err.message))
    server.listen(config.port, "127.0.0.1")
    await once(server, "listening")
    console.log("Shisen · " + url + "  (Ctrl+C 停止)")
    return { url, close }
  } catch (err) {
    await close()
    if (err.code === "EADDRINUSE")
      throw Error("端口 " + config.port + " 已被占用，使用 --port 更换端口")
    throw err
  }
}

export async function serve(root, options) {
  const preview = await startPreview(root, options)
  await new Promise((resolve) => {
    function stop() {
      process.off("SIGINT", stop)
      process.off("SIGTERM", stop)
      resolve()
    }
    process.once("SIGINT", stop)
    process.once("SIGTERM", stop)
  })
  await preview.close()
}
