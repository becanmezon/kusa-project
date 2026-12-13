import { useRef, useEffect, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { DoneMark, MissMark, TodoMark, RainCloudIcon } from './illust/Illust'
import { SlotChip } from './SlotChip'
import { today } from '../lib/utils'
import { isDualSlotDate, HISTORY_START_DATE } from '../lib/wateringRule'
import type { Watering, Shift } from '../types'
import type { HistoryEntry } from '../lib/db'
import { slotNames } from '../lib/shiftNames'
import type { Weather } from '../lib/weather'

/** 未来に表示する日数（1週間先まで） */
const FUTURE_DAYS = 7

/** today+FUTURE_DAYS → today-pastDays の日付を返す（上が未来、下が過去） */
function buildTimeline(baseStr: string, pastDays: number): string[] {
  const [y, m, d] = baseStr.split('-').map(Number)
  const base = new Date(y, m - 1, d)
  return Array.from({ length: FUTURE_DAYS + 1 + pastDays }, (_, i) => {
    const date = new Date(base)
    date.setDate(date.getDate() + FUTURE_DAYS - i)
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
  })
}

type SlotKind = 'morning' | 'evening'

/**
 * 1枠ぶんの行。列を固定して、どの日もマークと名前が同じ位置に並ぶようにする
 * [朝/夜] [マーク] [名前・メモ]
 */
function SlotLine({ slot, showSlot, icon, children }: {
  slot: SlotKind
  showSlot: boolean
  icon: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <div className="grid grid-cols-[1.5rem_1.5rem_minmax(0,1fr)] items-start gap-x-2 min-h-6">
      <span>{showSlot && <SlotChip slot={slot} />}</span>
      <span className="flex items-center justify-center h-6">{icon}</span>
      <div className="min-w-0 leading-6">{children}</div>
    </div>
  )
}

/** 予定（これからの担当）。担当なしの日だけ「私がやります」ボタンを出す */
function PlanLine({ slot, showSlot, shift, date, userName, onVolunteer, onCancelVolunteer }: {
  slot: SlotKind
  showSlot: boolean
  shift: Shift | undefined
  date: string
  userName?: string
  onVolunteer?: (date: string, slot: SlotKind) => Promise<void>
  onCancelVolunteer?: (date: string, slot: SlotKind) => Promise<void>
}) {
  const [busy, setBusy] = useState(false)
  const { regular, volunteer } = slotNames(shift, slot)
  const run = async (fn?: (date: string, slot: SlotKind) => Promise<void>) => {
    if (!fn || busy) return
    setBusy(true)
    try { await fn(date, slot) } finally { setBusy(false) }
  }
  const canVolunteer = regular.length === 0 && !volunteer && !!userName && !!onVolunteer
  return (
    <SlotLine slot={slot} showSlot={showSlot} icon={null}>
      <span className="text-sm text-soil-400">
        {regular.join('・')}
        {volunteer && (
          <>
            {regular.length > 0 && '・'}
            <span className="font-bold text-ink">{volunteer}</span>
            <span className="text-xs">（代わり）</span>
          </>
        )}
        {regular.length === 0 && !volunteer && '担当なし'}
      </span>
      {canVolunteer && (
        <button
          onClick={() => run(onVolunteer)}
          disabled={busy}
          className="ml-2 align-middle whitespace-nowrap rounded-full border-2 border-ink bg-grass px-2.5 py-0.5 text-xs font-black hover:bg-grass-dark disabled:opacity-50"
        >
          私がやります
        </button>
      )}
      {volunteer && volunteer === userName && onCancelVolunteer && (
        <button
          onClick={() => { if (confirm(`${date} の「私がやります」を取り消しますか？`)) run(onCancelVolunteer) }}
          disabled={busy}
          className="ml-2 align-middle text-xs font-bold text-ink/60 underline underline-offset-2 disabled:opacity-50"
        >
          取り消す
        </button>
      )}
    </SlotLine>
  )
}

/** 実績（今日・これまで） */
function RecordLine({ slot, showSlot, watering, pending }: {
  slot: SlotKind
  showSlot: boolean
  watering: Watering | null
  pending: boolean
}) {
  if (watering) {
    const rain = watering.status === 'rain'
    return (
      <SlotLine
        slot={slot}
        showSlot={showSlot}
        icon={rain ? <RainCloudIcon size={22} title="雨" /> : <DoneMark size={19} title="水やり済み" />}
      >
        <span className="text-sm font-bold">{watering.by_name}</span>
        {watering.note && <p className="text-xs text-soil-500 leading-snug pb-1">「{watering.note}」</p>}
      </SlotLine>
    )
  }
  if (pending) {
    return (
      <SlotLine slot={slot} showSlot={showSlot} icon={<TodoMark size={19} title="まだ" />}>
        <span className="text-sm font-bold">まだ</span>
      </SlotLine>
    )
  }
  return (
    <SlotLine slot={slot} showSlot={showSlot} icon={<MissMark size={19} title="記録なし" />}>
      <span className="text-sm font-bold text-terra-700">記録なし</span>
    </SlotLine>
  )
}

/** 右端の天気の列：過去と今日は降水量（目安）、未来は降水確率 */
function WeatherCell({ weather, date, future }: { weather: Weather; date: string; future: boolean }) {
  const day = weather.days[date]
  if (!day) return <span />
  if (future) {
    const prob = day.prob ?? 0
    return (
      <span className={`leading-6 text-xs tabular-nums text-right whitespace-nowrap ${prob >= 50 ? 'font-bold text-[#2f6fa3]' : 'text-soil-400'}`} title="降水確率">
        {prob}%
      </span>
    )
  }
  const mm = Math.round(day.precip * 10) / 10
  return (
    <span className={`leading-6 text-xs tabular-nums text-right whitespace-nowrap ${mm >= 1 ? 'font-bold text-[#2f6fa3]' : 'text-soil-400'}`} title="降水量（目安）">
      {mm}mm
    </span>
  )
}

/** 日付の列（固定幅） */
function DateCell({ date, tag }: { date: string; tag: 'today' | 'plan' | null }) {
  const [y, month, day] = date.split('-').map(Number)
  const weekday = ['日', '月', '火', '水', '木', '金', '土'][new Date(y, month - 1, day).getDay()]
  return (
    <div
      className={`leading-6 text-sm tabular-nums whitespace-nowrap ${
        tag === 'plan' ? 'text-soil-400' : tag === 'today' ? 'font-black' : 'font-bold'
      }`}
      aria-current={tag === 'today' ? 'date' : undefined}
    >
      <span className="inline-block w-[2.4em] text-right">{month}月</span>
      <span className="inline-block w-[2.4em] text-right">{day}日</span>
      <span className="inline-block w-[1.8em] text-center">({weekday})</span>
    </div>
  )
}

interface Props {
  history: HistoryEntry[]
  shifts: Shift[]
  /** 「私がやります」に使う自分の名前とハンドラ（無ければボタンを出さない） */
  userName?: string
  onVolunteer?: (date: string, slot: SlotKind) => Promise<void>
  onCancelVolunteer?: (date: string, slot: SlotKind) => Promise<void>
  /** 天気（あれば右端に降水量・降水確率を出す） */
  weather?: Weather | null
  pastDays: number
  hasMore: boolean
  loadingMore: boolean
  onLoadMore: () => void
  /** 親の高さいっぱいに広げ、中の一覧だけをスクロールさせる（PCの右側パネル用） */
  fill?: boolean
}

export function WateringHistory({ history, shifts, userName, onVolunteer, onCancelVolunteer, weather = null, pastDays, hasMore, loadingMore, onLoadMore, fill = false }: Props) {
  const todayStr    = today()
  const dates       = buildTimeline(todayStr, pastDays).filter(d => d >= HISTORY_START_DATE)
  const todayRef    = useRef<HTMLLIElement>(null)
  const sentinelRef = useRef<HTMLLIElement>(null)

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      const el = todayRef.current
      if (!el) return
      // スクロール可能な祖先を探す
      let parent = el.parentElement
      while (parent) {
        const oy = getComputedStyle(parent).overflowY
        if (oy === 'auto' || oy === 'scroll') break
        parent = parent.parentElement
      }
      if (!parent) return
      // 「今日」行をコンテナ上端から 1/3 の位置に合わせる
      const parentRect = parent.getBoundingClientRect()
      const elRect     = el.getBoundingClientRect()
      const current    = elRect.top - parentRect.top   // 現在の相対位置
      const target     = parentRect.height / 3         // 目標位置（上から 1/3）
      parent.scrollTop += current - target
    })
    return () => cancelAnimationFrame(id)
  }, [])

  // 一番下までスクロールしたら、さらに過去の記録を読み込む
  useEffect(() => {
    const el = sentinelRef.current
    if (!el || !hasMore) return
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && !loadingMore) onLoadMore()
      },
      { rootMargin: '200px' },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [hasMore, loadingMore, onLoadMore])

  return (
    <div className={`soft-card overflow-hidden ${fill ? 'h-full flex flex-col' : ''}`}>
      {/* 凡例 */}
      <div className="shrink-0 px-4 lg:px-6 py-2 border-b border-ink/20 bg-paper flex items-center gap-4 flex-wrap text-xs font-bold">
        <span className="flex items-center gap-1"><DoneMark size={16} /> 水やり済み</span>
        <span className="flex items-center gap-1"><RainCloudIcon size={18} /> 雨</span>
        <span className="flex items-center gap-1"><MissMark size={16} /> 記録なし</span>
        {weather && <span className="ml-auto font-normal text-soil-500">右端：降水量の目安／先の日は降水確率</span>}
      </div>
      <ul className={fill ? 'flex-1 min-h-0 overflow-y-auto' : ''}>
        {dates.map(date => {
          const isToday  = date === todayStr
          const isFuture = date > todayStr
          // 未来の担当予定／過去の実績どちらも、その日のルールで朝夜2行か1行かを決める
          const dual     = isDualSlotDate(date)

          const rowGrid = `grid ${weather ? 'grid-cols-[6.5rem_minmax(0,1fr)_3rem]' : 'grid-cols-[6.5rem_minmax(0,1fr)]'} gap-x-4 items-start px-4 lg:px-6`

          // ── 未来: 担当予定 ─────────────────────────────
          if (isFuture) {
            const shift = shifts.find(s => s.date === date)
            const planProps = { shift, date, userName, onVolunteer, onCancelVolunteer }
            return (
              <li key={date} className={`${rowGrid} border-b border-ink/10 last:border-0 py-2`}>
                <DateCell date={date} tag="plan" />
                <div className="space-y-1">
                  <PlanLine slot="morning" showSlot={dual} {...planProps} />
                  {dual && <PlanLine slot="evening" showSlot {...planProps} />}
                </div>
                {weather && <WeatherCell weather={weather} date={date} future />}
              </li>
            )
          }

          // ── 今日・過去: 実績 ───────────────────────────
          const entry   = history.find(h => h.date === date)
          const morning = entry?.morning ?? null
          const evening = entry?.evening ?? null

          return (
            <li
              key={date}
              ref={isToday ? todayRef : undefined}
              className={`${rowGrid} border-b border-ink/10 last:border-0 ${isToday ? 'bg-sun/40 py-3' : 'py-2'}`}
            >
              <DateCell date={date} tag={isToday ? 'today' : null} />
              <div className="space-y-1">
                <RecordLine slot="morning" showSlot={dual} watering={morning} pending={isToday} />
                {dual && <RecordLine slot="evening" showSlot watering={evening} pending={isToday} />}
              </div>
              {weather && <WeatherCell weather={weather} date={date} future={false} />}
            </li>
          )
        })}

        {/* 読み込みトリガー / 終端表示 */}
        <li ref={sentinelRef} className="px-4 lg:px-6 py-3 text-center border-t border-ink/10">
          {loadingMore ? (
            <span className="inline-flex items-center gap-1.5 text-xs text-soil-400">
              <Loader2 size={14} className="animate-spin" />
              過去の記録を読み込み中...
            </span>
          ) : !hasMore ? (
            <span className="text-xs text-soil-500">これより前の記録はありません</span>
          ) : null}
        </li>
      </ul>

    </div>
  )
}
