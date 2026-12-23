// AI-Model: claude-opus-5-6
import { readFileSync } from "node:fs"
import { join } from "node:path"
import type { Provenance } from "../shared/types.ts"
import { root } from "./config.ts"
import type { Store } from "./store.ts"

/** Which AI made the project, and which ones prayed. */
export function readProvenance(store: Pick<Store, "byModel">): Provenance {
  const made = JSON.parse(readFileSync(join(root, "ai/provenance.json"), "utf8")) as Omit<Provenance, "prayed">
  return { ...made, prayed: store.byModel() }
}
