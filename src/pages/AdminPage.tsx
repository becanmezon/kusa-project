import { useState, useEffect } from 'react'
import { LogOut, Settings, Loader2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import { AdminLoginForm, useAdminAuth } from '../components/AdminAuth'
import { WeeklyShiftEditor } from '../components/WeeklyShiftEditor'
import { MemberEditor } from '../components/MemberEditor'
import { fetchShifts, upsertShift, deleteShift } from '../lib/db'
import type { Shift } from '../types'

export function AdminPage() {
  const { authed, login, logout } = useAdminAuth()
  const [shifts,  setShifts]  = useState<Shift[]>([])
  const [loading, setLoading] = useState(false)
  const [error,   setError]   = useState<string | null>(null)
  const [view,    setView]    = useState<'shift' | 'member'>('shift')

  // 認証後にシフトデータを取得
  useEffect(() => {
    if (!authed) return
    setLoading(true)
    fetchShifts()
      .then(setShifts)
      .catch(e => { console.error(e); setError('シフトの取得に失敗しました') })
      .finally(() => setLoading(false))
  }, [authed])

  const handleSave = async (date: string, morning: string[], evening: string[]) => {
    const saved = await upsertShift(date, morning, evening)
    setShifts(prev => {
      const exists = prev.some(s => s.date === date)
      return exists
        ? prev.map(s => s.date === date ? saved : s)
        : [...prev, saved].sort((a, b) => a.date.localeCompare(b.date))
    })
  }

  const handleDelete = async (id: string) => {
    if (!confirm('このシフトを削除しますか？')) return
    await deleteShift(id)
    setShifts(prev => prev.filter(s => s.id !== id))
  }

  if (!authed) return <AdminLoginForm onLogin={login} />

  return (
    <div className="min-h-screen bg-cream flex flex-col max-w-md mx-auto">
      {/* ヘッダー */}
      <header className="bg-soil-700 text-white px-4 py-3 flex items-center justify-between sticky top-0 z-10">
        <div className="flex items-center gap-2">
          <Settings size={18} className="text-soil-300" />
          <h1 className="font-bold text-base">管理画面</h1>
          <span className="text-soil-400 text-xs">草プロジェクト</span>
        </div>
        <div className="flex items-center gap-3">
          <Link to="/" className="text-xs text-soil-300 underline underline-offset-2">
            メンバー画面
          </Link>
          <button
            onClick={logout}
            className="flex items-center gap-1 text-xs text-soil-300 hover:text-white"
          >
            <LogOut size={14} />
            ログアウト
          </button>
        </div>
      </header>

      <main className="flex-1 px-4 py-4 pb-8 overflow-y-auto">
        {/* シフト／メンバーの切り替え */}
        <div className="flex gap-1 bg-soil-50 p-1 rounded-xl mb-4" role="tablist">
          {([['shift', 'シフト'], ['member', 'メンバー']] as const).map(([key, label]) => (
            <button
              key={key}
              role="tab"
              aria-selected={view === key}
              onClick={() => setView(key)}
              className={`flex-1 py-2 rounded-lg text-sm font-bold ${view === key ? 'bg-white text-soil-700 shadow-sm' : 'text-soil-400'}`}
            >
              {label}
            </button>
          ))}
        </div>

        {view === 'member' ? (
          <>
            <div className="mb-4">
              <h2 className="font-bold text-soil-700 text-lg">メンバー管理</h2>
              <p className="text-xs text-soil-400 mt-0.5">名前の候補とシフト取り込みに使う一覧です。</p>
            </div>
            <MemberEditor />
          </>
        ) : (
        <>
          <div className="mb-4">
            <h2 className="font-bold text-soil-700 text-lg">シフト管理</h2>
            <p className="text-xs text-soil-400 mt-0.5">
              普段はスプシのシフトが1時間ごとに自動で取り込まれます。<br />
              ここで直した日も、スプシに同じ日があれば次の取り込みで上書きされます。
            </p>
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-12 text-soil-400">
              <Loader2 size={28} className="animate-spin text-leaf-400 mr-2" />
              <span className="text-sm">読み込み中...</span>
            </div>
          ) : error ? (
            <div className="text-center py-8">
              <p className="text-terra-500 text-sm mb-3">{error}</p>
              <button
                onClick={() => { setError(null); setLoading(true); fetchShifts().then(setShifts).finally(() => setLoading(false)) }}
                className="bg-leaf-500 text-white px-4 py-2 rounded-lg text-sm"
              >
                再読み込み
              </button>
            </div>
          ) : (
            <WeeklyShiftEditor
              shifts={shifts}
              onSave={handleSave}
              onDelete={handleDelete}
            />
          )}
        </>
        )}
      </main>
    </div>
  )
}
