import { useEffect, useState } from 'react'
import { isRouteErrorResponse, useRouteError } from 'react-router-dom'
import { LogoSprout } from '../components/illust/Illust'
import { hardReload } from '../lib/lazyLoad'

const RETRY_KEY = 'kusa_route_retry'


/**
 * ページが見つからない／エラーになったとき用の画面。
 * 古いバージョンのアプリがキャッシュに残っていて新しいページを知らないことが多いので、
 * 1回だけ最新版を取り直して自動で再読み込みする。
 */
export function RouteError() {
  const error = useRouteError()
  const is404 = isRouteErrorResponse(error) && error.status === 404
  // まだこのページで再読み込みを試していなければ、最新版を取り直す
  const [retrying] = useState(() => {
    try { return sessionStorage.getItem(RETRY_KEY) !== location.pathname } catch { return false }
  })

  useEffect(() => {
    if (!retrying) return
    try { sessionStorage.setItem(RETRY_KEY, location.pathname) } catch { /* noop */ }
    // 古い版が残っていることが多いので、キャッシュごと捨てて読み込み直す
    void hardReload()
  }, [retrying])

  return (
    <div className="min-h-screen bg-cream flex flex-col items-center justify-center gap-4 p-6 text-center">
      <LogoSprout size={80} />
      {retrying ? (
        <p className="text-soil-600">最新版を読み込んでいます…</p>
      ) : (
        <>
          <p className="text-soil-700 font-bold text-lg">
            {is404 ? 'ページが見つかりませんでした' : 'エラーが発生しました'}
          </p>
          <p className="text-soil-500 text-sm">下のボタンで最新版を読み込み直すと直ることが多いです</p>
          <button onClick={() => void hardReload()} className="hand-btn bg-grass font-black px-6 py-3">最新版を読み込み直す</button>
          <a href="/" className="text-sm font-bold text-soil-600 underline underline-offset-2">草プロジェクトに戻る</a>
        </>
      )}
    </div>
  )
}
