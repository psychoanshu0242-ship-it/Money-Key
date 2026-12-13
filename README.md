# MoneyKey — Personal Finance

A local-first personal finance dashboard built with vanilla HTML, CSS and JavaScript. Chart.js powers the analytics, Lucide supplies the interface icons, and browser LocalStorage keeps the workspace on this device.

## Run locally

Open index.html in a modern browser, or serve the folder with any static web server. For example:

    python3 -m http.server 8000

Then visit http://localhost:8000.

Chart.js and Lucide are loaded from their public CDNs, so charts and icons need an internet connection. The rest of the interface and local data model run in the browser.

## Start using MoneyKey

The first visit opens an empty workspace. Add your own transactions, budgets, savings goals and recurring payments, then set your opening balance and other reserves from Data options or the available-to-spend card.

All amounts are stored as integer paise. Dashboard totals are calculated from saved transactions, recurring payment history, budgets and goal contributions. Marking a recurring payment as paid creates its expense transaction; editing or rescheduling a payment does not. Editing a daily report replaces its linked entries rather than duplicating them.

Use Export to download a JSON backup or Data options → Import a backup to restore one. Imported data replaces the current browser workspace. Previously stored non-sample browser data is migrated into MoneyKey storage on first load; the old illustrative sample workspace is cleared.

## Sections

- Dashboard: account balance, monthly income and expenses, category spending, cash flow, upcoming payments and available-to-spend calculation.
- Accounts: add and manage local account balances; transaction and transfer activity updates each balance. Bank balances are entered manually and are not linked to a bank.
- Transactions: add, edit, search, filter, sort and delete income or expenses.
- Daily reports: group quick daily entries and revise the report history.
- Budgets: set monthly category limits and see 80% and over-budget warnings.
- Savings goals: track targets, monthly allocations and contribution history without treating contributions as expenses.
- Recurring payments: manage due dates, auto-pay status, pause, resume or cancel items, and record payments explicitly.
- Analytics: compare monthly income and expenses, daily spending and category totals.

## Privacy

MoneyKey does not send financial records to a server. Data is kept in LocalStorage for this browser profile. Clearing browser site data removes it, so keep an exported backup if you need a portable copy.
