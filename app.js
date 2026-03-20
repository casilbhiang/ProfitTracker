// ============================================
// TCG Tracker - app.js
// ============================================

const DB_KEY = 'tcg_entries';

// ── State ──────────────────────────────────
let entries = [];
let editingId = null;
let currentFilter = 'all';
let searchQuery = '';
let deleteTargetId = null;

// ── Helpers ────────────────────────────────
function genId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2);
}

function save() {
  localStorage.setItem(DB_KEY, JSON.stringify(entries));
}

function load() {
  try {
    entries = JSON.parse(localStorage.getItem(DB_KEY)) || [];
  } catch {
    entries = [];
  }
}

function fmt(val) {
  if (val == null || val === '') return null;
  return parseFloat(val);
}

function today() {
  return new Date().toISOString().slice(0, 10); // 'YYYY-MM-DD'
}

function holdDays(entry) {
  if (!entry.buyDate) return null;
  const end = entry.soldDate ? new Date(entry.soldDate) : new Date();
  const start = new Date(entry.buyDate);
  const diff = Math.round((end - start) / (1000 * 60 * 60 * 24));
  return diff >= 0 ? diff : 0;
}

function fmtDays(n) {
  if (n == null) return '—';
  if (n === 0) return 'Same day';
  if (n === 1) return '1 day';
  return n + ' days';
}

function fmtDate(d) {
  if (!d) return '—';
  const [y, m, day] = d.split('-');
  return `${day}/${m}/${y}`;
}

function fmtMoney(n) {
  if (n == null) return '—';
  return '$' + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function fmtPct(n) {
  if (n == null) return '—';
  const sign = n >= 0 ? '+' : '-';
  return sign + Math.abs(n).toFixed(1) + '%';
}

function calcProfit(entry) {
  if (entry.buyPrice == null || entry.soldPrice == null) return null;
  return entry.soldPrice - entry.buyPrice;
}

function calcPct(entry) {
  if (entry.buyPrice == null || entry.soldPrice == null || entry.buyPrice === 0) return null;
  return ((entry.soldPrice - entry.buyPrice) / entry.buyPrice) * 100;
}

function isSold(entry) {
  return entry.soldPrice != null;
}

// ── Stats Computation ──────────────────────
function computeStats() {
  const totalSpent = entries.reduce((s, e) => s + (e.buyPrice ?? 0), 0);
  const soldEntries = entries.filter(isSold);
  const totalRevenue = soldEntries.reduce((s, e) => s + (e.soldPrice ?? 0), 0);
  const totalProfit = soldEntries.reduce((s, e) => s + (calcProfit(e) ?? 0), 0);
  const totalHolding = entries.filter(e => !isSold(e)).reduce((s, e) => s + (e.buyPrice ?? 0), 0);
  const winCount = soldEntries.filter(e => (calcProfit(e) ?? 0) > 0).length;
  const winRate = soldEntries.length > 0 ? (winCount / soldEntries.length) * 100 : null;

  const profitableEntries = soldEntries.filter(e => (calcProfit(e) ?? 0) > 0);
  const avgGain = profitableEntries.length > 0
    ? profitableEntries.reduce((s, e) => s + (calcPct(e) ?? 0), 0) / profitableEntries.length
    : null;

  // Hold duration stats (sold entries with both dates)
  const heldEntries = soldEntries.filter(e => e.buyDate && e.soldDate);
  const holdDaysArr = heldEntries.map(e => holdDays(e));
  const avgHold = holdDaysArr.length > 0
    ? Math.round(holdDaysArr.reduce((a, b) => a + b, 0) / holdDaysArr.length)
    : null;
  const maxHoldVal = holdDaysArr.length > 0 ? Math.max(...holdDaysArr) : null;
  const maxHoldEntry = maxHoldVal != null
    ? heldEntries[holdDaysArr.indexOf(maxHoldVal)]
    : null;

  return { totalSpent, totalRevenue, totalProfit, totalHolding, winRate, winCount, soldCount: soldEntries.length, avgGain, avgHold, maxHoldVal, maxHoldEntry };
}

// ── Render Functions ───────────────────────

function renderStats() {
  const s = computeStats();
  const profitSign = s.totalProfit >= 0 ? '+' : '-';

  document.getElementById('stat-spent').textContent = fmtMoney(s.totalSpent);
  document.getElementById('stat-revenue').textContent = fmtMoney(s.totalRevenue);
  
  const profitEl = document.getElementById('stat-profit');
  profitEl.textContent = (s.totalProfit >= 0 ? '+' : '') + fmtMoney(s.totalProfit).replace('$','') ;
  profitEl.className = 'stat-value ' + (s.totalProfit >= 0 ? 'green' : 'red');

  document.getElementById('stat-holding').textContent = fmtMoney(s.totalHolding);

  const winRateEl = document.getElementById('stat-winrate');
  if (s.winRate != null) {
    winRateEl.textContent = s.winRate.toFixed(0) + '%';
    winRateEl.className = 'stat-value ' + (s.winRate >= 50 ? 'green' : 'red');
  } else {
    winRateEl.textContent = '—';
    winRateEl.className = 'stat-value';
  }
  document.getElementById('stat-winrate-sub').textContent = `${s.winCount} / ${s.soldCount} sales`;

  const avgGainEl = document.getElementById('stat-avggain');
  if (s.avgGain != null) {
    avgGainEl.textContent = fmtPct(s.avgGain);
    avgGainEl.className = 'stat-value ' + (s.avgGain >= 0 ? 'green' : 'red');
  } else {
    avgGainEl.textContent = '—';
    avgGainEl.className = 'stat-value';
  }

  document.getElementById('stat-cards').textContent = entries.length;
  document.getElementById('stat-sold').textContent = s.soldCount + ' sold';

  // Hold time stats
  const avgHoldEl = document.getElementById('stat-avghold');
  avgHoldEl.textContent = fmtDays(s.avgHold);

  const maxHoldEl = document.getElementById('stat-maxhold');
  const maxHoldNameEl = document.getElementById('stat-maxhold-name');
  if (s.maxHoldVal != null) {
    maxHoldEl.textContent = fmtDays(s.maxHoldVal);
    maxHoldNameEl.textContent = s.maxHoldEntry?.name ?? '—';
  } else {
    maxHoldEl.textContent = '—';
    maxHoldNameEl.textContent = '—';
  }
}

function renderList() {
  const container = document.getElementById('entries-list');
  let filtered = entries;

  if (searchQuery) {
    const q = searchQuery.toLowerCase();
    filtered = filtered.filter(e => e.name.toLowerCase().includes(q));
  }

  if (currentFilter === 'sold') filtered = filtered.filter(isSold);
  else if (currentFilter === 'holding') filtered = filtered.filter(e => !isSold(e));

  // Sort: most recent first
  filtered = [...filtered].sort((a, b) => b.createdAt - a.createdAt);

  if (filtered.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon">🃏</div>
        <div class="empty-title">${searchQuery ? 'No cards found' : 'No entries yet'}</div>
        <div class="empty-sub">${searchQuery ? 'Try a different search' : 'Tap + to add your first card'}</div>
      </div>`;
    return;
  }

  container.innerHTML = filtered.map(entry => {
    const profit = calcProfit(entry);
    const pct = calcPct(entry);
    const sold = isSold(entry);

    const profitClass = profit == null ? 'profit-na' : profit >= 0 ? 'profit-pos' : 'profit-neg';
    const gainClass = pct == null ? '' : pct >= 0 ? 'gain-pos' : 'gain-neg';
    const profitText = profit == null ? '—' : (profit >= 0 ? '+' : '') + '$' + Math.abs(profit).toFixed(2);

    return `
      <div class="entry-card" id="card-${entry.id}">
        <div class="entry-card-top">
          <div class="entry-name">${escHtml(entry.name)}</div>
          <div class="entry-badge ${sold ? 'badge-sold' : 'badge-holding'}">${sold ? '✓ Sold' : 'Holding'}</div>
        </div>
        <div class="entry-prices">
          <div class="price-item">
            <div class="price-label">Buy Price</div>
            <div class="price-value bought">${entry.buyPrice != null ? '$'+entry.buyPrice.toFixed(2) : '—'}</div>
          </div>
          <div class="price-item">
            <div class="price-label">Sold Price</div>
            <div class="price-value ${sold ? 'sold' : 'na'}">${entry.soldPrice != null ? '$'+entry.soldPrice.toFixed(2) : '—'}</div>
          </div>
          <div class="price-item">
            <div class="price-label">Qty</div>
            <div class="price-value">${entry.qty ?? 1}x</div>
          </div>
        </div>
        <div class="entry-profit-bar">
          <span class="profit-label">Profit / Gain</span>
          <span class="profit-value ${profitClass}">${profitText}</span>
          ${pct != null ? `<span class="gain-badge ${gainClass}">${fmtPct(pct)}</span>` : ''}
        </div>
        <div class="entry-dates">
          <span>📅 Bought: ${fmtDate(entry.buyDate)}</span>
          ${isSold(entry) ? `<span>✅ Sold: ${fmtDate(entry.soldDate)}</span>` : ''}
          ${holdDays(entry) != null ? `<span>⏱ ${isSold(entry) ? 'Held' : 'Holding'}: ${fmtDays(holdDays(entry))}</span>` : ''}
        </div>
        ${entry.notes ? `<div style="font-size:12px;color:var(--text-muted);margin-top:8px;padding:0 2px">💬 ${escHtml(entry.notes)}</div>` : ''}
        <div class="entry-actions">
          <button class="btn-action btn-edit" onclick="openEdit('${entry.id}')">✏️ Edit</button>
          <button class="btn-action btn-delete" onclick="confirmDelete('${entry.id}')">🗑 Delete</button>
        </div>
      </div>`;
  }).join('');
}

function renderActivity() {
  const container = document.getElementById('activity-list');
  const sold = entries.filter(isSold).sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 20);
  
  if (sold.length === 0) {
    container.innerHTML = `<div class="empty-state"><div class="empty-icon">📋</div><div class="empty-title">No completed sales</div><div class="empty-sub">Mark a card as sold to see it here</div></div>`;
    return;
  }

  container.innerHTML = sold.map(e => {
    const profit = calcProfit(e);
    const pct = calcPct(e);
    const isPos = profit >= 0;
    return `
      <div class="activity-item">
        <div class="activity-dot ${isPos ? 'dot-green' : 'dot-red'}"></div>
        <div class="activity-text">
          <strong>${escHtml(e.name)}</strong><br>
          $${e.buyPrice?.toFixed(2)} → $${e.soldPrice?.toFixed(2)} ${pct != null ? '(' + fmtPct(pct) + ')' : ''}
        </div>
        <div class="activity-amount ${isPos ? 'profit-pos' : 'profit-neg'}">
          ${isPos ? '+' : ''}$${profit?.toFixed(2)}
        </div>
      </div>`;
  }).join('');
}

function renderAll() {
  renderStats();
  renderList();
  renderActivity();
}

function escHtml(str) {
  const d = document.createElement('div');
  d.appendChild(document.createTextNode(str));
  return d.innerHTML;
}

// ── Modal ──────────────────────────────────
function openAddModal() {
  editingId = null;
  document.getElementById('modal-title').textContent = 'Add Card Entry';
  document.getElementById('entry-form').reset();
  document.getElementById('inp-buydate').value = today(); // auto-fill today
  document.getElementById('inp-solddate').value = '';
  document.getElementById('modal-overlay').classList.add('open');
}

function openEdit(id) {
  const entry = entries.find(e => e.id === id);
  if (!entry) return;
  editingId = id;
  document.getElementById('modal-title').textContent = 'Edit Card Entry';
  document.getElementById('inp-name').value = entry.name;
  document.getElementById('inp-buy').value = entry.buyPrice ?? '';
  document.getElementById('inp-sold').value = entry.soldPrice ?? '';
  document.getElementById('inp-buydate').value = entry.buyDate ?? '';
  document.getElementById('inp-solddate').value = entry.soldDate ?? '';
  document.getElementById('inp-qty').value = entry.qty ?? 1;
  document.getElementById('inp-notes').value = entry.notes ?? '';
  document.getElementById('modal-overlay').classList.add('open');
}

function closeModal() {
  document.getElementById('modal-overlay').classList.remove('open');
  editingId = null;
}

// ── Form Submit ────────────────────────────
document.getElementById('entry-form').addEventListener('submit', function (e) {
  e.preventDefault();
  const name = document.getElementById('inp-name').value.trim();
  const buyPrice = fmt(document.getElementById('inp-buy').value);
  const soldPrice = fmt(document.getElementById('inp-sold').value);
  const buyDate = document.getElementById('inp-buydate').value || null;
  const soldDate = document.getElementById('inp-solddate').value || null;
  const qty = parseInt(document.getElementById('inp-qty').value) || 1;
  const notes = document.getElementById('inp-notes').value.trim();

  if (!name) return;

  const now = Date.now();

  if (editingId) {
    const idx = entries.findIndex(e => e.id === editingId);
    if (idx !== -1) {
      entries[idx] = { ...entries[idx], name, buyPrice, soldPrice, buyDate, soldDate, qty, notes, updatedAt: now };
    }
  } else {
    entries.push({ id: genId(), name, buyPrice, soldPrice, buyDate, soldDate, qty, notes, createdAt: now, updatedAt: now });
  }

  save();
  renderAll();
  closeModal();
  showToast(editingId ? '✏️ Entry updated!' : '✅ Card added!');
});

// ── Delete ─────────────────────────────────
function confirmDelete(id) {
  deleteTargetId = id;
  document.getElementById('confirm-overlay').classList.add('open');
}

function closeConfirm() {
  document.getElementById('confirm-overlay').classList.remove('open');
  deleteTargetId = null;
}

function doDelete() {
  if (!deleteTargetId) return;
  entries = entries.filter(e => e.id !== deleteTargetId);
  save();
  renderAll();
  closeConfirm();
  showToast('🗑 Entry deleted');
}

// ── Toast ──────────────────────────────────
function showToast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 2400);
}

// ── Tabs ───────────────────────────────────
function switchTab(tab) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
  document.getElementById('page-' + tab).classList.add('active');
  document.getElementById('tab-' + tab).classList.add('active');

  document.getElementById('fab').style.display = tab === 'cards' ? 'flex' : 'none';
}

// ── Search / Filter ────────────────────────
document.getElementById('search-input').addEventListener('input', function () {
  searchQuery = this.value.trim();
  renderList();
});

document.querySelectorAll('.filter-chip').forEach(chip => {
  chip.addEventListener('click', function () {
    currentFilter = this.dataset.filter;
    document.querySelectorAll('.filter-chip').forEach(c => c.classList.remove('active'));
    this.classList.add('active');
    renderList();
  });
});

// ── Close modal on backdrop click ─────────
document.getElementById('modal-overlay').addEventListener('click', function (e) {
  if (e.target === this) closeModal();
});

// ── Register Service Worker ────────────────
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

// ── Init ───────────────────────────────────
load();
renderAll();
switchTab('dashboard');
