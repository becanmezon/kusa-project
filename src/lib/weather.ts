// ─── 天気（Open-Meteo） ──────────────────────────────────────
// 無料・APIキー不要の Open-Meteo から、別館（同志社大学 京田辺キャンパス）の天気を取る。
// 過去の降水量はモデルによる推定値なので「目安」として扱う。
// https://open-meteo.com/en/docs
import { useEffect, useState } from 'react'

/** 同志社大学 京田辺キャンパス（〒610-0321） */
export const WEATHER_LOCATION = { name: '京田辺キャンパス', latitude: 34.806, longitude: 135.768 }

/** 過去何日分の降水量を取るか（Open-Meteo の上限は 92） */
const PAST_DAYS = 92
/** 何日先まで取るか（履歴の「1週間先」まで出せるように） */
const FORECAST_DAYS = 8
/** これ以上なら「雨の日」として「雨だった」ボタンを目立たせる */
export const RAIN_PROBABILITY_THRESHOLD = 60
export const RAIN_MM_THRESHOLD = 3

const CACHE_KEY = 'kusa_weather_v1'
const CACHE_MS = 30 * 60 * 1000

export interface WeatherDay {
  date: string            // "YYYY-MM-DD"
  code: number            // WMO の天気コード
  precip: number          // 降水量（mm）
  prob: number | null     // 降水確率の最大（%）
  tmax: number | null     // 最高気温（℃）
}

export interface Weather {
  days: Record<string, WeatherDay>
  /** 1時間ごとの降水量（"YYYY-MM-DDTHH:00" → mm） */
  hourly: Record<string, number>
  fetchedAt: number
}

export type WeatherKind = 'sun' | 'cloud' | 'fog' | 'rain' | 'snow' | 'storm'

/** WMO の天気コード → 日本語と種類 */
export function describeCode(code: number): { label: string; kind: WeatherKind } {
  if (code === 0) return { label: '晴れ', kind: 'sun' }
  if (code <= 2) return { label: '晴れ時々くもり', kind: 'sun' }
  if (code === 3) return { label: 'くもり', kind: 'cloud' }
  if (code === 45 || code === 48) return { label: '霧', kind: 'fog' }
  if (code >= 51 && code <= 57) return { label: '霧雨', kind: 'rain' }
  if (code >= 61 && code <= 67) return { label: '雨', kind: 'rain' }
  if (code >= 71 && code <= 77) return { label: '雪', kind: 'snow' }
  if (code >= 80 && code <= 82) return { label: 'にわか雨', kind: 'rain' }
  if (code === 85 || code === 86) return { label: 'にわか雪', kind: 'snow' }
  if (code >= 95) return { label: '雷雨', kind: 'storm' }
  return { label: '—', kind: 'cloud' }
}

function readCache(): Weather | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY)
    if (!raw) return null
    const w = JSON.parse(raw) as Weather
    return Date.now() - w.fetchedAt < CACHE_MS ? w : null
  } catch { return null }
}

export async function fetchWeather(): Promise<Weather> {
  const cached = readCache()
  if (cached) return cached
  const qs = new URLSearchParams({
    latitude: String(WEATHER_LOCATION.latitude),
    longitude: String(WEATHER_LOCATION.longitude),
    daily: 'weather_code,precipitation_sum,precipitation_probability_max,temperature_2m_max',
    hourly: 'precipitation',
    timezone: 'Asia/Tokyo',
    past_days: String(PAST_DAYS),
    forecast_days: String(FORECAST_DAYS),
  })
  const res = await fetch(`https://api.open-meteo.com/v1/forecast?${qs}`)
  if (!res.ok) throw new Error(`weather ${res.status}`)
  const d = await res.json() as {
    daily: { time: string[]; weather_code: (number | null)[]; precipitation_sum: (number | null)[]; precipitation_probability_max: (number | null)[]; temperature_2m_max: (number | null)[] }
    hourly: { time: string[]; precipitation: (number | null)[] }
  }
  const days: Record<string, WeatherDay> = {}
  d.daily.time.forEach((date, i) => {
    days[date] = {
      date,
      code: d.daily.weather_code[i] ?? -1,
      precip: d.daily.precipitation_sum[i] ?? 0,
      prob: d.daily.precipitation_probability_max[i],
      tmax: d.daily.temperature_2m_max[i],
    }
  })
  const hourly: Record<string, number> = {}
  d.hourly.time.forEach((t, i) => { hourly[t] = d.hourly.precipitation[i] ?? 0 })
  const w: Weather = { days, hourly, fetchedAt: Date.now() }
  try { localStorage.setItem(CACHE_KEY, JSON.stringify(w)) } catch { /* 容量不足などは無視 */ }
  return w
}

/** 天気を読み込むフック。読めなければ null のまま（画面は天気なしで動く） */
export function useWeather(): Weather | null {
  const [weather, setWeather] = useState<Weather | null>(() => readCache())
  useEffect(() => {
    let cancelled = false
    fetchWeather().then(w => { if (!cancelled) setWeather(w) }).catch(e => console.warn('[weather]', e))
    return () => { cancelled = true }
  }, [])
  return weather
}

function addDays(dateStr: string, n: number): string {
  const [y, m, d] = dateStr.split('-').map(Number)
  const dt = new Date(y, m - 1, d + n)
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`
}

/** 前日18時から、今日の「今の時刻」までの降水量（mm） */
export function rainSinceLastNight(w: Weather, todayStr: string, nowHour = new Date().getHours()): number {
  let sum = 0
  const yesterday = addDays(todayStr, -1)
  for (let h = 18; h <= 23; h++) sum += w.hourly[`${yesterday}T${String(h).padStart(2, '0')}:00`] ?? 0
  for (let h = 0; h <= nowHour; h++) sum += w.hourly[`${todayStr}T${String(h).padStart(2, '0')}:00`] ?? 0
  return Math.round(sum * 10) / 10
}

/** きのうまで何日続けて雨（1mm以上）が降っていないか */
export function dryStreak(w: Weather, todayStr: string): number {
  let n = 0
  for (let i = 1; i <= 30; i++) {
    const day = w.days[addDays(todayStr, -i)]
    if (!day || day.precip >= 1) break
    n++
  }
  return n
}

export interface TodayWeather {
  day: WeatherDay
  label: string
  kind: WeatherKind
  sinceLastNight: number
  dryDays: number
  /** 雨の日として「雨だった」を目立たせるか */
  rainy: boolean
}

export function todayWeather(w: Weather | null, todayStr: string): TodayWeather | null {
  const day = w?.days[todayStr]
  if (!w || !day) return null
  const { label, kind } = describeCode(day.code)
  const sinceLastNight = rainSinceLastNight(w, todayStr)
  return {
    day, label, kind, sinceLastNight,
    dryDays: dryStreak(w, todayStr),
    rainy: (day.prob ?? 0) >= RAIN_PROBABILITY_THRESHOLD || sinceLastNight >= RAIN_MM_THRESHOLD,
  }
}
