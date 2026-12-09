// Wind It Up / 上发条 (hop.integ.life): a tin wind-up frog on your half of an old school desk, and the chalk 三八线.
// Circle round the frog to wind the key, let go, and it hops up the desk until the spring runs down. Three turns stops
// on the line; four is over it; the eraser flips it; six and a half is off the far edge, and the teacher keeps it.
import { useEffect, useRef, useState } from 'react'
import { MoreMenu } from './components/MoreMenu'
import { Hint } from './components/Hint'
import { Tag } from './components/Tag'
import { applyMeta, t, type Key } from './i18n'
import { End, type Run, turns } from './model'
import { type GameApi, startGame } from './game'
import { landing, live, offer, peakEvery, sharePeak, trackLanding } from './share'
import { act, startAnalytics, track } from './analytics'
import { sound } from './sound'

const Q = new URLSearchParams(location.search)
const SHOT = Q.get('shot')
const OG = SHOT === 'og'
/** shots that show the interface */
const UI = !SHOT || ['frog', 'wound', 'air', 'line', 'over', 'flip', 'edge', 'fall', 'run', 'rival'].includes(SHOT)
const today = () => {
  const q = Q.get('date')
  if (q && /^\d{4}-\d{2}-\d{2}$/.test(q)) return new Date(`${q}T12:00:00`)
  return new Date()
}
const MONDAY = today().getDay() === 1
/** the sender's times over the line (?l=), for a recipient only: cards.ts hopRival, copied so the main bundle does not
 *  pull in cards.ts. Anything not ^\d{1,3}$ is ignored. Never sent to GA. */
const RIVAL: number | null = (() => {
  if (!landing.recipient && SHOT !== 'rival') return null
  const m = /^\d{1,3}$/.exec(Q.get('l') || '')
  return m ? Number(m[0]) : null
})()

const num = (k: string) => {
  try {
    return Number(localStorage.getItem(k)) || 0
  } catch {
    return 0
  }
}

type Line = { text: string; id: number; ms: number }
type Counts = { wind: number | null; hops: number; line: number; gone: number }
let booted = false

/** the light pill (hop joins LIGHT_TOYS in the shared MoreMenu at launch; until then the counter is styled here) */
const LIGHT_PILL =
  'inline-flex min-h-[40px] items-center gap-2 rounded-full border border-[#4A3A2C]/12 bg-[#FFF9F0]/82 px-[14px] text-sm font-medium leading-none text-[#4A3A2C]/90 shadow-[inset_0_1px_0_rgba(255,255,255,.7),0_4px_14px_rgba(74,58,44,.16)] backdrop-blur-md'

const turnsText = (c: number) => (Math.floor(turns(c) * 10) / 10).toFixed(1).replace(/\.0$/, '')
/** the GA `end` of a run: 0 own side, 1 on the line, 2 over, 3 flipped, 4 at the edge, 5 fell, 6 slipped */
const crossed = (e: End) => e === End.Over || e === End.Edge || e === End.Flip || e === End.Fell

/** CSS px from the top for the hint: the desk is scaled by min(w/390, h/844) and can be lifted by up to 40 desk px.
 *  The carved 「早」 ends at desk y = 626 and the loop's top edge is at 695: the hint goes in the gap between them. */
function hintTopFor(): number {
  const k = Math.min(window.innerWidth / 390, window.innerHeight / 844)
  // on a desktop (the desk as a column) the desk is not lifted
  const lift = window.innerWidth / k > 520 ? 8 : 40
  return Math.round(650 * k - lift)
}

export default function App() {
  const host = useRef<HTMLDivElement>(null)
  const api = useRef<GameApi | null>(null)
  const [touched, setTouched] = useState(false)
  // the hint sits above the frog and the pencilled loop round it, not on top of them (the default place, 80 px from
  // the bottom, is where the frog starts)
  const [hintTop, setHintTop] = useState(hintTopFor)
  useEffect(() => {
    const on = () => setHintTop(hintTopFor())
    window.addEventListener('resize', on)
    return () => window.removeEventListener('resize', on)
  }, [])
  const [card, setCard] = useState('')
  const [line, setLine] = useState<Line | null>(null)
  const [tag, setTag] = useState<Line | null>(null)
  const st = useRef({ runs: SHOT ? 0 : num('hop.runs'), best: SHOT ? 0 : num('hop.best'), line: SHOT ? 0 : num('hop.line'), gone: SHOT ? 0 : num('hop.gone') })
  const [counts, setCounts] = useState<Counts>({ wind: null, hops: 0, line: st.current.line, gone: st.current.gone })

  useEffect(() => {
    applyMeta('hop')
    const s = st.current
    const queue: Line[] = []
    let busyUntil = 0
    let timer = 0
    const show = (text: string, ms = 3200) => {
      // a still shows the last line set
      if (SHOT) return setLine({ text, id: performance.now() + Math.random(), ms: 60000 })
      queue.push({ text, id: performance.now() + Math.random(), ms })
      pump()
    }
    const pump = () => {
      const now = performance.now()
      if (now < busyUntil || !queue.length) return
      const l = queue.shift()!
      busyUntil = now + l.ms
      setLine(l)
      window.clearTimeout(timer)
      timer = window.setTimeout(() => {
        setLine(null)
        busyUntil = 0
        pump()
      }, l.ms)
    }
    /** the deskmate's and the teacher's lines: speech tags, not people */
    const say = (text: string, ms = 4200) => setTag({ text, id: performance.now() + Math.random(), ms: SHOT ? 60000 : ms })
    const once = new Set<string>()
    const oneLine = (key: Key, vars: Record<string, string | number> = {}, asTag = false) => {
      if (once.has(key)) return
      once.add(key)
      if (asTag) say(t(key, vars))
      else show(t(key, vars))
    }
    const save = (k: string, v: number) => {
      if (SHOT) return
      try {
        localStorage.setItem(k, String(v))
      } catch {
        /* private mode */
      }
    }
    const visit = { runs: 0, line: 0, gone: 0, flips: 0, resets: 0, lineStops: 0 }
    /** the card's numbers: times over the line, falls, the longest run that stayed on the desk (all on this device) */
    const data = () => ({ l: s.line, f: s.gone, b: s.best })
    const peak = (first: boolean, quiet = false) => {
      if (SHOT || !api.current) return
      const p = { snap: api.current.snapshot(), data: data() }
      if (first) sharePeak('hop', p, quiet)
      else peakEvery('hop', visit.runs, p)
    }

    // once per page (StrictMode runs this effect twice in development)
    if (!SHOT && !booted) {
      booted = true
      startAnalytics('hop')
      // the ?l= number is the sender's and stays out of GA
      trackLanding({})
    }
    // a recipient: the deskmate's record
    if (RIVAL !== null) window.setTimeout(() => say(t('hop_rival', { l: RIVAL }), 6000), SHOT ? 0 : 700)

    const ended = (r: Run) => {
      visit.runs++
      s.runs++
      save('hop.runs', s.runs)
      const hops = r.hops.length
      if (r.end !== End.Fell) {
        if (hops > s.best && r.end !== End.Slip) {
          s.best = hops
          save('hop.best', s.best)
        }
        if (!SHOT) act('hop')
      }
      if (crossed(r.end)) {
        visit.line++
        s.line++
        save('hop.line', s.line)
      }
      if (r.end === End.Fell) {
        visit.gone++
        s.gone++
        save('hop.gone', s.gone)
      }
      if (!SHOT) track('run', { c: Math.min(84, r.c), end: r.end })
      setCounts({ wind: null, hops, line: s.line, gone: s.gone })
      // the lines
      if (r.end === End.Own) oneLine('hop_g1', { n: hops })
      if (r.end === End.Line) show(t('hop_g2'))
      if (r.end === End.Over || r.end === End.Edge || r.end === End.Flip) {
        if (visit.line === 1) oneLine('hop_g3', {}, true)
        if (visit.line === 3) oneLine('hop_g4', {}, true)
      }
      if (r.end === End.Flip) oneLine('hop_g5')
      if (r.end === End.Edge) oneLine('hop_g6')
      if (r.end === End.Fell && visit.gone === 3) window.setTimeout(() => oneLine('hop_g8'), 1200)
      // peaks: the first stop on the line, the first flip, each fall; otherwise every so often
      if (r.end === End.Line && ++visit.lineStops === 1) peak(true)
      else if (r.end === End.Flip && ++visit.flips === 1) peak(true)
      // the second fall offers void at the edge: its card is refreshed without a slip, which would block the bubble
      else if (r.end === End.Fell) peak(true, visit.gone === 2)
      else peak(false)
    }

    const g = startGame(host.current!, {
      onReady: () => {
        if (SHOT === 'card') {
          void import('./card').then(async (m) => {
            const cd = await m.makeCard('hop', { snap: g.snapshot(), data: { l: 3, f: 1, b: 12 } })
            setCard(cd.url)
            document.body.dataset.ready = '1'
          })
          return
        }
        if (SHOT) {
          const c = Number(Q.get('clicks'))
          if (SHOT === 'wound') setCounts({ wind: c || 40, hops: 0, line: 0, gone: 0 })
          if (SHOT === 'line') {
            setCounts({ wind: null, hops: 6, line: 0, gone: 0 })
            show(t('hop_g2'))
          }
          if (SHOT === 'over') {
            setCounts({ wind: null, hops: 7, line: 1, gone: 0 })
            say(t('hop_g3'))
          }
          if (SHOT === 'flip') {
            setCounts({ wind: null, hops: 8, line: 2, gone: 0 })
            show(t('hop_g5'))
          }
          if (SHOT === 'edge') {
            setCounts({ wind: null, hops: 12, line: 3, gone: 0 })
            show(t('hop_g6'))
          }
          if (SHOT === 'fall') {
            setCounts({ wind: null, hops: 12, line: 4, gone: 1 })
            say(t('hop_g7'))
          }
          if (SHOT === 'frog' && MONDAY) show(t('hop_g13'))
        }
        document.body.dataset.ready = '1'
      },
      onFirst() {
        setTouched(true)
      },
      onClick(c) {
        setCounts((x) => ({ ...x, wind: c }))
      },
      onBack(deg) {
        // two full turns the wrong way
        if (deg >= 720 && !once.has('hop_g10')) {
          oneLine('hop_g10')
          if (!SHOT) track('wrong_way')
        }
      },
      onSlip() {
        oneLine('hop_g9')
      },
      onTwitch() {
        setCounts((x) => ({ ...x, wind: null }))
      },
      onRun() {
        if (!SHOT) act('wind')
        setCounts((x) => ({ ...x, wind: null }))
      },
      onFlip() {
        if (!SHOT) act('flip')
      },
      onFall() {
        // the tag lands with the clatter, after the half second of nothing
        window.setTimeout(() => say(t('hop_g7')), 500)
        // the second fall of the visit: an event link to void, where the frog went over
        if (visit.gone === 1 && !SHOT) offer('hop', 'fall', () => api.current?.fallAt() ?? null, 2600)
      },
      onRunEnd(r) {
        ended(r)
      },
      onPickUp(k) {
        if (!SHOT) track('picked_up', { k })
      },
      onEraserReset() {
        visit.resets++
        show(t('hop_g11'))
        if (!SHOT) track('eraser_reset', { n: visit.resets })
      },
      onTap(what) {
        if (what === 'carving') {
          oneLine('hop_g12')
          if (!SHOT) track('carving')
        } else {
          // the cartridge slides out 4 px and back; portals.ts counts the taps and offers blow from the second
          if (!SHOT) offer('hop', 'cart', () => api.current?.cartAt() ?? null)
        }
      },
    })
    api.current = g
    if (MONDAY && !SHOT) window.setTimeout(() => oneLine('hop_g13'), RIVAL !== null ? 7000 : 600)
    if (!SHOT) {
      live.data = data
      live.snap = () => api.current?.snapshot() ?? null
    }
    // the audio context costs ~100 ms to create: do it while idle, not on the first touch
    if (!SHOT) {
      const ric = (window as unknown as { requestIdleCallback?: (f: () => void, o?: object) => number }).requestIdleCallback
      if (ric) ric(() => sound.prewarm(), { timeout: 1500 })
      else window.setTimeout(() => sound.prewarm(), 600)
    }
    // the session, on leaving: once per new count
    let sent = ''
    const onVis = () => {
      if (document.visibilityState === 'hidden') sound.stop()
      if (SHOT || document.visibilityState !== 'hidden' || !visit.runs) return
      const key = `${s.runs}|${s.best}|${s.line}|${s.gone}`
      if (key === sent) return
      sent = key
      track('session_hop', { runs: s.runs, best: s.best, line: s.line, gone: s.gone })
    }
    document.addEventListener('visibilitychange', onVis)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVis)
      g.dispose()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const counter = counts.wind !== null ? t('hop_wind', { t: turnsText(counts.wind) }) : counts.hops ? t('hop_after', { h: counts.hops, l: counts.line, g: counts.gone }) : t('hop_wind', { t: '0' })

  return (
    <>
      <div ref={host} />
      {UI && (
        <div className="pointer-events-none fixed inset-x-0 top-3 z-10 flex justify-center select-none">
          <span className={`${LIGHT_PILL} tabular-nums`}>{counter}</span>
        </div>
      )}
      {line && !OG && (
        <div key={line.id} style={SHOT ? { animation: 'none' } : { animationDuration: `${line.ms}ms` }} className="hop-line pointer-events-none fixed inset-x-0 top-[60px] z-10 flex justify-center px-6 select-none">
          <span className="max-w-[340px] text-balance rounded-2xl bg-[#2B2A28]/80 px-3.5 py-1.5 text-center text-[15px] font-medium leading-snug tracking-wide text-[#FBF6EA] shadow-[0_4px_14px_rgba(0,0,0,.25)] backdrop-blur-sm">
            {line.text}
          </span>
        </div>
      )}
      {tag && !OG && <Tag key={tag.id} text={tag.text} ms={tag.ms} className={line ? 'top-[108px]' : 'top-[64px]'} paper="bg-[#FBF7EA] text-[#23324F] font-medium" />}
      {(!SHOT || Q.has('hint')) && <Hint text={t('hint_hop')} hidden={touched} toy="hop" top={hintTop} />}
      {OG && (
        <div className="pointer-events-none fixed left-[7%] top-1/2 flex w-[36%] -translate-y-1/2 flex-col justify-center gap-3 rounded-3xl bg-[#FBF7EA]/94 px-[3%] py-9 text-[#23324F] shadow-[0_10px_30px_rgba(40,30,20,.28)]">
          <div className="text-[68px] font-extrabold leading-none tracking-tight">{t('name_hop')}</div>
          <div className="max-w-[17ch] text-[26px] leading-snug text-[#23324F]/80">{t('hop_g3')}</div>
          <div className="mt-2 font-mono text-[18px] text-[#C0392B]">hop.integ.life</div>
        </div>
      )}
      {card && <img src={card} alt="" className="fixed inset-0 z-30 m-auto max-h-full max-w-full bg-[#4A5148] object-contain" />}
      {UI && <MoreMenu current="hop" />}
    </>
  )
}
