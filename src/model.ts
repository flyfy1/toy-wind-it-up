// Wind It Up: the run model (spec section 3). No randomness: how far the frog gets depends only on the clicks wound
// and on whether the eraser is standing. Desk coordinates are CSS px at 390 x 844; y grows down the screen, so "up the
// desk" is -y. Pure functions, no DOM: test/model.test.ts reproduces the spec's outcome table with them.

export const START = { x: 195, y: 736 } as const
/** one click per 30 degrees of clockwise travel; 12 clicks a turn */
export const CLICK_DEG = 30
export const CLICKS_PER_TURN = 12
/** from here the key lags the finger and the clicks go dry */
export const OVERWOUND = 73
/** seven turns: the spring slips */
export const SLIP = 84
/** fewer clicks than this only make the frog twitch */
export const MIN_RUN = 6
export const HOP = 54
export const HOP_2ND_LAST = 38
export const HOP_LAST = 22
export const TURN_DEG = 1.5
/** seconds in the air and on the desk, per hop; the last two hop longer */
export const AIR = 0.26
export const AIR_2ND_LAST = 0.34
export const AIR_LAST = 0.42
export const GROUND = 0.06
export const KICK = 0.3
/** the chalk line (三八线) */
export const LINE_Y = 460
export const ON_LINE = 10
export const OVER_Y = 450
/** the deskmate's eraser, standing on end, and how near a landing knocks it over */
export const ERASER = { x: 236, y: 301 } as const
export const ERASER_HIT = 24
/** the eraser lies this far on from where it stood, along the frog's heading */
export const ERASER_LIE = 30
/** the far edge of the desk: a landing above it is a fall */
export const EDGE_Y = 120
/** a run that stops on the desk within this of the far edge is "at the edge" (the table's 6-turn run is 23 px short) */
export const EDGE_NEAR = 40

/** GA `end`: 0 own side, 1 on the line, 2 over the line, 3 flipped, 4 at the edge, 5 fell, 6 slipped */
export const End = { Own: 0, Line: 1, Over: 2, Flip: 3, Edge: 4, Fell: 5, Slip: 6 } as const
export type End = (typeof End)[keyof typeof End]

export interface Hop {
  /** 1-based */
  k: number
  x0: number
  y0: number
  x1: number
  y1: number
  /** heading in radians during this hop (0 = straight up the screen, positive turns right) */
  h: number
  len: number
  air: number
  ground: number
}

export interface Run {
  c: number
  /** hops the spring holds: floor(c / 6), or 1 for a slip */
  n: number
  /** the hops actually made (up to the flip or the fall) */
  hops: Hop[]
  end: End
  /** where it stopped (for a fall: where it landed, beyond the edge) */
  x: number
  y: number
  /** the hop on which it flipped, and the kicks left over (each KICK seconds) */
  flipOn: number
  kicks: number
  /** the hop on which it fell */
  fellOn: number
  /** where the eraser lies after this run, if this run knocked it over */
  eraserLies: { x: number; y: number; a: number } | null
  /** seconds from release to the last landing (kicks included) */
  secs: number
}

const D = Math.PI / 180

export const turns = (c: number) => c / CLICKS_PER_TURN
export const hopsFor = (c: number) => (c >= SLIP ? 1 : Math.floor(c / MIN_RUN))

/** Lengths of the n hops of a run: 54 each, except the last two (38, then 22). */
export function hopLengths(n: number): number[] {
  const out: number[] = []
  for (let k = 1; k <= n; k++) out.push(k === n ? HOP_LAST : k === n - 1 ? HOP_2ND_LAST : HOP)
  return out
}

/** The run released after `c` clicks; null for a twitch (c < 6). */
export function planRun(c: number, eraserStanding: boolean, from: { x: number; y: number } = START): Run | null {
  if (c < MIN_RUN) return null
  const slip = c >= SLIP
  const n = hopsFor(c)
  const L = hopLengths(n)
  let x = from.x
  let y = from.y
  let h = 0
  const hops: Hop[] = []
  const run: Run = { c, n, hops, end: End.Own, x, y, flipOn: 0, kicks: 0, fellOn: 0, eraserLies: null, secs: 0 }
  for (let k = 1; k <= n; k++) {
    const len = L[k - 1]
    const x1 = x + len * Math.sin(h)
    const y1 = y - len * Math.cos(h)
    const air = k === n ? AIR_LAST : k === n - 1 ? AIR_2ND_LAST : AIR
    hops.push({ k, x0: x, y0: y, x1, y1, h, len, air, ground: GROUND })
    run.secs += air + GROUND
    x = x1
    y = y1
    h += TURN_DEG * D
    if (!slip && eraserStanding && Math.hypot(x - ERASER.x, y - ERASER.y) <= ERASER_HIT) {
      run.end = End.Flip
      run.flipOn = k
      run.kicks = n - k
      run.secs += run.kicks * KICK
      run.eraserLies = { x: ERASER.x + ERASER_LIE * Math.sin(h), y: ERASER.y - ERASER_LIE * Math.cos(h), a: h }
      break
    }
    if (y < EDGE_Y) {
      run.end = End.Fell
      run.fellOn = k
      break
    }
  }
  run.x = x
  run.y = y
  if (slip) run.end = End.Slip
  else if (run.end === End.Own) run.end = classify(y)
  return run
}

/** Where a run that stopped on the desk at y ended. */
export function classify(y: number): End {
  if (Math.abs(y - LINE_Y) <= ON_LINE) return End.Line
  if (y < EDGE_Y + EDGE_NEAR) return End.Edge
  if (y < OVER_Y) return End.Over
  return End.Own
}

/** Did this run end over the deskmate's line (on their side, or off their edge)? */
export const crossed = (r: Run) => r.end === End.Over || r.end === End.Edge || r.end === End.Flip || r.end === End.Fell

/** Hop timing: total seconds of hop k's air plus ground. */
export const hopSecs = (hp: Hop) => hp.air + hp.ground

/** The key's turn under the finger: overwound clicks lag by up to 20 degrees (c 73 to 84). */
export function keyLag(c: number): number {
  if (c < OVERWOUND) return 0
  return (20 * Math.min(1, (c - OVERWOUND + 1) / (SLIP - OVERWOUND))) * D
}

/** The held frog's tremble amplitude in px: 0.3 at one turn rising to 1.5 at six. */
export function tremble(c: number): number {
  if (c < CLICKS_PER_TURN) return (0.3 * c) / CLICKS_PER_TURN
  return Math.min(1.5, 0.3 + ((c - 12) / 60) * 1.2)
}

/**
 * The winder: clockwise travel of the finger about the frog's centre, in degrees, turned into clicks. Anticlockwise
 * travel is a ratchet: it does nothing (and is counted, for the "wrong way" line).
 */
export class Winder {
  /** clockwise degrees stored (only grows) */
  deg = 0
  /** anticlockwise degrees seen this press */
  back = 0
  private last: number | null = null
  get clicks() {
    return Math.floor(this.deg / CLICK_DEG)
  }
  /** start a press at this angle (radians, screen coordinates: clockwise is positive) */
  press(a: number) {
    this.last = a
  }
  /** the finger moved to angle a; returns the clicks this move added */
  move(a: number): number {
    if (this.last === null) {
      this.last = a
      return 0
    }
    let d = a - this.last
    while (d > Math.PI) d -= 2 * Math.PI
    while (d < -Math.PI) d += 2 * Math.PI
    this.last = a
    const before = this.clicks
    if (d > 0) this.deg += d / D
    else this.back += -d / D
    return this.clicks - before
  }
  reset() {
    this.deg = 0
    this.back = 0
    this.last = null
  }
}

/** a small seeded generator for the desk's scratches and grain (art only; the run never uses it) */
export function rng(seed: number) {
  let s = seed >>> 0 || 1
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
