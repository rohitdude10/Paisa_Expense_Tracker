# Paisa — Expense Tracker

A responsive personal expense tracker built with HTML, CSS, vanilla JavaScript, Chart.js and Supabase. Deploy the static frontend on GitHub Pages; Supabase provides email/password authentication and PostgreSQL storage.

## Features

- Email/password sign-up and sign-in using Supabase Auth.
- Daily expenses: create, edit, delete, search and filter.
- Recurring monthly and annual expenses.
- Monthly and annual reports with category charts and trend charts.
- Monthly category budgets and progress indicators.
- INR currency formatting (`en-IN`).
- Dark/light theme toggle.
- CSV transaction export and JSON backup/restore.
- Responsive desktop and mobile layout.
- Supabase Row Level Security policies.

## 1. Create the Supabase project

1. Create a project at https://supabase.com/dashboard.
2. Choose a region convenient for you (for example, Mumbai if offered).
3. Wait for the database to finish provisioning.
4. Open **SQL Editor** in the project dashboard.
5. Open `supabase/schema.sql` from this project, copy the complete SQL, and run it.
6. In **Project Settings → API Keys**, copy:
   - Project URL
   - Publishable key (starts with `sb_publishable_`; older projects may show an `anon` public key).
7. Do **not** use or expose the `service_role` / secret key in frontend code.

## 2. Configure the frontend

Open `js/config.js` and replace:

```js
export const SUPABASE_URL = "YOUR_SUPABASE_PROJECT_URL";
export const SUPABASE_PUBLISHABLE_KEY = "YOUR_SUPABASE_PUBLISHABLE_KEY";
```

with your real project URL and publishable key. This is expected for a browser app. The key is not a password: security comes from Supabase Auth and the RLS policies in `schema.sql`.

## 3. Configure email authentication

In Supabase Dashboard:

1. Go to **Authentication → Providers → Email** and ensure Email is enabled.
2. Go to **Authentication → URL Configuration**.
3. Set **Site URL** to your deployed GitHub Pages URL, e.g. `https://YOUR_GITHUB_USERNAME.github.io/expense-tracker/`.
4. Add the same URL under **Redirect URLs**. If you use a custom domain, add that too.
5. For local testing, also add `http://localhost:8000/**` to Redirect URLs.
6. Configure SMTP before production use if you need reliable confirmation emails. Supabase's built-in email service is intended for testing and has sending limits.

By default, email confirmation may be enabled. A new user may need to confirm their email before signing in. Check Authentication settings if you want to change this behavior.

## 4. Run locally

ES modules generally need to be served over HTTP rather than opening `index.html` as a `file://` URL.

With Python installed, from the project folder run:

```bash
python -m http.server 8000
```

Then visit http://localhost:8000.

You can also use VS Code Live Server. Sign-up, sign-in and data access require internet connectivity and valid Supabase credentials.

## 5. Deploy to GitHub Pages

1. Create a GitHub repository, e.g. `expense-tracker`.
2. Upload the project files and folders to the repository root. Ensure `index.html` is at the root.
3. Commit and push to the `main` branch.
4. Open repository **Settings → Pages**.
5. Under **Build and deployment**, choose **Deploy from a branch**.
6. Select branch `main` and folder `/ (root)`, then Save.
7. Wait for GitHub Pages to publish the site.
8. Copy the Pages URL and add it to Supabase **Authentication → URL Configuration** as described above.

The frontend is static, so GitHub Pages is suitable. Supabase remains the live backend/database.

## Data model and report rules

- `expenses`: actual dated transactions.
- `recurring_expenses`: repeating monthly/annual commitments, kept separate from actual transactions.
- `budgets`: per-category monthly limits.
- `profiles`: optional user preferences/profile data.

Monthly dashboard totals = actual transactions in selected month + active recurring monthly equivalents that have started by that month.

Annual report totals = actual transactions in the selected year + recurring allocations for each month. Monthly recurring items count 12 times per full year; annual recurring items count once per year. The dashboard does not create synthetic transactions for recurring items.

## Backup and restore

- **JSON backup** includes the signed-in user's currently loaded expenses, recurring items and budgets.
- **Restore** inserts the backup rows into the current account and keeps existing rows. Importing the same backup repeatedly can create duplicate expense/recurring rows. Budget rows are unique by user/category/month.
- **CSV export** exports actual expense transactions, not recurring commitments.
- Keep backup files private: they contain financial data.

## Security checklist

- Run `supabase/schema.sql` before using the app.
- Confirm RLS is enabled on all exposed tables.
- Never put the Supabase secret/service-role key in `js/config.js`.
- Do not disable RLS to “fix” a permissions error.
- Use a strong unique password and keep backup files private.
- GitHub Pages is public hosting: frontend source and browser configuration are visible to visitors. RLS prevents one user from reading another user's records.
- This starter is a personal finance tracker, not a regulated accounting or banking system.

## Known starter limitations

- Password reset flow and OAuth are not included; this build uses email/password as requested.
- No offline write queue: adding/editing expenses requires an internet connection.
- Recurring items are reporting allocations, not automatic bank charges or generated transaction rows.
- The annual recurring model assumes a recurring item remains active once its start date has arrived; there is no end-date field yet.
- Monthly budget progress currently compares actual daily transactions in that category against the limit; recurring allocations are shown in reports but not included in budget utilization.
- JSON restore is additive and does not deduplicate transaction IDs.


## Profile feature upgrade

The app now includes a **My profile** page with editable name and phone, optional monthly income/budget/savings goal, saved light/dark preference, email verification status, account creation date, password-reset email, and JSON backup shortcut. Currency remains INR so existing transaction values are not reinterpreted.

### Upgrade an existing Supabase project

1. Open Supabase Dashboard → SQL Editor.
2. Open `supabase/profile_upgrade.sql` from this project.
3. Paste and run the complete SQL script.
4. Deploy the updated project files to GitHub Pages.
5. Sign out and sign in again, then open **My profile** from the sidebar.

Do not put a Supabase service-role key in frontend code. The profile table must retain RLS policies restricting `id` to `auth.uid()`.
