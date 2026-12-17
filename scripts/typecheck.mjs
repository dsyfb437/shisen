// Check the exact inputs compiled by Quartz, including its types and generated site settings.
import { execFileSync } from "node:child_process"
import { mkdtemp, rm } from "node:fs/promises"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { bootstrap, cache, stage } from "../src/quartz/engine.mjs"
import { readConfig } from "../src/build/config.mjs"

await bootstrap()
const work = await mkdtemp(join(cache, "typecheck-"))
try {
  await stage(work, await readConfig(fileURLToPath(new URL("../example", import.meta.url))))
  execFileSync(
    process.execPath,
    ["node_modules/typescript/bin/tsc", "--noEmit", "--pretty", "false"],
    {
      cwd: work,
      stdio: "inherit",
    },
  )
} finally {
  await rm(work, { recursive: true, force: true })
}
