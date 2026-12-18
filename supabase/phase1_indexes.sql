-- Kharchly Phase 1: optional indexes for faster transaction filtering.
-- No table or column changes are required for Phase 1.
-- Run in Supabase Dashboard > SQL Editor while connected to the project.

create index if not exists expenses_user_category_date_idx
  on public.expenses (user_id, category, expense_date desc);

create index if not exists expenses_user_payment_date_idx
  on public.expenses (user_id, payment_method, expense_date desc);

-- Existing budgets_user_month_idx and expenses_user_date_idx are retained.
