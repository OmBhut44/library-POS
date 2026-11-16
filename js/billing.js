/**
 * POS Billing & Invoicing Module for Pixeline Library
 * Handles POS Bill creation, dynamic line items, invoice calculation, preview modal, PDF export, print, WhatsApp share, and invoice history.
 */

let currentActiveInvoiceObj = null;
let invoicePreviewModalInstance = null;

const BillingModule = {

  init() {
    const modalEl = document.getElementById('invoicePreviewModal');
    if (modalEl) invoicePreviewModalInstance = new bootstrap.Modal(modalEl);

    this.populateMemberSelect();
    this.renderHistory();
    this.setupEventListeners();
    this.resetPOSForm();
  },

  setupEventListeners() {
    // Quick New Invoice Header Button
    const quickBillBtn = document.getElementById('btn-quick-gen-bill');
    if (quickBillBtn) {
      quickBillBtn.addEventListener('click', () => {
        const billingTabBtn = document.getElementById('tab-billing-btn');
        if (billingTabBtn) billingTabBtn.click();
        const newBillTab = document.getElementById('subtab-newbill-tab');
        if (newBillTab) newBillTab.click();
        this.resetPOSForm();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    }

    // Member dropdown selection change
    const memSelect = document.getElementById('pos-member-select');
    if (memSelect) {
      memSelect.addEventListener('change', () => this.handleMemberSelectChange());
    }

    // Add line item button
    const addLineBtn = document.getElementById('btn-add-line-item');
    if (addLineBtn) {
      addLineBtn.addEventListener('click', () => this.addLineItemRow());
    }

    // Preset items dropdown
    document.querySelectorAll('.pos-preset-item').forEach(item => {
      item.addEventListener('click', (e) => {
        e.preventDefault();
        const desc = item.getAttribute('data-desc');
        const amount = item.getAttribute('data-amount');
        this.addLineItemRow(desc, amount);
      });
    });

    // Form inputs recalculation
    const discountInput = document.getElementById('pos-discount');
    const paidInput = document.getElementById('pos-paid');

    if (discountInput) discountInput.addEventListener('input', () => this.recalculatePOS());
    if (paidInput) paidInput.addEventListener('input', () => this.recalculatePOS());

    // Submit POS Bill
    const posForm = document.getElementById('pos-bill-form');
    if (posForm) {
      posForm.addEventListener('submit', (e) => {
        e.preventDefault();
        this.handleGenerateInvoice();
      });
    }

    // Invoice Modal Action Buttons
    const printBtn = document.getElementById('btn-invoice-print');
    if (printBtn) {
      printBtn.addEventListener('click', () => this.printInvoice());
    }

    const pdfBtn = document.getElementById('btn-invoice-pdf');
    if (pdfBtn) {
      pdfBtn.addEventListener('click', () => this.downloadInvoicePDF());
    }

    const waBtn = document.getElementById('btn-invoice-whatsapp');
    if (waBtn) {
      waBtn.addEventListener('click', () => this.shareInvoiceWhatsApp());
    }

    // Modal Header Logo Toggle (Initially OFF / Hidden)
    const headerToggle = document.getElementById('modal-toggle-header-logo');
    if (headerToggle) {
      headerToggle.addEventListener('change', (e) => {
        const headerBand = document.getElementById('voucher-header-band-el');
        if (headerBand) {
          if (e.target.checked) {
            headerBand.classList.remove('d-none');
          } else {
            headerBand.classList.add('d-none');
          }
        }
      });
    }

    // History Search
    const historySearch = document.getElementById('bill-history-search');
    const historyDate = document.getElementById('bill-history-date-filter');
    if (historySearch) historySearch.addEventListener('input', () => this.renderHistory());
    if (historyDate) historyDate.addEventListener('change', () => this.renderHistory());
  },

  populateMemberSelect() {
    const select = document.getElementById('pos-member-select');
    if (!select) return;

    select.innerHTML = '<option value="">-- Choose Member or Guest --</option>';
    const members = DataManager.getMembers();

    members.forEach(m => {
      const opt = document.createElement('option');
      opt.value = m.id;
      opt.textContent = `${m.seatNo} - ${m.name} (${m.contact})`;
      select.appendChild(opt);
    });

    // Option for Guest / Walk-in
    const guestOpt = document.createElement('option');
    guestOpt.value = 'GUEST';
    guestOpt.textContent = 'Custom Walk-in / Guest Customer';
    select.appendChild(guestOpt);
  },

  openBillingForMember(memberId) {
    // Switch to Billing tab
    document.getElementById('tab-billing-btn').click();
    document.getElementById('subtab-newbill-tab').click();

    const select = document.getElementById('pos-member-select');
    if (select) {
      select.value = memberId;
      this.handleMemberSelectChange();
    }
  },

  handleMemberSelectChange() {
    const memberId = document.getElementById('pos-member-select').value;
    const seatInput = document.getElementById('pos-seat-input');
    const contactInput = document.getElementById('pos-contact-input');
    const previewName = document.getElementById('pos-preview-member-name');
    const previewSeat = document.getElementById('pos-preview-seat-no');

    if (!memberId) {
      seatInput.value = '';
      contactInput.value = '';
      previewName.textContent = 'Select Member';
      previewSeat.textContent = '-';
      return;
    }

    if (memberId === 'GUEST') {
      const name = prompt("Enter Guest Name:", "Guest Customer");
      const contact = prompt("Enter Contact Phone:", "9876543210");
      seatInput.readOnly = false;
      contactInput.readOnly = false;
      seatInput.value = 'Visitor';
      contactInput.value = contact || '9876543210';
      previewName.textContent = name || 'Guest Customer';
      previewSeat.textContent = 'Visitor';
      return;
    }

    const member = DataManager.getMemberById(memberId);
    if (member) {
      seatInput.readOnly = true;
      contactInput.readOnly = true;
      seatInput.value = member.seatNo;
      contactInput.value = member.contact;
      previewName.textContent = member.name;
      previewSeat.textContent = member.seatNo;

      // Auto add subscription fee line item if empty or dues exist
      const tbody = document.getElementById('pos-items-tbody');
      if (tbody.children.length === 0) {
        const defaultFee = member.feesLeft > 0 ? member.feesLeft : (member.fees || 1200);
        this.addLineItemRow(`Subscription Fee (${member.seatNo})`, defaultFee);
      }
    }
  },

  resetPOSForm() {
    const settings = DataManager.getSettings();
    document.getElementById('pos-bill-form').reset();
    document.getElementById('pos-date-input').value = formatDateISO(new Date());

    // Set Invoice Number badge preview
    const nextInvNo = settings.invoicePrefix + String(settings.nextInvoiceSeq).padStart(4, '0');
    document.getElementById('pos-inv-number-badge').textContent = nextInvNo;

    const tbody = document.getElementById('pos-items-tbody');
    tbody.innerHTML = '';

    const utrEl = document.getElementById('pos-utr-input');
    if (utrEl) utrEl.value = '';
    const verEl = document.getElementById('pos-verify-check');
    if (verEl) verEl.checked = true;

    // Add 1 default row
    this.addLineItemRow('Library Subscription Fee', 1200);
  },

  showInstantUPIQR() {
    const paid = parseFloat(document.getElementById('pos-paid')?.value) || parseFloat(document.getElementById('pos-grandtotal')?.value) || 0;
    const memberName = document.getElementById('pos-preview-member-name')?.textContent || 'Guest';
    const seatNo = document.getElementById('pos-preview-seat-no')?.textContent || '';
    const invNo = document.getElementById('pos-inv-number-badge')?.textContent || '';
    if (window.SmartLedgerModule) {
      SmartLedgerModule.openUPIPaymentModal({
        amount: paid,
        memberName: memberName,
        seatNo: seatNo,
        invoiceNo: invNo
      });
    }
  },

  addLineItemRow(desc = '', amount = 0) {
    const tbody = document.getElementById('pos-items-tbody');
    const tr = document.createElement('tr');

    tr.innerHTML = `
      <td>
        <input type="text" class="form-control form-control-sm item-desc" placeholder="Item description..." value="${desc}" required>
      </td>
      <td>
        <input type="number" class="form-control form-control-sm item-qty text-center" value="1" min="1" required>
      </td>
      <td>
        <input type="number" class="form-control form-control-sm item-amount text-end fw-bold" value="${amount}" min="0" required>
      </td>
      <td class="text-center">
        <button type="button" class="btn btn-sm btn-link text-danger p-0 border-0 btn-remove-item">
          <i class="bi bi-trash"></i>
        </button>
      </td>
    `;

    tbody.appendChild(tr);

    // Event listeners on row
    tr.querySelector('.item-qty').addEventListener('input', () => this.recalculatePOS());
    tr.querySelector('.item-amount').addEventListener('input', () => this.recalculatePOS());
    tr.querySelector('.btn-remove-item').addEventListener('click', () => {
      tr.remove();
      this.recalculatePOS();
    });

    this.recalculatePOS();
  },

  recalculatePOS() {
    const rows = document.querySelectorAll('#pos-items-tbody tr');
    let subtotal = 0;

    rows.forEach(r => {
      const qty = parseFloat(r.querySelector('.item-qty').value) || 0;
      const amt = parseFloat(r.querySelector('.item-amount').value) || 0;
      subtotal += (qty * amt);
    });

    const discount = parseFloat(document.getElementById('pos-discount').value) || 0;
    const grandTotal = Math.max(0, subtotal - discount);

    const paidInput = document.getElementById('pos-paid');
    // Default amount paid to grand total if pristine
    if (!paidInput.dataset.userEdited) {
      paidInput.value = grandTotal;
    }

    const paid = parseFloat(paidInput.value) || 0;
    const balance = Math.max(0, grandTotal - paid);

    document.getElementById('pos-subtotal').value = subtotal;
    document.getElementById('pos-grandtotal').value = grandTotal;
    document.getElementById('pos-balance').value = balance;

    // Side panel display
    document.getElementById('pos-preview-item-count').textContent = rows.length;
    document.getElementById('pos-preview-total-display').textContent = '₹' + grandTotal.toLocaleString('en-IN');
  },

  handleGenerateInvoice() {
    const memId = document.getElementById('pos-member-select').value;
    if (!memId) {
      showToast('Please select a member for this invoice!', 'warning');
      return;
    }

    let memberName = document.getElementById('pos-preview-member-name').textContent;
    let memberContact = document.getElementById('pos-contact-input').value;
    let seatNo = document.getElementById('pos-seat-input').value;

    const items = [];
    document.querySelectorAll('#pos-items-tbody tr').forEach(r => {
      const desc = r.querySelector('.item-desc').value.trim();
      const qty = parseFloat(r.querySelector('.item-qty').value) || 1;
      const amt = parseFloat(r.querySelector('.item-amount').value) || 0;
      if (desc) {
        items.push({ description: desc, qty, amount: amt * qty });
      }
    });

    if (items.length === 0) {
      showToast('Please add at least one line item to generate bill!', 'warning');
      return;
    }

    const subtotal = parseFloat(document.getElementById('pos-subtotal').value) || 0;
    const discount = parseFloat(document.getElementById('pos-discount').value) || 0;
    const grandTotal = parseFloat(document.getElementById('pos-grandtotal').value) || 0;
    const amountPaid = parseFloat(document.getElementById('pos-paid').value) || 0;
    const balanceDue = parseFloat(document.getElementById('pos-balance').value) || 0;
    const date = document.getElementById('pos-date-input').value;
    const paymentMode = document.getElementById('pos-payment-mode').value;
    const notes = document.getElementById('pos-notes').value;
    const bankUtr = (document.getElementById('pos-utr-input')?.value || '').trim();
    const isVerified = document.getElementById('pos-verify-check')?.checked ?? true;

    // Create Invoice object
    const invData = {
      memberId: memId,
      memberName,
      memberContact,
      seatNo,
      date,
      items,
      subtotal,
      discount,
      grandTotal,
      amountPaid,
      balanceDue,
      paymentMode,
      bankUtr,
      verificationStatus: isVerified ? 'verified' : 'pending_verification',
      notes
    };

    const savedInvoice = DataManager.createInvoice(invData);

    // Update Member paid status if tied to member
    if (memId !== 'GUEST') {
      const member = DataManager.getMemberById(memId);
      if (member) {
        member.feesPaid = (parseFloat(member.feesPaid) || 0) + amountPaid;
        member.feesLeft = Math.max(0, (parseFloat(member.fees) || 0) - member.feesPaid);
        member.paymentDate = date;
        member.paymentMode = paymentMode;
        DataManager.upsertMember(member);
      }
    }

    showToast(`Invoice ${savedInvoice.invoiceNo} generated successfully!`, 'success');

    // Show Preview Modal
    this.openInvoicePreview(savedInvoice);

    // Reset Form & Update Tables
    this.resetPOSForm();
    this.renderHistory();
    DashboardModule.init();
    MembersModule.renderTable();
    if (window.SmartLedgerModule) {
      SmartLedgerModule.updateReconciliationBadge();
      SmartLedgerModule.renderDuesTracker();
    }
  },

  openInvoicePreview(invoiceObj) {
    currentActiveInvoiceObj = invoiceObj;
    this.activeInvoice = invoiceObj;
    const settings = DataManager.getSettings();

    // Fill Header & Branding (Initially Hidden as per User Requirement)
    const headerToggle = document.getElementById('modal-toggle-header-logo');
    if (headerToggle) headerToggle.checked = false;

    const headerBand = document.getElementById('voucher-header-band-el');
    if (headerBand) headerBand.classList.add('d-none');

    const libName = settings.libraryName || 'ULTIMATE SOLUTIONS';
    const logoImg = document.getElementById('inv-logo-img');
    if (logoImg) {
      logoImg.src = settings.logoBase64 || 'assets/img/ultimate-solutions-logo.png';
    }

    const libFooter = document.getElementById('inv-lib-footer-name');
    if (libFooter) libFooter.textContent = libName;

    // Fill Invoice Meta
    const badgeEl = document.getElementById('inv-badge-number');
    if (badgeEl) badgeEl.textContent = invoiceObj.invoiceNo;

    const memNameEl = document.getElementById('inv-mem-name');
    if (memNameEl) memNameEl.textContent = invoiceObj.memberName;

    const contactEl = document.getElementById('inv-mem-contact');
    if (contactEl) contactEl.textContent = invoiceObj.memberContact || '-';

    const dateEl = document.getElementById('inv-date-val');
    if (dateEl) dateEl.textContent = this.formatDisplayDate(invoiceObj.date);

    const modeEl = document.getElementById('inv-mode-val');
    if (modeEl) modeEl.textContent = invoiceObj.paymentMode || 'Cash / Online';

    const stamp = document.getElementById('inv-status-stamp');
    if (stamp) {
      if (invoiceObj.balanceDue <= 0) {
        stamp.textContent = 'PAID';
        stamp.className = 'badge bg-success px-2 py-0 fs-9';
      } else if (invoiceObj.amountPaid > 0) {
        stamp.textContent = 'PARTIAL';
        stamp.className = 'badge bg-warning text-dark px-2 py-0 fs-9';
      } else {
        stamp.textContent = 'UNPAID';
        stamp.className = 'badge bg-danger px-2 py-0 fs-9';
      }
    }

    // Determine Period Dates (from invoice or linked member)
    const member = DataManager.getMemberById(invoiceObj.memberId) || DataManager.getMemberBySeat(invoiceObj.seatNo);
    const periodFrom = invoiceObj.periodFrom || (member ? member.joiningDate : invoiceObj.date);
    const periodTo = invoiceObj.periodTo || (member ? member.endingDate : invoiceObj.date);

    // Fill Table Rows: Only show actual items in clean English (Fees, Security Deposit, Refund Deposit)
    const tbody = document.getElementById('inv-items-tbody');
    if (tbody) {
      tbody.innerHTML = '';

      let items = (invoiceObj.items && invoiceObj.items.length > 0)
        ? [...invoiceObj.items]
        : [{ description: 'Fees', amount: invoiceObj.grandTotal }];

      // Clean item descriptions of any legacy Gujarati or static numbers
      items = items.map(it => {
        let cleanDesc = (it.description || '').trim();
        cleanDesc = cleanDesc.replace(/^[૧૨૩123][\.,\s]+/, '');
        if (cleanDesc.includes('સ્ટુડન્ટ ફી') || cleanDesc.toLowerCase().includes('student fee') || cleanDesc.toLowerCase() === 'fees') {
          cleanDesc = 'Fees';
        } else if (cleanDesc.includes('ડીપોઝીટ પરત') || cleanDesc.toLowerCase().includes('deposit refund') || cleanDesc.toLowerCase().includes('refund deposit')) {
          cleanDesc = 'Refund Deposit';
        } else if (cleanDesc.includes('ડીપોઝીટ') || cleanDesc.toLowerCase().includes('security deposit')) {
          cleanDesc = 'Security Deposit';
        }
        return { ...it, description: cleanDesc };
      });

      const rowCount = items.length;

      items.forEach((item, index) => {
        const tr = document.createElement('tr');
        const amtVal = (typeof item.amount === 'number') ? item.amount : parseFloat(item.amount) || 0;
        const amtText = amtVal > 0 ? amtVal.toLocaleString('en-IN') + ' /-' : (amtVal === 0 ? '0 /-' : '-');

        if (index === 0) {
          tr.innerHTML = `
            <td class="text-center fw-bolder align-middle text-primary" rowspan="${rowCount}" style="font-size: 1.15rem; background-color: #ffffff;">
              ${invoiceObj.seatNo}
            </td>
            <td class="fw-semibold">${item.description}</td>
            <td class="text-center align-middle" rowspan="${rowCount}" style="line-height: 1.4; background-color: #ffffff;">
              <strong class="d-block">${this.formatDisplayDate(periodFrom)}</strong>
              <small class="text-muted d-block my-1">to</small>
              <strong class="d-block">${this.formatDisplayDate(periodTo)}</strong>
            </td>
            <td class="text-end fw-bold">${amtText}</td>
          `;
        } else {
          tr.innerHTML = `
            <td class="fw-semibold">${item.description}</td>
            <td class="text-end fw-bold">${amtText}</td>
          `;
        }

        tbody.appendChild(tr);
      });
    }

    // Fill In Words (In Words :)
    const wordsEl = document.getElementById('inv-amount-in-words');
    if (wordsEl) {
      wordsEl.textContent = this.convertNumberToWords(invoiceObj.grandTotal);
    }

    // Fill Totals
    const grandTotalEl = document.getElementById('inv-grandtotal-val');
    if (grandTotalEl) {
      grandTotalEl.textContent = '₹ ' + (invoiceObj.grandTotal || 0).toLocaleString('en-IN') + ' /-';
    }

    const subtotalEl = document.getElementById('inv-subtotal-val');
    if (subtotalEl) {
      subtotalEl.textContent = '₹' + (invoiceObj.subtotal || invoiceObj.grandTotal || 0).toLocaleString('en-IN');
    }

    const paidEl = document.getElementById('inv-paid-val');
    if (paidEl) {
      paidEl.textContent = '₹' + (invoiceObj.amountPaid || 0).toLocaleString('en-IN');
    }

    const balanceEl = document.getElementById('inv-balance-val');
    if (balanceEl) {
      balanceEl.textContent = '₹' + (invoiceObj.balanceDue || 0).toLocaleString('en-IN');
    }

    invoicePreviewModalInstance.show();
  },

  formatDisplayDate(isoDateStr) {
    if (!isoDateStr) return '-';
    const parts = isoDateStr.split('-');
    if (parts.length === 3) {
      return `${parts[2]}/${parts[1]}/${parts[0]}`;
    }
    return isoDateStr;
  },

  convertNumberToWords(amount) {
    const num = Math.round(parseFloat(amount) || 0);
    if (num === 0) return 'Zero Rupees Only';

    const a = ['', 'One ', 'Two ', 'Three ', 'Four ', 'Five ', 'Six ', 'Seven ', 'Eight ', 'Nine ', 'Ten ', 'Eleven ', 'Twelve ', 'Thirteen ', 'Fourteen ', 'Fifteen ', 'Sixteen ', 'Seventeen ', 'Eighteen ', 'Nineteen '];
    const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

    function inWords(n) {
      if (n < 20) return a[n];
      if (n < 100) return b[Math.floor(n / 10)] + (n % 10 !== 0 ? ' ' + a[n % 10] : ' ');
      if (n < 1000) return inWords(Math.floor(n / 100)) + 'Hundred ' + (n % 100 !== 0 ? 'and ' + inWords(n % 100) : '');
      if (n < 100000) return inWords(Math.floor(n / 1000)) + 'Thousand ' + (n % 1000 !== 0 ? inWords(n % 1000) : '');
      if (n < 10000000) return inWords(Math.floor(n / 100000)) + 'Lakh ' + (n % 100000 !== 0 ? inWords(n % 100000) : '');
      return inWords(Math.floor(n / 10000000)) + 'Crore ' + (n % 10000000 !== 0 ? inWords(n % 10000000) : '');
    }

    return inWords(num).trim() + ' Rupees Only';
  },

  printInvoice() {
    // Clear any ID Card single-page style override
    const idCardStyle = document.getElementById('idcard-print-single-page-style');
    if (idCardStyle && idCardStyle.parentNode) idCardStyle.parentNode.removeChild(idCardStyle);
    document.body.classList.remove('print-idcard-mode');

    const printableArea = document.getElementById('invoice-printable-area');
    if (!printableArea) return;

    let printSection = document.getElementById('print-section');
    if (!printSection) {
      printSection = document.createElement('div');
      printSection.id = 'print-section';
      document.body.appendChild(printSection);
    }

    printSection.innerHTML = printableArea.outerHTML;
    window.print();

    setTimeout(() => {
      printSection.innerHTML = '';
    }, 1000);
  },

  downloadInvoicePDF() {
    if (!currentActiveInvoiceObj) return;

    const element = document.getElementById('invoice-printable-area');
    if (!element) return;

    const tempContainer = document.createElement('div');
    tempContainer.style.position = 'absolute';
    tempContainer.style.left = '-9999px';
    tempContainer.style.top = '0';
    tempContainer.style.width = '780px';
    tempContainer.style.backgroundColor = '#ffffff';
    tempContainer.style.color = '#000000';

    const clone = element.cloneNode(true);
    clone.style.border = '2px solid #000000';
    clone.style.boxShadow = 'none';
    clone.style.padding = '16px 20px';
    clone.style.backgroundColor = '#ffffff';
    clone.style.color = '#000000';

    tempContainer.appendChild(clone);
    document.body.appendChild(tempContainer);

    // Exact A5 Landscape (210mm x 148mm) Voucher Slip Dimensions
    const opt = {
      margin: [4, 4, 4, 4],
      filename: `Receipt_${currentActiveInvoiceObj.invoiceNo}_${currentActiveInvoiceObj.seatNo}.pdf`,
      image: { type: 'jpeg', quality: 0.98 },
      html2canvas: {
        scale: 2,
        useCORS: true,
        backgroundColor: '#ffffff',
        logging: false
      },
      jsPDF: { unit: 'mm', format: [210, 148], orientation: 'landscape' },
      pagebreak: { mode: 'avoid-all' }
    };

    showToast('Generating Receipt Slip PDF...', 'info');

    html2pdf().set(opt).from(clone).save().then(() => {
      if (document.body.contains(tempContainer)) {
        document.body.removeChild(tempContainer);
      }
      showToast('Receipt Slip PDF downloaded successfully!', 'success');
    }).catch(err => {
      if (document.body.contains(tempContainer)) {
        document.body.removeChild(tempContainer);
      }
      console.error('PDF generation error:', err);
      showToast('Error generating PDF.', 'danger');
    });
  },

  shareInvoiceWhatsApp() {
    if (!currentActiveInvoiceObj) return;

    const settings = DataManager.getSettings();
    const inv = currentActiveInvoiceObj;

    const msg = `*TAX INVOICE / RECEIPT*
${settings.libraryName}
------------------------------
Invoice No: *${inv.invoiceNo}*
Date: ${inv.date}
Customer: ${inv.memberName}
Seat No: *${inv.seatNo}*
Total Amount: ₹${inv.grandTotal}
Amount Paid: ₹${inv.amountPaid}
Balance Due: ₹${inv.balanceDue}
Status: ${inv.balanceDue <= 0 ? 'PAID' : 'DUE PENDING'}
------------------------------
Thank you for studying with us!`;

    const cleanPhone = inv.memberContact.replace(/\D/g, '');
    const fullPhone = cleanPhone.length === 10 ? '91' + cleanPhone : cleanPhone;
    const waUrl = `https://wa.me/${fullPhone}?text=${encodeURIComponent(msg)}`;

    // Try Web Share API first if file available, else open WhatsApp URL
    if (navigator.share) {
      navigator.share({
        title: `Invoice ${inv.invoiceNo}`,
        text: msg
      }).catch(() => {
        window.open(waUrl, '_blank');
      });
    } else {
      window.open(waUrl, '_blank');
    }
  },

  renderHistory() {
    const tbody = document.getElementById('bill-history-tbody');
    if (!tbody) return;

    tbody.innerHTML = '';
    let invoices = DataManager.getInvoices();

    const searchVal = (document.getElementById('bill-history-search')?.value || '').toLowerCase();
    const dateVal = document.getElementById('bill-history-date-filter')?.value || '';

    invoices = invoices.filter(inv => {
      const matchSearch = !searchVal ||
        inv.invoiceNo.toLowerCase().includes(searchVal) ||
        inv.memberName.toLowerCase().includes(searchVal) ||
        inv.seatNo.toLowerCase().includes(searchVal);

      const matchDate = !dateVal || inv.date === dateVal;
      return matchSearch && matchDate;
    });

    document.getElementById('bill-history-count').textContent = `${invoices.length} Invoices`;

    if (invoices.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="10" class="text-center py-4 text-muted fs-7">
            <i class="bi bi-receipt fs-2 d-block mb-1 text-secondary"></i>
            No billing history records found.
          </td>
        </tr>
      `;
      return;
    }

    invoices.forEach(inv => {
      const isVerified = inv.verificationStatus !== 'pending_verification';
      const statusBadge = isVerified
        ? '<span class="badge bg-success-subtle text-success border border-success-subtle"><i class="bi bi-check-circle me-1"></i>Verified</span>'
        : '<span class="badge bg-warning text-dark"><i class="bi bi-clock-history me-1"></i>Tentative</span>';

      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td class="ps-3 fw-bold text-primary">${inv.invoiceNo}</td>
        <td class="fs-8 text-muted">${inv.date}</td>
        <td class="fw-semibold">${inv.memberName}</td>
        <td><span class="badge bg-secondary">${inv.seatNo}</span></td>
        <td class="fw-bold">₹${inv.grandTotal}</td>
        <td class="text-success fw-bold">₹${inv.amountPaid}</td>
        <td class="${inv.balanceDue > 0 ? 'text-danger fw-bold' : 'text-muted'}">₹${inv.balanceDue}</td>
        <td class="fs-8 text-muted">${inv.paymentMode}</td>
        <td>${statusBadge}</td>
        <td class="text-end pe-3">
          <div class="btn-group btn-group-sm">
            <button class="btn btn-outline-primary btn-inv-view" data-id="${inv.id}" title="View Receipt">
              <i class="bi bi-eye-fill"></i>
            </button>
            <button class="btn btn-outline-success btn-inv-qr" data-id="${inv.id}" title="Show UPI QR Code">
              <i class="bi bi-qr-code"></i>
            </button>
            ${inv.memberId && inv.memberId !== 'GUEST' ? `
              <button class="btn btn-outline-info btn-inv-ledger" data-memid="${inv.memberId}" title="View Member Ledger">
                <i class="bi bi-file-earmark-spreadsheet"></i>
              </button>
            ` : ''}
            <button class="btn btn-outline-danger btn-inv-delete" data-id="${inv.id}" title="Delete Record">
              <i class="bi bi-trash"></i>
            </button>
          </div>
        </td>
      `;
      tbody.appendChild(tr);
    });

    tbody.querySelectorAll('.btn-inv-view').forEach(btn => {
      btn.addEventListener('click', () => {
        const invId = btn.getAttribute('data-id');
        const inv = DataManager.getInvoices().find(i => i.id === invId);
        if (inv) this.openInvoicePreview(inv);
      });
    });

    tbody.querySelectorAll('.btn-inv-qr').forEach(btn => {
      btn.addEventListener('click', () => {
        const invId = btn.getAttribute('data-id');
        const inv = DataManager.getInvoices().find(i => i.id === invId);
        if (inv && window.SmartLedgerModule) {
          SmartLedgerModule.openUPIPaymentModal({
            amount: inv.balanceDue > 0 ? inv.balanceDue : inv.grandTotal,
            invoiceNo: inv.invoiceNo,
            memberName: inv.memberName,
            seatNo: inv.seatNo
          });
        }
      });
    });

    tbody.querySelectorAll('.btn-inv-ledger').forEach(btn => {
      btn.addEventListener('click', () => {
        const memId = btn.getAttribute('data-memid');
        if (memId && memId !== 'GUEST' && window.SmartLedgerModule) {
          SmartLedgerModule.openMemberLedger(memId);
        }
      });
    });

    tbody.querySelectorAll('.btn-inv-delete').forEach(btn => {
      btn.addEventListener('click', () => {
        const invId = btn.getAttribute('data-id');
        showConfirmModal('Delete Invoice?', 'Are you sure you want to delete this invoice record?', 'Delete', () => {
          DataManager.deleteInvoice(invId);
          showToast('Invoice deleted', 'info');
          this.renderHistory();
          if (window.SmartLedgerModule) {
            SmartLedgerModule.updateReconciliationBadge();
            SmartLedgerModule.renderDuesTracker();
          }
        });
      });
    });
  }
};
