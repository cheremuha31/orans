// AI-Model: claude-opus-5-6
/** Finds and starts other programs in the same way on Linux, macOS and Windows. */
import { existsSync, readFileSync } from "node:fs"
import { delimiter, dirname, isAbsolute, join } from "node:path"
import { PrayerError } from "./providers/provider.ts"

const windows = process.platform === "win32"

/** The file of a program from the PATH or from the config. */
export function findProgram(program: string): string | null {
  const endings = windows ? ["", ".exe", ".cmd"] : [""]
  const folders = isAbsolute(program) ? [""] : (process.env.PATH ?? "").split(delimiter).filter(Boolean)
  for (const folder of folders) {
    for (const ending of endings) {
      // beside claude.cmd npm puts a "claude" for other shells, which Windows cannot start
      if (windows && !ending && !/\.\w+$/.test(program)) continue
      const path = join(folder, program + ending)
      if (existsSync(path)) return path
    }
  }
  return null
}

/** What a .cmd made by npm, pnpm or yarn starts, relative to its folder. */
export function shimTarget(cmd: string): string | null {
  const targets = [...cmd.matchAll(/"%(?:~dp0|dp0%)\\?([^"%]+\.(?:exe|[cm]?js))"/gi)].map(([, path]) => path)
  return targets.filter((path) => !/(^|\\)node\.exe$/i.test(path)).at(-1) ?? null
}

/**
 * The program and the arguments for spawn(). Windows starts only .exe files by itself, and a .cmd would spoil
 * arguments with quotes and line breaks, so the program behind it is started instead.
 */
export function launch(program: string, args: string[]): [string, string[]] {
  if (!windows) return [program, args]
  let path = findProgram(program) ?? program
  if (/\.(cmd|bat)$/i.test(path) && existsSync(path)) {
    const target = shimTarget(readFileSync(path, "utf8"))
    if (!target) throw new PrayerError("blocked", `Cannot start ${path}. Write the path of the .exe into config.json.`)
    path = join(dirname(path), target)
  }
  return /\.[cm]?[jt]s$/i.test(path) ? [process.execPath, [path, ...args]] : [path, args]
}

/** Moves the home folder of a program. Without the rest Windows would give it the everyday one. */
export function homeEnv(home: string): NodeJS.ProcessEnv {
  if (!windows) return { HOME: home }
  return { HOME: home, USERPROFILE: home, APPDATA: join(home, "AppData/Roaming"), LOCALAPPDATA: join(home, "AppData/Local") }
}
