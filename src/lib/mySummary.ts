// ─── 自分のまとめ：1人分の記録を、記録の始まりから今日まで細かく集計する ─────────
import type { Watering, Shift, Post, Reaction, Reply, Volunteer } from '../types'
import { HISTORY_START_DATE, getSlotsForDate } from './wateringRule'

const DOW = ['日', '月', '火', '水', '木', '金', '土']

export interface MySummaryInput {
  name: string
  today: string
  waterings: Watering[]
  shifts: Shift[]              // 「私がやります」込み
  volunteers: Volunteer[]
  posts: Post[]
  reactions: Reaction[]
  replies: Reply[]
  catchScores: { score: number; created_at: string }[]
  visits: { at: string }[] | null  // null = 記録の表がまだない
  memberNames: string[]
  storySeenAt: string | null
}

export interface Count { label: string; count: number }

export interface MySummary {
  // 水やり
  recordTotal: number
  watered: number
  rain: number
  morning: number
  evening: number
  withNote: number
  together: number
  partner: Count | null
  firstDate: string | null
  lastDate: string | null
  recordRank: number | null     // 草プロメンバーの中での順位（記録回数）
  recordRankOf: number
  byMonth: Count[]
  topDow: Count | null
  earliest: string | null       // いちばん早い記録の時刻 "HH:MM"
  avgMorningTime: string | null // 朝の記録の平均時刻
  // 担当
  dutyTotal: number
  dutyRecorded: number
  dutyBySelf: number
  dutyMissed: string[]          // 記録がなかった担当日（新しい順）
  dutyRate: number | null       // %
  volunteerCount: number
  recent3: { duty: number; missed: number; from: string }
  // W
  postCount: number
  photoCount: number
  charCount: number
  replyCount: number
  reactionsGiven: number
  reactionsReceived: number
  topGiven: Count[]             // よく押すリアクション（emoji キー）
  stampsReceived: number
  bestPost: { post: Post; count: number } | null
  // 野菜キャッチ
  plays: number
  best: number | null
  avg: number | null
  firstPlay: string | null
  lastPlay: string | null
  recentScores: number[]
  // アプリ
  visits: number | null
  lastVisit: string | null
  topVisitHour: Count | null
  firstVisit: string | null
  storySeenAt: string | null
}

const jstDate = (iso: string) => new Date(new Date(iso).getTime() + 9 * 3600_000).toISOString().slice(0, 10)
const jstHM = (iso: string) => new Date(new Date(iso).getTime() + 9 * 3600_000).toISOString().slice(11, 16)
const names = (byName: string) => byName.split('・').map(n => n.trim()).filter(Boolean)

function top(map: Map<string, number>): Count | null {
  let best: Count | null = null
  for (const [label, count] of map) if (!best || count > best.count) best = { label, count }
  return best
}

function addMonths(dateStr: string, months: number): string {
  const [y, m, d] = dateStr.split('-').map(Number)
  const dt = new Date(y, m - 1 + months, d)
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`
}

export function buildMySummary(x: MySummaryInput): MySummary {
  const me = x.name

  // ── 水やり ──
  const mine = x.waterings.filter(w => names(w.by_name).includes(me)).sort((a, b) => a.date.localeCompare(b.date))
  const partners = new Map<string, number>()
  const months = new Map<string, number>()
  const dows = new Map<string, number>()
  let earliestMin: number | null = null
  let morningMinSum = 0, morningN = 0
  for (const w of mine) {
    for (const n of names(w.by_name)) if (n !== me) partners.set(n, (partners.get(n) ?? 0) + 1)
    const ym = w.date.slice(0, 7)
    months.set(ym, (months.get(ym) ?? 0) + 1)
    const [y, m, d] = w.date.split('-').map(Number)
    const dow = DOW[new Date(y, m - 1, d).getDay()]
    dows.set(dow, (dows.get(dow) ?? 0) + 1)
    if (w.created_at && jstDate(w.created_at) === w.date) {
      const [hh, mm] = jstHM(w.created_at).split(':').map(Number)
      const min = hh * 60 + mm
      if (earliestMin === null || min < earliestMin) earliestMin = min
      if (w.slot === 'morning') { morningMinSum += min; morningN++ }
    }
  }
  const hm = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(Math.round(min % 60)).padStart(2, '0')}`

  // 草プロメンバーの中での順位
  const counts = new Map<string, number>()
  for (const w of x.waterings) for (const n of names(w.by_name)) counts.set(n, (counts.get(n) ?? 0) + 1)
  const memberCounts = x.memberNames.map(n => counts.get(n) ?? 0).sort((a, b) => b - a)
  const myCount = mine.length
  const recordRank = x.memberNames.includes(me) && myCount > 0 ? memberCounts.indexOf(myCount) + 1 : null

  // ── 担当 ──
  const recorded = new Map(x.waterings.map(w => [`${w.date}:${w.slot}`, w]))
  const from3 = addMonths(x.today, -3)
  let dutyTotal = 0, dutyRecorded = 0, dutyBySelf = 0
  const dutyMissed: string[] = []
  let r3duty = 0, r3missed = 0
  for (const s of x.shifts) {
    if (s.date < HISTORY_START_DATE || s.date >= x.today) continue // 今日はまだ途中なので除く
    for (const slot of getSlotsForDate(s.date)) {
      const list = (slot === 'morning' ? s.morning_names : s.evening_names) ?? []
      if (!list.includes(me)) continue
      dutyTotal++
      const rec = recorded.get(`${s.date}:${slot}`)
      const in3 = s.date >= from3 // 水やり100%と同じ「直近3か月」
      if (in3) r3duty++
      if (rec) {
        dutyRecorded++
        if (names(rec.by_name).includes(me)) dutyBySelf++
      } else {
        dutyMissed.push(s.date + (slot === 'evening' ? ' 夜' : ''))
        if (in3) r3missed++
      }
    }
  }
  dutyMissed.sort().reverse()

  // ── W ──
  const myPosts = x.posts.filter(p => p.by_name === me)
  const myPostIds = new Set(myPosts.map(p => p.id))
  const given = x.reactions.filter(r => r.by_name === me)
  const givenMap = new Map<string, number>()
  for (const r of given) givenMap.set(r.emoji, (givenMap.get(r.emoji) ?? 0) + 1)
  const received = x.reactions.filter(r => myPostIds.has(r.post_id))
  const perPost = new Map<string, number>()
  for (const r of received) perPost.set(r.post_id, (perPost.get(r.post_id) ?? 0) + 1)
  let bestPost: MySummary['bestPost'] = null
  for (const p of myPosts) {
    const c = perPost.get(p.id) ?? 0
    if (c > 0 && (!bestPost || c > bestPost.count)) bestPost = { post: p, count: c }
  }

  // ── 野菜キャッチ ──
  const plays = [...x.catchScores].sort((a, b) => a.created_at.localeCompare(b.created_at))
  const scores = plays.map(p => p.score)

  // ── アプリを開いた回数 ──
  const hours = new Map<string, number>()
  for (const v of x.visits ?? []) {
    const h = `${Number(jstHM(v.at).slice(0, 2))}時台`
    hours.set(h, (hours.get(h) ?? 0) + 1)
  }
  const visitsSorted = [...(x.visits ?? [])].sort((a, b) => a.at.localeCompare(b.at))

  return {
    recordTotal: myCount,
    watered: mine.filter(w => w.status === 'watered').length,
    rain: mine.filter(w => w.status === 'rain').length,
    morning: mine.filter(w => w.slot === 'morning').length,
    evening: mine.filter(w => w.slot === 'evening').length,
    withNote: mine.filter(w => w.note && w.note.trim()).length,
    together: mine.filter(w => names(w.by_name).length > 1).length,
    partner: top(partners),
    firstDate: mine[0]?.date ?? null,
    lastDate: mine[mine.length - 1]?.date ?? null,
    recordRank,
    recordRankOf: x.memberNames.length,
    byMonth: [...months].sort((a, b) => a[0].localeCompare(b[0])).map(([label, count]) => ({ label, count })),
    topDow: top(dows),
    earliest: earliestMin === null ? null : hm(earliestMin),
    avgMorningTime: morningN === 0 ? null : hm(morningMinSum / morningN),

    dutyTotal, dutyRecorded, dutyBySelf, dutyMissed,
    dutyRate: dutyTotal === 0 ? null : Math.round((dutyRecorded / dutyTotal) * 100),
    volunteerCount: x.volunteers.filter(v => v.name === me).length,
    recent3: { duty: r3duty, missed: r3missed, from: from3 },

    postCount: myPosts.length,
    photoCount: myPosts.reduce((n, p) => n + (p.image_paths?.length ?? 0), 0),
    charCount: myPosts.reduce((n, p) => n + [...(p.body ?? '')].length, 0),
    replyCount: x.replies.filter(r => r.by_name === me).length,
    reactionsGiven: given.length,
    reactionsReceived: received.length,
    topGiven: [...givenMap].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([label, count]) => ({ label, count })),
    stampsReceived: received.filter(r => r.emoji.startsWith('stamp:')).length,
    bestPost,

    plays: scores.length,
    best: scores.length ? Math.max(...scores) : null,
    avg: scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null,
    firstPlay: plays[0] ? jstDate(plays[0].created_at) : null,
    lastPlay: plays.length ? jstDate(plays[plays.length - 1].created_at) : null,
    recentScores: scores.slice(-5).reverse(),

    visits: x.visits === null ? null : x.visits.length,
    lastVisit: visitsSorted.length ? visitsSorted[visitsSorted.length - 1].at : null,
    firstVisit: visitsSorted.length ? visitsSorted[0].at : null,
    topVisitHour: top(hours),
    storySeenAt: x.storySeenAt,
  }
}
