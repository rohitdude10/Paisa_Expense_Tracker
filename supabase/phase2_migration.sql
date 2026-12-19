-- Kharchly Phase 2: Savings Goals, Contributions, Bills and Payment History
-- Run this migration once in Supabase SQL Editor while connected as project owner.

create table if not exists public.savings_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 100),
  target_amount numeric(12,2) not null check (target_amount > 0),
  target_date date,
  description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.savings_goal_contributions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  goal_id uuid not null references public.savings_goals(id) on delete cascade,
  amount numeric(12,2) not null check (amount > 0),
  contribution_date date not null default current_date,
  note text,
  created_at timestamptz not null default now()
);

create table if not exists public.bills (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 100),
  amount numeric(12,2) not null check (amount > 0),
  category text not null default 'Other',
  due_date date not null,
  frequency text not null default 'once' check (frequency in ('once','weekly','monthly','quarterly','yearly')),
  reminder_days smallint not null default 3 check (reminder_days between 0 and 30),
  notes text,
  is_active boolean not null default true,
  status text not null default 'pending' check (status in ('pending','paid')),
  last_paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.bill_payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  bill_id uuid not null references public.bills(id) on delete cascade,
  amount numeric(12,2) not null check (amount > 0),
  due_date date not null,
  paid_at timestamptz not null default now(),
  note text
);

create index if not exists idx_savings_goals_user on public.savings_goals(user_id, created_at desc);
create index if not exists idx_goal_contributions_user_goal on public.savings_goal_contributions(user_id, goal_id, contribution_date desc);
create index if not exists idx_bills_user_due on public.bills(user_id, due_date) where is_active = true;
create index if not exists idx_bill_payments_user_bill on public.bill_payments(user_id, bill_id, paid_at desc);

grant select, insert, update, delete on public.savings_goals to authenticated;
grant select, insert, update, delete on public.savings_goal_contributions to authenticated;
grant select, insert, update, delete on public.bills to authenticated;
grant select, insert, update, delete on public.bill_payments to authenticated;

alter table public.savings_goals enable row level security;
alter table public.savings_goal_contributions enable row level security;
alter table public.bills enable row level security;
alter table public.bill_payments enable row level security;

drop policy if exists "Users manage own savings goals" on public.savings_goals;
create policy "Users manage own savings goals" on public.savings_goals
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "Users manage own goal contributions" on public.savings_goal_contributions;
create policy "Users manage own goal contributions" on public.savings_goal_contributions
  for all to authenticated using (auth.uid() = user_id) with check (
    auth.uid() = user_id and exists (
      select 1 from public.savings_goals g where g.id = goal_id and g.user_id = auth.uid()
    )
  );

drop policy if exists "Users manage own bills" on public.bills;
create policy "Users manage own bills" on public.bills
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "Users manage own bill payments" on public.bill_payments;
create policy "Users manage own bill payments" on public.bill_payments
  for all to authenticated using (auth.uid() = user_id) with check (
    auth.uid() = user_id and exists (
      select 1 from public.bills b where b.id = bill_id and b.user_id = auth.uid()
    )
  );
