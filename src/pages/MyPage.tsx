import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Feather, Gamepad2, Loader2, CalendarCheck, Smartphone, Award, Heart } from 'lucide-react'
import { LogoSprout, WateringCanIcon, ReactionIcon } from '../components/illust/Illust'
import { reactionLabel } from '../components/illust/reactionMeta'
import { PerfectBadge, PostRankBadge, CrownBadge } from '../components/PerfectBadge'
import { NameModal } from '../components/NameModal'
import {
  fetchWaterings, fetchShiftsWithVolunteers, fetchVolunteers, fetchPosts, fetchReactions, fetchReplies,
} from '../lib/db'
import { restSelect } from '../lib/rest'
import { fetchMembers } from '../lib/members'
import { fetchVisits } from '../lib/visits'
import { usePerfectNames, usePostRanks, useCatchRanks, PERFECT_MIN_DUTIES } from '../lib/perfect'
import { buildMySummary, type MySummary } from '../lib/mySummary'
import { HISTORY_START_DATE } from '../lib/wateringRule'
import { getSavedName, today } from '../lib/utils'

/** "YYYY-MM-DD" → "M/D" */
const md = (d: string | null) => (d ? `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}` : '—')
/** ISO → "M/D HH:MM"（日本時間） */
const mdhm = (iso: string | null) => {
  if (!iso) return '—'
  const t = new Date(new Date(iso).getTime() + 9 * 3600_000).toISOString()
  return `${Number(t.slice(5, 7))}/${Number(t.slice(8, 10))} ${t.slice(11, 16)}`
}

export function MyPage() {
  const [name, setName] = useState(getSavedName())
  const [s, setS] = useState<MySummary | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => { document.title = '自分のまとめ | 草プロジェクト' }, [])

  useEffect(() => {
    if (!name) return
    let cancelled = false
    const todayStr = today()
    Promise.all([
      fetchWaterings(HISTORY_START_DATE, todayStr),
      fetchShiftsWithVolunteers(HISTORY_START_DATE, todayStr),
      fetchVolunteers(HISTORY_START_DATE, todayStr),
      fetchPosts(),
      fetchReactions(),
      fetchReplies(),
      restSelect<{ score: number; created_at: string }>('catch_scores', [['name', `eq.${name}`], ['limit', '5000']]).catch(() => []),
      fetchVisits(name),
      fetchMembers(),
      restSelect<{ seen_at: string }>('story_views', [['name', `eq.${name}`]]).catch(() => []),
    ])
      .then(([waterings, shifts, volunteers, posts, reactions, replies, catchScores, visits, members, story]) => {
        if (cancelled) return
        setS(buildMySummary({
          name, today: todayStr, waterings, shifts, volunteers, posts, reactions, replies, catchScores, visits,
          memberNames: members.filter(m => m.is_member).map(m => m.name),
          storySeenAt: story[0]?.seen_at ?? null,
        }))
      })
      .catch((e) => {
        if (cancelled) return
        console.error(e)
        setError('データを読み込めませんでした。通信状況を確認して、もう一度開いてください。')
      })
    return () => { cancelled = true }
  }, [name])

  if (!name) return <NameModal onSave={setName} />

  return (
    <div className="min-h-screen bg-cream flex flex-col">
      <header className="bg-sky border-b-2 border-ink px-4 lg:px-8 py-2.5 lg:py-3 flex items-center justify-between gap-3 lg:grid lg:grid-cols-[1fr_auto_1fr]">
        <Link
          to="/?tab=history"
          className="justify-self-start flex items-center gap-1.5 lg:gap-2 rounded-full -ml-1 pl-1 pr-3 py-0.5 hover:bg-white/50 shrink-0"
          aria-label="草プロジェクトに戻る"
        >
          <LogoSprout size={28} className="lg:w-11 lg:h-11" />
          <span className="font-black text-base lg:text-2xl whitespace-nowrap">草プロジェクト</span>
        </Link>
        <h1 className="font-black text-sm lg:text-lg whitespace-nowrap">自分のまとめ</h1>
        <span className="hidden lg:block" />
      </header>

      <main className="flex-1 w-full max-w-2xl mx-auto px-4 py-5 pb-16 flex flex-col gap-4">
        <div className="text-center">
          <div className="text-3xl font-extrabold text-leaf-700">{name} さんのまとめ</div>
          <div className="text-sm text-soil-500 mt-1">{md(HISTORY_START_DATE)}（記録の始まり）〜 今日まで</div>
        </div>

        {!s && !error && (
          <div className="flex justify-center py-20 text-leaf-600"><Loader2 className="animate-spin" size={32} /></div>
        )}
        {error && <div className="bg-white rounded-2xl p-6 text-center text-terra-700">{error}</div>}
        {s && <Body s={s} name={name} />}
      </main>
    </div>
  )
}

function Body({ s, name }: { s: MySummary; name: string }) {
  return (
    <>
      <BadgeCard s={s} name={name} />

      <Card icon={<WateringCanIcon size={22} />} title="水やり">
        <div className="grid grid-cols-3 gap-2 mb-4">
          <MiniStat label="記録した回数" value={s.recordTotal} unit="回" />
          <MiniStat label="水やりした" value={s.watered} unit="回" />
          <MiniStat label="雨だった" value={s.rain} unit="回" />
        </div>
        <Rows rows={[
          ['草プロでの順位', s.recordRank ? `${s.recordRank}位（${s.recordRankOf}人中）` : '—'],
          ['朝 ／ 夜', `${s.morning}回 ／ ${s.evening}回`],
          ['はじめて記録した日', md(s.firstDate)],
          ['さいごに記録した日', md(s.lastDate)],
          ['いちばん多い曜日', s.topDow ? `${s.topDow.label}曜日（${s.topDow.count}回）` : '—'],
          ['いちばん早い記録', s.earliest ?? '—'],
          ['朝の記録の平均時刻', s.avgMorningTime ?? '—'],
          ['2人で記録した回数', `${s.together}回`],
          ['いちばん一緒に記録した人', s.partner ? `${s.partner.label} さん（${s.partner.count}回）` : '—'],
          ['メモつきの記録', `${s.withNote}回`],
        ]} />
        {s.byMonth.length > 0 && (
          <div className="mt-4">
            <div className="text-sm font-bold text-soil-600 mb-2">月ごとの記録</div>
            <Bars items={s.byMonth.map(m => ({ label: `${Number(m.label.slice(5))}月`, count: m.count }))} unit="回" />
          </div>
        )}
      </Card>

      <Card icon={<CalendarCheck size={20} className="text-leaf-600" />} title="担当の日">
        <div className="grid grid-cols-3 gap-2 mb-4">
          <MiniStat label="担当した回数" value={s.dutyTotal} unit="回" />
          <MiniStat label="記録あり" value={s.dutyRate ?? 0} unit="%" />
          <MiniStat label="自分で記録" value={s.dutyBySelf} unit="回" />
        </div>
        <Rows rows={[
          ['担当の日に記録があった', `${s.dutyRecorded}回 ／ ${s.dutyTotal}回`],
          ['記録がなかった担当日', `${s.dutyMissed.length}回`],
          ['「私がやります」で入った', `${s.volunteerCount}回`],
          ['直近3か月の担当', `${s.recent3.duty}回（記録なし ${s.recent3.missed}回）`],
        ]} />
        {s.dutyMissed.length > 0 && (
          <p className="text-xs text-soil-500 mt-3">
            記録がなかった日（新しい順）：{s.dutyMissed.slice(0, 8).map(d => md(d.slice(0, 10)) + d.slice(10)).join('、')}
            {s.dutyMissed.length > 8 && ` ほか${s.dutyMissed.length - 8}回`}
          </p>
        )}
        <p className="text-xs text-soil-400 mt-2">担当はシフト表から取り込んだもの（今日の分は除く）。誰かが記録していれば「記録あり」です。</p>
      </Card>

      <Card icon={<Feather size={18} className="text-leaf-600" />} title="W">
        <div className="grid grid-cols-3 gap-2 mb-4">
          <MiniStat label="投稿" value={s.postCount} unit="件" />
          <MiniStat label="もらったリアクション" value={s.reactionsReceived} unit="" />
          <MiniStat label="押したリアクション" value={s.reactionsGiven} unit="" />
        </div>
        <Rows rows={[
          ['のせた写真', `${s.photoCount}枚`],
          ['投稿した文字数', `${s.charCount.toLocaleString()}文字`],
          ['返信', `${s.replyCount}件`],
          ['もらった肩書きスタンプ', `${s.stampsReceived}個`],
        ]} />
        {s.topGiven.length > 0 && (
          <div className="mt-4">
            <div className="text-sm font-bold text-soil-600 mb-2">よく押すリアクション</div>
            <div className="flex gap-3">
              {s.topGiven.map(g => (
                <div key={g.label} className="flex items-center gap-1.5 bg-paper border-2 border-ink/15 rounded-full pl-1.5 pr-3 py-1" title={reactionLabel(g.label)}>
                  <ReactionIcon name={g.label} size={24} />
                  <span className="font-bold tabular-nums">{g.count}</span>
                </div>
              ))}
            </div>
          </div>
        )}
        {s.bestPost && (
          <div className="mt-4">
            <div className="text-sm font-bold text-soil-600 mb-2">いちばんリアクションをもらった投稿</div>
            <div className="bg-paper border-2 border-ink/15 rounded-xl p-3">
              {s.bestPost.post.body && <p className="text-sm text-soil-700 whitespace-pre-wrap line-clamp-3">{s.bestPost.post.body}</p>}
              <div className="flex gap-3 text-xs text-soil-500 mt-1">
                <span>{mdhm(s.bestPost.post.created_at)}</span>
                <span className="flex items-center gap-1"><Heart size={12} />{s.bestPost.count}</span>
              </div>
            </div>
          </div>
        )}
      </Card>

      <Card icon={<Gamepad2 size={20} className="text-leaf-600" />} title="野菜キャッチ">
        {s.plays === 0 ? (
          <Empty>まだ遊んでいません</Empty>
        ) : (
          <>
            <div className="grid grid-cols-3 gap-2 mb-4">
              <MiniStat label="遊んだ回数" value={s.plays} unit="回" />
              <MiniStat label="自己ベスト" value={s.best ?? 0} unit="点" />
              <MiniStat label="平均" value={s.avg ?? 0} unit="点" />
            </div>
            <Rows rows={[
              ['はじめて遊んだ日', md(s.firstPlay)],
              ['さいごに遊んだ日', md(s.lastPlay)],
              ['最近5回の点数（新しい順）', s.recentScores.join('・')],
            ]} />
          </>
        )}
      </Card>

      <Card icon={<Smartphone size={20} className="text-leaf-600" />} title="アプリ">
        {s.visits === null ? (
          <Empty>開いた回数は、準備ができしだい数え始めます</Empty>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-2 mb-4">
              <MiniStat label="アプリを開いた回数" value={s.visits} unit="回" />
            </div>
            <Rows rows={[
              ['数え始めた日', s.firstVisit ? md(s.firstVisit.slice(0, 10)) : '—'],
              ['さいごに開いた', mdhm(s.lastVisit)],
              ['よく開く時間', s.topVisitHour ? `${s.topVisitHour.label}（${s.topVisitHour.count}回）` : '—'],
              ['ふりかえりを見た日', s.storySeenAt ? mdhm(s.storySeenAt) : 'まだ見ていない'],
            ]} />
            <p className="text-xs text-soil-400 mt-2">開いた回数は 12/19 から数えています。同じ端末で30分以内に開き直した分は1回です。</p>
          </>
        )}
      </Card>
    </>
  )
}

/** いま持っているバッジ。持っていないものは、あと何が必要かを出す */
function BadgeCard({ s, name }: { s: MySummary; name: string }) {
  const perfect = usePerfectNames()
  const postRank = usePostRanks().get(name)
  const crown = useCatchRanks().get(name)
  const has100 = perfect.has(name)
  const need100 = s.recent3.missed > 0
    ? `直近3か月に記録なしの担当日が ${s.recent3.missed}回`
    : `直近3か月の担当があと ${Math.max(0, PERFECT_MIN_DUTIES - s.recent3.duty)}回`
  return (
    <Card icon={<Award size={20} className="text-leaf-600" />} title="いま持っているバッジ">
      <ul className="flex flex-col gap-3">
        <BadgeRow icon={<PerfectBadge size={30} />} on={has100} title="水やり100%" note={has100 ? '直近3か月、担当の日の水やり忘れゼロ' : need100} />
        <BadgeRow icon={<PostRankBadge rank={postRank ?? 1} size={30} />} on={!!postRank} title={postRank ? `W投稿賞 ${postRank}位` : 'W投稿賞'} note={postRank ? 'Wの投稿数 上位3位' : `Wの投稿数 上位3位で獲得（いま ${s.postCount}件）`} />
        <BadgeRow icon={<CrownBadge rank={crown ?? 1} size={30} />} on={!!crown} title={crown ? `野菜キャッチ ${['', '金', '銀', '銅'][crown]}の王冠` : '野菜キャッチの王冠'} note={crown ? '自己ベスト 上位3位' : `自己ベスト 上位3位で獲得（いま ${s.best ?? 0}点）`} />
      </ul>
    </Card>
  )
}

function BadgeRow({ icon, on, title, note }: { icon: ReactNode; on: boolean; title: string; note: string }) {
  return (
    <li className={`flex items-center gap-3 rounded-xl border-2 p-3 ${on ? 'bg-sun/20 border-ink/30' : 'bg-paper border-ink/10'}`}>
      <span className={`shrink-0 w-12 flex justify-center ${on ? '' : 'opacity-30 grayscale'}`}>{icon}</span>
      <div className="flex-1 min-w-0">
        <div className="font-black">{title}{on && <span className="ml-2 text-xs font-bold text-leaf-700">獲得中</span>}</div>
        <div className="text-xs text-soil-500">{note}</div>
      </div>
    </li>
  )
}

function Card({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <section className="hand-card p-5">
      <h2 className="flex items-center gap-2 font-black text-lg mb-4">{icon}{title}</h2>
      {children}
    </section>
  )
}

function MiniStat({ label, value, unit }: { label: string; value: number; unit: string }) {
  return (
    <div className="bg-paper border-2 border-ink/15 rounded-xl py-3 px-1 text-center">
      <div className="text-2xl font-extrabold text-leaf-700 tabular-nums">{value.toLocaleString()}<span className="text-sm">{unit}</span></div>
      <div className="text-xs text-soil-500 leading-tight">{label}</div>
    </div>
  )
}

function Rows({ rows }: { rows: [string, string][] }) {
  return (
    <dl className="divide-y divide-ink/10 border-y border-ink/10">
      {rows.map(([k, v]) => (
        <div key={k} className="flex justify-between gap-3 py-2 text-sm">
          <dt className="text-soil-600">{k}</dt>
          <dd className="font-bold text-soil-800 text-right tabular-nums">{v}</dd>
        </div>
      ))}
    </dl>
  )
}

function Bars({ items, unit }: { items: { label: string; count: number }[]; unit: string }) {
  const max = Math.max(...items.map(i => i.count), 1)
  return (
    <ol className="flex flex-col gap-1.5">
      {items.map(i => (
        <li key={i.label} className="flex items-center gap-3 text-sm">
          <span className="w-10 text-soil-700">{i.label}</span>
          <div className="flex-1 h-3.5 bg-paper border-2 border-ink/20 rounded-full overflow-hidden">
            <div className="h-full bg-grass border-r-2 border-ink rounded-full" style={{ width: `${(i.count / max) * 100}%` }} />
          </div>
          <span className="w-12 text-right font-bold tabular-nums">{i.count}{unit}</span>
        </li>
      ))}
    </ol>
  )
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="text-sm text-soil-400 text-center py-4">{children}</p>
}

