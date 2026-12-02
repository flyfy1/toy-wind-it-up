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

const Q = new URLSearchParams(location.search)
const SHOT = Q.get('shot')
const OG = SHOT === 'og'
/** shots that show the interface */
const UI = !SHOT || ['frog', 'wound', 'air', 'line', 'over', 'flip', 'edge', 'fall', 'run'].includes(SHOT)
const today = () => {
  const q = Q.get('date')
  if (q && /^\d{4}-\d{2}-\d{2}$/.test(q)) return new Date(`${q}T12:00:00`)
  return new Date()
}
const MONDAY = today().getDay() === 1

type Line = { text: string; id: number; ms: number }
type Counts = { wind: number | null; hops: number; line: number; gone: number }

/** the light pill (hop joins LIGHT_TOYS in the shared MoreMenu at launch; until then the counter is styled here) */
const LIGHT_PILL =
  'inline-flex min-h-[40px] items-center gap-2 rounded-full border border-[#4A3A2C]/12 bg-[#FFF9F0]/82 px-[14px] text-sm font-medium leading-none text-[#4A3A2C]/90 shadow-[inset_0_1px_0_rgba(255,255,255,.7),0_4px_14px_rgba(74,58,44,.16)] backdrop-blur-md'

const turnsText = (c: number) => (Math.floor(turns(c) * 10) / 10).toFixed(1).replace(/\.0$/, '')

export default function App() {
  const host = useRef<HTMLDivElement>(null)
  const api = useRef<GameApi | null>(null)
  const [touched, setTouched] = useState(false)
  const [card, setCard] = useState('')
  const [line, setLine] = useState<Line | null>(null)
  const [tag, setTag] = useState<Line | null>(null)
  const [counts, setCounts] = useState<Counts>({ wind: null, hops: 0, line: 0, gone: 0 })

  useEffect(() => {
    applyMeta('hop')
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
    const say = (text: string, ms = 4200) => setTag({ text, id: performance.now() + Math.random(), ms: SHOT ? 60000 : ms })
    const once = new Set<string>()
    const oneLine = (key: Key, vars: Record<string, string | number> = {}, asTag = false) => {
      if (once.has(key)) return
      once.add(key)
      if (asTag) say(t(key, vars))
      else show(t(key, vars))
    }
    const visit = { line: 0, gone: 0, hops: 0 }
    let wrongShown = false

    const onEnd = (r: Run) => {
      visit.hops = r.hops.length
      if (r.end === End.Over || r.end === End.Edge || r.end === End.Flip) visit.line++
      if (r.end === End.Own) oneLine('hop_g1', { n: r.hops.length })
      if (r.end === End.Line) show(t('hop_g2'))
      if (r.end === End.Over || r.end === End.Edge || r.end === End.Flip) {
        if (visit.line === 1) oneLine('hop_g3', {}, true)
        if (visit.line === 3) oneLine('hop_g4', {}, true)
      }
      if (r.end === End.Flip) oneLine('hop_g5')
      if (r.end === End.Edge) oneLine('hop_g6')
      setCounts({ wind: null, hops: visit.hops, line: visit.line, gone: visit.gone })
    }

    const g = startGame(host.current!, {
      onReady: () => {
        if (SHOT === 'card') {
          void import('./card').then(async (m) => {
            const cd = await m.makeCard('hop', { snap: g.snapshot(), data: { l: 3, f: 1, b: 12 } } as never)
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
        setCounts((s) => ({ ...s, wind: c }))
      },
      onBack(deg) {
        if (deg >= 720 && !wrongShown) {
          wrongShown = true
          oneLine('hop_g10')
        }
      },
      onSlip() {
        oneLine('hop_g9')
      },
      onTwitch() {
        setCounts((s) => ({ ...s, wind: null }))
      },
      onRun() {
        setCounts((s) => ({ ...s, wind: null }))
      },
      onFall(r) {
        visit.gone++
        visit.line++
        window.setTimeout(() => say(t('hop_g7')), 200)
        if (visit.gone === 3) window.setTimeout(() => oneLine('hop_g8'), 1400)
        void r
      },
      onRunEnd(r) {
        if (r.end === End.Fell) setCounts({ wind: null, hops: r.hops.length, line: visit.line, gone: visit.gone })
        else onEnd(r)
      },
      onEraserReset() {
        show(t('hop_g11'))
      },
      onTap(what) {
        if (what === 'carving') oneLine('hop_g12')
      },
    })
    api.current = g
    if (MONDAY && !SHOT) window.setTimeout(() => oneLine('hop_g13'), 600)
    return () => {
      window.clearTimeout(timer)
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
      {line && (
        <div key={line.id} style={SHOT ? { animation: 'none' } : { animationDuration: `${line.ms}ms` }} className="hop-line pointer-events-none fixed inset-x-0 top-[60px] z-10 flex justify-center px-6 select-none">
          <span className="max-w-[340px] text-balance rounded-2xl bg-[#2B2A28]/80 px-3.5 py-1.5 text-center text-[15px] font-medium leading-snug tracking-wide text-[#FBF6EA] shadow-[0_4px_14px_rgba(0,0,0,.25)] backdrop-blur-sm">
            {line.text}
          </span>
        </div>
      )}
      {tag && <Tag key={tag.id} text={tag.text} ms={tag.ms} className="top-[64px]" paper="bg-[#FBF7EA] text-[#23324F] font-medium" />}
      {(!SHOT || Q.has('hint')) && <Hint text={t('hint_hop')} hidden={touched} toy="hop" />}
      {OG && (
        <div className="pointer-events-none fixed inset-y-0 left-0 flex w-[40%] flex-col justify-center gap-3 pl-[5%] text-[#2B2A28]">
          <div className="text-[68px] font-extrabold leading-none tracking-tight">{t('name_hop')}</div>
          <div className="max-w-[17ch] text-[26px] leading-snug text-[#2B2A28]/80">{t('hop_g3')}</div>
          <div className="mt-2 font-mono text-[18px] text-[#B3261E]">hop.integ.life</div>
        </div>
      )}
      {card && <img src={card} alt="" className="fixed inset-0 z-30 m-auto max-h-full max-w-full bg-[#4A5148] object-contain" />}
      {UI && <MoreMenu current="hop" />}
    </>
  )
}
