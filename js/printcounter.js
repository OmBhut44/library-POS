/**
 * In-House Printing, Xerox & Scanning Billing Counter for Prime Reading Library POS
 * Handles 1-click print billing, B&W, Color, Scanning, Binding,
 * Member account charging ("Add to Dues"), and instant receipt generation.
 */

const PrintCounterModule = {

  init() {
    this.setupEventListeners();
    this.render();
  },

  setupEventListeners() {
    // Quantity / Pages change listeners
    ['prt-bw-pages', 'prt-bw-rate', 'prt-color-pages', 'prt-color-rate', 'prt-scan-pages', 'prt-scan-rate', 'prt-bind-qty', 'prt-bind-rate'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('input', () => this.recalcTotal());
    });

    // Quick quantity increment buttons (+5, +10, +25, +50 pages)
    document.querySelectorAll('.prt-quick-add-bw').forEach(btn => {
      btn.addEventListener('click', () => {
        const add = parseInt(btn.getAttribute('data-add'), 10) || 10;
        const input = document.getElementById('prt-bw-pages');
        if (input) {
          input.value = (parseInt(input.value, 10) || 0) + add;
          this.recalcTotal();
        }
      });
    });

    // Sub-tab switch listener
    const subtabBtn = document.getElementById('subtab-printcounter-tab');
    if (subtabBtn) {
      subtabBtn.addEventListener('shown.bs.tab', () => this.render());
      subtabBtn.addEventListener('click', () => this.render());
    }

    // Customer Type toggle (Member vs Walk-in)
    const custTypeRadios = document.querySelectorAll('input[name="prt-cust-type"]');
    custTypeRadios.forEach(radio => {
      radio.addEventListener('change', (e) => {
        const isMember = e.target.value === 'member';
        const memContainer = document.getElementById('prt-member-select-container');
        const duesOption = document.querySelector('#prt-paymode-select option[value="Add to Member Dues"]');

        if (memContainer) {
          memContainer.classList.toggle('d-none', !isMember);
        }
        if (duesOption) {
          duesOption.disabled = !isMember;
        }
        if (isMember) {
          this.populateMemberDropdown();
        }
      });
    });

    // Member select autofill
    const memSelect = document.getElementById('prt-member-select');
    if (memSelect) {
      memSelect.addEventListener('change', (e) => {
        const id = e.target.value;
        if (!id) return;
        const member = DataManager.getMemberById(id);
        if (member) {
          document.getElementById('prt-cust-name').value = member.name || '';
          document.getElementById('prt-cust-seat').value = member.seatNo || '';
          document.getElementById('prt-cust-phone').value = member.contact || '';
        }
      });
    }

    // Form submission
    const form = document.getElementById('print-counter-form');
    if (form) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        this.handleSavePrintJob();
      });
    }

    // Reset Counter button
    const resetBtn = document.getElementById('btn-reset-print-counter');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => this.resetForm());
    }
  },

  populateMemberDropdown() {
    const select = document.getElementById('prt-member-select');
    if (!select) return;

    select.innerHTML = '<option value="">-- Choose Member (Autofills Seat & Phone) --</option>';
    const members = DataManager.getMembers().filter(m => !m.status || m.status !== 'vacated');
    members.forEach(m => {
      const opt = document.createElement('option');
      opt.value = m.id;
      opt.textContent = `${m.name} (${m.seatNo || 'Seat'}) - ${m.contact || ''}`;
      select.appendChild(opt);
    });
  },

  recalcTotal() {
    const bwPages = parseInt(document.getElementById('prt-bw-pages')?.value, 10) || 0;
    const bwRate = parseFloat(document.getElementById('prt-bw-rate')?.value) || 2;
    const bwTotal = bwPages * bwRate;

    const colorPages = parseInt(document.getElementById('prt-color-pages')?.value, 10) || 0;
    const colorRate = parseFloat(document.getElementById('prt-color-rate')?.value) || 10;
    const colorTotal = colorPages * colorRate;

    const scanPages = parseInt(document.getElementById('prt-scan-pages')?.value, 10) || 0;
    const scanRate = parseFloat(document.getElementById('prt-scan-rate')?.value) || 5;
    const scanTotal = scanPages * scanRate;

    const bindQty = parseInt(document.getElementById('prt-bind-qty')?.value, 10) || 0;
    const bindRate = parseFloat(document.getElementById('prt-bind-rate')?.value) || 30;
    const bindTotal = bindQty * bindRate;

    const subtotal = bwTotal + colorTotal + scanTotal + bindTotal;

    const subtotalEl = document.getElementById('prt-calc-subtotal');
    if (subtotalEl) subtotalEl.textContent = `₹${subtotal.toLocaleString('en-IN')}`;

    const grandTotalEl = document.getElementById('prt-calc-grandtotal');
    if (grandTotalEl) grandTotalEl.textContent = `₹${subtotal.toLocaleString('en-IN')}`;

    return { bwPages, bwRate, bwTotal, colorPages, colorRate, colorTotal, scanPages, scanRate, scanTotal, bindQty, bindRate, bindTotal, subtotal };
  },

  resetForm() {
    document.getElementById('print-counter-form').reset();
    document.getElementById('prt-bw-pages').value = '0';
    document.getElementById('prt-color-pages').value = '0';
    document.getElementById('prt-scan-pages').value = '0';
    document.getElementById('prt-bind-qty').value = '0';
    this.recalcTotal();
  },

  handleSavePrintJob() {
    const calc = this.recalcTotal();
    if (calc.subtotal <= 0) {
      showToast('Please enter at least 1 page or service item to bill.', 'warning');
      return;
    }

    const custType = document.querySelector('input[name="prt-cust-type"]:checked')?.value || 'walk-in';
    const memberId = custType === 'member' ? document.getElementById('prt-member-select')?.value : null;
    const name = document.getElementById('prt-cust-name').value.trim() || 'Counter Customer';
    const seat = document.getElementById('prt-cust-seat').value.trim() || 'Walk-in';
    const phone = document.getElementById('prt-cust-phone').value.trim() || '';
    const payMode = document.getElementById('prt-paymode-select').value;
    const notes = document.getElementById('prt-notes-input').value.trim();
    const shouldPrint = document.getElementById('prt-print-receipt-check')?.checked;

    const items = [];
    if (calc.bwPages > 0) items.push({ type: 'B&W Print / Xerox', pages: calc.bwPages, rate: calc.bwRate, total: calc.bwTotal });
    if (calc.colorPages > 0) items.push({ type: 'Color Print', pages: calc.colorPages, rate: calc.colorRate, total: calc.colorTotal });
    if (calc.scanPages > 0) items.push({ type: 'Document Scan', pages: calc.scanPages, rate: calc.scanRate, total: calc.scanTotal });
    if (calc.bindQty > 0) items.push({ type: 'Spiral Binding', qty: calc.bindQty, rate: calc.bindRate, total: calc.bindTotal });

    const job = DataManager.createPrintJob({
      customerType: custType,
      memberId,
      customerName: name,
      seatNo: seat,
      contact: phone,
      items,
      subtotal: calc.subtotal,
      discount: 0,
      grandTotal: calc.subtotal,
      paymentMode: payMode,
      status: payMode === 'Add to Member Dues' ? 'added_to_dues' : 'paid',
      notes
    });

    if (payMode === 'Add to Member Dues') {
      showToast(`₹${calc.subtotal} added to ${name}'s membership dues left.`, 'info');
    } else {
      showToast(`Print Bill of ₹${calc.subtotal} recorded successfully!`, 'success');
    }

    if (shouldPrint) {
      this.printReceipt(job.id);
    }

    this.resetForm();
    this.render();
    if (window.BillingModule) BillingModule.renderHistory();
    if (window.MembersModule) MembersModule.renderTable();
    if (window.ReportsModule) ReportsModule.renderSummary();
  },

  render() {
    this.populateMemberDropdown();
    this.renderHistory();
    this.renderSummaryCards();
  },

  renderSummaryCards() {
    const jobs = DataManager.getPrintJobs();
    const todayStr = formatDateISO(new Date());

    let todayRev = 0;
    let todayPages = 0;
    let todayOrders = 0;

    jobs.forEach(j => {
      if (j.date === todayStr) {
        todayOrders++;
        todayRev += (parseFloat(j.grandTotal) || 0);
        j.items.forEach(it => {
          todayPages += (parseInt(it.pages, 10) || 0);
        });
      }
    });

    const revEl = document.getElementById('prt-stat-today-rev');
    if (revEl) revEl.textContent = `₹${todayRev.toLocaleString('en-IN')}`;

    const pagesEl = document.getElementById('prt-stat-today-pages');
    if (pagesEl) pagesEl.textContent = todayPages;

    const ordersEl = document.getElementById('prt-stat-today-orders');
    if (ordersEl) ordersEl.textContent = todayOrders;
  },

  renderHistory() {
    const tbody = document.getElementById('prt-history-tbody');
    if (!tbody) return;

    tbody.innerHTML = '';
    const jobs = DataManager.getPrintJobs();

    if (jobs.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="7" class="text-center py-4 text-muted fs-8">
            <i class="bi bi-printer fs-2 d-block mb-1 text-secondary"></i>
            No print/copy bills recorded yet.
          </td>
        </tr>
      `;
      return;
    }

    jobs.forEach(j => {
      const itemsSummary = j.items.map(it => `${it.type} (${it.pages || it.qty || 1})`).join(', ');

      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td class="ps-3 fw-bold font-monospace fs-8 text-primary">${j.receiptNo}</td>
        <td class="fs-8 text-muted">${BillingModule.formatDisplayDate(j.date)}</td>
        <td>
          <div class="fw-semibold text-dark fs-8">${j.customerName}</div>
          <small class="text-muted fs-9">${j.seatNo ? `Seat: ${j.seatNo}` : 'Walk-In'}</small>
        </td>
        <td class="fs-8 text-muted text-truncate" style="max-width: 200px;" title="${itemsSummary}">${itemsSummary}</td>
        <td>
          <span class="badge ${j.paymentMode === 'Add to Member Dues' ? 'bg-danger-subtle text-danger border' : 'bg-light text-dark border'} fs-9">
            ${j.paymentMode}
          </span>
        </td>
        <td class="fw-bold text-success fs-8">₹${j.grandTotal}</td>
        <td class="text-end pe-3">
          <div class="btn-group btn-group-sm">
            <button class="btn btn-outline-primary btn-print-receipt" data-id="${j.id}" title="Print Slip">
              <i class="bi bi-printer-fill"></i>
            </button>
            <button class="btn btn-outline-danger btn-delete-print" data-id="${j.id}" title="Delete">
              <i class="bi bi-trash-fill"></i>
            </button>
          </div>
        </td>
      `;
      tbody.appendChild(tr);
    });

    tbody.querySelectorAll('.btn-print-receipt').forEach(btn => {
      btn.addEventListener('click', () => {
        this.printReceipt(btn.getAttribute('data-id'));
      });
    });

    tbody.querySelectorAll('.btn-delete-print').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-id');
        showConfirmModal('Delete Print Bill?', 'Remove this print job record?', 'Delete', () => {
          DataManager.deletePrintJob(id);
          this.render();
          showToast('Print job removed.', 'info');
        });
      });
    });
  },

  printReceipt(id) {
    const jobs = DataManager.getPrintJobs();
    let job = jobs.find(j => j.id === id);
    if (!job && jobs.length > 0) job = jobs[0];
    if (!job) {
      showToast('No receipt found to print.', 'warning');
      return;
    }

    // Remove any interfering styles from other prints
    const idCardStyle = document.getElementById('idcard-print-single-page-style');
    if (idCardStyle) idCardStyle.remove();
    document.body.classList.remove('print-idcard-mode');

    let printSection = document.getElementById('print-section');
    if (!printSection) {
      printSection = document.createElement('div');
      printSection.id = 'print-section';
      document.body.appendChild(printSection);
    }

    let rowsHTML = '';
    job.items.forEach(it => {
      rowsHTML += `
        <tr>
          <td class="py-1">${it.type}</td>
          <td class="text-center py-1">${it.pages || it.qty || 1}</td>
          <td class="text-end py-1">₹${it.rate}</td>
          <td class="text-end py-1 fw-bold">₹${it.total}</td>
        </tr>
      `;
    });

    printSection.innerHTML = `
      <div class="voucher-receipt-box bg-white p-3 mx-auto" style="max-width: 320px; border: 2px dashed #000; font-family: 'Plus Jakarta Sans', sans-serif;">
        <div class="text-center pb-2 border-bottom border-dark">
          <img src="assets/img/prime-library-logo.png" style="max-height: 38px; object-fit: contain;">
          <div class="fw-bold mt-1 text-uppercase fs-8" style="letter-spacing: 1px;">PRINTING & XEROX RECEIPT</div>
          <small class="text-muted">Prime Reading Library</small>
        </div>

        <div class="my-2 fs-9">
          <div class="d-flex justify-content-between">
            <span>Receipt: <strong>${job.receiptNo}</strong></span>
            <span>Date: ${job.date}</span>
          </div>
          <div class="d-flex justify-content-between">
            <span>Student: <strong>${job.customerName}</strong></span>
            <span>Seat: <strong>${job.seatNo || 'Walk-in'}</strong></span>
          </div>
        </div>

        <table class="table table-sm table-bordered fs-9 mb-2">
          <thead class="table-light">
            <tr>
              <th>Item</th>
              <th class="text-center">Qty</th>
              <th class="text-end">Rate</th>
              <th class="text-end">Total</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHTML}
            <tr class="fw-bold table-light">
              <td colspan="3" class="text-end">Grand Total:</td>
              <td class="text-end text-success">₹${job.grandTotal}</td>
            </tr>
          </tbody>
        </table>

        <div class="fs-9 mb-2 d-flex justify-content-between">
          <span>Payment: <strong>${job.paymentMode}</strong></span>
          <span class="badge ${job.status === 'added_to_dues' ? 'bg-warning text-dark' : 'bg-success'}">${job.status.toUpperCase()}</span>
        </div>

        <div class="text-center text-muted fs-9 border-top pt-2">
          Thank you! Fast, high-quality printing service at Prime Library.
        </div>
      </div>
    `;

    window.print();
    setTimeout(() => {
      if (printSection) printSection.innerHTML = '';
    }, 1200);
  }
};

window.PrintCounterModule = PrintCounterModule;

