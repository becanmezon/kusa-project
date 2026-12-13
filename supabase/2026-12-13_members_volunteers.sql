-- ─────────────────────────────────────────────────────────────
-- 2026-12-13 追加：メンバー管理（members）と「私がやります」（volunteers）
-- Supabase の管理画面 → SQL Editor に全部貼って「Run」を1回押す。
-- 何度実行しても壊れないように書いてある（すでにあるものは作り直さない）。
-- ─────────────────────────────────────────────────────────────

-- ── メンバー ──────────────────────────────────────────────────
-- 名前の候補・シフト取り込みの除外・ふりかえりの集計に使う。
--   is_member = false … 草プロのメンバーではない（シフトに入っていても水やり担当にしない）
--   is_staff  = true  … 運営（ふりかえりの「いちばん水やりした人」から外す）
create table if not exists members (
  name       text primary key,
  is_member  boolean not null default true,
  is_staff   boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

alter table members enable row level security;
drop policy if exists "members anon all" on members;
create policy "members anon all" on members for all to anon, authenticated using (true) with check (true);

-- 2026-12-13 時点のメンバー（src/lib/members.ts と同じ並び）
insert into members (name, is_member, is_staff, sort_order) values
  ('辻', true, false, 10), ('水谷', true, false, 20), ('山口', true, false, 30),
  ('沼田', false, false, 40), ('中田', true, false, 50), ('今川', false, false, 60),
  ('前澤', true, false, 70), ('香川', false, false, 80), ('迫田', true, false, 90),
  ('蕪木', true, false, 100), ('樋口', false, false, 110), ('礼', true, true, 120),
  ('宮本', false, false, 130), ('夏目', true, false, 140), ('田中', true, false, 150),
  ('キム', false, false, 160), ('四角目', true, false, 170), ('金納', true, false, 180),
  ('長谷川', true, false, 190), ('柿﨑', true, false, 200), ('日上', true, false, 210),
  ('東', true, false, 220), ('山本', true, false, 230), ('澤田', true, false, 240),
  ('島田', true, false, 250), ('塩谷', true, false, 260)
on conflict (name) do nothing;

-- ── 私がやります ──────────────────────────────────────────────
-- シフト取り込み（shifts を上書き）とは別の表なので、取り込みで消えない。
-- 1日・1枠に1人まで。
create table if not exists volunteers (
  date       date not null,
  slot       text not null default 'morning' check (slot in ('morning', 'evening')),
  name       text not null,
  created_at timestamptz not null default now(),
  primary key (date, slot)
);

alter table volunteers enable row level security;
drop policy if exists "volunteers anon all" on volunteers;
create policy "volunteers anon all" on volunteers for all to anon, authenticated using (true) with check (true);

-- 誰かが押したら全員の画面にすぐ反映する（Realtime）
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'volunteers'
  ) then
    alter publication supabase_realtime add table volunteers;
  end if;
end $$;
