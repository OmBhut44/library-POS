/**
 * Half-A4 Invoice Print Module for Prime Reading Library
 * Specifically designed for 2-Time Printing on Single A4 Paper:
 * 1. Print Top Half of A4 (1st Print on fresh A4 paper)
 * 2. Print Bottom Half of A4 (2nd Print reusing same A4 paper)
 * 3. Pre-cut Half-A4 (A5 Sheet: 148mm x 210mm)
 * 4. Option to Show / Hide Header Logo (Default: Initially Hidden / OFF)
 * 5. Full Margin & Scale Calibration Controls
 */

const HalfA4PrintModule = {
  config: {
    showHeader: false, // Initially false / hidden as requested by user
    position: 'top', // 'top', 'bottom', 'cut-a5', 'dual'
    marginTop: 6, // mm
    marginLeft: 8, // mm
    marginRight: 8, // mm
    marginBottom: 6, // mm
    scale: 100, // percentage
    showSignatures: true,
    showPaymentBadge: true
  },

  activeInvoice: null,

  init() {
    this.config = DataManager.getHalfA4PrintConfig();
    this.setupEventListeners();
    this.populateInvoiceDropdown();
    this.syncFormControls();
    this.renderPreview();
  },

  setupEventListeners() {
    // Invoice Selection
    const invoiceSelect = document.getElementById('halfa4-invoice-select');
    if (invoiceSelect) {
      invoiceSelect.addEventListener('change', (e) => {
        this.selectInvoice(e.target.value);
      });
    }

    // Header Logo Toggle (Initially OFF by default)
    const headerToggle = document.getElementById('halfa4-header-toggle');
    if (headerToggle) {
      headerToggle.addEventListener('change', (e) => {
        this.config.showHeader = e.target.checked;
        this.saveConfig();
        this.renderPreview();
        this.notify(this.config.showHeader ? 'Header logo enabled' : 'Header logo removed (Print without header)', 'info');
      });
    }

    // Position Radio Buttons (top, bottom, cut-a5, dual)
    const positionRadios = document.querySelectorAll('input[name="halfa4-position"]');
    positionRadios.forEach(radio => {
      radio.addEventListener('change', (e) => {
        if (e.target.checked) {
          this.config.position = e.target.value;
          this.saveConfig();
          this.renderPreview();
        }
      });
    });

    // Margin Inputs & Sliders
    const marginFields = [
      { id: 'halfa4-margin-top', key: 'marginTop' },
      { id: 'halfa4-margin-left', key: 'marginLeft' },
      { id: 'halfa4-margin-right', key: 'marginRight' },
      { id: 'halfa4-margin-bottom', key: 'marginBottom' },
      { id: 'halfa4-scale', key: 'scale' }
    ];

    marginFields.forEach(f => {
      const el = document.getElementById(f.id);
      if (el) {
        el.addEventListener('input', (e) => {
          this.config[f.key] = parseInt(e.target.value, 10) || 0;
          const displayEl = document.getElementById(`${f.id}-val`);
          if (displayEl) displayEl.textContent = (f.key === 'scale') ? `${this.config[f.key]}%` : `${this.config[f.key]}mm`;
          this.saveConfig();
          this.renderPreview();
        });
      }
    });

    // Preset Buttons
    const btnPresetStandard = document.getElementById('halfa4-preset-standard');
    if (btnPresetStandard) {
      btnPresetStandard.addEventListener('click', () => {
        this.applyPreset('standard');
      });
    }

    const btnPresetLetterhead = document.getElementById('halfa4-preset-letterhead');
    if (btnPresetLetterhead) {
      btnPresetLetterhead.addEventListener('click', () => {
        this.applyPreset('letterhead');
      });
    }

    const btnPresetTight = document.getElementById('halfa4-preset-tight');
    if (btnPresetTight) {
      btnPresetTight.addEventListener('click', () => {
        this.applyPreset('tight');
      });
    }

    // Action Buttons
    const printBtn = document.getElementById('halfa4-btn-print');
    if (printBtn) {
      printBtn.addEventListener('click', () => this.printInvoice());
    }

    const pdfBtn = document.getElementById('halfa4-btn-pdf');
    if (pdfBtn) {
      pdfBtn.addEventListener('click', () => this.downloadPDF());
    }

    const resetBtn = document.getElementById('halfa4-btn-reset');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        this.config = {
          showHeader: false,
          position: 'top',
          marginTop: 6,
          marginLeft: 8,
          marginRight: 8,
          marginBottom: 6,
          scale: 100,
          showSignatures: true,
          showPaymentBadge: true
        };
        this.saveConfig();
        this.syncFormControls();
        this.renderPreview();
        this.notify('Settings reset to default (Header Hidden, Top Half).', 'info');
      });
    }
  },

  saveConfig() {
    DataManager.saveHalfA4PrintConfig(this.config);
  },

  notify(msg, type = 'success') {
    if (typeof showToast === 'function') {
      showToast(msg, type);
    } else {
      console.log(`[Toast ${type}]: ${msg}`);
    }
  },

  populateInvoiceDropdown() {
    const select = document.getElementById('halfa4-invoice-select');
    if (!select) return;

    const invoices = DataManager.getInvoices();
    select.innerHTML = '';

    if (invoices.length === 0) {
      const opt = document.createElement('option');
      opt.value = '';
      opt.textContent = '-- No Invoices Found (Showing Sample) --';
      select.appendChild(opt);
      this.activeInvoice = this.getSampleInvoice();
      return;
    }

    invoices.forEach(inv => {
      const opt = document.createElement('option');
      opt.value = inv.id;
      const invNo = inv.invoiceNumber || inv.invoiceNo || inv.id;
      const dateStr = this.formatDisplayDate(inv.date);
      opt.textContent = `${invNo} - ${inv.memberName} (${inv.seatNo || 'General'}) • ₹${(inv.grandTotal || inv.total || 0).toLocaleString('en-IN')} [${dateStr}]`;
      select.appendChild(opt);
    });

    if (!this.activeInvoice && invoices.length > 0) {
      this.activeInvoice = invoices[0];
      select.value = invoices[0].id;
    }
  },

  selectInvoice(invoiceId) {
    if (!invoiceId) {
      this.activeInvoice = this.getSampleInvoice();
    } else {
      const inv = DataManager.getInvoices().find(i => String(i.id) === String(invoiceId));
      this.activeInvoice = inv || this.getSampleInvoice();
    }
    this.renderPreview();
  },

  openWithInvoice(invoiceId) {
    // Switch to Half-A4 Print tab
    const tabBtn = document.getElementById('tab-halfa4print-btn');
    if (tabBtn) tabBtn.click();

    // Select invoice
    this.populateInvoiceDropdown();
    const select = document.getElementById('halfa4-invoice-select');
    if (select && invoiceId) {
      select.value = invoiceId;
      this.selectInvoice(invoiceId);
    }
  },

  applyPreset(presetName) {
    if (presetName === 'standard') {
      this.config.marginTop = 6;
      this.config.marginLeft = 8;
      this.config.marginRight = 8;
      this.config.marginBottom = 6;
      this.config.scale = 100;
      this.config.showHeader = false;
    } else if (presetName === 'letterhead') {
      // Pre-printed letterhead has header already on top of paper
      this.config.marginTop = 2;
      this.config.marginLeft = 6;
      this.config.marginRight = 6;
      this.config.marginBottom = 4;
      this.config.scale = 96;
      this.config.showHeader = false; // Strictly without header
    } else if (presetName === 'tight') {
      this.config.marginTop = 3;
      this.config.marginLeft = 4;
      this.config.marginRight = 4;
      this.config.marginBottom = 3;
      this.config.scale = 95;
    }

    this.saveConfig();
    this.syncFormControls();
    this.renderPreview();
    this.notify(`Applied "${presetName}" preset.`, 'info');
  },

  syncFormControls() {
    // Header Toggle
    const headerToggle = document.getElementById('halfa4-header-toggle');
    if (headerToggle) {
      headerToggle.checked = Boolean(this.config.showHeader);
    }

    // Position radio
    const posRadio = document.querySelector(`input[name="halfa4-position"][value="${this.config.position || 'top'}"]`);
    if (posRadio) posRadio.checked = true;

    // Margins & Scale
    const map = [
      { id: 'halfa4-margin-top', val: this.config.marginTop, unit: 'mm' },
      { id: 'halfa4-margin-left', val: this.config.marginLeft, unit: 'mm' },
      { id: 'halfa4-margin-right', val: this.config.marginRight, unit: 'mm' },
      { id: 'halfa4-margin-bottom', val: this.config.marginBottom, unit: 'mm' },
      { id: 'halfa4-scale', val: this.config.scale, unit: '%' }
    ];

    map.forEach(m => {
      const el = document.getElementById(m.id);
      if (el) el.value = m.val;
      const valEl = document.getElementById(`${m.id}-val`);
      if (valEl) valEl.textContent = `${m.val}${m.unit}`;
    });
  },

  getSampleInvoice() {
    return {
      id: 'PRL-INV-1007',
      invoiceNumber: 'PRL-INV-1007',
      date: '2026-10-27',
      memberName: 'Parmar Jitu',
      memberContact: '9512439513',
      seatNo: 'B-A3',
      paymentMode: 'UPI / QR',
      grandTotal: 1200,
      subtotal: 1200,
      amountPaid: 1200,
      balanceDue: 0,
      items: [
        {
          description: 'Library Subscription Fee',
          amount: 1200,
          periodFrom: '2026-10-13',
          periodTo: '2026-11-12'
        }
      ]
    };
  },

  formatDisplayDate(dateStr) {
    if (!dateStr) return '-';
    try {
      const parts = String(dateStr).split('-');
      if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`;
      return String(dateStr);
    } catch (e) {
      return String(dateStr);
    }
  },

  convertNumberToWords(amount) {
    if (typeof BillingModule !== 'undefined' && BillingModule && typeof BillingModule.convertNumberToWords === 'function') {
      return BillingModule.convertNumberToWords(amount);
    }
    const num = Math.round(parseFloat(amount) || 0);
    if (num === 0) return 'Zero Rupees Only';
    return `${num} Rupees Only`;
  },

  /**
   * Generates the clean voucher slip HTML matching the exact modal format in user screenshot.
   */
  generateVoucherHTML(invoice, options = {}) {
    const inv = invoice || this.getSampleInvoice();
    const showHeader = (options.showHeader !== undefined) ? options.showHeader : this.config.showHeader;
    const settings = DataManager.getSettings();

    const invNo = inv.invoiceNumber || inv.invoiceNo || inv.id;
    const dateStr = this.formatDisplayDate(inv.date);
    const memberName = inv.memberName || 'Student';
    const contact = inv.memberContact || inv.mobile || '-';
    const seatNo = inv.seatNo || 'General';
    const payMode = inv.paymentMode || 'Cash / Online';

    const grandTotal = inv.grandTotal || inv.total || 0;
    const subtotal = inv.subtotal || grandTotal;
    const paid = (inv.amountPaid !== undefined) ? inv.amountPaid : (inv.paidAmount !== undefined ? inv.paidAmount : grandTotal);
    const due = (inv.balanceDue !== undefined) ? inv.balanceDue : (inv.dueAmount !== undefined ? inv.dueAmount : 0);

    const items = (inv.items && inv.items.length > 0) ? inv.items : [
      { description: 'Library Subscription Fee', amount: grandTotal }
    ];

    let itemsHTML = '';
    const rowCount = items.length;

    items.forEach((item, index) => {
      const amtVal = (typeof item.amount === 'number') ? item.amount : parseFloat(item.amount) || 0;
      const amtText = amtVal > 0 ? amtVal.toLocaleString('en-IN') + ' /-' : (amtVal === 0 ? '0 /-' : '-');
      const periodFrom = item.periodFrom ? this.formatDisplayDate(item.periodFrom) : '13/10/2026';
      const periodTo = item.periodTo ? this.formatDisplayDate(item.periodTo) : '12/11/2026';

      if (index === 0) {
        itemsHTML += `
          <tr>
            <td class="text-center fw-bolder align-middle text-primary" rowspan="${rowCount}" style="font-size: 1.05rem; background-color: #ffffff; width: 18%;">
              ${seatNo}
            </td>
            <td class="fw-semibold" style="width: 44%;">${item.description}</td>
            <td class="text-center align-middle" rowspan="${rowCount}" style="line-height: 1.35; background-color: #ffffff; width: 20%;">
              <strong class="d-block fs-9">${periodFrom}</strong>
              <small class="text-muted d-block my-0.5 fs-10">to</small>
              <strong class="d-block fs-9">${periodTo}</strong>
            </td>
            <td class="text-end fw-bold" style="width: 18%;">${amtText}</td>
          </tr>
        `;
      } else {
        itemsHTML += `
          <tr>
            <td class="fw-semibold">${item.description}</td>
            <td class="text-end fw-bold">${amtText}</td>
          </tr>
        `;
      }
    });

    const inWords = this.convertNumberToWords(grandTotal);

    // Notice: Logo header band has id and conditional display
    const headerBandHTML = `
      <div class="voucher-header-band text-center py-1.5 ${showHeader ? '' : 'd-none'}" id="halfa4-voucher-header-band">
        <div class="d-flex flex-column align-items-center justify-content-center">
          <img src="${settings.logoBase64 || 'assets/img/ultimate-solutions-logo.png'}" alt="Ultimate Solutions"
            style="max-height: 48px; max-width: 280px; object-fit: contain;">
          <small class="text-secondary fs-10 tracking-widest text-uppercase fw-bold mt-0.5">${settings.slogan || 'BUILD • TRANSFORM • GROW'}</small>
        </div>
      </div>
    `;

    return `
      <div class="voucher-receipt-box bg-white text-dark shadow-none halfa4-print-box" style="margin: 0 auto; border: 2px solid #000000 !important;">
        ${headerBandHTML}

        <!-- Meta Row: No, Name, Contact, Date, Payment, Status -->
        <div class="voucher-meta-row py-1">
          <div>
            <div><strong>No:</strong> <span class="fw-bold">${invNo}</span></div>
            <div><strong>Name:</strong> <span class="fw-bold">${memberName}</span> (<span class="fs-9">${contact}</span>)</div>
          </div>
          <div class="text-end">
            <div><strong>Dt:</strong> <span class="fw-bold">${dateStr}</span></div>
            <div class="text-uppercase"><strong>PAYMENT:</strong> <span class="fw-bold">${payMode}</span></div>
            <div class="mt-0.5"><span class="badge ${due <= 0 ? 'bg-success' : 'bg-warning text-dark'} px-2 py-0 fs-9">${due <= 0 ? 'PAID' : 'DUE'}</span></div>
          </div>
        </div>

        <!-- Table Grid -->
        <table class="voucher-table mb-1">
          <thead>
            <tr>
              <th style="width: 18%;" class="text-center">Seat No.</th>
              <th style="width: 44%;">Particulars</th>
              <th style="width: 20%;" class="text-center">Period Dates</th>
              <th style="width: 18%;" class="text-end">Amount (₹)</th>
            </tr>
          </thead>
          <tbody>
            ${itemsHTML}
          </tbody>
          <tfoot>
            <tr class="voucher-total-row">
              <td colspan="3" class="p-1.5">
                <span class="text-dark fw-bold">In Words :</span>
                <span class="fw-semibold ms-1 fs-9">${inWords}</span>
              </td>
              <td class="text-end fw-bolder p-1.5 fs-7">
                <span class="text-muted fs-9 d-block fw-normal">Total:</span>
                <span>₹ ${grandTotal.toLocaleString('en-IN')} /-</span>
              </td>
            </tr>
          </tfoot>
        </table>

        <!-- Subtotal / Paid / Balance Bar -->
        <div class="d-flex justify-content-between fs-9 text-muted px-1 mb-1.5">
          <div>Subtotal: <strong>₹${subtotal.toLocaleString('en-IN')}</strong> | Paid: <strong class="text-success">₹${paid.toLocaleString('en-IN')}</strong></div>
          <div>Balance Due: <strong class="${due > 0 ? 'text-danger' : 'text-dark'}">₹${due.toLocaleString('en-IN')}</strong></div>
        </div>

        <!-- Signatures Footer -->
        <div class="voucher-footer-row mt-2 pt-1 border-top border-dark border-dashed">
          <div class="text-start">
            <div class="fs-9 text-muted pt-2 border-top border-dark d-inline-block px-2">Student Signature / Remarks</div>
          </div>
          <div class="text-end">
            <div class="fw-bolder fs-8 text-uppercase">${settings.libraryName || 'ULTIMATE SOLUTIONS'}</div>
            <div class="text-secondary fs-10 tracking-widest text-uppercase">${settings.slogan || 'BUILD • TRANSFORM • GROW'}</div>
            <div class="fs-9 text-muted mt-2 pt-1 border-top border-dark d-inline-block px-2">Authorized Signatory / Stamp</div>
          </div>
        </div>
      </div>
    `;
  },

  renderPreview() {
    const container = document.getElementById('halfa4-preview-container');
    if (!container) return;

    const inv = this.activeInvoice || this.getSampleInvoice();
    const pos = this.config.position || 'top';
    const voucherHTML = this.generateVoucherHTML(inv);

    const styleMargins = `
      padding-top: ${this.config.marginTop}mm;
      padding-left: ${this.config.marginLeft}mm;
      padding-right: ${this.config.marginRight}mm;
      padding-bottom: ${this.config.marginBottom}mm;
      transform: scale(${this.config.scale / 100});
      transform-origin: top center;
    `;

    if (pos === 'top') {
      // 1st Print on Fresh A4 Paper (Top Half printed, Bottom Half blank)
      container.innerHTML = `
        <div class="halfa4-a4-sheet-preview shadow-lg bg-white rounded-3 mx-auto">
          <!-- Top Half: Active Invoice -->
          <div class="halfa4-half-box halfa4-top-half" style="${styleMargins}">
            <div class="halfa4-half-badge badge bg-primary-subtle text-primary border border-primary-subtle mb-1">
              <i class="bi bi-printer me-1"></i> 1st Time Print: Top Half (A4)
            </div>
            ${voucherHTML}
          </div>

          <!-- Dotted Cut Line in the middle of A4 -->
          <div class="halfa4-cut-line">
            <span><i class="bi bi-scissors me-1"></i> CUT HERE (A4 Half Line - 148.5mm)</span>
          </div>

          <!-- Bottom Half: Clean Blank Paper Placeholder -->
          <div class="halfa4-half-box halfa4-bottom-half halfa4-blank-placeholder d-flex flex-column align-items-center justify-content-center p-4">
            <div class="text-center p-3 border border-2 border-dashed border-secondary border-opacity-25 rounded-4 bg-light w-100">
              <i class="bi bi-file-earmark-plus fs-1 text-secondary opacity-50 mb-1 d-block"></i>
              <strong class="fs-7 text-secondary d-block">Bottom Half Remains Clean & Blank</strong>
              <small class="text-muted d-block fs-9 mt-1">
                Paper is preserved for 2nd time print! After cutting, feed this remaining half sheet into your printer for your next invoice.
              </small>
              <span class="badge bg-secondary-subtle text-secondary border mt-2 fs-9">Blank Area • 0% Ink</span>
            </div>
          </div>
        </div>
      `;
    } else if (pos === 'bottom') {
      // 2nd Print on Reused A4 Paper (Top Half already used, Bottom Half printed)
      container.innerHTML = `
        <div class="halfa4-a4-sheet-preview shadow-lg bg-white rounded-3 mx-auto">
          <!-- Top Half: Already Used / Printed Placeholder -->
          <div class="halfa4-half-box halfa4-top-half halfa4-used-placeholder d-flex flex-column align-items-center justify-content-center p-4">
            <div class="text-center p-3 border border-2 border-dashed border-secondary border-opacity-25 rounded-4 bg-light w-100 opacity-75">
              <i class="bi bi-check-circle-fill fs-2 text-muted mb-1 d-block"></i>
              <strong class="fs-7 text-muted d-block">Top Half Already Printed / Cut Off</strong>
              <small class="text-muted d-block fs-9 mt-1">
                Printer will skip the top 148.5mm and print directly onto the bottom half of the sheet.
              </small>
              <span class="badge bg-light text-muted border mt-2 fs-9">Skipped Area</span>
            </div>
          </div>

          <!-- Dotted Cut Line in the middle of A4 -->
          <div class="halfa4-cut-line">
            <span><i class="bi bi-scissors me-1"></i> A4 Half Line (148.5mm)</span>
          </div>

          <!-- Bottom Half: Active Invoice -->
          <div class="halfa4-half-box halfa4-bottom-half" style="${styleMargins}">
            <div class="halfa4-half-badge badge bg-success-subtle text-success border border-success-subtle mb-1">
              <i class="bi bi-printer me-1"></i> 2nd Time Print: Bottom Half (Reused A4)
            </div>
            ${voucherHTML}
          </div>
        </div>
      `;
    } else if (pos === 'cut-a5') {
      // Pre-Cut Half-A4 / A5 Sheet (148mm x 210mm)
      container.innerHTML = `
        <div class="halfa4-a5-sheet-preview shadow-lg bg-white rounded-3 mx-auto p-3" style="${styleMargins}">
          <div class="halfa4-half-badge badge bg-info-subtle text-info border border-info-subtle mb-2">
            <i class="bi bi-file-earmark me-1"></i> Pre-Cut Half-A4 / A5 Sheet (148mm × 210mm)
          </div>
          ${voucherHTML}
        </div>
      `;
    } else if (pos === 'dual') {
      // Both Halves on 1 A4 (Duplicate: Top = Student Copy, Bottom = Office Copy)
      container.innerHTML = `
        <div class="halfa4-a4-sheet-preview shadow-lg bg-white rounded-3 mx-auto">
          <!-- Top Half -->
          <div class="halfa4-half-box halfa4-top-half" style="${styleMargins}">
            <div class="d-flex justify-content-between align-items-center mb-1">
              <span class="badge bg-dark text-white fs-9">STUDENT COPY (ORIGINAL)</span>
              <small class="text-muted fs-9">Half A4 - Top</small>
            </div>
            ${voucherHTML}
          </div>

          <!-- Cut Line -->
          <div class="halfa4-cut-line">
            <span><i class="bi bi-scissors me-1"></i> CUT ALONG DOTTED LINE</span>
          </div>

          <!-- Bottom Half -->
          <div class="halfa4-half-box halfa4-bottom-half" style="${styleMargins}">
            <div class="d-flex justify-content-between align-items-center mb-1">
              <span class="badge bg-secondary text-white fs-9">LIBRARY OFFICE COPY</span>
              <small class="text-muted fs-9">Half A4 - Bottom</small>
            </div>
            ${voucherHTML}
          </div>
        </div>
      `;
    }
  },

  /**
   * Print Voucher Slip with Exact Half-A4 Layout
   */
  printInvoice(customPosition = null, customShowHeader = null) {
    const inv = this.activeInvoice || this.getSampleInvoice();
    const pos = customPosition || this.config.position || 'top';
    const showHeader = (customShowHeader !== null) ? Boolean(customShowHeader) : Boolean(this.config.showHeader);
    const cfg = this.config;

    let printSection = document.getElementById('print-section');
    if (!printSection) {
      printSection = document.createElement('div');
      printSection.id = 'print-section';
      document.body.appendChild(printSection);
    }

    // Remove any lingering single-page print style
    const idCardStyle = document.getElementById('idcard-print-single-page-style');
    if (idCardStyle) idCardStyle.remove();
    document.body.classList.remove('print-idcard-mode');
    document.body.classList.remove('print-studio-dual-mode');

    // Dynamic style injection for exact printer output
    let dynamicStyle = document.getElementById('halfa4-dynamic-print-style');
    if (!dynamicStyle) {
      dynamicStyle = document.createElement('style');
      dynamicStyle.id = 'halfa4-dynamic-print-style';
      document.head.appendChild(dynamicStyle);
    }

    if (pos === 'top') {
      // Print on Top Half of A4 Page (0mm to 142mm)
      dynamicStyle.innerHTML = `
        @media print {
          @page {
            size: A4 portrait !important;
            margin: 0 !important;
          }
          html, body {
            margin: 0 !important;
            padding: 0 !important;
            height: 297mm !important;
            max-height: 297mm !important;
            overflow: hidden !important;
          }
          #print-section {
            display: block !important;
            position: absolute !important;
            top: 0 !important;
            left: 0 !important;
            width: 210mm !important;
            height: 297mm !important;
            max-height: 297mm !important;
            padding: ${cfg.marginTop}mm ${cfg.marginRight}mm 0 ${cfg.marginLeft}mm !important;
            box-sizing: border-box !important;
            overflow: hidden !important;
            page-break-after: avoid !important;
            break-after: avoid !important;
          }
          #print-section .halfa4-print-box {
            width: 100% !important;
            max-height: 140mm !important;
            transform: scale(${cfg.scale / 100}) !important;
            transform-origin: top center !important;
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
        }
      `;
      printSection.innerHTML = `
        <div style="width: 100%; height: 140mm; overflow: hidden;">
          ${this.generateVoucherHTML(inv, { showHeader })}
        </div>
      `;
    } else if (pos === 'bottom') {
      // Print on Bottom Half of A4 Page (Offset 148.5mm to reuse same sheet)
      dynamicStyle.innerHTML = `
        @media print {
          @page {
            size: A4 portrait !important;
            margin: 0 !important;
          }
          html, body {
            margin: 0 !important;
            padding: 0 !important;
            height: 297mm !important;
            max-height: 297mm !important;
            overflow: hidden !important;
          }
          #print-section {
            display: block !important;
            position: absolute !important;
            top: 0 !important;
            left: 0 !important;
            width: 210mm !important;
            height: 297mm !important;
            max-height: 297mm !important;
            padding-top: calc(148.5mm + ${cfg.marginTop}mm) !important;
            padding-left: ${cfg.marginLeft}mm !important;
            padding-right: ${cfg.marginRight}mm !important;
            padding-bottom: ${cfg.marginBottom}mm !important;
            box-sizing: border-box !important;
            overflow: hidden !important;
            page-break-after: avoid !important;
            break-after: avoid !important;
          }
          #print-section .halfa4-print-box {
            width: 100% !important;
            max-height: 140mm !important;
            transform: scale(${cfg.scale / 100}) !important;
            transform-origin: top center !important;
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
        }
      `;
      printSection.innerHTML = `
        <div style="width: 100%; height: 140mm; overflow: hidden;">
          ${this.generateVoucherHTML(inv, { showHeader })}
        </div>
      `;
    } else if (pos === 'cut-a5') {
      // Pre-Cut Half-A4 / A5 Sheet (210mm x 148mm Landscape or 148mm x 210mm Portrait)
      dynamicStyle.innerHTML = `
        @media print {
          @page {
            size: 210mm 148mm !important;
            margin: ${cfg.marginTop}mm ${cfg.marginRight}mm ${cfg.marginBottom}mm ${cfg.marginLeft}mm !important;
          }
          html, body {
            margin: 0 !important;
            padding: 0 !important;
            overflow: hidden !important;
          }
          #print-section {
            display: block !important;
            position: absolute !important;
            top: 0 !important;
            left: 0 !important;
            width: 100% !important;
            box-sizing: border-box !important;
            page-break-after: avoid !important;
            break-after: avoid !important;
          }
          #print-section .halfa4-print-box {
            width: 100% !important;
            max-height: 140mm !important;
            transform: scale(${cfg.scale / 100}) !important;
            transform-origin: top center !important;
          }
        }
      `;
      printSection.innerHTML = this.generateVoucherHTML(inv, { showHeader });
    } else if (pos === 'dual') {
      // 2 Invoices per sheet
      dynamicStyle.innerHTML = `
        @media print {
          @page {
            size: A4 portrait !important;
            margin: 4mm 6mm !important;
          }
          html, body {
            margin: 0 !important;
            padding: 0 !important;
            height: 286mm !important;
            overflow: hidden !important;
          }
          #print-section {
            display: flex !important;
            flex-direction: column !important;
            justify-content: space-between !important;
            height: 284mm !important;
            max-height: 284mm !important;
            box-sizing: border-box !important;
          }
          #print-section .halfa4-print-box {
            width: 100% !important;
            max-height: 136mm !important;
            transform: scale(${cfg.scale / 100}) !important;
            transform-origin: top center !important;
          }
        }
      `;
      printSection.innerHTML = `
        <div style="height: 138mm; overflow: hidden;">
          ${this.generateVoucherHTML(inv, { showHeader })}
        </div>
        <div style="border-top: 1px dashed #000; text-align: center; font-size: 8pt; margin: 2mm 0;">✂ CUT ALONG DOTTED LINE</div>
        <div style="height: 138mm; overflow: hidden;">
          ${this.generateVoucherHTML(inv, { showHeader })}
        </div>
      `;
    }

    window.print();

    // Clean up
    setTimeout(() => {
      if (printSection) printSection.innerHTML = '';
      if (dynamicStyle) dynamicStyle.remove();
    }, 1500);
  },

  downloadPDF() {
    const inv = this.activeInvoice || this.getSampleInvoice();
    const tempContainer = document.createElement('div');
    tempContainer.style.position = 'absolute';
    tempContainer.style.left = '-9999px';
    tempContainer.style.top = '0';
    tempContainer.style.width = '780px';
    tempContainer.style.backgroundColor = '#ffffff';

    tempContainer.innerHTML = this.generateVoucherHTML(inv);
    document.body.appendChild(tempContainer);

    if (typeof html2pdf === 'undefined') {
      this.printInvoice();
      tempContainer.remove();
      return;
    }

    const opt = {
      margin: [this.config.marginTop, this.config.marginLeft, this.config.marginBottom, this.config.marginRight],
      filename: `Receipt_${inv.invoiceNumber || inv.invoiceNo || 'HalfA4'}.pdf`,
      image: { type: 'jpeg', quality: 0.98 },
      html2canvas: { scale: 2, useCORS: true, backgroundColor: '#ffffff' },
      jsPDF: { unit: 'mm', format: [210, 148], orientation: 'landscape' },
      pagebreak: { mode: 'avoid-all' }
    };

    this.notify('Generating Half-A4 Receipt PDF...', 'info');

    html2pdf().set(opt).from(tempContainer).save().then(() => {
      tempContainer.remove();
      this.notify('Half-A4 PDF downloaded!', 'success');
    }).catch(err => {
      tempContainer.remove();
      console.error(err);
      this.notify('Error creating PDF.', 'error');
    });
  }
};

window.HalfA4PrintModule = HalfA4PrintModule;
