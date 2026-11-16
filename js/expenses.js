/**
 * Expenses Management Module for Prime Reading Library POS
 * Tracks operational expenses: Electricity, Wi-Fi, Rent, Staff, Cleaning, etc.
 */

let expenseModalInstance = null;

const ExpensesModule = {
  init() {
    const modalEl = document.getElementById('expenseModal');
    if (modalEl) expenseModalInstance = new bootstrap.Modal(modalEl);

    this.setupEventListeners();
    this.render();
  },

  setupEventListeners() {
    // Add Expense Button
    const addBtn = document.getElementById('btn-add-expense-modal');
    if (addBtn) addBtn.addEventListener('click', () => this.openAddModal());

    // Expense Form Submit
    const form = document.getElementById('expense-form');
    if (form) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        this.handleSaveExpense();
      });
    }

    // Filter listeners
    const catFilter = document.getElementById('expense-filter-cat');
    if (catFilter) catFilter.addEventListener('change', () => this.renderTable());

    const searchInput = document.getElementById('expense-search-input');
    if (searchInput) searchInput.addEventListener('input', () => this.renderTable());
  },

  openAddModal() {
    document.getElementById('expense-form').reset();
    document.getElementById('exp-date-input').value = formatDateISO(new Date());
    if (expenseModalInstance) expenseModalInstance.show();
  },

  handleSaveExpense() {
    const title = document.getElementById('exp-title-input').value.trim();
    const category = document.getElementById('exp-cat-input').value;
    const amount = parseFloat(document.getElementById('exp-amount-input').value) || 0;
    const date = document.getElementById('exp-date-input').value;
    const paymentMode = document.getElementById('exp-mode-input').value;
    const notes = document.getElementById('exp-notes-input').value.trim();

    if (!title || amount <= 0 || !date) {
      showToast('Please enter title, valid amount, and date.', 'warning');
      return;
    }

    DataManager.createExpense({
      title,
      category,
      amount,
      date,
      paymentMode,
      notes
    });

    if (expenseModalInstance) expenseModalInstance.hide();
    showToast(`Expense of ₹${amount} recorded successfully!`, 'success');

    this.render();
    if (window.ReportsModule) ReportsModule.renderProfitLossReport();
    if (window.DashboardModule) DashboardModule.init();
  },

  render() {
    this.renderCards();
    this.renderTable();
  },

  renderCards() {
    const expenses = DataManager.getExpenses();
    const todayStr = formatDateISO(new Date());
    const currentMonthPrefix = todayStr.substring(0, 7); // YYYY-MM

    let totalMonth = 0;
    let totalToday = 0;
    const catMap = {};

    expenses.forEach(e => {
      const amt = parseFloat(e.amount) || 0;
      if (e.date && e.date.startsWith(currentMonthPrefix)) {
        totalMonth += amt;
        catMap[e.category] = (catMap[e.category] || 0) + amt;
      }
      if (e.date === todayStr) {
        totalToday += amt;
      }
    });

    let topCategory = '-';
    let maxCatAmt = 0;
    Object.keys(catMap).forEach(cat => {
      if (catMap[cat] > maxCatAmt) {
        maxCatAmt = catMap[cat];
        topCategory = cat;
      }
    });

    const monthEl = document.getElementById('exp-month-total');
    if (monthEl) monthEl.textContent = '₹' + totalMonth.toLocaleString('en-IN');

    const todayEl = document.getElementById('exp-today-total');
    if (todayEl) todayEl.textContent = '₹' + totalToday.toLocaleString('en-IN');

    const topEl = document.getElementById('exp-top-category');
    if (topEl) topEl.textContent = topCategory !== '-' ? `${topCategory} (₹${maxCatAmt.toLocaleString('en-IN')})` : '-';
  },

  renderTable() {
    const tbody = document.getElementById('expenses-table-tbody');
    if (!tbody) return;

    let expenses = DataManager.getExpenses();
    const catFilter = document.getElementById('expense-filter-cat')?.value || 'ALL';
    const searchQuery = (document.getElementById('expense-search-input')?.value || '').trim().toLowerCase();

    expenses = expenses.filter(e => {
      const matchCat = catFilter === 'ALL' || e.category === catFilter;
      const matchSearch = !searchQuery ||
        (e.title && e.title.toLowerCase().includes(searchQuery)) ||
        (e.notes && e.notes.toLowerCase().includes(searchQuery)) ||
        (e.category && e.category.toLowerCase().includes(searchQuery));
      return matchCat && matchSearch;
    });

    // Sort by date desc
    expenses.sort((a, b) => new Date(b.date) - new Date(a.date));

    if (expenses.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="7" class="text-center py-5 text-muted fs-7">
            <i class="bi bi-wallet2 fs-2 d-block mb-2 text-secondary"></i>
            No expenses found matching filter.
          </td>
        </tr>
      `;
      return;
    }

    tbody.innerHTML = '';
    expenses.forEach(e => {
      const tr = document.createElement('tr');
      const amt = parseFloat(e.amount) || 0;

      tr.innerHTML = `
        <td class="ps-3 fs-8 fw-semibold text-muted">${BillingModule.formatDisplayDate(e.date)}</td>
        <td>
          <span class="badge ${this.getCategoryBadgeClass(e.category)}">${e.category}</span>
        </td>
        <td class="fw-semibold text-dark">${e.title}</td>
        <td><span class="badge bg-light text-dark border fs-9">${e.paymentMode || 'Cash'}</span></td>
        <td class="fw-bold text-danger">₹${amt.toLocaleString('en-IN')}</td>
        <td class="fs-8 text-muted" style="max-width: 180px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${e.notes || '-'}</td>
        <td class="text-end pe-3">
          <button class="btn btn-sm btn-link text-danger p-0 border-0 btn-delete-expense" data-id="${e.id}" title="Delete Expense">
            <i class="bi bi-trash-fill"></i>
          </button>
        </td>
      `;
      tbody.appendChild(tr);
    });

    tbody.querySelectorAll('.btn-delete-expense').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-id');
        showConfirmModal('Delete Expense?', 'Are you sure you want to remove this expense entry?', 'Delete', () => {
          DataManager.deleteExpense(id);
          showToast('Expense entry deleted.', 'info');
          this.render();
          if (window.ReportsModule) ReportsModule.renderProfitLossReport();
        });
      });
    });
  },

  getCategoryBadgeClass(category) {
    switch (category) {
      case 'Electricity & AC': return 'bg-warning-subtle text-warning-emphasis border border-warning-subtle';
      case 'Wi-Fi / Internet': return 'bg-info-subtle text-info-emphasis border border-info-subtle';
      case 'Library Rent': return 'bg-danger-subtle text-danger border border-danger-subtle';
      case 'Staff Salary': return 'bg-primary-subtle text-primary border border-primary-subtle';
      case 'Cleaning & Housekeeping': return 'bg-success-subtle text-success border border-success-subtle';
      case 'Newspaper & Magazines': return 'bg-secondary-subtle text-secondary border border-secondary-subtle';
      default: return 'bg-dark-subtle text-dark border';
    }
  }
};
