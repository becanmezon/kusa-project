import { Cloud, Snowflake } from 'lucide-react'
import { SunIcon, RainCloudIcon } from './illust/Illust'
import type { TodayWeather } from '../lib/weather'

/** 今日の水やりカードの上に出す、今日の天気の帯 */
export function WeatherStrip({ w }: { w: TodayWeather }) {
  const wet = w.kind === 'rain' || w.kind === 'storm' || w.rainy
  const icon = w.kind === 'sun' ? <SunIcon size={30} />
    : w.kind === 'snow' ? <Snowflake size={28} />
    : w.kind === 'rain' || w.kind === 'storm' ? <RainCloudIcon size={32} />
    : <Cloud size={28} />

  const sub = w.sinceLastNight >= 0.5
    ? `昨夜から ${w.sinceLastNight}mm 降りました`
    : w.rainy
      ? 'このあと雨の予報です'
      : w.dryDays >= 3
        ? `${w.dryDays}日間 雨が降っていません。土が乾きやすいかも`
        : null

  return (
    <section
      className={`soft-card flex items-center gap-3 px-4 py-3 lg:px-6 lg:py-4 short:py-2 ${wet ? 'bg-[#DCEEFA]' : w.kind === 'sun' ? 'bg-[#FFF4D6]' : ''}`}
      aria-label="今日の天気"
    >
      <span className="shrink-0">{icon}</span>
      <div className="min-w-0 flex-1">
        <p className="font-black text-base lg:text-xl leading-snug">
          {w.label}
          <span className="font-bold text-ink/70 text-sm lg:text-base ml-3 tabular-nums">
            降水確率 {w.day.prob ?? '—'}%
            {w.day.tmax !== null && <span className="ml-3">最高 {Math.round(w.day.tmax)}℃</span>}
          </span>
        </p>
        {sub && <p className="text-sm lg:text-base text-ink/70 leading-snug">{sub}</p>}
      </div>
    </section>
  )
}
