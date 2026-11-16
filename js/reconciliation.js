/**
 * Comprehensive Cash and UPI Reconciliation Module
 * Prime Reading Library POS
 * 
 * Features:
 * 1. Bank & Payment Provider Statement 3-Way Auto-Reconciler
 * 2. Flags Ghost Payments (Recorded in ERP, missing in Bank)
 * 3. Flags Unclaimed Bank Credits (Received in Bank, no receipt in ERP)
 * 4. Flags Amount Mismatches
 * 5. Physical Cash Drawer Denomination Settlement (₹500, ₹200, ₹100, ₹50, ₹20, ₹10, Coins)
 * 6. Live Overage / Shortage discrepancy audit trail & archival
 */

const ReconciliationModule = {
  activeBankResults: null,
  activeDateFilter: null,

  init() {
    this.setupEventListeners();
    this.initCashDrawer();
    this.renderCashAudits();
  },

  setupEventListeners() {
    // Statement Import & Matching
    const btnMatchStatement = document.getElementById('btn-reconcile-statement');
    if (btnMatchStatement) {
      btnMatchStatement.addEventListener('click', () => this.handleProcessStatement());
    }

    const btnSampleFeed = document.getElementById('btn-load-sample-bank-feed');
    if (btnSampleFeed) {
      btnSampleFeed.addEventListener('click', () => this.loadSampleBankFeed());
    }

    // Cash Denomination Inputs Live Recalculation
    const denomInputs = document.querySelectorAll('.cash-denom-input');
    denomInputs.forEach(input => {
      input.addEventListener('input', () => this.recalculateCashDrawer());
    });

    // Save Cash Audit Form
    const cashAuditForm = document.getElementById('cash-audit-form');
    if (cashAuditForm) {
      cashAuditForm.addEventListener('submit', (e) => {
        e.preventDefault();
        this.handleSaveCashAudit();
      });
    }

    // Date filter on cash drawer
    const cashDateInput = document.getElementById('cash-drawer-date-filter');
    if (cashDateInput) {
      cashDateInput.value = formatDateISO(new Date());
      cashDateInput.addEventListener('change', () => this.recalculateCashDrawer());
    }
  },

  /**
   * 1. BANK STATEMENT & UPI RECONCILIATION
   */
  loadSampleBankFeed() {
    const today = formatDateISO(new Date());
    const sampleCSV = `Date,UTR/Reference,Amount,Description
${today},427810398214,1200.00,UPI/CR/9876543210/Gold Dipakben
${today},998811223344,1000.00,UPI/CR/9988776655/Vinay Kumar
${today},331298475812,500.00,UPI/CR/9123456780/Unregistered Student
${today},554433221100,1200.00,IMPS/CR/HDFC9988/Monthly Library Fees`;

    const textarea = document.getElementById('bank-statement-raw-input');
    if (textarea) {
      textarea.value = sampleCSV;
      showToast('Sample UPI bank statement feed loaded!', 'info');
    }
  },

  handleProcessStatement() {
    const rawText = (document.getElementById('bank-statement-raw-input')?.value || '').trim();
    if (!rawText) {
      showToast('Please paste or upload a bank/UPI statement feed first!', 'warning');
      return;
    }

    const rows = this.parseStatementText(rawText);
    if (rows.length === 0) {
      showToast('No valid transaction rows found in the statement input. Check format.', 'danger');
      return;
    }

    const results = DataManager.reconcileBankStatement(rows);
    this.activeBankResults = results;
    this.renderStatementResults(results);

    showToast(`Reconciliation complete! ${results.matched.length} matched, ${results.ghostPayments.length} ghost alerts, ${results.unclaimedBankCredits.length} unclaimed credits.`, 'success');
  },

  parseStatementText(text) {
    const lines = text.split(/\r?\n/).map(l => l.trim()).filter(l => l.length > 0);
    const parsedRows = [];

    lines.forEach((line, idx) => {
      // Skip header if found
      if (idx === 0 && (line.toLowerCase().includes('utr') || line.toLowerCase().includes('date') || line.toLowerCase().includes('amount'))) {
        return;
      }

      // Support comma-separated, tab-separated, or pipe-separated
      let parts = [];
      if (line.includes(',')) parts = line.split(',');
      else if (line.includes('\t')) parts = line.split('\t');
      else if (line.includes('|')) parts = line.split('|');
      else parts = line.split(/\s{2,}/);

      if (parts.length >= 3) {
        const dateStr = parts[0].trim();
        const utrStr = parts[1].trim();
        const amtStr = parts[2].replace(/[₹,]/g, '').trim();
        const descStr = parts[3] ? parts.slice(3).join(' ').trim() : 'Bank UPI Credit';

        const amount = parseFloat(amtStr);
        if (!isNaN(amount) && amount > 0) {
          parsedRows.push({
            date: dateStr,
            utr: utrStr,
            amount,
            description: descStr
          });
        }
      }
    });

    return parsedRows;
  },

  renderStatementResults(results) {
    const container = document.getElementById('recon-statement-results-container');
    if (!container) return;

    container.classList.remove('d-none');

    // Summary Metric Badges
    document.getElementById('recon-stat-total-feed').textContent = results.summary.totalBankRows;
    document.getElementById('recon-stat-matched-count').textContent = results.summary.totalMatched;
    document.getElementById('recon-stat-ghost-count').textContent = results.summary.totalGhostAlerts;
    document.getElementById('recon-stat-unclaimed-count').textContent = results.summary.totalUnclaimedCredits;

    // Render 1. Matched Table
    const matchedTbody = document.getElementById('recon-matched-tbody');
    if (matchedTbody) {
      if (results.matched.length === 0) {
        matchedTbody.innerHTML = '<tr><td colspan="6" class="text-center py-3 text-muted">No matched transactions found yet.</td></tr>';
      } else {
        matchedTbody.innerHTML = results.matched.map(m => `
          <tr class="table-success-subtle">
            <td class="font-monospace fs-9">${m.bankRow.date}</td>
            <td class="font-monospace fw-bold text-dark fs-9">${m.bankRow.utr}</td>
            <td>
              <strong class="d-block text-dark">${m.systemPayment.memberName}</strong>
              <small class="text-muted fs-9">Seat: ${m.systemPayment.seatNo} • Inv: ${m.systemPayment.invoiceNo}</small>
            </td>
            <td class="text-end fw-bold text-success font-monospace">₹${m.bankRow.amount.toLocaleString('en-IN')}</td>
            <td class="text-center"><span class="badge bg-success"><i class="bi bi-check2-circle me-1"></i>Verified</span></td>
            <td class="text-end">
              <button class="btn btn-xs btn-outline-success" onclick="ReconciliationModule.confirmSingleMatch('${m.systemPayment.invoiceId}', '${m.systemPayment.paymentId}', '${m.bankRow.utr}')">
                Re-confirm
              </button>
            </td>
          </tr>
        `).join('');
      }
    }

    // Render 2. Ghost Payments (In ERP, but not in Bank Statement) - DANGER
    const ghostTbody = document.getElementById('recon-ghost-tbody');
    if (ghostTbody) {
      if (results.ghostPayments.length === 0) {
        ghostTbody.innerHTML = '<tr><td colspan="6" class="text-center py-3 text-muted"><i class="bi bi-shield-check text-success me-1"></i>Zero ghost payments detected. All system entries verified.</td></tr>';
      } else {
        ghostTbody.innerHTML = results.ghostPayments.map(gp => `
          <tr class="table-danger-subtle">
            <td class="font-monospace fs-9">${gp.date}</td>
            <td>
              <strong class="d-block text-danger">${gp.memberName}</strong>
              <small class="text-muted fs-9">Seat: <strong>${gp.seatNo}</strong> • Inv: <strong>${gp.invoiceNo}</strong></small>
            </td>
            <td class="font-monospace text-muted fs-9">${gp.bankUtr || 'No UTR entered'}</td>
            <td class="text-end fw-bolder text-danger font-monospace">₹${(parseFloat(gp.amount) || 0).toLocaleString('en-IN')}</td>
            <td>
              <span class="badge bg-danger"><i class="bi bi-exclamation-triangle-fill me-1"></i>Not in Bank Feed</span>
            </td>
            <td class="text-end">
              <div class="btn-group btn-group-xs">
                <button class="btn btn-xs btn-outline-primary" onclick="SmartLedgerModule.sendWhatsAppDuesReminder('${gp.memberId || ''}')" title="Follow-up WhatsApp">
                  <i class="bi bi-whatsapp"></i>
                </button>
                <button class="btn btn-xs btn-danger fw-bold" onclick="SmartLedgerModule.handleRejectPayment('${gp.invoiceId}', '${gp.paymentId}')" title="Reject Payment & Restore Dues">
                  Rollback
                </button>
              </div>
            </td>
          </tr>
        `).join('');
      }
    }

    // Render 3. Unclaimed Bank Credits (In Bank, but not in ERP) - WARNING
    const unclaimedTbody = document.getElementById('recon-unclaimed-tbody');
    if (unclaimedTbody) {
      if (results.unclaimedBankCredits.length === 0) {
        unclaimedTbody.innerHTML = '<tr><td colspan="5" class="text-center py-3 text-muted">No unclaimed bank credits found.</td></tr>';
      } else {
        unclaimedTbody.innerHTML = results.unclaimedBankCredits.map((ub, idx) => `
          <tr class="table-warning-subtle">
            <td class="font-monospace fs-9">${ub.date}</td>
            <td class="font-monospace fw-bold text-dark fs-9">${ub.utr}</td>
            <td>${ub.description}</td>
            <td class="text-end fw-bolder text-primary font-monospace">₹${ub.amount.toLocaleString('en-IN')}</td>
            <td class="text-end">
              <button class="btn btn-xs btn-primary fw-bold" onclick="ReconciliationModule.openCreateMissingInvoice('${ub.utr}', ${ub.amount}, '${encodeURIComponent(ub.description)}')">
                <i class="bi bi-plus-circle me-1"></i>Assign to Member
              </button>
            </td>
          </tr>
        `).join('');
      }
    }
  },

  confirmSingleMatch(invoiceId, paymentId, utr) {
    DataManager.verifyPayment(invoiceId, paymentId, utr, 'Verified via Bank Statement Auto-Matcher');
    showToast(`Payment ${utr} confirmed as verified!`, 'success');
    if (window.SmartLedgerModule) {
      SmartLedgerModule.updateReconciliationBadge();
      SmartLedgerModule.renderDuesTracker();
    }
    if (window.BillingModule) BillingModule.renderHistory();
  },

  batchConfirmAllMatched() {
    if (!this.activeBankResults || this.activeBankResults.matched.length === 0) {
      showToast('No matched transactions available to confirm.', 'info');
      return;
    }

    let count = 0;
    this.activeBankResults.matched.forEach(m => {
      DataManager.verifyPayment(m.systemPayment.invoiceId, m.systemPayment.paymentId, m.bankRow.utr, 'Batch Verified via Statement Reconciler');
      count++;
    });

    showToast(`Batch reconciled and confirmed ${count} payment(s) successfully!`, 'success');
    if (window.SmartLedgerModule) {
      SmartLedgerModule.updateReconciliationBadge();
      SmartLedgerModule.renderDuesTracker();
    }
    if (window.BillingModule) BillingModule.renderHistory();
    this.handleProcessStatement();
  },

  openCreateMissingInvoice(utr, amount, descEncoded) {
    const desc = decodeURIComponent(descEncoded);
    // Switch to POS Billing and prefill UTR and amount
    const billingTab = document.getElementById('subtab-newbill-tab');
    if (billingTab) billingTab.click();

    const utrInput = document.getElementById('pos-utr-input');
    if (utrInput) utrInput.value = utr;

    const paidInput = document.getElementById('pos-paid');
    if (paidInput) paidInput.value = amount;

    const notesInput = document.getElementById('pos-notes');
    if (notesInput) notesInput.value = `Unclaimed bank credit reconciled: ${desc}`;

    showToast(`Prefilled POS form with Bank UTR ${utr} (₹${amount}). Choose member to assign.`, 'info');
  },

  /**
   * 2. CASH DRAWER PHYSICAL DENOMINATION SETTLEMENT
   */
  initCashDrawer() {
    this.recalculateCashDrawer();
  },

  recalculateCashDrawer() {
    const denominations = [
      { id: 'denom-500', val: 500 },
      { id: 'denom-200', val: 200 },
      { id: 'denom-100', val: 100 },
      { id: 'denom-50', val: 50 },
      { id: 'denom-20', val: 20 },
      { id: 'denom-10', val: 10 },
      { id: 'denom-coins', val: 1 }
    ];

    let physicalCashTotal = 0;

    denominations.forEach(d => {
      const input = document.getElementById(d.id);
      const subtotalEl = document.getElementById(d.id + '-subtotal');
      const count = parseInt(input?.value, 10) || 0;
      const subtotal = count * d.val;
      physicalCashTotal += subtotal;

      if (subtotalEl) {
        subtotalEl.textContent = '₹' + subtotal.toLocaleString('en-IN');
      }
    });

    // Query Expected Cash from DataManager
    const dateVal = document.getElementById('cash-drawer-date-filter')?.value || null;
    const expected = DataManager.getExpectedCashDrawer(dateVal);

    const physicalDisplay = document.getElementById('cash-physical-total-display');
    if (physicalDisplay) physicalDisplay.textContent = '₹' + physicalCashTotal.toLocaleString('en-IN');

    const expectedDisplay = document.getElementById('cash-expected-total-display');
    if (expectedDisplay) expectedDisplay.textContent = '₹' + expected.netExpected.toLocaleString('en-IN');

    const discrepancy = physicalCashTotal - expected.netExpected;
    const discDisplay = document.getElementById('cash-discrepancy-display');
    const discBadge = document.getElementById('cash-discrepancy-badge');

    if (discDisplay && discBadge) {
      if (Math.abs(discrepancy) < 0.01) {
        discDisplay.textContent = '₹0';
        discDisplay.className = 'fw-black text-success fs-3';
        discBadge.textContent = 'PERFECTLY BALANCED';
        discBadge.className = 'badge bg-success-subtle text-success border border-success-subtle';
      } else if (discrepancy > 0) {
        discDisplay.textContent = '+ ₹' + discrepancy.toLocaleString('en-IN');
        discDisplay.className = 'fw-black text-primary fs-3';
        discBadge.textContent = 'CASH OVERAGE (SURPLUS)';
        discBadge.className = 'badge bg-primary-subtle text-primary border border-primary-subtle';
      } else {
        discDisplay.textContent = '- ₹' + Math.abs(discrepancy).toLocaleString('en-IN');
        discDisplay.className = 'fw-black text-danger fs-3';
        discBadge.textContent = 'CASH SHORTAGE (MISSING)';
        discBadge.className = 'badge bg-danger-subtle text-danger border border-danger-subtle';
      }
    }
  },

  handleSaveCashAudit() {
    const denominations = {
      n500: parseInt(document.getElementById('denom-500')?.value, 10) || 0,
      n200: parseInt(document.getElementById('denom-200')?.value, 10) || 0,
      n100: parseInt(document.getElementById('denom-100')?.value, 10) || 0,
      n50: parseInt(document.getElementById('denom-50')?.value, 10) || 0,
      n20: parseInt(document.getElementById('denom-20')?.value, 10) || 0,
      n10: parseInt(document.getElementById('denom-10')?.value, 10) || 0,
      coins: parseInt(document.getElementById('denom-coins')?.value, 10) || 0
    };

    let physicalCash = 0;
    physicalCash += denominations.n500 * 500;
    physicalCash += denominations.n200 * 200;
    physicalCash += denominations.n100 * 100;
    physicalCash += denominations.n50 * 50;
    physicalCash += denominations.n20 * 20;
    physicalCash += denominations.n10 * 10;
    physicalCash += denominations.coins * 1;

    const dateVal = document.getElementById('cash-drawer-date-filter')?.value || formatDateISO(new Date());
    const expected = DataManager.getExpectedCashDrawer(dateVal);
    const discrepancy = physicalCash - expected.netExpected;
    const cashier = (document.getElementById('cash-audit-cashier-input')?.value || 'Admin / Desk Incharge').trim();
    const notes = (document.getElementById('cash-audit-notes-input')?.value || '').trim();

    const audit = DataManager.saveCashAudit({
      date: dateVal,
      denominations,
      physicalCash,
      expectedCash: expected.netExpected,
      discrepancy,
      cashier,
      notes
    });

    showToast(`Cash drawer audit archived successfully (${audit.id})!`, 'success');
    this.renderCashAudits();
  },

  renderCashAudits() {
    const tbody = document.getElementById('cash-audit-history-tbody');
    if (!tbody) return;

    const audits = DataManager.getCashAudits();
    if (audits.length === 0) {
      tbody.innerHTML = '<tr><td colspan="6" class="text-center py-3 text-muted">No physical cash audits archived yet.</td></tr>';
      return;
    }

    tbody.innerHTML = audits.slice(0, 10).map(a => {
      const disc = a.discrepancy || 0;
      let badge = '';
      if (Math.abs(disc) < 0.01) {
        badge = '<span class="badge bg-success-subtle text-success">Balanced</span>';
      } else if (disc > 0) {
        badge = `<span class="badge bg-primary-subtle text-primary">+₹${disc} Overage</span>`;
      } else {
        badge = `<span class="badge bg-danger-subtle text-danger">-₹${Math.abs(disc)} Shortage</span>`;
      }

      return `
        <tr>
          <td class="font-monospace fs-9">${a.id}</td>
          <td class="fs-9 text-muted">${BillingModule.formatDisplayDate(a.date)}</td>
          <td class="fw-bold">₹${a.physicalCash.toLocaleString('en-IN')}</td>
          <td class="text-muted">₹${a.expectedCash.toLocaleString('en-IN')}</td>
          <td>${badge}</td>
          <td class="fs-9 text-muted">${a.cashier}</td>
        </tr>
      `;
    }).join('');
  }
};

window.ReconciliationModule = ReconciliationModule;
