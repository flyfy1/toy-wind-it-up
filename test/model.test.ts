// node --test test/  (Node 23+ strips the types). Reproduces the outcome table in the spec (section 3) exactly, for
// both eraser states, at every click count from 0 to 84, plus the winder's ratchet.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { EDGE_Y, End, type Run, Winder, crossed, hopLengths, planRun } from '../src/model.ts'

type Want =
  | 'twitch'
  | { stop: [number, number]; end: End }
  | { flip: [number, number]; on: number; kicks: number }
  | { fall: number }
  | 'slip'

/** [first c, last c, eraser standing, eraser down] (the spec's table, one row per half turn) */
const TABLE: [number, number, Want, Want | 'same'][] = [
  [0, 5, 'twitch', 'same'],
  [6, 11, { stop: [195, 714], end: End.Own }, 'same'],
  [12, 17, { stop: [196, 676], end: End.Own }, 'same'],
  [18, 23, { stop: [197, 622], end: End.Own }, 'same'],
  [24, 29, { stop: [200, 568], end: End.Own }, 'same'],
  [30, 35, { stop: [205, 514], end: End.Own }, 'same'],
  [36, 41, { stop: [210, 461], end: End.Line }, 'same'],
  [42, 47, { stop: [218, 407], end: End.Over }, 'same'],
  [48, 53, { stop: [226, 354], end: End.Over }, 'same'],
  [54, 59, { flip: [232, 322], on: 8, kicks: 1 }, { stop: [236, 301], end: End.Over }],
  [60, 65, { flip: [234, 307], on: 8, kicks: 2 }, { stop: [247, 248], end: End.Over }],
  [66, 71, { flip: [234, 307], on: 8, kicks: 3 }, { stop: [260, 196], end: End.Over }],
  [72, 77, { flip: [234, 307], on: 8, kicks: 4 }, { stop: [274, 143], end: End.Edge }],
  [78, 83, { flip: [234, 307], on: 8, kicks: 5 }, { fall: 12 }],
  [84, 84, 'slip', 'same'],
]

function check(r: Run | null, w: Want, label: string) {
  if (w === 'twitch') return assert.equal(r, null, label)
  assert.ok(r, label)
  const at = [Math.round(r.x), Math.round(r.y)]
  if (w === 'slip') {
    assert.equal(r.end, End.Slip, label)
    assert.equal(r.hops.length, 1, label)
    assert.equal(r.hops[0].len, 22, label)
    return
  }
  if ('stop' in w) {
    assert.deepEqual(at, w.stop, label)
    assert.equal(r.end, w.end, label)
    return
  }
  if ('flip' in w) {
    assert.equal(r.end, End.Flip, label)
    assert.deepEqual(at, w.flip, label)
    assert.equal(r.flipOn, w.on, label)
    assert.equal(r.kicks, w.kicks, label)
    assert.ok(r.eraserLies, label)
    return
  }
  assert.equal(r.end, End.Fell, label)
  assert.equal(r.fellOn, w.fall, label)
  assert.ok(r.y < EDGE_Y, label)
}

for (const [c0, c1, up, down] of TABLE) {
  test(`table: c ${c0} to ${c1}`, () => {
    for (let c = c0; c <= c1; c++) {
      check(planRun(c, true), up, `c=${c} eraser standing`)
      check(planRun(c, false), down === 'same' ? up : down, `c=${c} eraser down`)
    }
  })
}

test('three turns is exactly the line, and the window is half a turn wide', () => {
  const on = []
  for (let c = 0; c <= 84; c++) if (planRun(c, true)?.end === End.Line) on.push(c)
  assert.deepEqual(on, [36, 37, 38, 39, 40, 41])
})

test('the edge run is 23 px short of the edge', () => {
  assert.equal(Math.round(planRun(72, false)!.y - EDGE_Y), 23)
})

test('hop lengths', () => {
  assert.deepEqual(hopLengths(1), [22])
  assert.deepEqual(hopLengths(2), [38, 22])
  assert.deepEqual(hopLengths(4), [54, 54, 38, 22])
})

test('twelve hops take about four seconds', () => {
  const r = planRun(72, false)!
  assert.equal(r.hops.length, 12)
  assert.ok(Math.abs(r.secs - 4) < 0.15, String(r.secs))
})

test('the first long run meets the eraser; the second goes past it', () => {
  assert.equal(planRun(60, true)!.end, End.Flip)
  assert.notEqual(planRun(60, false)!.end, End.Flip)
})

test('crossed the line', () => {
  assert.equal(crossed(planRun(36, true)!), false)
  assert.equal(crossed(planRun(42, true)!), true)
  assert.equal(crossed(planRun(78, false)!), true)
})

test('winder: one click per 30 degrees clockwise, a ratchet the other way', () => {
  const w = new Winder()
  w.press(0)
  let clicks = 0
  for (let i = 1; i <= 36; i++) clicks += w.move(((i * 10) / 180) * Math.PI)
  assert.equal(clicks, 12)
  assert.equal(w.clicks, 12)
  for (let i = 35; i >= 0; i--) w.move(((i * 10) / 180) * Math.PI)
  assert.equal(w.clicks, 12)
  assert.ok(Math.abs(w.back - 360) < 1e-6)
})
