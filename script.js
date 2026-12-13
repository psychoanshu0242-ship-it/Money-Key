/* MoneyKey — local-first personal finance dashboard */
(function () {
  "use strict";

  const STORAGE_KEY = "moneykey-finance-data-v1";
  const LEGACY_STORAGE_KEY = "forma-finance-data-v1";
  const EXPENSE_CATEGORIES = ["Groceries", "Shopping", "Transport", "Rent", "Entertainment", "Restaurants", "Healthcare", "Subscriptions", "Utilities", "Education", "Other"];
  const INCOME_CATEGORIES = ["Salary", "Freelance", "Investment", "Refund", "Other income"];
  const ACCOUNT_TYPES = ["Bank", "Savings", "Cash", "Other"];
  const CATEGORY_ICONS = {
    Groceries: "shopping-basket", Shopping: "shopping-bag", Transport: "car-front", Rent: "house",
    Entertainment: "clapperboard", Restaurants: "utensils", Healthcare: "heart-pulse",
    Subscriptions: "repeat", Utilities: "zap", Education: "book-open", "Other": "wallet",
    Salary: "briefcase-business", Freelance: "laptop", Investment: "chart-no-axes-combined",
    Refund: "rotate-ccw", "Other income": "circle-dollar-sign"
  };
  const CATEGORY_TONES = {
    Groceries: "shopping-basket", Shopping: "shopping-bag", Transport: "car-front", Rent: "house",
    Entertainment: "clapperboard", Restaurants: "utensils", Healthcare: "heart-pulse",
    Subscriptions: "repeat", Utilities: "zap", Education: "book-open", Other: "wallet"
  };
  const fmt = function (template) {
    const args = Array.prototype.slice.call(arguments, 1);
    return template.replace(/\{(\d+)\}/g, function (match, index) {
      const value = args[Number(index)];
      return value === null || value === undefined ? "" : String(value);
    });
  };
  const esc = function (value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (char) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char];
    });
  };
  const today = function () { return localDate(new Date()); };
  const localDate = function (date) {
    return date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0") + "-" + String(date.getDate()).padStart(2, "0");
  };
  const fromDate = function (value) {
    const parts = String(value || today()).split("-").map(Number);
    return new Date(parts[0] || 2000, (parts[1] || 1) - 1, parts[2] || 1);
  };
  const shiftDate = function (value, days) {
    const date = fromDate(value);
    date.setDate(date.getDate() + days);
    return localDate(date);
  };
  const monthKey = function (value) { return String(value).slice(0, 7); };
  const monthStart = function (date) { return new Date(date.getFullYear(), date.getMonth(), 1); };
  const monthEnd = function (date) { return new Date(date.getFullYear(), date.getMonth() + 1, 0); };
  const monthLabel = function (key, short) {
    const date = fromDate(String(key).slice(0, 7) + "-01");
    return date.toLocaleDateString("en-IN", { month: short ? "short" : "long", year: short ? undefined : "numeric" });
  };
  const dateLabel = function (value, options) {
    if (!value) return "—";
    return fromDate(value).toLocaleDateString("en-IN", options || { day: "numeric", month: "short", year: "numeric" });
  };
  const money = function (paise, compact) {
    const rupees = (Number(paise || 0) / 100);
    const hasPaise = Math.abs(Math.round(Number(paise || 0))) % 100 !== 0;
    return new Intl.NumberFormat("en-IN", {
      style: "currency", currency: "INR",
      minimumFractionDigits: compact && Math.abs(rupees) >= 100000 ? 1 : (hasPaise ? 2 : 0),
      maximumFractionDigits: compact && Math.abs(rupees) >= 100000 ? 1 : (hasPaise ? 2 : 0),
      notation: compact && Math.abs(rupees) >= 100000 ? "compact" : "standard"
    }).format(rupees);
  };
  const parseMoney = function (value) {
    const number = Number(String(value || "").replace(/,/g, ""));
    if (!Number.isFinite(number) || number < 0) return null;
    return Math.round(number * 100);
  };
  const uid = function (prefix) {
    return (prefix || "rec") + "-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8);
  };
  const relativeDay = function (n) { return shiftDate(today(), n); };
  const escapeJSON = function (value) { return JSON.stringify(value, null, 2); };

  function createEmptyData() {
    return {
      version: 1, openingBalance: 0, reserved: 0,
      accounts: [], accountRecords: [], accountAllocationNotice: "", accountTransferNotice: false, categories: [], transactions: [], dailyReports: [], recurring: [], budgets: [], goals: []
    };
  }

  function normalizeData(data) {
    const clean = {
      version: 1, openingBalance: Number(data.openingBalance) || 0, reserved: Number(data.reserved) || 0,
      accounts: Array.isArray(data.accounts) ? data.accounts.filter(Boolean).map(function (item) { return typeof item === "string" ? item : item.name; }).filter(Boolean) : [],
      accountRecords: Array.isArray(data.accountRecords) ? data.accountRecords.filter(function (item) { return item && item.name; }).map(function (item) {
        const type = ACCOUNT_TYPES.indexOf(item.type) >= 0 ? item.type : "Bank";
        return {
          id: item.id || uid("account"), name: String(item.name).trim(), type: type,
          openingBalance: Math.round(Number(item.openingBalance) || 0),
          balanceStartDate: String(item.balanceStartDate || item.openingDate || today()).slice(0, 10)
        };
      }) : [],
      accountAllocationNotice: String(data.accountAllocationNotice || ""),
      accountTransferNotice: Boolean(data.accountTransferNotice),
      categories: Array.isArray(data.categories) ? data.categories.filter(function (item) { return item && item.name; }) : [],
      transactions: Array.isArray(data.transactions) ? data.transactions : [],
      dailyReports: Array.isArray(data.dailyReports) ? data.dailyReports : [],
      recurring: Array.isArray(data.recurring) ? data.recurring : [],
      budgets: Array.isArray(data.budgets) ? data.budgets : [],
      goals: Array.isArray(data.goals) ? data.goals : []
    };
    clean.transactions = clean.transactions.filter(function (x) { return x && x.id; }).map(function (x) {
      x.amount = Math.round(Number(x.amount) || 0);
      const type = String(x.type || "").toLowerCase();
      x.type = type === "income" || type === "transfer" ? type : "expense";
      return x;
    });
    clean.recurring = clean.recurring.filter(function (x) { return x && x.id; }).map(function (x) {
      x.amount = Math.round(Number(x.amount) || 0); x.history = Array.isArray(x.history) ? x.history : [];
      x.status = x.status || "active"; return x;
    });
    clean.budgets = clean.budgets.filter(function (x) { return x && x.id; }).map(function (x) { x.amount = Math.round(Number(x.amount) || 0); return x; });
    clean.goals = clean.goals.filter(function (x) { return x && x.id; }).map(function (x) {
      x.target = Math.round(Number(x.target) || 0); x.monthlyAllocation = Math.round(Number(x.monthlyAllocation) || 0);
      x.contributions = Array.isArray(x.contributions) ? x.contributions : []; return x;
    });
    clean.dailyReports = clean.dailyReports.filter(function (x) { return x && x.id; });
    return clean;
  }

  function accountActivityStart(target, name) {
    const dates = [];
    (target.transactions || []).forEach(function (tx) {
      if (tx.account === name || (tx.type === "transfer" && tx.transferToAccount === name)) dates.push(String(tx.date || today()).slice(0, 10));
    });
    dates.sort();
    return dates[0] || today();
  }
  function ensureAccountRecords(target) {
    target.accounts = Array.isArray(target.accounts) ? target.accounts : [];
    target.accountRecords = Array.isArray(target.accountRecords) ? target.accountRecords : [];
    (target.transactions || []).forEach(function (tx) {
      if (tx.type === "transfer" && !tx.transferToAccount) {
        tx.transferToAccount = "Other account";
        target.accountTransferNotice = true;
      }
    });
    const names = target.accounts.concat(
      (target.transactions || []).reduce(function (all, tx) { return all.concat([tx.account, tx.transferToAccount]); }, []),
      (target.recurring || []).map(function (item) { return item.account; })
    ).map(function (name) { return String(name || "").trim(); }).filter(Boolean);
    const uniqueNames = Array.from(new Set(names));

    if (!target.accountRecords.length) {
      if (!uniqueNames.length && Number(target.openingBalance || 0) !== 0) uniqueNames.push("Main account");
      if (uniqueNames.length) {
        const legacyOpening = Math.round(Number(target.openingBalance) || 0);
        const allDates = (target.transactions || []).map(function (tx) { return String(tx.date || "").slice(0, 10); }).filter(Boolean).sort();
        const firstDate = allDates[0] || today();
        target.accountRecords = uniqueNames.map(function (name, index) {
          return { id: uid("account"), name: name, type: name === "Other account" ? "Other" : "Bank", openingBalance: index === 0 ? legacyOpening : 0, balanceStartDate: index === 0 ? firstDate : accountActivityStart(target, name) };
        });
        if (legacyOpening && uniqueNames.length > 1) target.accountAllocationNotice = uniqueNames[0];
      }
    }

    const known = new Set(target.accountRecords.map(function (item) { return item.name.toLowerCase(); }));
    uniqueNames.forEach(function (name) {
      if (known.has(name.toLowerCase())) return;
      target.accountRecords.push({ id: uid("account"), name: name, type: name === "Other account" ? "Other" : "Bank", openingBalance: 0, balanceStartDate: accountActivityStart(target, name) });
      known.add(name.toLowerCase());
    });
    target.accounts = target.accountRecords.map(function (item) { return item.name; });
    target.openingBalance = target.accountRecords.reduce(function (sum, item) { return sum + Number(item.openingBalance || 0); }, 0);
  }

  function adaptMoneyKeyExport(fileData) {
    const source = fileData && fileData.data;
    const hasPaiseRecords = source && Array.isArray(source.transactions) && source.transactions.some(function (item) {
      return item && Object.prototype.hasOwnProperty.call(item, "amount_paise");
    });
    const hasPaiseAccounts = source && Array.isArray(source.accounts) && source.accounts.some(function (item) {
      return item && typeof item === "object" && Object.prototype.hasOwnProperty.call(item, "opening_balance_paise");
    });
    if (!source || !Array.isArray(source.accounts) || !Array.isArray(source.transactions) || (!hasPaiseRecords && !hasPaiseAccounts)) {
      return normalizeData(source || fileData);
    }
    const accountById = new Map(source.accounts.map(function (item) { return [item.id, item.name]; }));
    const categoryById = new Map((source.categories || []).map(function (item) { return [item.id, item.name]; }));
    const categoryRecords = (source.categories || []).map(function (item) { return { name: item.name, type: item.kind }; });
    const accountNames = source.accounts.map(function (item) { return item.name; }).filter(Boolean);
    const linkedHistory = new Map();
    (source.recurring_payment_history || []).forEach(function (item) {
      const paymentId = item.recurring_payment_id || item.recurring_id || item.payment_id;
      if (!paymentId) return;
      const history = linkedHistory.get(paymentId) || [];
      history.push({
        id: item.id || uid("paid"),
        scheduledDate: String(item.scheduled_payment_date || item.scheduled_date || item.payment_date || item.date || today()).slice(0, 10),
        paidDate: String(item.paid_date || item.payment_date || item.date || today()).slice(0, 10),
        amount: Math.round(Number(item.amount_paise) || 0),
        transactionId: item.transaction_id || ""
      });
      linkedHistory.set(paymentId, history);
    });
    const contributionsByGoal = new Map();
    (source.savings_contributions || []).forEach(function (item) {
      if (!item.goal_id) return;
      const contributions = contributionsByGoal.get(item.goal_id) || [];
      contributions.push({
        id: item.id || uid("contrib"),
        amount: Math.round(Number(item.amount_paise) || 0),
        date: String(item.contribution_date || item.date || today()).slice(0, 10),
        note: item.notes || ""
      });
      contributionsByGoal.set(item.goal_id, contributions);
    });
    const frequencyNames = { weekly: "Weekly", monthly: "Monthly", quarterly: "Quarterly", yearly: "Annually", annually: "Annually", annual: "Annually" };
    const transactions = source.transactions.map(function (item) {
      const type = String(item.type || "").toLowerCase();
      const categoryName = type === "transfer" ? "Transfer" : (categoryById.get(item.category_id) || (type === "income" ? "Other income" : "Other"));
      return {
        id: item.id || uid("tx"),
        description: item.description || categoryName,
        amount: Math.round(Number(item.amount_paise) || 0),
        type: type === "income" || type === "transfer" ? type : "expense",
        category: categoryName,
        account: accountById.get(item.account_id) || accountNames[0] || "Main account",
        transferToAccount: accountById.get(item.transfer_to_account_id) || "",
        date: String(item.date || today()).slice(0, 10),
        paymentMethod: item.payment_method || "Other",
        notes: item.notes || "",
        dailyReportId: item.daily_report_id || ""
      };
    });
    const recurring = (source.recurring_payments || []).map(function (item) {
      const frequency = String(item.frequency || "monthly").toLowerCase();
      const status = String(item.status || "active").toLowerCase();
      return {
        id: item.id || uid("pay"),
        name: item.name || "Recurring payment",
        amount: Math.round(Number(item.amount_paise) || 0),
        category: categoryById.get(item.category_id) || "Other",
        frequency: frequencyNames[frequency] || "Monthly",
        nextDate: String(item.next_payment_date || item.next_date || today()).slice(0, 10),
        account: accountById.get(item.account_id) || accountNames[0] || "Main account",
        autoPay: Boolean(item.auto_pay),
        status: status === "cancelled" ? "canceled" : (status === "paused" || status === "canceled" ? status : "active"),
        history: linkedHistory.get(item.id) || []
      };
    });
    const accountRecords = source.accounts.filter(function (item) { return item && item.name; }).map(function (item) {
      const name = String(item.name).trim();
      const candidateType = String(item.account_type || item.type || "").toLowerCase();
      const type = candidateType.indexOf("sav") >= 0 ? "Savings" : candidateType.indexOf("cash") >= 0 ? "Cash" : ACCOUNT_TYPES.indexOf(item.type) >= 0 ? item.type : "Bank";
      return {
        id: item.id || uid("account"), name: name, type: type,
        openingBalance: Math.round(Number(item.opening_balance_paise) || 0),
        balanceStartDate: accountActivityStart({ transactions: transactions }, name)
      };
    });
    const goals = (source.savings_goals || []).map(function (item) {
      return {
        id: item.id || uid("goal"),
        name: item.name || "Savings goal",
        target: Math.round(Number(item.target_amount_paise) || 0),
        targetDate: String(item.target_date || "").slice(0, 10),
        description: item.description || "",
        monthlyAllocation: Math.round(Number(item.monthly_allocation_paise) || (source.savings_goals.length === 1 ? Number((source.profile || {}).monthly_savings_target_paise) || 0 : 0)),
        contributions: contributionsByGoal.get(item.id) || []
      };
    });
    return normalizeData({
      version: 1,
      openingBalance: accountRecords.reduce(function (sum, account) { return sum + account.openingBalance; }, 0),
      reserved: Math.round(Number((source.profile || {}).reserved_expenses_paise) || 0),
      accounts: accountNames,
      accountRecords: accountRecords,
      categories: categoryRecords,
      transactions: transactions,
      dailyReports: (source.daily_reports || []).map(function (item) {
        return { id: item.id || uid("report"), date: String(item.report_date || item.date || today()).slice(0, 10), notes: item.notes || "" };
      }),
      recurring: recurring,
      budgets: (source.budgets || []).map(function (item) {
        return { id: item.id || uid("budget"), category: categoryById.get(item.category_id) || "Other", amount: Math.round(Number(item.amount_paise) || 0) };
      }),
      goals: goals
    });
  }

  let data;
  try {
    const currentStorage = localStorage.getItem(STORAGE_KEY);
    const legacyStorage = currentStorage ? null : localStorage.getItem(LEGACY_STORAGE_KEY);
    const stored = currentStorage || legacyStorage;
    const parsed = stored ? JSON.parse(stored) : null;
    data = !parsed || parsed.demo ? createEmptyData() : normalizeData(parsed);
    ensureAccountRecords(data);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    if (parsed && parsed.demo) localStorage.removeItem(LEGACY_STORAGE_KEY);
  } catch (error) {
    data = createEmptyData();
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(data)); } catch (storageError) {}
  }

  const ui = {
    view: "dashboard", period: "Monthly", txSearch: "", txType: "all", txCategory: "all", txSort: "date-desc",
    analyticsRange: "6", mobileMenu: false
  };
  const content = document.getElementById("app-content");
  const modalRoot = document.getElementById("modal-root");
  const toastStack = document.getElementById("toast-stack");
  let charts = [];

  const db = {
    list: function (key) { return Array.isArray(data[key]) ? data[key] : []; },
    get: function (key, id) { return this.list(key).find(function (item) { return item.id === id; }); },
    add: function (key, record) { data[key].push(record); persist(); return record; },
    update: function (key, id, changes) {
      const index = data[key].findIndex(function (item) { return item.id === id; });
      if (index < 0) return null;
      data[key][index] = Object.assign({}, data[key][index], changes); persist(); return data[key][index];
    },
    remove: function (key, id) { data[key] = data[key].filter(function (item) { return item.id !== id; }); persist(); },
    transactions: function () { return this.list("transactions"); }
  };
  function persist() {
    ensureAccountRecords(data);
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(data)); }
    catch (error) { toast("Could not save data in this browser.", "error"); }
  }
  function repaint() { persist(); render(); }
  function icon(name, extraClass) { return '<i data-lucide="' + esc(name) + '"' + (extraClass ? ' class="' + esc(extraClass) + '"' : "") + '></i>'; }
  function refreshIcons() {
    if (window.lucide && typeof window.lucide.createIcons === "function") window.lucide.createIcons();
  }
  function toast(message, type) {
    const node = document.createElement("div");
    node.className = "toast" + (type === "error" ? " error" : "");
    node.innerHTML = icon(type === "error" ? "circle-alert" : "circle-check") + "<span>" + esc(message) + "</span>";
    toastStack.appendChild(node);
    refreshIcons();
    window.setTimeout(function () { node.remove(); }, 3200);
  }
  function changeView(view) {
    ui.view = view;
    ui.mobileMenu = false;
    document.body.classList.toggle("section-view", view !== "dashboard");
    document.querySelector(".main-nav").classList.remove("open");
    document.querySelectorAll(".nav-item").forEach(function (button) {
      button.classList.toggle("active", button.dataset.view === view);
    });
    render();
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  }
  function sumTransactions(transactions, type) {
    return transactions.reduce(function (total, item) { return total + (item.type === type ? Number(item.amount) || 0 : 0); }, 0);
  }
  function txForMonth(key) {
    return db.transactions().filter(function (tx) { return monthKey(tx.date) === key; });
  }
  function currentMonthKey() { return monthKey(today()); }
  function previousMonthKey() {
    const date = fromDate(today()); date.setDate(1); date.setMonth(date.getMonth() - 1); return monthKey(localDate(date));
  }
  function monthChange(current, previous, inverted) {
    if (previous === 0 && current === 0) return { text: "No change", tone: "neutral", icon: "minus" };
    if (previous === 0) return { text: "New this month", tone: "neutral", icon: "sparkles" };
    const pct = ((current - previous) / Math.abs(previous)) * 100;
    const good = inverted ? pct <= 0 : pct >= 0;
    return { text: Math.abs(pct).toFixed(1) + "% " + (pct >= 0 ? "up" : "down") + " vs last month", tone: good ? "good" : "bad", icon: pct >= 0 ? "trending-up" : "trending-down" };
  }
  function trendMarkup(change) {
    const cls = change.tone === "good" ? "" : change.tone === "bad" ? " down" : " neutral";
    return '<span class="trend' + cls + '">' + icon(change.icon) + esc(change.text) + "</span>";
  }
  function monthlyGoalSavings() {
    return db.list("goals").reduce(function (total, goal) { return total + Number(goal.monthlyAllocation || 0); }, 0);
  }
  function goalSaved(goal) {
    return (goal.contributions || []).reduce(function (total, item) { return total + Number(item.amount || 0); }, 0);
  }
  function isRecurringPaid(payment, scheduledDate) {
    return (payment.history || []).some(function (entry) { return entry.scheduledDate === scheduledDate; });
  }
  function upcomingObligations() {
    const end = localDate(monthEnd(fromDate(today())));
    return db.list("recurring").filter(function (item) {
      return item.status === "active" && item.nextDate <= end && !isRecurringPaid(item, item.nextDate);
    });
  }
  function currentBalance() {
    ensureAccountRecords(data);
    return data.accountRecords.reduce(function (sum, account) { return sum + accountBalanceAt(account); }, 0);
  }
  function accountBalanceAt(account, cutoff) {
    let balance = Number(account.openingBalance || 0);
    db.transactions().forEach(function (tx) {
      const date = String(tx.date || "").slice(0, 10);
      if (!date || date < account.balanceStartDate || (cutoff && date > cutoff)) return;
      if (tx.account === account.name) {
        if (tx.type === "income") balance += Number(tx.amount) || 0;
        else if (tx.type === "expense" || tx.type === "transfer") balance -= Number(tx.amount) || 0;
      }
      if (tx.type === "transfer" && tx.transferToAccount === account.name) balance += Number(tx.amount) || 0;
    });
    return balance;
  }
  function availableSummary() {
    const obligations = upcomingObligations().reduce(function (total, payment) { return total + payment.amount; }, 0);
    const planned = monthlyGoalSavings();
    const reserved = Number(data.reserved || 0);
    const balance = currentBalance();
    const available = balance - obligations - planned - reserved;
    const now = fromDate(today());
    const daysLeft = Math.max(1, monthEnd(now).getDate() - now.getDate() + 1);
    return { balance: balance, obligations: obligations, planned: planned, reserved: reserved, available: available, daily: Math.max(0, available) / daysLeft, daysLeft: daysLeft };
  }
  function availableChange() {
    const current = availableSummary().available;
    const now = fromDate(today());
    const cutoff = localDate(new Date(now.getFullYear(), now.getMonth(), 0));
    const priorTransactions = db.transactions().filter(function (tx) { return tx.date <= cutoff; });
    const priorBalance = data.accountRecords.reduce(function (sum, account) { return sum + accountBalanceAt(account, cutoff); }, 0);
    const priorAvailable = priorBalance - availableSummary().obligations - monthlyGoalSavings() - Number(data.reserved || 0);
    return monthChange(current, priorAvailable);
  }
  function spendingByCategory(transactions) {
    const map = {};
    transactions.forEach(function (tx) {
      if (tx.type === "expense") map[tx.category] = (map[tx.category] || 0) + tx.amount;
    });
    return map;
  }
  function setWelcome() {
    const date = fromDate(today()).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" });
    const sub = document.getElementById("welcome-subtitle");
    if (sub) sub.textContent = date + " · " + money(currentBalance()) + " tracked balance";
    const status = document.getElementById("demo-label");
    if (status) status.textContent = "Saved on this device";
    const label = document.getElementById("workspace-label");
    if (label) label.textContent = "YOUR MONEY, IN FOCUS";
  }
  function destroyCharts() {
    charts.forEach(function (chart) { try { chart.destroy(); } catch (error) {} });
    charts = [];
  }
  function render() {
    destroyCharts();
    document.querySelectorAll(".nav-item").forEach(function (button) { button.classList.toggle("active", button.dataset.view === ui.view); });
    setWelcome();
    const renderers = {
      dashboard: renderDashboard, accounts: renderAccounts, transactions: renderTransactions, reports: renderReports,
      budgets: renderBudgets, savings: renderSavings, recurring: renderRecurring, analytics: renderAnalytics
    };
    (renderers[ui.view] || renderDashboard)();
    refreshIcons();
  }

  function statCard(label, amount, trend, iconName, featured, caption) {
    return fmt('<article class="surface-card stat-card {0}"><div class="stat-topline"><span>{1}</span><span class="stat-icon">{2}</span></div><div class="stat-value">{3}</div><div class="stat-foot">{4}<span>{5}</span></div></article>',
      featured ? "featured" : "", esc(label), icon(iconName), esc(money(amount, true)), trendMarkup(trend), esc(caption || ""));
  }
  function cashflowStatsForPeriod(period) {
    const labels = [], income = [], expenses = [];
    const dateNow = fromDate(today());
    if (period === "Weekly") {
      for (let i = 6; i >= 0; i--) {
        const date = fromDate(today()); date.setDate(date.getDate() - i);
        const key = localDate(date); const group = db.transactions().filter(function (tx) { return tx.date === key; });
        labels.push(date.toLocaleDateString("en-IN", { weekday: "short" }));
        income.push(sumTransactions(group, "income") / 100); expenses.push(sumTransactions(group, "expense") / 100);
      }
    } else if (period === "Yearly") {
      const year = dateNow.getFullYear();
      for (let month = 0; month < 12; month++) {
        const key = year + "-" + String(month + 1).padStart(2, "0");
        const group = db.transactions().filter(function (tx) { return monthKey(tx.date) === key; });
        labels.push(new Date(year, month, 1).toLocaleDateString("en-IN", { month: "short" }));
        income.push(sumTransactions(group, "income") / 100); expenses.push(sumTransactions(group, "expense") / 100);
      }
    } else {
      for (let i = 5; i >= 0; i--) {
        const start = new Date(dateNow.getFullYear(), dateNow.getMonth() - i, 1);
        const key = localDate(start).slice(0, 7); const group = txForMonth(key);
        labels.push(start.toLocaleDateString("en-IN", { month: "short" }));
        income.push(sumTransactions(group, "income") / 100); expenses.push(sumTransactions(group, "expense") / 100);
      }
    }
    return { labels: labels, income: income, expenses: expenses, remaining: income.map(function (value, index) { return value - expenses[index]; } ) };
  }
  function makeChart(canvas, config) {
    if (!canvas || typeof window.Chart !== "function") return;
    const chart = new window.Chart(canvas, config);
    charts.push(chart);
  }
  function renderCashflowChart() {
    const canvas = document.getElementById("cashflow-chart");
    if (!canvas || typeof window.Chart !== "function") return;
    const series = cashflowStatsForPeriod(ui.period);
    const context = canvas.getContext("2d");
    const gradientIncome = context.createLinearGradient(0, 0, 0, 180);
    gradientIncome.addColorStop(0, "rgba(255,236,215,.75)"); gradientIncome.addColorStop(1, "rgba(255,236,215,.08)");
    const gradientExpense = context.createLinearGradient(0, 0, 0, 180);
    gradientExpense.addColorStop(0, "rgba(255,255,255,.36)"); gradientExpense.addColorStop(1, "rgba(255,255,255,.04)");
    makeChart(canvas, {
      type: "line", data: { labels: series.labels, datasets: [
        { label: "Income", data: series.income, borderColor: "#ffddb9", backgroundColor: gradientIncome, fill: true, tension: .38, borderWidth: 2, pointRadius: 0, pointHoverRadius: 4 },
        { label: "Expenses", data: series.expenses, borderColor: "rgba(255,255,255,.8)", backgroundColor: gradientExpense, fill: false, tension: .38, borderWidth: 1.5, pointRadius: 0, pointHoverRadius: 4 },
        { label: "Net flow", data: series.remaining, borderColor: "#7b1510", backgroundColor: "#7b1510", fill: false, tension: .38, borderDash: [4, 4], borderWidth: 1.5, pointRadius: 0, pointHoverRadius: 4 }
      ] },
      options: {
        responsive: true, maintainAspectRatio: false, interaction: { intersect: false, mode: "index" },
        plugins: { legend: { display: false }, tooltip: { backgroundColor: "#211815", padding: 10, displayColors: true, callbacks: { label: function (ctx) { return " " + ctx.dataset.label + ": " + money(Math.round(ctx.raw * 100)); } } } },
        scales: {
          x: { grid: { display: false }, border: { display: false }, ticks: { color: "rgba(255,255,255,.67)", font: { size: 9 } } },
          y: { beginAtZero: true, border: { display: false }, grid: { color: "rgba(255,255,255,.12)" }, ticks: { color: "rgba(255,255,255,.55)", maxTicksLimit: 4, font: { size: 8 }, callback: function (value) { return "₹" + (value >= 100000 ? (value / 100000).toFixed(1) + "L" : Math.round(value / 1000) + "k"); } } }
        }
      }
    });
  }
  function transactionSymbol(tx) {
    return '<span class="transaction-symbol">' + icon(tx.type === "transfer" ? "arrow-left-right" : (CATEGORY_ICONS[tx.category] || (tx.type === "income" ? "arrow-down-left" : "wallet"))) + "</span>";
  }
  function transactionRow(tx) {
    const direction = tx.type === "income" ? "+" : tx.type === "transfer" ? "↔ " : "−";
    const meta = tx.type === "transfer" ? "Transfer to " + esc(tx.transferToAccount || "another account") : dateLabel(tx.date, { day: "numeric", month: "short" }) + " · " + esc(tx.category);
    return fmt('<div class="transaction-row"><div class="transaction-main">{0}<div class="transaction-copy"><div class="transaction-name">{1}</div><div class="transaction-meta">{2}</div></div></div><span class="pill {3}">{4}</span><span class="account-label">{5}</span><span class="transaction-amount {3}">{6}{7}</span></div>',
      transactionSymbol(tx), esc(tx.description), meta, tx.type, esc(tx.type === "income" ? "Income" : tx.type === "transfer" ? "Transfer" : tx.category), esc(tx.account || "Main account"), direction, esc(money(tx.amount)));
  }
  function paymentDateStatus(item) {
    const delta = Math.round((fromDate(item.nextDate) - fromDate(today())) / 86400000);
    if (delta < 0) return { text: Math.abs(delta) + (Math.abs(delta) === 1 ? " day overdue" : " days overdue"), cls: "overdue", dueSoon: true };
    if (delta === 0) return { text: "Due today", cls: "due", dueSoon: true };
    if (delta <= 7) return { text: "Due in " + delta + (delta === 1 ? " day" : " days"), cls: "due", dueSoon: true };
    return { text: dateLabel(item.nextDate, { day: "numeric", month: "short" }), cls: "", dueSoon: false };
  }
  function renderPaymentRow(item) {
    const due = paymentDateStatus(item);
    return fmt('<div class="payment-row {0}"><div class="payment-main"><span class="payment-icon">{1}</span><div><div class="payment-name">{2}</div><div class="payment-due">{3}</div></div></div><div class="payment-right"><div class="payment-amount">{4}</div><span class="due-badge">{5}</span></div></div>',
      due.dueSoon ? "due-soon" : "", icon(CATEGORY_ICONS[item.category] || "repeat"), esc(item.name), esc((item.autoPay ? "Auto-pay on" : item.frequency) + " · " + (item.account || "Main account")), esc(money(item.amount)), esc(due.text));
  }
  function renderDashboard() {
    const key = currentMonthKey(), previousKey = previousMonthKey();
    const month = txForMonth(key), previous = txForMonth(previousKey);
    const income = sumTransactions(month, "income"), expense = sumTransactions(month, "expense");
    const previousIncome = sumTransactions(previous, "income"), previousExpense = sumTransactions(previous, "expense");
    const balance = currentBalance(), saved = db.list("goals").reduce(function (sum, goal) { return sum + goalSaved(goal); }, 0);
    const available = availableSummary();
    const savingChange = monthChange(db.list("goals").reduce(function (sum, goal) {
      return sum + (goal.contributions || []).filter(function (item) { return monthKey(item.date) === key; }).reduce(function (s, item) { return s + item.amount; }, 0);
    }, 0), db.list("goals").reduce(function (sum, goal) {
      return sum + (goal.contributions || []).filter(function (item) { return monthKey(item.date) === previousKey; }).reduce(function (s, item) { return s + item.amount; }, 0);
    }, 0));
    const stats = [
      statCard("Total balance", balance, monthChange(balance, balance - (income - expense)), "wallet-cards", false, "Across your accounts"),
      statCard("Monthly income", income, monthChange(income, previousIncome), "arrow-down-left", false, "This month"),
      statCard("Monthly expenses", expense, monthChange(expense, previousExpense, true), "arrow-up-right", false, "This month"),
      statCard("Total savings", saved, savingChange, "piggy-bank", false, "Across your goals"),
      statCard("Available to spend", available.available, availableChange(), "sparkles", true, "After planned reserves")
    ].join("");
    const categories = ["Groceries", "Shopping", "Transport", "Rent", "Entertainment", "Restaurants", "Healthcare", "Subscriptions"];
    const currentMap = spendingByCategory(month), priorMap = spendingByCategory(previous);
    const categoryCards = categories.map(function (category) {
      const amount = currentMap[category] || 0, prior = priorMap[category] || 0;
      const change = monthChange(amount, prior, true);
      const trendText = prior === 0 ? (amount === 0 ? "—" : "New") : amount === prior ? "—" : ((amount - prior) >= 0 ? "↑ " : "↓ ") + Math.abs(((amount - prior) / prior) * 100).toFixed(0) + "%";
      const trendClass = amount > prior && prior > 0 ? "negative" : amount < prior && prior > 0 ? "positive" : "";
      return fmt('<article class="category-card"><div class="category-top"><span>{0}</span><span class="category-mark">{1}</span></div><div class="category-amount"><strong>{2}</strong><span class="{3}">{4}</span></div></article>',
        esc(category), icon(CATEGORY_TONES[category] || "circle"), esc(money(amount, true)), trendClass, esc(trendText));
    }).join("");
    const recent = db.transactions().slice().sort(function (a, b) { return b.date.localeCompare(a.date); }).slice(0, 4);
    const payments = db.list("recurring").filter(function (item) { return item.status === "active"; }).slice().sort(function (a, b) { return a.nextDate.localeCompare(b.nextDate); }).slice(0, 4);
    const paymentContent = payments.length ? payments.map(renderPaymentRow).join("") : emptyState("calendar-clock", "No upcoming payments", "Your active recurring payments will show up here.");
    const txContent = recent.length ? recent.map(transactionRow).join("") : emptyState("arrow-left-right", "Nothing here yet", "Add a transaction to see your recent activity.");
    content.innerHTML = fmt('<div class="dashboard-grid"><section class="summary-grid">{0}</section><section class="cashflow-card"><div class="cashflow-heading"><div><h2>Cash flow</h2><p>Income, spending and what remains</p></div><div class="period-switch" role="group" aria-label="Cash flow time range"><button class="period-button {1}" data-period="Weekly">Week</button><button class="period-button {2}" data-period="Monthly">Month</button><button class="period-button {3}" data-period="Yearly">Year</button></div></div><div class="cashflow-total"><strong>{4}</strong><span>income this month</span></div><div class="cashflow-chart-wrap"><div class="cashflow-legend"><span class="legend-item"><i class="legend-dot"></i>Income</span><span class="legend-item"><i class="legend-dot expenses"></i>Expenses</span><span class="legend-item"><i class="legend-dot savings"></i>Net flow</span></div><canvas id="cashflow-chart" aria-label="Income and expenses over time"></canvas></div></section><section class="surface-card spend-panel"><div class="section-title"><div><h2>Spending categories</h2><p>{5} · compared with last month</p></div><button class="inline-link" data-view="analytics">View analytics</button></div><div class="category-grid">{6}</div></section><section class="surface-card transactions-panel"><div class="section-title"><div><h2>Recent transactions</h2><p>Your latest activity</p></div><button class="inline-link" data-view="transactions">View all</button></div><div class="transaction-list">{7}</div></section><section class="surface-card payments-panel"><div class="section-title"><div><h2>Upcoming payments</h2><p>Plan for what is next</p></div><button class="inline-link" data-view="recurring">Manage</button></div><div class="payment-list">{8}</div></section></div>',
      stats, ui.period === "Weekly" ? "active" : "", ui.period === "Monthly" ? "active" : "", ui.period === "Yearly" ? "active" : "",
      esc(money(income)), esc(monthLabel(key)), categoryCards, txContent, paymentContent);
    content.querySelector(".summary-grid").insertAdjacentHTML("afterend", renderAvailableCard());
    renderCashflowChart();
  }
  function emptyState(iconName, title, description, action) {
    return '<div class="empty-state"><span class="empty-icon">' + icon(iconName) + "</span><strong>" + esc(title) + "</strong><p>" + esc(description) + "</p>" + (action || "") + "</div>";
  }
  function pageHeading(title, description, buttons) {
    return fmt('<div class="page-heading"><div><h2>{0}</h2><p>{1}</p></div><div class="page-heading-actions">{2}</div></div>',
      esc(title), esc(description), buttons || "");
  }
  function allTxCategories() {
    const known = Array.from(new Set(EXPENSE_CATEGORIES.concat(INCOME_CATEGORIES, (data.categories || []).map(function (item) { return item.name; }))));
    db.transactions().forEach(function (tx) { if (tx.category && known.indexOf(tx.category) < 0) known.push(tx.category); });
    return known;
  }
  function accountNames(preferred) {
    return Array.from(new Set((data.accounts || []).concat(["Main account", "Everyday card", "Savings account", "Cash", "Other"],
      db.transactions().map(function (tx) { return tx.account; }),
      db.list("recurring").map(function (item) { return item.account; }),
      preferred || []).filter(Boolean)));
  }
  function categoriesForType(type) {
    const base = type === "income" ? INCOME_CATEGORIES : type === "transfer" ? ["Transfer"] : EXPENSE_CATEGORIES;
    if (type === "transfer") return base;
    const kind = type === "income" ? "income" : "expense";
    const custom = (data.categories || []).filter(function (item) { return item.type === kind && item.name && base.indexOf(item.name) < 0; }).map(function (item) { return item.name; });
    return base.concat(custom);
  }
  function renderTransactionTableRows() {
    const tbody = document.getElementById("transaction-rows");
    if (!tbody) return;
    let rows = db.transactions().slice();
    if (ui.txSearch) {
      const term = ui.txSearch.toLowerCase();
      rows = rows.filter(function (tx) { return [tx.description, tx.category, tx.account, tx.notes, tx.paymentMethod].join(" ").toLowerCase().includes(term); });
    }
    if (ui.txType !== "all") rows = rows.filter(function (tx) { return tx.type === ui.txType; });
    if (ui.txCategory !== "all") rows = rows.filter(function (tx) { return tx.category === ui.txCategory; });
    rows.sort(function (a, b) {
      if (ui.txSort === "date-asc") return a.date.localeCompare(b.date);
      if (ui.txSort === "amount-desc") return b.amount - a.amount;
      if (ui.txSort === "amount-asc") return a.amount - b.amount;
      return b.date.localeCompare(a.date);
    });
    const count = document.getElementById("transaction-count");
    if (count) count.textContent = rows.length + (rows.length === 1 ? " transaction" : " transactions");
    tbody.innerHTML = rows.length ? rows.map(function (tx) {
      const direction = tx.type === "income" ? "+" : tx.type === "transfer" ? "↔ " : "−";
      const typeLabel = tx.type === "income" ? "Income" : tx.type === "transfer" ? "Transfer" : "Expense";
      const categoryLabel = tx.type === "transfer" ? "Transfer to " + (tx.transferToAccount || "another account") : tx.category;
      const amountColor = tx.type === "income" ? "#28231f" : tx.type === "transfer" ? "#81776f" : "#ad302c";
      return fmt('<tr><td class="table-description">{0}</td><td>{1}</td><td>{2}</td><td>{3}</td><td>{4}</td><td class="table-amount" style="color:{5}">{6}{7}</td><td><div class="table-actions"><button class="mini-icon-button" data-action="edit-transaction" data-id="{8}" title="Edit"><i data-lucide="pencil"></i></button><button class="mini-icon-button" data-action="delete-transaction" data-id="{8}" title="Delete"><i data-lucide="trash-2"></i></button></div></td></tr>',
        esc(tx.description), esc(categoryLabel), esc(dateLabel(tx.date)), esc(tx.account || "Main account"), '<span class="pill ' + tx.type + '">' + typeLabel + "</span>", amountColor, direction, esc(money(tx.amount)), esc(tx.id));
    }).join("") : '<tr><td colspan="7">' + emptyState("search-x", "No matching transactions", "Try another search or add a new transaction.") + "</td></tr>";
    refreshIcons();
  }
  function renderTransactions() {
    const categories = allTxCategories().map(function (category) {
      return '<option value="' + esc(category) + '"' + (ui.txCategory === category ? " selected" : "") + ">" + esc(category) + "</option>";
    }).join("");
    content.innerHTML = pageHeading("Transactions", "Every deposit and expense, in one place.", "") +
      '<section class="surface-card transaction-table-panel"><div class="toolbar"><label class="search-box">' + icon("search") + '<input id="tx-search" type="search" placeholder="Search transactions" value="' + esc(ui.txSearch) + '"></label>' +
      '<select class="control" id="tx-type" aria-label="Filter by transaction type"><option value="all">All types</option><option value="income"' + (ui.txType === "income" ? " selected" : "") + '>Income</option><option value="expense"' + (ui.txType === "expense" ? " selected" : "") + '>Expenses</option><option value="transfer"' + (ui.txType === "transfer" ? " selected" : "") + '>Transfers</option></select>' +
      '<select class="control" id="tx-category" aria-label="Filter by category"><option value="all">All categories</option>' + categories + "</select>" +
      '<select class="control" id="tx-sort" aria-label="Sort transactions"><option value="date-desc"' + (ui.txSort === "date-desc" ? " selected" : "") + '>Newest first</option><option value="date-asc"' + (ui.txSort === "date-asc" ? " selected" : "") + '>Oldest first</option><option value="amount-desc"' + (ui.txSort === "amount-desc" ? " selected" : "") + '>Largest amount</option><option value="amount-asc"' + (ui.txSort === "amount-asc" ? " selected" : "") + '>Smallest amount</option></select>' +
      '<span id="transaction-count" class="account-label"></span></div><div class="table-wrap"><table class="data-table"><thead><tr><th>Description</th><th>Category</th><th>Date</th><th>Account</th><th>Type</th><th>Amount</th><th></th></tr></thead><tbody id="transaction-rows"></tbody></table></div></section>' +
      '<section class="analytics-metrics">' + metricTile("Income this month", money(sumTransactions(txForMonth(currentMonthKey()), "income"))) + metricTile("Expenses this month", money(sumTransactions(txForMonth(currentMonthKey()), "expense"))) + metricTile("Net cash flow", money(sumTransactions(txForMonth(currentMonthKey()), "income") - sumTransactions(txForMonth(currentMonthKey()), "expense"))) + "</section>";
    renderTransactionTableRows();
  }
  function metricTile(label, value) {
    return '<div class="metric-tile"><span>' + esc(label) + '</span><strong>' + esc(value) + "</strong></div>";
  }

  function getReportTransactions(report) {
    return db.transactions().filter(function (tx) { return tx.dailyReportId === report.id; });
  }
  function renderReports() {
    const reports = db.list("dailyReports").slice().sort(function (a, b) { return b.date.localeCompare(a.date); });
    const cards = reports.map(function (report) {
      const linked = getReportTransactions(report);
      const income = sumTransactions(linked, "income"), expense = sumTransactions(linked, "expense");
      const date = fromDate(report.date);
      return fmt('<article class="surface-card report-card"><div class="report-card-header"><div class="report-date"><div class="date-tile"><strong>{0}</strong><span>{1}</span></div><div><h3>{2}</h3><p>{3} entries recorded</p></div></div><div class="page-heading-actions"><button class="button button-quiet button-sm" data-action="edit-report" data-id="{4}">{5} Edit</button><button class="mini-icon-button" data-action="delete-report" data-id="{4}" title="Delete report"><i data-lucide="trash-2"></i></button></div></div><div class="report-totals"><div class="report-total positive"><span>Income</span><strong>{6}</strong></div><div class="report-total negative"><span>Expenses</span><strong>{7}</strong></div><div class="report-total"><span>Net</span><strong>{8}</strong></div></div>{9}</article>',
        date.getDate(), esc(date.toLocaleDateString("en-IN", { month: "short" })), esc(dateLabel(report.date, { weekday: "long", month: "long", day: "numeric", year: "numeric" })),
        linked.length, esc(report.id), icon("pencil"), esc(money(income)), esc(money(expense)), esc(money(income - expense)),
        report.notes ? '<p class="report-note">' + esc(report.notes) + "</p>" : "");
    }).join("");
    const expenses = sumTransactions(txForMonth(currentMonthKey()), "expense");
    const income = sumTransactions(txForMonth(currentMonthKey()), "income");
    content.innerHTML = pageHeading("Daily reports", "A quick, dated record of what came in and what went out.",
      '<button class="button button-dark" data-action="add-report">' + icon("plus") + "<span>New daily report</span></button>") +
      '<section class="analytics-metrics">' + metricTile("Today's income", money(sumTransactions(db.transactions().filter(function (tx) { return tx.date === today(); }), "income"))) +
      metricTile("Today's expenses", money(sumTransactions(db.transactions().filter(function (tx) { return tx.date === today(); }), "expense"))) + metricTile("Month to date · net", money(income - expenses)) + "</section>" +
      '<div class="section-title"><div><h2>Report history</h2><p>Edit a saved report without duplicating its transactions.</p></div><button class="inline-link" data-action="add-report">' + icon("plus") + " Add report</button></div>" +
      '<section class="report-list">' + (cards || emptyState("calendar-days", "No daily reports yet", "Create a quick daily entry to start building your history.", '<button class="button button-dark button-sm" data-action="add-report">Create a report</button>')) + "</section>";
  }

  function currentBudgetSpend(category) {
    return txForMonth(currentMonthKey()).reduce(function (sum, tx) { return sum + (tx.type === "expense" && tx.category === category ? tx.amount : 0); }, 0);
  }
  function renderBudgets() {
    const cards = db.list("budgets").map(function (budget) {
      const spent = currentBudgetSpend(budget.category), ratio = budget.amount > 0 ? spent / budget.amount : 0;
      const pct = Math.round(ratio * 100), remaining = budget.amount - spent;
      const fill = ratio >= 1 ? "over" : ratio >= .8 ? "warning" : "";
      const warning = ratio >= 1 ? "Over budget" : ratio >= .8 ? "80%+ used" : "On track";
      return fmt('<article class="surface-card budget-card"><div class="budget-card-top"><div class="budget-label"><span class="budget-icon">{0}</span><div><h3>{1}</h3><p>Monthly limit</p></div></div><div class="table-actions"><button class="mini-icon-button" data-action="edit-budget" data-id="{2}" title="Edit budget"><i data-lucide="pencil"></i></button><button class="mini-icon-button" data-action="delete-budget" data-id="{2}" title="Delete budget"><i data-lucide="trash-2"></i></button></div></div><div class="budget-amount"><strong>{3}</strong><span>of {4}</span></div><div class="progress-track"><div class="progress-fill {5}" style="width:{6}%"></div></div><div class="budget-foot"><span>{7} spent · {8}%</span><span class="{9}">{10}</span></div></article>',
        icon(CATEGORY_ICONS[budget.category] || "wallet"), esc(budget.category), esc(budget.id), esc(money(spent)), esc(money(budget.amount)), fill,
        Math.min(pct, 100), esc(money(spent)), pct, ratio >= .8 ? "budget-warning" : "", esc(remaining >= 0 ? money(remaining) + " left" : money(Math.abs(remaining)) + " over"));
    }).join("");
    const totalLimit = db.list("budgets").reduce(function (sum, item) { return sum + item.amount; }, 0);
    const totalSpent = db.list("budgets").reduce(function (sum, item) { return sum + currentBudgetSpend(item.category); }, 0);
    content.innerHTML = pageHeading("Budgets", "Set a comfortable limit for each category and track it as you go.",
      '<button class="button button-dark" data-action="add-budget">' + icon("plus") + "<span>Add budget</span></button>") +
      '<section class="analytics-metrics">' + metricTile("Budgeted this month", money(totalLimit)) + metricTile("Spent in budgeted categories", money(totalSpent)) +
      metricTile("Budget remaining", money(totalLimit - totalSpent)) + "</section>" +
      '<div class="section-title"><div><h2>Category budgets</h2><p>Progress is based on this month’s expenses.</p></div><button class="inline-link" data-action="add-budget">' + icon("plus") + " New budget</button></div>" +
      '<section class="budget-grid">' + (cards || emptyState("chart-no-axes-column-increasing", "No budgets set", "Add your first category budget to give your spending a little structure.", '<button class="button button-dark button-sm" data-action="add-budget">Add a budget</button>')) + "</section>";
  }

  function renderSavings() {
    const goals = db.list("goals").map(function (goal) {
      const saved = goalSaved(goal), pct = goal.target > 0 ? Math.round(saved / goal.target * 100) : 0;
      const recent = (goal.contributions || []).slice().sort(function (a, b) { return b.date.localeCompare(a.date); })[0];
      return fmt('<article class="surface-card goal-card"><div class="goal-card-top"><div class="goal-label"><span class="goal-icon">{0}</span><div><h3>{1}</h3><p>{2}</p></div></div><div class="table-actions"><button class="mini-icon-button" data-action="add-contribution" data-id="{3}" title="Add contribution"><i data-lucide="plus"></i></button><button class="mini-icon-button" data-action="edit-goal" data-id="{3}" title="Edit goal"><i data-lucide="pencil"></i></button><button class="mini-icon-button" data-action="delete-goal" data-id="{3}" title="Delete goal"><i data-lucide="trash-2"></i></button></div></div><div class="goal-target"><strong>{4}</strong><span>of {5}</span></div><div class="progress-track"><div class="progress-fill" style="width:{6}%"></div></div><div class="goal-remaining">{7} saved · {8}% complete</div><div class="goal-history">{9}</div></article>',
        icon("target"), esc(goal.name), esc(goal.targetDate ? "Target " + dateLabel(goal.targetDate, { month: "short", year: "numeric" }) : (goal.description || "Savings goal")),
        esc(goal.id), esc(money(saved)), esc(money(goal.target)), Math.min(pct, 100), esc(money(saved)), pct,
        recent ? "Last contribution " + esc(money(recent.amount)) + " · " + esc(dateLabel(recent.date)) : "No contributions yet");
    }).join("");
    const totalSaved = db.list("goals").reduce(function (sum, goal) { return sum + goalSaved(goal); }, 0);
    const totalTarget = db.list("goals").reduce(function (sum, goal) { return sum + Number(goal.target || 0); }, 0);
    const planned = monthlyGoalSavings();
    content.innerHTML = pageHeading("Savings goals", "Give your savings a purpose and keep the progress visible.",
      '<button class="button button-dark" data-action="add-goal">' + icon("plus") + "<span>Create a goal</span></button>") +
      '<section class="analytics-metrics">' + metricTile("Across your goals", money(totalSaved)) + metricTile("Combined target", money(totalTarget)) + metricTile("Planned monthly", money(planned)) + "</section>" +
      '<div class="section-title"><div><h2>Your goals</h2><p>Contributions are tracked separately from everyday expenses.</p></div><button class="inline-link" data-action="add-goal">' + icon("plus") + " New goal</button></div>" +
      '<section class="goal-grid">' + (goals || emptyState("target", "No savings goals yet", "Set a target and add contributions as you save.", '<button class="button button-dark button-sm" data-action="add-goal">Create a goal</button>')) + "</section>";
  }

  function accountIcon(type) {
    return type === "Savings" ? "piggy-bank" : type === "Cash" ? "banknote" : type === "Other" ? "wallet-cards" : "landmark";
  }
  function renderAccounts() {
    ensureAccountRecords(data);
    const accounts = data.accountRecords;
    const total = accounts.reduce(function (sum, account) { return sum + accountBalanceAt(account); }, 0);
    const opening = accounts.reduce(function (sum, account) { return sum + Number(account.openingBalance || 0); }, 0);
    const cards = accounts.map(function (account) {
      const balance = accountBalanceAt(account);
      return fmt('<article class="surface-card account-card"><div class="account-card-top"><div class="account-identity"><span class="account-icon">{0}</span><div><h3>{1}</h3><p>{2}</p></div></div><div class="account-actions"><button class="mini-icon-button" data-action="edit-account" data-id="{3}" title="Edit account" aria-label="Edit {1}"><i data-lucide="pencil"></i></button><button class="mini-icon-button" data-action="delete-account" data-id="{3}" title="Delete account" aria-label="Delete {1}"><i data-lucide="trash-2"></i></button></div></div><div class="account-balance"><span>Current balance</span><strong class="{4}">{5}</strong></div><div class="account-card-foot"><span>Started at {6}</span><span>Tracking since {7}</span></div></article>',
        icon(accountIcon(account.type)), esc(account.name), esc(account.type + " account"), esc(account.id), balance < 0 ? "negative" : "", esc(money(balance)),
        esc(money(account.openingBalance)), esc(dateLabel(account.balanceStartDate)));
    }).join("");
    const notes = [];
    if (data.accountAllocationNotice) notes.push("Your earlier total starting balance was assigned to " + data.accountAllocationNotice + ". Edit account balances if you want to split it differently.");
    if (data.accountTransferNotice) notes.push('Imported transfers without a destination were assigned to "Other account". Rename it to the receiving account.');
    const notice = notes.length ? '<div class="account-note">' + icon("info") + "<span>" + notes.map(esc).join("<br>") + "</span></div>" : "";
    content.innerHTML = pageHeading("Accounts", "See the balance in each account. Transactions and transfers update these totals.",
      '<button class="button button-dark" data-action="add-account">' + icon("plus") + "<span>Add account</span></button>") +
      '<section class="analytics-metrics">' + metricTile("Across your accounts", money(total)) + metricTile("Accounts", String(accounts.length)) + metricTile("Starting balances", money(opening)) + "</section>" +
      notice + '<section class="account-grid">' + (cards || emptyState("landmark", "No accounts yet", "Add your bank, savings or cash accounts to track balances here.", '<button class="button button-dark button-sm" data-action="add-account">Add an account</button>')) + "</section>";
  }

  function recurringMonthlyEquivalent(item) {
    if (item.frequency === "Weekly") return Math.round(item.amount * 52 / 12);
    if (item.frequency === "Quarterly") return Math.round(item.amount / 3);
    if (item.frequency === "Annually") return Math.round(item.amount / 12);
    return item.amount;
  }
  function renderRecurring() {
    const all = db.list("recurring").slice().sort(function (a, b) { return a.nextDate.localeCompare(b.nextDate); });
    const rows = all.map(function (item) {
      const due = paymentDateStatus(item);
      const paused = item.status !== "active";
      const history = (item.history || []).slice().sort(function (a, b) { return b.paidDate.localeCompare(a.paidDate); })[0];
      const stateText = paused ? (item.status === "canceled" ? "Canceled" : "Paused") : due.text;
      const stateClass = paused ? "paused" : due.cls;
      const nextText = paused ? item.status : "Next " + dateLabel(item.nextDate) + (history ? " · Last paid " + dateLabel(history.paidDate) : "");
      const pauseAction = item.status === "active" ? "pause-payment" : "resume-payment";
      const pauseIcon = item.status === "active" ? "pause" : "play";
      return fmt('<article class="surface-card recurring-item {0}"><div class="recurring-identity"><span class="payment-icon">{1}</span><div><h3>{2}</h3><p>{3} · {4}</p></div></div><div class="recurring-value"><strong>{5}</strong><span>{6} · {7}</span></div><div class="recurring-status"><span class="status-badge {8}">{9}</span><span class="recurring-identity"><p>{10}</p></span></div><div class="recurring-actions">{11}{16}<button class="mini-icon-button" data-action="{12}" data-id="{13}" title="{14}"><i data-lucide="{15}"></i></button><button class="mini-icon-button" data-action="edit-payment" data-id="{13}" title="Edit"><i data-lucide="pencil"></i></button><button class="mini-icon-button" data-action="delete-payment" data-id="{13}" title="Delete"><i data-lucide="trash-2"></i></button></div></article>',
        due.cls === "overdue" && !paused ? "overdue" : "", icon(CATEGORY_ICONS[item.category] || "repeat"), esc(item.name),
        esc(item.category), esc(item.autoPay ? "Auto-pay on" : "Auto-pay off"), esc(money(item.amount)), esc(item.frequency),
        esc(item.account || "Main account"), stateClass, esc(stateText), esc(nextText),
        !paused ? '<button class="button button-dark button-sm" data-action="mark-paid" data-id="' + esc(item.id) + '">' + icon("check") + "<span>Mark paid</span></button>" : "",
        pauseAction, esc(item.id), item.status === "active" ? "Pause payment" : "Resume payment", pauseIcon,
        item.status === "canceled" ? "" : '<button class="mini-icon-button" data-action="cancel-payment" data-id="' + esc(item.id) + '" title="Cancel payment"><i data-lucide="ban"></i></button>');
    }).join("");
    const totalMonthly = all.filter(function (item) { return item.status === "active"; }).reduce(function (sum, item) { return sum + recurringMonthlyEquivalent(item); }, 0);
    const activeCount = all.filter(function (item) { return item.status === "active"; }).length;
    const dueSoon = all.filter(function (item) { return item.status === "active" && paymentDateStatus(item).dueSoon; }).length;
    content.innerHTML = pageHeading("Recurring payments", "Keep automatic payments visible. A transaction is created only when you mark one paid.",
      '<button class="button button-dark" data-action="add-payment">' + icon("plus") + "<span>Add payment</span></button>") +
      '<section class="analytics-metrics">' + metricTile("Monthly equivalent", money(totalMonthly)) + metricTile("Active payments", String(activeCount)) + metricTile("Due within 7 days", String(dueSoon)) + "</section>" +
      '<div class="section-title"><div><h2>Payment schedule</h2><p>Due dates, account, auto-pay and payment history.</p></div><button class="inline-link" data-action="add-payment">' + icon("plus") + " Add payment</button></div>" +
      '<section class="recurring-list">' + (rows || emptyState("repeat-2", "No recurring payments", "Add rent, bills, subscriptions or any regular payment.", '<button class="button button-dark button-sm" data-action="add-payment">Add recurring payment</button>')) + "</section>";
  }

  function analyticsMonths() {
    const count = Number(ui.analyticsRange) || 6;
    const current = fromDate(today()), result = [];
    for (let i = count - 1; i >= 0; i--) {
      const date = new Date(current.getFullYear(), current.getMonth() - i, 1);
      const key = localDate(date).slice(0, 7);
      const txs = txForMonth(key);
      result.push({ key: key, label: date.toLocaleDateString("en-IN", { month: "short" }), income: sumTransactions(txs, "income") / 100, expense: sumTransactions(txs, "expense") / 100 });
    }
    return result;
  }
  function renderAnalytics() {
    const months = analyticsMonths();
    const current = txForMonth(currentMonthKey()), previous = txForMonth(previousMonthKey());
    const monthIncome = sumTransactions(current, "income"), monthExpense = sumTransactions(current, "expense");
    const lastIncome = sumTransactions(previous, "income"), lastExpense = sumTransactions(previous, "expense");
    const categoryMap = spendingByCategory(current);
    const categoryRows = Object.keys(categoryMap).sort(function (a, b) { return categoryMap[b] - categoryMap[a]; }).slice(0, 8);
    const maxCategory = Math.max.apply(null, categoryRows.map(function (key) { return categoryMap[key]; }).concat([1]));
    const categoriesHtml = categoryRows.length ? categoryRows.map(function (key) {
      return fmt('<div class="analytics-category-row"><span>{0}</span><div class="progress-track"><div class="progress-fill" style="width:{1}%"></div></div><strong>{2}</strong></div>',
        esc(key), Math.round(categoryMap[key] / maxCategory * 100), esc(money(categoryMap[key], true)));
    }).join("") : emptyState("chart-pie", "No spending to chart", "Expense transactions will appear here.");
    const monthsSelect = [3, 6, 12].map(function (n) { return '<option value="' + n + '"' + (Number(ui.analyticsRange) === n ? " selected" : "") + ">" + n + " months</option>"; }).join("");
    const recurringTotal = db.list("recurring").filter(function (item) { return item.status === "active"; }).reduce(function (sum, item) { return sum + recurringMonthlyEquivalent(item); }, 0);
    const net = monthIncome - monthExpense, priorNet = lastIncome - lastExpense;
    content.innerHTML = pageHeading("Analytics", "Understand your habits with a few helpful views of your cash flow.",
      '<select class="month-select" id="analytics-range" aria-label="Analytics date range">' + monthsSelect + "</select>") +
      '<section class="analytics-metrics">' + metricTile("Month to date · income", money(monthIncome)) + metricTile("Month to date · expenses", money(monthExpense)) + metricTile("Recurring · monthly equivalent", money(recurringTotal)) + "</section>" +
      '<div class="analytics-grid"><section class="surface-card analytics-card"><div class="section-title"><div><h2>Income vs expenses</h2><p>Monthly totals from your recorded transactions</p></div></div><div class="analytics-canvas"><canvas id="analytics-flow" aria-label="Monthly income compared with expenses"></canvas></div></section><section class="surface-card analytics-card"><div class="section-title"><div><h2>Category spending</h2><p>Where this month’s expenses went</p></div></div><div class="analytics-table-list">' + categoriesHtml + "</div></section></div>" +
      '<section class="analytics-lower"><article class="surface-card analytics-card"><div class="section-title"><div><h2>Daily spending</h2><p>Last two weeks</p></div></div><div class="analytics-canvas"><canvas id="analytics-daily" aria-label="Daily spending over the last two weeks"></canvas></div></article><article class="surface-card analytics-card"><div class="section-title"><div><h2>Month over month</h2><p>Current month compared with ' + esc(monthLabel(previousMonthKey())) + "</p></div></div>" +
      '<div class="analytics-table-list">' + analyticsComparison("Income", monthIncome, lastIncome) + analyticsComparison("Expenses", monthExpense, lastExpense) + analyticsComparison("Net cash flow", net, priorNet) + analyticsComparison("Highest category", Math.max.apply(null, Object.keys(categoryMap).map(function (key) { return categoryMap[key]; }).concat([0])), Math.max.apply(null, Object.keys(spendingByCategory(previous)).map(function (key) { return spendingByCategory(previous)[key]; }).concat([0]))) + "</div></article></section>";
    const flowCanvas = document.getElementById("analytics-flow");
    makeChart(flowCanvas, {
      type: "bar", data: { labels: months.map(function (item) { return item.label; }), datasets: [
        { label: "Income", data: months.map(function (item) { return item.income; }), backgroundColor: "#d7653a", borderRadius: 5, maxBarThickness: 20 },
        { label: "Expenses", data: months.map(function (item) { return item.expense; }), backgroundColor: "#f3c7ab", borderRadius: 5, maxBarThickness: 20 }
      ] }, options: chartOptions(true)
    });
    const dayLabels = [], dayValues = [];
    for (let i = 13; i >= 0; i--) {
      const date = fromDate(today()); date.setDate(date.getDate() - i);
      const key = localDate(date); const group = db.transactions().filter(function (tx) { return tx.date === key; });
      dayLabels.push(date.toLocaleDateString("en-IN", { day: "numeric", month: "short" }));
      dayValues.push(sumTransactions(group, "expense") / 100);
    }
    makeChart(document.getElementById("analytics-daily"), {
      type: "line", data: { labels: dayLabels, datasets: [{ label: "Spending", data: dayValues, borderColor: "#bc5435", backgroundColor: "rgba(188,84,53,.11)", fill: true, tension: .34, pointRadius: 2, pointBackgroundColor: "#bc5435", borderWidth: 2 }] },
      options: chartOptions(false)
    });
  }
  function analyticsComparison(label, current, previous) {
    const change = monthChange(current, previous, label === "Expenses");
    const pct = previous === 0 ? "—" : (current >= previous ? "+" : "−") + Math.abs((current - previous) / Math.abs(previous) * 100).toFixed(1) + "%";
    return '<div class="analytics-category-row"><span>' + esc(label) + '</span><span>' + esc(money(current, true)) + '</span><strong>' + esc(pct) + "</strong></div>";
  }
  function chartOptions(legend) {
    return {
      responsive: true, maintainAspectRatio: false, interaction: { intersect: false, mode: "index" },
      plugins: { legend: { display: legend, position: "bottom", labels: { usePointStyle: true, boxWidth: 7, padding: 16, color: "#81776f", font: { size: 10 } } }, tooltip: { callbacks: { label: function (ctx) { return " " + ctx.dataset.label + ": " + money(Math.round(ctx.raw * 100)); } } } },
      scales: { x: { grid: { display: false }, border: { display: false }, ticks: { color: "#958c85", font: { size: 9 }, maxTicksLimit: 8 } }, y: { beginAtZero: true, border: { display: false }, grid: { color: "#f0ece8" }, ticks: { color: "#958c85", maxTicksLimit: 5, font: { size: 9 }, callback: function (value) { return "₹" + (value >= 100000 ? (value / 100000).toFixed(1) + "L" : Math.round(value / 1000) + "k"); } } } }
    };
  }

  function field(label, name, value, type, required, full, placeholder) {
    let input;
    const attr = (required ? " required" : "");
    if (type === "select") {
      input = '<select name="' + esc(name) + '"' + attr + ">" + value + "</select>";
    } else if (type === "textarea") {
      input = '<textarea name="' + esc(name) + '" placeholder="' + esc(placeholder || "") + '"' + attr + ">" + esc(value || "") + "</textarea>";
    } else if (type === "money") {
      input = '<div class="currency-input"><span>₹</span><input name="' + esc(name) + '" type="number" min="0" step="0.01" inputmode="decimal" value="' + esc(value == null ? "" : Number(value) / 100) + '" placeholder="0.00"' + attr + "></div>";
    } else {
      input = '<input name="' + esc(name) + '" type="' + esc(type || "text") + '" value="' + esc(value || "") + '" placeholder="' + esc(placeholder || "") + '"' + attr + ">";
    }
    return '<div class="form-field' + (full ? " full" : "") + '"><label>' + esc(label) + "</label>" + input + "</div>";
  }
  function selectOptions(options, selected) {
    return options.map(function (option) {
      const value = typeof option === "string" ? option : option.value;
      const label = typeof option === "string" ? option : option.label;
      return '<option value="' + esc(value) + '"' + (String(value) === String(selected) ? " selected" : "") + ">" + esc(label) + "</option>";
    }).join("");
  }
  function openModal(title, subtitle, body, wide) {
    modalRoot.innerHTML = '<div class="modal-backdrop" data-action="backdrop-close"><section class="modal' + (wide ? " modal-wide" : "") + '" role="dialog" aria-modal="true" aria-labelledby="modal-title"><div class="modal-head"><div><h2 id="modal-title">' + esc(title) + '</h2><p>' + esc(subtitle || "") + '</p></div><button class="modal-close" type="button" data-action="close-modal" aria-label="Close">' + icon("x") + "</button></div>" + body + "</section></div>";
    refreshIcons();
    const first = modalRoot.querySelector("input,select,textarea,button");
    if (first) first.focus();
  }
  function closeModal() { modalRoot.innerHTML = ""; }
  function categorySelect(type, selected) {
    return selectOptions(categoriesForType(type), selected);
  }
  function openTransactionForm(tx) {
    const edit = Boolean(tx);
    const current = tx || { type: "expense", description: "", amount: "", category: "Groceries", account: "Main account", transferToAccount: "", date: today(), paymentMethod: "UPI", notes: "" };
    const body = '<form data-form="transaction" data-id="' + esc(current.id || "") + '"><div class="form-grid">' +
      field("Description", "description", current.description, "text", true, true, "e.g. Weekly groceries") +
      field("Amount", "amount", current.amount, "money", true) +
      field("Type", "type", '<option value="expense"' + (current.type === "expense" ? " selected" : "") + '>Expense</option><option value="income"' + (current.type === "income" ? " selected" : "") + '>Income</option><option value="transfer"' + (current.type === "transfer" ? " selected" : "") + '>Transfer</option>', "select", true) +
      field("Category", "category", categorySelect(current.type, current.category), "select", true) +
      field("Account", "account", selectOptions(accountNames(current.account), current.account || accountNames()[0]), "select", true) +
      '<div class="form-field full" data-transfer-fields style="display:' + (current.type === "transfer" ? "grid" : "none") + '"><label>Destination account</label><select name="transferToAccount"' + (current.type === "transfer" ? " required" : "") + '>' + selectOptions(accountNames(current.transferToAccount), current.transferToAccount) + "</select></div>" +
      field("Date", "date", current.date, "date", true) +
      field("Payment method", "paymentMethod", selectOptions(["UPI", "Card", "Bank transfer", "Cash", "Direct debit", "Other"], current.paymentMethod || "UPI"), "select", true) +
      field("Notes", "notes", current.notes, "textarea", false, true, "Add a note if you like") +
      '</div><div class="modal-actions"><button class="button button-quiet" type="button" data-action="close-modal">Cancel</button><button class="button button-dark" type="submit">' + icon(edit ? "check" : "plus") + "<span>" + (edit ? "Save changes" : "Add transaction") + "</span></button></div></form>";
    openModal(edit ? "Edit transaction" : "Add a transaction", "Your account balance updates from the records you save.", body);
  }
  function openBudgetForm(budget) {
    const edit = Boolean(budget);
    const selected = budget ? budget.category : "";
    const available = categoriesForType("expense").filter(function (category) { return category === selected || !db.list("budgets").some(function (x) { return x.category === category; }); });
    const body = '<form data-form="budget" data-id="' + esc(budget ? budget.id : "") + '"><div class="form-grid">' +
      field("Category", "category", selectOptions(available, selected || available[0]), "select", true, true) +
      field("Monthly limit", "amount", budget ? budget.amount : "", "money", true, true) +
      '</div><div class="modal-actions"><button class="button button-quiet" type="button" data-action="close-modal">Cancel</button><button class="button button-dark" type="submit">' + icon("check") + "<span>" + (edit ? "Save budget" : "Create budget") + "</span></button></div></form>";
    openModal(edit ? "Edit category budget" : "Create a budget", "Set a monthly limit. Spending is calculated from expense transactions.", body);
  }
  function openGoalForm(goal) {
    const edit = Boolean(goal);
    const body = '<form data-form="goal" data-id="' + esc(goal ? goal.id : "") + '"><div class="form-grid">' +
      field("Goal name", "name", goal ? goal.name : "", "text", true, true, "e.g. Emergency fund") +
      field("Target amount", "target", goal ? goal.target : "", "money", true) +
      field("Target date", "targetDate", goal ? goal.targetDate : "", "date", false) +
      field("Planned monthly allocation", "monthlyAllocation", goal ? goal.monthlyAllocation : "", "money", false) +
      field("Description", "description", goal ? goal.description : "", "textarea", false, true, "What are you saving for?") +
      '</div><div class="modal-actions"><button class="button button-quiet" type="button" data-action="close-modal">Cancel</button><button class="button button-dark" type="submit">' + icon("check") + "<span>" + (edit ? "Save goal" : "Create goal") + "</span></button></div></form>";
    openModal(edit ? "Edit savings goal" : "Create a savings goal", "Contributions stay separate from expense totals.", body);
  }
  function openContributionForm(goal) {
    const body = '<form data-form="contribution" data-id="' + esc(goal.id) + '"><div class="form-grid">' +
      field("Contribution amount", "amount", "", "money", true, true) +
      field("Date", "date", today(), "date", true) +
      field("Note", "note", "", "text", false, true, "Optional note") +
      '</div><div class="modal-actions"><button class="button button-quiet" type="button" data-action="close-modal">Cancel</button><button class="button button-dark" type="submit">' + icon("plus") + "<span>Add contribution</span></button></div></form>";
    openModal("Add to " + goal.name, "This updates goal progress without counting as an expense.", body);
  }
  function openRecurringForm(payment) {
    const edit = Boolean(payment);
    const item = payment || { name: "", amount: "", category: "Rent", frequency: "Monthly", nextDate: today(), account: "Main account", autoPay: false, status: "active" };
    const body = '<form data-form="recurring" data-id="' + esc(item.id || "") + '"><div class="form-grid">' +
      field("Payment name", "name", item.name, "text", true, true, "e.g. Internet") +
      field("Amount", "amount", item.amount, "money", true) +
      field("Category", "category", selectOptions(categoriesForType("expense"), item.category), "select", true) +
      field("Frequency", "frequency", selectOptions(["Weekly", "Monthly", "Quarterly", "Annually"], item.frequency), "select", true) +
      field("Next payment date", "nextDate", item.nextDate, "date", true) +
      field("Payment account", "account", selectOptions(accountNames(item.account), item.account || accountNames()[0]), "select", true) +
      '<div class="form-field full"><label><input name="autoPay" type="checkbox"' + (item.autoPay ? " checked" : "") + '> Auto-pay is enabled</label></div>' +
      '</div><div class="modal-actions"><button class="button button-quiet" type="button" data-action="close-modal">Cancel</button><button class="button button-dark" type="submit">' + icon("check") + "<span>" + (edit ? "Save payment" : "Add payment") + "</span></button></div></form>";
    openModal(edit ? "Edit recurring payment" : "Add recurring payment", "Payments are never added to transactions until you mark them paid.", body);
  }
  function nextDate(dateString, frequency) {
    const date = fromDate(dateString);
    if (frequency === "Weekly") date.setDate(date.getDate() + 7);
    else {
      const step = frequency === "Quarterly" ? 3 : frequency === "Annually" ? 12 : 1;
      const day = date.getDate(); date.setDate(1); date.setMonth(date.getMonth() + step);
      date.setDate(Math.min(day, new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate()));
    }
    return localDate(date);
  }
  function advanceUntilFuture(date, frequency) {
    let value = date;
    let guard = 0;
    while (value <= today() && guard < 120) { value = nextDate(value, frequency); guard++; }
    return value;
  }
  function markPaymentPaid(payment) {
    if (isRecurringPaid(payment, payment.nextDate)) { toast("This scheduled payment is already marked paid.", "error"); return; }
    const scheduledDate = payment.nextDate;
    const transaction = {
      id: uid("tx"), description: payment.name, amount: payment.amount, type: "expense", category: payment.category,
      account: payment.account || "Main account", date: today(), paymentMethod: payment.autoPay ? "Direct debit" : "Bank transfer",
      notes: "Recurring payment · scheduled " + dateLabel(scheduledDate), recurringPaymentId: payment.id
    };
    db.add("transactions", transaction);
    payment.history = (payment.history || []).concat([{ id: uid("paid"), scheduledDate: scheduledDate, paidDate: today(), amount: payment.amount, transactionId: transaction.id }]);
    payment.nextDate = advanceUntilFuture(nextDate(scheduledDate, payment.frequency), payment.frequency);
    db.update("recurring", payment.id, { history: payment.history, nextDate: payment.nextDate });
    toast(payment.name + " marked paid and added to transactions.");
    render();
  }
  function openDailyReportForm(report) {
    const editing = Boolean(report);
    const linked = report ? getReportTransactions(report) : [];
    const income = linked.find(function (tx) { return tx.type === "income"; });
    const expenseItems = linked.filter(function (tx) { return tx.type === "expense"; });
    const body = '<form data-form="report" data-id="' + esc(report ? report.id : "") + '"><div class="form-grid">' +
      field("Report date", "date", report ? report.date : today(), "date", true, true) +
      field("Income amount (optional)", "incomeAmount", income ? income.amount : "", "money", false) +
      field("Income description", "incomeDescription", income ? income.description : "", "text", false, false, "e.g. Salary received") +
      field("Income category", "incomeCategory", selectOptions(INCOME_CATEGORIES, income ? income.category : "Other income"), "select", false, true) +
      '</div><div class="form-section-head"><span>Expenses</span><button class="inline-link" type="button" data-action="add-expense-line">' + icon("plus") + ' Add expense</button></div><div class="line-items" id="daily-expenses">' +
      (expenseItems.length ? expenseItems.map(dailyExpenseRow).join("") : dailyExpenseRow()) +
      '</div><div class="form-grid" style="margin-top:12px">' + field("Notes", "notes", report ? report.notes : "", "textarea", false, true, "A short note about the day") +
      '</div><div class="modal-actions"><button class="button button-quiet" type="button" data-action="close-modal">Cancel</button><button class="button button-dark" type="submit">' + icon("check") + "<span>" + (editing ? "Save report" : "Save daily report") + "</span></button></div></form>";
    openModal(editing ? "Edit daily report" : "Quick daily report", "A report saves its entries as one group. Editing replaces those entries in place.", body, true);
  }
  function dailyExpenseRow(tx) {
    const categories = selectOptions(categoriesForType("expense"), tx ? tx.category : "Groceries");
    return '<div class="line-item daily-expense-row"><input class="line-description" name="expenseDescription" aria-label="Expense description" placeholder="Expense name" value="' + esc(tx ? tx.description : "") + '">' +
      '<input class="line-amount" name="expenseAmount" type="number" min="0" step="0.01" inputmode="decimal" aria-label="Expense amount" placeholder="Amount" value="' + esc(tx ? Number(tx.amount) / 100 : "") + '">' +
      '<select class="line-category" name="expenseCategory" aria-label="Expense category">' + categories + "</select>" +
      '<button class="line-remove" type="button" data-action="remove-expense-line" aria-label="Remove expense">' + icon("x") + "</button></div>";
  }
  function openAccountForm(account) {
    const current = account || { name: "", type: "Bank", openingBalance: 0, balanceStartDate: today() };
    const body = '<form data-form="account" data-id="' + esc(current.id || "") + '"><div class="form-grid">' +
      field("Account name", "name", current.name, "text", true, true, "e.g. Everyday bank") +
      field("Account type", "type", selectOptions(ACCOUNT_TYPES, current.type || "Bank"), "select", true) +
      field("Starting balance", "openingBalance", current.openingBalance, "money", true) +
      field("Start tracking from", "balanceStartDate", current.balanceStartDate || today(), "date", true, true) +
      '</div><p class="form-note">The starting balance is the amount before transactions dated on or after the tracking date. Income, expenses and transfers then update this account automatically.</p><div class="modal-actions"><button class="button button-quiet" type="button" data-action="close-modal">Cancel</button><button class="button button-dark" type="submit">' + icon("check") + "<span>" + (account ? "Save account" : "Add account") + "</span></button></div></form>";
    openModal(account ? "Edit account" : "Add an account", "Track a bank, savings or cash balance on this device.", body);
  }
  function openBalanceSettings() {
    const body = '<form data-form="balance"><div class="form-grid">' +
      field("Total starting balance", "openingBalance", data.openingBalance, "money", true, true) +
      field("Other reserved expenses", "reserved", data.reserved, "money", true, true) +
      '</div><p class="form-note">The starting balance total is split across your accounts. Changing it adjusts the first account in the Accounts tab. Transactions then update each account separately.</p><div class="modal-actions"><button class="button button-quiet" type="button" data-action="close-modal">Cancel</button><button class="button button-dark" type="submit">' + icon("check") + "<span>Save balances</span></button></div></form>";
    openModal("Available to spend", "Set the starting balance and other reserved expenses.", body);
  }
  function openAvailablePanel() {
    const summary = availableSummary();
    const body = '<div class="available-main"><span>Available after planned reserves</span><strong>' + esc(money(summary.available)) + '</strong></div><div class="available-breakdown">' +
      availableLine("Actual account balance", summary.balance) + availableLine("Upcoming obligations", -summary.obligations) +
      availableLine("Planned savings allocation", -summary.planned) + availableLine("Other reserved expenses", -summary.reserved) +
      '</div><div class="available-daily"><span>Suggested per day · ' + summary.daysLeft + ' days left this month</span><strong>' + esc(money(summary.daily)) + '</strong></div>' +
      '<div class="modal-actions"><button class="button button-quiet" data-action="close-modal">Done</button><button class="button button-dark" data-action="edit-balances">Edit balance & reserves</button></div>';
    openModal("Available to spend", "Actual money and planned reserves are shown separately.", body);
  }
  function availableLine(label, amount) {
    return '<div class="available-line"><span>' + esc(label) + '</span><strong>' + (amount < 0 ? "−" : "") + esc(money(Math.abs(amount))) + "</strong></div>";
  }
  function exportData() {
    const blob = new Blob([escapeJSON(data)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a"); link.href = url; link.download = "moneykey-finances-" + today() + ".json";
    document.body.appendChild(link); link.click(); link.remove(); URL.revokeObjectURL(url);
    toast("Your financial data was exported.");
  }
  function importData(file) {
    const reader = new FileReader();
    reader.onload = function () {
      try {
        importDataText(String(reader.result || ""));
      } catch (error) { toast("That file could not be imported. Choose a MoneyKey JSON export.", "error"); }
    };
    reader.readAsText(file);
  }
  function importDataText(text) {
    try {
      const incoming = adaptMoneyKeyExport(JSON.parse(String(text || "")));
      if (!Array.isArray(incoming.transactions) || !Array.isArray(incoming.goals)) throw new Error("Invalid data file");
      data = incoming; persist(); closeModal(); render(); toast("Financial data imported.");
    } catch (error) {
      toast("That data could not be imported. Check that it is a valid MoneyKey JSON export.", "error");
    }
  }
  function openDataMenu() {
    const body = '<div class="data-options-grid"><article class="option-tile"><h3>Export your data</h3><p>Download transactions, budgets, recurring payments and savings as a JSON file.</p><button class="button button-quiet button-sm" data-action="export">' + icon("download") + "<span>Download JSON</span></button></article>" +
      '<article class="option-tile"><h3>Import a backup</h3><p>Load a MoneyKey JSON backup into this browser. This replaces the current workspace.</p><button class="button button-quiet button-sm" data-action="import">' + icon("upload") + "<span>Choose JSON</span></button></article>" +
      '<article class="option-tile"><h3>Paste a JSON export</h3><p>Paste an export to import it directly into this browser.</p><textarea id="import-json-text" rows="5" placeholder="Paste JSON here"></textarea><button class="button button-quiet button-sm" data-action="import-pasted">' + icon("upload") + "<span>Import pasted JSON</span></button></article>" +
      '<article class="option-tile"><h3>Set balance and reserves</h3><p>Update the starting balance used for account and available-to-spend calculations.</p><button class="button button-quiet button-sm" data-action="edit-balances">' + icon("sliders-horizontal") + "<span>Edit balances</span></button></article>" +
      '<article class="option-tile"><h3>Clear workspace</h3><p>Remove all locally saved transactions, budgets, goals, payments, balances and reports.</p><button class="button button-danger button-sm" data-action="clear-data">' + icon("eraser") + "<span>Clear all data</span></button></article></div>";
    openModal("Data & workspace", "Everything is stored locally in this browser unless you export it.", body, true);
  }
  function renderAvailableCard() {
    const summary = availableSummary();
    return fmt('<section class="surface-card available-card"><div class="section-title"><div><h2>Available to spend</h2><p>Balance, obligations and plans at a glance</p></div><button class="text-button" data-action="view-available">Details</button></div><div class="available-main"><span>After planned reserves</span><strong>{0}</strong></div><div class="available-breakdown">{1}{2}{3}{4}</div><div class="available-daily"><span>Suggested daily limit · {5} days left</span><strong>{6}</strong></div><div style="text-align:right;margin-top:10px"><button class="text-button" data-action="edit-balances">Edit balance & reserves</button></div></section>',
      esc(money(summary.available)), availableLine("Actual account balance", summary.balance), availableLine("Upcoming payments", -summary.obligations),
      availableLine("Planned savings", -summary.planned), availableLine("Other reserved", -summary.reserved), summary.daysLeft, esc(money(summary.daily)));
  }

  function handleFormSubmit(form) {
    const formType = form.dataset.form, id = form.dataset.id;
    const values = new FormData(form);
    if (formType === "account") {
      const name = String(values.get("name") || "").trim();
      const type = ACCOUNT_TYPES.indexOf(values.get("type")) >= 0 ? values.get("type") : "Bank";
      const openingBalance = parseMoney(values.get("openingBalance"));
      const balanceStartDate = String(values.get("balanceStartDate") || "");
      const duplicate = data.accountRecords.find(function (item) { return item.name.toLowerCase() === name.toLowerCase() && item.id !== id; });
      if (!name || openingBalance === null || !balanceStartDate) { toast("Enter an account name, starting balance and tracking date.", "error"); return; }
      if (duplicate) { toast("An account with that name already exists.", "error"); return; }
      const record = { id: id || uid("account"), name: name, type: type, openingBalance: openingBalance, balanceStartDate: balanceStartDate };
      if (id) {
        const current = db.get("accountRecords", id);
        if (!current) { toast("That account could not be found.", "error"); return; }
        if (current.name !== name) {
          data.accounts = data.accounts.map(function (accountName) { return accountName === current.name ? name : accountName; });
          data.transactions.forEach(function (tx) {
            if (tx.account === current.name) tx.account = name;
            if (tx.transferToAccount === current.name) tx.transferToAccount = name;
          });
          data.recurring.forEach(function (item) { if (item.account === current.name) item.account = name; });
        if (data.accountAllocationNotice === current.name) data.accountAllocationNotice = name;
        if (current.name === "Other account") data.accountTransferNotice = false;
        }
        const index = data.accountRecords.findIndex(function (item) { return item.id === id; });
        data.accountRecords[index] = record;
        if (openingBalance !== current.openingBalance) data.accountAllocationNotice = "";
      } else {
        data.accountRecords.push(record);
      }
      ensureAccountRecords(data);
      persist(); closeModal(); render(); toast(id ? "Account updated." : "Account added."); return;
    }
    if (formType === "transaction") {
      const amount = parseMoney(values.get("amount"));
      if (amount === null || amount <= 0) { toast("Enter an amount greater than zero.", "error"); return; }
      const record = {
        description: String(values.get("description") || "").trim(), amount: amount, type: values.get("type"),
        category: values.get("category"), account: values.get("account"), date: values.get("date"),
        transferToAccount: values.get("transferToAccount") || "", paymentMethod: values.get("paymentMethod"), notes: String(values.get("notes") || "").trim()
      };
      if (!record.description || !record.date || (record.type === "transfer" && (!record.transferToAccount || record.transferToAccount === record.account))) {
        toast(record.type === "transfer" ? "Choose a different destination account." : "Add a description and date.", "error"); return;
      }
      if (id) { db.update("transactions", id, record); toast("Transaction updated."); }
      else { record.id = uid("tx"); record.dailyReportId = ""; db.add("transactions", record); toast("Transaction added."); }
      closeModal(); render(); return;
    }
    if (formType === "budget") {
      const amount = parseMoney(values.get("amount"));
      if (!amount || amount <= 0) { toast("Enter a monthly limit greater than zero.", "error"); return; }
      const existing = db.list("budgets").find(function (item) { return item.category === values.get("category") && item.id !== id; });
      if (existing && !id) { db.update("budgets", existing.id, { amount: amount }); toast("Budget updated for " + existing.category + "."); }
      else if (id) { db.update("budgets", id, { category: values.get("category"), amount: amount }); toast("Budget updated."); }
      else { db.add("budgets", { id: uid("budget"), category: values.get("category"), amount: amount }); toast("Budget created."); }
      closeModal(); render(); return;
    }
    if (formType === "goal") {
      const target = parseMoney(values.get("target"));
      const planned = parseMoney(values.get("monthlyAllocation")) || 0;
      const record = { name: String(values.get("name") || "").trim(), target: target, targetDate: values.get("targetDate") || "", description: String(values.get("description") || "").trim(), monthlyAllocation: planned };
      if (!record.name || target === null || target <= 0) { toast("Add a name and target greater than zero.", "error"); return; }
      if (id) { db.update("goals", id, record); toast("Savings goal updated."); }
      else { record.id = uid("goal"); record.contributions = []; db.add("goals", record); toast("Savings goal created."); }
      closeModal(); render(); return;
    }
    if (formType === "contribution") {
      const goal = db.get("goals", id), amount = parseMoney(values.get("amount"));
      if (!goal || amount === null || amount <= 0) { toast("Enter a contribution greater than zero.", "error"); return; }
      goal.contributions = (goal.contributions || []).concat([{ id: uid("contrib"), amount: amount, date: values.get("date"), note: String(values.get("note") || "").trim() }]);
      db.update("goals", id, { contributions: goal.contributions }); closeModal(); render(); toast("Savings contribution added."); return;
    }
    if (formType === "recurring") {
      const amount = parseMoney(values.get("amount"));
      const record = { name: String(values.get("name") || "").trim(), amount: amount, category: values.get("category"), frequency: values.get("frequency"), nextDate: values.get("nextDate"), account: values.get("account"), autoPay: values.get("autoPay") === "on", status: "active" };
      if (!record.name || amount === null || amount <= 0 || !record.nextDate) { toast("Complete the payment details and enter an amount greater than zero.", "error"); return; }
      if (id) { const current = db.get("recurring", id); db.update("recurring", id, Object.assign(record, { history: current.history || [], status: current.status || "active" })); toast("Recurring payment updated."); }
      else { record.id = uid("pay"); record.history = []; db.add("recurring", record); toast("Recurring payment added."); }
      closeModal(); render(); return;
    }
    if (formType === "balance") {
      const opening = parseMoney(values.get("openingBalance")), reserved = parseMoney(values.get("reserved"));
      if (opening === null || reserved === null) { toast("Enter valid balance and reserve amounts.", "error"); return; }
      ensureAccountRecords(data);
      const difference = opening - data.openingBalance;
      if (!data.accountRecords.length && opening > 0) {
        data.accountRecords.push({ id: uid("account"), name: "Main account", type: "Bank", openingBalance: opening, balanceStartDate: today() });
      } else if (difference > 0) {
        data.accountRecords[0].openingBalance += difference;
      } else if (difference < 0) {
        let amountToRemove = Math.abs(difference);
        data.accountRecords.forEach(function (account) {
          const reduction = Math.min(Number(account.openingBalance) || 0, amountToRemove);
          account.openingBalance -= reduction;
          amountToRemove -= reduction;
        });
      }
      data.openingBalance = opening; data.reserved = reserved; data.accountAllocationNotice = "";
      ensureAccountRecords(data); persist();
      closeModal(); render(); toast("Balance and reserves updated."); return;
    }
    if (formType === "report") {
      const reportId = id || uid("report"), date = values.get("date");
      if (!date) { toast("Choose a report date.", "error"); return; }
      const newTx = [];
      const incomeAmount = values.get("incomeAmount") ? parseMoney(values.get("incomeAmount")) : 0;
      const incomeDescription = String(values.get("incomeDescription") || "").trim();
      if (incomeAmount > 0) newTx.push({ id: uid("tx"), description: incomeDescription || "Daily income", amount: incomeAmount, type: "income", category: values.get("incomeCategory") || "Other income", account: "Main account", date: date, paymentMethod: "UPI", notes: "", dailyReportId: reportId });
      const rows = Array.from(form.querySelectorAll(".daily-expense-row"));
      rows.forEach(function (row) {
        const desc = String(row.querySelector('[name="expenseDescription"]').value || "").trim();
        const amount = parseMoney(row.querySelector('[name="expenseAmount"]').value);
        const category = row.querySelector('[name="expenseCategory"]').value;
        if (desc && amount > 0) newTx.push({ id: uid("tx"), description: desc, amount: amount, type: "expense", category: category, account: "Main account", date: date, paymentMethod: "UPI", notes: "", dailyReportId: reportId });
      });
      if (!newTx.length) { toast("Add at least one income or expense entry.", "error"); return; }
      if (id) data.transactions = data.transactions.filter(function (tx) { return tx.dailyReportId !== id; });
      const report = { id: reportId, date: date, notes: String(values.get("notes") || "").trim() };
      if (id) db.update("dailyReports", id, report); else db.add("dailyReports", report);
      data.transactions = data.transactions.concat(newTx);
      ensureAccountRecords(data); persist();
      closeModal(); render(); toast(id ? "Daily report updated without duplicating entries." : "Daily report saved."); return;
    }
  }

  document.addEventListener("click", function (event) {
    const viewButton = event.target.closest("[data-view]");
    if (viewButton) { changeView(viewButton.dataset.view); return; }
    const viewLink = event.target.closest("[data-view-link]");
    if (viewLink) { event.preventDefault(); changeView(viewLink.dataset.viewLink); return; }
    const periodButton = event.target.closest("[data-period]");
    if (periodButton) { ui.period = periodButton.dataset.period; destroyCharts(); renderDashboard(); refreshIcons(); return; }
    const actionButton = event.target.closest("[data-action]");
    if (!actionButton) return;
    const action = actionButton.dataset.action, id = actionButton.dataset.id;
    if (action === "backdrop-close" && event.target === actionButton) { closeModal(); return; }
    if (action === "close-modal") { closeModal(); return; }
    if (action === "add-account") { openAccountForm(); return; }
    if (action === "edit-account") { const account = db.get("accountRecords", id); if (account) openAccountForm(account); return; }
    if (action === "delete-account") {
      const account = db.get("accountRecords", id);
      if (!account) return;
      const inUse = data.transactions.some(function (tx) { return tx.account === account.name || tx.transferToAccount === account.name; }) || data.recurring.some(function (item) { return item.account === account.name; });
      if (inUse) { toast("This account is used by saved activity. Change those records before deleting it.", "error"); return; }
      if (window.confirm("Delete " + account.name + " and its starting balance of " + money(account.openingBalance) + "?")) {
        data.accountRecords = data.accountRecords.filter(function (item) { return item.id !== id; });
        data.accounts = data.accounts.filter(function (name) { return name !== account.name; });
        data.openingBalance = data.accountRecords.reduce(function (sum, item) { return sum + Number(item.openingBalance || 0); }, 0);
        ensureAccountRecords(data); persist(); render(); toast("Account deleted.");
      }
      return;
    }
    if (action === "add-transaction") { openTransactionForm(); return; }
    if (action === "edit-transaction") { const tx = db.get("transactions", id); if (tx) openTransactionForm(tx); return; }
    if (action === "delete-transaction") { if (window.confirm("Delete this transaction? This also changes your calculated balances.")) { db.remove("transactions", id); render(); toast("Transaction deleted."); } return; }
    if (action === "add-report") { openDailyReportForm(); return; }
    if (action === "edit-report") { const report = db.get("dailyReports", id); if (report) openDailyReportForm(report); return; }
    if (action === "delete-report") {
      if (window.confirm("Delete this daily report and its linked entries?")) {
        data.transactions = data.transactions.filter(function (tx) { return tx.dailyReportId !== id; });
        db.remove("dailyReports", id); render(); toast("Daily report and linked entries deleted.");
      }
      return;
    }
    if (action === "add-expense-line") { const lines = document.getElementById("daily-expenses"); if (lines) { lines.insertAdjacentHTML("beforeend", dailyExpenseRow()); refreshIcons(); } return; }
    if (action === "remove-expense-line") { const rows = document.querySelectorAll(".daily-expense-row"); if (rows.length > 1) actionButton.closest(".daily-expense-row").remove(); else { actionButton.closest(".daily-expense-row").querySelectorAll("input").forEach(function (input) { input.value = ""; }); } return; }
    if (action === "add-budget") { openBudgetForm(); return; }
    if (action === "edit-budget") { const budget = db.get("budgets", id); if (budget) openBudgetForm(budget); return; }
    if (action === "delete-budget") { if (window.confirm("Delete this category budget?")) { db.remove("budgets", id); render(); toast("Budget deleted."); } return; }
    if (action === "add-goal") { openGoalForm(); return; }
    if (action === "edit-goal") { const goal = db.get("goals", id); if (goal) openGoalForm(goal); return; }
    if (action === "add-contribution") { const goal = db.get("goals", id); if (goal) openContributionForm(goal); return; }
    if (action === "delete-goal") { if (window.confirm("Delete this goal and its contribution history?")) { db.remove("goals", id); render(); toast("Savings goal deleted."); } return; }
    if (action === "add-payment") { openRecurringForm(); return; }
    if (action === "edit-payment") { const payment = db.get("recurring", id); if (payment) openRecurringForm(payment); return; }
    if (action === "delete-payment") { if (window.confirm("Delete this recurring payment and its payment history?")) { db.remove("recurring", id); render(); toast("Recurring payment deleted."); } return; }
    if (action === "mark-paid") { const payment = db.get("recurring", id); if (payment) markPaymentPaid(payment); return; }
    if (action === "pause-payment") { db.update("recurring", id, { status: "paused" }); render(); toast("Recurring payment paused."); return; }
    if (action === "cancel-payment") { db.update("recurring", id, { status: "canceled" }); render(); toast("Recurring payment canceled."); return; }
    if (action === "resume-payment") { db.update("recurring", id, { status: "active" }); render(); toast("Recurring payment resumed."); return; }
    if (action === "export") { closeModal(); exportData(); return; }
    if (action === "import") { closeModal(); document.getElementById("import-file").click(); return; }
    if (action === "import-pasted") {
      const pasted = document.getElementById("import-json-text");
      if (!pasted || !pasted.value.trim()) { toast("Paste a JSON export first.", "error"); return; }
      importDataText(pasted.value); return;
    }
    if (action === "data-menu" || action === "profile") { openDataMenu(); return; }
    if (action === "edit-balances") { closeModal(); openBalanceSettings(); return; }
    if (action === "view-available") { openAvailablePanel(); return; }
    if (action === "clear-data") {
      if (window.confirm("Clear all locally saved financial data? This cannot be undone unless you exported a backup.")) {
        data = createEmptyData();
        persist(); closeModal(); changeView("dashboard"); toast("Your empty workspace is ready.");
      }
      return;
    }
    if (action === "notifications") {
      const items = db.list("recurring").filter(function (item) { return item.status === "active"; }).sort(function (a,b) { return a.nextDate.localeCompare(b.nextDate); });
      if (!items.length) toast("No upcoming payment reminders.");
      else { changeView("recurring"); toast(items.filter(function (item) { return paymentDateStatus(item).dueSoon; }).length + " payments are due within seven days."); }
      return;
    }
    if (action === "mobile-menu") { const menu = document.querySelector(".main-nav"); menu.classList.toggle("open"); return; }
  });
  document.addEventListener("submit", function (event) {
    const form = event.target.closest("form[data-form]");
    if (!form) return;
    event.preventDefault(); handleFormSubmit(form);
  });
  document.addEventListener("change", function (event) {
    const target = event.target;
    if (target.id === "tx-type") { ui.txType = target.value; renderTransactionTableRows(); }
    if (target.id === "tx-category") { ui.txCategory = target.value; renderTransactionTableRows(); }
    if (target.id === "tx-sort") { ui.txSort = target.value; renderTransactionTableRows(); }
    if (target.id === "analytics-range") { ui.analyticsRange = target.value; destroyCharts(); renderAnalytics(); refreshIcons(); }
    if (target.name === "type" && target.closest('form[data-form="transaction"]')) {
      const category = target.form.querySelector('[name="category"]');
      const current = category.value;
      category.innerHTML = categorySelect(target.value, categoriesForType(target.value).includes(current) ? current : undefined);
      const transferFields = target.form.querySelector("[data-transfer-fields]");
      const destination = target.form.querySelector('[name="transferToAccount"]');
      if (transferFields) transferFields.style.display = target.value === "transfer" ? "grid" : "none";
      if (destination) destination.required = target.value === "transfer";
    }
  });
  document.addEventListener("input", function (event) {
    if (event.target.id === "tx-search") { ui.txSearch = event.target.value; renderTransactionTableRows(); }
  });
  document.getElementById("import-file").addEventListener("change", function (event) {
    const file = event.target.files && event.target.files[0];
    if (file) importData(file);
    event.target.value = "";
  });
  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && modalRoot.firstElementChild) closeModal();
  });

  const PIN_SALT_HEX = "9f528f149c7aa1967778ce8d65cd2dc6";
  const PIN_HASH_HEX = "1ba304df9545cc35932ebd81c2ca3864d43eabe43f583f63d843f79ae364d589";
  const PIN_UNLOCK_KEY = "moneykey-pin-unlock-until-v1";
  const PIN_UNLOCK_DURATION_MS = 10 * 60 * 1000;
  let pinUnlockDeadline = 0;
  let pinTimerInterval = 0;
  function hexBytes(hex) {
    const bytes = new Uint8Array(hex.length / 2);
    for (let i = 0; i < bytes.length; i += 1) bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
    return bytes;
  }
  async function matchesAppPin(pin) {
    const key = await window.crypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveBits"]);
    const derived = await window.crypto.subtle.deriveBits({
      name: "PBKDF2", salt: hexBytes(PIN_SALT_HEX), iterations: 200000, hash: "SHA-256"
    }, key, 256);
    const actual = Array.from(new Uint8Array(derived)).map(function (byte) { return byte.toString(16).padStart(2, "0"); }).join("");
    let difference = 0;
    for (let i = 0; i < PIN_HASH_HEX.length; i += 1) difference |= actual.charCodeAt(i) ^ PIN_HASH_HEX.charCodeAt(i);
    return difference === 0;
  }
  function savedPinDeadline() {
    try { return Number(window.sessionStorage.getItem(PIN_UNLOCK_KEY)) || 0; }
    catch (error) { return 0; }
  }
  function storePinDeadline(deadline) {
    try { window.sessionStorage.setItem(PIN_UNLOCK_KEY, String(deadline)); }
    catch (error) {}
  }
  function clearPinDeadline() {
    try { window.sessionStorage.removeItem(PIN_UNLOCK_KEY); }
    catch (error) {}
  }
  function lockApp() {
    clearPinDeadline();
    pinUnlockDeadline = 0;
    if (pinTimerInterval) window.clearInterval(pinTimerInterval);
    pinTimerInterval = 0;
    closeModal();
    document.body.classList.add("pin-locked");
    const input = document.getElementById("app-pin");
    if (input) { input.value = ""; input.focus(); }
  }
  function updatePinTimer() {
    const timer = document.getElementById("pin-session-timer");
    const value = document.getElementById("pin-time-left");
    const remaining = Math.max(0, pinUnlockDeadline - Date.now());
    if (!remaining) { lockApp(); return; }
    const totalSeconds = Math.ceil(remaining / 1000);
    const formatted = String(Math.floor(totalSeconds / 60)).padStart(2, "0") + ":" + String(totalSeconds % 60).padStart(2, "0");
    value.textContent = formatted;
    timer.setAttribute("aria-label", "MoneyKey locks in " + formatted);
  }
  function startPinTimer(deadline) {
    pinUnlockDeadline = deadline;
    if (pinTimerInterval) window.clearInterval(pinTimerInterval);
    updatePinTimer();
    if (pinUnlockDeadline) pinTimerInterval = window.setInterval(updatePinTimer, 1000);
  }
  function unlockApp(deadline) {
    storePinDeadline(deadline);
    document.body.classList.remove("pin-locked");
    render();
    startPinTimer(deadline);
  }
  function initializePinGate() {
    const form = document.getElementById("pin-form");
    const input = document.getElementById("app-pin");
    const error = document.getElementById("pin-error");
    const submit = form.querySelector('button[type="submit"]');
    const existingDeadline = savedPinDeadline();
    if (existingDeadline > Date.now()) {
      document.body.classList.remove("pin-locked");
      render();
      startPinTimer(existingDeadline);
    } else {
      clearPinDeadline();
      document.body.classList.add("pin-locked");
      input.focus();
    }
    input.addEventListener("input", function () { input.value = input.value.replace(/[^0-9]/g, "").slice(0, 6); });
    form.addEventListener("submit", async function (event) {
      event.preventDefault();
      error.textContent = "";
      submit.disabled = true;
      try {
        if (await matchesAppPin(input.value)) {
          unlockApp(Date.now() + PIN_UNLOCK_DURATION_MS);
        } else {
          error.textContent = "That PIN didn't match. Try again.";
          input.value = "";
        }
      } catch (failure) {
        error.textContent = "PIN verification isn't available in this browser.";
      } finally {
        submit.disabled = false;
        if (document.body.classList.contains("pin-locked")) input.focus();
      }
    });
    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState !== "visible" || !pinUnlockDeadline) return;
      updatePinTimer();
    });
  }
  initializePinGate();
})();
