// W のリアクション。保存される値は従来どおりの文字列キーで、表示は手描きアイコン（Illust.tsx）
export const REACTION_LABELS: Record<string, string> = {
  '❤️': 'すき',
  '👍': 'いいね',
  '🌱': 'すくすく',
  '🎉': 'おめでとう',
  '🫡': 'りょうかい',
  '😭': 'かなしい',
  '🦀': 'カニ',
}

/** リアクション候補（この順で並ぶ） */
export const REACTION_KEYS = Object.keys(REACTION_LABELS)

/**
 * 肩書きスタンプ：肩書きを持っている人だけが押せるリアクション（表示は全員に見える）。
 * stamp:100 = 水やり100%の人、stamp:w1〜w3 = W投稿賞のその順位の人、stamp:c1〜c3 = 野菜キャッチのその順位の人。
 */
export const STAMP_LABELS: Record<string, string> = {
  'stamp:100': '100%スタンプ',
  'stamp:w1': 'W1スタンプ',
  'stamp:w2': 'W2スタンプ',
  'stamp:w3': 'W3スタンプ',
  'stamp:c1': '金の王冠スタンプ',
  'stamp:c2': '銀の王冠スタンプ',
  'stamp:c3': '銅の王冠スタンプ',
}
export const STAMP_KEYS = Object.keys(STAMP_LABELS)

/** 表示する順番（ふつうのリアクションのあとに肩書きスタンプ） */
export const ALL_REACTION_KEYS = [...REACTION_KEYS, ...STAMP_KEYS]

export function isStamp(key: string): boolean {
  return key in STAMP_LABELS
}

export function reactionLabel(key: string): string {
  return REACTION_LABELS[key] ?? STAMP_LABELS[key] ?? key
}
