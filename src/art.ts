// Wind It Up: the baked sprites (spec section 4). The frog is a lithographed tinplate toy seen from above: flat print
// (no gradients but one soft lacquer band along the back and a dark rim), two pressed halves with a seam, four bent
// tabs beside their slots, bare tin worn through at the rim and the high points, stamped tin legs with printed feet,
// and a brass butterfly key. Everything else is matt. Light comes from a window off the left.
// Each bake takes S, device px per desk px, and returns a canvas drawn centred on the object.
import { rng } from './model'

export interface Spr {
  c: HTMLCanvasElement
  /** size in desk px (the canvas is this times S) */
  w: number
  h: number
}

const mk = (w: number, h: number, S: number) => {
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.ceil(w * S))
  c.height = Math.max(1, Math.ceil(h * S))
  const g = c.getContext('2d')!
  g.scale(S, S)
  return { c, g }
}

export const INK = {
  green: '#3E8E41',
  spot: '#2C6B33',
  yellow: '#E8C63A',
  cream: '#EFE3B5',
  tin: '#B9B4A8',
  tinHi: '#D9D5CB',
  leg: '#A9A59A',
  foot: '#E0742A',
  rust: '#8A4B2A',
  /** the lead's brief asks for a brass key (the spec said bare steel #8E9196) */
  key: '#B8963E',
  keyDark: '#7A6024',
  keyHi: '#DCC27A',
}

type P = [number, number]

/** a closed smooth curve through the points (Catmull-Rom as Béziers) */
function smooth(g: CanvasRenderingContext2D, pts: P[], closed = true) {
  const n = pts.length
  const at = (i: number) => pts[closed ? (i + n) % n : Math.max(0, Math.min(n - 1, i))]
  g.moveTo(pts[0][0], pts[0][1])
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const p0 = at(i - 1)
    const p1 = at(i)
    const p2 = at(i + 1)
    const p3 = at(i + 2)
    g.bezierCurveTo(p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6, p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6, p2[0], p2[1])
  }
  if (closed) g.closePath()
}

const mirror = (right: P[]): P[] => [...right, ...right.slice(1, -1).reverse().map(([x, y]) => [-x, y] as P)]

/** the body's outline, right half from the nose round to the tail (frog faces -y) */
const BODY_R: P[] = [
  [0, -33],
  [8.5, -31.5],
  [13.5, -27],
  [15.5, -18],
  [19.5, -7],
  [22.2, 4],
  [21.6, 15],
  [16.5, 23.5],
  [7.5, 28.3],
  [0, 29.4],
]
const BODY = mirror(BODY_R)
const scaled = (pts: P[], sx: number, sy: number, oy = 0): P[] => pts.map(([x, y]) => [x * sx, (y - oy) * sy + oy])

export function bodyPath(g: CanvasRenderingContext2D, sx = 1, sy = 1) {
  g.beginPath()
  smooth(g, scaled(BODY, sx, sy, -2))
}

/** a sprite's half extents: the folded pose fits 76 x 58, the kicked one is longer */
export const FROG = { w: 64, h: 116, cy: 54 }

// ---------------------------------------------------------------- legs (stamped tin plate, printed feet)

function plate(g: CanvasRenderingContext2D, pts: P[], w: number) {
  // a flat strip of tin w wide along the polyline, rounded joints, with a pressed rib down its middle
  g.lineJoin = 'round'
  g.lineCap = 'round'
  g.beginPath()
  g.moveTo(pts[0][0], pts[0][1])
  for (const p of pts.slice(1)) g.lineTo(p[0], p[1])
  g.strokeStyle = '#55524B'
  g.lineWidth = w + 1.1
  g.stroke()
  g.strokeStyle = INK.leg
  g.lineWidth = w
  g.stroke()
  // the lit edge (the window is to the left) and the pressed rib
  g.save()
  g.translate(-w * 0.22, -w * 0.12)
  g.strokeStyle = 'rgba(232,228,218,0.55)'
  g.lineWidth = w * 0.22
  g.stroke()
  g.restore()
  g.strokeStyle = 'rgba(70,66,58,0.35)'
  g.lineWidth = 0.55
  g.stroke()
}

/** a printed orange foot: three splayed toes from the ankle a, pointing along angle th */
function foot(g: CanvasRenderingContext2D, a: P, th: number, len: number, side: number) {
  g.save()
  g.translate(a[0], a[1])
  g.rotate(th)
  g.beginPath()
  g.moveTo(-1.8, 0)
  const toes = [-0.55, 0, 0.55]
  for (const s of toes) {
    const tx = Math.sin(s) * len
    const ty = -Math.cos(s) * len
    g.lineTo(tx - Math.cos(s) * 1.1, ty - Math.sin(s) * 1.1)
    g.arc(tx, ty, 1.25, s + Math.PI, s, false)
  }
  g.lineTo(1.8, 0)
  g.closePath()
  g.fillStyle = '#6B3A16'
  g.save()
  g.translate(0.35, 0.35)
  g.fill()
  g.restore()
  g.fillStyle = INK.foot
  g.fill()
  // worn through at the toe tips
  g.fillStyle = INK.tin
  const t0 = toes[side > 0 ? 2 : 0]
  g.beginPath()
  g.arc(Math.sin(t0) * len, -Math.cos(t0) * len, 0.7, 0, Math.PI * 2)
  g.fill()
  g.restore()
}

function frontLegs(g: CanvasRenderingContext2D) {
  for (const s of [-1, 1]) {
    const hip: P = [s * 12, -13]
    const elbow: P = [s * 22.5, -15]
    const wrist: P = [s * 23.5, -24]
    plate(g, [hip, elbow, wrist], 4.2)
    foot(g, wrist, s * 0.35, 6, s)
  }
}

function backLegs(g: CanvasRenderingContext2D, kicked: boolean) {
  if (!kicked) {
    for (const s of [-1, 1]) {
      const hip: P = [s * 15, 14]
      const knee: P = [s * 27.5, 5]
      const ankle: P = [s * 25.5, 25]
      plate(g, [hip, knee, ankle], 5)
      foot(g, ankle, Math.PI - s * 0.25, 8.5, -s)
    }
    return
  }
  // one bent plate: the bar under the rear and both legs kicked straight out behind
  plate(g, [[-9, 27], [9, 27]], 4)
  for (const s of [-1, 1]) {
    const hip: P = [s * 9, 27]
    const knee: P = [s * 19, 33]
    const ankle: P = [s * 19.5, 44]
    plate(g, [hip, knee, ankle], 4.6)
    foot(g, ankle, Math.PI - s * 0.18, 8.5, -s)
  }
}

// ---------------------------------------------------------------- the print

function blob(g: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number, R: () => number, n = 7) {
  const pts: P[] = []
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2
    const k = 0.82 + R() * 0.3
    pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k])
  }
  g.beginPath()
  smooth(g, pts)
}

/** bare tin showing through the paint: broken 1 px scratches following a path */
function wearAlong(g: CanvasRenderingContext2D, R: () => number, w = 1) {
  const dash: number[] = []
  for (let i = 0; i < 14; i++) dash.push(0.6 + R() * 2.6, 1.5 + R() * 7)
  g.setLineDash(dash)
  g.lineDashOffset = R() * 20
  g.strokeStyle = INK.tin
  g.lineWidth = w
  g.stroke()
  g.setLineDash([])
}

function tab(g: CanvasRenderingContext2D, x: number, y: number, a: number) {
  // a dark slot, and beside it the tab that came up through it and was bent flat: bare tin, 3 x 5
  g.save()
  g.translate(x, y)
  g.rotate(a)
  g.fillStyle = 'rgba(22,26,18,0.85)'
  g.fillRect(-2.6, -2.6, 1.1, 5.2)
  g.fillStyle = 'rgba(0,0,0,0.28)'
  g.fillRect(-1.2, -2.1, 3.4, 5.2)
  g.fillStyle = INK.tin
  g.fillRect(-1.5, -2.5, 3, 5)
  g.fillStyle = INK.tinHi
  g.fillRect(-1.5, -2.5, 3, 0.7)
  g.fillRect(-1.5, -2.5, 0.6, 5)
  g.fillStyle = 'rgba(80,76,66,0.55)'
  g.fillRect(1.0, -2.5, 0.5, 5)
  g.restore()
}

function eye(g: CanvasRenderingContext2D, x: number, y: number, s: number, R: () => number) {
  // a pressed dome printed white, a thin red ring, a black pupil: wide and blank
  g.fillStyle = 'rgba(20,40,18,0.45)'
  g.beginPath()
  g.arc(x + 0.5, y + 0.6, 6.6, 0, Math.PI * 2)
  g.fill()
  g.fillStyle = '#F7F3E6'
  g.beginPath()
  g.arc(x, y, 6.2, 0, Math.PI * 2)
  g.fill()
  g.strokeStyle = '#C8382B'
  g.lineWidth = 0.8
  g.beginPath()
  g.arc(x + s * 0.4, y - 0.3, 3.9, 0, Math.PI * 2)
  g.stroke()
  g.fillStyle = '#16140F'
  g.beginPath()
  g.arc(x + s * 0.4, y - 0.3, 2.9, 0, Math.PI * 2)
  g.fill()
  g.fillStyle = '#F7F3E6'
  g.beginPath()
  g.arc(x + s * 0.4 - 1, y - 1.3, 0.75, 0, Math.PI * 2)
  g.fill()
  // the dome's rim, printed green, and the paint rubbed off its top
  g.strokeStyle = '#2C6B33'
  g.lineWidth = 0.9
  g.beginPath()
  g.arc(x, y, 6.2, 0, Math.PI * 2)
  g.stroke()
  g.beginPath()
  g.arc(x, y, 5.6, -2.5, -1.1)
  wearAlong(g, R, 0.9)
}

function printedBack(g: CanvasRenderingContext2D, R: () => number) {
  // the bottom half shows as a cream rim; the printed top half sits just inside it
  bodyPath(g)
  g.fillStyle = INK.cream
  g.fill()
  bodyPath(g, 0.93, 0.965)
  g.fillStyle = INK.green
  g.fill()
  g.save()
  bodyPath(g, 0.93, 0.965)
  g.clip()
  // a yellow stripe down each side, printed with a straight edge
  for (const s of [-1, 1]) {
    g.beginPath()
    g.moveTo(s * 12.5, -19)
    g.quadraticCurveTo(s * 18.5, -2, s * 15.5, 21)
    g.strokeStyle = INK.yellow
    g.lineWidth = 3
    g.lineCap = 'butt'
    g.stroke()
  }
  // spots, darker, each with a 1 px yellow outline
  const spots: [number, number, number, number][] = [
    [0, -9, 5.2, 6.4],
    [-8.5, 4, 3.6, 3.2],
    [8, 2, 3.2, 3.8],
    [-1, 13.5, 4.6, 3.6],
    [-5.5, -19.5, 2.4, 2.1],
    [6, -19, 2.2, 2.4],
    [10.5, 13.5, 2.4, 2.1],
    [-11, 15.5, 2, 2.2],
  ]
  const SR = rng(77)
  for (const [x, y, rx, ry] of spots) {
    const seed = SR() * 1000
    blob(g, x, y, rx + 1, ry + 1, rng(seed))
    g.fillStyle = INK.yellow
    g.fill()
    blob(g, x, y, rx, ry, rng(seed))
    g.fillStyle = INK.spot
    g.fill()
  }
  // the printed mouth and nostrils
  g.strokeStyle = '#1F3F1E'
  g.lineWidth = 0.9
  g.beginPath()
  g.moveTo(-8, -28.6)
  g.quadraticCurveTo(0, -25.8, 8, -28.6)
  g.stroke()
  g.fillStyle = '#1F3F1E'
  for (const s of [-1, 1]) {
    g.beginPath()
    g.ellipse(s * 2.3, -31, 0.7, 0.5, 0, 0, Math.PI * 2)
    g.fill()
  }
  // the one gloss: a broad soft lacquer band along the back, 14 px wide, 18% white
  const band = g.createLinearGradient(-12, 0, 2, 0)
  band.addColorStop(0, 'rgba(255,255,255,0)')
  band.addColorStop(0.3, 'rgba(255,255,255,0.18)')
  band.addColorStop(0.7, 'rgba(255,255,255,0.18)')
  band.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = band
  g.beginPath()
  g.ellipse(-5, -1, 7, 24, -0.05, 0, Math.PI * 2)
  g.fill()
  // the darker rim, 2 px
  bodyPath(g, 0.93, 0.965)
  g.strokeStyle = 'rgba(20,40,18,0.32)'
  g.lineWidth = 4
  g.stroke()
  g.restore()
  // the seam where the halves were pressed together, and the outer edge
  bodyPath(g, 0.93, 0.965)
  g.strokeStyle = 'rgba(28,30,20,0.7)'
  g.lineWidth = 0.7
  g.stroke()
  bodyPath(g, 0.965, 0.982)
  g.strokeStyle = 'rgba(255,250,235,0.35)'
  g.lineWidth = 0.5
  g.stroke()
  bodyPath(g)
  g.strokeStyle = 'rgba(60,52,30,0.75)'
  g.lineWidth = 0.7
  g.stroke()
  // wear: bare tin at the rim in broken scratches, more on the left (the hand that holds it)
  bodyPath(g, 0.985, 0.992)
  wearAlong(g, R, 1)
  bodyPath(g, 0.95, 0.975)
  wearAlong(g, R, 0.7)
  // the nose is the high point
  g.beginPath()
  g.arc(0, -27.5, 5, -2.3, -0.8)
  wearAlong(g, R, 1)
  // a few hairline scratches across the print
  g.strokeStyle = 'rgba(185,180,168,0.55)'
  g.lineWidth = 0.45
  for (let i = 0; i < 7; i++) {
    const x = -12 + R() * 24
    const y = -18 + R() * 38
    const a = -0.6 + R() * 1.2
    const l = 2 + R() * 5
    g.beginPath()
    g.moveTo(x, y)
    g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l)
    g.stroke()
  }
  // four bent tabs
  tab(g, -10.5, -7, 0.08)
  tab(g, 10.5, -7, -0.08 + Math.PI)
  tab(g, -12, 16, -0.12)
  tab(g, 12, 16, 0.12 + Math.PI)
  // rust freckles round the tabs and the rim
  const rust: [number, number, number][] = [
    [-13.6, -8.8, 0.9],
    [13.2, 18.6, 1.1],
    [-3.5, 27.2, 0.8],
    [17.8, -3, 0.7],
  ]
  for (const [x, y, r] of rust) {
    g.fillStyle = INK.rust
    g.globalAlpha = 0.85
    blob(g, x, y, r, r * 0.8, R, 5)
    g.fill()
    g.globalAlpha = 0.4
    g.beginPath()
    g.arc(x + r * 1.4, y + r * 0.6, r * 0.45, 0, Math.PI * 2)
    g.fill()
    g.globalAlpha = 1
  }
  // eyes last: they are domes standing on the head
  eye(g, -9.5, -23.5, -1, R)
  eye(g, 9.5, -23.5, 1, R)
}

/** the frog right side up: legs folded (on the desk) or kicked out (in the air) */
export function bakeFrog(S: number, kicked: boolean): Spr {
  const { c, g } = mk(FROG.w, FROG.h, S)
  g.translate(FROG.w / 2, FROG.cy)
  const R = rng(1234)
  frontLegs(g)
  backLegs(g, kicked)
  // the body's own contact shadow on its legs
  g.save()
  g.translate(1.2, 1.4)
  bodyPath(g)
  g.fillStyle = 'rgba(30,25,15,0.35)'
  g.fill()
  g.restore()
  printedBack(g, R)
  return { c, w: FROG.w, h: FROG.h }
}

/** the frog on its back: the cream underside, a printed panel line, the winding shaft's end */
export function bakeBelly(S: number): Spr {
  const { c, g } = mk(FROG.w, FROG.h, S)
  g.translate(FROG.w / 2, FROG.cy)
  const R = rng(4321)
  bodyPath(g)
  g.fillStyle = '#D8CC9C'
  g.fill()
  bodyPath(g, 0.95, 0.975)
  g.fillStyle = INK.cream
  g.fill()
  // the printed panel line and a printed border
  g.strokeStyle = 'rgba(120,96,50,0.6)'
  g.lineWidth = 0.8
  g.beginPath()
  g.roundRect(-11, -18, 22, 36, 7)
  g.stroke()
  g.strokeStyle = 'rgba(62,142,65,0.75)'
  g.lineWidth = 1.4
  bodyPath(g, 0.86, 0.92)
  g.stroke()
  // the seam and the slots the tabs come through
  bodyPath(g, 0.95, 0.975)
  g.strokeStyle = 'rgba(28,30,20,0.6)'
  g.lineWidth = 0.6
  g.stroke()
  bodyPath(g)
  g.strokeStyle = 'rgba(60,52,30,0.75)'
  g.lineWidth = 0.7
  g.stroke()
  for (const [x, y] of [[-10.5, -7], [10.5, -7], [-12, 16], [12, 16]] as P[]) {
    g.fillStyle = 'rgba(30,26,18,0.8)'
    g.fillRect(x - 0.6, y - 2.5, 1.2, 5)
  }
  bodyPath(g, 0.985, 0.992)
  wearAlong(g, R, 1)
  // the winding shaft's end, and the wheel housing round it
  g.fillStyle = 'rgba(120,96,50,0.35)'
  g.beginPath()
  g.arc(0, 9, 5.5, 0, Math.PI * 2)
  g.fill()
  g.fillStyle = '#8E9196'
  g.beginPath()
  g.arc(0, 9, 2.6, 0, Math.PI * 2)
  g.fill()
  g.fillStyle = '#C9CCD0'
  g.beginPath()
  g.arc(-0.7, 8.3, 0.9, 0, Math.PI * 2)
  g.fill()
  // rivets
  g.fillStyle = INK.tin
  for (const [x, y] of [[0, -22], [0, 22]] as P[]) {
    g.beginPath()
    g.arc(x, y, 1.3, 0, Math.PI * 2)
    g.fill()
  }
  return { c, w: FROG.w, h: FROG.h }
}

/** the legs of the frog on its back, one phase of the kick (drawn under the belly, twice, for the blur) */
export function bakeBackLegs(S: number, phase: number): Spr {
  const { c, g } = mk(FROG.w, FROG.h, S)
  g.translate(FROG.w / 2, FROG.cy)
  const out = phase
  // on its back the frog is mirrored left to right; the legs are the same plates, seen from below
  for (const s of [-1, 1]) {
    plate(g, [[s * 12, -13], [s * (21 + out * 3), -17 - out * 2], [s * (22 + out * 2), -25 - out * 2]], 4)
    foot(g, [s * (22 + out * 2), -25 - out * 2], s * 0.4, 6, s)
  }
  plate(g, [[-9, 26], [9, 26]], 4)
  for (const s of [-1, 1]) {
    const knee: P = [s * (22 - out * 4), 14 + out * 18]
    const ankle: P = [s * (26 - out * 7), 27 + out * 17]
    plate(g, [[s * 9, 26], knee, ankle], 4.6)
    foot(g, ankle, Math.PI - s * (0.4 - out * 0.3), 8.5, -s)
  }
  return { c, w: FROG.w, h: FROG.h }
}

/** the butterfly key: two loops, 20 px across, a round shaft. Drawn with its shadow offset by (dx, dy) */
export function bakeKey(S: number): { key: Spr; shadow: Spr } {
  const W = 26
  const draw = (g: CanvasRenderingContext2D, fill: string | null) => {
    g.beginPath()
    for (const s of [-1, 1]) {
      // a loop: a rounded lobe with a hole
      g.moveTo(s * 2, -2.2)
      g.bezierCurveTo(s * 4, -7.4, s * 10.6, -7.6, s * 10.5, 0)
      g.bezierCurveTo(s * 10.6, 7.6, s * 4, 7.4, s * 2, 2.2)
      g.closePath()
      g.moveTo(s * 8.1, 0)
      g.ellipse(s * 6.9, 0, 1.2, 2.2, 0, 0, Math.PI * 2, s > 0)
    }
    g.moveTo(3, 0)
    g.arc(0, 0, 3, 0, Math.PI * 2)
    if (fill) {
      g.fillStyle = fill
      g.fill('evenodd')
    }
  }
  const key = mk(W, W, S)
  key.g.translate(W / 2, W / 2)
  draw(key.g, INK.key)
  // stamped brass: a darker edge, the lit upper-left of each loop, the shaft's cap
  key.g.strokeStyle = INK.keyDark
  key.g.lineWidth = 0.6
  key.g.stroke()
  key.g.save()
  key.g.clip('evenodd')
  key.g.strokeStyle = INK.keyHi
  key.g.lineWidth = 1.1
  key.g.translate(-0.6, -0.6)
  draw(key.g, null)
  key.g.stroke()
  key.g.restore()
  key.g.fillStyle = INK.keyDark
  key.g.beginPath()
  key.g.arc(0, 0, 1.9, 0, Math.PI * 2)
  key.g.fill()
  key.g.fillStyle = INK.keyHi
  key.g.beginPath()
  key.g.arc(-0.5, -0.5, 1.1, 0, Math.PI * 2)
  key.g.fill()
  const sh = mk(W, W, S)
  sh.g.translate(W / 2, W / 2)
  draw(sh.g, 'rgba(12,22,8,0.42)')
  return { key: { c: key.c, w: W, h: W }, shadow: { c: sh.c, w: W, h: W } }
}

/** the frog's cast shadow, soft (blur in desk px) */
export function bakeShadow(S: number, blur: number, kicked: boolean): Spr {
  const pad = 10
  const w = FROG.w + pad * 2
  const h = FROG.h + pad * 2
  const { c, g } = mk(w, h, S)
  // draw far off the canvas and let the shadow land on it: blurred without ctx.filter
  const off = 1000
  g.translate(w / 2 - off, pad + FROG.cy)
  g.shadowColor = 'rgba(40,24,6,0.5)'
  g.shadowBlur = blur * S
  g.shadowOffsetX = off * S
  g.fillStyle = '#000'
  bodyPath(g, 1.02, 1)
  g.fill()
  g.lineCap = 'round'
  g.lineJoin = 'round'
  g.strokeStyle = '#000'
  g.lineWidth = 5
  const legs: P[][] = kicked
    ? [[[-9, 27], [-19, 33], [-19.5, 48]], [[9, 27], [19, 33], [19.5, 48]], [[-12, -13], [-22.5, -15], [-23.5, -28]], [[12, -13], [22.5, -15], [23.5, -28]]]
    : [[[-15, 14], [-27.5, 5], [-25.5, 30]], [[15, 14], [27.5, 5], [25.5, 30]], [[-12, -13], [-22.5, -15], [-23.5, -28]], [[12, -13], [22.5, -15], [23.5, -28]]]
  for (const l of legs) {
    g.beginPath()
    g.moveTo(l[0][0], l[0][1])
    for (const p of l.slice(1)) g.lineTo(p[0], p[1])
    g.stroke()
  }
  return { c, w, h }
}

// ---------------------------------------------------------------- the eraser (two-tone, cut on a slant, no sleeve)

/** standing on end (22 x 12 from above, with a tall shadow) or lying down (40 x 22) */
export function bakeEraser(S: number, standing: boolean): Spr {
  const w = standing ? 60 : 50
  const h = standing ? 30 : 34
  const { c, g } = mk(w, h, S)
  const R = rng(standing ? 11 : 12)
  if (standing) {
    g.translate(18, h / 2)
    // the tall shadow, cast to the right and a little down (the window is to the left)
    // (an eraser on end is about 3 cm tall; in low afternoon light its shadow is about twice that, soft at the tip)
    const sg = g.createLinearGradient(6, 0, 30, 0)
    sg.addColorStop(0, 'rgba(60,36,8,0.42)')
    sg.addColorStop(1, 'rgba(60,36,8,0.08)')
    g.fillStyle = sg
    g.beginPath()
    g.moveTo(6, -6)
    g.lineTo(28, -4)
    g.quadraticCurveTo(32, 1.5, 28, 7.5)
    g.lineTo(6, 6.5)
    g.closePath()
    g.fill()
    // the side wall, foreshortened, seen just past the top end: the pink and blue running down to the desk
    g.fillStyle = '#C86F70'
    g.fillRect(9, -6, 4, 12)
    g.fillStyle = '#56709F'
    g.fillRect(9, -1, 4, 7)
    // the top end, seen from above: 22 x 12, half pink, half blue, the corners worn round
    g.beginPath()
    g.roundRect(-11, -6, 22, 12, 3)
    g.fillStyle = '#E88C8C'
    g.fill()
    g.save()
    g.clip()
    g.fillStyle = '#6F8FC9'
    g.beginPath()
    g.moveTo(1, -7)
    g.lineTo(12, -7)
    g.lineTo(12, 7)
    g.lineTo(-2, 7)
    g.closePath()
    g.fill()
    // the right side wall, just visible: darker
    g.fillStyle = 'rgba(60,30,30,0.18)'
    g.fillRect(9, -6, 2, 12)
    // grey smudges from use
    for (let i = 0; i < 5; i++) {
      g.fillStyle = `rgba(80,80,90,${0.08 + R() * 0.1})`
      g.beginPath()
      g.ellipse(-8 + R() * 16, -4 + R() * 8, 1.5 + R() * 2.5, 1 + R() * 1.5, R() * 3, 0, Math.PI * 2)
      g.fill()
    }
    g.restore()
    g.strokeStyle = 'rgba(90,40,40,0.35)'
    g.lineWidth = 0.6
    g.beginPath()
    g.roundRect(-11, -6, 22, 12, 3)
    g.stroke()
    return { c, w, h }
  }
  g.translate(w / 2, h / 2)
  g.fillStyle = 'rgba(60,36,8,0.3)'
  g.beginPath()
  g.roundRect(-18, -9, 40, 22, 5)
  g.fill()
  g.beginPath()
  g.roundRect(-20, -11, 40, 22, 5)
  g.fillStyle = '#E88C8C'
  g.fill()
  g.save()
  g.clip()
  // cut on a slant: the blue half
  g.fillStyle = '#6F8FC9'
  g.beginPath()
  g.moveTo(-1, -12)
  g.lineTo(21, -12)
  g.lineTo(21, 12)
  g.lineTo(5, 12)
  g.closePath()
  g.fill()
  // the cut face: a thin lighter line where pink meets blue
  g.strokeStyle = 'rgba(255,240,240,0.45)'
  g.lineWidth = 0.6
  g.beginPath()
  g.moveTo(-1, -12)
  g.lineTo(5, 12)
  g.stroke()
  for (let i = 0; i < 7; i++) {
    g.fillStyle = `rgba(80,80,90,${0.07 + R() * 0.1})`
    g.beginPath()
    g.ellipse(-17 + R() * 34, -8 + R() * 16, 2 + R() * 3, 1 + R() * 2, R() * 3, 0, Math.PI * 2)
    g.fill()
  }
  // the worn end, rubbed round and grey
  g.fillStyle = 'rgba(90,85,90,0.25)'
  g.beginPath()
  g.ellipse(-19, 0, 4, 10, 0, 0, Math.PI * 2)
  g.fill()
  g.restore()
  g.strokeStyle = 'rgba(90,40,40,0.35)'
  g.lineWidth = 0.6
  g.beginPath()
  g.roundRect(-20, -11, 40, 22, 5)
  g.stroke()
  return { c, w, h }
}
