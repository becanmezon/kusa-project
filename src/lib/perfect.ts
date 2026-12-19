// ─── 水やり100%（担当の日に水やり忘れがない人） ─────────────
// 直近3か月（きのうまで）で、担当が5回以上あり、
// 「担当だった日・枠には必ず誰かの記録（水やりした／雨だった）が付いている」草プロメンバー。
// 担当には「私がやります」も含む。古い忘れは3か月たてば消えるので、誰でも取り返せる。

/** 何か月さかのぼるか */
export const PERFECT_MONTHS = 3
/** 期間内にこの回数以上担当した人だけが対象 */
export const PERFECT_MIN_DUTIES = 5
import { useEffect, useState } from 'react'
import { fetchWaterings, fetchShiftsWithVolunteers } from './db'
import { fetchMembers } from './members'
import { restSelect } from './rest'
import { today } from './utils'
import { HISTORY_START_DATE, getSlotsForDate } from './wateringRule'
import type { Shift, Watering } from '../types'

/** きのうの日付（?testdate で「今日」を変えているときはその前日） */
function yesterdayStr(): string {
  const [y, m, d] = today().split('-').map(Number)
  const dt = new Date(y, m - 1, d - 1)
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`
}

/** "YYYY-MM-DD" の n か月前の翌日（12/18 の3か月 → 9/19） */
function monthsBeforeNextDay(dateStr: string, months: number): string {
  const [y, m, d] = dateStr.split('-').map(Number)
  const dt = new Date(y, m - 1 - months, d + 1)
  const s = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`
  return s < HISTORY_START_DATE ? HISTORY_START_DATE : s
}

/** 担当した回数と、記録がなかった回数から 100% の人を決める（fromDate〜untilDate） */
export function computePerfectNames(
  waterings: Watering[],
  shifts: Shift[],
  memberNames: string[],
  untilDate: string,
  fromDate = HISTORY_START_DATE,
  minDuties = 1,
): Set<string> {
  const recorded = new Set(waterings.map(w => `${w.date}:${w.slot}`))
  const members = new Set(memberNames)
  const assigned = new Map<string, number>()
  const missed = new Set<string>()
  for (const s of shifts) {
    if (s.date < fromDate || s.date > untilDate) continue
    for (const slot of getSlotsForDate(s.date)) {
      const names = (slot === 'morning' ? s.morning_names : s.evening_names) ?? []
      for (const n of names) {
        if (!members.has(n)) continue
        assigned.set(n, (assigned.get(n) ?? 0) + 1)
        if (!recorded.has(`${s.date}:${slot}`)) missed.add(n)
      }
    }
  }
  return new Set([...assigned].filter(([n, c]) => c >= minDuties && !missed.has(n)).map(([n]) => n))
}

let cache: Promise<Set<string>> | null = null

function loadPerfectNames(): Promise<Set<string>> {
  if (!cache) {
    const until = yesterdayStr()
    const from = monthsBeforeNextDay(until, PERFECT_MONTHS)
    cache = Promise.all([
      fetchWaterings(from, until),
      fetchShiftsWithVolunteers(from, until),
      fetchMembers(),
    ])
      .then(([w, s, m]) => computePerfectNames(
        w, s, m.filter(x => x.is_member).map(x => x.name), until, from, PERFECT_MIN_DUTIES,
      ))
      .catch(e => { console.warn('[perfect]', e); cache = null; return new Set<string>() })
  }
  return cache
}

/** 水やり100%の人の名前（読み込み中・失敗時は空） */
export function usePerfectNames(): Set<string> {
  const [names, setNames] = useState<Set<string>>(new Set())
  useEffect(() => {
    let cancelled = false
    loadPerfectNames().then(s => { if (!cancelled) setNames(s) })
    return () => { cancelled = true }
  }, [])
  return names
}

// ─── W 投稿賞（投稿数の上位3人。運営は除く） ─────────────────────
// 同じ投稿数は同じ順位（6・6・5 なら 1位・1位・3位）。3位までに入った人に順位を返す。

/** 投稿者の名前一覧から 名前→順位（1〜3） を作る */
export function computePostRanks(postAuthors: string[], eligible: Set<string>): Map<string, number> {
  const counts = new Map<string, number>()
  for (const n of postAuthors) if (eligible.has(n)) counts.set(n, (counts.get(n) ?? 0) + 1)
  const sorted = [...counts].sort((a, b) => b[1] - a[1])
  const ranks = new Map<string, number>()
  sorted.forEach(([name, c], i) => {
    const rank = i > 0 && c === sorted[i - 1][1] ? ranks.get(sorted[i - 1][0])! : i + 1
    if (rank <= 3) ranks.set(name, rank)
  })
  return ranks
}

let rankCache: Promise<Map<string, number>> | null = null

function loadPostRanks(): Promise<Map<string, number>> {
  if (!rankCache) {
    rankCache = Promise.all([restSelect<{ by_name: string }>('posts', []), fetchMembers()])
      .then(([posts, members]) => computePostRanks(
        posts.map(p => p.by_name),
        new Set(members.filter(m => !m.is_staff).map(m => m.name)),
      ))
      .catch(e => { console.warn('[post ranks]', e); rankCache = null; return new Map<string, number>() })
  }
  return rankCache
}

/** W 投稿賞の順位（名前→1〜3）。読み込み中・失敗時は空 */
export function usePostRanks(): Map<string, number> {
  const [ranks, setRanks] = useState<Map<string, number>>(new Map())
  useEffect(() => {
    let cancelled = false
    loadPostRanks().then(r => { if (!cancelled) setRanks(r) })
    return () => { cancelled = true }
  }, [])
  return ranks
}

// ─── 野菜キャッチ王冠（自己ベストの上位3人。運営は除く） ──────────────
// 1人につき最高点で並べ、同点は先に出した人が上（ゲーム内のランキングと同じ）。

let catchCache: Promise<Map<string, number>> | null = null

function loadCatchRanks(): Promise<Map<string, number>> {
  if (!catchCache) {
    catchCache = Promise.all([
      restSelect<{ name: string; score: number }>('catch_scores', [['order', 'score.desc,created_at.asc'], ['limit', '500']]),
      fetchMembers(),
    ])
      .then(([rows, members]) => {
        const staff = new Set(members.filter(m => m.is_staff).map(m => m.name))
        const ranks = new Map<string, number>()
        for (const r of rows) {
          if (staff.has(r.name) || ranks.has(r.name)) continue
          ranks.set(r.name, ranks.size + 1)
          if (ranks.size >= 3) break
        }
        return ranks
      })
      .catch(e => { console.warn('[catch ranks]', e); catchCache = null; return new Map<string, number>() })
  }
  return catchCache
}

/** 野菜キャッチの順位（名前→1〜3）。読み込み中・失敗時は空 */
export function useCatchRanks(): Map<string, number> {
  const [ranks, setRanks] = useState<Map<string, number>>(new Map())
  useEffect(() => {
    let cancelled = false
    loadCatchRanks().then(r => { if (!cancelled) setRanks(r) })
    return () => { cancelled = true }
  }, [])
  return ranks
}
