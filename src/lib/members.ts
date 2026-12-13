// ─── メンバー一覧 ─────────────────────────────────────────────
// 管理画面（/admin の「メンバー」）で編集し、Supabase の members テーブルに保存する。
// テーブルがまだ無い・読めないときは、下の DEFAULT_MEMBERS を使う（オフラインでも名前を選べるように）。
import { restSelect, restUpsert, restDelete } from './rest'
import { useEffect, useState } from 'react'

export interface Member {
  name: string
  /** false = 草プロのメンバーではない（シフトに入っていても水やり担当にしない） */
  is_member: boolean
  /** true = 運営（ふりかえりの「いちばん水やりした人」から外す） */
  is_staff: boolean
  sort_order: number
}

/** members テーブルが使えないときの予備（2026-12-13 時点） */
const DEFAULT_NAMES = [
  '辻', '水谷', '山口',
  '沼田', '中田', '今川', '前澤', '香川', '迫田', '蕪木',
  '樋口', '礼', '宮本', '夏目', '田中', 'キム', '四角目',
  '金納', '長谷川', '柿﨑',
  '日上', '東', '山本', '澤田', '島田', '塩谷',
]
const DEFAULT_NON_MEMBERS = ['沼田', '今川', '香川', '樋口', '宮本', 'キム']
const DEFAULT_STAFF = ['礼']

export const DEFAULT_MEMBERS: Member[] = DEFAULT_NAMES.map((name, i) => ({
  name,
  is_member: !DEFAULT_NON_MEMBERS.includes(name),
  is_staff: DEFAULT_STAFF.includes(name),
  sort_order: (i + 1) * 10,
}))

/** 管理画面用：テーブルの中身をそのまま返す（テーブルが無ければエラー） */
export function fetchMembersStrict(): Promise<Member[]> {
  return restSelect<Member>('members', [['order', 'sort_order.asc,name.asc']])
}

/** 画面用：読めなければ予備の一覧を返す */
export async function fetchMembers(): Promise<Member[]> {
  try {
    const rows = await fetchMembersStrict()
    return rows.length > 0 ? rows : DEFAULT_MEMBERS
  } catch (e) {
    console.warn('[members] 予備の一覧を使います', e)
    return DEFAULT_MEMBERS
  }
}

export function saveMember(m: Member): Promise<Member> {
  return restUpsert<Member>('members', { ...m }, 'name')
}

export function deleteMember(name: string): Promise<void> {
  return restDelete('members', { name })
}

/** 名前の候補などに使うフック。最初は予備の一覧を出し、読めたら差し替える */
export function useMembers(): Member[] {
  const [members, setMembers] = useState<Member[]>(DEFAULT_MEMBERS)
  useEffect(() => {
    let cancelled = false
    fetchMembers().then(m => { if (!cancelled) setMembers(m) })
    return () => { cancelled = true }
  }, [])
  return members
}
