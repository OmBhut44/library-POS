/**
 * Invoice Studio & Custom Print Layouts Module for Prime Reading Library POS
 * Features:
 * 1. 2 Invoices per A4 Paper (Half-page Dual Copy: Student Copy + Office Copy, or 2 Batch Invoices)
 * 2. 5 Unique Built-in Templates + 6th Custom User-Imported Template
 * 3. Dynamic Field Switchboard (Toggle any field on/off)
 * 4. Custom Key-Value Fields (Add/Remove custom fields on the fly)
 * 5. Import & Export Custom Templates (.json)
 * 6. Live Interactive Preview with Instant A4 Dual Printing and PDF Download
 */

const DEFAULT_STUDIO_CONFIG = {
  templateId: 'template-dual-a4',
  printLayout: 'dual-a4', // 'dual-a4', 'single-a4', 'thermal'
  dualMode: 'duplicate', // 'duplicate' (Student + Office) or 'batch' (2 different invoices)
  customAccentColor: '#4f46e5',
  termsText: '1. Fees once paid are non-refundable and non-transferable under any circumstances.\n2. Pin-drop silence must be maintained in the study reading room at all times.\n3. Mobile phones must be kept on silent mode. Carry this receipt for verification.',
  fields: {
    showLogo: true,
    showLibraryInfo: true,
    showInvoiceNo: true,
    showInvoiceDate: true,
    showPaymentMode: true,
    showMemberName: true,
    showMemberContact: true,
    showSeatNo: true,
    showShift: true,
    showDates: true,
    showAmountInWords: true,
    showFinancialSummary: true,
    showQRCode: true,
    showTerms: true,
    showStudentSign: true,
    showAuthoritySign: true
  },
  customFields: [
    { id: 'cf_1', label: 'Study Shift', value: '7:00 AM - 1:00 PM (Morning)' },
    { id: 'cf_2', label: 'Locker Allotted', value: 'L-12 (Ground Floor)' }
  ]
};

const TEMPLATES_METADATA = [
  {
    id: 'template-dual-a4',
    name: 'Dual A4 (2 Invoices / Sheet)',
    badge: 'Client Preferred',
    badgeClass: 'bg-success',
    desc: 'Prints 2 compact invoices on 1 single A4 paper with scissor cut line. Zero waste.',
    icon: 'bi-scissors'
  },
  {
    id: 'template-modern',
    name: 'Modern Minimalist Indigo',
    badge: 'Popular',
    badgeClass: 'bg-primary',
    desc: 'Clean indigo top-bar, rounded stat cards, sleek tabular borders, contemporary styling.',
    icon: 'bi-stars'
  },
  {
    id: 'template-classic',
    name: 'Official Classic Audit',
    badge: 'Govt / Tax Ready',
    badgeClass: 'bg-dark',
    desc: 'Formal double-border ledger format with authentic seal, PAN/GST, and signature boxes.',
    icon: 'bi-journal-check'
  },
  {
    id: 'template-dark-accent',
    name: 'Executive Dark Slate',
    badge: 'Premium',
    badgeClass: 'bg-secondary',
    desc: 'High-contrast charcoal banner, gold-accented summary, bold professional presentation.',
    icon: 'bi-award-fill'
  },
  {
    id: 'template-thermal',
    name: 'Compact Thermal Slip',
    badge: 'Speed POS',
    badgeClass: 'bg-warning text-dark',
    desc: 'Monospace receipt with dotted divider lines. Ultra fast printing for roll or cut sheet.',
    icon: 'bi-receipt'
  },
  {
    id: 'template-custom',
    name: 'Custom / Imported Template',
    badge: 'User Defined',
    badgeClass: 'bg-info text-dark',
    desc: 'Fully personalized template. Pick custom colors, custom fields, or import from JSON.',
    icon: 'bi-file-earmark-code'
  }
];

const InvoiceStudioModule = {
  config: null,
  activeInvoice1: null,
  activeInvoice2: null,

  init() {
    this.loadConfig();
    this.setupEventListeners();
    this.populateInvoiceDropdowns();
    this.render();
  },

  loadConfig() {
    const saved = DataManager.getInvoiceStudioConfig();
    this.config = saved ? Object.assign({}, DEFAULT_STUDIO_CONFIG, saved) : JSON.parse(JSON.stringify(DEFAULT_STUDIO_CONFIG));
    // Ensure nested fields are merged
    if (saved && saved.fields) {
      this.config.fields = Object.assign({}, DEFAULT_STUDIO_CONFIG.fields, saved.fields);
    }
  },

  saveConfig() {
    DataManager.saveInvoiceStudioConfig(this.config);
  },

  notify(msg, type = 'success') {
    if (typeof showToast === 'function') {
      showToast(msg, type);
    } else {
      console.log(`[Toast ${type}]: ${msg}`);
    }
  },

  setupEventListeners() {
    // Invoice 1 Selector
    const inv1Select = document.getElementById('studio-invoice-select-1');
    if (inv1Select) {
      inv1Select.addEventListener('change', (e) => {
        this.selectInvoice(1, e.target.value);
      });
    }

    // Invoice 2 Selector (For batch 2-in-1 mode)
    const inv2Select = document.getElementById('studio-invoice-select-2');
    if (inv2Select) {
      inv2Select.addEventListener('change', (e) => {
        this.selectInvoice(2, e.target.value);
      });
    }

    // Dual Mode Radio (Duplicate vs Batch)
    const modeRadios = document.querySelectorAll('input[name="studio-dual-mode"]');
    modeRadios.forEach(radio => {
      radio.addEventListener('change', (e) => {
        this.config.dualMode = e.target.value;
        const batchContainer = document.getElementById('studio-batch-select-container');
        if (batchContainer) {
          batchContainer.classList.toggle('d-none', this.config.dualMode !== 'batch');
        }
        this.saveConfig();
        this.renderPreview();
      });
    });

    // Print Layout Selector (Dual A4 vs Single A4 vs Thermal)
    const layoutSelect = document.getElementById('studio-layout-select');
    if (layoutSelect) {
      layoutSelect.addEventListener('change', (e) => {
        this.config.printLayout = e.target.value;
        this.saveConfig();
        this.renderPreview();
      });
    }

    // Custom Color Picker
    const colorPicker = document.getElementById('studio-custom-color');
    if (colorPicker) {
      colorPicker.addEventListener('input', (e) => {
        this.config.customAccentColor = e.target.value;
        this.saveConfig();
        this.renderPreview();
      });
    }

    // Terms Textarea
    const termsInput = document.getElementById('studio-terms-textarea');
    if (termsInput) {
      termsInput.addEventListener('input', (e) => {
        this.config.termsText = e.target.value;
        this.saveConfig();
        this.renderPreview();
      });
    }

    // Add Custom Field Form
    const addFieldBtn = document.getElementById('studio-btn-add-custom-field');
    if (addFieldBtn) {
      addFieldBtn.addEventListener('click', () => {
        this.addCustomField();
      });
    }

    // Import Template File
    const importInput = document.getElementById('studio-import-file-input');
    if (importInput) {
      importInput.addEventListener('change', (e) => {
        this.handleImportTemplate(e);
      });
    }

    // Export Template Button
    const exportBtn = document.getElementById('studio-btn-export-template');
    if (exportBtn) {
      exportBtn.addEventListener('click', () => {
        this.exportTemplateJSON();
      });
    }

    // Print Button
    const printBtn = document.getElementById('studio-btn-print');
    if (printBtn) {
      printBtn.addEventListener('click', () => {
        this.printInvoice();
      });
    }

    // PDF Download Button
    const pdfBtn = document.getElementById('studio-btn-pdf');
    if (pdfBtn) {
      pdfBtn.addEventListener('click', () => {
        this.downloadPDF();
      });
    }

    // Reset Defaults Button
    const resetBtn = document.getElementById('studio-btn-reset-defaults');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        showConfirmModal('Reset Invoice Studio?', 'Restore default template settings and field toggles?', 'Reset', () => {
          this.config = JSON.parse(JSON.stringify(DEFAULT_STUDIO_CONFIG));
          this.saveConfig();
          this.render();
          this.notify('Template settings reset to default.', 'info');
        });
      });
    }
  },

  populateInvoiceDropdowns() {
    const inv1Select = document.getElementById('studio-invoice-select-1');
    const inv2Select = document.getElementById('studio-invoice-select-2');
    if (!inv1Select) return;

    inv1Select.innerHTML = '';
    if (inv2Select) inv2Select.innerHTML = '';

    const invoices = DataManager.getInvoices();
    if (invoices.length === 0) {
      const opt = document.createElement('option');
      opt.value = 'sample';
      opt.textContent = 'Sample Mock Invoice (PRL-INV-1001)';
      inv1Select.appendChild(opt);
      if (inv2Select) inv2Select.appendChild(opt.cloneNode(true));
      this.activeInvoice1 = this.getSampleInvoice();
      this.activeInvoice2 = this.getSampleInvoice('PRL-INV-1002', 'Shah Rahul', 'B-A12');
      return;
    }

    invoices.forEach((inv, index) => {
      const opt1 = document.createElement('option');
      opt1.value = inv.id;
      opt1.textContent = `${inv.invoiceNumber} - ${inv.memberName} (${inv.seatNo || 'Seat'}) - ₹${inv.amountPaid}`;
      inv1Select.appendChild(opt1);

      if (inv2Select) {
        const opt2 = opt1.cloneNode(true);
        inv2Select.appendChild(opt2);
      }
    });

    this.activeInvoice1 = invoices[0];
    this.activeInvoice2 = invoices.length > 1 ? invoices[1] : invoices[0];

    if (inv2Select && invoices.length > 1) {
      inv2Select.selectedIndex = 1;
    }
  },

  selectInvoice(slot, id) {
    if (id === 'sample') {
      if (slot === 1) this.activeInvoice1 = this.getSampleInvoice();
      else this.activeInvoice2 = this.getSampleInvoice('PRL-INV-1002', 'Shah Rahul', 'B-A12');
    } else {
      const inv = DataManager.getInvoiceById(id);
      if (inv) {
        if (slot === 1) this.activeInvoice1 = inv;
        else this.activeInvoice2 = inv;
      }
    }
    this.renderPreview();
  },

  openWithInvoice(invoiceId) {
    // Switch to Invoice Studio tab
    const studioTabBtn = document.getElementById('tab-invoicestudio-btn') || document.getElementById('tab-invoice-studio-btn');
    if (studioTabBtn) studioTabBtn.click();

    this.populateInvoiceDropdowns();
    const inv1Select = document.getElementById('studio-invoice-select-1');
    if (inv1Select && invoiceId) {
      inv1Select.value = invoiceId;
      this.selectInvoice(1, invoiceId);
    }
  },

  getSampleInvoice(num = 'PRL-INV-1001', name = 'Parmar Divyaben', seat = 'G-A5') {
    const today = formatDateISO(new Date());
    return {
      id: 'sample_' + num,
      invoiceNumber: num,
      date: today,
      memberName: name,
      memberContact: '9574854507',
      seatNo: seat,
      items: [
        { description: 'Seat Monthly Reading Room Fees', periodFrom: addDaysToDate(today, -20), periodTo: addDaysToDate(today, 10), amount: 1200 },
        { description: 'Dedicated Metal Locker Rental (L-12)', periodFrom: addDaysToDate(today, -20), periodTo: addDaysToDate(today, 10), amount: 300 }
      ],
      subtotal: 1500,
      discount: 0,
      grandTotal: 1500,
      amountPaid: 1500,
      balanceDue: 0,
      paymentMode: 'Cash / UPI',
      notes: 'Full-day Shift (24 Hours). Paid in full.'
    };
  },

  render() {
    this.renderTemplateCards();
    this.renderFieldSwitches();
    this.renderCustomFieldsList();
    this.syncFormControls();
    this.renderPreview();
  },

  renderTemplateCards() {
    const container = document.getElementById('studio-templates-grid');
    if (!container) return;

    container.innerHTML = '';
    TEMPLATES_METADATA.forEach(tpl => {
      const isSelected = this.config.templateId === tpl.id;
      const card = document.createElement('div');
      card.className = `card studio-template-card p-3 rounded-4 shadow-sm ${isSelected ? 'active border-primary' : 'border-light-subtle'}`;
      card.innerHTML = `
        <div class="d-flex align-items-center justify-content-between mb-2">
          <div class="d-flex align-items-center gap-2">
            <div class="p-2 bg-primary bg-opacity-10 text-primary rounded-3">
              <i class="bi ${tpl.icon} fs-5"></i>
            </div>
            <strong class="fs-7 text-dark">${tpl.name}</strong>
          </div>
          <span class="badge ${tpl.badgeClass} fs-9">${tpl.badge}</span>
        </div>
        <p class="text-muted fs-8 mb-0">${tpl.desc}</p>
      `;

      card.addEventListener('click', () => {
        this.setTemplate(tpl.id);
      });

      container.appendChild(card);
    });
  },

  setTemplate(templateId) {
    this.config.templateId = templateId;
    if (templateId === 'template-dual-a4') {
      this.config.printLayout = 'dual-a4';
      const layoutSelect = document.getElementById('studio-layout-select');
      if (layoutSelect) layoutSelect.value = 'dual-a4';
    }
    this.saveConfig();
    this.renderTemplateCards();
    this.renderPreview();
  },

  setDualMode(mode) {
    this.config.dualMode = mode;
    this.saveConfig();
    this.renderPreview();
  },

  renderFieldSwitches() {
    const container = document.getElementById('studio-field-switches-container');
    if (!container) return;

    const fieldsConfig = [
      { key: 'showLogo', label: 'Library Logo' },
      { key: 'showLibraryInfo', label: 'Library Address & Contact' },
      { key: 'showInvoiceNo', label: 'Invoice / Receipt #' },
      { key: 'showInvoiceDate', label: 'Invoice Date' },
      { key: 'showMemberName', label: 'Student / Member Name' },
      { key: 'showMemberContact', label: 'Student Phone' },
      { key: 'showSeatNo', label: 'Seat Number' },
      { key: 'showShift', label: 'Shift Time Slot' },
      { key: 'showDates', label: 'Period Dates (From-To)' },
      { key: 'showPaymentMode', label: 'Payment Mode' },
      { key: 'showAmountInWords', label: 'Amount in Words' },
      { key: 'showFinancialSummary', label: 'Paid & Balance Due' },
      { key: 'showQRCode', label: 'UPI Payment QR Code' },
      { key: 'showTerms', label: 'Rules & Terms Footer' },
      { key: 'showStudentSign', label: 'Student Signature' },
      { key: 'showAuthoritySign', label: 'Authorized Stamp & Sign' }
    ];

    container.innerHTML = '';
    fieldsConfig.forEach(item => {
      const isChecked = this.config.fields[item.key] !== false;
      const col = document.createElement('div');
      col.className = 'col-6 col-md-4 col-lg-3';
      col.innerHTML = `
        <div class="form-check form-switch p-2 bg-light rounded-3 border">
          <input class="form-check-input ms-0 me-2 studio-field-switch" type="checkbox" id="switch-${item.key}" data-key="${item.key}" ${isChecked ? 'checked' : ''}>
          <label class="form-check-label fs-8 fw-semibold cursor-pointer" for="switch-${item.key}">${item.label}</label>
        </div>
      `;

      col.querySelector('.studio-field-switch').addEventListener('change', (e) => {
        this.config.fields[item.key] = e.target.checked;
        this.saveConfig();
        this.renderPreview();
      });

      container.appendChild(col);
    });
  },

  toggleField(fieldKey, enabled = null) {
    if (!this.config.fields) this.config.fields = {};
    if (enabled !== null) {
      this.config.fields[fieldKey] = Boolean(enabled);
    } else {
      this.config.fields[fieldKey] = !this.config.fields[fieldKey];
    }
    this.saveConfig();
    this.renderFieldSwitches();
    this.renderPreview();
  },

  renderCustomFieldsList() {
    const container = document.getElementById('studio-custom-fields-list');
    if (!container) return;

    container.innerHTML = '';
    if (!this.config.customFields || this.config.customFields.length === 0) {
      container.innerHTML = '<div class="text-muted fs-8 fst-italic">No custom fields added yet. Add extra fields like Roll No, Exam, or Guardian details.</div>';
      return;
    }

    this.config.customFields.forEach((cf, idx) => {
      const row = document.createElement('div');
      row.className = 'd-flex align-items-center gap-2 mb-2 p-2 bg-light rounded-3 border';
      row.innerHTML = `
        <span class="badge bg-secondary fs-9">#${idx + 1}</span>
        <strong class="fs-8 text-dark">${cf.label}:</strong>
        <span class="fs-8 text-muted flex-grow-1">${cf.value}</span>
        <button type="button" class="btn btn-outline-danger btn-xxs py-0 px-2 rounded-pill btn-del-cf" data-id="${cf.id}">
          <i class="bi bi-trash3"></i>
        </button>
      `;

      row.querySelector('.btn-del-cf').addEventListener('click', () => {
        this.config.customFields = this.config.customFields.filter(f => f.id !== cf.id);
        this.saveConfig();
        this.renderCustomFieldsList();
        this.renderPreview();
      });

      container.appendChild(row);
    });
  },

  addCustomField(customLabel = null, customValue = null) {
    const labelInput = document.getElementById('studio-cf-label-input');
    const valueInput = document.getElementById('studio-cf-value-input');
    const label = customLabel !== null ? String(customLabel).trim() : labelInput?.value.trim();
    const value = customValue !== null ? String(customValue).trim() : valueInput?.value.trim();

    if (!label || !value) {
      this.notify('Please enter both Field Label and Value.', 'warning');
      return;
    }

    if (!this.config.customFields) this.config.customFields = [];
    this.config.customFields.push({
      id: 'cf_' + Date.now(),
      label,
      value
    });

    if (labelInput) labelInput.value = '';
    if (valueInput) valueInput.value = '';
    this.saveConfig();
    this.renderCustomFieldsList();
    this.renderPreview();
    this.notify(`Custom field "${label}" added!`, 'success');
  },

  syncFormControls() {
    // Layout selector
    const layoutSelect = document.getElementById('studio-layout-select');
    if (layoutSelect) layoutSelect.value = this.config.printLayout || 'dual-a4';

    // Dual mode radio
    const modeRadio = document.querySelector(`input[name="studio-dual-mode"][value="${this.config.dualMode || 'duplicate'}"]`);
    if (modeRadio) modeRadio.checked = true;

    const batchContainer = document.getElementById('studio-batch-select-container');
    if (batchContainer) {
      batchContainer.classList.toggle('d-none', this.config.dualMode !== 'batch');
    }

    // Color picker
    const colorPicker = document.getElementById('studio-custom-color');
    if (colorPicker) colorPicker.value = this.config.customAccentColor || '#4f46e5';

    // Terms Text
    const termsInput = document.getElementById('studio-terms-textarea');
    if (termsInput) termsInput.value = this.config.termsText || '';
  },

  renderPreview() {
    const previewContainer = document.getElementById('studio-sheet-preview-container');
    if (!previewContainer) return;

    const settings = DataManager.getSettings();
    const inv1 = this.activeInvoice1 || this.getSampleInvoice();
    const inv2 = (this.config.dualMode === 'batch') ? (this.activeInvoice2 || this.getSampleInvoice('PRL-INV-1002', 'Shah Rahul', 'B-A12')) : inv1;

    document.documentElement.style.setProperty('--custom-accent-color', this.config.customAccentColor || '#4f46e5');

    const tplClass = this.config.templateId || 'template-dual-a4';

    if (this.config.printLayout === 'dual-a4') {
      // 2 INVOICES PER A4 SHEET (CLIENT SPECIFIC REQUIREMENT)
      const label1 = (this.config.dualMode === 'duplicate') ? 'STUDENT COPY / ORIGINAL' : 'INVOICE 1 OF 2';
      const label2 = (this.config.dualMode === 'duplicate') ? 'LIBRARY OFFICE COPY' : 'INVOICE 2 OF 2';

      previewContainer.innerHTML = `
        <div class="studio-paper-sheet ${tplClass}">
          <div class="studio-dual-container">
            <!-- Top Half Invoice -->
            <div class="studio-invoice-half">
              ${this.generateHalfInvoiceHTML(inv1, label1, settings)}
            </div>

            <!-- Scissor Cut Separator Line -->
            <div class="studio-scissor-cut-line">
              <i class="bi bi-scissors me-1"></i> CUT ALONG DOTTED LINE
            </div>

            <!-- Bottom Half Invoice -->
            <div class="studio-invoice-half">
              ${this.generateHalfInvoiceHTML(inv2, label2, settings)}
            </div>
          </div>
        </div>
      `;
    } else if (this.config.printLayout === 'thermal') {
      // Thermal POS Roll Format
      previewContainer.innerHTML = `
        <div class="studio-paper-sheet ${tplClass} p-3 mx-auto" style="max-width: 360px; min-height: 500px;">
          ${this.generateHalfInvoiceHTML(inv1, 'RECEIPT SLIP', settings, true)}
        </div>
      `;
    } else {
      // Single Full A4 Invoice
      previewContainer.innerHTML = `
        <div class="studio-paper-sheet ${tplClass} p-4">
          <div class="h-100 d-flex flex-column justify-content-between">
            ${this.generateHalfInvoiceHTML(inv1, 'TAX / FEES INVOICE', settings, false, true)}
          </div>
        </div>
      `;
    }

    // Generate QR codes for preview elements
    this.renderQRCodes(inv1, inv2, settings);
  },

  formatDisplayDate(dateStr) {
    if (typeof BillingModule !== 'undefined' && BillingModule && typeof BillingModule.formatDisplayDate === 'function') {
      return BillingModule.formatDisplayDate(dateStr);
    }
    if (!dateStr) return '-';
    try {
      const parts = String(dateStr).split('-');
      if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`;
      return String(dateStr);
    } catch (e) {
      return String(dateStr);
    }
  },

  numberToWords(num) {
    if (typeof BillingModule !== 'undefined' && BillingModule && typeof BillingModule.numberToWords === 'function') {
      return BillingModule.numberToWords(num);
    }
    num = Math.round(Number(num) || 0);
    if (num <= 0) return 'Zero Rupees Only';
    return `${num} Rupees Only`;
  },

  generateHalfInvoiceHTML(invoice, copyBadge, settings, isThermal = false, isFullPage = false) {
    const f = this.config.fields;
    const items = (invoice.items && invoice.items.length > 0) ? invoice.items : [
      { description: 'Monthly Library Reading Seat Fees', amount: invoice.grandTotal || 1200 }
    ];

    let itemsHTML = '';
    items.forEach(it => {
      const datesStr = (it.periodFrom && it.periodTo) ? `${this.formatDisplayDate(it.periodFrom)} to ${this.formatDisplayDate(it.periodTo)}` : '-';
      itemsHTML += `
        <tr>
          <td class="text-center fw-bold">${invoice.seatNo || 'A-01'}</td>
          <td>
            <div class="fw-semibold">${it.description}</div>
          </td>
          ${!isThermal ? `<td class="text-center text-muted fs-9">${datesStr}</td>` : ''}
          <td class="text-end fw-bold">₹${parseFloat(it.amount || 0).toLocaleString('en-IN')}</td>
        </tr>
      `;
    });

    let customFieldsHTML = '';
    if (this.config.customFields && this.config.customFields.length > 0) {
      customFieldsHTML = `
        <div class="d-flex flex-wrap gap-2 my-1 px-1 fs-9 text-muted border-top border-bottom py-1">
          ${this.config.customFields.map(cf => `<span><strong>${cf.label}:</strong> ${cf.value}</span>`).join(' • ')}
        </div>
      `;
    }

    const inWords = this.numberToWords(invoice.grandTotal || 0);

    return `
      <div class="voucher-half-box h-100 d-flex flex-column justify-content-between">
        <!-- Top Row: Logo & Copy Badge -->
        <div class="d-flex align-items-center justify-content-between pb-1 border-bottom">
          <div class="d-flex align-items-center gap-2">
            ${f.showLogo ? `<img src="${settings.logoBase64 || 'assets/img/ultimate-solutions-logo.png'}" style="max-height: 40px; max-width: 180px; object-fit: contain;">` : ''}
            ${f.showLibraryInfo ? `
              <div class="lh-1">
                <strong class="d-block text-uppercase fs-8 text-dark">${settings.libraryName || 'ULTIMATE SOLUTIONS'}</strong>
                <small class="text-secondary fs-10 tracking-widest text-uppercase d-block mb-0.5">${settings.slogan || 'BUILD • TRANSFORM • GROW'}</small>
                <small class="text-muted fs-9">${settings.address || 'Solution Hub'} • Ph: ${settings.phone || '9876543210'}</small>
              </div>
            ` : ''}
          </div>
          <div class="text-end">
            <span class="badge bg-dark text-white font-monospace fs-9 px-2 py-1">${copyBadge}</span>
          </div>
        </div>

        <!-- Meta Row: Inv No, Date, Student, Phone, Seat -->
        <div class="row g-1 my-1 fs-9">
          <div class="col-6">
            ${f.showInvoiceNo ? `<div><strong>Inv #:</strong> <span class="font-monospace fw-bold">${invoice.invoiceNumber}</span></div>` : ''}
            ${f.showMemberName ? `<div><strong>Student:</strong> <span class="fw-bolder text-dark">${invoice.memberName}</span></div>` : ''}
            ${f.showMemberContact ? `<div><strong>Mobile:</strong> <span>${invoice.memberContact || '-'}</span></div>` : ''}
          </div>
          <div class="col-6 text-end">
            ${f.showInvoiceDate ? `<div><strong>Date:</strong> <span>${this.formatDisplayDate(invoice.date)}</span></div>` : ''}
            ${f.showPaymentMode ? `<div><strong>Mode:</strong> <span class="text-uppercase fw-semibold">${invoice.paymentMode || 'Cash'}</span></div>` : ''}
            ${f.showSeatNo ? `<div><strong>Seat:</strong> <span class="badge bg-primary fs-9 px-1.5">${invoice.seatNo || 'General'}</span></div>` : ''}
          </div>
        </div>

        <!-- Custom Fields Injector -->
        ${customFieldsHTML}

        <!-- Items Table -->
        <div class="table-responsive my-1">
          <table class="table table-sm table-bordered align-middle mb-0 fs-9">
            <thead class="table-light">
              <tr>
                <th style="width: 18%;" class="text-center">Seat</th>
                <th style="width: ${isThermal ? '55%' : '42%'};">Particulars / Description</th>
                ${!isThermal ? `<th style="width: 24%;" class="text-center">Period</th>` : ''}
                <th style="width: 16%;" class="text-end">Amount</th>
              </tr>
            </thead>
            <tbody>
              ${itemsHTML}
            </tbody>
            <tfoot>
              <tr class="table-light fw-bold">
                <td colspan="${isThermal ? 2 : 3}" class="text-end py-1">Grand Total:</td>
                <td class="text-end text-success py-1 fs-8">₹${parseFloat(invoice.grandTotal || 0).toLocaleString('en-IN')}</td>
              </tr>
            </tfoot>
          </table>
        </div>

        <!-- Financial Summary & In Words -->
        <div class="d-flex justify-content-between align-items-center fs-9 px-1 text-muted">
          ${f.showAmountInWords ? `<div class="text-truncate me-2" style="max-width: 65%;"><strong>In Words:</strong> ${inWords}</div>` : '<div></div>'}
          ${f.showFinancialSummary ? `
            <div class="text-end">
              Paid: <strong class="text-success">₹${invoice.amountPaid}</strong>
              ${parseFloat(invoice.balanceDue) > 0 ? ` | Due: <strong class="text-danger">₹${invoice.balanceDue}</strong>` : ''}
            </div>
          ` : ''}
        </div>

        <!-- Footer / QR Code / Signatures -->
        <div class="border-top pt-1 mt-1 d-flex align-items-center justify-content-between fs-9 text-muted">
          <!-- Terms / Rules -->
          <div class="flex-grow-1 pe-2" style="max-width: 58%;">
            ${f.showTerms ? `<div class="fs-9 text-muted lh-sm">${(this.config.termsText || '').split('\n')[0]}</div>` : ''}
          </div>

          <!-- QR Code (Optional) -->
          ${f.showQRCode ? `
            <div class="text-center px-1">
              <div class="studio-qr-placeholder" style="width: 36px; height: 36px; margin: 0 auto; background: #eee;"></div>
              <small class="fs-9 text-muted d-block" style="font-size: 7pt;">UPI Pay</small>
            </div>
          ` : ''}

          <!-- Signatures -->
          <div class="d-flex gap-3 text-center">
            ${f.showStudentSign ? `
              <div>
                <div style="height: 18px;"></div>
                <span class="border-top border-dark px-1 d-block fs-9">Student Sign</span>
              </div>
            ` : ''}
            ${f.showAuthoritySign ? `
              <div>
                <div style="height: 18px;"></div>
                <span class="border-top border-dark px-1 d-block fs-9 fw-semibold text-dark">Authorized Sign</span>
              </div>
            ` : ''}
          </div>
        </div>
      </div>
    `;
  },

  renderQRCodes(inv1, inv2, settings) {
    if (!this.config.fields.showQRCode || typeof QRCode === 'undefined') return;

    const placeholders = document.querySelectorAll('.studio-qr-placeholder');
    placeholders.forEach(el => {
      el.innerHTML = '';
      try {
        const upiStr = `upi://pay?pa=${encodeURIComponent(settings.upiId || 'prime@upi')}&pn=${encodeURIComponent(settings.libraryName || 'Prime Library')}&am=${inv1.grandTotal || 1500}&cu=INR`;
        new QRCode(el, {
          text: upiStr,
          width: 36,
          height: 36,
          colorDark: '#000000',
          colorLight: '#ffffff',
          correctLevel: QRCode.CorrectLevel.M
        });
      } catch (e) {
        el.innerHTML = '<i class="bi bi-qr-code text-muted"></i>';
      }
    });
  },

  printInvoice() {
    let printSection = document.getElementById('print-section');
    if (!printSection) {
      printSection = document.createElement('div');
      printSection.id = 'print-section';
      document.body.appendChild(printSection);
    }

    const previewSheet = document.querySelector('.studio-paper-sheet');
    if (!previewSheet) {
      this.notify('No invoice sheet ready to print.', 'warning');
      return;
    }

    // Remove ID card style if lingering
    const idCardStyle = document.getElementById('idcard-print-single-page-style');
    if (idCardStyle) idCardStyle.remove();
    document.body.classList.remove('print-idcard-mode');

    // Add dual print mode classes
    document.body.classList.add('print-studio-dual-mode');
    printSection.className = 'print-studio-dual-sheet';
    printSection.innerHTML = previewSheet.outerHTML;

    window.print();

    // Cleanup after print
    setTimeout(() => {
      document.body.classList.remove('print-studio-dual-mode');
      if (printSection) {
        printSection.className = '';
        printSection.innerHTML = '';
      }
    }, 1500);
  },

  downloadPDF() {
    const previewSheet = document.querySelector('.studio-paper-sheet');
    if (!previewSheet) return;

    if (typeof html2pdf === 'undefined') {
      window.print();
      return;
    }

    const opt = {
      margin: 5,
      filename: `Prime_Invoice_${this.activeInvoice1?.invoiceNumber || 'Dual_A4'}.pdf`,
      image: { type: 'jpeg', quality: 0.98 },
      html2canvas: { scale: 2, useCORS: true },
      jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }
    };

    html2pdf().set(opt).from(previewSheet).save();
    this.notify('Invoice PDF downloading...', 'info');
  },

  exportTemplateJSON() {
    const exportData = {
      name: 'Prime Library Custom Invoice Template',
      exportedAt: new Date().toISOString(),
      config: this.config
    };

    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(exportData, null, 2));
    const dlAnchor = document.createElement('a');
    dlAnchor.setAttribute('href', dataStr);
    dlAnchor.setAttribute('download', `Prime_Invoice_Template_${Date.now()}.json`);
    document.body.appendChild(dlAnchor);
    dlAnchor.click();
    dlAnchor.remove();

    this.notify('Template exported to JSON file!', 'success');
  },

  handleImportTemplate(e) {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const parsed = JSON.parse(event.target.result);
        if (parsed.config) {
          this.config = Object.assign({}, DEFAULT_STUDIO_CONFIG, parsed.config);
          this.config.templateId = 'template-custom';
          this.saveConfig();
          this.render();
          this.notify('Custom template imported & applied successfully!', 'success');
        } else {
          this.notify('Invalid template JSON format.', 'error');
        }
      } catch (err) {
        this.notify('Error reading template file.', 'error');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  }
};

window.InvoiceStudioModule = InvoiceStudioModule;
