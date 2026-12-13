import { useEffect, useState } from 'react'
import { Loader2, Plus, Trash2, ArrowUp, ArrowDown } from 'lucide-react'
import { fetchMembersStrict, saveMember, deleteMember, type Member } from '../lib/members'

/**
 * 管理画面の「メンバー」タブ。
 * ここで変えた内容は、名前の候補・管理画面のシフト入力・シフトの自動取り込み（草プロ外の除外）・
 * ふりかえり（運営の除外）に使われる。
 */
export function MemberEditor() {
  const [members, setMembers] = useState<Member[]>([])
  const [loading, setLoading] = useState(true)
  const [error,   setError]   = useState<string | null>(null)
  const [busy,    setBusy]    = useState<string | null>(null)
  const [newName, setNewName] = useState('')

  const fetchAll = () => fetchMembersStrict()
    .then(m => { setMembers(m); setError(null) })
    .catch(e => {
      console.error(e)
      setError('メンバーの表を読めませんでした。Supabase に members テーブルを作ったか確認してください（README の「データベース」）。')
    })
    .finally(() => setLoading(false))
  const load = () => { setLoading(true); setError(null); fetchAll() }
  useEffect(() => { fetchAll() }, [])

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key)
    try { await fn() } catch (e) {
      console.error(e)
      alert('保存に失敗しました。通信状態を確認して、もう一度お試しください。')
    } finally { setBusy(null) }
  }

  const update = (m: Member, patch: Partial<Member>) => run(m.name, async () => {
    const saved = await saveMember({ ...m, ...patch })
    setMembers(prev => prev.map(x => (x.name === m.name ? { ...x, ...saved } : x)))
  })

  const add = () => {
    const name = newName.replace(/\s/g, '')
    if (!name) return
    if (members.some(m => m.name === name)) { alert(`「${name}」はもういます`); return }
    const sort_order = Math.max(0, ...members.map(m => m.sort_order)) + 10
    run('__add', async () => {
      const saved = await saveMember({ name, is_member: true, is_staff: false, sort_order })
      setMembers(prev => [...prev, saved])
      setNewName('')
    })
  }

  const remove = (m: Member) => {
    if (!confirm(`「${m.name}」をメンバーから外しますか？\n（これまでの水やり記録や投稿はそのまま残ります）`)) return
    run(m.name, async () => {
      await deleteMember(m.name)
      setMembers(prev => prev.filter(x => x.name !== m.name))
    })
  }

  // 並び順を1つ上／下と入れ替える
  const move = (index: number, dir: -1 | 1) => {
    const a = members[index], b = members[index + dir]
    if (!a || !b) return
    run(a.name, async () => {
      const [sa, sb] = await Promise.all([
        saveMember({ ...a, sort_order: b.sort_order }),
        saveMember({ ...b, sort_order: a.sort_order === b.sort_order ? a.sort_order + dir : a.sort_order }),
      ])
      setMembers(prev => {
        const next = prev.map(x => (x.name === a.name ? { ...x, ...sa } : x.name === b.name ? { ...x, ...sb } : x))
        return next.sort((x, y) => x.sort_order - y.sort_order || x.name.localeCompare(y.name, 'ja'))
      })
    })
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12 text-soil-400">
        <Loader2 size={28} className="animate-spin text-leaf-400 mr-2" />
        <span className="text-sm">読み込み中...</span>
      </div>
    )
  }

  if (error) {
    return (
      <div className="text-center py-8">
        <p className="text-terra-500 text-sm mb-3">{error}</p>
        <button onClick={load} className="bg-leaf-500 text-white px-4 py-2 rounded-lg text-sm">再読み込み</button>
      </div>
    )
  }

  const memberCount = members.filter(m => m.is_member).length

  return (
    <div>
      <ul className="text-xs text-soil-500 mb-3 space-y-0.5 list-disc pl-4">
        <li><b>草プロ</b>を外すと、シフトに入っていても水やり担当になりません（名前の候補には残ります）</li>
        <li><b>運営</b>にすると、ふりかえりの「いちばん水やりした人」から外れます</li>
        <li>外した人のこれまでの記録はそのまま残ります</li>
      </ul>

      {/* 追加 */}
      <div className="flex gap-2 mb-4">
        <input
          type="text"
          value={newName}
          onChange={e => setNewName(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && add()}
          placeholder="新しいメンバーの名前（シフト表と同じ表記）"
          aria-label="新しいメンバーの名前"
          className="flex-1 min-w-0 border border-soil-200 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:border-leaf-500"
        />
        <button
          onClick={add}
          disabled={!newName.trim() || busy === '__add'}
          className="bg-leaf-500 text-white px-3 py-2 rounded-lg text-sm font-bold flex items-center gap-1 disabled:opacity-40"
        >
          <Plus size={16} /> 追加
        </button>
      </div>

      <p className="text-xs text-soil-400 mb-1.5">{members.length}人（うち草プロ {memberCount}人）</p>
      <ul className="bg-white rounded-xl border border-soil-100 divide-y divide-soil-100">
        {members.map((m, i) => (
          <li key={m.name} className={`flex items-center gap-2 px-3 py-2 ${busy === m.name ? 'opacity-50' : ''}`}>
            <div className="flex flex-col -my-1">
              <button onClick={() => move(i, -1)} disabled={i === 0 || !!busy} aria-label={`${m.name}を上へ`} className="text-soil-400 disabled:opacity-20 p-0.5"><ArrowUp size={14} /></button>
              <button onClick={() => move(i, 1)} disabled={i === members.length - 1 || !!busy} aria-label={`${m.name}を下へ`} className="text-soil-400 disabled:opacity-20 p-0.5"><ArrowDown size={14} /></button>
            </div>
            <span className={`flex-1 min-w-0 truncate font-bold text-sm ${m.is_member ? 'text-soil-700' : 'text-soil-400'}`}>{m.name}</span>
            <Toggle label="草プロ" on={m.is_member} disabled={!!busy} onChange={v => update(m, { is_member: v })} />
            <Toggle label="運営" on={m.is_staff} disabled={!!busy} onChange={v => update(m, { is_staff: v })} />
            <button onClick={() => remove(m)} disabled={!!busy} aria-label={`${m.name}を外す`} className="text-soil-300 hover:text-terra-500 p-1 disabled:opacity-30">
              <Trash2 size={16} />
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

function Toggle({ label, on, disabled, onChange }: { label: string; on: boolean; disabled: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      onClick={() => onChange(!on)}
      disabled={disabled}
      aria-pressed={on}
      className={`shrink-0 px-2.5 py-1 rounded-full text-xs font-bold border transition-colors ${
        on ? 'bg-leaf-500 text-white border-leaf-500' : 'bg-white text-soil-400 border-soil-200'
      }`}
    >
      {label}
    </button>
  )
}
