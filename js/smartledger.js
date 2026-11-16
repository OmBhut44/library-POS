/**
 * Smart Fees, Renewals, Payment Tracking & Reconciliation Module
 * Ultimate Solutions POS
 * Features:
 * 1. Complete Member-Wise Accounting Ledger (Chronological Statement with Dr/Cr and Running Balance)
 * 2. Payment Verification & Bank UTR Reconciliation Desk
 * 3. Dynamic UPI QR Code Generator with pre-filled amounts & transaction reference
 * 4. Dues Aging & Expiry Smart Recovery Center (1-7d, 8-15d, 15+d aging)
 * 5. Quick Partial/Full Due Collection & 1-Click WhatsApp Reminders
 */

const SmartLedgerModule = {
  activeMemberId: null,
  activeLedgerData: null,
  currentDuesFilter: 'all',
  ledgerModalInstance: null,
  reconciliationModalInstance: null,
  upiModalInstance: null,
  quickPayModalInstance: null,
  merchantQRModalInstance: null,
  currentQuickPayQRMode: 'dynamic',
  temporaryMerchantQRBase64: null,

  init() {
    this.setupModals();
    this.setupEventListeners();
    this.updateReconciliationBadge();
    this.renderDuesTracker();
  },

  setupModals() {
    const ledgerEl = document.getElementById('memberLedgerModal');
    if (ledgerEl && typeof bootstrap !== 'undefined') {
      this.ledgerModalInstance = new bootstrap.Modal(ledgerEl);
    }

    const reconEl = document.getElementById('paymentReconciliationModal');
    if (reconEl && typeof bootstrap !== 'undefined') {
      this.reconciliationModalInstance = new bootstrap.Modal(reconEl);
    }

    const upiEl = document.getElementById('upiPaymentQRModal');
    if (upiEl && typeof bootstrap !== 'undefined') {
      this.upiModalInstance = new bootstrap.Modal(upiEl);
    }

    const qpEl = document.getElementById('quickPayDueModal');
    if (qpEl && typeof bootstrap !== 'undefined') {
      this.quickPayModalInstance = new bootstrap.Modal(qpEl);
    }

    const mqrEl = document.getElementById('merchantQRSetupModal');
    if (mqrEl && typeof bootstrap !== 'undefined') {
      this.merchantQRModalInstance = new bootstrap.Modal(mqrEl);
    }
  },

  setupEventListeners() {
    // Top Navbar Reconciliation Badge Click
    const btnNavRecon = document.getElementById('btn-pending-reconciliation');
    if (btnNavRecon) {
      btnNavRecon.addEventListener('click', () => this.openReconciliationModal());
    }

    // Batch Reconcile Cash Button
    const btnAllCash = document.getElementById('btn-reconcile-all-cash');
    if (btnAllCash) {
      btnAllCash.addEventListener('click', () => {
        showConfirmModal(
          'Reconcile All Cash Payments?',
          'Verify and confirm all pending cash payments in the drawer?',
          'Confirm Cash Drawer',
          () => {
            const count = DataManager.verifyAllCashPayments();
            showToast(`Reconciled ${count} cash payment(s) successfully!`, 'success');
            this.updateReconciliationBadge();
            this.renderReconciliationQueue();
            if (window.BillingModule) BillingModule.renderHistory();
          }
        );
      });
    }

    // Dues Aging Filter Buttons
    document.querySelectorAll('.btn-filter-dues').forEach(btn => {
      btn.addEventListener('click', (e) => {
        document.querySelectorAll('.btn-filter-dues').forEach(b => b.classList.remove('active', 'btn-primary'));
        document.querySelectorAll('.btn-filter-dues').forEach(b => b.classList.add('btn-outline-secondary'));
        btn.classList.add('active', 'btn-primary');
        btn.classList.remove('btn-outline-secondary');
        this.currentDuesFilter = btn.dataset.filter || 'all';
        this.renderDuesTracker(this.currentDuesFilter);
      });
    });

    // Quick Pay Form Submit
    const qpForm = document.getElementById('quick-pay-form');
    if (qpForm) {
      qpForm.addEventListener('submit', (e) => {
        e.preventDefault();
        this.handleSaveQuickPay();
      });
    }

    // Quick Pay Payment Mode Change (Show UTR if UPI / Bank)
    const qpMode = document.getElementById('qp-payment-mode');
    if (qpMode) {
      qpMode.addEventListener('change', (e) => {
        const utrContainer = document.getElementById('qp-utr-container');
        if (utrContainer) {
          utrContainer.classList.toggle('d-none', e.target.value === 'Cash');
        }
      });
    }
  },

  /**
   * Updates Top Bar Unverified Payments Badge
   */
  updateReconciliationBadge() {
    const unverifiedList = DataManager.getUnreconciledPayments();
    const count = unverifiedList.length;

    const badgeContainer = document.getElementById('btn-pending-reconciliation');
    const badgeCountEl = document.getElementById('navbar-unverified-count');

    if (badgeCountEl) {
      badgeCountEl.textContent = count;
    }

    if (badgeContainer) {
      if (count > 0) {
        badgeContainer.classList.remove('d-none');
        badgeContainer.classList.add('btn-outline-warning');
        badgeContainer.classList.remove('btn-outline-secondary');
        badgeContainer.innerHTML = `<i class="bi bi-shield-exclamation text-warning me-1"></i><span class="fw-bold">${count} Unverified</span>`;
      } else {
        badgeContainer.classList.add('d-none');
      }
    }

    // Update reconciliation desk header stats if open
    const deskCountEl = document.getElementById('recon-pending-total-badge');
    if (deskCountEl) deskCountEl.textContent = `${count} Pending`;

    const totalAmt = unverifiedList.reduce((acc, p) => acc + (parseFloat(p.amount) || 0), 0);
    const deskAmtEl = document.getElementById('recon-pending-amount-display');
    if (deskAmtEl) deskAmtEl.textContent = '₹' + totalAmt.toLocaleString('en-IN');
  },

  /**
   * 1. COMPLETE MEMBER-WISE LEDGER
   */
  openMemberLedger(memberId) {
    if (!memberId) return;
    this.activeMemberId = memberId;

    const ledger = DataManager.getMemberLedger(memberId);
    if (!ledger) {
      showToast('Member financial records not found!', 'warning');
      return;
    }

    this.activeLedgerData = ledger;
    const m = ledger.member;
    const s = ledger.summary;

    // Populate Member Info Header
    document.getElementById('ledger-mem-name').textContent = m.name;
    document.getElementById('ledger-mem-seat').textContent = m.seatNo || 'General';
    document.getElementById('ledger-mem-contact').textContent = m.contact || '-';
    document.getElementById('ledger-mem-joined').textContent = BillingModule.formatDisplayDate(m.joiningDate);
    document.getElementById('ledger-mem-ending').textContent = BillingModule.formatDisplayDate(m.endingDate);
    document.getElementById('ledger-mem-shift').textContent = m.shift || 'Full Day';

    // Summary Cards
    document.getElementById('ledger-total-billed').textContent = '₹' + s.totalBilled.toLocaleString('en-IN');
    document.getElementById('ledger-total-paid').textContent = '₹' + s.totalPaidOrCredited.toLocaleString('en-IN');

    const balEl = document.getElementById('ledger-net-balance');
    const balBadge = document.getElementById('ledger-balance-status-badge');
    if (s.netBalanceDue > 0) {
      balEl.textContent = '₹' + s.netBalanceDue.toLocaleString('en-IN');
      balEl.className = 'fs-4 fw-bolder text-danger mb-0';
      balBadge.textContent = 'OUTSTANDING DUE';
      balBadge.className = 'badge bg-danger-subtle text-danger border border-danger-subtle fs-9';
    } else if (s.advanceCredit > 0) {
      balEl.textContent = '₹' + s.advanceCredit.toLocaleString('en-IN');
      balEl.className = 'fs-4 fw-bolder text-success mb-0';
      balBadge.textContent = 'ADVANCE CREDIT';
      balBadge.className = 'badge bg-success-subtle text-success border border-success-subtle fs-9';
    } else {
      balEl.textContent = '₹0';
      balEl.className = 'fs-4 fw-bolder text-dark mb-0';
      balBadge.textContent = 'ACCOUNT SETTLED';
      balBadge.className = 'badge bg-light text-muted border fs-9';
    }

    const unverifiedEl = document.getElementById('ledger-unverified-total');
    if (unverifiedEl) {
      unverifiedEl.textContent = '₹' + s.totalUnverified.toLocaleString('en-IN');
    }

    // Populate Chronological Transactions Table
    const tbody = document.getElementById('ledger-transactions-tbody');
    tbody.innerHTML = '';

    if (ledger.entries.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="7" class="text-center py-4 text-muted">
            <i class="bi bi-file-earmark-text fs-2 opacity-50 d-block mb-1"></i>
            No financial entries found for this member yet.
          </td>
        </tr>
      `;
    } else {
      ledger.entries.forEach((e, idx) => {
        const tr = document.createElement('tr');
        const isDebit = e.debit > 0;
        const isCredit = e.credit > 0;

        let statusBadge = '';
        if (e.verificationStatus === 'verified' || e.verificationStatus === 'confirmed') {
          statusBadge = '<span class="badge bg-success-subtle text-success border border-success-subtle fs-10"><i class="bi bi-check-circle-fill me-1"></i>Confirmed</span>';
        } else if (e.verificationStatus === 'pending_verification') {
          statusBadge = '<span class="badge bg-warning-subtle text-warning-emphasis border border-warning-subtle fs-10"><i class="bi bi-clock-history me-1"></i>Unverified</span>';
        } else if (e.verificationStatus === 'rejected') {
          statusBadge = '<span class="badge bg-danger-subtle text-danger border border-danger-subtle fs-10"><i class="bi bi-x-circle-fill me-1"></i>Rejected</span>';
        } else {
          statusBadge = '<span class="badge bg-light text-muted border fs-10">Billed</span>';
        }

        const balFormatted = e.runningBalance > 0
          ? `<span class="fw-bold text-danger">₹${e.runningBalance.toLocaleString('en-IN')} Dr (Due)</span>`
          : (e.runningBalance < 0
            ? `<span class="fw-bold text-success">₹${Math.abs(e.runningBalance).toLocaleString('en-IN')} Cr (Adv)</span>`
            : '<span class="text-muted font-monospace">₹0</span>');

        tr.innerHTML = `
          <td class="text-center text-muted fs-9">${idx + 1}</td>
          <td class="font-monospace fs-9 text-nowrap">${BillingModule.formatDisplayDate(e.date)}</td>
          <td class="font-monospace fs-9 fw-bold text-primary">${e.refNo}</td>
          <td>
            <div class="fw-semibold fs-9">${e.particulars}</div>
            ${e.bankUtr && e.bankUtr !== '-' ? `<small class="text-muted fs-10">UTR: ${e.bankUtr}</small>` : ''}
          </td>
          <td class="text-end font-monospace fs-9 fw-bold ${isDebit ? 'text-danger' : 'text-muted'}">
            ${isDebit ? '₹' + e.debit.toLocaleString('en-IN') : '-'}
          </td>
          <td class="text-end font-monospace fs-9 fw-bold ${isCredit ? 'text-success' : 'text-muted'}">
            ${isCredit ? '₹' + e.credit.toLocaleString('en-IN') : '-'}
          </td>
          <td class="text-end font-monospace fs-9">
            ${balFormatted}
          </td>
          <td class="text-center">
            ${statusBadge}
          </td>
        `;

        tbody.appendChild(tr);
      });
    }

    if (!this.ledgerModalInstance) {
      const ledgerEl = document.getElementById('memberLedgerModal');
      if (ledgerEl && typeof bootstrap !== 'undefined') {
        this.ledgerModalInstance = bootstrap.Modal.getInstance(ledgerEl) || new bootstrap.Modal(ledgerEl);
      }
    }
    if (this.ledgerModalInstance) this.ledgerModalInstance.show();
  },

  /**
   * Print Member Ledger Statement
   */
  printLedger() {
    if (!this.activeLedgerData) return;

    const printable = document.getElementById('ledger-printable-statement');
    if (!printable) return;

    let printSection = document.getElementById('print-section');
    if (!printSection) {
      printSection = document.createElement('div');
      printSection.id = 'print-section';
      document.body.appendChild(printSection);
    }

    const settings = DataManager.getSettings();
    const m = this.activeLedgerData.member;
    const s = this.activeLedgerData.summary;

    let rowsHTML = '';
    this.activeLedgerData.entries.forEach((e, idx) => {
      rowsHTML += `
        <tr>
          <td style="text-align: center; font-size: 8pt; padding: 4px;">${idx + 1}</td>
          <td style="font-size: 8pt; padding: 4px; white-space: nowrap;">${BillingModule.formatDisplayDate(e.date)}</td>
          <td style="font-size: 8pt; padding: 4px; font-weight: bold;">${e.refNo}</td>
          <td style="font-size: 8pt; padding: 4px;">${e.particulars}</td>
          <td style="text-align: right; font-size: 8pt; padding: 4px; font-weight: bold;">${e.debit > 0 ? '₹' + e.debit.toLocaleString('en-IN') : '-'}</td>
          <td style="text-align: right; font-size: 8pt; padding: 4px; font-weight: bold;">${e.credit > 0 ? '₹' + e.credit.toLocaleString('en-IN') : '-'}</td>
          <td style="text-align: right; font-size: 8pt; padding: 4px; font-weight: bold;">${e.runningBalance > 0 ? '₹' + e.runningBalance.toLocaleString('en-IN') + ' Dr' : (e.runningBalance < 0 ? '₹' + Math.abs(e.runningBalance).toLocaleString('en-IN') + ' Cr' : '₹0')}</td>
        </tr>
      `;
    });

    const statementHTML = `
      <div style="font-family: 'Plus Jakarta Sans', Arial, sans-serif; padding: 10mm; color: #000; background: #fff;">
        <!-- Header -->
        <div style="display: flex; justify-content: space-between; border-bottom: 2px solid #000; padding-bottom: 8px; margin-bottom: 12px;">
          <div>
            <h2 style="margin: 0; font-size: 16pt; font-weight: bold; text-transform: uppercase;">${settings.libraryName || 'ULTIMATE SOLUTIONS'}</h2>
            <div style="font-size: 9pt; color: #555;">${settings.address || 'Near Station Road'} • Ph: ${settings.phone || '9876543210'}</div>
          </div>
          <div style="text-align: right;">
            <div style="font-size: 13pt; font-weight: bold; text-transform: uppercase; color: #000;">STUDENT ACCOUNT LEDGER</div>
            <div style="font-size: 8pt; color: #555;">Statement Generated: ${new Date().toLocaleDateString('en-IN')}</div>
          </div>
        </div>

        <!-- Member Meta Grid -->
        <table style="width: 100%; border-collapse: collapse; margin-bottom: 12px; font-size: 9pt; background: #f8fafc; border: 1px solid #cbd5e1;">
          <tr>
            <td style="padding: 6px 10px; width: 33%;"><strong>Student Name:</strong> ${m.name}</td>
            <td style="padding: 6px 10px; width: 33%;"><strong>Seat Number:</strong> ${m.seatNo || 'General'}</td>
            <td style="padding: 6px 10px; width: 33%;"><strong>Mobile Contact:</strong> ${m.contact || '-'}</td>
          </tr>
          <tr>
            <td style="padding: 6px 10px;"><strong>Shift Time:</strong> ${m.shift || 'Full Day'}</td>
            <td style="padding: 6px 10px;"><strong>Admission Date:</strong> ${BillingModule.formatDisplayDate(m.joiningDate)}</td>
            <td style="padding: 6px 10px;"><strong>Subscription Expiry:</strong> ${BillingModule.formatDisplayDate(m.endingDate)}</td>
          </tr>
        </table>

        <!-- Transactions Ledger Table -->
        <table style="width: 100%; border-collapse: collapse; margin-bottom: 16px; border: 1.5px solid #000;">
          <thead>
            <tr style="background-color: #f1f5f9; border-bottom: 1.5px solid #000; font-size: 8.5pt;">
              <th style="padding: 6px; text-align: center; width: 5%;">#</th>
              <th style="padding: 6px; text-align: left; width: 12%;">Date</th>
              <th style="padding: 6px; text-align: left; width: 15%;">Ref / Voucher</th>
              <th style="padding: 6px; text-align: left; width: 36%;">Particulars</th>
              <th style="padding: 6px; text-align: right; width: 11%;">Debit (₹)</th>
              <th style="padding: 6px; text-align: right; width: 11%;">Credit (₹)</th>
              <th style="padding: 6px; text-align: right; width: 10%;">Balance (₹)</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHTML}
          </tbody>
          <tfoot>
            <tr style="border-top: 1.5px solid #000; font-weight: bold; font-size: 9pt; background-color: #f8fafc;">
              <td colspan="4" style="padding: 6px; text-align: right;">TOTALS:</td>
              <td style="padding: 6px; text-align: right;">₹${s.totalBilled.toLocaleString('en-IN')}</td>
              <td style="padding: 6px; text-align: right;">₹${s.totalPaidOrCredited.toLocaleString('en-IN')}</td>
              <td style="padding: 6px; text-align: right; color: ${s.netBalanceDue > 0 ? '#b91c1c' : '#15803d'};">
                ${s.netBalanceDue > 0 ? '₹' + s.netBalanceDue.toLocaleString('en-IN') + ' Due' : (s.advanceCredit > 0 ? '₹' + s.advanceCredit.toLocaleString('en-IN') + ' Adv' : '₹0')}
              </td>
            </tr>
          </tfoot>
        </table>

        <!-- Footer Signatures -->
        <div style="display: flex; justify-content: space-between; margin-top: 25mm; padding-top: 6px;">
          <div style="border-top: 1px solid #000; width: 200px; text-align: center; font-size: 8pt; padding-top: 4px;">
            Student Signature
          </div>
          <div style="border-top: 1px solid #000; width: 220px; text-align: center; font-size: 8pt; padding-top: 4px;">
            Authorized Signatory / Stamp
          </div>
        </div>
      </div>
    `;

    // Dynamic style injection for portrait ledger print
    let printStyle = document.getElementById('ledger-print-style');
    if (!printStyle) {
      printStyle = document.createElement('style');
      printStyle.id = 'ledger-print-style';
      document.head.appendChild(printStyle);
    }

    printStyle.innerHTML = `
      @media print {
        @page { size: A4 portrait !important; margin: 8mm !important; }
        html, body { margin: 0 !important; padding: 0 !important; background: #fff !important; }
        #print-section { display: block !important; width: 100% !important; }
      }
    `;

    printSection.innerHTML = statementHTML;
    window.print();

    setTimeout(() => {
      printSection.innerHTML = '';
      if (printStyle) printStyle.remove();
    }, 1500);
  },

  /**
   * Download Member Ledger PDF
   */
  downloadLedgerPDF() {
    if (!this.activeLedgerData) return;

    const printable = document.getElementById('ledger-printable-statement');
    if (!printable || typeof html2pdf === 'undefined') {
      this.printLedger();
      return;
    }

    const m = this.activeLedgerData.member;
    const opt = {
      margin: 8,
      filename: `Statement_${m.name.replace(/\s+/g, '_')}_${m.seatNo || 'Seat'}.pdf`,
      image: { type: 'jpeg', quality: 0.98 },
      html2canvas: { scale: 2, useCORS: true },
      jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }
    };

    showToast('Generating Member Account Statement PDF...', 'info');
    html2pdf().set(opt).from(printable).save().then(() => {
      showToast('Statement PDF downloaded successfully!', 'success');
    }).catch(err => {
      console.error(err);
      this.printLedger();
    });
  },

  /**
   * 2. PAYMENT RECONCILIATION SWITCHBOARD
   */
  openReconciliationModal() {
    this.renderReconciliationQueue();
    if (!this.reconciliationModalInstance) {
      const reconEl = document.getElementById('paymentReconciliationModal');
      if (reconEl && typeof bootstrap !== 'undefined') {
        this.reconciliationModalInstance = bootstrap.Modal.getInstance(reconEl) || new bootstrap.Modal(reconEl);
      }
    }
    if (this.reconciliationModalInstance) this.reconciliationModalInstance.show();
  },

  renderReconciliationQueue() {
    const container = document.getElementById('recon-queue-container');
    if (!container) return;

    const unverifiedList = DataManager.getUnreconciledPayments();
    this.updateReconciliationBadge();

    if (unverifiedList.length === 0) {
      container.innerHTML = `
        <div class="text-center py-5 text-muted">
          <i class="bi bi-shield-check fs-1 text-success d-block mb-2"></i>
          <h6 class="fw-bold text-dark">All Payments Reconciled & Verified!</h6>
          <small>Zero unverified UPI or cash receipts pending verification.</small>
        </div>
      `;
      return;
    }

    let cardsHTML = '';
    unverifiedList.forEach((item, index) => {
      const isUPI = (item.paymentMode || '').toLowerCase().includes('upi') || (item.paymentMode || '').toLowerCase().includes('online');
      cardsHTML += `
        <div class="card border-0 shadow-sm rounded-4 p-3 mb-3 bg-white recon-card" id="recon-card-${item.paymentId}">
          <div class="row g-3 align-items-center">
            
            <!-- Student & Seat Info -->
            <div class="col-12 col-md-4">
              <div class="d-flex align-items-center gap-2">
                <span class="badge ${isUPI ? 'bg-primary-subtle text-primary border border-primary-subtle' : 'bg-success-subtle text-success border border-success-subtle'} fs-9">
                  <i class="bi ${isUPI ? 'bi-qr-code' : 'bi-cash-stack'} me-1"></i>${item.paymentMode}
                </span>
                <span class="badge bg-light text-muted border fs-9">Seat ${item.seatNo || 'General'}</span>
              </div>
              <strong class="d-block text-dark fs-7 mt-1">${item.memberName}</strong>
              <small class="text-muted fs-9 d-block">Inv: <strong>${item.invoiceNo}</strong> • Date: ${BillingModule.formatDisplayDate(item.paymentDate)}</small>
            </div>

            <!-- Amount & Details -->
            <div class="col-12 col-md-3">
              <span class="text-muted fs-9 d-block">Amount Received:</span>
              <div class="fs-5 fw-bolder text-dark">₹${(item.amount || 0).toLocaleString('en-IN')}</div>
              <small class="text-muted fs-9">Pending Verification</small>
            </div>

            <!-- UTR & Actions -->
            <div class="col-12 col-md-5">
              <div class="d-flex flex-column gap-2">
                <div class="input-group input-group-sm">
                  <span class="input-group-text bg-light text-muted fs-9">UTR / Ref:</span>
                  <input type="text" class="form-control form-control-sm font-monospace recon-utr-input"
                    id="recon-utr-${item.paymentId}"
                    placeholder="e.g. 427810398214"
                    value="${item.bankUtr || ''}">
                </div>

                <div class="d-flex gap-2 justify-content-end">
                  <button type="button" class="btn btn-outline-danger btn-sm py-1 px-2.5 fs-9"
                    onclick="SmartLedgerModule.handleRejectPayment('${item.invoiceId}', '${item.paymentId}')">
                    <i class="bi bi-x-circle me-1"></i>Reject
                  </button>
                  <button type="button" class="btn btn-success btn-sm py-1 px-3 fs-9 fw-bold shadow-sm"
                    onclick="SmartLedgerModule.handleVerifyPayment('${item.invoiceId}', '${item.paymentId}')">
                    <i class="bi bi-check2-circle me-1"></i>Confirm & Verify
                  </button>
                </div>
              </div>
            </div>

          </div>
        </div>
      `;
    });

    container.innerHTML = cardsHTML;
  },

  handleVerifyPayment(invoiceId, paymentId) {
    const utrInput = document.getElementById(`recon-utr-${paymentId}`);
    const utr = utrInput ? utrInput.value.trim() : '';

    const res = DataManager.verifyPayment(invoiceId, paymentId, utr, 'Verified via Reconciliation Desk');
    if (res) {
      showToast(`Payment of ₹${res.payment.amount} confirmed & verified!`, 'success');
      this.updateReconciliationBadge();
      this.renderReconciliationQueue();
      if (window.BillingModule) BillingModule.renderHistory();
      if (this.activeMemberId) this.openMemberLedger(this.activeMemberId);
    }
  },

  handleRejectPayment(invoiceId, paymentId) {
    showConfirmModal(
      'Reject Uncredited Payment?',
      'Mark this payment as rejected? The invoice due balance will be restored immediately.',
      'Reject Payment',
      () => {
        const res = DataManager.rejectPayment(invoiceId, paymentId, 'Payment uncredited / verification failed');
        if (res) {
          showToast('Payment rejected. Invoice balance restored.', 'warning');
          this.updateReconciliationBadge();
          this.renderReconciliationQueue();
          if (window.BillingModule) BillingModule.renderHistory();
          if (this.activeMemberId) this.openMemberLedger(this.activeMemberId);
        }
      }
    );
  },

  /**
   * 3. DYNAMIC UPI QR CODE GENERATOR
   */
  openUPIPaymentModal({ amount, invoiceNo, memberName, seatNo, note } = {}) {
    const settings = DataManager.getSettings();
    const upiId = settings.upiId || 'prime@upi';
    const libName = settings.libraryName || 'Ultimate Solutions';
    const amt = parseFloat(amount) || 0;
    const invNo = invoiceNo || ('INV-' + Date.now().toString().slice(-6));

    document.getElementById('upi-modal-amount').textContent = '₹' + amt.toLocaleString('en-IN');
    document.getElementById('upi-modal-vpa').textContent = upiId;
    document.getElementById('upi-modal-student').textContent = `${memberName || 'Student'} (${seatNo || 'Seat'})`;
    document.getElementById('upi-modal-inv').textContent = invNo;

    // Standard NPCI UPI URI Scheme
    const upiUri = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(libName)}&am=${amt.toFixed(2)}&cu=INR&tr=${encodeURIComponent(invNo)}&tn=${encodeURIComponent('Fee_' + (memberName || 'Library'))}`;

    // Render QR Code using QRCode.js
    const qrContainer = document.getElementById('upi-qrcode-container');
    qrContainer.innerHTML = '';

    if (typeof QRCode !== 'undefined') {
      new QRCode(qrContainer, {
        text: upiUri,
        width: 190,
        height: 190,
        colorDark: '#0f172a',
        colorLight: '#ffffff',
        correctLevel: QRCode.CorrectLevel.H
      });
    }

    // Set copy link button
    const copyBtn = document.getElementById('btn-copy-upi-link');
    if (copyBtn) {
      copyBtn.onclick = () => {
        navigator.clipboard.writeText(upiUri).then(() => {
          showToast('UPI payment link copied to clipboard!', 'success');
        });
      };
    }

    if (this.upiModalInstance) this.upiModalInstance.show();
  },

  /**
   * 4. DUES AGING & EXPIRY RECOVERY CENTER
   */
  renderDuesTracker(filter = 'all') {
    const tbody = document.getElementById('dues-tracker-tbody');
    if (!tbody) return;

    const aging = DataManager.getDuesAgingSummary();
    const renewals = DataManager.getUpcomingRenewalsSummary();

    // Update Top Metric Badges
    const totalDueEl = document.getElementById('metric-total-dues-amount');
    if (totalDueEl) totalDueEl.textContent = '₹' + aging.totalDueAmount.toLocaleString('en-IN');

    const graceCountEl = document.getElementById('badge-dues-grace-count');
    if (graceCountEl) graceCountEl.textContent = aging.grace.length;

    const moderateCountEl = document.getElementById('badge-dues-mod-count');
    if (moderateCountEl) moderateCountEl.textContent = aging.moderate.length;

    const criticalCountEl = document.getElementById('badge-dues-crit-count');
    if (criticalCountEl) criticalCountEl.textContent = aging.critical.length;

    const expiredCountEl = document.getElementById('badge-dues-expired-count');
    if (expiredCountEl) expiredCountEl.textContent = renewals.expired.length;

    // Filter Items
    let items = [];
    if (filter === 'grace') {
      items = aging.grace.map(i => ({ ...i, category: 'Grace Period (1-7d)', badgeClass: 'bg-primary-subtle text-primary border border-primary-subtle' }));
    } else if (filter === 'moderate') {
      items = aging.moderate.map(i => ({ ...i, category: 'Follow-up Due (8-15d)', badgeClass: 'bg-warning-subtle text-warning-emphasis border border-warning-subtle' }));
    } else if (filter === 'critical') {
      items = aging.critical.map(i => ({ ...i, category: 'Critical Overdue (15+d)', badgeClass: 'bg-danger-subtle text-danger border border-danger-subtle' }));
    } else if (filter === 'expired') {
      items = renewals.expired.map(i => ({
        member: i.member,
        dueAmount: i.dues,
        daysOverdue: Math.abs(i.daysLeft),
        seatNo: i.seatNo,
        contact: i.contact,
        category: 'Subscription Expired',
        badgeClass: 'bg-danger text-white'
      }));
    } else {
      // All Dues combined
      const all = [
        ...aging.critical.map(i => ({ ...i, category: 'Critical Overdue (15+d)', badgeClass: 'bg-danger-subtle text-danger border border-danger-subtle' })),
        ...aging.moderate.map(i => ({ ...i, category: 'Follow-up Due (8-15d)', badgeClass: 'bg-warning-subtle text-warning-emphasis border border-warning-subtle' })),
        ...aging.grace.map(i => ({ ...i, category: 'Grace Period (1-7d)', badgeClass: 'bg-primary-subtle text-primary border border-primary-subtle' }))
      ];
      items = all;
    }

    tbody.innerHTML = '';
    if (items.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="7" class="text-center py-4 text-muted">
            <i class="bi bi-check-circle-fill text-success fs-3 d-block mb-1"></i>
            Zero dues found under this filter!
          </td>
        </tr>
      `;
      return;
    }

    items.forEach((item, index) => {
      const m = item.member;
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td class="text-center text-muted fs-9">${index + 1}</td>
        <td>
          <div class="d-flex align-items-center gap-2">
            <div class="p-1.5 bg-primary bg-opacity-10 text-primary rounded-2 fw-bold fs-9 text-nowrap">${m.seatNo || 'Gen'}</div>
            <div>
              <strong class="d-block fs-8 text-dark">${m.name}</strong>
              <small class="text-muted fs-9">${m.contact}</small>
            </div>
          </div>
        </td>
        <td>
          <span class="badge ${item.badgeClass} fs-9">${item.category}</span>
          <small class="d-block text-muted fs-10 mt-0.5">${item.daysOverdue} days</small>
        </td>
        <td>
          <small class="text-muted fs-9 font-monospace">${BillingModule.formatDisplayDate(m.endingDate)}</small>
        </td>
        <td class="text-end font-monospace fs-7 fw-bolder text-danger">
          ₹${(item.dueAmount || 0).toLocaleString('en-IN')}
        </td>
        <td class="text-end">
          <div class="d-flex gap-1 justify-content-end">
            <!-- Collect Payment -->
            <button class="btn btn-sm btn-success py-1 px-2.5 fs-9 fw-semibold shadow-sm"
              title="Collect Partial or Full Payment"
              onclick="SmartLedgerModule.openQuickPayModal('${m.id}')">
              <i class="bi bi-cash-coin me-1"></i>Collect
            </button>

            <!-- UPI QR -->
            <button class="btn btn-sm btn-outline-primary py-1 px-2 fs-9"
              title="Show Instant UPI QR Code"
              onclick="SmartLedgerModule.openUPIPaymentModal({ amount: ${item.dueAmount}, memberName: '${m.name}', seatNo: '${m.seatNo}' })">
              <i class="bi bi-qr-code"></i>
            </button>

            <!-- Ledger -->
            <button class="btn btn-sm btn-outline-secondary py-1 px-2 fs-9"
              title="View Account Ledger"
              onclick="SmartLedgerModule.openMemberLedger('${m.id}')">
              <i class="bi bi-file-earmark-spreadsheet"></i>
            </button>

            <!-- WhatsApp Reminder -->
            <button class="btn btn-sm btn-outline-success py-1 px-2 fs-9"
              title="Send WhatsApp Dues Reminder"
              onclick="SmartLedgerModule.sendWhatsAppDuesReminder('${m.id}')">
              <i class="bi bi-whatsapp"></i>
            </button>
          </div>
        </td>
      `;
      tbody.appendChild(tr);
    });
  },

  /**
   * 5. QUICK DUE PAYMENT COLLECTION
  /**
   * Quick Pay Member Dues Modal
   */
  openQuickPayModal(memberId, invoiceId = null) {
    const member = DataManager.getMemberById(memberId);
    if (!member) {
      if (typeof showToast === 'function') showToast('Member not found!', 'warning');
      return;
    }

    if (!this.quickPayModalInstance) {
      const qpEl = document.getElementById('quickPayDueModal');
      if (qpEl && typeof bootstrap !== 'undefined') {
        this.quickPayModalInstance = bootstrap.Modal.getInstance(qpEl) || new bootstrap.Modal(qpEl);
      }
    }

    const idEl = document.getElementById('qp-member-id');
    if (idEl) idEl.value = member.id;
    const invIdEl = document.getElementById('qp-invoice-id');
    if (invIdEl) invIdEl.value = invoiceId || '';

    const nameEl = document.getElementById('qp-student-name');
    if (nameEl) nameEl.textContent = member.name;
    const seatEl = document.getElementById('qp-student-seat');
    if (seatEl) seatEl.textContent = member.seatNo || 'General';
    const contactEl = document.getElementById('qp-student-contact');
    if (contactEl) contactEl.textContent = member.contact || '';

    let dues = parseFloat(member.feesLeft) || 0;
    if (invoiceId) {
      const inv = DataManager.getInvoices().find(i => String(i.id) === String(invoiceId));
      if (inv && inv.balanceDue !== undefined) {
        dues = parseFloat(inv.balanceDue) || 0;
      }
    }

    const dueEl = document.getElementById('qp-current-due');
    if (dueEl) dueEl.textContent = '₹' + dues.toLocaleString('en-IN');
    const amtEl = document.getElementById('qp-amount-input');
    if (amtEl) amtEl.value = dues > 0 ? dues : '';
    const dateEl = document.getElementById('qp-date-input');
    if (dateEl) dateEl.value = new Date().toISOString().split('T')[0];
    const utrEl = document.getElementById('qp-utr-input');
    if (utrEl) utrEl.value = '';
    const notesEl = document.getElementById('qp-notes-input');
    if (notesEl) notesEl.value = 'Dues payment received';

    if (this.quickPayModalInstance) {
      this.quickPayModalInstance.show();
    } else {
      const qpEl = document.getElementById('quickPayDueModal');
      if (qpEl && typeof bootstrap !== 'undefined') {
        this.quickPayModalInstance = new bootstrap.Modal(qpEl);
        this.quickPayModalInstance.show();
      }
    }
  },

  handleSaveQuickPay() {
    const memberId = document.getElementById('qp-member-id').value;
    const amount = parseFloat(document.getElementById('qp-amount-input').value) || 0;
    const date = document.getElementById('qp-date-input').value;
    const paymentMode = document.getElementById('qp-payment-mode').value;
    const bankUtr = document.getElementById('qp-utr-input').value.trim();
    const notes = document.getElementById('qp-notes-input').value.trim();
    const isVerified = document.getElementById('qp-verify-immediate').checked;

    if (amount <= 0) {
      showToast('Please enter a valid payment amount.', 'warning');
      return;
    }

    const member = DataManager.getMemberById(memberId);
    if (!member) return;

    // Find the latest invoice with balance due, or create a settlement invoice
    const invoices = DataManager.getInvoices().filter(i => String(i.memberId) === String(memberId));
    let targetInvoice = invoices.find(i => parseFloat(i.balanceDue) > 0) || invoices[0];

    if (!targetInvoice) {
      // Create a dues clearance receipt invoice
      targetInvoice = DataManager.createInvoice({
        memberId: member.id,
        memberName: member.name,
        memberContact: member.contact,
        seatNo: member.seatNo,
        date,
        items: [{ description: 'Library Fees & Outstanding Dues Settlement', amount }],
        subtotal: amount,
        grandTotal: amount,
        amountPaid: amount,
        balanceDue: 0,
        paymentMode,
        bankUtr,
        isVerified,
        notes
      });
    } else {
      DataManager.recordPayment(targetInvoice.id, {
        amount,
        date,
        paymentMode,
        bankUtr,
        isVerified,
        notes
      });
    }

    if (this.quickPayModalInstance) this.quickPayModalInstance.hide();
    showToast(`Payment of ₹${amount.toLocaleString('en-IN')} recorded for ${member.name}!`, 'success');

    this.updateReconciliationBadge();
    this.renderDuesTracker(this.currentDuesFilter);
    if (window.BillingModule) BillingModule.renderHistory();
    if (window.MembersModule) MembersModule.renderTable();
    if (window.DashboardModule) DashboardModule.init();
  },

  sendWhatsAppDuesReminder(memberId) {
    const member = DataManager.getMemberById(memberId);
    if (!member) return;

    const settings = DataManager.getSettings();
    const dues = parseFloat(member.feesLeft) || 0;
    const upiId = settings.upiId || 'prime@upi';

    const msg = `*ULTIMATE SOLUTIONS - PAYMENT REMINDER*
---------------------------------------
Dear *${member.name}* (Seat: *${member.seatNo || 'General'}*),

This is a gentle reminder that your library membership fee balance of *₹${dues.toLocaleString('en-IN')}* is pending.

📅 Due Date: ${BillingModule.formatDisplayDate(member.endingDate)}
💳 Instant UPI Payment: *${upiId}*

Kindly clear your outstanding balance to avoid seat cancellation.
Thank you for your cooperation!
---------------------------------------
_${settings.libraryName}_`;

    const cleanPhone = (member.contact || '').replace(/\D/g, '');
    const fullPhone = cleanPhone.length === 10 ? '91' + cleanPhone : cleanPhone;
    const url = `https://wa.me/${fullPhone}?text=${encodeURIComponent(msg)}`;

    window.open(url, '_blank');
  },

  // ==========================================
  // DEDICATED STUDENT LEDGER PAGE METHODS
  // ==========================================
  activeLedgerPageMemberId: null,

  renderLedgerPage(memberId = null) {
    const selectEl = document.getElementById('ledger-page-member-select');
    if (!selectEl) return;

    const allMembers = DataManager.getMembers().filter(m => m.status !== 'vacated');
    const prevVal = memberId || selectEl.value || this.activeLedgerPageMemberId;

    selectEl.innerHTML = '<option value="">-- Choose Member to Load Ledger --</option>';
    allMembers.forEach(m => {
      const opt = document.createElement('option');
      opt.value = m.id;
      const ledger = DataManager.getMemberLedger(m.id);
      const due = ledger && ledger.summary ? ledger.summary.netBalanceDue : 0;
      const dueText = due > 0 ? ` [₹${due.toLocaleString('en-IN')} Due]` : ' [Settled]';
      opt.textContent = `${m.name} (Seat ${m.seatNo || 'General'}) - ${m.shift || 'Full Day'}${dueText}`;
      if (String(m.id) === String(prevVal)) opt.selected = true;
      selectEl.appendChild(opt);
    });

    const targetId = selectEl.value || (allMembers.length > 0 ? allMembers[0].id : null);
    if (!targetId) {
      const tbody = document.getElementById('ledger-page-transactions-tbody');
      if (tbody) {
        tbody.innerHTML = `
          <tr><td colspan="9" class="text-center py-5 text-muted">No active members found in the library database.</td></tr>
        `;
      }
      return;
    }

    if (selectEl.value !== String(targetId)) selectEl.value = targetId;
    this.activeLedgerPageMemberId = targetId;

    const ledger = DataManager.getMemberLedger(targetId);
    if (!ledger) return;

    const m = ledger.member;
    const s = ledger.summary;

    // Header Profile
    const avatarEl = document.getElementById('ledger-page-avatar');
    if (avatarEl) {
      const initials = (m.name || 'PL').split(' ').map(n => n[0]).slice(0, 2).join('').toUpperCase();
      avatarEl.textContent = initials;
    }
    const nameEl = document.getElementById('ledger-page-name');
    if (nameEl) nameEl.textContent = m.name;
    const seatEl = document.getElementById('ledger-page-seat');
    if (seatEl) seatEl.textContent = m.seatNo || 'General';
    const shiftEl = document.getElementById('ledger-page-shift');
    if (shiftEl) shiftEl.textContent = m.shift || 'Full Day';
    const planEl = document.getElementById('ledger-page-plan');
    if (planEl) planEl.textContent = m.planName || (m.subscriptionDays ? `${m.subscriptionDays} Days` : 'Monthly');
    const phoneEl = document.getElementById('ledger-page-phone');
    if (phoneEl) phoneEl.textContent = m.contact || '-';
    const memIdEl = document.getElementById('ledger-page-member-id');
    if (memIdEl) memIdEl.textContent = m.id;
    const valEl = document.getElementById('ledger-page-validity');
    if (valEl) valEl.textContent = `Valid: ${BillingModule.formatDisplayDate(m.joiningDate)} to ${BillingModule.formatDisplayDate(m.endingDate)}`;

    // 4 Summary Stat Cards
    const statBilled = document.getElementById('ledger-page-stat-billed');
    if (statBilled) statBilled.textContent = '₹' + s.totalBilled.toLocaleString('en-IN');
    const statPaid = document.getElementById('ledger-page-stat-paid');
    if (statPaid) statPaid.textContent = '₹' + s.totalPaidOrCredited.toLocaleString('en-IN');
    const statPending = document.getElementById('ledger-page-stat-pending');
    if (statPending) statPending.textContent = '₹' + s.totalUnverified.toLocaleString('en-IN');
    
    const balEl = document.getElementById('ledger-page-stat-balance');
    if (balEl) {
      if (s.netBalanceDue > 0) {
        balEl.textContent = '₹' + s.netBalanceDue.toLocaleString('en-IN');
        balEl.className = 'fw-bolder mb-0 mt-1 text-danger';
      } else if (s.advanceCredit > 0) {
        balEl.textContent = '₹' + s.advanceCredit.toLocaleString('en-IN') + ' (Credit)';
        balEl.className = 'fw-bolder mb-0 mt-1 text-success';
      } else {
        balEl.textContent = '₹0';
        balEl.className = 'fw-bolder mb-0 mt-1 text-dark';
      }
    }

    // Transactions Table
    const tbody = document.getElementById('ledger-page-transactions-tbody');
    if (!tbody) return;
    tbody.innerHTML = '';

    if (ledger.entries.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="9" class="text-center py-5 text-muted">
            <i class="bi bi-file-earmark-text fs-2 opacity-50 d-block mb-1"></i>
            No financial entries found for this member yet.
          </td>
        </tr>
      `;
    } else {
      ledger.entries.forEach(e => {
        const tr = document.createElement('tr');
        const isDebit = e.debit > 0;
        const isCredit = e.credit > 0;

        let statusBadge = '';
        if (e.verificationStatus === 'verified' || e.verificationStatus === 'confirmed') {
          statusBadge = '<span class="badge bg-success-subtle text-success border border-success-subtle fs-10"><i class="bi bi-check-circle-fill me-1"></i>Confirmed</span>';
        } else if (e.verificationStatus === 'pending_verification') {
          statusBadge = '<span class="badge bg-warning-subtle text-warning-emphasis border border-warning-subtle fs-10"><i class="bi bi-clock-history me-1"></i>Unverified</span>';
        } else if (e.verificationStatus === 'rejected') {
          statusBadge = '<span class="badge bg-danger-subtle text-danger border border-danger-subtle fs-10"><i class="bi bi-x-circle-fill me-1"></i>Rejected</span>';
        } else {
          statusBadge = '<span class="badge bg-light text-muted border fs-10">Billed</span>';
        }

        const balFormatted = e.runningBalance > 0
          ? `<span class="fw-bold text-danger">₹${e.runningBalance.toLocaleString('en-IN')} Dr</span>`
          : (e.runningBalance < 0
            ? `<span class="fw-bold text-success">₹${Math.abs(e.runningBalance).toLocaleString('en-IN')} Cr</span>`
            : '<span class="text-muted font-monospace">₹0</span>');

        tr.innerHTML = `
          <td class="ps-4 text-nowrap"><span class="fw-semibold">${BillingModule.formatDisplayDate(e.date)}</span></td>
          <td><span class="badge bg-light text-dark border font-monospace fs-10">${e.referenceNo}</span></td>
          <td>
            <div class="fw-bold text-dark">${e.description}</div>
            ${e.notes ? `<small class="text-muted fs-10 fst-italic">${e.notes}</small>` : ''}
          </td>
          <td>
            <span class="badge bg-light text-secondary border fs-10">${e.paymentMode || '-'}</span>
            ${e.bankUtr ? `<div class="fs-10 text-primary font-monospace mt-0.5">UTR: ${e.bankUtr}</div>` : ''}
          </td>
          <td class="text-end text-danger fw-bold">${isDebit ? '₹' + e.debit.toLocaleString('en-IN') : '-'}</td>
          <td class="text-end text-success fw-bold">${isCredit ? '₹' + e.credit.toLocaleString('en-IN') : '-'}</td>
          <td class="text-end">${balFormatted}</td>
          <td class="text-center">${statusBadge}</td>
          <td class="pe-4 text-end">
            ${e.type === 'payment' || e.credit > 0 ? `
              <button class="btn btn-outline-secondary btn-sm py-0 px-1.5 rounded-2 fs-10" title="Print Slip" onclick="SmartLedgerModule.printQuickPayReceipt('${e.referenceNo}', '${m.name}', ${e.credit}, '${e.paymentMode}')">
                <i class="bi bi-printer"></i>
              </button>
            ` : `
              <button class="btn btn-outline-primary btn-sm py-0 px-1.5 rounded-2 fs-10" title="View Bill" onclick="BillingModule.viewInvoice('${e.referenceNo}')">
                <i class="bi bi-eye"></i>
              </button>
            `}
          </td>
        `;
        tbody.appendChild(tr);
      });
    }

    const footDebit = document.getElementById('ledger-page-foot-debit');
    if (footDebit) footDebit.textContent = '₹' + s.totalBilled.toLocaleString('en-IN');
    const footCredit = document.getElementById('ledger-page-foot-credit');
    if (footCredit) footCredit.textContent = '₹' + s.totalPaidOrCredited.toLocaleString('en-IN');
    const footBalance = document.getElementById('ledger-page-foot-balance');
    if (footBalance) {
      footBalance.textContent = s.netBalanceDue > 0
        ? `₹${s.netBalanceDue.toLocaleString('en-IN')} (Due)`
        : (s.advanceCredit > 0 ? `₹${s.advanceCredit.toLocaleString('en-IN')} (Credit)` : '₹0');
    }
    
    const tsEl = document.getElementById('ledger-page-timestamp');
    if (tsEl) tsEl.textContent = `Generated on: ${new Date().toLocaleString('en-IN')}`;
  },

  printLedgerPage() {
    window.print();
  },

  downloadLedgerPagePDF() {
    const el = document.getElementById('ledger-page-printable-container');
    if (!el || typeof html2pdf === 'undefined') {
      window.print();
      return;
    }
    const opt = {
      margin: 10,
      filename: `Statement_${this.activeLedgerPageMemberId || 'Member'}_${new Date().toISOString().split('T')[0]}.pdf`,
      image: { type: 'jpeg', quality: 0.98 },
      html2canvas: { scale: 2 },
      jsPDF: { unit: 'mm', format: 'a4', orientation: 'landscape' }
    };
    html2pdf().set(opt).from(el).save();
  },

  sendWhatsAppLedgerPage() {
    if (!this.activeLedgerPageMemberId) return;
    this.sendWhatsAppDuesReminder(this.activeLedgerPageMemberId);
  },

  openQuickPayFromLedgerPage() {
    const btn = document.getElementById('tab-quickpay-btn');
    if (btn) btn.click();
    setTimeout(() => {
      this.renderQuickPayPage(this.activeLedgerPageMemberId);
    }, 150);
  },

  // ==========================================
  // DEDICATED QUICK PAY CASHIER DESK METHODS
  // ==========================================
  activeQuickPayMemberId: null,
  currentQuickPayUPIUri: null,

  renderQuickPayPage(memberId = null) {
    const selectEl = document.getElementById('qp-page-member-select');
    if (!selectEl) return;

    const allMembers = DataManager.getMembers().filter(m => m.status !== 'vacated');
    const membersWithDues = [];
    const membersWithoutDues = [];

    allMembers.forEach(m => {
      const ledger = DataManager.getMemberLedger(m.id);
      const due = ledger && ledger.summary ? ledger.summary.netBalanceDue : 0;
      if (due > 0) {
        membersWithDues.push({ member: m, due });
      } else {
        membersWithoutDues.push({ member: m, due: 0 });
      }
    });

    const duesCountEl = document.getElementById('qp-page-members-with-dues-count');
    if (duesCountEl) duesCountEl.textContent = `${membersWithDues.length} with Dues`;

    selectEl.innerHTML = '<option value="">-- Choose Member with Outstanding Dues --</option>';

    if (membersWithDues.length > 0) {
      const groupDues = document.createElement('optgroup');
      groupDues.label = '⚠️ Members with Outstanding Dues';
      membersWithDues.forEach(item => {
        const opt = document.createElement('option');
        opt.value = item.member.id;
        opt.textContent = `${item.member.name} (Seat ${item.member.seatNo || 'Gen'}) — ₹${item.due.toLocaleString('en-IN')} DUE`;
        groupDues.appendChild(opt);
      });
      selectEl.appendChild(groupDues);
    }

    if (membersWithoutDues.length > 0) {
      const groupOthers = document.createElement('optgroup');
      groupOthers.label = '✅ Other Enrolled Members';
      membersWithoutDues.forEach(item => {
        const opt = document.createElement('option');
        opt.value = item.member.id;
        opt.textContent = `${item.member.name} (Seat ${item.member.seatNo || 'Gen'}) — Paid / Settled`;
        groupOthers.appendChild(opt);
      });
      selectEl.appendChild(groupOthers);
    }

    // Set default date
    const dateInput = document.getElementById('qp-page-date');
    if (dateInput) dateInput.value = new Date().toISOString().split('T')[0];

    const targetId = memberId || (membersWithDues.length > 0 ? membersWithDues[0].member.id : (allMembers.length > 0 ? allMembers[0].id : null));
    if (targetId) {
      selectEl.value = targetId;
      this.onQuickPayPageMemberSelected(targetId);
    }

    this.renderTodaySettlementsTable();
  },

  onQuickPayPageMemberSelected(memberId) {
    if (!memberId) {
      const banner = document.getElementById('qp-page-member-banner');
      if (banner) banner.classList.add('d-none');
      return;
    }

    this.activeQuickPayMemberId = memberId;
    const member = DataManager.getMemberById(memberId);
    if (!member) return;

    const ledger = DataManager.getMemberLedger(memberId);
    const due = ledger && ledger.summary ? ledger.summary.netBalanceDue : 0;
    const billed = ledger && ledger.summary ? ledger.summary.totalBilled : 0;

    // Show banner
    const banner = document.getElementById('qp-page-member-banner');
    if (banner) {
      banner.classList.remove('d-none');
      const initials = (member.name || 'PL').split(' ').map(n => n[0]).slice(0, 2).join('').toUpperCase();
      const avEl = document.getElementById('qp-page-member-avatar');
      if (avEl) avEl.textContent = initials;
      const nmEl = document.getElementById('qp-page-member-name');
      if (nmEl) nmEl.textContent = member.name;
      const dueB = document.getElementById('qp-page-member-badge-due');
      if (dueB) {
        dueB.textContent = due > 0 ? `₹${due.toLocaleString('en-IN')} Due` : 'Settled';
        dueB.className = due > 0 ? 'badge bg-danger fs-8 fw-bold px-2 py-1' : 'badge bg-success fs-8 fw-bold px-2 py-1';
      }
      const stEl = document.getElementById('qp-page-member-seat');
      if (stEl) stEl.textContent = member.seatNo || 'General';
      const shEl = document.getElementById('qp-page-member-shift');
      if (shEl) shEl.textContent = member.shift || 'Full Day';
      const phEl = document.getElementById('qp-page-member-phone');
      if (phEl) phEl.textContent = member.contact || '-';
      const expEl = document.getElementById('qp-page-member-expiry');
      if (expEl) expEl.textContent = BillingModule.formatDisplayDate(member.endingDate);
      const bldEl = document.getElementById('qp-page-member-billed');
      if (bldEl) bldEl.textContent = '₹' + billed.toLocaleString('en-IN');
    }

    // Default amount to due
    const amtInput = document.getElementById('qp-page-amount');
    if (amtInput) amtInput.value = due > 0 ? due : '';

    const discInput = document.getElementById('qp-page-discount');
    if (discInput) discInput.value = '';

    this.recalculateQuickPayPageNet();
  },

  setQuickPayPageAmount(shortcut) {
    if (!this.activeQuickPayMemberId) return;
    const ledger = DataManager.getMemberLedger(this.activeQuickPayMemberId);
    const due = ledger && ledger.summary ? ledger.summary.netBalanceDue : 0;

    const amtInput = document.getElementById('qp-page-amount');
    if (!amtInput) return;

    if (shortcut === 'full') {
      amtInput.value = due > 0 ? due : 0;
    } else if (shortcut === 'half') {
      amtInput.value = due > 0 ? Math.round(due / 2) : 0;
    } else if (typeof shortcut === 'number') {
      amtInput.value = shortcut;
    }

    this.recalculateQuickPayPageNet();
  },

  recalculateQuickPayPageNet() {
    const amount = parseFloat(document.getElementById('qp-page-amount')?.value) || 0;
    const discount = parseFloat(document.getElementById('qp-page-discount')?.value) || 0;
    const net = Math.max(0, amount - discount);

    this.updateQuickPayPageQR(net);
  },

  onQuickPayPageModeChange(mode) {
    const amount = parseFloat(document.getElementById('qp-page-amount')?.value) || 0;
    const discount = parseFloat(document.getElementById('qp-page-discount')?.value) || 0;
    const net = Math.max(0, amount - discount);

    this.updateQuickPayPageQR(net);
  },

  setQuickPayQRMode(mode) {
    this.currentQuickPayQRMode = mode;
    const dynBtn = document.getElementById('qp-qr-mode-dynamic-btn');
    const cstBtn = document.getElementById('qp-qr-mode-custom-btn');
    if (dynBtn && cstBtn) {
      if (mode === 'dynamic') {
        dynBtn.className = 'btn btn-sm btn-primary rounded-pill flex-fill fw-bold py-1';
        cstBtn.className = 'btn btn-sm btn-outline-secondary rounded-pill flex-fill fw-bold py-1 border-0';
      } else {
        cstBtn.className = 'btn btn-sm btn-primary rounded-pill flex-fill fw-bold py-1';
        dynBtn.className = 'btn btn-sm btn-outline-secondary rounded-pill flex-fill fw-bold py-1 border-0';
      }
    }
    this.updateQuickPayPageQR();
  },

  updateQuickPayPageQR(amountParam = null) {
    const container = document.getElementById('qp-page-qr-container');
    const amountDisplay = document.getElementById('qp-page-qr-amount-display');
    const vpaDisplay = document.getElementById('qp-page-qr-vpa-display');
    const nameDisplay = document.getElementById('qp-page-qr-merchant-name');
    if (!container) return;

    let amount = amountParam;
    if (amount === null || typeof amount === 'undefined') {
      const amt = parseFloat(document.getElementById('qp-page-amount')?.value) || 0;
      const disc = parseFloat(document.getElementById('qp-page-discount')?.value) || 0;
      amount = Math.max(0, amt - disc);
    }

    container.innerHTML = '';
    const settings = DataManager.getSettings();
    const upiId = settings.upiId || 'prime.library@okaxis';
    const merchantName = settings.merchantName || settings.libraryName || 'Ultimate Solutions';

    if (amountDisplay) amountDisplay.textContent = `₹${amount.toLocaleString('en-IN')}`;
    if (vpaDisplay) vpaDisplay.textContent = `VPA: ${upiId}`;
    if (nameDisplay) nameDisplay.textContent = merchantName;

    const mode = this.currentQuickPayQRMode || settings.merchantQrType || 'dynamic';

    if (mode === 'custom') {
      if (settings.merchantQrImage) {
        container.innerHTML = `
          <div class="text-center">
            <img src="${settings.merchantQrImage}" class="img-fluid rounded-3 shadow-sm border p-1 bg-white" style="max-height: 190px; max-width: 190px; object-fit: contain; cursor: pointer;" onclick="SmartLedgerModule.enlargeMerchantQR()" title="Click to enlarge QR code">
            <div class="fs-9 text-muted mt-2 fw-semibold"><i class="bi bi-shield-check text-success me-1"></i>Official Merchant QR Standee</div>
          </div>
        `;
      } else {
        container.innerHTML = `
          <div class="p-3 text-center d-flex flex-column align-items-center justify-content-center" style="min-height: 180px;">
            <i class="bi bi-qr-code text-secondary fs-1 opacity-50 mb-2"></i>
            <div class="small fw-bold text-dark mb-1">No Custom QR Image</div>
            <p class="fs-9 text-muted mb-2">Add your PhonePe, Google Pay, or Paytm merchant standee image.</p>
            <button class="btn btn-sm btn-primary rounded-pill px-3 fw-bold" onclick="SmartLedgerModule.openMerchantQRSetupModal()">
              <i class="bi bi-upload me-1"></i> Add Standee QR
            </button>
          </div>
        `;
      }
    } else {
      const member = this.activeQuickPayMemberId ? DataManager.getMemberById(this.activeQuickPayMemberId) : null;
      const studentName = member ? member.name.replace(/[^a-zA-Z0-9 ]/g, '') : 'Student';
      const upiUri = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(merchantName)}&am=${amount > 0 ? amount.toFixed(2) : '1.00'}&tn=${encodeURIComponent('Fee_' + studentName)}&cu=INR`;

      this.currentQuickPayUPIUri = upiUri;

      if (typeof QRCode !== 'undefined') {
        new QRCode(container, {
          text: upiUri,
          width: 175,
          height: 175,
          colorDark: '#0f172a',
          colorLight: '#ffffff',
          correctLevel: QRCode.CorrectLevel.H
        });
      }
    }
  },

  openMerchantQRSetupModal() {
    const settings = DataManager.getSettings();
    const upiInput = document.getElementById('mqr-upi-id');
    const nameInput = document.getElementById('mqr-business-name');
    const prevImg = document.getElementById('mqr-preview-img');
    const emptyText = document.getElementById('mqr-empty-preview-text');
    const removeBtn = document.getElementById('mqr-remove-img-btn');

    if (upiInput) upiInput.value = settings.upiId || '';
    if (nameInput) nameInput.value = settings.merchantName || settings.libraryName || '';

    this.temporaryMerchantQRBase64 = settings.merchantQrImage || null;

    if (settings.merchantQrImage) {
      if (prevImg) {
        prevImg.src = settings.merchantQrImage;
        prevImg.classList.remove('d-none');
      }
      if (emptyText) emptyText.classList.add('d-none');
      if (removeBtn) removeBtn.classList.remove('d-none');
    } else {
      if (prevImg) {
        prevImg.src = '';
        prevImg.classList.add('d-none');
      }
      if (emptyText) emptyText.classList.remove('d-none');
      if (removeBtn) removeBtn.classList.add('d-none');
    }

    const mode = settings.merchantQrType || this.currentQuickPayQRMode || 'dynamic';
    const dynRadio = document.getElementById('mqr-mode-dynamic');
    const cstRadio = document.getElementById('mqr-mode-custom');
    if (dynRadio && cstRadio) {
      if (mode === 'custom') cstRadio.checked = true;
      else dynRadio.checked = true;
    }

    if (this.merchantQRModalInstance) {
      this.merchantQRModalInstance.show();
    }
  },

  handleMerchantQRFileSelect(event) {
    const file = event.target.files && event.target.files[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      showToast('Please select a valid image file (PNG, JPG, WebP).', 'warning');
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      this.temporaryMerchantQRBase64 = e.target.result;
      const prevImg = document.getElementById('mqr-preview-img');
      const emptyText = document.getElementById('mqr-empty-preview-text');
      const removeBtn = document.getElementById('mqr-remove-img-btn');

      if (prevImg) {
        prevImg.src = e.target.result;
        prevImg.classList.remove('d-none');
      }
      if (emptyText) emptyText.classList.add('d-none');
      if (removeBtn) removeBtn.classList.remove('d-none');

      const cstRadio = document.getElementById('mqr-mode-custom');
      if (cstRadio) cstRadio.checked = true;
    };
    reader.readAsDataURL(file);
  },

  removeCustomMerchantQR() {
    this.temporaryMerchantQRBase64 = null;
    const fileInput = document.getElementById('mqr-file-input');
    if (fileInput) fileInput.value = '';

    const prevImg = document.getElementById('mqr-preview-img');
    const emptyText = document.getElementById('mqr-empty-preview-text');
    const removeBtn = document.getElementById('mqr-remove-img-btn');

    if (prevImg) {
      prevImg.src = '';
      prevImg.classList.add('d-none');
    }
    if (emptyText) emptyText.classList.remove('d-none');
    if (removeBtn) removeBtn.classList.add('d-none');

    const dynRadio = document.getElementById('mqr-mode-dynamic');
    if (dynRadio) dynRadio.checked = true;
  },

  saveMerchantQRSettings() {
    const upiId = (document.getElementById('mqr-upi-id')?.value || '').trim();
    const merchantName = (document.getElementById('mqr-business-name')?.value || '').trim();
    const modeEl = document.querySelector('input[name="mqr-default-mode"]:checked');
    const defaultMode = modeEl ? modeEl.value : 'dynamic';

    if (!upiId) {
      showToast('Please provide a Merchant UPI ID / VPA.', 'warning');
      return;
    }

    const settings = DataManager.getSettings();
    settings.upiId = upiId;
    if (merchantName) settings.merchantName = merchantName;
    settings.merchantQrImage = this.temporaryMerchantQRBase64;
    settings.merchantQrType = defaultMode;

    DataManager.saveSettings(settings);

    if (this.merchantQRModalInstance) {
      this.merchantQRModalInstance.hide();
    }

    showToast('Merchant QR code & UPI settings saved successfully!', 'success');

    this.setQuickPayQRMode(defaultMode);
  },

  enlargeMerchantQR() {
    const settings = DataManager.getSettings();
    if (!settings.merchantQrImage) return;

    const modalContent = `
      <div class="text-center p-3">
        <h6 class="fw-bold mb-1">${settings.merchantName || settings.libraryName || 'Ultimate Solutions'}</h6>
        <p class="text-secondary small mb-3">VPA: ${settings.upiId || '-'}</p>
        <img src="${settings.merchantQrImage}" class="img-fluid rounded-4 shadow border" style="max-height: 420px; object-fit: contain;">
        <div class="mt-3">
          <small class="text-muted d-block mb-2">Scan using any UPI App (Google Pay, PhonePe, Paytm, BHIM)</small>
          <a href="${settings.merchantQrImage}" download="Merchant_QR_Standee.png" class="btn btn-outline-primary btn-sm rounded-pill px-3">
            <i class="bi bi-download me-1"></i> Download Standee Image
          </a>
        </div>
      </div>
    `;
    showCustomDetailModal('Merchant QR Standee - Full View', modalContent);
  },

  printDeskStandeeSlip() {
    const settings = DataManager.getSettings();
    const upiId = settings.upiId || 'prime@upi';
    const libName = settings.merchantName || settings.libraryName || 'ULTIMATE SOLUTIONS';
    const amount = parseFloat(document.getElementById('qp-page-amount')?.value) || 0;
    const member = this.activeQuickPayMemberId ? DataManager.getMemberById(this.activeQuickPayMemberId) : null;
    const studentName = member ? member.name : 'Student';

    const win = window.open('', '_blank', 'width=380,height=520');
    if (!win) return;

    let qrImageHtml = '';
    if (this.currentQuickPayQRMode === 'custom' && settings.merchantQrImage) {
      qrImageHtml = `<img src="${settings.merchantQrImage}" style="max-width: 220px; max-height: 220px; border-radius: 8px;">`;
    } else {
      const qrCanvas = document.querySelector('#qp-page-qr-container canvas');
      const qrImg = document.querySelector('#qp-page-qr-container img');
      const dataUri = qrCanvas ? qrCanvas.toDataURL() : (qrImg ? qrImg.src : '');
      qrImageHtml = dataUri ? `<img src="${dataUri}" style="width: 200px; height: 200px;">` : '';
    }

    win.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>Desk Payment Slip - ${studentName}</title>
        <style>
          body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; text-align: center; margin: 20px; color: #0f172a; }
          .header { border-bottom: 2px solid #0f172a; padding-bottom: 8px; margin-bottom: 12px; }
          .title { font-size: 16px; font-weight: bold; letter-spacing: 0.5px; }
          .amount-box { background: #f1f5f9; padding: 10px; border-radius: 8px; margin: 12px 0; font-size: 18px; font-weight: bold; color: #059669; }
          .vpa { font-family: monospace; font-size: 13px; font-weight: bold; margin-top: 6px; }
          .footer { font-size: 10px; color: #64748b; margin-top: 15px; border-top: 1px dashed #cbd5e1; padding-top: 8px; }
        </style>
      </head>
      <body>
        <div class="header">
          <div class="title">${libName}</div>
          <div style="font-size: 11px; color: #475569;">STUDY HALL & READING DESK</div>
        </div>
        <div style="font-size: 12px; margin-bottom: 4px;">Student: <b>${studentName}</b></div>
        ${amount > 0 ? `<div class="amount-box">Amount to Pay: ₹${amount.toLocaleString('en-IN')}</div>` : ''}
        <div style="margin: 10px 0;">
          ${qrImageHtml}
        </div>
        <div class="vpa">UPI VPA: ${upiId}</div>
        <div style="font-size: 11px; color: #334155; margin-top: 4px;">Accepted: GPay, PhonePe, Paytm, BHIM</div>
        <div class="footer">
          Scan to complete fee payment at counter.<br>
          Thank you for studying with us!
        </div>
        <script>window.onload = function() { window.print(); }<\/script>
      </body>
      </html>
    `);
    win.document.close();
  },

  copyQuickPayPageUPILink() {
    if (this.currentQuickPayUPIUri) {
      navigator.clipboard.writeText(this.currentQuickPayUPIUri).then(() => {
        showToast('UPI Payment link copied to clipboard!', 'info');
      }).catch(() => {
        showToast('Failed to copy UPI link', 'warning');
      });
    }
  },

  handleSaveQuickPayPage() {
    const memberId = this.activeQuickPayMemberId || document.getElementById('qp-page-member-select')?.value;
    if (!memberId) {
      showToast('Please select a student first.', 'warning');
      return;
    }

    const amount = parseFloat(document.getElementById('qp-page-amount')?.value) || 0;
    const discount = parseFloat(document.getElementById('qp-page-discount')?.value) || 0;
    const date = document.getElementById('qp-page-date')?.value || new Date().toISOString().split('T')[0];
    const modeEl = document.querySelector('input[name="qp-page-mode"]:checked');
    const paymentMode = modeEl ? modeEl.value : 'Cash';
    const bankUtr = (document.getElementById('qp-page-ref')?.value || '').trim();
    const isVerified = document.getElementById('qp-page-auto-verify')?.checked ?? true;
    const sendWhatsApp = document.getElementById('qp-page-send-whatsapp')?.checked ?? false;

    if (amount <= 0) {
      showToast('Please enter a valid payment amount.', 'warning');
      return;
    }

    const member = DataManager.getMemberById(memberId);
    if (!member) return;

    const invoices = DataManager.getInvoices().filter(i => String(i.memberId) === String(memberId));
    let targetInvoice = invoices.find(i => parseFloat(i.balanceDue) > 0) || invoices[0];

    if (!targetInvoice) {
      DataManager.createInvoice({
        memberId: member.id,
        memberName: member.name,
        memberContact: member.contact,
        seatNo: member.seatNo,
        date,
        items: [{ description: 'Membership Fees & Outstanding Dues Clearance', amount }],
        subtotal: amount,
        discount,
        grandTotal: Math.max(0, amount - discount),
        amountPaid: Math.max(0, amount - discount),
        balanceDue: 0,
        paymentMode,
        bankUtr,
        isVerified,
        notes: discount > 0 ? `Discount ₹${discount} granted at cashier desk` : ''
      });
    } else {
      DataManager.recordPayment(targetInvoice.id, {
        amount,
        date,
        paymentMode,
        bankUtr,
        isVerified,
        notes: discount > 0 ? `Cashier settlement (Discount: ₹${discount})` : ''
      });
    }

    showToast(`Payment of ₹${amount.toLocaleString('en-IN')} recorded for ${member.name}!`, 'success');

    if (sendWhatsApp) {
      this.sendWhatsAppDuesReminder(member.id);
    }

    this.updateReconciliationBadge();
    this.renderQuickPayPage(member.id);
    if (window.BillingModule) BillingModule.renderHistory();
    if (window.MembersModule) MembersModule.renderTable();
    if (window.DashboardModule) DashboardModule.init();
    if (window.ReconciliationModule) {
      ReconciliationModule.recalculateCashDrawer();
      ReconciliationModule.renderCashAudits();
    }
  },

  renderTodaySettlementsTable() {
    const tbody = document.getElementById('qp-today-settlements-tbody');
    const totalEl = document.getElementById('qp-page-today-total');
    if (!tbody) return;

    const todayStr = new Date().toISOString().split('T')[0];
    const invoices = DataManager.getInvoices();
    const todayPayments = [];
    let todayTotal = 0;

    invoices.forEach(inv => {
      if (inv.date === todayStr && parseFloat(inv.amountPaid) > 0) {
        todayPayments.push({
          invoiceNo: inv.invoiceNo,
          memberName: inv.memberName,
          seatNo: inv.seatNo,
          mode: inv.paymentMode || 'Cash',
          amount: parseFloat(inv.amountPaid) || 0,
          isVerified: inv.isVerified ?? true
        });
        todayTotal += parseFloat(inv.amountPaid) || 0;
      }
      if (inv.payments && Array.isArray(inv.payments)) {
        inv.payments.forEach(p => {
          if (p.date === todayStr) {
            todayPayments.push({
              invoiceNo: inv.invoiceNo,
              memberName: inv.memberName,
              seatNo: inv.seatNo,
              mode: p.paymentMode || 'Cash',
              amount: parseFloat(p.amount) || 0,
              isVerified: p.isVerified ?? true
            });
            todayTotal += parseFloat(p.amount) || 0;
          }
        });
      }
    });

    if (totalEl) totalEl.textContent = `₹${todayTotal.toLocaleString('en-IN')} Today`;

    tbody.innerHTML = '';
    if (todayPayments.length === 0) {
      tbody.innerHTML = '<tr><td colspan="5" class="text-center py-4 text-muted">No collections recorded yet today</td></tr>';
      return;
    }

    todayPayments.slice(-10).reverse().forEach(p => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td class="ps-4 font-monospace"><span class="badge bg-light text-dark border fs-10">${p.invoiceNo}</span></td>
        <td>
          <div class="fw-bold text-dark">${p.memberName}</div>
          <small class="text-muted fs-10">Seat ${p.seatNo || '-'}</small>
        </td>
        <td><span class="badge bg-light text-secondary border fs-10">${p.mode}</span></td>
        <td class="fw-bold text-success">₹${p.amount.toLocaleString('en-IN')}</td>
        <td class="pe-4 text-end">
          <button class="btn btn-outline-secondary btn-sm py-0 px-2 rounded-2 fs-10" onclick="SmartLedgerModule.printQuickPayReceipt('${p.invoiceNo}', '${p.memberName}', ${p.amount}, '${p.mode}')">
            <i class="bi bi-printer"></i> Slip
          </button>
        </td>
      `;
      tbody.appendChild(tr);
    });
  },

  printQuickPayReceipt(invoiceNo, studentName, amount, mode) {
    const settings = DataManager.getSettings();
    const win = window.open('', '_blank', 'width=350,height=500');
    if (!win) return;
    win.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>Receipt ${invoiceNo}</title>
        <style>
          body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; font-size: 12px; margin: 15px; color: #111; }
          .header { text-align: center; border-bottom: 1px dashed #aaa; padding-bottom: 10px; margin-bottom: 10px; }
          .title { font-size: 14px; font-weight: bold; margin-bottom: 2px; }
          .row { display: flex; justify-content: space-between; margin: 5px 0; }
          .total { font-size: 14px; font-weight: bold; border-top: 1px dashed #aaa; border-bottom: 1px dashed #aaa; padding: 6px 0; margin: 8px 0; }
          .footer { text-align: center; font-size: 10px; color: #666; margin-top: 15px; }
        </style>
      </head>
      <body>
        <div class="header">
          <div class="title">${settings.libraryName || 'ULTIMATE SOLUTIONS'}</div>
          <div>${settings.libraryAddress || 'Civil Lines, Library Road'}</div>
          <div>Tel: ${settings.libraryPhone || '-'}</div>
        </div>
        <div class="row"><span>Receipt #:</span><b>${invoiceNo}</b></div>
        <div class="row"><span>Date:</span><b>${new Date().toLocaleDateString('en-IN')}</b></div>
        <div class="row"><span>Student:</span><b>${studentName}</b></div>
        <div class="row"><span>Payment Mode:</span><b>${mode}</b></div>
        <div class="total row">
          <span>Amount Paid:</span>
          <span>₹${parseFloat(amount).toLocaleString('en-IN')}</span>
        </div>
        <div class="footer">
          *** Thank you for your payment! ***<br>
          Computer Generated Receipt
        </div>
        <script>window.onload = function() { window.print(); }<\/script>
      </body>
      </html>
    `);
    win.document.close();
  }
};

window.SmartLedgerModule = SmartLedgerModule;
