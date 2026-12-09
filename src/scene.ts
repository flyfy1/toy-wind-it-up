// Wind It Up: the desk (spec section 4), drawn once per resize onto the bottom canvas. An old two-seat school desk
// from above in late-afternoon light from a window on the left: yellow-brown varnish worn to bare wood where forearms
// rest, long grain, scratches, ink, a 「早」 carved and inked with ballpoint, a pen groove, and the chalk 三八线 with an
// older one above it. Your side has a pencil stub; the deskmate's side has a tin pencil case (lid open on its
// multiplication table, a game cartridge's corner inside) and the corner of an exercise book. Beyond the far edge
// (y < 120) is the classroom floor. Matt everywhere. The eraser and the frog are drawn live (game.ts).
import { EDGE_Y, LINE_Y, rng } from './model'

export const WOOD = '#C49A5A'
export const BARE = '#A8814A'
export const FLOOR = '#4A5148'
/** the carving and the cartridge corner, for taps (desk px) */
export const CARVING = { x: 92, y: 600, r: 26 }
export const CART = { x: 186, y: 230, w: 30, h: 22 }
export const CASE = { x0: 60, y0: 196, x1: 200, y1: 244, hinge: 212 }
export const PENCIL = { x: 300, y: 640 }

/** x positions of the deepest grain lines: the chalk skips over them */
const DEEP = [37, 118, 171, 252, 331]

type G = CanvasRenderingContext2D

/** the desk, in desk px, from x0 to x1 (wider than 0..390 on wide phones) and down to y1 */
export function drawDesk(g: G, x0: number, x1: number, y1: number, column: boolean) {
  const R = rng(97)
  // the classroom floor beyond the far edge (and, on a desktop, either side of the desk)
  g.fillStyle = FLOOR
  g.fillRect(x0 - 2, -2, x1 - x0 + 4, y1 + 4)
  floorTexture(g, x0, x1, column ? y1 : EDGE_Y, R)
  const dx0 = column ? 0 : x0
  const dx1 = column ? 390 : x1
  // the desk's shadow on the floor (cast right and down by the window light) and its far edge's thickness
  g.fillStyle = 'rgba(16,20,16,0.45)'
  g.fillRect(dx0 + 6, EDGE_Y - 4, dx1 - dx0, y1)
  g.save()
  g.beginPath()
  g.rect(dx0, EDGE_Y, dx1 - dx0, y1 - EDGE_Y + 2)
  g.clip()
  g.fillStyle = WOOD
  g.fillRect(dx0, EDGE_Y, dx1 - dx0, y1)
  // window light: warmer and brighter at the left, falling off to the right
  const lg = g.createLinearGradient(dx0, 0, dx1, 0)
  lg.addColorStop(0, 'rgba(255,226,170,0.16)')
  lg.addColorStop(0.45, 'rgba(255,226,170,0.04)')
  lg.addColorStop(1, 'rgba(60,36,10,0.10)')
  g.fillStyle = lg
  g.fillRect(dx0, EDGE_Y, dx1 - dx0, y1)
  // a broad slant of window light across the deskmate's side, very soft
  g.save()
  g.globalAlpha = 0.07
  g.fillStyle = '#FFE9B8'
  g.beginPath()
  g.moveTo(dx0, 250)
  g.lineTo(dx0 + 230, 150)
  g.lineTo(dx0 + 330, 150)
  g.lineTo(dx0, 400)
  g.closePath()
  g.fill()
  g.restore()
  // the window's falloff down the desk: warmer toward the top (nearer the window's height), the near corners in shade
  const top = g.createLinearGradient(0, EDGE_Y, 0, 844)
  top.addColorStop(0, 'rgba(255,214,150,0.16)')
  top.addColorStop(0.42, 'rgba(255,214,150,0.05)')
  top.addColorStop(0.62, 'rgba(255,214,150,0)')
  top.addColorStop(1, 'rgba(50,30,8,0.10)')
  g.fillStyle = top
  g.fillRect(dx0, EDGE_Y, dx1 - dx0, y1)
  for (const [cx, cy, r, a] of [[dx0 - 20, 880, 330, 0.2], [dx1 + 20, 880, 330, 0.26], [dx1 + 30, 140, 260, 0.12]] as const) {
    const v = g.createRadialGradient(cx, cy, 0, cx, cy, r)
    v.addColorStop(0, `rgba(45,26,6,${a})`)
    v.addColorStop(1, 'rgba(45,26,6,0)')
    g.fillStyle = v
    g.fillRect(dx0, EDGE_Y, dx1 - dx0, y1)
  }
  wornPatch(g, 195, Math.min(y1, 844) - 34, 170, 70, R)
  wornPatch(g, 300, 170, 110, 46, R)
  grain(g, dx0, dx1, y1, R)
  scratches(g, dx0, dx1, y1, R)
  ink(g, R)
  penGroove(g, dx0, dx1, Math.min(y1, 844) - 30)
  carving(g, CARVING.x, CARVING.y, R)
  chalk(g, dx0, dx1, R)
  windMark(g)
  pencil(g, PENCIL.x, PENCIL.y, -0.42)
  exerciseBook(g)
  pencilCase(g, R)
  dust(g, R)
  g.restore()
  // the far edge: a rounded nosing catching the light, then the drop to the floor
  const eg = g.createLinearGradient(0, EDGE_Y - 1, 0, EDGE_Y + 6)
  eg.addColorStop(0, 'rgba(60,36,10,0.65)')
  eg.addColorStop(0.25, 'rgba(255,230,180,0.38)')
  eg.addColorStop(1, 'rgba(255,230,180,0)')
  g.fillStyle = eg
  g.fillRect(dx0, EDGE_Y - 1, dx1 - dx0, 7)
  g.fillStyle = '#7A5A2E'
  g.fillRect(dx0, EDGE_Y - 4, dx1 - dx0, 3)
  if (column) {
    for (const [x, d] of [[dx0, -1], [dx1, 1]] as const) {
      g.fillStyle = '#7A5A2E'
      g.fillRect(d < 0 ? x - 3 : x, EDGE_Y - 4, 3, y1)
    }
  }
}

function floorTexture(g: G, x0: number, x1: number, y1: number, R: () => number) {
  // plain painted concrete, a little worn: faint mottling and one expansion joint
  for (let i = 0; i < (x1 - x0) * y1 * 0.004; i++) {
    g.fillStyle = `rgba(${R() < 0.5 ? '255,255,255' : '0,0,0'},${0.03 + R() * 0.05})`
    g.fillRect(x0 + R() * (x1 - x0), R() * y1, 0.6 + R() * 0.8, 0.6 + R() * 0.8)
  }
  g.strokeStyle = 'rgba(20,24,20,0.35)'
  g.lineWidth = 1
  g.beginPath()
  g.moveTo(x0, 52)
  g.lineTo(x1, 47)
  g.stroke()
}

function wornPatch(g: G, cx: number, cy: number, rx: number, ry: number, R: () => number) {
  // varnish rubbed off by forearms: blotches of bare wood, soft at the edge
  for (let i = 0; i < 90; i++) {
    const a = R() * Math.PI * 2
    const d = Math.sqrt(R())
    const x = cx + Math.cos(a) * rx * d
    const y = cy + Math.sin(a) * ry * d
    g.fillStyle = BARE
    g.globalAlpha = 0.05 + (1 - d) * 0.09
    g.beginPath()
    g.ellipse(x, y, 10 + R() * 26, 4 + R() * 9, (R() - 0.5) * 0.3, 0, Math.PI * 2)
    g.fill()
  }
  g.globalAlpha = 1
}

function grain(g: G, x0: number, x1: number, y1: number, R: () => number) {
  // long thin lines, about 6% darker, running up the desk; a few deep ones
  for (let x = x0; x < x1; x += 1.6 + R() * 3.2) {
    const deep = DEEP.some((d) => Math.abs(d - x) < 1.2)
    g.strokeStyle = deep ? 'rgba(80,50,14,0.22)' : `rgba(90,58,18,${0.04 + R() * 0.06})`
    g.lineWidth = deep ? 1.3 : 0.4 + R() * 0.9
    const ph = R() * 10
    const amp = 0.6 + R() * 2.2
    g.beginPath()
    for (let y = EDGE_Y; y <= y1; y += 12) {
      const xx = x + Math.sin(y / 97 + ph) * amp + Math.sin(y / 31 + ph * 2) * 0.4
      if (y === EDGE_Y) g.moveTo(xx, y)
      else g.lineTo(xx, y)
    }
    g.stroke()
  }
  for (const d of DEEP) {
    g.strokeStyle = 'rgba(70,44,12,0.28)'
    g.lineWidth = 1.1
    g.beginPath()
    for (let y = EDGE_Y; y <= y1; y += 12) {
      const xx = d + Math.sin(y / 97 + d) * 1.2
      if (y === EDGE_Y) g.moveTo(xx, y)
      else g.lineTo(xx, y)
    }
    g.stroke()
  }
  // two cathedral figures, where the board was cut through a knot's rings
  for (const [cx, cy, n] of [[300, 560, 6], [70, 300, 5]] as const) {
    for (let i = 0; i < n; i++) {
      g.strokeStyle = `rgba(90,58,18,${0.08 + R() * 0.05})`
      g.lineWidth = 0.8
      g.beginPath()
      const w = 6 + i * 6
      g.moveTo(cx - w, cy + 160)
      g.bezierCurveTo(cx - w, cy + 20, cx - w * 0.3, cy - 30 - i * 12, cx, cy - 34 - i * 12)
      g.bezierCurveTo(cx + w * 0.3, cy - 30 - i * 12, cx + w, cy + 20, cx + w, cy + 160)
      g.stroke()
    }
  }
}

function scratches(g: G, x0: number, x1: number, y1: number, R: () => number) {
  // through the varnish (pale) and dents (dark); mostly short, a few long ruler-cuts
  for (let i = 0; i < 70; i++) {
    const x = x0 + R() * (x1 - x0)
    const y = EDGE_Y + 8 + R() * (y1 - EDGE_Y - 16)
    const a = (R() - 0.5) * 1.6 + (R() < 0.5 ? 0 : Math.PI / 2)
    const l = 4 + R() * R() * 46
    g.strokeStyle = R() < 0.65 ? `rgba(236,206,150,${0.22 + R() * 0.25})` : `rgba(70,44,14,${0.18 + R() * 0.2})`
    g.lineWidth = 0.35 + R() * 0.5
    g.beginPath()
    g.moveTo(x, y)
    g.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + (R() - 0.5) * 2, y + Math.sin(a) * l * 0.5 + (R() - 0.5) * 2, x + Math.cos(a) * l, y + Math.sin(a) * l)
    g.stroke()
  }
  // a dent cluster where something was hammered with a pen cap
  for (let i = 0; i < 9; i++) {
    g.fillStyle = 'rgba(80,50,16,0.3)'
    g.beginPath()
    g.arc(338 + R() * 22, 742 + R() * 18, 0.6 + R() * 0.8, 0, Math.PI * 2)
    g.fill()
  }
}

function inkBlot(g: G, cx: number, cy: number, r: number, R: () => number, a = 0.55) {
  // ink soaked into the wood: spread further along the grain, pale inside, a darker tide-mark at its edge
  const pts: [number, number][] = []
  const n = 14
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2
    const rr = r * (0.7 + R() * 0.5)
    pts.push([cx + Math.cos(t) * rr * 0.8, cy + Math.sin(t) * rr * 1.35])
  }
  const blotPath = () => {
    g.beginPath()
    pts.forEach(([x, y], i) => {
      const [nx, ny] = pts[(i + 1) % n]
      if (i === 0) g.moveTo((x + nx) / 2, (y + ny) / 2)
      else g.quadraticCurveTo(x, y, (x + nx) / 2, (y + ny) / 2)
    })
    const [x, y] = pts[0]
    const [nx, ny] = pts[1]
    g.quadraticCurveTo(x, y, (x + nx) / 2, (y + ny) / 2)
    g.closePath()
  }
  blotPath()
  g.fillStyle = `rgba(35,50,95,${a * 0.45})`
  g.fill()
  g.strokeStyle = `rgba(25,32,70,${a * 0.4})`
  g.lineWidth = 0.6
  g.stroke()
  // a denser core where the drop landed
  g.fillStyle = `rgba(25,32,70,${a * 0.35})`
  g.beginPath()
  g.ellipse(cx - r * 0.1, cy - r * 0.1, r * 0.45, r * 0.6, 0.2, 0, Math.PI * 2)
  g.fill()
  // one drop that fell beside it
  g.fillStyle = `rgba(35,50,95,${a * 0.5})`
  g.beginPath()
  g.ellipse(cx + r * 1.5, cy + r * 1.1, r * 0.22, r * 0.3, 0, 0, Math.PI * 2)
  g.fill()
}

function ink(g: G, R: () => number) {
  inkBlot(g, 140, 628, 9, R, 0.75)
  inkBlot(g, 352, 536, 6, R, 0.5)
  inkBlot(g, 44, 760, 13, R, 0.3)
  inkBlot(g, 318, 300, 7, R, 0.45)
  // ballpoint doodles and a pen line that slipped
  g.strokeStyle = 'rgba(47,79,168,0.45)'
  g.lineWidth = 0.7
  g.beginPath()
  g.moveTo(246, 700)
  for (let i = 0; i < 18; i++) g.lineTo(246 + i * 2.4, 700 + Math.sin(i * 1.7) * 3)
  g.stroke()
  g.beginPath()
  g.moveTo(20, 520)
  g.quadraticCurveTo(70, 540, 128, 531)
  g.stroke()
  // a little spiral somebody drew in a boring lesson
  g.beginPath()
  for (let i = 0; i < 60; i++) {
    const t = i * 0.3
    const r = 0.6 * t
    const x = 362 + Math.cos(t) * r
    const y = 404 + Math.sin(t) * r
    if (i === 0) g.moveTo(x, y)
    else g.lineTo(x, y)
  }
  g.stroke()
}

function penGroove(g: G, x0: number, x1: number, y: number) {
  // the pen groove along the near edge: a shallow channel, dark at its far wall, lit on its near lip
  const gg = g.createLinearGradient(0, y - 5, 0, y + 6)
  gg.addColorStop(0, 'rgba(60,38,10,0.5)')
  gg.addColorStop(0.35, 'rgba(90,60,22,0.28)')
  gg.addColorStop(0.8, 'rgba(120,84,40,0.12)')
  gg.addColorStop(1, 'rgba(255,230,180,0.3)')
  g.fillStyle = gg
  g.fillRect(x0, y - 5, x1 - x0, 11)
  g.fillStyle = 'rgba(255,232,190,0.35)'
  g.fillRect(x0, y + 6, x1 - x0, 1)
}

/** a groove cut with a compass point or a penknife: polylines with wobble, inked with blue ballpoint */
function carving(g: G, cx: number, cy: number, R: () => number) {
  const s = 1
  const J = () => (R() - 0.5) * 1.4
  const strokes: [number, number][][] = [
    // 日
    [[-10, -17], [-10.5, -1.5]],
    [[-10, -17], [10, -17.5], [10.5, -1.5]],
    [[-10, -9], [10, -9.5]],
    [[-10.5, -1.5], [10.5, -1.5]],
    // 十
    [[-17, 5], [17.5, 4]],
    [[0, -1.5], [0.5, 18]],
  ].map((st) => st.map(([x, y]) => [cx + x * s + J(), cy + y * s + J()] as [number, number]))
  g.lineCap = 'round'
  g.lineJoin = 'round'
  // compass-point holes round it, each with a crushed ring
  for (let i = 0; i < 7; i++) {
    const a = R() * Math.PI * 2
    const d = 24 + R() * 14
    const x = cx + Math.cos(a) * d
    const y = cy + Math.sin(a) * d
    g.fillStyle = 'rgba(236,206,150,0.35)'
    g.beginPath()
    g.arc(x + 0.4, y + 0.4, 1.4, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = 'rgba(52,34,12,0.85)'
    g.beginPath()
    g.arc(x, y, 0.8, 0, Math.PI * 2)
    g.fill()
  }
  // each stroke as short cuts, so the groove's width and line wander the way a penknife's do
  const cuts = (st: [number, number][]) => {
    const out: { a: [number, number]; b: [number, number]; w: number; ink: number }[] = []
    for (let i = 0; i < st.length - 1; i++) {
      const [x0, y0] = st[i]
      const [x1, y1] = st[i + 1]
      const n = Math.max(2, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 1.6))
      let prev: [number, number] = [x0, y0]
      for (let j = 1; j <= n; j++) {
        const u = j / n
        const next: [number, number] = [x0 + (x1 - x0) * u + (R() - 0.5) * 0.35, y0 + (y1 - y0) * u + (R() - 0.5) * 0.35]
        const end = Math.min(u, 1 - u + 1 / n) * n
        out.push({ a: prev, b: next, w: (2.2 + R() * 1.4) * Math.min(1, 0.45 + end * 0.3), ink: R() })
        prev = next
      }
    }
    return out
  }
  const seg = (c: { a: [number, number]; b: [number, number] }, ox: number, oy: number) => {
    g.beginPath()
    g.moveTo(c.a[0] + ox, c.a[1] + oy)
    g.lineTo(c.b[0] + ox, c.b[1] + oy)
    g.stroke()
  }
  for (const st of strokes) {
    const cs = cuts(st)
    // the lip on the lit side, where the knife lifted a sliver, and the groove's dark wall in shadow
    g.strokeStyle = 'rgba(236,204,146,0.6)'
    for (const c of cs) {
      g.lineWidth = c.w + 0.9
      seg(c, 0.8, 0.8)
    }
    g.strokeStyle = '#6B4A22'
    for (const c of cs) {
      g.lineWidth = c.w
      seg(c, 0, 0)
    }
    g.strokeStyle = 'rgba(40,26,8,0.85)'
    for (const c of cs) {
      g.lineWidth = c.w * 0.4
      seg(c, -c.w * 0.22, -c.w * 0.18)
    }
    // ballpoint rubbed into the bottom of the groove: patchy, gone where the cut was shallow
    for (const c of cs) {
      if (c.ink < 0.28) continue
      g.strokeStyle = `rgba(47,79,168,${0.45 + c.ink * 0.4})`
      g.lineWidth = c.w * 0.42
      seg(c, 0.15, 0.1)
    }
  }
  // blue ink that went over the edges of the groove
  g.strokeStyle = 'rgba(47,79,168,0.3)'
  g.lineWidth = 0.6
  for (let i = 0; i < 6; i++) {
    const st = strokes[Math.floor(R() * strokes.length)]
    const p = st[0]
    g.beginPath()
    g.moveTo(p[0] + (R() - 0.5) * 3, p[1] + (R() - 0.5) * 3)
    g.lineTo(p[0] + (R() - 0.5) * 9, p[1] + (R() - 0.5) * 9)
    g.stroke()
  }
}

/** the 三八线: dusty chalk, slightly wavy, broken over deep grain, smudged in the middle; an older one above */
function chalk(g: G, x0: number, x1: number, R: () => number) {
  const yAt = (x: number, y0: number) => y0 + Math.sin(x / 37) * 0.8 + Math.sin(x / 11 + 1) * 0.35 + (x - 195) * 0.004
  const line = (y0: number, alpha: number, w: number) => {
    // chalk drawn along a ruler: grains caught on the wood's tooth, thick where it was pressed, thin where it skipped
    let press = 0.8
    for (let x = x0; x < x1; x += 0.35) {
      press = Math.max(0.35, Math.min(1, press + (R() - 0.5) * 0.12))
      if (DEEP.some((d) => Math.abs(d - x) < 0.9 + (d % 3) * 0.5)) continue
      // the sleeve smudge: thinner and wiped in the middle
      const sm = Math.max(0, 1 - Math.abs(x - 196) / 26)
      const y = yAt(x, y0)
      for (let j = 0; j < 3; j++) {
        if (R() > press) continue
        const a = alpha * (0.35 + R() * 0.65) * (1 - sm * 0.65)
        g.fillStyle = `rgba(244,241,234,${a})`
        const s = 0.4 + R() * 0.9
        g.fillRect(x + (R() - 0.5) * 0.6, y + (R() - 0.5) * w * (0.7 + press * 0.5), s, s)
      }
    }
    // dust either side of it
    for (let i = 0; i < (x1 - x0) * 1.4; i++) {
      const x = x0 + R() * (x1 - x0)
      const y = yAt(x, y0) + (R() - 0.5) * 7 * (R() + 0.3)
      g.fillStyle = `rgba(244,241,234,${alpha * (0.08 + R() * 0.22)})`
      g.fillRect(x, y, 0.5 + R() * 0.8, 0.5 + R() * 0.6)
    }
  }
  line(LINE_Y - 4, 0.25, 2.6)
  line(LINE_Y, 0.7, 3)
  // where a sleeve crossed it: a wide pale smear pulled down and to the right
  for (let i = 0; i < 40; i++) {
    const t = R()
    g.fillStyle = `rgba(244,241,234,${0.03 + R() * 0.05})`
    g.beginPath()
    g.ellipse(184 + t * 30 + (R() - 0.5) * 6, LINE_Y + 2 + t * 9 + (R() - 0.5) * 4, 4 + R() * 6, 1.2 + R() * 1.5, 0.35, 0, Math.PI * 2)
    g.fill()
  }
}

/** where the frog is wound from, and the pencilled loop round it (desk px): the frog's start plus its anchor */
export const WIND_MARK = { x: 195, y: 758, r: 63 }

/**
 * Somebody has pencilled a loop with an arrowhead round the spot where the frog is wound: clockwise, the only way the
 * key turns. Soft graphite on varnish: gone over twice and not quite on the same line, lighter where the pencil
 * skipped the grain, a smudge where a sleeve crossed it. It has its own random numbers so the rest of the desk does
 * not move.
 */
function windMark(g: G) {
  const R = rng(4107)
  const { x: cx, y: cy, r } = WIND_MARK
  const A0 = (158 * Math.PI) / 180
  const A1 = (378 * Math.PI) / 180
  g.save()
  g.lineCap = 'round'
  g.lineJoin = 'round'
  for (let pass = 0; pass < 2; pass++) {
    const wob = R() * 6
    const off = pass ? 1.6 : 0
    const from = A0 + (pass ? 0.16 : 0)
    const to = A1 - (pass ? 0.1 : 0)
    g.strokeStyle = `rgba(58,56,62,${pass ? 0.3 : 0.5})`
    g.lineWidth = pass ? 0.9 : 1.25
    let pen = false
    g.beginPath()
    for (let i = 0; i <= 80; i++) {
      const a = from + ((to - from) * i) / 80
      // a hand-drawn circle: a little egg-shaped, with a slow wobble
      const rr = r + off + Math.sin(a * 2 + wob) * 1.6 + Math.sin(a * 5.3 + wob * 2) * 0.7 + (R() - 0.5) * 0.5
      const px = cx + Math.cos(a) * rr * 1.03
      const py = cy + Math.sin(a) * rr * 0.97
      // the pencil skips where it crosses a deep grain line
      const skip = DEEP.some((d) => Math.abs(px - d) < 1.4) || R() < 0.03
      if (skip) {
        pen = false
        continue
      }
      if (pen) g.lineTo(px, py)
      else g.moveTo(px, py)
      pen = true
    }
    g.stroke()
  }
  // the arrowhead at the clockwise end: two quick strokes, the second overshooting
  const tipA = A1
  const tx = cx + Math.cos(tipA) * r * 1.03
  const ty = cy + Math.sin(tipA) * r * 0.97
  const dir = tipA + Math.PI / 2
  g.strokeStyle = 'rgba(58,56,62,0.55)'
  g.lineWidth = 1.3
  for (const [da, len] of [[2.55, 11], [-2.5, 13]] as const) {
    g.beginPath()
    g.moveTo(tx + Math.cos(dir) * 2, ty + Math.sin(dir) * 2)
    g.lineTo(tx + Math.cos(dir + da) * len, ty + Math.sin(dir + da) * len)
    g.stroke()
  }
  // graphite dragged by a sleeve across the top of the loop
  const sm = g.createLinearGradient(cx - 30, 0, cx + 34, 0)
  sm.addColorStop(0, 'rgba(58,56,62,0)')
  sm.addColorStop(0.4, 'rgba(58,56,62,0.10)')
  sm.addColorStop(1, 'rgba(58,56,62,0)')
  g.fillStyle = sm
  g.beginPath()
  g.ellipse(cx + 2, cy - r * 0.97 + 1, 32, 3.2, 0.08, 0, Math.PI * 2)
  g.fill()
  g.restore()
}

function pencil(g: G, x: number, y: number, a: number) {
  g.save()
  g.translate(x, y)
  g.rotate(a)
  // shadow, right and down
  g.fillStyle = 'rgba(60,36,8,0.32)'
  g.beginPath()
  g.roundRect(-16, -1.5, 40, 7, 3)
  g.fill()
  // painted hexagonal body: three facets seen
  g.fillStyle = '#9C2E25'
  g.fillRect(-18, -3.5, 26, 7)
  g.fillStyle = '#B9392E'
  g.fillRect(-18, -3.5, 26, 2.4)
  g.fillStyle = '#7C231C'
  g.fillRect(-18, 1.6, 26, 1.9)
  // the flat end, chewed
  g.fillStyle = '#E8D3A6'
  g.beginPath()
  g.ellipse(-18, 0, 1.2, 3.5, 0, 0, Math.PI * 2)
  g.fill()
  g.fillStyle = 'rgba(60,40,20,0.5)'
  g.beginPath()
  g.arc(-18, 0, 0.9, 0, Math.PI * 2)
  g.fill()
  // sharpened cone, the scalloped paint edge, the graphite
  g.fillStyle = '#E2C38F'
  g.beginPath()
  g.moveTo(8, -3.5)
  g.quadraticCurveTo(9.4, -2.2, 8.2, -1)
  g.quadraticCurveTo(9.4, 0.6, 8.2, 1.8)
  g.quadraticCurveTo(9.2, 3, 8, 3.5)
  g.lineTo(18, 0.6)
  g.lineTo(18, -0.6)
  g.closePath()
  g.fill()
  g.fillStyle = 'rgba(150,110,60,0.35)'
  g.beginPath()
  g.moveTo(9, 1.2)
  g.lineTo(18, 0.6)
  g.lineTo(9, 3.2)
  g.closePath()
  g.fill()
  g.fillStyle = '#3A3A3C'
  g.beginPath()
  g.moveTo(15, -0.9)
  g.lineTo(20.5, 0)
  g.lineTo(15, 0.9)
  g.closePath()
  g.fill()
  g.restore()
}

function exerciseBook(g: G) {
  // the corner of an exercise book in the top left: a kraft cover, 姓名 and 班级 with nothing written on the lines
  g.save()
  g.translate(-14, 124)
  g.rotate(-0.07)
  g.fillStyle = 'rgba(50,30,6,0.35)'
  g.fillRect(3, 4, 118, 64)
  // the pages' edges under the cover
  g.fillStyle = '#F2EBD8'
  g.fillRect(0, 2, 117, 61)
  g.strokeStyle = 'rgba(120,100,70,0.35)'
  g.lineWidth = 0.4
  for (let i = 0; i < 4; i++) {
    g.beginPath()
    g.moveTo(0, 62 - i * 0.7)
    g.lineTo(116.5, 62 - i * 0.7)
    g.stroke()
  }
  g.fillStyle = '#C9A46B'
  g.beginPath()
  g.moveTo(0, 0)
  g.lineTo(115, 0)
  g.lineTo(115, 56)
  g.quadraticCurveTo(112, 60, 106, 60.5)
  g.lineTo(0, 60.5)
  g.closePath()
  g.fill()
  // the cover is worn pale at its corner and creased
  g.fillStyle = 'rgba(240,220,170,0.25)'
  g.beginPath()
  g.moveTo(115, 40)
  g.lineTo(115, 56)
  g.quadraticCurveTo(112, 60, 106, 60.5)
  g.lineTo(90, 60.5)
  g.closePath()
  g.fill()
  g.strokeStyle = 'rgba(110,80,40,0.35)'
  g.lineWidth = 0.6
  g.beginPath()
  g.moveTo(98, 60.5)
  g.lineTo(115, 47)
  g.stroke()
  // the printed fields
  g.fillStyle = 'rgba(70,50,30,0.85)'
  g.font = '600 7.5px "PingFang SC","Noto Sans SC","Microsoft YaHei",sans-serif'
  g.textBaseline = 'alphabetic'
  g.fillText('姓名', 36, 26)
  g.fillText('班级', 36, 44)
  g.strokeStyle = 'rgba(70,50,30,0.7)'
  g.lineWidth = 0.6
  g.beginPath()
  g.moveTo(54, 27)
  g.lineTo(104, 27)
  g.moveTo(54, 45)
  g.lineTo(104, 45)
  g.stroke()
  // a printed rule round the label
  g.strokeStyle = 'rgba(70,50,30,0.45)'
  g.strokeRect(30, 13, 80, 39)
  g.restore()
}

function pencilCase(g: G, R: () => number) {
  const { x0, y0, x1, y1, hinge } = CASE
  // shadow
  g.fillStyle = 'rgba(50,30,6,0.38)'
  g.beginPath()
  g.roundRect(x0 + 4, y0 + 4, x1 - x0, y1 - y0, 3)
  g.fill()
  // the lid, opened past upright and leaning back: we see its inside, printed with the multiplication table
  g.fillStyle = '#2A5F97'
  g.beginPath()
  g.roundRect(x0 + 1, y0, x1 - x0 - 2, hinge - y0 + 2, 2)
  g.fill()
  g.fillStyle = '#E9E4D2'
  g.fillRect(x0 + 5, y0 + 2.5, x1 - x0 - 10, hinge - y0 - 4)
  // rows of 2 px marks: 九九表, not readable
  g.fillStyle = 'rgba(40,60,110,0.75)'
  for (let r = 0; r < 4; r++) {
    for (let cIdx = 0; cIdx <= r * 2 + 2 && cIdx < 12; cIdx++) {
      const x = x0 + 8 + cIdx * 10.5
      const y = y0 + 4.5 + r * 2.4
      g.fillRect(x, y, 2 + (cIdx % 2), 1.1)
      g.fillRect(x + 3.6, y, 3, 1.1)
    }
  }
  // the hinge, rusty
  g.fillStyle = '#5A3F2A'
  g.fillRect(x0 + 2, hinge - 1, x1 - x0 - 4, 2.4)
  for (let i = 0; i < 9; i++) {
    g.fillStyle = `rgba(138,75,42,${0.5 + R() * 0.4})`
    g.beginPath()
    g.arc(x0 + 6 + R() * (x1 - x0 - 12), hinge + (R() - 0.5) * 2.5, 0.8 + R() * 1.4, 0, Math.PI * 2)
    g.fill()
  }
  // the box: printed blue tin with a rolled rim
  g.fillStyle = '#2F6FB0'
  g.beginPath()
  g.roundRect(x0, hinge, x1 - x0, y1 - hinge, [0, 0, 4, 4])
  g.fill()
  g.fillStyle = '#1C3550'
  g.beginPath()
  g.roundRect(x0 + 3, hinge + 2.5, x1 - x0 - 6, y1 - hinge - 6, 2)
  g.fill()
  // two pencils inside, and the cartridge corner at the right end
  for (const [yy, col] of [[hinge + 8, '#3E7D4A'], [hinge + 14, '#C99A2E']] as const) {
    g.fillStyle = col
    g.fillRect(x0 + 6, yy, 96, 4.4)
    g.fillStyle = 'rgba(255,255,255,0.18)'
    g.fillRect(x0 + 6, yy, 96, 1.2)
    g.fillStyle = '#E2C38F'
    g.beginPath()
    g.moveTo(x0 + 102, yy)
    g.lineTo(x0 + 110, yy + 2.2)
    g.lineTo(x0 + 102, yy + 4.4)
    g.closePath()
    g.fill()
    g.fillStyle = '#333'
    g.beginPath()
    g.moveTo(x0 + 108, yy + 1.5)
    g.lineTo(x0 + 110.5, yy + 2.2)
    g.lineTo(x0 + 108, yy + 2.9)
    g.closePath()
    g.fill()
  }
  cartridgeCorner(g, 0)
  // the blue print's rim, dented, and worn bare along the edge
  g.strokeStyle = '#8FA6BE'
  g.lineWidth = 1
  g.beginPath()
  g.roundRect(x0 + 0.5, hinge + 0.5, x1 - x0 - 1, y1 - hinge - 1, [0, 0, 4, 4])
  g.stroke()
  g.strokeStyle = 'rgba(185,180,168,0.9)'
  g.setLineDash([2, 5, 1, 7, 3, 4])
  g.stroke()
  g.setLineDash([])
  // a dent near the front corner: a dark crescent and a lit one
  g.strokeStyle = 'rgba(10,20,40,0.5)'
  g.lineWidth = 1
  g.beginPath()
  g.arc(x0 + 26, y1 - 1, 4, Math.PI * 1.15, Math.PI * 1.85)
  g.stroke()
  g.strokeStyle = 'rgba(200,220,240,0.45)'
  g.beginPath()
  g.arc(x0 + 26.6, y1 - 0.4, 4, Math.PI * 1.2, Math.PI * 1.8)
  g.stroke()
}

/** the yellow game cartridge's corner in the pencil case, slid out by `out` px */
export function cartridgeCorner(g: G, out: number) {
  const { x, y, w, h } = CART
  g.save()
  g.beginPath()
  g.rect(CASE.x0 + 3, CASE.hinge + 2.5, CASE.x1 - CASE.x0 - 6, CASE.y1 - CASE.hinge - 6)
  g.clip()
  g.translate(out, 0)
  g.fillStyle = 'rgba(0,0,0,0.4)'
  g.fillRect(x - w / 2 + 1.5, y - h / 2 + 1.5, w, h)
  g.fillStyle = '#E8B93A'
  g.beginPath()
  g.roundRect(x - w / 2, y - h / 2, w, h, 2)
  g.fill()
  // the label recess and the grip ridges
  g.fillStyle = 'rgba(120,80,10,0.25)'
  g.fillRect(x - w / 2 + 12, y - h / 2 + 3, 16, h - 6)
  g.fillStyle = 'rgba(255,240,190,0.45)'
  for (let i = 0; i < 3; i++) g.fillRect(x - w / 2 + 3 + i * 2.4, y - h / 2 + 3, 1, h - 6)
  // dusty gold contacts at the open end
  g.fillStyle = '#2E5A2E'
  g.fillRect(x - w / 2 - 3, y - h / 2 + 2, 3, h - 4)
  for (let i = 0; i < 7; i++) {
    g.fillStyle = i % 3 === 1 ? '#B89C58' : '#D4B464'
    g.fillRect(x - w / 2 - 3, y - h / 2 + 2.6 + i * 2.4, 2.6, 1.3)
  }
  g.fillStyle = 'rgba(200,190,170,0.35)'
  g.fillRect(x - w / 2 - 3, y - h / 2 + 2, 3, h - 4)
  g.restore()
}

function dust(g: G, R: () => number) {
  // at most 20 specks, lit by the window
  for (let i = 0; i < 18; i++) {
    g.fillStyle = `rgba(255,244,220,${0.25 + R() * 0.35})`
    g.beginPath()
    g.arc(R() * 390, EDGE_Y + 20 + R() * 680, 0.4 + R() * 0.6, 0, Math.PI * 2)
    g.fill()
  }
}
