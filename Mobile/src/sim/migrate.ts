// Versioned migration for the expanded world (prompt sections 22 and 28,
// Phase 9 groundwork). The shipped v1 validator in state.ts only checks the
// fields it knows, so an extra block is ignored by old clients -- but it
// still rejects a player position outside the compact district, an unknown
// pin, and drone ids above 43. Expanded-world state therefore lives in its
// own optional `world` block on each saved State, never in the v1 fields.
//
// Contract:
// - A legacy save (no `world` block) migrates to a valid block anchored on
//   the v1 position, so existing campaigns load unchanged.
// - A save whose v1 position is outside the compact district is only valid
//   when its `world` block carries that same position; it is then a
//   well-formed expanded save, not corruption.
// - Nothing here ever throws. Damaged blocks fall back to the v1 anchor or
//   to null, and inspectSlot decides usability from the v1 fields alone.
import {worldBounds, districts} from './places.ts'
import type {DistrictId} from './world.ts'
import type {State} from './state.ts'

export const WORLD_SAVE_VERSION = 1

export type WorldSave = {
  version: number
  district: DistrictId
  x: number
  z: number
  clock: number
  tideStage: string
  weather: string
  discoveries: string[]
  factionInfluence: Record<string, number>
  questFlags: Record<string, boolean>
}

// The compact district envelope the v1 validator accepts (state.ts). Kept in
// sync with inDistrict() there; duplicated here so this module stays free of
// a sim/state import cycle.
const COMPACT = {west: -45, east: 45, south: -6, north: 160}

export const inCompactDistrict = (x: number, z: number) =>
  Math.abs(x) < 45 && z >= -6 && z < 160

const finite = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n)
const idPattern = /^[a-z0-9][a-z0-9_-]{0,63}$/
const cleanIds = (list: unknown, cap: number): string[] => {
  if (!Array.isArray(list)) return []
  const out: string[] = []
  for (const item of list) {
    if (typeof item === 'string' && idPattern.test(item) && !out.includes(item)) out.push(item)
    if (out.length >= cap) break
  }
  return out
}
const cleanInfluence = (value: unknown): Record<string, number> => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
  const out: Record<string, number> = {}
  for (const [key, v] of Object.entries(value as Record<string, unknown>)) {
    if (!idPattern.test(key) || !finite(v)) continue
    out[key] = Math.max(-100, Math.min(100, Math.round(v)))
  }
  return out
}
const cleanFlags = (value: unknown): Record<string, boolean> => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
  const out: Record<string, boolean> = {}
  for (const [key, v] of Object.entries(value as Record<string, unknown>))
    if (idPattern.test(key) && typeof v === 'boolean') out[key] = v
  return out
}

const districtAt = (x: number, z: number): DistrictId => {
  for (const [id, d] of Object.entries(districts)) {
    const b = d.bounds
    if (b && x >= b.west && x <= b.east && z >= b.south && z <= b.north) return id as DistrictId
  }
  return 'lantern-row'
}

/** A fresh, valid block anchored on a v1 position. Defaults are inert. */
export function defaultWorldSave(x = 0, z = 0, clock = 0): WorldSave {
  return {
    version: WORLD_SAVE_VERSION,
    district: districtAt(x, z),
    x, z,
    clock: finite(clock) && clock >= 0 ? clock : 0,
    tideStage: 'high',
    weather: 'rain',
    discoveries: [],
    factionInfluence: {},
    questFlags: {}
  }
}

/**
 * Validate and normalise an unknown block. Returns null when the block is
 * not recognisable as a world save at all (wrong version, no position).
 * Individual damaged fields fall back to safe defaults instead of failing
 * the whole save: losing a weather label must never lose a campaign.
 */
export function parseWorldSave(raw: unknown, fallback?: {x: number; z: number; clock?: number}): WorldSave | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const b = raw as Record<string, unknown>
  if (b.version !== WORLD_SAVE_VERSION) return null
  const hasPos = finite(b.x) && finite(b.z)
  if (!hasPos && !fallback) return null
  const x = finite(b.x) ? b.x : fallback!.x
  const z = finite(b.z) ? b.z : fallback!.z
  if (!finite(x) || !finite(z)) return null
  if (x < worldBounds.west || x > worldBounds.east || z < worldBounds.south || z > worldBounds.north) return null
  const district = typeof b.district === 'string' && b.district in districts
    ? b.district as DistrictId : districtAt(x, z)
  return {
    version: WORLD_SAVE_VERSION,
    district,
    x, z,
    clock: finite(b.clock) && b.clock >= 0 ? b.clock : (fallback?.clock ?? 0),
    tideStage: typeof b.tideStage === 'string' && idPattern.test(b.tideStage) ? b.tideStage : 'high',
    weather: typeof b.weather === 'string' && idPattern.test(b.weather) ? b.weather : 'rain',
    discoveries: cleanIds(b.discoveries, 512),
    factionInfluence: cleanInfluence(b.factionInfluence),
    questFlags: cleanFlags(b.questFlags)
  }
}

/**
 * The block a saved State should carry. Legacy saves gain one anchored on
 * their v1 position; existing blocks are validated and kept. Always returns
 * a block for a position inside the declared world bounds.
 *
 * Position and clock are always re-derived from the v1 fields: the block
 * records where the courier is, it never overrides it. Discoveries,
 * influence and quest flags are the durable part and survive the trip.
 */
export function migrateState(s: State): WorldSave {
  const existing = (s as {world?: unknown}).world
  const parsed = parseWorldSave(existing, {x: s.x, z: s.z, clock: s.time})
  const block = parsed ?? defaultWorldSave(s.x, s.z, s.time)
  block.x = s.x; block.z = s.z; block.clock = s.time
  block.district = districtAt(s.x, s.z)
  return block
}

/** True when a State is well-formed for the expanded world: either its v1
 * position is inside the compact district, or its block carries the same
 * (expanded) position. A block that disagrees with the v1 fields is damage,
 * not a migration candidate. */
export function worldConsistent(s: State): boolean {
  const block = parseWorldSave((s as {world?: unknown}).world, {x: s.x, z: s.z})
  if (inCompactDistrict(s.x, s.z)) return block !== null
  if (!block) return false
  return block.x === s.x && block.z === s.z
}

export {COMPACT}
