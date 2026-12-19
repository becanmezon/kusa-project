-- ─────────────────────────────────────────────────────────────
-- 2026-12-19 追加：アプリを開いた回数（自分のまとめ用）
-- Supabase の管理画面 → SQL Editor に全部貼って「Run」を1回押す。何度実行しても壊れない。
-- アプリを開くたびに「名前・日時」を1行残す（同じ端末・同じ名前なら30分に1回まで）。
-- ─────────────────────────────────────────────────────────────

create table if not exists visits (
  id   bigint generated always as identity primary key,
  name text not null,
  at   timestamptz not null default now()
);

create index if not exists visits_name_at on visits (name, at);

alter table visits enable row level security;
drop policy if exists "visits anon read" on visits;
create policy "visits anon read" on visits for select to anon, authenticated using (true);
drop policy if exists "visits anon insert" on visits;
create policy "visits anon insert" on visits for insert to anon, authenticated with check (true);
