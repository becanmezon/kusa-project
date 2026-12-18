// ─── あとから読み込む画面（コード分割）の読み込み失敗への備え ─────────────
// アプリを更新すると、分割したファイルの名前（ハッシュ）が変わる。
// 端末に古い版が残っていると、もう無い古いファイルを読みに行って失敗する
// （Safari: "Importing a module script failed."、Chrome: "Failed to fetch dynamically imported module"）。
// そのときは Service Worker とキャッシュを捨てて、1回だけ自動で読み込み直す。
import { lazy, type ComponentType } from 'react'

const RELOAD_KEY = 'kusa_chunk_reload_at'

/** 古いアプリを丸ごと捨てて読み込み直す */
export async function hardReload(): Promise<void> {
  try {
    const regs = (await navigator.serviceWorker?.getRegistrations?.()) ?? []
    await Promise.all(regs.map(r => r.unregister()))
  } catch { /* 消せなくても再読み込みはする */ }
  try {
    const keys = await caches.keys()
    await Promise.all(keys.map(k => caches.delete(k)))
  } catch { /* noop */ }
  location.reload()
}

/** lazy() の代わり。読み込みに失敗したら、30秒に1回までキャッシュを捨てて読み込み直す */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function lazyWithReload<T extends ComponentType<any>>(load: () => Promise<{ default: T }>) {
  return lazy(() =>
    load().catch((err: unknown) => {
      let last = 0
      try { last = Number(sessionStorage.getItem(RELOAD_KEY)) || 0 } catch { /* noop */ }
      if (Date.now() - last > 30_000) {
        try { sessionStorage.setItem(RELOAD_KEY, String(Date.now())) } catch { /* noop */ }
        void hardReload()
        // 読み込み直すまでの間は何も出さない（エラー画面を一瞬出さないため）
        return new Promise<{ default: T }>(() => {})
      }
      throw err
    }),
  )
}
