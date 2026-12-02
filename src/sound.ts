// Wind It Up's sound (spec section 6), synthesised with the shared AudioEngine: a tin toy's clicks and clacks, the
// motor's whirr between hops, and three silences that matter: the half second before the clatter of a fall, and the
// frog landing on the chalk line (the hop, plus nothing).
import { audio } from './engine/AudioEngine'
import { haptic } from './engine/juice'

/** silent while hidden, and in the scripted stills */
const STILL = new URLSearchParams(location.search).has('shot')
const quiet = () => STILL || document.hidden

/** a continuous voice: looped noise or a sawtooth through a band-pass, gain set from outside */
type Voice = { g: GainNode; f: BiquadFilterNode; o?: OscillatorNode }
let whirrV: Voice | null = null
let freeV: Voice | null = null
function whirrVoice(): Voice | null {
  const ctx = audio.ctx
  if (!ctx) return null
  if (whirrV) return whirrV
  const o = ctx.createOscillator()
  o.type = 'sawtooth'
  o.frequency.value = 60
  const f = ctx.createBiquadFilter()
  f.type = 'bandpass'
  f.frequency.value = 1200
  f.Q.value = 1.2
  const g = ctx.createGain()
  g.gain.value = 0
  o.connect(f).connect(g).connect(ctx.destination)
  o.start()
  whirrV = { g, f, o }
  return whirrV
}
function freeVoice(): Voice | null {
  const ctx = audio.ctx
  if (!ctx) return null
  if (freeV) return freeV
  const len = ctx.sampleRate
  const buf = ctx.createBuffer(1, len, ctx.sampleRate)
  const d = buf.getChannelData(0)
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1
  const src = ctx.createBufferSource()
  src.buffer = buf
  src.loop = true
  const f = ctx.createBiquadFilter()
  f.type = 'bandpass'
  f.frequency.value = 900
  f.Q.value = 2
  const g = ctx.createGain()
  g.gain.value = 0
  src.connect(f).connect(g).connect(ctx.destination)
  src.start()
  freeV = { g, f }
  return freeV
}
const setGain = (v: Voice | null, gain: number, tc = 0.02) => {
  if (!v || !audio.ctx) return
  const t = audio.ctx.currentTime
  v.g.gain.cancelScheduledValues(t)
  v.g.gain.setTargetAtTime(gain, t, tc)
}

/** a tin clack: two 2 ms clicks 12 ms apart, rings at 700 Hz and 1.9 kHz */
function clack(gain = 1, delay = 0) {
  audio.noise({ dur: 0.002, gain: 0.16 * gain, filter: 'highpass', freq: 2500, q: 0.7, attack: 0.0003, delay })
  audio.noise({ dur: 0.002, gain: 0.12 * gain, filter: 'highpass', freq: 2500, q: 0.7, attack: 0.0003, delay: delay + 0.012 })
  audio.tone({ freq: 700, type: 'triangle', dur: 0.04, gain: 0.05 * gain, attack: 0.001, delay })
  audio.tone({ freq: 1900, type: 'sine', dur: 0.04, gain: 0.03 * gain, attack: 0.001, delay })
}

let freeAt = 0

export const sound = {
  unlock() {
    audio.unlock()
  },
  prewarm() {
    if (STILL) return
    audio.prewarm()
  },
  /** one winding click: band-pass rising from 1.8 to 2.6 kHz with c, and the tin body's 400 Hz ring; dry and high
   *  when overwound */
  click(c: number, over: boolean) {
    if (quiet()) return
    if (over) audio.noise({ dur: 0.003, gain: 0.14, filter: 'bandpass', freq: 3400, q: 5, attack: 0.0003 })
    else {
      audio.noise({ dur: 0.003, gain: 0.12, filter: 'bandpass', freq: 1800 + Math.min(1, c / 72) * 800, q: 4, attack: 0.0003 })
      audio.tone({ freq: 400, type: 'sine', dur: 0.02, gain: 0.03, attack: 0.001 })
    }
    haptic(3)
  },
  /** the ratchet freewheeling (wrong way): soft noise while moving */
  freewheel() {
    if (quiet()) return
    const v = freeVoice()
    setGain(v, 0.01, 0.01)
    freeAt = performance.now()
    window.setTimeout(() => {
      if (performance.now() - freeAt >= 70) setGain(v, 0, 0.02)
    }, 80)
  },
  /** a landing; `onLine` is the chalk-line stop (the hop, then nothing) */
  land() {
    if (quiet()) return
    clack()
    haptic(6)
  },
  /** the motor between hops: on, at a rate (1 full, slowing to 0.4 over the last hops); 0 is off */
  whirr(rate: number) {
    if (quiet() || rate <= 0) return setGain(whirrV, 0, 0.03)
    const v = whirrVoice()
    if (!v || !audio.ctx) return
    v.o!.frequency.setTargetAtTime(60 * rate, audio.ctx.currentTime, 0.05)
    setGain(v, 0.015 * Math.min(1, rate + 0.3), 0.02)
  },
  eraser() {
    if (quiet()) return
    audio.tone({ freq: 120, type: 'sine', dur: 0.05, gain: 0.2, attack: 0.002 })
    haptic(8)
  },
  /** a fall: 0.5 s of silence, then five clacks with falling gain over 0.6 s (from off screen) */
  fall() {
    if (quiet()) return
    for (let i = 0; i < 5; i++) clack(1.2 * (1 - i * 0.18), 0.5 + i * 0.13 + Math.random() * 0.03)
    window.setTimeout(() => haptic([8, 40, 6, 40, 4]), 500)
  },
  /** the spring slips: one clack at double gain, then a 0.4 s buzz falling from 90 to 30 Hz */
  slip() {
    if (quiet()) return
    clack(2)
    audio.tone({ freq: 90, freqEnd: 30, type: 'sawtooth', dur: 0.4, gain: 0.08, attack: 0.005, delay: 0.02 })
    haptic(25)
  },
  stop() {
    setGain(whirrV, 0, 0.02)
    setGain(freeV, 0, 0.02)
  },
}
