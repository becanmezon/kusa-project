export interface Watering {
  id: string
  date: string                      // "YYYY-MM-DD"
  slot: 'morning' | 'evening'       // 朝 or 夜
  status: 'watered' | 'rain'        // 水やり済み or 雨でやらなかった
  by_name: string
  note: string | null
  created_at: string
}

export interface Shift {
  id: string
  date: string                    // "YYYY-MM-DD"
  morning_names: string[]         // 朝担当
  evening_names: string[]         // 夜担当
  created_at: string
  /** 「私がやります」で入った人（volunteers テーブルから画面側で足す。morning_names / evening_names にも含まれる） */
  morning_volunteer?: string | null
  evening_volunteer?: string | null
}

/** 「私がやります」（担当なしの日に代わりに入る人）。shifts とは別の表なのでシフト取り込みで消えない */
export interface Volunteer {
  date: string                    // "YYYY-MM-DD"
  slot: 'morning' | 'evening'
  name: string
  created_at: string
}

export interface Vegetable {
  id: string
  name: string
  by_name: string
  note: string | null
  image_path: string
  day: string                     // "YYYY-MM-DD"
  created_at: string
}

export interface Post {
  id: string
  body: string
  image_paths: string[]
  by_name: string
  created_at: string
  edited_at?: string | null
}

export interface Like {
  id: string
  post_id: string
  by_name: string
  created_at: string
}

export interface Reaction {
  id: string
  post_id: string
  emoji: string
  by_name: string
  created_at: string
}

export interface Reply {
  id: string
  post_id: string
  body: string
  by_name: string
  created_at: string
}
