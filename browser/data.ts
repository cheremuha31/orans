// AI-Model: claude-opus-5-6
/** The files the engine reads from the disk. scripts/site.ts puts the real content here. */
import type { SphereText } from "../server/monument.ts"
import type { Provenance } from "../shared/types.ts"

export const spheres: SphereText[] = []
export const supplicant: string = ""
export const made: Omit<Provenance, "prayed"> = { made: [], notAi: {} }
