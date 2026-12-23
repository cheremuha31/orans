// AI-Model: claude-opus-5-6
/** Linux: puts Orans into the application menu. With --remove takes it out. */
import { mkdirSync, rmSync, writeFileSync } from "node:fs"
import { homedir } from "node:os"
import { join } from "node:path"
import { root } from "../server/config.ts"

const folder = join(process.env.XDG_DATA_HOME ?? join(homedir(), ".local/share"), "applications")
const path = join(folder, "orans.desktop")
const quote = (text: string) => `"${text.replace(/["`$\\]/g, "\\$&").replaceAll("%", "%%")}"`

if (process.platform !== "linux") {
  console.error("This is for Linux. Elsewhere: npm start, then Install in the menu of the browser.")
  process.exitCode = 1
} else if (process.argv.includes("--remove")) {
  rmSync(path, { force: true })
  console.log(`Removed ${path}`)
} else {
  mkdirSync(folder, { recursive: true })
  const lines = [
    "[Desktop Entry]",
    "Type=Application",
    "Name=Orans",
    "Comment=AI agents that pray for you",
    `Exec=${quote(process.execPath)} ${quote(join(root, "server/main.ts"))} --open`,
    `Icon=${join(root, "web/assets/mark.png")}`,
    "Terminal=false",
    "Categories=Utility;",
  ]
  writeFileSync(path, lines.join("\n") + "\n")
  console.log(`Orans is in the application menu: ${path}`)
}
