import { useState, useRef, useEffect } from 'react'
import { MemberName } from './PerfectBadge'
import { Feather, Trash2, ImageIcon, X, Plus, MessageCircle, ChevronLeft, ChevronRight, Pencil } from 'lucide-react'
import { ReactionIcon } from './illust/Illust'
import { timeLabel } from '../lib/timeLabel'
import { LazyImage } from './LazyImage'
import { REACTION_KEYS, ALL_REACTION_KEYS, STAMP_KEYS, isStamp, reactionLabel } from './illust/reactionMeta'
import { usePerfectNames, usePostRanks, useCatchRanks } from '../lib/perfect'
import type { Post, Reaction, Reply } from '../types'

const MAX_IMAGES = 4
const MAX_BODY = 1000 // 投稿本文の最大文字数
// リアクションの種類（保存される値は従来の文字列キー。表示は手描きアイコン）
const EMOJIS = REACTION_KEYS

interface Props {
  userName: string
  posts: Post[]
  reactions: Reaction[]
  replies: Reply[]
  onPost: (body: string, images: File[]) => Promise<void>
  onEdit: (post: Post, body: string) => Promise<void>
  onDelete: (post: Post) => Promise<void>
  onReact: (post: Post, emoji: string) => Promise<void>
  onReply: (post: Post, body: string) => Promise<void>
  onDeleteReply: (reply: Reply) => Promise<void>
  getImageUrl: (path: string) => string
}


// ── 画像グリッド（X風レイアウト） ────────────────────────────
function ImageGrid({ paths, getImageUrl, onExpand }: {
  paths: string[]
  getImageUrl: (path: string) => string
  onExpand: (urls: string[], index: number) => void
}) {
  if (paths.length === 0) return null
  const urls = paths.map(p => getImageUrl(p))
  const open = (i: number) => onExpand(urls, i)

  if (paths.length === 1) {
    return (
      // 1枚のときは切り取らず、元の縦横比のまま表示する（縦長は高さを抑えて中央に）
      <button className="block w-full mb-3 rounded-xl bg-ink/5" onClick={() => open(0)} aria-label="画像を大きく見る">
        <LazyImage src={urls[0]} className="block mx-auto rounded-xl max-w-full w-auto h-auto max-h-[min(70vh,560px)]" reserve="min-h-48 w-full" />
      </button>
    )
  }

  if (paths.length === 2) {
    return (
      <div className="grid grid-cols-2 gap-1 rounded-xl overflow-hidden mb-3">
        {urls.map((src, i) => (
          <button key={i} className="aspect-square" onClick={() => open(i)}>
            <LazyImage src={src} className="w-full h-full object-cover" />
          </button>
        ))}
      </div>
    )
  }

  if (paths.length === 3) {
    return (
      <div className="grid grid-cols-2 gap-1 rounded-xl overflow-hidden mb-3 h-48">
        <button className="row-span-2" onClick={() => open(0)}>
          <LazyImage src={urls[0]} className="w-full h-full object-cover" />
        </button>
        <button onClick={() => open(1)}>
          <LazyImage src={urls[1]} className="w-full h-full object-cover" />
        </button>
        <button onClick={() => open(2)}>
          <LazyImage src={urls[2]} className="w-full h-full object-cover" />
        </button>
      </div>
    )
  }

  // 4枚: 2×2
  return (
    <div className="grid grid-cols-2 gap-1 rounded-xl overflow-hidden mb-3">
      {urls.map((src, i) => (
        <button key={i} className="aspect-square" onClick={() => open(i)}>
          <LazyImage src={src} className="w-full h-full object-cover" />
        </button>
      ))}
    </div>
  )
}

// ── ライトボックス（拡大表示・スワイプ/矢印/キーボードナビ） ──
function Lightbox({ urls, initialIndex, onClose }: {
  urls: string[]
  initialIndex: number
  onClose: () => void
}) {
  const [index, setIndex] = useState(initialIndex)
  const touchStartX = useRef<number | null>(null)
  const touchStartY = useRef<number | null>(null)

  const go = (delta: number) =>
    setIndex(i => Math.max(0, Math.min(urls.length - 1, i + delta)))

  // キーボード操作（矢印キー・Escape）
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft')  go(-1)
      if (e.key === 'ArrowRight') go(1)
      if (e.key === 'Escape')     onClose()
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [])

  const onTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0].clientX
    touchStartY.current = e.touches[0].clientY
  }

  const onTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null || touchStartY.current === null) return
    const dx = e.changedTouches[0].clientX - touchStartX.current
    const dy = e.changedTouches[0].clientY - touchStartY.current
    // 縦より横の移動量が大きいときだけスワイプと見なす
    if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 40) {
      if (dx > 0) go(-1)
      else        go(1)
    }
    touchStartX.current = null
    touchStartY.current = null
  }

  return (
    <div
      className="fixed inset-0 bg-black/90 z-50 flex flex-col select-none"
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
    >
      {/* 閉じるボタン */}
      <div className="flex justify-end p-3 shrink-0">
        <button onClick={onClose} className="text-white/60 hover:text-white p-2 transition-colors">
          <X size={22} />
        </button>
      </div>

      {/* 画像エリア */}
      <div className="flex-1 relative flex items-center justify-center overflow-hidden px-10">
        <img
          key={index}
          src={urls[index]}
          className="max-w-full max-h-full object-contain rounded-xl"
          alt=""
          draggable={false}
        />

        {/* 左矢印（PC用） */}
        {index > 0 && (
          <button
            onClick={() => go(-1)}
            className="absolute left-1 top-1/2 -translate-y-1/2 text-white/70 hover:text-white bg-black/30 hover:bg-black/50 rounded-full p-2 transition-colors"
          >
            <ChevronLeft size={22} />
          </button>
        )}

        {/* 右矢印（PC用） */}
        {index < urls.length - 1 && (
          <button
            onClick={() => go(1)}
            className="absolute right-1 top-1/2 -translate-y-1/2 text-white/70 hover:text-white bg-black/30 hover:bg-black/50 rounded-full p-2 transition-colors"
          >
            <ChevronRight size={22} />
          </button>
        )}
      </div>

      {/* ドットインジケーター */}
      {urls.length > 1 && (
        <div className="flex justify-center gap-2 py-4 shrink-0">
          {urls.map((_, i) => (
            <button
              key={i}
              onClick={() => setIndex(i)}
              className={`w-2 h-2 rounded-full transition-colors ${
                i === index ? 'bg-white' : 'bg-white/30'
              }`}
            />
          ))}
        </div>
      )}
    </div>
  )
}

// ── 絵文字ピル（タッチ長押し・マウスホバーで名前表示、タップ/クリックでトグル） ──
function EmojiPill({ emoji, count, reacted, isActive, onToggle, onShowNames, onHideNames, onLongPress }: {
  emoji: string
  count: number
  reacted: boolean
  isActive: boolean
  onToggle: () => void
  onShowNames: () => void
  onHideNames: () => void
  onLongPress: () => void
}) {
  const timerRef        = useRef<ReturnType<typeof setTimeout> | null>(null)
  const isLongPress     = useRef(false)
  const lastPointerType = useRef('')

  const startLongPress = () => {
    isLongPress.current = false
    timerRef.current = setTimeout(() => {
      isLongPress.current = true
      onLongPress()
    }, 500)
  }

  const cancelLongPress = () => {
    if (timerRef.current) { clearTimeout(timerRef.current); timerRef.current = null }
  }

  return (
    <button
      onContextMenu={e => e.preventDefault()}
      onPointerDown={e => {
        lastPointerType.current = e.pointerType
        if (e.pointerType === 'touch') startLongPress()
      }}
      onPointerUp={e => {
        if (e.pointerType === 'touch') {
          cancelLongPress()
          if (!isLongPress.current) onToggle()
        }
      }}
      onPointerCancel={cancelLongPress}
      onPointerLeave={e => {
        if (e.pointerType === 'touch') cancelLongPress()
        if (e.pointerType === 'mouse') onHideNames()
      }}
      onPointerEnter={e => {
        if (e.pointerType === 'mouse') onShowNames()
      }}
      onClick={() => {
        // タッチ操作はpointerUpで処理済みのため、マウスクリックのみここで処理
        if (lastPointerType.current === 'mouse') onToggle()
      }}
      className={`select-none flex items-center gap-1 pl-1.5 pr-2.5 py-0.5 rounded-full text-sm border-2 transition-colors ${
        reacted
          ? 'bg-sun/40 border-ink font-bold'
          : 'bg-white border-ink/20 hover:border-ink/50'
      } ${isActive ? 'ring-2 ring-sky-dark ring-offset-1' : ''}`}
      aria-label={`${reactionLabel(emoji)} ${count}`}
    >
      <ReactionIcon name={emoji} size={20} />
      <span className="text-xs tabular-nums font-bold">{count}</span>
    </button>
  )
}

// ── リアクションバー ──────────────────────────────────────────
function ReactionBar({ postId, reactions, userName, onReact }: {
  postId: string
  reactions: Reaction[]
  userName: string
  onReact: (emoji: string) => void
}) {
  const [pickerOpen,  setPickerOpen]  = useState(false)
  // lockedEmoji: 長押しで表示（オーバーレイで閉じる）
  // hoverEmoji:  ホバーで表示（pointerleaveで自動で消える）
  const [lockedEmoji, setLockedEmoji] = useState<string | null>(null)
  const [hoverEmoji,  setHoverEmoji]  = useState<string | null>(null)

  const activeEmoji = lockedEmoji ?? hoverEmoji

  const postReactions = reactions.filter(r => r.post_id === postId)

  // 肩書きスタンプ：自分が持っている肩書きのスタンプだけ押せる
  const perfect = usePerfectNames()
  const ranks = usePostRanks()
  const catchRanks = useCatchRanks()
  const myRank = ranks.get(userName)
  const myCrown = catchRanks.get(userName)
  const myStamps = STAMP_KEYS.filter(k =>
    (k === 'stamp:100' && perfect.has(userName)) ||
    (myRank !== undefined && k === `stamp:w${myRank}`) ||
    (myCrown !== undefined && k === `stamp:c${myCrown}`))
  const canUse = (emoji: string) => !isStamp(emoji) || myStamps.includes(emoji)

  // 絵文字ごとに「最初に押された created_at」を求め、その昇順で並べる（肩書きスタンプも全員に見える）
  const grouped = ALL_REACTION_KEYS
    .map(emoji => {
      const hits = postReactions.filter(r => r.emoji === emoji)
      if (hits.length === 0) return null
      const firstAt = hits.reduce((min, r) => r.created_at < min ? r.created_at : min, hits[0].created_at)
      return {
        emoji,
        count: hits.length,
        reacted: hits.some(r => r.by_name === userName),
        firstAt,
      }
    })
    .filter((g): g is NonNullable<typeof g> => g !== null)
    .sort((a, b) => a.firstAt < b.firstAt ? -1 : 1)

  const activeNames = activeEmoji
    ? postReactions.filter(r => r.emoji === activeEmoji).map(r => r.by_name)
    : []

  const handlePickerEmoji = (emoji: string) => {
    onReact(emoji)
    setPickerOpen(false)
  }

  const handlePickerToggle = () => {
    setLockedEmoji(null)
    setHoverEmoji(null)
    setPickerOpen(p => !p)
  }

  return (
    <div className="relative">
      {/* 長押しで開いた名前一覧を閉じるオーバーレイ（ホバー時は不要） */}
      {lockedEmoji && (
        <div className="fixed inset-0 z-10" onClick={() => setLockedEmoji(null)} />
      )}

      <div className="relative z-20 flex flex-wrap gap-1.5 items-center">
        {grouped.map(g => (
          <EmojiPill
            key={g.emoji}
            emoji={g.emoji}
            count={g.count}
            reacted={g.reacted}
            isActive={activeEmoji === g.emoji}
            onToggle={() => {
              // 持っていない肩書きのスタンプは、自分が押したものの取り消しだけできる
              if (canUse(g.emoji) || g.reacted) onReact(g.emoji)
              setLockedEmoji(null)
            }}
            onShowNames={() => {
              setPickerOpen(false)
              // ホバー表示はロック中は上書きしない
              if (lockedEmoji) return
              setHoverEmoji(g.emoji)
            }}
            onHideNames={() => setHoverEmoji(null)}
            onLongPress={() => {
              setPickerOpen(false)
              setHoverEmoji(null)
              setLockedEmoji(g.emoji)
            }}
          />
        ))}

        {/* 絵文字を追加/取り消しするピッカー */}
        <button
          onClick={handlePickerToggle}
          className={`flex items-center justify-center w-9 h-8 rounded-full border-2 transition-colors ${
            pickerOpen
              ? 'bg-sky border-ink'
              : 'bg-white border-ink/20 text-soil-500 hover:border-ink/50'
          }`}
          aria-label="リアクションする"
        >
          <Plus size={13} />
        </button>

        {pickerOpen && (
          <>
            <div className="fixed inset-0 z-10" onClick={() => setPickerOpen(false)} />
            <div className="absolute bottom-full mb-1.5 left-0 bg-white rounded-2xl border-2 border-ink p-1.5 z-30">
              <div className="flex gap-0.5">
              {EMOJIS.map(emoji => {
                const alreadyReacted = postReactions.some(r => r.emoji === emoji && r.by_name === userName)
                return (
                  <button
                    key={emoji}
                    onClick={() => handlePickerEmoji(emoji)}
                    className={`p-1.5 rounded-xl active:scale-90 transition-transform ${
                      alreadyReacted ? 'bg-sun/40 ring-2 ring-ink' : 'hover:bg-paper'
                    }`}
                    aria-label={reactionLabel(emoji)}
                    title={reactionLabel(emoji)}
                  >
                    <ReactionIcon name={emoji} size={26} />
                  </button>
                )
              })}
              </div>
              {myStamps.length > 0 && (
                <div className="flex items-center gap-0.5 mt-1 pt-1 border-t-2 border-ink/10">
                  <span className="text-xs font-bold text-soil-500 px-1.5 whitespace-nowrap">肩書きスタンプ</span>
                  {myStamps.map(emoji => {
                    const alreadyReacted = postReactions.some(r => r.emoji === emoji && r.by_name === userName)
                    return (
                      <button
                        key={emoji}
                        onClick={() => handlePickerEmoji(emoji)}
                        className={`p-1.5 rounded-xl active:scale-90 transition-transform ${
                          alreadyReacted ? 'bg-sun/40 ring-2 ring-ink' : 'hover:bg-paper'
                        }`}
                        aria-label={`${reactionLabel(emoji)}（肩書きを持つ人だけ）`}
                        title={`${reactionLabel(emoji)}（肩書きを持つ人だけ）`}
                      >
                        <ReactionIcon name={emoji} size={26} />
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* 名前一覧 */}
      {activeEmoji && activeNames.length > 0 && (
        <div className="relative z-20 mt-1.5 flex items-center gap-1.5 bg-paper border-2 border-ink/20 rounded-xl px-3 py-1.5 text-sm">
          <ReactionIcon name={activeEmoji} size={18} />
          <span className="text-soil-600">{activeNames.join('、')}</span>
        </div>
      )}
    </div>
  )
}

// ── 返信フォーム ──────────────────────────────────────────────
function ReplyForm({ onSubmit }: { onSubmit: (body: string) => Promise<void> }) {
  const [body, setBody] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const handleSubmit = async () => {
    if (!body.trim()) return
    setSubmitting(true)
    try {
      await onSubmit(body.trim())
      setBody('')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex gap-2 items-end">
      <textarea
        value={body}
        onChange={e => setBody(e.target.value.slice(0, 100))}
        placeholder="返信を書く..."
        rows={2}
        className="flex-1 border border-soil-200 rounded-lg px-3 py-2 text-sm text-soil-700 bg-cream focus:outline-none focus:ring-2 focus:ring-leaf-400 resize-none"
      />
      <button
        onClick={handleSubmit}
        disabled={!body.trim() || submitting}
        className="hand-btn bg-grass font-black px-3 py-2 text-sm disabled:opacity-40 shrink-0"
      >
        送信
      </button>
    </div>
  )
}

/** W で一度に表示する投稿の数 */
const POSTS_PAGE = 10

export function PostTimeline({
  userName, posts, reactions, replies,
  onPost, onEdit, onDelete, onReact, onReply, onDeleteReply,
  getImageUrl,
}: Props) {
  const [editingId,  setEditingId]  = useState<string | null>(null)
  const [editBody,   setEditBody]   = useState('')
  const [savingEdit, setSavingEdit] = useState(false)

  const startEdit = (post: Post) => { setEditingId(post.id); setEditBody(post.body) }
  const cancelEdit = () => { setEditingId(null); setEditBody('') }
  const saveEdit = async (post: Post) => {
    const next = editBody.trim()
    if (!next && post.image_paths.length === 0) return
    if (next === post.body) { cancelEdit(); return }
    setSavingEdit(true)
    try {
      await onEdit(post, next)
      cancelEdit()
    } catch (e) {
      console.error(e)
      alert('編集の保存に失敗しました')
    } finally {
      setSavingEdit(false)
    }
  }
  const [body,           setBody]           = useState('')
  const [imageFiles,     setImageFiles]     = useState<File[]>([])
  const [imagePreviews,  setImagePreviews]  = useState<string[]>([])
  const [posting,        setPosting]        = useState(false)
  const [lightbox, setLightbox] = useState<{ urls: string[], index: number } | null>(null)
  const [expandedPostId, setExpandedPostId] = useState<string | null>(null)

  // 投稿は10件ずつ表示し、いちばん下まで来たら次の10件を出す（画像を一度に読み込まない）
  const [visibleCount, setVisibleCount] = useState(POSTS_PAGE)
  const moreRef = useRef<HTMLDivElement>(null)
  const hasMorePosts = visibleCount < posts.length
  useEffect(() => {
    const el = moreRef.current
    if (!el || !hasMorePosts) return
    const ob = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) setVisibleCount(c => c + POSTS_PAGE)
    }, { rootMargin: '400px 0px' })
    ob.observe(el)
    return () => ob.disconnect()
  }, [hasMorePosts, visibleCount])
  const fileRef = useRef<HTMLInputElement>(null)

  const addImages = (files: File[]) => {
    const slots = MAX_IMAGES - imageFiles.length
    const toAdd = files.slice(0, slots)
    if (toAdd.length === 0) return
    setImageFiles(prev => [...prev, ...toAdd])
    setImagePreviews(prev => [...prev, ...toAdd.map(f => URL.createObjectURL(f))])
  }

  // コピーした画像を貼り付け（Ctrl+V / ⌘+V）で追加する。
  // 投稿欄に入力中のとき、またはどの入力欄にもいないときに受け付ける（返信欄・編集欄は対象外）
  const composerRef = useRef<HTMLTextAreaElement>(null)
  const addImagesRef = useRef(addImages)
  useEffect(() => { addImagesRef.current = addImages })
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null
      const inOtherField = target && target !== composerRef.current
        && (target.closest('input, textarea, [contenteditable="true"]') !== null)
      if (inOtherField) return
      const files = Array.from(e.clipboardData?.items ?? [])
        .filter(it => it.kind === 'file' && it.type.startsWith('image/'))
        .map(it => it.getAsFile())
        .filter((f): f is File => f !== null)
      if (files.length === 0) return
      // 画像だけのときは貼り付けを横取りする（文字もあるときは、文字は普通に貼られる）
      if (!e.clipboardData?.types.includes('text/plain')) e.preventDefault()
      addImagesRef.current(files)
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }, [])

  const removeImage = (index: number) => {
    URL.revokeObjectURL(imagePreviews[index])
    setImageFiles(prev => prev.filter((_, i) => i !== index))
    setImagePreviews(prev => prev.filter((_, i) => i !== index))
  }

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    addImages(Array.from(e.target.files ?? []))
    if (fileRef.current) fileRef.current.value = ''
  }

  const handlePost = async () => {
    if (!body.trim() && imageFiles.length === 0) return
    setPosting(true)
    try {
      await onPost(body.trim(), imageFiles)
      setBody('')
      imagePreviews.forEach(u => URL.revokeObjectURL(u))
      setImageFiles([])
      setImagePreviews([])
    } finally {
      setPosting(false)
    }
  }

  const canPost = !posting && (body.trim().length > 0 || imageFiles.length > 0)

  const toggleReply = (postId: string) =>
    setExpandedPostId(prev => (prev === postId ? null : postId))

  return (
    <div className="space-y-4">

      {/* 投稿フォーム */}
      <div className="hand-card p-4 space-y-3">
        <textarea
          ref={composerRef}
          value={body}
          onChange={e => setBody(e.target.value.slice(0, MAX_BODY))}
          placeholder={`${userName} のつぶやき（${MAX_BODY}文字まで）`}
          rows={body.length > 80 || body.includes('\n') ? 8 : 3}
          className="w-full border border-soil-200 rounded-lg px-3 py-2 text-sm text-soil-700 bg-cream focus:outline-none focus:ring-2 focus:ring-leaf-400 resize-none"
        />

        {imagePreviews.length > 0 && (
          <div className="flex gap-2 flex-wrap">
            {imagePreviews.map((url, i) => (
              <div key={i} className="relative shrink-0">
                <img src={url} className="w-20 h-20 rounded-xl object-cover" alt="" />
                <button
                  onClick={() => removeImage(i)}
                  className="absolute -top-1.5 -right-1.5 bg-soil-600 text-white rounded-full w-5 h-5 flex items-center justify-center shadow"
                >
                  <X size={11} />
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="flex items-center justify-between">
          <div>
            {imageFiles.length < MAX_IMAGES ? (
              <button
                onClick={() => fileRef.current?.click()}
                className="flex items-center gap-1.5 text-soil-400 text-sm hover:text-leaf-500 transition-colors"
                title="コピーした画像は、貼り付け（Ctrl+V / ⌘+V）でも追加できます"
              >
                <ImageIcon size={18} />
                {imageFiles.length > 0
                  ? <span className="tabular-nums">{imageFiles.length}/{MAX_IMAGES}</span>
                  : <span>画像<span className="hidden lg:inline">（貼り付けもOK）</span></span>
                }
              </button>
            ) : (
              <span className="text-xs text-soil-300">画像は最大4枚です</span>
            )}
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={handleFileChange}
            />
          </div>

          <div className="flex items-center gap-3">
            <span className={`text-xs tabular-nums ${body.length > MAX_BODY - 50 ? 'text-terra-500 font-bold' : 'text-soil-300'}`}>
              {body.length}/{MAX_BODY}
            </span>
            <button
              onClick={handlePost}
              disabled={!canPost}
              className="hand-btn bg-grass font-black px-5 py-2 text-sm disabled:opacity-40"
            >
              投稿
            </button>
          </div>
        </div>
      </div>

      {/* タイムライン */}
      {posts.length === 0 ? (
        <div className="text-center py-14 text-soil-400">
          <Feather size={36} className="mx-auto mb-3 opacity-30" />
          <p className="text-sm">まだつぶやきはありません</p>
          <p className="text-xs mt-1 opacity-60">最初の一言を投稿してみよう</p>
        </div>
      ) : (
        <ul className="space-y-3">
          {posts.slice(0, visibleCount).map(post => {
            const isAuthor   = post.by_name === userName
            const postReplies = replies.filter(r => r.post_id === post.id)
            const isExpanded  = expandedPostId === post.id

            return (
              <li key={post.id} className="hand-card p-4">

                {/* ヘッダー */}
                <div className="flex items-start justify-between mb-2">
                  <div className="flex items-baseline gap-2">
                    <span className="font-bold text-soil-700 text-sm"><MemberName name={post.by_name} size={15} /></span>
                    <span className="text-xs text-soil-400">{timeLabel(post.created_at)}</span>
                    {post.edited_at && <span className="text-xs text-soil-300">（編集済み）</span>}
                  </div>
                  {isAuthor && editingId !== post.id && (
                    <div className="flex items-center gap-1 -mr-1 -mt-1">
                      <button
                        onClick={() => startEdit(post)}
                        aria-label="投稿を編集"
                        className="text-soil-200 hover:text-leaf-500 transition-colors p-1"
                      >
                        <Pencil size={14} />
                      </button>
                      <button
                        onClick={() => { if (confirm('この投稿を削除しますか？')) onDelete(post) }}
                        aria-label="投稿を削除"
                        className="text-soil-200 hover:text-terra-400 transition-colors p-1"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  )}
                </div>

                {/* 本文（編集中はテキスト欄） */}
                {editingId === post.id ? (
                  <div className="mb-3 space-y-2">
                    <textarea
                      value={editBody}
                      onChange={e => setEditBody(e.target.value.slice(0, MAX_BODY))}
                      rows={editBody.length > 80 || editBody.includes('\n') ? 8 : 3}
                      autoFocus
                      className="w-full border border-leaf-300 rounded-lg px-3 py-2 text-sm text-soil-700 bg-cream focus:outline-none focus:ring-2 focus:ring-leaf-400 resize-none"
                    />
                    <div className="flex items-center justify-end gap-2">
                      <span className="text-xs tabular-nums text-soil-300 mr-auto">{editBody.length}/{MAX_BODY}</span>
                      <button onClick={cancelEdit} disabled={savingEdit} className="text-sm text-soil-400 px-3 py-1.5">
                        キャンセル
                      </button>
                      <button
                        onClick={() => saveEdit(post)}
                        disabled={savingEdit || (!editBody.trim() && post.image_paths.length === 0)}
                        className="hand-btn bg-grass font-black px-4 py-1.5 text-sm disabled:opacity-40"
                      >
                        {savingEdit ? '保存中…' : '保存'}
                      </button>
                    </div>
                  </div>
                ) : post.body && (
                  <p className="text-soil-700 text-sm whitespace-pre-wrap leading-relaxed mb-3">
                    {post.body}
                  </p>
                )}

                {/* 画像グリッド */}
                <ImageGrid
                  paths={post.image_paths}
                  getImageUrl={getImageUrl}
                  onExpand={(urls, index) => setLightbox({ urls, index })}
                />

                {/* フッター: リアクション ＋ 返信ボタン */}
                <div className="flex items-center gap-3 pt-2 border-t border-soil-50">
                  <div className="flex-1 min-w-0">
                    <ReactionBar
                      postId={post.id}
                      reactions={reactions}
                      userName={userName}
                      onReact={emoji => onReact(post, emoji)}
                    />
                  </div>
                  <button
                    onClick={() => toggleReply(post.id)}
                    className={`flex items-center gap-1 shrink-0 transition-colors ${
                      isExpanded ? 'text-leaf-600' : 'text-soil-400 hover:text-leaf-500'
                    }`}
                  >
                    <MessageCircle size={16} />
                    {postReplies.length > 0 && (
                      <span className="text-xs tabular-nums font-medium">{postReplies.length}</span>
                    )}
                  </button>
                </div>

                {/* 返信パネル */}
                {isExpanded && (
                  <div className="mt-3 pt-3 border-t border-soil-100 space-y-3">

                    {/* 返信一覧 */}
                    {postReplies.length > 0 && (
                      <ul className="space-y-2">
                        {postReplies.map(reply => (
                          <li key={reply.id} className="flex gap-2 items-start">
                            <div className="flex-1 bg-soil-50 rounded-xl px-3 py-2">
                              <div className="flex items-baseline gap-1.5 mb-0.5">
                                <span className="font-bold text-soil-700 text-xs"><MemberName name={reply.by_name} size={13} /></span>
                                <span className="text-xs text-soil-400">{timeLabel(reply.created_at)}</span>
                              </div>
                              <p className="text-soil-700 text-sm whitespace-pre-wrap leading-relaxed">
                                {reply.body}
                              </p>
                            </div>
                            {reply.by_name === userName && (
                              <button
                                onClick={() => { if (confirm('この返信を削除しますか？')) onDeleteReply(reply) }}
                                className="text-soil-200 hover:text-terra-400 transition-colors mt-2 shrink-0"
                              >
                                <Trash2 size={12} />
                              </button>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}

                    {/* 返信入力フォーム */}
                    <ReplyForm onSubmit={body => onReply(post, body)} />
                  </div>
                )}

              </li>
            )
          })}
        </ul>
      )}

      {/* ここが画面に入ったら、次の10件を表示 */}
      {hasMorePosts && (
        <div ref={moreRef} className="py-6 text-center text-xs text-soil-500" role="status">
          続きを読み込み中…
        </div>
      )}

      {/* ライトボックス */}
      {lightbox && (
        <Lightbox
          urls={lightbox.urls}
          initialIndex={lightbox.index}
          onClose={() => setLightbox(null)}
        />
      )}

    </div>
  )
}
