import { Fragment } from 'react'
import { usePerfectNames, usePostRanks, useCatchRanks } from '../lib/perfect'

/** 水やり100%マーク（金の丸に「100」。デザイン案A） */
export function PerfectBadge({ size = 18 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      role="img"
      aria-label="水やり100%"
      className="inline-block shrink-0 align-[-0.15em]"
    >
      <title>水やり100%：直近3か月、担当の日に水やり忘れなし（担当5回以上）</title>
      <circle cx="60" cy="60" r="52" fill="#f6c445" stroke="#2e2924" strokeWidth="9" />
      <text x="60" y="77" textAnchor="middle" fontFamily="'Zen Maru Gothic', sans-serif" fontWeight="900" fontSize="44" fill="#2e2924">100</text>
    </svg>
  )
}

/** W 投稿賞マーク（緑の吹き出しに順位。1位が濃く、2・3位はだんだん淡く） */
const RANK_STYLE: Record<number, { fill: string; text: string }> = {
  1: { fill: '#3d6b1f', text: '#fffdf7' },
  2: { fill: '#8cc63f', text: '#2e2924' },
  3: { fill: '#dcefc2', text: '#2e2924' },
}

export function PostRankBadge({ rank, size = 18 }: { rank: number; size?: number }) {
  const st = RANK_STYLE[rank] ?? RANK_STYLE[3]
  const w = Math.round(size * 1.25)
  return (
    <svg
      width={w}
      height={size}
      viewBox="0 0 120 96"
      role="img"
      aria-label={`W投稿賞 ${rank}位`}
      className="inline-block shrink-0 align-[-0.15em]"
    >
      <title>{`W投稿賞 ${rank}位：Wへの投稿数`}</title>
      <path d="M16 6 H104 Q114 6 114 16 V60 Q114 70 104 70 H54 L34 90 L36 70 H16 Q6 70 6 60 V16 Q6 6 16 6 Z" fill={st.fill} stroke="#2e2924" strokeWidth="8" strokeLinejoin="round" />
      <text x="60" y="56" textAnchor="middle" fontFamily="'Zen Maru Gothic', sans-serif" fontWeight="900" fontSize="50" fill={st.text}>{`W${rank}`}</text>
    </svg>
  )
}

/** 野菜キャッチ王冠（1位 金・2位 銀・3位 銅） */
const CROWN_FILL: Record<number, string> = { 1: '#f6c445', 2: '#d6dde3', 3: '#e3a874' }
const CROWN_NAME: Record<number, string> = { 1: '金', 2: '銀', 3: '銅' }

export function CrownBadge({ rank, size = 18 }: { rank: number; size?: number }) {
  return (
    <svg
      width={Math.round(size * 1.2)}
      height={size}
      viewBox="0 0 120 100"
      role="img"
      aria-label={`野菜キャッチ ${rank}位（${CROWN_NAME[rank]}の王冠）`}
      className="inline-block shrink-0 align-[-0.15em]"
    >
      <title>{`野菜キャッチ ${rank}位：自己ベストのランキング`}</title>
      <path d="M14 82 L8 26 L38 50 L60 14 L82 50 L112 26 L106 82 Z" fill={CROWN_FILL[rank] ?? CROWN_FILL[3]} stroke="#2e2924" strokeWidth="8" strokeLinejoin="round" />
      <path d="M14 82 H106" stroke="#2e2924" strokeWidth="8" strokeLinecap="round" />
      <circle cx="60" cy="62" r="7" fill="#2e2924" />
    </svg>
  )
}

/** 名前の後ろに並べるマーク（水やり100%、W投稿賞、野菜キャッチ王冠） */
function Marks({ name, size }: { name: string; size?: number }) {
  const perfect = usePerfectNames()
  const ranks = usePostRanks()
  const catchRanks = useCatchRanks()
  const rank = ranks.get(name)
  const crown = catchRanks.get(name)
  return (
    <>
      {perfect.has(name) && <PerfectBadge size={size} />}
      {rank && <PostRankBadge rank={rank} size={size} />}
      {crown && <CrownBadge rank={crown} size={size} />}
    </>
  )
}

/** 名前（1人）。水やり100%・W投稿賞の人なら後ろにマークをつける */
export function MemberName({ name, size }: { name: string; size?: number }) {
  return (
    <span className="inline-flex items-center gap-[0.2em] whitespace-nowrap">
      {name}
      <Marks name={name} size={size} />
    </span>
  )
}

/** 「中田・礼」のような名前の並び。1人ずつマークをつける */
export function MemberNames({ names, size, sep = '・' }: { names: string | string[]; size?: number; sep?: string }) {
  const list = Array.isArray(names) ? names : names.split('・').map(n => n.trim()).filter(Boolean)
  return (
    <>
      {list.map((n, i) => (
        <Fragment key={`${n}-${i}`}>
          {i > 0 && sep}
          <span className="inline-flex items-center gap-[0.2em] whitespace-nowrap">
            {n}
            <Marks name={n} size={size} />
          </span>
        </Fragment>
      ))}
    </>
  )
}
