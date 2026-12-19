// ─── アプリを開いた回数（visits） ─────────────────────────────
// アプリを開くたびに「名前・日時」を1行残す。同じ端末・同じ名前なら30分に1回まで。
// 表（visits）がまだない・通信できないときは何もしない（画面はふつうに動く）。
import { restInsert, restSelect } from './rest'

const KEY = (name: string) => `kusa_visit_at:${name}`
const INTERVAL_MS = 30 * 60 * 1000

export function recordVisit(name: string): void {
  if (!name) return
  try {
    const last = Number(localStorage.getItem(KEY(name))) || 0
    if (Date.now() - last < INTERVAL_MS) return
    localStorage.setItem(KEY(name), String(Date.now()))
  } catch { /* 保存できなくても記録は試す */ }
  restInsert('visits', { name }).catch(() => { /* 表がない・オフラインなら数えない */ })
}

/** その人の開いた記録（表がまだなければ null） */
export async function fetchVisits(name: string): Promise<{ at: string }[] | null> {
  try {
    return await restSelect<{ at: string }>('visits', [['name', `eq.${name}`], ['order', 'at.asc'], ['limit', '10000']])
  } catch {
    return null
  }
}
