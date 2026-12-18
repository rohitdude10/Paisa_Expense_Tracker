-- Kharchly / Paisa profile upgrade for an existing Supabase project.
-- Run in Supabase Dashboard > SQL Editor.
alter table public.profiles add column if not exists phone text;
alter table public.profiles add column if not exists monthly_income numeric(12,2) check (monthly_income is null or monthly_income >= 0);
alter table public.profiles add column if not exists monthly_budget numeric(12,2) check (monthly_budget is null or monthly_budget >= 0);
alter table public.profiles add column if not exists savings_goal numeric(12,2) check (savings_goal is null or savings_goal >= 0);
alter table public.profiles add column if not exists theme text not null default 'dark' check (theme in ('light','dark'));
alter table public.profiles add column if not exists updated_at timestamptz not null default now();
grant select, insert, update on public.profiles to authenticated;
drop policy if exists "Users can view own profile" on public.profiles;
drop policy if exists "Users can insert own profile" on public.profiles;
drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can view own profile" on public.profiles for select to authenticated using (auth.uid() = id);
create policy "Users can insert own profile" on public.profiles for insert to authenticated with check (auth.uid() = id);
create policy "Users can update own profile" on public.profiles for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);
