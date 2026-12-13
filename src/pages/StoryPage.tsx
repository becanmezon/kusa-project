import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ArrowLeft, ChevronDown } from 'lucide-react'
import { INK, C } from '../components/illust/palette'
import { Medal } from '../components/illust/Illust'
import { spriteUrl } from '../lib/catchSprites'
import { fetchWaterings, fetchShifts, fetchPosts, fetchReactions, fetchCatchScoresBetween, markStorySeen } from '../lib/db'
import { fetchMembers } from '../lib/members'
import { HISTORY_START_DATE, getSlotsForDate } from '../lib/wateringRule'
import { today, getSavedName } from '../lib/utils'

// ─── 草プロのものがたり（試作） ─────────────────────────────
// スクロールに合わせて、じょうろから落ちた1滴を追いかける。
// 落ちていく途中で草プロの記録が順番に出てきて、地面に着くと芽が出て野菜が実る。

const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v))
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const seg = (p: number, a: number, b: number) => clamp((p - a) / (b - a))
const smooth = (t: number) => t * t * (3 - 2 * t)
const backOut = (t: number) => { const s = 1.7; const u = t - 1; return 1 + u * u * ((s + 1) * u + s) }


const GROUND = 4600 // 地面の高さ（世界の座標）
const CAN = { x: 500, y: 250 }

/** 場面ごとの区切り（スクロール量 0〜1） */
const P = {
  pourStart: 0.03, dropStart: 0.1, land: 0.64,
  sproutStart: 0.67, sproutEnd: 0.8, vegStart: 0.8, vegEnd: 0.92,
}

interface Stats {
  days: number
  watered: number | null
  rain: number | null
  members: number | null
  posts: number | null
  reactions: number | null
  rate: number | null
  plays: number | null
  players: number | null
  bestMonth: { label: string; n: number } | null
  rainMonth: { label: string; n: number } | null
  topPost: { body: string; by: string; n: number } | null
  topScore: { name: string; score: number } | null
  topWaterers: { rank: number; name: string; n: number }[] | null
}

// ─── 色（深さで空の色を変える） ───────────────────────────
type RGB = [number, number, number]
const hex = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB
const mix = (a: RGB, b: RGB, t: number) => `rgb(${a.map((v, i) => Math.round(lerp(v, b[i], t))).join(',')})`
const SKY_KEYS: { d: number; top: RGB; bottom: RGB }[] = [
  { d: 0, top: hex('#a9dbf3'), bottom: hex('#e9f6fb') },
  { d: 0.3, top: hex('#bfe3f5'), bottom: hex('#eef7fa') },
  { d: 0.45, top: hex('#b9c9d6'), bottom: hex('#dfe6ec') }, // 雨雲のあたり
  { d: 0.62, top: hex('#c2e3f2'), bottom: hex('#f1f6f2') },
  { d: 1, top: hex('#cde9f5'), bottom: hex('#f8efd8') },
]
function skyAt(d: number) {
  for (let i = 0; i < SKY_KEYS.length - 1; i++) {
    const a = SKY_KEYS[i], b = SKY_KEYS[i + 1]
    if (d <= b.d) {
      const t = smooth(clamp((d - a.d) / (b.d - a.d)))
      return { top: mix(a.top, b.top, t), bottom: mix(a.bottom, b.bottom, t) }
    }
  }
  const last = SKY_KEYS[SKY_KEYS.length - 1]
  return { top: mix(last.top, last.top, 0), bottom: mix(last.bottom, last.bottom, 0) }
}

// 決まった並びの「乱数」（毎回同じ景色にする）
const rnd = (i: number) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x) }

const CLOUDS = Array.from({ length: 16 }, (_, i) => ({
  x: rnd(i) * 1300 - 150,
  y: 650 + i * 230 + rnd(i + 50) * 120,
  s: 0.6 + rnd(i + 99) * 0.9,
  par: 0.55 + rnd(i + 7) * 0.6,
  rain: i >= 6 && i <= 9,
}))
const MATES = Array.from({ length: 22 }, (_, i) => ({
  dx: (rnd(i + 300) - 0.5) * 900,
  dy: (rnd(i + 400) - 0.5) * 1400,
  s: 0.25 + rnd(i + 500) * 0.35,
}))

// ─── 絵のパーツ ───────────────────────────────────────────
function Cloud({ x, y, s, rain, t }: { x: number; y: number; s: number; rain?: boolean; t: number }) {
  return (
    <g transform={`translate(${x},${y}) scale(${s})`}>
      {rain && Array.from({ length: 7 }, (_, i) => {
        const ph = (t * 1.4 + i / 7) % 1
        return <line key={i} x1={-70 + i * 24 - ph * 10} y1={30 + ph * 90} x2={-76 + i * 24 - ph * 10} y2={46 + ph * 90}
          stroke={C.sea} strokeWidth={4} strokeLinecap="round" opacity={0.7 * (1 - ph)} />
      })}
      <path d="M-95,30 C-120,30 -120,-8 -88,-8 C-86,-40 -40,-50 -22,-26 C-10,-60 52,-60 58,-18 C92,-24 108,30 74,30 Z"
        fill={rain ? C.rainSky : C.cloud} stroke={INK} strokeWidth={4} strokeLinejoin="round" />
    </g>
  )
}

function WateringCan({ tilt }: { tilt: number }) {
  return (
    <g transform={`translate(${CAN.x},${CAN.y}) rotate(${tilt})`} stroke={INK} strokeWidth={6} strokeLinejoin="round" strokeLinecap="round">
      <path d="M-68,-30 C-130,-34 -138,52 -64,58" fill="none" strokeWidth={11} />
      <path d="M-50,-52 C-30,-120 30,-120 46,-52" fill="none" strokeWidth={11} />
      <path d="M50,8 L146,-74 L160,-58 L60,34 Z" fill={C.sea} />
      <path d="M140,-84 L174,-50 L182,-58 Q170,-90 148,-92 Z" fill={C.sea} />
      <path d="M-72,-52 H62 L54,72 Q52,92 32,92 H-52 Q-72,92 -74,72 Z" fill={C.sea} />
      <path d="M-58,-30 H48" stroke="#8ccbea" strokeWidth={8} />
      <circle cx={-34} cy={20} r={5} fill={INK} stroke="none" />
      <circle cx={6} cy={20} r={5} fill={INK} stroke="none" />
      <ellipse cx={-46} cy={36} rx={9} ry={6} fill={C.cheek} stroke="none" opacity={0.85} />
      <ellipse cx={18} cy={36} rx={9} ry={6} fill={C.cheek} stroke="none" opacity={0.85} />
      <path d="M-22,34 Q-14,42 -6,34" fill="none" strokeWidth={4} />
    </g>
  )
}

/** じょうろの注ぎ口の先（傾きに合わせて回す） */
function spoutTip(tilt: number) {
  const a = (tilt * Math.PI) / 180
  const lx = 178, ly = -62
  return { x: CAN.x + lx * Math.cos(a) - ly * Math.sin(a), y: CAN.y + lx * Math.sin(a) + ly * Math.cos(a) }
}

function Drop({ x, y, sx, sy, face = true, opacity = 1 }: { x: number; y: number; sx: number; sy: number; face?: boolean; opacity?: number }) {
  return (
    <g transform={`translate(${x},${y}) scale(${sx},${sy})`} opacity={opacity}>
      <path d="M0,-62 C14,-36 38,-10 38,14 C38,38 21,52 0,52 C-21,52 -38,38 -38,14 C-38,-10 -14,-36 0,-62 Z"
        fill="#5fb6ea" stroke={INK} strokeWidth={5} strokeLinejoin="round" />
      <path d="M-20,2 C-22,-10 -14,-22 -8,-28" fill="none" stroke="#fff" strokeWidth={6} strokeLinecap="round" opacity={0.85} />
      {face && <>
        <circle cx={-11} cy={18} r={4} fill={INK} />
        <circle cx={11} cy={18} r={4} fill={INK} />
        <ellipse cx={-21} cy={29} rx={6} ry={4} fill={C.cheek} opacity={0.9} />
        <ellipse cx={21} cy={29} rx={6} ry={4} fill={C.cheek} opacity={0.9} />
        <path d="M-5,28 Q0,33 5,28" fill="none" stroke={INK} strokeWidth={3} strokeLinecap="round" />
      </>}
    </g>
  )
}

function Sprout({ x, y, grow }: { x: number; y: number; grow: number }) {
  if (grow <= 0) return null
  const h = 170 * smooth(clamp(grow / 0.6))
  const leaf = backOut(seg(grow, 0.35, 0.85))
  const leaf2 = backOut(seg(grow, 0.6, 1))
  return (
    <g transform={`translate(${x},${y})`} stroke={INK} strokeWidth={6} strokeLinejoin="round" strokeLinecap="round">
      <path d={`M0,0 C-6,${-h * 0.4} 6,${-h * 0.7} 0,${-h}`} fill="none" stroke={C.grassDark} strokeWidth={10} />
      <g transform={`translate(0,${-h}) scale(${leaf})`}>
        <path d="M0,0 C-10,-50 -60,-70 -110,-58 C-100,-14 -50,6 0,0 Z" fill={C.grass} />
        <path d="M0,0 C10,-56 66,-80 118,-66 C108,-18 52,6 0,0 Z" fill={C.leaf} />
        <path d="M-10,-6 C-40,-24 -70,-40 -96,-50" fill="none" strokeWidth={3} opacity={0.6} />
        <path d="M10,-6 C44,-28 76,-46 104,-58" fill="none" strokeWidth={3} opacity={0.6} />
      </g>
      <g transform={`translate(0,${-h * 0.45}) scale(${leaf2})`}>
        <path d="M0,0 C-8,-30 -40,-44 -72,-36 C-64,-8 -32,6 0,0 Z" fill={C.grass} />
        <path d="M0,0 C8,-30 40,-44 72,-36 C64,-8 32,6 0,0 Z" fill={C.leaf} />
      </g>
    </g>
  )
}

function Ground({ y, w0, w1 }: { y: number; w0: number; w1: number }) {
  const bumps = Array.from({ length: Math.ceil((w1 - w0) / 60) + 1 }, (_, i) => w0 + i * 60)
  return (
    <g>
      <rect x={w0} y={y + 18} width={w1 - w0} height={1600} fill={C.soil} />
      {bumps.map((bx, i) => <ellipse key={i} cx={bx + 20} cy={y + 80 + (i % 3) * 60} rx={10} ry={6} fill="#6f4529" />)}
      <path d={`M${w0},${y + 18} ${bumps.map((bx) => `Q${bx + 15},${y - 8} ${bx + 30},${y + 10} T${bx + 60},${y + 10}`).join(' ')} L${w1},${y + 40} L${w0},${y + 40} Z`}
        fill={C.grass} stroke={INK} strokeWidth={5} strokeLinejoin="round" />
    </g>
  )
}

// ─── 文字のカード ─────────────────────────────────────────
/** カードが出てから数字が増えきるまで */
const cuBase = { p: 0 }
function cu(from: number) { return seg(cuBase.p, from + 0.01, from + 0.05) }

function countUp(target: number | null, on: number) {
  if (target === null) return '—'
  return Math.round(target * smooth(clamp(on))).toLocaleString()
}

function Chapter({ p, from, to, num, title, children }: { p: number; from: number; to: number; num?: string; title: string; children: ReactNode }) {
  const local = (p - from) / (to - from)
  if (local < -0.05 || local > 1.05) return null
  const fadeIn = smooth(clamp(local / 0.18))
  const fadeOut = smooth(clamp((1 - local) / 0.15))
  const o = Math.min(fadeIn, fadeOut)
  return (
    <div
      className="pointer-events-auto w-full max-w-md lg:max-w-xl 2xl:max-w-2xl bg-paper/95 border-2 lg:border-[3px] border-ink rounded-3xl lg:rounded-[2rem] px-5 py-4 sm:px-7 sm:py-6 lg:px-10 lg:py-9 shadow-[5px_6px_0_rgba(46,41,36,0.9)] lg:shadow-[8px_9px_0_rgba(46,41,36,0.9)]"
      style={{ opacity: o, transform: `translateY(${(1 - fadeIn) * 30 - (1 - fadeOut) * 20}px)` }}
    >
      {num && <div className="text-xs lg:text-base font-black tracking-[0.2em] text-terra-600 mb-1 lg:mb-2 tabular-nums">{num}</div>}
      <h2 className="text-2xl sm:text-3xl lg:text-[2.2rem] 2xl:text-[2.6rem] font-black leading-tight text-balance mb-2 lg:mb-4">{title}</h2>
      <div className="text-soil-600 font-bold leading-relaxed text-sm sm:text-base lg:text-lg 2xl:text-xl">{children}</div>
    </div>
  )
}

function Label({ children }: { children: ReactNode }) {
  return <div className="text-xs lg:text-sm 2xl:text-base font-black text-soil-400">{children}</div>
}

function Big({ children, unit }: { children: ReactNode; unit: string }) {
  return (
    <span className="inline-flex items-baseline gap-1 mr-3">
      <span className="text-4xl sm:text-5xl lg:text-6xl 2xl:text-7xl font-black text-leaf-700 tabular-nums">{children}</span>
      <span className="text-base lg:text-xl font-black text-ink">{unit}</span>
    </span>
  )
}

// ─── ページ ───────────────────────────────────────────────
export function StoryPage() {
  const [p, setP] = useState(0)
  const [t, setT] = useState(0)
  const [size, setSize] = useState({ w: window.innerWidth, h: window.innerHeight })
  const [stats, setStats] = useState<Stats>(() => ({
    days: Math.max(1, Math.round((Date.parse(today()) - Date.parse(HISTORY_START_DATE)) / 86400000) + 1),
    watered: null, rain: null, members: null, posts: null, reactions: null, rate: null, plays: null, players: null, bestMonth: null, rainMonth: null, topPost: null, topScore: null, topWaterers: null,
  }))
  const cur = useRef(0)
  const [params] = useSearchParams()
  const first = params.get('first') === '1'

  // 自動で出したときは、開いた時点で「見た」と記録する（途中で閉じても次は出さない）
  useEffect(() => {
    const name = getSavedName()
    if (first && name) markStorySeen(name).catch(console.error)
  }, [first])

  useEffect(() => {
    document.title = '2026 ふりかえり | 草プロジェクト'
    let raf = 0
    const t0 = performance.now()
    const loop = (now: number) => {
      const max = document.documentElement.scrollHeight - window.innerHeight
      const target = max > 0 ? clamp(window.scrollY / max) : 0
      cur.current += (target - cur.current) * 0.1
      if (Math.abs(target - cur.current) < 0.0002) cur.current = target
      setP(cur.current)
      setT((now - t0) / 1000)
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    const onResize = () => setSize({ w: window.innerWidth, h: window.innerHeight })
    window.addEventListener('resize', onResize)
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', onResize) }
  }, [])

  // 草プロの記録を読み込む（読めなかったものは「—」のまま）
  useEffect(() => {
    const to = today()
    const set = (part: Partial<Stats>) => setStats((s) => ({ ...s, ...part }))
    // 運営の人（管理画面のメンバーで「運営」にした人）は「いちばん水やりした人」の対象にしない
    Promise.all([fetchWaterings(HISTORY_START_DATE, to), fetchMembers()]).then(([w, members]) => {
      const STAFF = new Set(members.filter((m) => m.is_staff).map((m) => m.name))
      // 記録がついた割合：きのうまでの担当枠のうち「水やり」か「雨」の記録があった割合
      const done = new Set(w.map((x) => `${x.date}|${x.slot}`))
      let slots = 0, ok = 0
      for (let d = new Date(HISTORY_START_DATE + 'T00:00:00'); ; d.setDate(d.getDate() + 1)) {
        const ds = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
        if (ds >= to) break
        for (const sl of getSlotsForDate(ds)) { slots++; if (done.has(`${ds}|${sl}`)) ok++ }
      }
      // 月ごとに数えて、いちばん多かった月を出す
      const top = (status: string) => {
        const m = new Map<string, number>()
        w.filter((x) => x.status === status).forEach((x) => m.set(x.date.slice(0, 7), (m.get(x.date.slice(0, 7)) ?? 0) + 1))
        const best = [...m.entries()].sort((a, b) => b[1] - a[1])[0]
        return best ? { label: `${Number(best[0].slice(5))}月`, n: best[1] } : null
      }
      // いちばん水やりした人（同じ回数なら全員）
      const per = new Map<string, number>()
      // 「礼・四角目」のように2人で記録した回は、それぞれ1回ずつ数える
      w.filter((x) => x.status === 'watered').forEach((x) => (x.by_name ?? '').split(/[・、,，]/).map((n) => n.trim())
        .filter((n) => n && !STAFF.has(n)).forEach((n) => per.set(n, (per.get(n) ?? 0) + 1)))
      // 3位までのランキング（同じ回数は同じ順位）
      const sorted = [...per].sort((a, b) => b[1] - a[1])
      const ranked: { rank: number; name: string; n: number }[] = []
      sorted.forEach(([name, n], i) => {
        const rank = i > 0 && sorted[i - 1][1] === n ? ranked[i - 1].rank : i + 1
        ranked.push({ rank, name, n })
      })
      set({
        topWaterers: ranked.filter((r) => r.rank <= 3),
        bestMonth: top('watered'),
        rainMonth: top('rain'),
        watered: w.filter((x) => x.status === 'watered').length,
        rain: w.filter((x) => x.status === 'rain').length,
        rate: slots ? Math.round((ok / slots) * 100) : null,
      })
    }).catch(console.error)
    fetchShifts(HISTORY_START_DATE, to).then((s) => {
      const names = new Set<string>()
      s.forEach((x) => [...x.morning_names, ...x.evening_names].forEach((n) => n && names.add(n)))
      set({ members: names.size })
    }).catch(console.error)
    Promise.all([fetchPosts(), fetchReactions()]).then(([posts, reactions]) => {
      const cnt = new Map<string, number>()
      reactions.forEach((r) => cnt.set(r.post_id, (cnt.get(r.post_id) ?? 0) + 1))
      const best = posts.filter((x) => x.body.trim()).sort((a, b) => (cnt.get(b.id) ?? 0) - (cnt.get(a.id) ?? 0))[0]
      const body = best ? best.body.replace(/\s+/g, ' ').trim() : ''
      set({
        posts: posts.length,
        reactions: reactions.length,
        topPost: best && (cnt.get(best.id) ?? 0) > 0 ? { body: body.length > 48 ? body.slice(0, 48) + '…' : body, by: best.by_name, n: cnt.get(best.id)! } : null,
      })
    }).catch(console.error)
    fetchCatchScoresBetween('2026-01-01', to).then((x) => set({
      plays: x.length,
      players: new Set(x.map((r) => r.name)).size,
      topScore: x[0] ? { name: x[0].name, score: x[0].score } : null,
    })).catch(console.error)
  }, [])

  // 画面の大きさ：横1000×縦700の範囲はいつも見えるようにして、余りは広げる
  const portrait = size.w < size.h
  const u = portrait ? size.w / 780 : Math.min(size.w / 1000, size.h / 700)
  const VW = size.w / u, VH = size.h / u
  const minX = 500 - VW * (portrait ? 0.5 : 0.58)

  // じょうろ
  const pour = smooth(seg(p, P.pourStart, P.dropStart))
  const tilt = lerp(-8, 48, pour)
  const tip = spoutTip(tilt)

  // 主役のしずく
  const fall = seg(p, P.dropStart, P.land)
  const fallE = Math.pow(fall, 1.25)
  const dropY = lerp(tip.y + 40, GROUND - 40, fallE)
  const dropX = lerp(tip.x, 500, smooth(clamp(fall * 3))) + Math.sin(fall * 22) * 18 * (1 - fall)
  const speed = fall > 0 && fall < 1 ? clamp(0.4 + fall) : 0
  const anchor = portrait ? 0.3 : 0.42
  const follow = Math.max(0, dropY - VH * anchor)
  const finalCam = GROUND - VH * (portrait ? 0.56 : 0.66)
  const camY = lerp(follow, finalCam, smooth(seg(p, 0.58, 0.68)))
  const depth = clamp(camY / finalCam)
  const sky = skyAt(depth)

  // 着地・芽・野菜
  const landed = p >= P.land
  const splash = seg(p, P.land, P.land + 0.05)
  const grow = seg(p, P.sproutStart, P.sproutEnd)
  const veg = seg(p, P.vegStart, P.vegEnd)
  const shake = landed && splash < 1 ? Math.sin(splash * 40) * 6 * (1 - splash) : 0

  const s = stats
  cuBase.p = p

  return (
    <div className="bg-paper">
      {/* スクロールの長さ */}
      <div style={{ height: '900vh' }} />

      {/* 舞台（画面に固定） */}
      <div className="fixed inset-0 overflow-hidden">
        <svg className="absolute inset-0 w-full h-full" viewBox={`${minX} 0 ${VW} ${VH}`} preserveAspectRatio="none">
          <defs>
            <linearGradient id="story-sky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={sky.top} />
              <stop offset="1" stopColor={sky.bottom} />
            </linearGradient>
          </defs>
          <rect x={minX} y={0} width={VW} height={VH} fill="url(#story-sky)" />

          {/* 太陽：最初と最後に見える */}
          <g transform={`translate(${minX + VW - 140},${130 - camY * 0.5 + 0})`} opacity={1 - clamp(camY / 600)}>
            <circle r={58} fill={C.sun} stroke={INK} strokeWidth={5} />
          </g>
          {veg > 0 && (
            <g transform={`translate(${minX + VW - (portrait ? 190 : 150)},${portrait ? 200 : 120}) scale(${backOut(clamp(veg * 1.4))})`}>
              {Array.from({ length: 10 }, (_, i) => (
                <line key={i} x1={0} y1={-78} x2={0} y2={-100} stroke={INK} strokeWidth={6} strokeLinecap="round" transform={`rotate(${i * 36 + t * 12})`} />
              ))}
              <circle r={60} fill={C.sun} stroke={INK} strokeWidth={5} />
              <circle cx={-18} cy={-4} r={5} fill={INK} /><circle cx={18} cy={-4} r={5} fill={INK} />
              <path d="M-12,14 Q0,26 12,14" fill="none" stroke={INK} strokeWidth={5} strokeLinecap="round" />
            </g>
          )}

          {/* 落ちる速さの線 */}
          {speed > 0 && Array.from({ length: 14 }, (_, i) => {
            const x = minX + rnd(i + 900) * VW
            const len = 60 + rnd(i + 950) * 120
            const y = (((rnd(i + 990) * VH * 2 - camY * 1.6) % (VH + 200)) + VH + 200) % (VH + 200) - 100
            return <line key={i} x1={x} y1={y} x2={x} y2={y + len * speed} stroke="#fff" strokeWidth={5} strokeLinecap="round" opacity={0.6 * speed} />
          })}

          <g transform={`translate(${shake},${-camY})`}>
            {/* 雲（奥行きで動く速さを変える） */}
            {CLOUDS.map((c, i) => {
              // 最後は雲が左右に流れて晴れる（太陽と重ならないように）
              const clear = smooth(seg(p, P.vegStart - 0.04, P.vegStart + 0.08))
              const away = (c.x < 500 ? -1 : 1) * clear * VW * 0.7
              const o = (c.par < 0.8 ? 0.75 : 1) * (1 - clear)
              if (o <= 0.01) return null
              return (
                <g key={i} transform={`translate(${away},${(c.y - camY) * c.par + VH * 0.5 * (1 - c.par) + camY})`} opacity={o}>
                  <Cloud x={c.x + Math.sin(t * 0.2 + i) * 12} y={0} s={c.s} rain={c.rain} t={t} />
                </g>
              )
            })}

            <WateringCan tilt={tilt} />

            {/* 注いでいる水 */}
            {pour > 0.2 && p < P.dropStart + 0.04 && Array.from({ length: 5 }, (_, i) => {
              const ph = (t * 1.1 + i / 5) % 1
              const fade = 1 - seg(p, P.dropStart, P.dropStart + 0.04)
              // 注ぎ口を出たときから速さがあるので、しずくの間かくがつまらない
              const sc = 0.2 + rnd(i + 70) * 0.05
              return <Drop key={i} x={tip.x + 6 + ph * 40} y={tip.y + 22 + ph * 150 + ph * ph * 230} sx={sc} sy={sc * (1 + ph * 0.4)} face={false} opacity={fade * Math.min(1, ph * 8) * (1 - ph * 0.5)} />
            })}

            {/* いっしょに落ちる小さなしずく */}
            {fall > 0 && !landed && MATES.map((m, i) => {
              const y = dropY + m.dy + Math.sin(t * 2 + i) * 10
              if (y > GROUND - 20 || y < tip.y) return null
              return <Drop key={i} x={500 + m.dx} y={y} sx={m.s} sy={m.s * (1 + speed * 0.3)} face={false} opacity={0.8} />
            })}

            {/* 地面とまわりの小さな芽 */}
            <Ground y={GROUND} w0={minX - 50} w1={minX + VW + 50} />
            {[[220, 0.5], [330, 0.35], [690, 0.4], [800, 0.55]].map(([x, sc], i) => (
              <g key={i} transform={`translate(${x},${GROUND + 8}) scale(${sc})`}>
                <Sprout x={0} y={0} grow={1} />
              </g>
            ))}

            {/* 主役 */}
            {fall > 0 && !landed && (
              <Drop x={dropX} y={dropY} sx={1 - speed * 0.12} sy={1 + speed * 0.22} />
            )}

            {/* 着地のしぶき */}
            {landed && splash < 1 && (
              <g>
                <ellipse cx={500} cy={GROUND + 6} rx={40 + splash * 160} ry={10 + splash * 30} fill="none" stroke="#5fb6ea" strokeWidth={6 * (1 - splash)} />
                {Array.from({ length: 9 }, (_, i) => {
                  const a = -Math.PI * (0.1 + 0.8 * (i / 8))
                  const r = splash * 170
                  return <circle key={i} cx={500 + Math.cos(a) * r} cy={GROUND - Math.sin(-a) * r * 1.2 + splash * splash * 160} r={9 * (1 - splash)} fill="#5fb6ea" stroke={INK} strokeWidth={2.5} />
                })}
              </g>
            )}

            {/* 芽が出る */}
            <Sprout x={500} y={GROUND + 6} grow={grow} />

            {/* 野菜が実る */}
            {(['tomato', 'carrot', 'eggplant', 'tomato', 'carrot'] as const).map((name, i) => {
              const k = backOut(seg(veg, i * 0.12, i * 0.12 + 0.4))
              if (k <= 0) return null
              const pos = [[850, -190], [660, -170], [770, -40], [640, -40], [560, -330]][i]
              return (
                <g key={i} transform={`translate(${pos[0]},${GROUND + pos[1] + Math.sin(t * 2 + i) * 6}) scale(${k})`}>
                  <image href={spriteUrl(name)} x={-60} y={-60} width={120} height={120} />
                </g>
              )
            })}
          </g>
        </svg>

        {/* 上のバー */}
        <header className="absolute top-0 inset-x-0 flex items-center justify-between px-4 py-3 pointer-events-none">
          <Link to="/" className="pointer-events-auto flex items-center gap-1.5 text-sm font-bold bg-white border-2 border-ink rounded-full px-3 py-1">
            <ArrowLeft size={18} /> 戻る
          </Link>
          {first ? (
            <Link to="/" className="pointer-events-auto text-sm font-bold bg-white border-2 border-ink rounded-full px-4 py-1">
              スキップ ›
            </Link>
          ) : (
            <div className="text-xs font-black bg-white/80 border-2 border-ink rounded-full px-3 py-1 tabular-nums">
              {Math.round(p * 100)}%
            </div>
          )}
        </header>

        {/* 文字（スマホは下、PCは左） */}
        <div className={`absolute pointer-events-none flex ${portrait ? 'inset-x-3 bottom-4 justify-center' : 'left-[5%] top-0 bottom-0 items-center w-[min(42%,44rem)]'}`}>
          <div className="grid w-full">
            <div className="[grid-area:1/1]">
              <Chapter p={p} from={-0.2} to={0.08} num="2026 ふりかえり" title="今年の草プロ、ふりかえり">
                6月23日に始まった草プロジェクト。
                この半年を、じょうろから落ちる1滴といっしょにふりかえります。
                <div className="mt-3 flex items-center gap-1 text-terra-600"><ChevronDown size={18} className="animate-bounce" />スクロールして水をあげよう</div>
              </Chapter>
            </div>
            <div className="[grid-area:1/1]">
              <Chapter p={p} from={0.11} to={0.22} num="01 / 05" title="はじまりから、きょうまで">
                <div className="mb-2 flex flex-wrap gap-x-2"><div><Label>はじめてから</Label><Big unit="日">{countUp(s.days, cu(0.11))}</Big></div><div><Label>水やりした回数</Label><Big unit="回">{countUp(s.watered, cu(0.11))}</Big></div></div>
                {s.members !== null && <>{s.members}人で担当を回してきました。</>}
                {s.bestMonth && <>いちばん水やりした月は<b className="text-ink">{s.bestMonth.label}（{s.bestMonth.n}回）</b>。</>}
                {s.topWaterers && s.topWaterers.length > 0 && (
                  <div className="mt-2 bg-white/70 border-2 border-ink/20 rounded-2xl px-3 py-2">
                    <div className="text-xs lg:text-sm text-terra-600 font-black mb-1">水やりした回数ランキング</div>
                    {s.topWaterers.map((r) => (
                      <div key={r.name} className="flex items-center gap-2 py-0.5" style={{ opacity: clamp((seg(p, 0.12, 0.15) * 4) - (r.rank - 1)) }}>
                        <Medal place={r.rank - 1} size={r.rank === 1 ? 30 : 24} />
                        <span className={`text-ink font-black flex-1 ${r.rank === 1 ? 'text-lg lg:text-2xl' : 'text-base lg:text-xl'}`}>{r.name}さん</span>
                        <span className={`font-black text-leaf-700 tabular-nums ${r.rank === 1 ? 'text-2xl lg:text-4xl' : 'text-xl lg:text-3xl'}`}>{r.n}</span>
                        <span className="text-sm lg:text-base font-black">回</span>
                      </div>
                    ))}
                  </div>
                )}
              </Chapter>
            </div>
            <div className="[grid-area:1/1]">
              <Chapter p={p} from={0.23} to={0.34} num="02 / 05" title="雨の日はおやすみ">
                <div className="mb-2"><Label>雨でおやすみした回数</Label><Big unit="回">{countUp(s.rain, cu(0.23))}</Big></div>
                雨の日は、水やりは空におまかせ。
                {s.rainMonth && <>いちばん雨が多かったのは<b className="text-ink">{s.rainMonth.label}（{s.rainMonth.n}回）</b>でした。</>}
              </Chapter>
            </div>
            <div className="[grid-area:1/1]">
              <Chapter p={p} from={0.35} to={0.46} num="03 / 05" title="Wでつながった1年">
                <div className="mb-2 flex flex-wrap gap-x-2"><div><Label>Wの投稿</Label><Big unit="件">{countUp(s.posts, cu(0.35))}</Big></div><div><Label>リアクション</Label><Big unit="個">{countUp(s.reactions, cu(0.35))}</Big></div></div>
                {s.topPost ? (
                  <div className="mt-1 bg-white/70 border-2 border-ink/20 rounded-2xl px-3 py-2">
                    <div className="text-xs lg:text-sm text-terra-600 font-black">いちばんリアクションが集まった投稿（{s.topPost.n}個）</div>
                    <div className="text-ink line-clamp-2">「{s.topPost.body}」</div>
                    <div className="text-xs lg:text-sm text-soil-400">{s.topPost.by}</div>
                  </div>
                ) : <>写真やひとことを残して、畑のようすをみんなで見守りました。</>}
              </Chapter>
            </div>
            <div className="[grid-area:1/1]">
              <Chapter p={p} from={0.47} to={0.6} num="04 / 05" title="野菜キャッチ">
                <div className="mb-2 flex flex-wrap gap-x-2"><div><Label>遊ばれた回数</Label><Big unit="回">{countUp(s.plays, cu(0.47))}</Big></div><div><Label>遊んだ人</Label><Big unit="人">{countUp(s.players, cu(0.47))}</Big></div></div>
                {s.topScore && <>今年の最高点は<b className="text-ink">{s.topScore.name}さんの{s.topScore.score.toLocaleString()}点</b>。来年はだれが塗りかえる？</>}
              </Chapter>
            </div>
            <div className="[grid-area:1/1]">
              <Chapter p={p} from={0.69} to={0.85} num="05 / 05" title="続けてきたから、芽が出た">
                <div className="mb-2"><Label>記録がついた割合</Label><Big unit="%">{countUp(s.rate, cu(0.69))}</Big></div>
                担当の回のうち、「水やり」か「雨でおやすみ」の記録がついた割合です。1滴ずつの積み重ねが、畑を育ててくれました。
              </Chapter>
            </div>
            <div className="[grid-area:1/1]">
              <Chapter p={p} from={0.87} to={1.2} num="2026 → 2027" title="今年もおつかれさまでした！">
                水やり、記録、Wへの投稿。みんなの1滴のおかげで、草プロの1年目が育ちました。
                来年の最初の1滴も、あなたから。
                <div className="mt-4 flex flex-wrap gap-2">
                  <Link to="/" className="bg-leaf-500 text-white font-black border-2 border-ink rounded-full px-5 py-2 lg:px-7 lg:py-3 lg:text-lg">草プロジェクトへ</Link>
                  <Link to="/catch" className="hidden lg:inline-block bg-white font-black border-2 border-ink rounded-full px-7 py-3 text-lg">野菜キャッチ</Link>
                </div>
              </Chapter>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
