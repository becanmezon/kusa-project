# 🌱 草プロジェクト 水やり管理アプリ

別館のバイト仲間で野菜を育てる「草プロジェクト」の水やり管理Webアプリ。
誰がいつ水やりしたか、今日・明日の担当は誰かをスマホやPCから確認・記録できます。

- 本番URL: https://kusa-project-6rdu.vercel.app
- GitHub: https://github.com/becanmezon/kusa-project
- 水やり記録の始まり: 2026-06-23

> **引き継いだ人へ**：まず「[引き継ぎチェックリスト](#引き継ぎチェックリスト)」と「[年度・メンバーが変わったときに直す場所](#年度メンバーが変わったときに直す場所)」を読んでください。

---

## 目次
1. [全体の仕組み](#全体の仕組み)
2. [画面とURL](#画面とurl)
3. [隠しコマンド](#隠しコマンド)
4. [水やりのルール（朝／夜）](#水やりのルール朝夜)
5. [シフトの自動取り込み（Apps Script）](#シフトの自動取り込みapps-script)
6. [メンバー管理](#メンバー管理) / [私がやります](#私がやります担当なしの日の代わり) / [名前の横のマーク](#名前の横のマーク) / [天気](#天気)
7. [データベース（Supabase）](#データベースsupabase)
8. [フォルダ構成](#フォルダ構成)
9. [開発の始め方](#開発の始め方)
10. [デプロイ](#デプロイ)
11. [日付を指定して確認する](#日付を指定して確認する)
12. [使っていない機能・残骸](#使っていない機能残骸)
13. [年度・メンバーが変わったときに直す場所](#年度メンバーが変わったときに直す場所)
14. [引き継ぎチェックリスト](#引き継ぎチェックリスト)

---

## 全体の仕組み

```
 別館シフト表(スプシ)
        │ コピー
        ▼
「草プロ転送用シフト」(スプシ)
        │ Apps Script: gas/shift-sync.gs（1時間ごと＋アプリの「更新」ボタン）
        ▼
 ┌──────────── Supabase ────────────┐
 │ PostgreSQL（記録・シフト・投稿など）│
 │ Storage（投稿の写真 veg-photos）   │
 │ Realtime（誰かの記録を全員に反映） │
 └────────────────────────────────┘
        ▲ 読み書き（anonキー）
        │
 Webアプリ（React + Vite, PWA）── Vercel で公開
```

| 役割 | 使っているもの |
|------|----------------|
| 画面 | React 19 + Vite + TypeScript、Tailwind CSS v4、lucide-react |
| データ | Supabase（PostgreSQL / Storage / Realtime） |
| 公開 | Vercel（GitHub の main に push すると自動デプロイ） |
| シフト連携 | Google Apps Script（`gas/shift-sync.gs`） |
| スマホアプリ化 | vite-plugin-pwa（Workbox）。ホーム画面に追加できる・オフラインでも開ける |
| ログイン | なし。最初に名前を選び、端末の localStorage（`kusa_user_name`）に保存するだけ |
| 管理画面の保護 | 環境変数の合言葉（`VITE_ADMIN_PASSWORD`）による簡易ログイン |

### 速さ・オフラインの工夫
- **最初の表示を軽くする**：「今日」の表示と水やり記録は `src/lib/rest.ts`（fetch で Supabase REST API を直接呼ぶ）を使い、重い supabase-js はリアルタイム更新・画像アップロード・Wの操作などで必要になってから読み込む（`src/lib/supabase.ts` の `getSupabase()`）。他の画面も開いたときに読み込む（`src/App.tsx` の `lazy`）。
- **オフライン記録**：電波がないときの「水やりした／雨だった／取り消し」は IndexedDB の送信待ちリストにためて、つながったら送る（`src/lib/outbox.ts`、Service Worker の Background Sync）。同じ日・枠の操作は最後の1つだけ送る。
- **キャッシュ**（`src/sw.ts`）：データは Network First（4秒で諦めて前回の結果を表示）、写真は Cache First、アプリ本体はプリキャッシュ。
- **古いキャッシュ対策**：存在しないページに来たら1回だけ最新版を取り直して再読み込み（`src/pages/RouteError.tsx`）。

---

## 画面とURL

| URL | 画面 | 説明 |
|-----|------|------|
| `/` | メイン画面 | 3つのタブ。PCでは「今日」と「履歴」を2列表示 |
| `/?tab=w` | W（ささやき） | 写真付きの投稿・リアクション・返信。本人は編集可（1000文字まで、画像は貼り付けも可） |
| `/` | 今日 | 今日の天気、今日の水やりの記録（水やりした／雨だった／取り消し）、明日の担当、Wの最新投稿（PC）。雨の日は「雨だった」ボタンが先に・目立って出る |
| `/?tab=history` | 履歴 | 1週間先の担当予定〜過去の記録（2026-06-23 まで遡れる）。右端に今日とこれからの日の降水確率。担当なしの日に「私がやります」ボタン。「月のまとめ」への入口あり |
| `/me` | 自分のまとめ | 自分の水やり（回数・順位・曜日・時刻・一緒に記録した人・月ごと）、担当の日（記録あり率・記録なしの日）、W（投稿・写真・文字数・リアクション）、野菜キャッチ（回数・自己ベスト・平均）、アプリを開いた回数、いま持っているバッジ。履歴タブの「自分のまとめを見る」から |
| `/summary` | 月のまとめ | 達成率・Wの人気投稿・野菜キャッチの記録。`/summary?month=2026-11` で月指定（指定なしは先月） |
| `/story` | 2026 ふりかえり | スクロール演出の年末ふりかえり。12/9以降、各自に1回だけ自動で表示（`story_views` に記録） |
| `/catch` | 野菜キャッチ | PC向けゲーム。今日記録した本人に入口が出る（PCのみ）。ランキングは `catch_scores` |
| `/march` | めばえ大行進 | 試作ゲーム（入口なし、URL直打ち） |
| `/display` | 展示モード | 別館に常設のiPhone用。15時より前は朝、以降は夜を表示（今は朝のみなので常に朝）。30秒ごとに更新 |
| `/admin` | 管理画面 | 合言葉が必要。「シフト」タブ：手動登録・編集（普段はスプシ連携で自動反映されるので補正用。スプシにある日は次の取り込みで上書きされる）。「メンバー」タブ：メンバーの追加・削除・並び替え、「草プロ」「運営」の切り替え |
| `/classic` | 旧デザイン | 2026-11-17 までの見た目（`src/classic/`） |

---

## 隠しコマンド

メイン画面のタブを **2秒以内に5回連続** タップすると移動します（`src/pages/MemberPage.tsx`）。

| タブ | 行き先 |
|------|--------|
| 履歴 | `/display`（展示モード） |
| W | `/story`（ふりかえり） |
| 今日 | 新デザイン ⇄ 旧デザイン（`/classic`）の切り替え |

---

## 水やりのルール（朝／夜）

「その日が朝だけか、朝＋夜の2枠か」は **`src/lib/wateringRule.ts` の1か所だけ** で決めています。

| 期間 | 担当枠 |
|------|--------|
| 〜2026-06-30 | 朝のみ |
| 2026-07-01 〜 09-30 | 朝・夜 |
| 2026-10-01 〜 10-16 | 朝のみ |
| 2026-10-17 〜 11-16 | 朝・夜 |
| **2026-11-17 以降** | **朝のみ（期限なし）** |

ルールを変えるときは `DUAL_SLOT_START_DATE` / `DUAL_SLOT_END_DATE` と `isDualSlotDate()` を直せば、今日・明日・履歴・展示モード・月のまとめ・ふりかえりすべてに反映されます。過去の日は当時のルールで表示されます。

---

## シフトの自動取り込み（Apps Script）

`gas/shift-sync.gs` を Google Apps Script に貼って動かしています（リポジトリのファイルは控え。**実際に動いているのは Apps Script 側**なので、直したら両方を更新すること）。
実行アカウントは現管理者の個人 Google アカウントです（アドレスは本人に確認。このリポジトリは公開なので書いていません）。

### 「草プロ転送用シフト」スプレッドシートの形

https://docs.google.com/spreadsheets/d/1_-RvDGJxyyIflvK3ZasgGC6dO0sm2sRbIGAsAnOHCfE/edit

| シート | 中身 |
|--------|------|
| 元データ | `E2` に**その月の別館シフト表のURL**を貼ると、その下に自動で別館シフト表と同じカレンダー形式（週ごとに日付の行＋①②③の3行、各コマ2人）で1か月分が入る |
| シフト | 元データを横1列に並べ直したもの。**Apps Script が読むのはこのシート**。1行目＝日付（`12/01` 形式、年なし）、2〜4行目＝①②③、各日付の右2列＝担当者2人（H列から） |
| メンション | 使っていない（無視してよい） |

コマの時間（別館の時間割）：①08:30〜12:45、②12:45〜17:00、③17:00〜21:30

**月が変わったらやること**：元データの `E2` に新しい月の別館シフト表のURLを貼る → シフトシートに反映されたら、1時間以内（またはアプリの「更新」ボタン）でアプリに出る。

> 年はシートにないので、Apps Script が実行日から推定します（12月に1月分を読むと翌年扱い）。前の月の日付が残っていても、同じ日付は上書きされるだけです。

- 読み込み元：スプレッドシート「草プロ転送用シフト」の「シフト」シート（ID はファイル冒頭の `SOURCE_SPREADSHEET_ID`）
- 読み方：1行目に日付、2〜4行目が ①②③ コマ、日付の右2列が担当者
  - **①コマ＝朝担当**、**②コマ＝夜担当**（2026-10-23 までは③コマが夜）
- 書き込み先：Supabase の `shifts`（`morning_names` / `evening_names`）
- 草プロのメンバーではない人は担当から除外：管理画面の「メンバー」で「草プロ」をオフにした人（`members` テーブルの `is_member = false`）。読めないときは `FALLBACK_NON_MEMBERS`
- 表記ゆれの統一：`NAME_FIX`（柿崎 → 柿﨑）
- 実行タイミング：
  - 1時間ごと（`setupTrigger()` を1回実行して登録）
  - アプリの「更新」ボタン → ウェブアプリとして公開した `doGet()` を呼ぶ（URL は `src/lib/shiftSync.ts` に既定値、`VITE_SHIFT_SYNC_URL` で上書き可）
- 初回設定：スクリプトプロパティに `SUPABASE_URL` と `SUPABASE_ANON_KEY` を登録

---

## メンバー管理

管理画面（`/admin` →「メンバー」）で編集し、Supabase の `members` テーブルに保存します。コードを直す必要はありません。

| 項目 | 使われるところ |
|------|----------------|
| 名前 | 最初の名前選び、管理画面のシフト入力 |
| 草プロ（オフにした人） | シフト取り込みで担当から外す（シフト表に入っていても水やり担当にしない）。名前選びには残る |
| 運営 | ふりかえり（`/story`）の「いちばん水やりした人」から外す |

- 「草プロ」を切り替えたあと、すでに取り込み済みの日に反映されるのは**次のシフト取り込み**（1時間ごと、またはアプリの「更新」ボタン）のときです。
- `members` テーブルが無い・空のときは、`src/lib/members.ts`（アプリ）と `gas/shift-sync.gs` の `FALLBACK_NON_MEMBERS`（取り込み）にある 2026-12-13 時点の一覧を予備として使います。

---

## 私がやります（担当なしの日の代わり）

履歴タブの**これからの日で「担当なし」の行**に「私がやります」ボタンが出ます。押した人はその日の担当として「〇〇（代わり）」と表示され、押した本人だけ取り消せます。

- 保存先は `volunteers` テーブル（日付×枠で1人）。シフト取り込みが上書きするのは `shifts` だけなので、**取り込みで消えません**。
- 画面では `src/lib/db.ts` の `fetchShiftsWithVolunteers()` でシフトと合わせて表示します（今日のカード・あしたの担当・履歴・展示モード）。月のまとめ・ふりかえりの集計は `shifts` だけを見ます。
- あとからシフト表にその日の担当が入った場合は「シフトの人・〇〇（代わり）」と両方表示されます。

---

## 名前の横のマーク

W タブの投稿と返信の名前の後ろに自動でつきます（ほかの画面には出さない）（`src/components/PerfectBadge.tsx`、集計は `src/lib/perfect.ts`）。

| マーク | 条件 |
|--------|------|
| 金の丸「100」（水やり100%） | 直近3か月（きのうまで）で担当が5回以上あり、担当だった日・枠（「私がやります」込み）に必ず誰かの記録がある草プロメンバー。古い忘れは3か月たてば消えるので取り返せる。期間と回数は `src/lib/perfect.ts` の `PERFECT_MONTHS` / `PERFECT_MIN_DUTIES` |
| 緑の吹き出し「W1〜W3」（W投稿賞） | W の投稿数の上位3位まで。運営（メンバー管理で「運営」）は除く。同じ数は同じ順位（6・6・5 なら W1・W1・W3）。1位が濃い緑、2・3位はだんだん淡く |
| 王冠（金・銀・銅）（野菜キャッチ） | 野菜キャッチの自己ベストの上位3人。運営は除く。同点は先に出した人が上（ゲーム内ランキングと同じ） |

どちらもアプリを開いたときに計算し直すので、記録や投稿が増えると自動で変わります。

**肩書きスタンプ**：W のリアクションで、肩書きを持っている人のリアクション一覧にだけ「肩書きスタンプ」が出ます（100%スタンプ＝水やり100%の人、W1〜W3スタンプ＝その順位の人、金・銀・銅の王冠スタンプ＝野菜キャッチのその順位の人）。押されたスタンプは全員に見えます。保存は `reactions.emoji` に `stamp:100` / `stamp:w1` / `stamp:c1` などのキーで入ります（`src/components/illust/reactionMeta.ts`）。肩書きがなくなっても押したスタンプは残り、自分のものは取り消せます。

---

## 天気

[Open-Meteo](https://open-meteo.com/)（無料・APIキー不要）から、同志社大学 京田辺キャンパス（緯度 34.806・経度 135.768）の天気を取っています（`src/lib/weather.ts`）。

- 今日のカードの上：天気・降水確率・最高気温と、「昨夜（前日18時）から何mm降ったか」「何日雨が降っていないか」。
- **降水確率 60% 以上**、または **昨夜から 3mm 以上** の日は「雨だった」ボタンを左に出して目立たせます（自動で記録はしない）。しきい値は `RAIN_PROBABILITY_THRESHOLD` / `RAIN_MM_THRESHOLD`。
- 履歴の右端：今日とこれからの日の降水確率（過去の日は出さない）。
- 端末に30分キャッシュします。天気が取れないときは天気の表示が消えるだけで、ほかは普通に動きます。

---

## データベース（Supabase）

すべて RLS 有効・anon キーで読み書きできる前提です（ログインなし）。
下の SQL は 2026-12 時点の実際の列をもとに書いた **参考** です。作り直すときは Supabase の Table Editor で実物を確認してください。

```sql
-- 水やり記録（日付×枠で1件）
create table waterings (
  id uuid primary key default gen_random_uuid(),
  date date not null,
  slot text not null default 'morning',      -- 'morning' | 'evening'
  status text not null default 'watered',    -- 'watered' | 'rain'
  by_name text not null,                     -- 2人なら「中田・礼」のように・区切り
  note text,
  created_at timestamptz default now(),
  unique (date, slot)
);

-- シフト（スプシから自動反映。日付で1件）
create table shifts (
  id uuid primary key default gen_random_uuid(),
  date date unique not null,
  morning_names text[] not null default '{}',
  evening_names text[] not null default '{}',
  names text[],                              -- 昔の列（今は使っていない）
  created_at timestamptz default now()
);

-- W の投稿
create table posts (
  id uuid primary key default gen_random_uuid(),
  body text not null,
  image_paths text[] not null default '{}',  -- veg-photos 内のパス
  by_name text not null,
  edited_at timestamptz,                     -- 編集したら入る
  created_at timestamptz default now()
);

-- W のリアクション（emoji には絵文字キーが入る。表示は src/components/illust/reactionMeta.ts）
create table reactions (
  id uuid primary key default gen_random_uuid(),
  post_id uuid references posts(id) on delete cascade,
  emoji text not null,
  by_name text not null,
  created_at timestamptz default now()
);

-- W の返信
create table replies (
  id uuid primary key default gen_random_uuid(),
  post_id uuid references posts(id) on delete cascade,
  body text not null,
  by_name text not null,
  created_at timestamptz default now()
);

-- 野菜キャッチのスコア（1プレイ1行）
create table catch_scores (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  score integer not null,
  created_at timestamptz default now()
);

-- ふりかえりを見た人（1人1行）
create table story_views (
  name text primary key,
  seen_at timestamptz default now()
);
```

`members`（メンバー）と `volunteers`（私がやります）は `supabase/2026-12-13_members_volunteers.sql`、`visits`（アプリを開いた記録：名前・日時。同じ端末・同じ名前なら30分に1回まで。2026-12-19 から）は `supabase/2026-12-19_visits.sql` にあります（RLS・Realtime・初期メンバー27人の登録込み。SQL Editor でそのまま実行できる）。

- Storage：バケット `veg-photos`（public）。投稿の写真は `posts/{年}/…jpg`。アップロード前に長辺900px・JPEG品質0.8に圧縮。
- Realtime：`waterings` / `shifts` / `volunteers` / `posts` / `reactions` / `replies` を Database → Replication の `supabase_realtime` に追加しておく。
- 使っていないテーブル：`push_subscriptions`（削除したプッシュ通知用・0件）、`vegetables`（旧ギャラリー・0件。月のまとめが読むだけ）、`likes`（旧いいね）。消してもよいが、`vegetables` を消すなら `src/lib/db.ts` の `fetchVegetables` と月のまとめの集計も直すこと。

---

## フォルダ構成

```
gas/
  shift-sync.gs     シフト自動取り込み（Apps Script に貼って動かす）
public/             アイコンなど
src/
  App.tsx           ルーティング
  sw.ts             Service Worker（キャッシュ・オフライン送信）
  index.css         Tailwind の色（leaf / soil など）と共通スタイル
  pages/
    MemberPage.tsx  メイン画面（タブ・データ取得・リアルタイム・隠しコマンド）
    SummaryPage / StoryPage / CatchPage / MarchPage / DisplayPage / AdminPage / RouteError
  components/
    TodayWatering   今日のカード
    WateringHistory 履歴
    PostTimeline    W
    LatestPosts     Wの最新投稿（PCの今日画面）
    WeeklyShiftEditor 管理画面のシフト編集
    NameModal       名前の選択
    illust/         手描き風イラスト（SVG・アニメーション）
  classic/          旧デザイン一式（/classic）
  lib/
    wateringRule.ts 朝／夜のルール（唯一の判定場所）
    db.ts           データベース操作のまとめ
    rest.ts         軽い REST 呼び出し
    supabase.ts     supabase-js の遅延読み込み
    outbox.ts       オフライン送信待ちリスト
    shiftSync.ts    「更新」ボタンのシフト取り込み
    monthlySummary.ts 月のまとめの集計
    catchGame.ts / marchGame.ts ゲーム本体
    members.ts      メンバー一覧の読み書き（members テーブル、予備の一覧つき）
    weather.ts      天気（Open-Meteo）
    shiftNames.ts   シフトの人と「私がやります」の人を分ける
    perfect.ts      水やり100%・W投稿賞・野菜キャッチ王冠の集計
    mySummary.ts    自分のまとめの集計
    visits.ts       アプリを開いた回数の記録
    lazyLoad.ts     分割した画面の読み込み（失敗したら古いキャッシュを捨てて読み直す）
    utils.ts        日付（?testdate 対応）・画像圧縮
```

---

## 開発の始め方

必要なもの：Node.js 18 以上、Supabase / Vercel / GitHub へのアクセス権。

```bash
git clone https://github.com/becanmezon/kusa-project.git
cd kusa-project
npm install
cp .env.example .env   # 値を埋める（下の表）
npm run dev            # http://localhost:5173
```

| 変数名 | 説明 | 必須 |
|--------|------|------|
| `VITE_SUPABASE_URL` | Supabase の Project URL（Settings → API） | ✅ |
| `VITE_SUPABASE_ANON_KEY` | Supabase の anon public キー | ✅ |
| `VITE_ADMIN_PASSWORD` | `/admin` の合言葉 | ✅ |
| `VITE_SHIFT_SYNC_URL` | シフト取り込み Apps Script の URL（未設定ならコード内の既定値） | 任意 |

> ⚠️ `.env` は Git にコミットしない（`.gitignore` 済み）。
> ⚠️ `VITE_` で始まる値はブラウザに配られる JS に入るため、誰でも見ようと思えば見られます（合言葉も含む）。本当の秘密は入れないこと。

その他のコマンド：`npm run build`（型チェック＋ビルド）、`npm run lint`、`npm run preview`。

---

## デプロイ

- GitHub の `main` に push すると Vercel が自動でビルド・公開します。
- 環境変数は Vercel の Project → Settings → Environment Variables に、上の表と同じものを設定。変えたら再デプロイが必要。
- `vercel.json`：SPA のため全パスを `index.html` へリライト。サーバー処理（`api/`）や定時実行（Cron）はない。

---

## 日付を指定して確認する

URL に `?testdate=YYYY-MM-DD` を付けると、その日を「今日」として表示します（どの画面でも可）。

```
/?testdate=2026-11-10                 # 朝・夜2枠だった頃の表示
/?tab=history&testdate=2026-11-17
/display?testdate=2026-11-10          # 日付のみ上書き・時刻は実時計
```

> ⚠️ `?testdate=` を付けたまま記録ボタンを押すと、その日付の記録として本番DBに保存されます。

---

## 使っていない機能・残骸

| もの | 状態 |
|------|------|
| `/march` | 試作ゲーム（入口なし） |
| `src/classic/` | 旧デザイン（`/classic`、今日タブ5回タップで切り替え）。不要になれば消せる |

2026-12-13 に、プッシュ通知（`api/`、`server/`、`web-push`、Vercel Cron）、水やり未完了メール（`gas/mail-notify.gs`）、旧ギャラリー部品を削除しました。必要になったら Git の履歴（コミット `840df14` 以前）から戻せます。

---

## 年度・メンバーが変わったときに直す場所

| 何が変わる | 直す場所 |
|------------|----------|
| メンバーの追加・卒業・草プロ外・運営 | 管理画面の「メンバー」タブ（コード変更なし） |
| 朝／夜のルール | `src/lib/wateringRule.ts` |
| シフト表の形・コマの意味 | `gas/shift-sync.gs`（直したら Apps Script 側にも貼る） |
| 年末のふりかえり | `src/pages/StoryPage.tsx` は 2026 年用に書かれている（タイトル・集計期間）。翌年使うなら年と内容を見直し、`story_views` を空にする（1人1回の記録がリセットされる）。`src/lib/db.ts` の `STORY_FROM_DATE` も |

---

## 引き継ぎチェックリスト

- [ ] GitHub リポジトリ `becanmezon/kusa-project` への招待（または譲渡）
- [ ] Vercel プロジェクトへの招待（環境変数の確認）
- [ ] Supabase プロジェクトへの招待
- [ ] Apps Script（シフト取り込み）を動かしている Google アカウント：現管理者の個人Gmail。引き継ぎ時は、新しい担当者のアカウントでスクリプトを作り直す（`gas/shift-sync.gs` を貼る → スクリプトプロパティ設定 → `setupTrigger()` 実行 → ウェブアプリとして公開し、URLを Vercel の `VITE_SHIFT_SYNC_URL` に設定）。古いアカウント側のトリガーは止める
- [ ] 「草プロ転送用シフト」スプレッドシートの編集権限（オーナー移譲 or コピー。コピーした場合は `gas/shift-sync.gs` の `SOURCE_SPREADSHEET_ID` を新しいIDに変える）
- [ ] 毎月、元データの `E2` に新しい月の別館シフト表のURLを貼る運用の引き継ぎ
- [ ] 管理画面の合言葉
- [ ] 別館の展示用iPhoneで `/display` を開いたままにしておく運用
