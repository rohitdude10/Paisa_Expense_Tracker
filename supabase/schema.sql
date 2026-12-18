-- PAISA EXPENSE TRACKER — Supabase schema
-- Run the complete script in Supabase Dashboard > SQL Editor.
-- RLS ensures authenticated users can access only rows whose user_id matches auth.uid().

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  currency text not null default 'INR' check (currency = 'INR'),
  created_at timestamptz not null default now()
);

create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  amount numeric(12,2) not null check (amount > 0),
  category text not null,
  description text,
  payment_method text,
  expense_date date not null,
  created_at timestamptz not null default now()
);

create table if not exists public.recurring_expenses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  amount numeric(12,2) not null check (amount > 0),
  frequency text not null check (frequency in ('monthly','annual')),
  category text not null,
  start_date date not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  category text not null,
  monthly_limit numeric(12,2) not null check (monthly_limit > 0),
  month text not null check (month ~ '^\d{4}-\d{2}$'),
  created_at timestamptz not null default now(),
  unique(user_id, category, month)
);

create index if not exists expenses_user_date_idx on public.expenses(user_id, expense_date desc);
create index if not exists recurring_user_idx on public.recurring_expenses(user_id, is_active);
create index if not exists budgets_user_month_idx on public.budgets(user_id, month);

alter table public.profiles enable row level security;
alter table public.expenses enable row level security;
alter table public.recurring_expenses enable row level security;
alter table public.budgets enable row level security;

-- Remove old policies before recreating, so this script can be safely rerun.
drop policy if exists "Users can view own profile" on public.profiles;
drop policy if exists "Users can insert own profile" on public.profiles;
drop policy if exists "Users can update own profile" on public.profiles;
drop policy if exists "Users manage own expenses" on public.expenses;
drop policy if exists "Users manage own recurring expenses" on public.recurring_expenses;
drop policy if exists "Users manage own budgets" on public.budgets;

create policy "Users can view own profile" on public.profiles
for select to authenticated using (auth.uid() = id);
create policy "Users can insert own profile" on public.profiles
for insert to authenticated with check (auth.uid() = id);
create policy "Users can update own profile" on public.profiles
for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);

create policy "Users manage own expenses" on public.expenses
for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users manage own recurring expenses" on public.recurring_expenses
for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users manage own budgets" on public.budgets
for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Explicit SQL privileges for authenticated users. RLS still controls which rows
-- each user can access; these grants only permit the table operations.
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.expenses to authenticated;
grant select, insert, update, delete on public.recurring_expenses to authenticated;
grant select, insert, update, delete on public.budgets to authenticated;
grant select, insert, update on public.profiles to authenticated;

-- No anon/public access policies are created.
-- Supabase Auth handles account creation and email confirmation.
