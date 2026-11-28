const STORAGE_KEYS = {
  TX: 'zayan_money_tx',
  BUDGETS: 'zayan_money_budgets',
  GOALS: 'zayan_money_goals',
  SETTINGS: 'zayan_money_settings'
};

const INCOME_SOURCES = ['Salary', 'Business', 'Freelancing', 'Gift', 'Other'];
const EXPENSE_CATEGORIES = ['Food', 'Transport', 'Shopping', 'Gaming', 'Internet', 'Bills', 'Education', 'Entertainment', 'Other'];
const CURRENCIES = {
  PKR: { symbol: 'Rs.', locale: 'en-PK' },
  USD: { symbol: '$', locale: 'en-US' },
  EUR: { symbol: '€', locale: 'de-DE' },
  GBP: { symbol: '£', locale: 'en-GB' },
  AED: { symbol: 'AED', locale: 'en-AE' },
  SAR: { symbol: 'SAR', locale: 'en-SA' },
  INR: { symbol: '₹', locale: 'en-IN' }
};

let state = {
  page: 'dashboard',
  adminUnlocked: false,
  transactions: JSON.parse(localStorage.getItem(STORAGE_KEYS.TX) || '[]'),
  budgets: JSON.parse(localStorage.getItem(STORAGE_KEYS.BUDGETS) || '{}'),
  goals: JSON.parse(localStorage.getItem(STORAGE_KEYS.GOALS) || '[]'),
  settings: JSON.parse(localStorage.getItem(STORAGE_KEYS.SETTINGS) || '{"currency":"PKR","theme":"dark"}'),
  filters: { search: '', type: 'all', category: 'all', from: '', to: '', sort: 'newest' }
};

function saveState() {
  localStorage.setItem(STORAGE_KEYS.TX, JSON.stringify(state.transactions));
  localStorage.setItem(STORAGE_KEYS.BUDGETS, JSON.stringify(state.budgets));
  localStorage.setItem(STORAGE_KEYS.GOALS, JSON.stringify(state.goals));
  localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(state.settings));
  checkBudgetWarnings();
}

function formatMoney(amount) {
  const cur = CURRENCIES[state.settings.currency] || CURRENCIES.PKR;
  const num = Number(amount || 0).toLocaleString('en-US', { maximumFractionDigits: 0 });
  return `${cur.symbol} ${num}`;
}

function toast(msg) {
  const box = document.getElementById('toastContainer');
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  box.appendChild(el);
  setTimeout(() => el.remove(), 3200);
}

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

function currentMonthPrefix() {
  return new Date().toISOString().slice(0, 7);
}

function checkBudgetWarnings() {
  const banner = document.getElementById('alertBanner');
  const month = currentMonthPrefix();
  const warnings = [];
  Object.entries(state.budgets).forEach(([cat, limit]) => {
    if (!limit || limit <= 0) return;
    const spent = state.transactions
      .filter(t => t.type === 'expense' && t.category === cat && t.date.startsWith(month))
      .reduce((s, t) => s + Number(t.amount), 0);
    const pct = Math.round((spent / limit) * 100);
    if (pct >= 100) warnings.push(`🚨 ${cat} budget exceeded (${pct}% used)`);
    else if (pct >= 80) warnings.push(`⚠️ ${cat} budget reached ${pct}%`);
  });
  if (warnings.length) {
    banner.textContent = warnings.join('  •  ');
    banner.classList.remove('hidden');
  } else {
    banner.classList.add('hidden');
  }
}

/* XML Serialization & Parsing */
function exportToXMLString() {
  const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  let xml = `<?xml version="1.0" encoding="UTF-8"?>\n<ZayanMoneyDatabase exportedAt="${new Date().toISOString()}">\n`;
  xml += `  <Settings currency="${esc(state.settings.currency)}" theme="${esc(state.settings.theme)}" />\n`;
  xml += `  <Transactions>\n`;
  state.transactions.forEach(t => {
    xml += `    <Transaction id="${esc(t.id)}" type="${esc(t.type)}" amount="${esc(t.amount)}" category="${esc(t.category)}" method="${esc(t.method || '')}" date="${esc(t.date)}">${esc(t.note)}</Transaction>\n`;
  });
  xml += `  </Transactions>\n  <Budgets>\n`;
  Object.entries(state.budgets).forEach(([cat, limit]) => {
    xml += `    <Budget category="${esc(cat)}" limit="${esc(limit)}" />\n`;
  });
  xml += `  </Budgets>\n  <SavingsGoals>\n`;
  state.goals.forEach(g => {
    xml += `    <Goal id="${esc(g.id)}" name="${esc(g.name)}" target="${esc(g.target)}" saved="${esc(g.saved)}" deadline="${esc(g.deadline)}" />\n`;
  });
  xml += `  </SavingsGoals>\n</ZayanMoneyDatabase>`;
  return xml;
}

function importFromXMLString(xmlStr) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlStr, 'application/xml');
  if (doc.querySelector('parsererror')) throw new Error('Invalid XML syntax');
  const txs = Array.from(doc.querySelectorAll('Transaction')).map(el => ({
    id: el.getAttribute('id') || crypto.randomUUID(),
    type: el.getAttribute('type') || 'expense',
    amount: Number(el.getAttribute('amount') || 0),
    category: el.getAttribute('category') || 'Other',
    method: el.getAttribute('method') || 'Cash',
    date: el.getAttribute('date') || todayStr(),
    note: el.textContent || ''
  }));
  const budgets = {};
  doc.querySelectorAll('Budget').forEach(el => {
    budgets[el.getAttribute('category')] = Number(el.getAttribute('limit') || 0);
  });
  const goals = Array.from(doc.querySelectorAll('Goal')).map(el => ({
    id: el.getAttribute('id') || crypto.randomUUID(),
    name: el.getAttribute('name') || 'Goal',
    target: Number(el.getAttribute('target') || 0),
    saved: Number(el.getAttribute('saved') || 0),
    deadline: el.getAttribute('deadline') || ''
  }));
  state.transactions = txs;
  state.budgets = budgets;
  state.goals = goals;
  saveState();
}

/* Modal Logic */
function openTxModal(type = 'expense', tx = null) {
  const modal = document.getElementById('txModal');
  const typeEl = document.getElementById('txType');
  typeEl.value = tx ? tx.type : type;
  populateModalCategories(typeEl.value);
  document.getElementById('txModalTitle').textContent = tx ? 'Edit Transaction' : 'Add Transaction';
  document.getElementById('txId').value = tx ? tx.id : '';
  document.getElementById('txAmount').value = tx ? tx.amount : '';
  if (tx) document.getElementById('txCategory').value = tx.category;
  document.getElementById('txMethod').value = tx?.method || 'Cash';
  document.getElementById('txDate').value = tx ? tx.date : todayStr();
  document.getElementById('txNote').value = tx ? tx.note : '';
  modal.classList.remove('hidden');
}

function populateModalCategories(type) {
  const catEl = document.getElementById('txCategory');
  const methodGroup = document.getElementById('paymentMethodGroup');
  const list = type === 'income' ? INCOME_SOURCES : EXPENSE_CATEGORIES;
  document.getElementById('txCatLabel').textContent = type === 'income' ? 'Income Source' : 'Category';
  methodGroup.style.display = type === 'income' ? 'none' : 'flex';
  catEl.innerHTML = list.map(c => `<option value="${c}">${c}</option>`).join('');
}

/* Renderers */
function render() {
  document.querySelectorAll('.nav-item').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.page === state.page);
  });
  const titles = {
    dashboard: 'Dashboard', transactions: 'Transaction History', income: 'Income Management',
    expenses: 'Expense Management', budgets: 'Monthly Budgets', savings: 'Savings Goals',
    analytics: 'Financial Analytics', settings: 'Settings & Data', admin: 'Admin Control Center'
  };
  document.getElementById('pageTitle').textContent = titles[state.page] || 'ZAYAN MONEY';
  const container = document.getElementById('pageContainer');

  if (state.page === 'dashboard') renderDashboard(container);
  else if (state.page === 'transactions') renderTransactions(container);
  else if (state.page === 'income') renderIncome(container);
  else if (state.page === 'expenses') renderExpenses(container);
  else if (state.page === 'budgets') renderBudgets(container);
  else if (state.page === 'savings') renderSavings(container);
  else if (state.page === 'analytics') renderAnalytics(container);
  else if (state.page === 'settings') renderSettings(container);
  else if (state.page === 'admin') renderAdmin(container);
}

function renderDashboard(el) {
  const totalIncome = state.transactions.filter(t => t.type === 'income').reduce((s, t) => s + Number(t.amount), 0);
  const totalExpense = state.transactions.filter(t => t.type === 'expense').reduce((s, t) => s + Number(t.amount), 0);
  const totalSavings = state.goals.reduce((s, g) => s + Number(g.saved), 0);
  const balance = totalIncome - totalExpense;

  const recent = [...state.transactions].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6);

  // Last 6 months bars
  const months = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date();
    d.setMonth(d.getMonth() - i);
    months.push(d.toISOString().slice(0, 7));
  }
  const monthlyData = months.map(m => ({
    label: m.slice(5),
    inc: state.transactions.filter(t => t.type === 'income' && t.date.startsWith(m)).reduce((s, t) => s + Number(t.amount), 0),
    exp: state.transactions.filter(t => t.type === 'expense' && t.date.startsWith(m)).reduce((s, t) => s + Number(t.amount), 0)
  }));
  const maxVal = Math.max(1, ...monthlyData.flatMap(d => [d.inc, d.exp]));

  // Category breakdown
  const catMap = {};
  state.transactions.filter(t => t.type === 'expense').forEach(t => {
    catMap[t.category] = (catMap[t.category] || 0) + Number(t.amount);
  });
  const catEntries = Object.entries(catMap).sort((a, b) => b[1] - a[1]).slice(0, 5);

  el.innerHTML = `
    <div class="kpi-grid">
      <div class="glass"><div class="kpi-label">Total Balance</div><div class="kpi-value ${balance >= 0 ? 'text-emerald' : 'text-danger'}">${formatMoney(balance)}</div></div>
      <div class="glass"><div class="kpi-label">Total Income</div><div class="kpi-value text-emerald">${formatMoney(totalIncome)}</div></div>
      <div class="glass"><div class="kpi-label">Total Expenses</div><div class="kpi-value text-danger">${formatMoney(totalExpense)}</div></div>
      <div class="glass"><div class="kpi-label">Total Savings</div><div class="kpi-value">${formatMoney(totalSavings)}</div></div>
    </div>

    <div class="grid-2">
      <div class="glass">
        <div class="section-head"><span class="section-title">Income vs Expense (6 Months)</span></div>
        <div class="bar-chart">
          ${monthlyData.map(m => `
            <div class="bar-group">
              <div class="bar-pair">
                <div class="bar inc" style="height:${Math.round((m.inc / maxVal) * 140)}px" title="Income: ${formatMoney(m.inc)}"></div>
                <div class="bar exp" style="height:${Math.round((m.exp / maxVal) * 140)}px" title="Expense: ${formatMoney(m.exp)}"></div>
              </div>
              <span class="bar-label">${m.label}</span>
            </div>
          `).join('')}
        </div>
      </div>

      <div class="glass">
        <div class="section-head"><span class="section-title">Top Spending Breakdown</span></div>
        ${catEntries.length ? catEntries.map(([cat, amt]) => {
          const pct = totalExpense ? Math.round((amt / totalExpense) * 100) : 0;
          return `
            <div style="margin-bottom:12px">
              <div style="display:flex;justify-content:space-between;font-size:0.86rem">
                <span>${cat}</span><span>${formatMoney(amt)} (${pct}%)</span>
              </div>
              <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
            </div>`;
        }).join('') : '<div class="empty-state">No expenses recorded yet. Click + Quick Add to begin.</div>'}
      </div>
    </div>

    <div class="grid-2">
      <div class="glass">
        <div class="section-head">
          <span class="section-title">Recent Transactions</span>
          <button class="btn btn-ghost btn-sm" onclick="navigate('transactions')">View All</button>
        </div>
        ${recent.length ? `
          <div class="table-wrap"><table>
            <thead><tr><th>Date</th><th>Category</th><th>Note</th><th>Amount</th></tr></thead>
            <tbody>
              ${recent.map(t => `
                <tr>
                  <td>${t.date}</td>
                  <td><span class="badge ${t.type === 'income' ? 'badge-income' : 'badge-expense'}">${t.category}</span></td>
                  <td>${t.note || '—'}</td>
                  <td class="${t.type === 'income' ? 'text-emerald' : 'text-danger'}">${t.type === 'income' ? '+' : '-'}${formatMoney(t.amount)}</td>
                </tr>`).join('')}
            </tbody>
          </table></div>` : '<div class="empty-state">No transactions yet.</div>'}
      </div>

      <div class="glass">
        <div class="section-head">
          <span class="section-title">Savings Progress</span>
          <button class="btn btn-ghost btn-sm" onclick="navigate('savings')">Manage Goals</button>
        </div>
        ${state.goals.length ? state.goals.slice(0, 4).map(g => {
          const pct = Math.min(100, Math.round((g.saved / Math.max(1, g.target)) * 100));
          return `
            <div style="margin-bottom:14px">
              <div style="display:flex;justify-content:space-between;font-size:0.86rem">
                <strong>${g.name}</strong><span>${formatMoney(g.saved)} / ${formatMoney(g.target)} (${pct}%)</span>
              </div>
              <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
            </div>`;
        }).join('') : '<div class="empty-state">No savings goals yet. Create your first goal!</div>'}
      </div>
    </div>
  `;
}

function renderTransactions(el) {
  const f = state.filters;
  let list = state.transactions.filter(t => {
    if (f.type !== 'all' && t.type !== f.type) return false;
    if (f.category !== 'all' && t.category !== f.category) return false;
    if (f.from && t.date < f.from) return false;
    if (f.to && t.date > f.to) return false;
    if (f.search && !(`${t.category} ${t.note} ${t.method}`.toLowerCase().includes(f.search.toLowerCase()))) return false;
    return true;
  });

  list.sort((a, b) => {
    if (f.sort === 'newest') return b.date.localeCompare(a.date);
    if (f.sort === 'oldest') return a.date.localeCompare(b.date);
    if (f.sort === 'highest') return b.amount - a.amount;
    return a.amount - b.amount;
  });

  const allCats = [...new Set([...INCOME_SOURCES, ...EXPENSE_CATEGORIES])];

  el.innerHTML = `
    <div class="glass" style="margin-bottom:18px">
      <div class="kpi-grid" style="margin-bottom:0">
        <input class="input" id="fSearch" placeholder="Search note, category, method..." value="${f.search}" />
        <select class="input" id="fType">
          <option value="all" ${f.type==='all'?'selected':''}>All Types</option>
          <option value="income" ${f.type==='income'?'selected':''}>Income</option>
          <option value="expense" ${f.type==='expense'?'selected':''}>Expense</option>
        </select>
        <select class="input" id="fCat">
          <option value="all">All Categories</option>
          ${allCats.map(c => `<option value="${c}" ${f.category===c?'selected':''}>${c}</option>`).join('')}
        </select>
        <input type="date" class="input" id="fFrom" value="${f.from}" title="From Date" />
        <input type="date" class="input" id="fTo" value="${f.to}" title="To Date" />
        <select class="input" id="fSort">
          <option value="newest" ${f.sort==='newest'?'selected':''}>Newest First</option>
          <option value="oldest" ${f.sort==='oldest'?'selected':''}>Oldest First</option>
          <option value="highest" ${f.sort==='highest'?'selected':''}>Highest Amount</option>
          <option value="lowest" ${f.sort==='lowest'?'selected':''}>Lowest Amount</option>
        </select>
      </div>
    </div>

    <div class="glass">
      <div class="section-head">
        <span class="section-title">All Transactions (${list.length})</span>
        <button class="btn btn-primary btn-sm" onclick="openTxModal('expense')">+ Add Transaction</button>
      </div>
      ${list.length ? `
        <div class="table-wrap"><table>
          <thead><tr><th>Date</th><th>Type</th><th>Category</th><th>Method</th><th>Note</th><th>Amount</th><th>Actions</th></tr></thead>
          <tbody>
            ${list.map(t => `
              <tr>
                <td>${t.date}</td>
                <td><span class="badge ${t.type==='income'?'badge-income':'badge-expense'}">${t.type}</span></td>
                <td>${t.category}</td>
                <td>${t.method || '—'}</td>
                <td>${t.note || '—'}</td>
                <td class="${t.type==='income'?'text-emerald':'text-danger'}">${formatMoney(t.amount)}</td>
                <td>
                  <button class="btn btn-ghost btn-sm" onclick="editTx('${t.id}')">Edit</button>
                  <button class="btn btn-danger btn-sm" onclick="deleteTx('${t.id}')">Delete</button>
                </td>
              </tr>`).join('')}
          </tbody>
        </table></div>` : '<div class="empty-state">No matching transactions found.</div>'}
    </div>
  `;

  ['fSearch','fType','fCat','fFrom','fTo','fSort'].forEach(id => {
    document.getElementById(id).addEventListener('input', e => {
      state.filters.search = document.getElementById('fSearch').value;
      state.filters.type = document.getElementById('fType').value;
      state.filters.category = document.getElementById('fCat').value;
      state.filters.from = document.getElementById('fFrom').value;
      state.filters.to = document.getElementById('fTo').value;
      state.filters.sort = document.getElementById('fSort').value;
      renderTransactions(el);
    });
  });
}

function renderIncome(el) {
  const now = new Date();
  const mPrefix = now.toISOString().slice(0, 7);
  const yPrefix = now.toISOString().slice(0, 4);
  const incomes = state.transactions.filter(t => t.type === 'income').sort((a, b) => b.date.localeCompare(a.date));
  const monthly = incomes.filter(t => t.date.startsWith(mPrefix)).reduce((s, t) => s + Number(t.amount), 0);
  const yearly = incomes.filter(t => t.date.startsWith(yPrefix)).reduce((s, t) => s + Number(t.amount), 0);

  el.innerHTML = `
    <div class="kpi-grid">
      <div class="glass"><div class="kpi-label">This Month Income</div><div class="kpi-value text-emerald">${formatMoney(monthly)}</div></div>
      <div class="glass"><div class="kpi-label">This Year Income</div><div class="kpi-value text-emerald">${formatMoney(yearly)}</div></div>
    </div>
    <div class="glass">
      <div class="section-head">
        <span class="section-title">Income Records</span>
        <button class="btn btn-primary" onclick="openTxModal('income')">+ Add Income</button>
      </div>
      ${incomes.length ? `<div class="table-wrap"><table>
        <thead><tr><th>Date</th><th>Source</th><th>Description</th><th>Amount</th><th>Actions</th></tr></thead>
        <tbody>${incomes.map(t => `
          <tr>
            <td>${t.date}</td><td>${t.category}</td><td>${t.note || '—'}</td>
            <td class="text-emerald">+${formatMoney(t.amount)}</td>
            <td>
              <button class="btn btn-ghost btn-sm" onclick="editTx('${t.id}')">Edit</button>
              <button class="btn btn-danger btn-sm" onclick="deleteTx('${t.id}')">Delete</button>
            </td>
          </tr>`).join('')}
        </tbody></table></div>` : '<div class="empty-state">No income added yet.</div>'}
    </div>
  `;
}

function renderExpenses(el) {
  const today = todayStr();
  const mPrefix = today.slice(0, 7);
  const yPrefix = today.slice(0, 4);
  const weekAgo = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10);

  const exps = state.transactions.filter(t => t.type === 'expense').sort((a, b) => b.date.localeCompare(a.date));
  const sum = (fn) => exps.filter(fn).reduce((s, t) => s + Number(t.amount), 0);

  el.innerHTML = `
    <div class="kpi-grid">
      <div class="glass"><div class="kpi-label">Today</div><div class="kpi-value text-danger">${formatMoney(sum(t => t.date === today))}</div></div>
      <div class="glass"><div class="kpi-label">Last 7 Days</div><div class="kpi-value text-danger">${formatMoney(sum(t => t.date >= weekAgo))}</div></div>
      <div class="glass"><div class="kpi-label">This Month</div><div class="kpi-value text-danger">${formatMoney(sum(t => t.date.startsWith(mPrefix)))}</div></div>
      <div class="glass"><div class="kpi-label">This Year</div><div class="kpi-value text-danger">${formatMoney(sum(t => t.date.startsWith(yPrefix)))}</div></div>
    </div>
    <div class="glass">
      <div class="section-head">
        <span class="section-title">Expense Records</span>
        <button class="btn btn-primary" onclick="openTxModal('expense')">+ Add Expense</button>
      </div>
      ${exps.length ? `<div class="table-wrap"><table>
        <thead><tr><th>Date</th><th>Category</th><th>Method</th><th>Notes</th><th>Amount</th><th>Actions</th></tr></thead>
        <tbody>${exps.map(t => `
          <tr>
            <td>${t.date}</td><td>${t.category}</td><td>${t.method || 'Cash'}</td><td>${t.note || '—'}</td>
            <td class="text-danger">-${formatMoney(t.amount)}</td>
            <td>
              <button class="btn btn-ghost btn-sm" onclick="editTx('${t.id}')">Edit</button>
              <button class="btn btn-danger btn-sm" onclick="deleteTx('${t.id}')">Delete</button>
            </td>
          </tr>`).join('')}
        </tbody></table></div>` : '<div class="empty-state">No expenses added yet.</div>'}
    </div>
  `;
}

function renderBudgets(el) {
  const mPrefix = currentMonthPrefix();
  el.innerHTML = `
    <div class="glass" style="margin-bottom:18px">
      <div class="section-head"><span class="section-title">Set Monthly Category Budget</span></div>
      <form id="budgetForm" class="kpi-grid" style="margin-bottom:0">
        <select id="bCat" class="input">${EXPENSE_CATEGORIES.map(c => `<option value="${c}">${c}</option>`).join('')}</select>
        <input id="bLimit" type="number" class="input" min="1" placeholder="Monthly Limit (e.g. 15000)" required />
        <button type="submit" class="btn btn-primary">Save Budget</button>
      </form>
    </div>
    <div class="kpi-grid">
      ${EXPENSE_CATEGORIES.map(cat => {
        const limit = Number(state.budgets[cat] || 0);
        const spent = state.transactions.filter(t => t.type === 'expense' && t.category === cat && t.date.startsWith(mPrefix)).reduce((s, t) => s + Number(t.amount), 0);
        const pct = limit > 0 ? Math.round((spent / limit) * 100) : 0;
        const barClass = pct >= 100 ? 'danger' : pct >= 80 ? 'warn' : '';
        return `
          <div class="glass">
            <div style="display:flex;justify-content:space-between;align-items:center">
              <strong>${cat}</strong>
              <span class="badge ${pct>=100?'badge-expense':'badge-income'}">${limit > 0 ? pct + '%' : 'No Limit'}</span>
            </div>
            <div class="progress-track"><div class="progress-fill ${barClass}" style="width:${Math.min(100, pct)}%"></div></div>
            <div style="font-size:0.82rem;color:var(--muted)">Spent: ${formatMoney(spent)} / ${limit > 0 ? formatMoney(limit) : 'Not set'}</div>
            <div style="font-size:0.82rem;margin-top:4px">Remaining: <strong>${limit > 0 ? formatMoney(limit - spent) : '—'}</strong></div>
          </div>`;
      }).join('')}
    </div>
  `;
  document.getElementById('budgetForm').onsubmit = e => {
    e.preventDefault();
    const cat = document.getElementById('bCat').value;
    const lim = Number(document.getElementById('bLimit').value);
    state.budgets[cat] = lim;
    saveState();
    toast(`Budget updated for ${cat}`);
    renderBudgets(el);
  };
}

function renderSavings(el) {
  el.innerHTML = `
    <div class="glass" style="margin-bottom:18px">
      <div class="section-head"><span class="section-title">Create Savings Goal</span></div>
      <form id="goalForm" class="kpi-grid" style="margin-bottom:0">
        <input id="gName" class="input" placeholder="Goal Name (e.g. Emergency Fund)" required />
        <input id="gTarget" type="number" class="input" min="1" placeholder="Target Amount" required />
        <input id="gDeadline" type="date" class="input" required />
        <button type="submit" class="btn btn-primary">+ Create Goal</button>
      </form>
    </div>
    <div class="grid-2">
      ${state.goals.length ? state.goals.map(g => {
        const pct = Math.min(100, Math.round((g.saved / Math.max(1, g.target)) * 100));
        const rem = Math.max(0, g.target - g.saved);
        const done = g.saved >= g.target;
        return `
          <div class="glass">
            <div class="section-head">
              <div>
                <strong>${g.name}</strong>
                <div style="font-size:0.78rem;color:var(--muted)">Deadline: ${g.deadline}</div>
              </div>
              <span class="badge badge-income">${done ? 'Completed 🎉' : pct + '%'}</span>
            </div>
            <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
            <div style="display:flex;justify-content:space-between;font-size:0.84rem;margin-bottom:12px">
              <span>Saved: <strong>${formatMoney(g.saved)}</strong></span>
              <span>Remaining: <strong>${formatMoney(rem)}</strong></span>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <button class="btn btn-primary btn-sm" onclick="adjustGoal('${g.id}', 1)">+ Add Money</button>
              <button class="btn btn-ghost btn-sm" onclick="adjustGoal('${g.id}', -1)">- Withdraw</button>
              <button class="btn btn-danger btn-sm" onclick="deleteGoal('${g.id}')">Delete</button>
            </div>
          </div>`;
      }).join('') : '<div class="glass empty-state">No savings goals created yet.</div>'}
    </div>
  `;
  document.getElementById('goalForm').onsubmit = e => {
    e.preventDefault();
    state.goals.push({
      id: crypto.randomUUID(),
      name: document.getElementById('gName').value.trim(),
      target: Number(document.getElementById('gTarget').value),
      saved: 0,
      deadline: document.getElementById('gDeadline').value
    });
    saveState();
    toast('Savings goal created!');
    renderSavings(el);
  };
}

function renderAnalytics(el) {
  const inc = state.transactions.filter(t => t.type === 'income').reduce((s, t) => s + Number(t.amount), 0);
  const exp = state.transactions.filter(t => t.type === 'expense').reduce((s, t) => s + Number(t.amount), 0);
  const savingsRate = inc > 0 ? Math.max(0, Math.round(((inc - exp) / inc) * 100)) : 0;

  const catTotals = {};
  state.transactions.filter(t => t.type === 'expense').forEach(t => {
    catTotals[t.category] = (catTotals[t.category] || 0) + Number(t.amount);
  });
  const sortedCats = Object.entries(catTotals).sort((a, b) => b[1] - a[1]);
  const topCat = sortedCats[0] ? `${sortedCats[0][0]} (${formatMoney(sortedCats[0][1])})` : 'N/A';

  el.innerHTML = `
    <div class="kpi-grid">
      <div class="glass"><div class="kpi-label">Savings Rate</div><div class="kpi-value text-emerald">${savingsRate}%</div></div>
      <div class="glass"><div class="kpi-label">Highest Spending Category</div><div class="kpi-value" style="font-size:1.25rem">${topCat}</div></div>
      <div class="glass"><div class="kpi-label">Net Cash Flow</div><div class="kpi-value ${inc-exp>=0?'text-emerald':'text-danger'}">${formatMoney(inc - exp)}</div></div>
    </div>
    <div class="glass">
      <div class="section-head"><span class="section-title">Category-Wise Spending Analysis</span></div>
      ${sortedCats.length ? sortedCats.map(([cat, amt]) => {
        const pct = exp ? Math.round((amt / exp) * 100) : 0;
        return `
          <div style="margin-bottom:14px">
            <div style="display:flex;justify-content:space-between;font-size:0.88rem">
              <span>${cat}</span><span>${formatMoney(amt)} (${pct}%)</span>
            </div>
            <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
          </div>`;
      }).join('') : '<div class="empty-state">Add transactions to unlock category analytics.</div>'}
    </div>
  `;
}

function renderSettings(el) {
  el.innerHTML = `
    <div class="grid-2">
      <div class="glass">
        <div class="section-head"><span class="section-title">Backup & Export</span></div>
        <p style="font-size:0.86rem;color:var(--muted);margin-bottom:14px">Export your financial records in JSON, XML, or CSV format.</p>
        <div style="display:flex;gap:10px;flex-wrap:wrap">
          <button class="btn btn-primary" onclick="downloadFile('zayan-money-backup.json', JSON.stringify(state, null, 2), 'application/json')">Export JSON</button>
          <button class="btn btn-ghost" onclick="downloadFile('zayan-money-backup.xml', exportToXMLString(), 'application/xml')">Export XML</button>
          <button class="btn btn-ghost" onclick="exportCSV()">Export CSV</button>
        </div>
      </div>

      <div class="glass">
        <div class="section-head"><span class="section-title">Restore & Reset</span></div>
        <p style="font-size:0.86rem;color:var(--muted);margin-bottom:14px">Restore from a previously saved JSON or XML backup file.</p>
        <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">
          <input type="file" id="restoreFile" accept=".json,.xml" class="input" style="max-width:240px" />
          <button class="btn btn-danger" onclick="resetAllData()">Reset All Data</button>
        </div>
      </div>
    </div>
  `;

  document.getElementById('restoreFile').onchange = e => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        if (file.name.endsWith('.xml')) {
          importFromXMLString(reader.result);
        } else {
          const parsed = JSON.parse(reader.result);
          state.transactions = parsed.transactions || [];
          state.budgets = parsed.budgets || {};
          state.goals = parsed.goals || [];
          if (parsed.settings) state.settings = parsed.settings;
          saveState();
        }
        toast('Backup restored successfully!');
        render();
      } catch (err) {
        toast('Invalid backup file: ' + err.message);
      }
    };
    reader.readAsText(file);
  };
}

function renderAdmin(el) {
  if (!state.adminUnlocked) {
    el.innerHTML = `
      <div class="glass" style="max-width:440px;margin:40px auto">
        <div class="section-head"><span class="section-title">🔐 Admin Dashboard Lock</span></div>
        <p style="font-size:0.86rem;color:var(--muted);margin-bottom:14px">Enter the admin password to access LocalStorage keys, raw JSON, and XML database inspector.</p>
        <form id="adminLoginForm" style="display:flex;flex-direction:column;gap:12px">
          <input type="password" id="adminPassInput" class="input" placeholder="Enter Admin Password" required />
          <button type="submit" class="btn btn-primary">Unlock Admin Dashboard</button>
        </form>
      </div>
    `;
    document.getElementById('adminLoginForm').onsubmit = e => {
      e.preventDefault();
      const val = document.getElementById('adminPassInput').value;
      if (val === 'zayan ke paisa save') {
        state.adminUnlocked = true;
        toast('Admin Dashboard Unlocked');
        renderAdmin(el);
      } else {
        toast('Incorrect Admin Password!');
      }
    };
    return;
  }

  let totalBytes = 0;
  Object.values(STORAGE_KEYS).forEach(k => { totalBytes += (localStorage.getItem(k) || '').length * 2; });

  el.innerHTML = `
    <div class="kpi-grid">
      <div class="glass"><div class="kpi-label">LocalStorage Keys</div><div class="kpi-value text-emerald">4 Active</div></div>
      <div class="glass"><div class="kpi-label">Storage Footprint</div><div class="kpi-value">${(totalBytes / 1024).toFixed(2)} KB</div></div>
      <div class="glass"><div class="kpi-label">Total Records</div><div class="kpi-value">${state.transactions.length + state.goals.length}</div></div>
      <div class="glass" style="display:flex;align-items:center;justify-content:center">
        <button class="btn btn-danger w-full" onclick="lockAdmin()">🔒 Lock Admin Panel</button>
      </div>
    </div>

    <div class="glass" style="margin-bottom:18px">
      <div class="section-head">
        <span class="section-title">LocalStorage Key-Value Inspector & Live Editor</span>
        <select id="adminKeySelect" class="input select-sm">
          <option value="${STORAGE_KEYS.TX}">${STORAGE_KEYS.TX}</option>
          <option value="${STORAGE_KEYS.BUDGETS}">${STORAGE_KEYS.BUDGETS}</option>
          <option value="${STORAGE_KEYS.GOALS}">${STORAGE_KEYS.GOALS}</option>
          <option value="${STORAGE_KEYS.SETTINGS}">${STORAGE_KEYS.SETTINGS}</option>
        </select>
      </div>
      <textarea id="adminJsonEditor" class="code-box"></textarea>
      <div style="display:flex;gap:10px;margin-top:10px;flex-wrap:wrap">
        <button class="btn btn-primary btn-sm" id="saveAdminJson">Save Key to LocalStorage</button>
        <button class="btn btn-danger btn-sm" id="clearAdminKey">Clear Selected Key</button>
      </div>
    </div>

    <div class="glass">
      <div class="section-head">
        <span class="section-title">Live XML Database Snapshot (&lt;ZayanMoneyDatabase&gt;)</span>
        <div style="display:flex;gap:8px">
          <button class="btn btn-ghost btn-sm" onclick="downloadFile('zayan-admin-db.xml', exportToXMLString(), 'application/xml')">Download XML</button>
          <button class="btn btn-primary btn-sm" id="applyXmlBtn">Apply Edited XML</button>
        </div>
      </div>
      <textarea id="adminXmlEditor" class="code-box">${exportToXMLString()}</textarea>
    </div>
  `;

  const keySel = document.getElementById('adminKeySelect');
  const jsonBox = document.getElementById('adminJsonEditor');
  const loadKey = () => {
    const raw = localStorage.getItem(keySel.value) || '{}';
    try { jsonBox.value = JSON.stringify(JSON.parse(raw), null, 2); } catch { jsonBox.value = raw; }
  };
  loadKey();
  keySel.onchange = loadKey;

  document.getElementById('saveAdminJson').onclick = () => {
    try {
      const parsed = JSON.parse(jsonBox.value);
      localStorage.setItem(keySel.value, JSON.stringify(parsed));
      state.transactions = JSON.parse(localStorage.getItem(STORAGE_KEYS.TX) || '[]');
      state.budgets = JSON.parse(localStorage.getItem(STORAGE_KEYS.BUDGETS) || '{}');
      state.goals = JSON.parse(localStorage.getItem(STORAGE_KEYS.GOALS) || '[]');
      state.settings = JSON.parse(localStorage.getItem(STORAGE_KEYS.SETTINGS) || '{"currency":"PKR","theme":"dark"}');
      toast('LocalStorage key updated!');
      renderAdmin(el);
    } catch (err) {
      toast('Invalid JSON: ' + err.message);
    }
  };

  document.getElementById('clearAdminKey').onclick = () => {
    if (!confirm('Clear this LocalStorage key?')) return;
    localStorage.removeItem(keySel.value);
    state.transactions = JSON.parse(localStorage.getItem(STORAGE_KEYS.TX) || '[]');
    state.budgets = JSON.parse(localStorage.getItem(STORAGE_KEYS.BUDGETS) || '{}');
    state.goals = JSON.parse(localStorage.getItem(STORAGE_KEYS.GOALS) || '[]');
    toast('Key cleared');
    renderAdmin(el);
  };

  document.getElementById('applyXmlBtn').onclick = () => {
    try {
      importFromXMLString(document.getElementById('adminXmlEditor').value);
      toast('XML applied to LocalStorage!');
      renderAdmin(el);
    } catch (err) {
      toast('XML Error: ' + err.message);
    }
  };
}

/* Global Actions */
window.navigate = (page) => {
  state.page = page;
  document.getElementById('sidebar').classList.remove('open');
  render();
};

window.editTx = (id) => {
  const tx = state.transactions.find(t => t.id === id);
  if (tx) openTxModal(tx.type, tx);
};

window.deleteTx = (id) => {
  if (!confirm('Delete this transaction?')) return;
  state.transactions = state.transactions.filter(t => t.id !== id);
  saveState();
  toast('Transaction deleted');
  render();
};

window.adjustGoal = (id, dir) => {
  const amt = Number(prompt(dir > 0 ? 'Enter amount to add:' : 'Enter amount to withdraw:'));
  if (!amt || amt <= 0) return;
  const g = state.goals.find(x => x.id === id);
  if (!g) return;
  g.saved = Math.max(0, Number(g.saved) + dir * amt);
  saveState();
  toast('Savings goal updated');
  render();
};

window.deleteGoal = (id) => {
  if (!confirm('Delete this savings goal?')) return;
  state.goals = state.goals.filter(g => g.id !== id);
  saveState();
  toast('Goal deleted');
  render();
};

window.lockAdmin = () => {
  state.adminUnlocked = false;
  toast('Admin Panel Locked');
  render();
};

window.downloadFile = (filename, content, mime) => {
  const blob = new Blob([content], { type: mime });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
};

window.exportCSV = () => {
  const rows = [['ID', 'Date', 'Type', 'Category', 'Method', 'Amount', 'Note']];
  state.transactions.forEach(t => rows.push([t.id, t.date, t.type, t.category, t.method || '', t.amount, `"${(t.note||'').replace(/"/g,'""')}"`]));
  downloadFile('zayan-money-transactions.csv', rows.map(r => r.join(',')).join('\n'), 'text/csv');
};

window.resetAllData = () => {
  if (!confirm('Are you sure you want to permanently delete ALL data?')) return;
  Object.values(STORAGE_KEYS).forEach(k => localStorage.removeItem(k));
  state.transactions = [];
  state.budgets = {};
  state.goals = [];
  saveState();
  toast('All data has been reset');
  render();
};

/* Init Listeners */
document.addEventListener('DOMContentLoaded', () => {
  if (state.settings.theme === 'light') document.documentElement.classList.add('light');
  document.getElementById('currencySelect').value = state.settings.currency || 'PKR';

  document.querySelectorAll('.nav-item').forEach(btn => {
    btn.addEventListener('click', () => navigate(btn.dataset.page));
  });

  document.getElementById('menuToggle').onclick = () => document.getElementById('sidebar').classList.toggle('open');
  document.getElementById('themeToggle').onclick = () => {
    document.documentElement.classList.toggle('light');
    state.settings.theme = document.documentElement.classList.contains('light') ? 'light' : 'dark';
    saveState();
  };

  document.getElementById('currencySelect').onchange = e => {
    state.settings.currency = e.target.value;
    saveState();
    render();
  };

  document.getElementById('quickAddBtn').onclick = () => openTxModal('expense');
  document.getElementById('fabAdd').onclick = () => openTxModal('expense');
  document.getElementById('closeTxModal').onclick = () => document.getElementById('txModal').classList.add('hidden');
  document.getElementById('cancelTxModal').onclick = () => document.getElementById('txModal').classList.add('hidden');
  document.getElementById('txType').onchange = e => populateModalCategories(e.target.value);

  document.getElementById('txForm').onsubmit = e => {
    e.preventDefault();
    const id = document.getElementById('txId').value;
    const entry = {
      id: id || crypto.randomUUID(),
      type: document.getElementById('txType').value,
      amount: Number(document.getElementById('txAmount').value),
      category: document.getElementById('txCategory').value,
      method: document.getElementById('txMethod').value,
      date: document.getElementById('txDate').value,
      note: document.getElementById('txNote').value.trim()
    };
    if (id) {
      const idx = state.transactions.findIndex(t => t.id === id);
      if (idx > -1) state.transactions[idx] = entry;
      toast('Transaction updated');
    } else {
      state.transactions.push(entry);
      toast('Transaction added');
    }
    saveState();
    document.getElementById('txModal').classList.add('hidden');
    render();
  };

  checkBudgetWarnings();
  render();
});
