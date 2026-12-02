// Wind It Up / 上发条: a tin wind-up frog on your half of an old school desk. Wind the key round, let go, and it hops up
// the desk until the spring runs down: on the chalk line at three turns, over it at four, into the eraser, off the
// far edge at six and a half. The run is model.ts (no randomness); the desk is scene.ts; the sprites are art.ts.
//
// Two canvases: the desk (drawn once per resize) and the live layer (the eraser, the frog, its shadow and its key),
// redrawn only while something moves. A `?shot=` still is the real model at a scripted time, not a hand-placed frog.
import { End, ERASER, KICK, MIN_RUN, OVERWOUND, type Run, SLIP, START, Winder, keyLag, planRun, tremble } from './model'
import { sound } from './sound'
import { FROG, type Spr, bakeBackLegs, bakeBelly, bakeEraser, bakeFrog, bakeKey, bakeShadow } from './art'
import { CART, CARVING, cartridgeCorner, drawDesk } from './scene'

const Q = new URLSearchParams(location.search)
const SHOT = Q.get('shot')
const REDUCED = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
const D = Math.PI / 180
/** the key sits on the back toward the rear */
const KEY_Y = 13
/** the model's point is the frog's head (between the eyes' fronts): the body is drawn this far behind it, so a run
 *  that stops 23 px short of the edge shows the gap, and one on the line has its head on the chalk */
const ANCHOR = 22
/** the folded frog reaches this far below its model point (anchor plus the back feet) */
const FEET = ANCHOR + 34
/** the Share / More pills' top edge, CSS px above the bottom of the screen */
const PILLS_CSS = 55
/** the card's picture keeps a little of the floor past the far edge */
const EDGE_TOP = 96
/** the frog is drawn up to this much larger at the top of a hop */
const LIFT = 0.18
/** how far the shadow separates (down and right) at the top of a hop */
const SHADOW_OFF = 14
/** a press shorter than this (ms) that moves less than TAP_PX is a tap */
const TAP_MS = 250
const TAP_PX = 8
/** winding ignores the finger nearer than this to the frog's centre */
const WIND_MIN_R = 30
const SLIDE_MS = 180
const SLIP_SPIN_S = 0.4
/** a fall: the frog drops out of sight this fast after going over */
const FALL_S = 0.18

export interface GameHooks {
  onReady(): void
  onFirst?(): void
  /** a click while winding: the count so far */
  onClick?(c: number, overwound: boolean): void
  /** anticlockwise travel while held (degrees this press) */
  onBack?(deg: number): void
  /** the spring slipped at seven turns */
  onSlip?(): void
  onTwitch?(c: number): void
  /** a run started (released with c clicks) */
  onRun?(run: Run): void
  /** a hop landed (k is 1-based) */
  onLand?(run: Run, k: number): void
  onFlip?(run: Run): void
  /** the frog went over the far edge */
  onFall?(run: Run): void
  /** a run is over: the frog stopped, or ran out of kicks, or is gone */
  onRunEnd?(run: Run): void
  /** a press during a run picked the frog up */
  onPickUp?(k: number): void
  onEraserReset?(): void
  onTap?(what: 'carving' | 'cart'): void
}

export interface GameApi {
  /** clicks wound so far (while held) */
  clicks(): number
  eraserStanding(): boolean
  frogAt(): readonly [number, number]
  snapshot(): HTMLCanvasElement
  /** portal anchors, CSS px: where the frog went over the far edge; the cartridge corner */
  fallAt(): readonly [number, number]
  cartAt(): readonly [number, number]
  dispose(): void
}

interface Layout {
  W: number
  H: number
  k: number
  dpr: number
  /** desk px from the left of the screen to the desk's x = 0 */
  ox: number
  /** desk px from the top of the screen to the desk's y = 0 (negative: the desk is lifted so the frog's back feet
   *  clear the Share and More pills by 12 px; the model does not move, only the picture) */
  oy: number
  RW: number
  RH: number
  /** a desktop: the desk is a column with the floor either side */
  column: boolean
}

function layoutFor(W: number, H: number): Layout {
  // stills may ask for more device pixels (the 4x crops); play caps at 2
  const dpr = Math.min(window.devicePixelRatio || 1, SHOT ? 8 : 2)
  const k = Math.min(W / 390, H / 844)
  const RW = W / k
  const RH = H / k
  const column = RW > 520
  // the pills' top edge is 55 CSS px above the bottom; the folded frog's back feet reach 56 desk px below START.y
  const oy = column ? 0 : Math.max(-40, Math.min(0, (H - PILLS_CSS) / k - 12 - (START.y + FEET)))
  // the og card puts its title panel on the left: the desk moves right of it
  const ox = (RW - 390) / 2 + (SHOT === 'og' ? RW * 0.2 : 0)
  return { W, H, k, dpr, ox, oy, RW, RH, column }
}

/** where the frog is and how it is drawn, at a moment of a run */
interface Pose {
  x: number
  y: number
  /** heading (0 = up the screen) */
  h: number
  /** 0 on the desk, 1 at the top of a hop */
  z: number
  kicked: boolean
  /** 0 right side up, 1 on its back; between is the flip */
  back: number
  /** the kick phase while on its back (0..1), or -1 for still legs */
  legs: number
  /** squash on landing (1 = none) */
  sq: number
  /** a little sideways rattle, px */
  jx: number
  /** the frog has gone over the edge: 0 visible .. 1 gone */
  gone: number
  /** the key's spin (radians) from the spring running down */
  key: number
}

const ease = (t: number) => t * t * (3 - 2 * t)

/** The frog at time t (seconds since release) of a run. Pure: the stills use it directly. */
export function poseAt(run: Run, t: number, keyAt0: number): Pose {
  const p: Pose = { x: run.hops[0].x0, y: run.hops[0].y0, h: 0, z: 0, kicked: false, back: 0, legs: -1, sq: 1, jx: 0, gone: 0, key: keyAt0 }
  let at = 0
  // the key unwinds as the spring drives the hops: one turn per 1.6 hops of 54 px, near enough
  const keyRate = (2 * Math.PI) / 0.55
  for (const hp of run.hops) {
    const end = at + hp.air + hp.ground
    if (t < end) {
      const u = Math.min(1, (t - at) / hp.air)
      p.h = hp.h + (u * 1.5 * D)
      if (t - at <= hp.air) {
        // ballistic: straight across, a parabola up; legs kick out at take-off and fold for landing
        const fx = REDUCED ? ease(u) : u
        p.x = hp.x0 + (hp.x1 - hp.x0) * fx
        p.y = hp.y0 + (hp.y1 - hp.y0) * fx
        p.z = REDUCED ? 0 : 4 * u * (1 - u) * Math.min(1, hp.len / 54 + 0.25)
        p.kicked = u > 0.04 && u < 0.82
        // the launch stretch
        p.sq = REDUCED ? 1 : u < 0.12 ? 1 + 0.07 * (1 - u / 0.12) : 1
      } else {
        // on the desk for a moment: squash, a rattle, and the gear bites again
        const v = (t - at - hp.air) / hp.ground
        p.x = hp.x1
        p.y = hp.y1
        p.sq = REDUCED ? 1 : 1 - 0.07 * Math.sin(Math.PI * Math.min(1, v * 1.4))
        p.jx = REDUCED ? 0 : Math.sin(v * Math.PI * 4) * 0.9 * (1 - v)
      }
      p.key = keyAt0 - (t * keyRate)
      // over the far edge: it drops away
      if (run.end === End.Fell && hp.k === run.fellOn) {
        const cross = crossTime(hp)
        if (t - at > cross) p.gone = Math.min(1, (t - at - cross) / FALL_S)
      }
      return p
    }
    at = end
  }
  const last = run.hops[run.hops.length - 1]
  p.x = last.x1
  p.y = last.y1
  p.h = last.h + 1.5 * D
  p.key = keyAt0 - at * keyRate
  if (run.end === End.Fell) {
    p.gone = 1
    return p
  }
  if (run.end === End.Flip) {
    const ft = t - at
    p.back = REDUCED ? 1 : Math.min(1, ft / 0.18)
    const kickS = run.kicks * KICK
    if (ft > 0.18) {
      const k = Math.min(ft - 0.18, kickS)
      // on its back: a slow turn of 40 degrees a second while the legs go at 8 Hz
      p.h += (REDUCED ? 0 : 40 * D * k)
      p.legs = ft - 0.18 < kickS ? ((ft - 0.18) * 8) % 1 : -1
      p.key -= k * keyRate * 1.6
    }
    return p
  }
  return p
}

/** when (seconds into its air) a hop crosses the far edge */
function crossTime(hp: { y0: number; y1: number; air: number }) {
  const f = (hp.y0 - 120) / (hp.y0 - hp.y1)
  return Math.max(0, Math.min(1, f)) * hp.air
}

/** seconds from release to the moment the run ends, plus the flip */
export function runLength(run: Run) {
  return run.secs + (run.end === End.Flip ? 0.18 : 0)
}

/** seconds into a run at the top of hop k */
export function topOfHop(run: Run, k: number) {
  let at = 0
  for (const hp of run.hops) {
    if (hp.k === k) return at + hp.air / 2
    at += hp.air + hp.ground
  }
  return at
}

interface Sprites {
  fold: Spr
  kick: Spr
  belly: Spr
  legs: Spr[]
  key: Spr
  keySh: Spr
  shSharp: Spr
  shSoft: Spr
  shKick: Spr
  eraserUp: Spr
  eraserDown: Spr
}

export function startGame(host: HTMLElement, hooks: GameHooks): GameApi {
  const mkCanvas = (alpha = true) => {
    const c = document.createElement('canvas')
    c.style.position = 'fixed'
    c.style.left = '0'
    c.style.top = '0'
    host.appendChild(c)
    return { c, g: c.getContext('2d', { alpha })! }
  }
  const desk = mkCanvas(false)
  const live = mkCanvas()
  live.c.style.touchAction = 'none'

  let L = layoutFor(innerWidth, innerHeight)
  let spr: Sprites

  const winder = new Winder()
  let held = false
  let pressAt = 0
  let pressX = 0
  let pressY = 0
  let moved = 0
  /** the key's angle at rest (radians) */
  let keyRest = 0.35
  let keyNow = keyRest
  let eraserUp = Q.get('eraser') !== '0'
  let eraserLie: { x: number; y: number; a: number } | null = eraserUp ? null : { x: ERASER.x + 1.2, y: ERASER.y - 30, a: 3 * D }
  /** the frog's resting place (after a run it stays where it stopped) */
  let rest: { x: number; y: number; h: number; back: number; gone: boolean } = { x: START.x, y: START.y, h: 0, back: 0, gone: false }
  let run: { r: Run; t0: number; keyAt0: number; landed: number; flipped: boolean; fell: boolean; snapped: boolean } | null = null
  /** take the card's picture after this frame is drawn */
  let snapNext = false
  let lastSnap: HTMLCanvasElement | null = null
  /** where the last fall went over the edge (desk x), and when (a press is ignored for 1.3 s after it) */
  let fellX = START.x
  let goneAt = -1e9
  let backSeen = 0
  let slide: { from: { x: number; y: number; h: number }; at: number } | null = null
  let slip: { at: number; from: number } | null = null
  let twitch: { at: number } | null = null
  let cartOut: { at: number } | null = null
  let downRuns = 0
  let first = true
  let now = performance.now()
  /** for stills: a fixed time into a run */
  let shotT: number | null = null
  const frameMs: number[] = []

  // ---------------------------------------------------------------- baking and layout
  function bake() {
    const S = L.dpr * L.k * (1 + LIFT)
    const k = bakeKey(S)
    spr = {
      fold: bakeFrog(S, false),
      kick: bakeFrog(S, true),
      belly: bakeBelly(S),
      legs: [0, 0.5, 1].map((ph) => bakeBackLegs(S, ph)),
      key: k.key,
      keySh: k.shadow,
      shSharp: bakeShadow(S, 1.6, false),
      shSoft: bakeShadow(S, 6, true),
      shKick: bakeShadow(S, 3, true),
      eraserUp: bakeEraser(S, true),
      eraserDown: bakeEraser(S, false),
    }
  }
  function setT(g: CanvasRenderingContext2D) {
    const s = L.dpr * L.k
    g.setTransform(s, 0, 0, s, L.ox * s, L.oy * s)
  }
  function drawDeskLayer() {
    const g = desk.g
    setT(g)
    drawDesk(g, -L.ox, L.RW - L.ox, L.RH - L.oy, L.column)
  }
  function resize() {
    L = layoutFor(innerWidth, innerHeight)
    for (const c of [desk.c, live.c]) {
      c.width = Math.round(L.W * L.dpr)
      c.height = Math.round(L.H * L.dpr)
      c.style.width = `${L.W}px`
      c.style.height = `${L.H}px`
    }
    bake()
    drawDeskLayer()
    draw()
  }

  // ---------------------------------------------------------------- drawing
  const put = (g: CanvasRenderingContext2D, s: Spr, cx: number, cy: number, oy = s.h / 2) => g.drawImage(s.c, cx - s.w / 2, cy - oy, s.w, s.h)

  function drawEraser(g: CanvasRenderingContext2D) {
    if (eraserUp) put(g, spr.eraserUp, ERASER.x + 12, ERASER.y)
    else if (eraserLie) {
      g.save()
      g.translate(eraserLie.x, eraserLie.y)
      g.rotate(eraserLie.a + 0.15)
      put(g, spr.eraserDown, 0, 0)
      g.restore()
    }
  }

  function drawFrog(g: CanvasRenderingContext2D, p: Pose, trem: number, twitchLegs: boolean) {
    if (p.gone >= 1) return
    const s = (1 + LIFT * p.z) * (1 - p.gone * 0.45)
    const a = 1 - p.gone
    const tx = (trem ? (Math.random() - 0.5) * 2 * trem : 0) + p.jx
    const ty = trem ? (Math.random() - 0.5) * 2 * trem : 0
    // the shadow, apart from the frog by up to 14 px down and right, softer the higher it is
    g.save()
    g.globalAlpha = a * (1 - p.gone)
    const so = SHADOW_OFF * p.z
    const shx = p.x + 2.2 + so
    const shy = p.y + 2.6 + so
    g.translate(shx, shy)
    g.rotate(p.h)
    g.translate(0, ANCHOR)
    g.scale(1 - p.z * 0.04, 1 - p.z * 0.04)
    const pad = (spr.shSharp.h - FROG.h) / 2
    const kicked = p.kicked || p.back > 0.5
    if (p.z < 0.98) {
      g.globalAlpha = a * (1 - p.z) * 0.95
      put(g, kicked ? spr.shKick : spr.shSharp, 0, 0, pad + FROG.cy)
    }
    if (p.z > 0.02) {
      g.globalAlpha = a * p.z * 0.7
      put(g, spr.shSoft, 0, 0, pad + FROG.cy)
    }
    g.restore()
    g.save()
    g.globalAlpha = a
    g.translate(p.x + tx, p.y + ty)
    g.rotate(p.h)
    g.translate(0, ANCHOR)
    // the flip: squeeze across, then the belly comes up
    const fx = p.back > 0 && p.back < 1 ? Math.abs(Math.cos(p.back * Math.PI)) : 1
    g.scale(s * fx, s * p.sq)
    if (p.back >= 0.5) {
      if (p.legs >= 0) {
        // legs going at 8 Hz: two phases at once, the blur of a kick
        const i = Math.floor(p.legs * 2) % 2
        g.globalAlpha = a * 0.55
        put(g, spr.legs[i === 0 ? 0 : 2], 0, 0, FROG.cy)
        g.globalAlpha = a * 0.75
        put(g, spr.legs[1], 0, 0, FROG.cy)
        g.globalAlpha = a
      } else put(g, spr.legs[1], 0, 0, FROG.cy)
      put(g, spr.belly, 0, 0, FROG.cy)
    } else {
      const k = p.kicked || twitchLegs
      put(g, k ? spr.kick : spr.fold, 0, 0, FROG.cy)
      // the key and its shadow on the frog's back
      g.save()
      g.translate(1.4, KEY_Y + 1.6)
      g.rotate(p.key - p.h)
      put(g, spr.keySh, 0, 0)
      g.restore()
      g.save()
      g.translate(0, KEY_Y)
      g.rotate(p.key - p.h)
      put(g, spr.key, 0, 0)
      g.restore()
    }
    g.restore()
  }

  function restPose(): Pose {
    let x = rest.x
    let y = rest.y
    let h = rest.h
    if (slide) {
      const u = ease(Math.min(1, (now - slide.at) / SLIDE_MS))
      x = slide.from.x + (START.x - slide.from.x) * u
      y = slide.from.y + (START.y - slide.from.y) * u
      h = slide.from.h * (1 - u)
    }
    let key = keyNow
    if (slip) {
      // the key spins back freely for 0.4 s
      const u = Math.min(1, (now - slip.at) / 1000 / SLIP_SPIN_S)
      key = slip.from - (1 - (1 - u) * (1 - u)) * 9
    }
    return { x, y, h, z: 0, kicked: false, back: rest.back, legs: -1, sq: 1, jx: 0, gone: rest.gone ? 1 : 0, key }
  }

  function draw() {
    const g = live.g
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.clearRect(0, 0, live.c.width, live.c.height)
    setT(g)
    if (cartOut) {
      const u = (now - cartOut.at) / 260
      if (u < 1) cartridgeCorner(g, 4 * Math.sin(Math.PI * u))
    }
    drawEraser(g)
    if (run) {
      const t = shotT ?? (now - run.t0) / 1000
      drawFrog(g, poseAt(run.r, t, run.keyAt0), 0, false)
      return
    }
    const p = restPose()
    const c = winder.clicks
    const trem = held && !REDUCED && !slip ? tremble(c) : 0
    const tw = !!twitch && (now - twitch.at) % 120 < 60
    drawFrog(g, p, trem, (held && c >= 12 && Math.floor(now / 70) % 4 === 0 && !REDUCED) || tw)
  }

  // ---------------------------------------------------------------- the loop: only while something moves
  let raf = 0
  const busy = () => held || !!run || !!slide || !!slip || !!twitch || !!cartOut
  const tick = (t: number) => {
    raf = 0
    now = t
    const t0 = performance.now()
    step()
    draw()
    if (snapNext) {
      snapNext = false
      lastSnap = crop()
    }
    frameMs.push(performance.now() - t0)
    if (frameMs.length > 600) frameMs.shift()
    if (busy() && shotT === null) raf = requestAnimationFrame(tick)
  }
  const wake = () => {
    if (!raf) raf = requestAnimationFrame(tick)
  }

  function step() {
    if (slide && now - slide.at > SLIDE_MS) {
      slide = null
      rest = { x: START.x, y: START.y, h: 0, back: 0, gone: false }
    }
    if (slip && (now - slip.at) / 1000 > SLIP_SPIN_S) {
      keyNow = slip.from - 9
      slip = null
    }
    if (twitch && now - twitch.at > 360) twitch = null
    if (cartOut && now - cartOut.at > 260) cartOut = null
    if (!run) return
    const t = (now - run.t0) / 1000
    const r = run.r
    // landings, the flip and the fall, as they pass
    let at = 0
    for (const hp of r.hops) {
      at += hp.air
      if (t >= at && run.landed < hp.k) {
        run.landed = hp.k
        const fell = r.end === End.Fell && hp.k === r.fellOn
        if (!fell) {
          sound.land()
          hooks.onLand?.(r, hp.k)
        }
        if (r.end === End.Flip && hp.k === r.flipOn && !run.flipped) {
          run.flipped = true
          eraserUp = false
          eraserLie = r.eraserLies
          sound.eraser()
          hooks.onFlip?.(r)
        }
      }
      at += hp.ground
    }
    // the motor between hops, slowing over the last three; on its back, faster, until the kicks run out
    const left = r.hops.length - run.landed
    if (run.flipped) sound.whirr(t < runLength(r) ? 1.6 : 0)
    else if (run.fell || run.landed >= r.hops.length) sound.whirr(0)
    else sound.whirr(left > 3 ? 1 : 0.4 + 0.2 * (left - 1))
    // the card's picture: the top of the last hop (for a fall, the hop before the edge)
    if (!run.snapped && t >= topOfHop(r, snapHop(r))) {
      run.snapped = true
      snapNext = true
    }
    if (r.end === End.Fell && !run.fell) {
      const hp = r.hops[r.fellOn - 1]
      let start = 0
      for (const h of r.hops) {
        if (h.k === hp.k) break
        start += h.air + h.ground
      }
      if (t > start + crossTime(hp)) {
        run.fell = true
        fellX = hp.x0 + (hp.x1 - hp.x0) * ((hp.y0 - 120) / (hp.y0 - hp.y1))
        goneAt = now
        // half a second of nothing, then the clatter from off screen, and the desk shakes 2 px
        sound.fall()
        window.setTimeout(shake, 500)
        hooks.onFall?.(r)
      }
    }
    if (t >= runLength(r) + 0.05) finishRun()
  }

  function snapHop(r: Run) {
    if (r.end === End.Fell) return Math.max(1, r.fellOn - 1)
    return r.hops.length
  }
  function shake() {
    if (REDUCED || SHOT) return
    const t0 = performance.now()
    const f = () => {
      const u = (performance.now() - t0) / 220
      const off = u < 1 ? `translate(${Math.round(Math.sin(u * 40) * 2 * (1 - u))}px, ${Math.round(Math.cos(u * 33) * 1.5 * (1 - u))}px)` : ''
      desk.c.style.transform = off
      live.c.style.transform = off
      if (u < 1) requestAnimationFrame(f)
    }
    requestAnimationFrame(f)
  }

  function finishRun() {
    if (!run) return
    const r = run.r
    const p = poseAt(r, runLength(r) + 1, run.keyAt0)
    rest = { x: p.x, y: p.y, h: p.h, back: p.back, gone: r.end === End.Fell }
    keyNow = p.key
    run = null
    sound.whirr(0)
    hooks.onRunEnd?.(r)
  }

  function startRun(c: number) {
    // every fourth run that starts with the eraser down, the deskmate stands it up again
    if (!eraserUp && c >= MIN_RUN) {
      downRuns++
      if (downRuns % 4 === 0) {
        eraserUp = true
        eraserLie = null
        hooks.onEraserReset?.()
      }
    }
    const r = planRun(c, eraserUp)
    if (!r) return
    run = { r, t0: now, keyAt0: keyNow, landed: 0, flipped: false, fell: false, snapped: false }
    hooks.onRun?.(r)
    wake()
  }

  // ---------------------------------------------------------------- input
  const toDesk = (e: PointerEvent) => [e.clientX / L.k - L.ox, e.clientY / L.k - L.oy] as const
  /** a desk point on screen, CSS px */
  const toScreen = (x: number, y: number) => [(x + L.ox) * L.k, (y + L.oy) * L.k] as const
  const angle = (x: number, y: number) => Math.atan2(y - START.y - ANCHOR, x - START.x)
  const onDown = (e: PointerEvent) => {
    if (e.button > 0) return
    sound.unlock()
    if (first) {
      first = false
      hooks.onFirst?.()
    }
    now = performance.now()
    const [x, y] = toDesk(e)
    // the frog is in the teacher's drawer: it comes back at least 0.8 s after the clatter
    if (rest.gone && now - goneAt < 1300) return
    live.c.setPointerCapture?.(e.pointerId)
    backSeen = 0
    if (run) {
      // a press during a run picks the frog up: back at the start
      sound.whirr(0)
      hooks.onPickUp?.(run.landed + 1)
      if (run.flipped) {
        eraserUp = false
        eraserLie = run.r.eraserLies
      }
      keyNow = poseAt(run.r, (now - run.t0) / 1000, run.keyAt0).key
      run = null
      rest = { x: START.x, y: START.y, h: 0, back: 0, gone: false }
    } else if (rest.gone || rest.back) {
      rest = { x: START.x, y: START.y, h: 0, back: 0, gone: false }
    } else if (rest.x !== START.x || rest.y !== START.y) {
      slide = { from: { x: rest.x, y: rest.y, h: rest.h }, at: now }
    }
    held = true
    pressAt = now
    pressX = x
    pressY = y
    moved = 0
    winder.reset()
    keyRest = keyNow
    if (Math.hypot(x - START.x, y - START.y - ANCHOR) >= WIND_MIN_R) winder.press(angle(x, y))
    wake()
  }
  const onMove = (e: PointerEvent) => {
    if (!held) return
    now = performance.now()
    const [x, y] = toDesk(e)
    moved = Math.max(moved, Math.hypot(x - pressX, y - pressY))
    if (Math.hypot(x - START.x, y - START.y - ANCHOR) < WIND_MIN_R || slip) return
    const add = winder.move(angle(x, y))
    const c = winder.clicks
    keyNow = keyRest + winder.deg * D - keyLag(c)
    for (let i = c - add + 1; i <= c; i++) {
      sound.click(i, i >= OVERWOUND)
      hooks.onClick?.(i, i >= OVERWOUND)
    }
    if (winder.back > backSeen + 0.5) {
      backSeen = winder.back
      sound.freewheel()
      hooks.onBack?.(winder.back)
    }
    if (c >= SLIP) {
      // seven turns: the spring slips, the key spins back, one small hop
      held = false
      slip = { at: now, from: keyNow }
      sound.slip()
      hooks.onSlip?.()
      startRun(SLIP)
      winder.reset()
    }
  }
  const onUp = () => {
    if (!held) return
    held = false
    const c = winder.clicks
    if (now - pressAt <= TAP_MS && moved <= TAP_PX && c === 0) {
      tap(pressX, pressY)
      return
    }
    winder.reset()
    if (c < MIN_RUN) {
      if (c > 0) {
        twitch = { at: now }
        hooks.onTwitch?.(c)
      }
      wake()
      return
    }
    startRun(c)
  }
  function tap(x: number, y: number) {
    if (Math.hypot(x - CARVING.x, y - CARVING.y) < CARVING.r) hooks.onTap?.('carving')
    else if (Math.abs(x - CART.x) < CART.w / 2 + 6 && Math.abs(y - CART.y) < CART.h / 2 + 6) {
      cartOut = { at: now }
      hooks.onTap?.('cart')
      wake()
    }
  }
  const nowUp = (e: PointerEvent) => {
    now = performance.now()
    void e
    onUp()
  }
  live.c.addEventListener('pointerdown', onDown)
  live.c.addEventListener('pointermove', onMove)
  live.c.addEventListener('pointerup', nowUp)
  live.c.addEventListener('pointercancel', nowUp)
  const onResize = () => resize()
  addEventListener('resize', onResize)

  // ---------------------------------------------------------------- stills
  function runShot() {
    const runAt = (c: number, standing: boolean, t: (r: Run) => number) => {
      eraserUp = standing
      eraserLie = standing ? null : eraserLie
      const r = planRun(c, standing)!
      run = { r, t0: 0, keyAt0: keyNow, landed: 0, flipped: false, fell: false, snapped: true }
      shotT = t(r)
      if (r.end === End.Flip && shotT >= runLength(r) - r.kicks * KICK - 0.18) {
        eraserUp = false
        eraserLie = r.eraserLies
      }
    }
    const qc = Number(Q.get('clicks'))
    const qe = Q.get('eraser')
    const up = (def: boolean) => (qe === null ? def : qe !== '0')
    switch (SHOT) {
      case 'wound': {
        const c = qc || 40
        held = true
        winder.deg = c * 30 + 12
        keyNow = keyRest + winder.deg * D - keyLag(c)
        break
      }
      case 'air':
        runAt(qc || 54, up(true), (r) => topOfHop(r, 4))
        break
      case 'line':
        runAt(qc || 36, up(true), (r) => runLength(r) + 0.5)
        break
      case 'over':
        runAt(qc || 42, up(true), (r) => runLength(r) + 0.5)
        break
      case 'flip':
        runAt(qc || 60, up(true), (r) => runLength(r) - r.kicks * KICK + 0.27)
        break
      case 'edge':
        runAt(qc || 72, up(false), (r) => runLength(r) + 0.5)
        break
      case 'fall':
        runAt(qc || 78, up(false), (r) => {
          let at = 0
          for (const h of r.hops) {
            if (h.k === r.fellOn) return at + crossTime(h) + 0.2
            at += h.air + h.ground
          }
          return at
        })
        break
      case 'card':
        // after a fall: the picture is the top of the hop before the edge
        runAt(78, false, (r) => topOfHop(r, r.fellOn - 1))
        break
      case 'og':
        runAt(48, true, (r) => topOfHop(r, 5))
        break
      case 'run':
        // ?t= seconds into the run (for a contact strip of the motion), else after it
        if (qc) runAt(qc, up(true), (r) => (Q.get('t') !== null ? Number(Q.get('t')) : runLength(r) + 0.5))
        break
    }
    draw()
  }

  resize()
  if (SHOT) runShot()
  else if (Number(Q.get('clicks')) >= MIN_RUN) {
    // ?clicks= starts a run with that winding
    window.setTimeout(() => {
      now = performance.now()
      startRun(Math.min(SLIP, Math.floor(Number(Q.get('clicks')))))
    }, 400)
  }
  /** a 300 desk px square round the frog (where it is drawn now), from both layers */
  function crop(): HTMLCanvasElement {
    const p = run ? poseAt(run.r, shotT ?? (now - run.t0) / 1000, run.keyAt0) : restPose()
    const size = 300
    const cx = Math.min(390 - size / 2, Math.max(size / 2, p.x))
    const cy = Math.min(844 - size / 2, Math.max(EDGE_TOP + size / 2, p.y + ANCHOR * Math.cos(p.h)))
    const s = L.dpr * L.k
    const c = document.createElement('canvas')
    c.width = c.height = Math.round(size * s)
    const g = c.getContext('2d')!
    const sx = (cx - size / 2 + L.ox) * s
    const sy = (cy - size / 2 + L.oy) * s
    for (const l of [desk, live]) g.drawImage(l.c, sx, sy, size * s, size * s, 0, 0, c.width, c.height)
    return c
  }
  // hooks for the perf script and the stills (no user data)
  ;(window as unknown as { __hop: unknown }).__hop = {
    frameMs,
    wind: (c: number) => {
      held = true
      winder.deg = c * 30
      keyNow = keyRest + winder.deg * D
      wake()
    },
    release: () => onUp(),
    run: (c: number) => {
      now = performance.now()
      held = false
      startRun(c)
    },
  }
  hooks.onReady()

  return {
    clicks: () => winder.clicks,
    eraserStanding: () => eraserUp,
    frogAt: () => [rest.x, rest.y] as const,
    /** the card's picture: the frame at the top of the last run's last hop, else the frog now */
    snapshot: () => lastSnap ?? crop(),
    fallAt: () => toScreen(Math.max(40, Math.min(350, fellX)), 132),
    cartAt: () => toScreen(CART.x, CART.y),
    dispose() {
      cancelAnimationFrame(raf)
      removeEventListener('resize', onResize)
      live.c.removeEventListener('pointerdown', onDown)
      live.c.removeEventListener('pointermove', onMove)
      live.c.removeEventListener('pointerup', nowUp)
      live.c.removeEventListener('pointercancel', nowUp)
      host.replaceChildren()
    },
  }
}
