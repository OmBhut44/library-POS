/**
 * Reports, Analytics, Export & Import Module for Pixeline Library
 * Handles revenue analytics, SheetJS/XLSX export to Excel/CSV, and bulk import with preview & validation.
 */

let parsedImportRows = [];

const ReportsModule = {

  init() {
    this.renderSummary();
    this.renderProfitLossReport();
    this.setupEventListeners();
  },

  setupEventListeners() {
    // Export Buttons
    const expMemXlsx = document.getElementById('btn-export-members-excel');
    const expInvXlsx = document.getElementById('btn-export-invoices-excel');
    const expMemCsv = document.getElementById('btn-export-members-csv');
    const expExpXlsx = document.getElementById('btn-export-expenses-excel');

    if (expMemXlsx) expMemXlsx.addEventListener('click', () => this.exportMembersExcel());
    if (expInvXlsx) expInvXlsx.addEventListener('click', () => this.exportInvoicesExcel());
    if (expMemCsv) expMemCsv.addEventListener('click', () => this.exportMembersCSV());
    if (expExpXlsx) expExpXlsx.addEventListener('click', () => this.exportExpensesExcel());

    // Import File Handling
    const importInput = document.getElementById('import-file-input');
    if (importInput) {
      importInput.addEventListener('change', (e) => this.handleImportFileSelect(e));
    }

    // Drag & Drop on Dropzone
    const dropzone = document.getElementById('import-dropzone');
    if (dropzone) {
      dropzone.addEventListener('dragover', (e) => {
        e.preventDefault();
        dropzone.classList.add('border-primary');
      });
      dropzone.addEventListener('dragleave', () => dropzone.classList.remove('border-primary'));
      dropzone.addEventListener('drop', (e) => {
        e.preventDefault();
        dropzone.classList.remove('border-primary');
        if (e.dataTransfer.files && e.dataTransfer.files[0]) {
          this.parseImportFile(e.dataTransfer.files[0]);
        }
      });
    }

    // Import Preview Action buttons
    const confirmBtn = document.getElementById('btn-confirm-import');
    const cancelBtn = document.getElementById('btn-cancel-import');

    if (confirmBtn) confirmBtn.addEventListener('click', () => this.executeBulkImport());
    if (cancelBtn) cancelBtn.addEventListener('click', () => this.hideImportPreview());
  },

  renderSummary() {
    const members = DataManager.getMembers();
    const invoices = DataManager.getInvoices();

    const totalRev = invoices.reduce((sum, inv) => sum + (parseFloat(inv.amountPaid) || 0), 0);
    const totalDues = members.reduce((sum, m) => sum + (parseFloat(m.feesLeft) || 0), 0);

    document.getElementById('report-total-revenue').textContent = '₹' + totalRev.toLocaleString('en-IN');
    document.getElementById('report-total-dues').textContent = '₹' + totalDues.toLocaleString('en-IN');
    document.getElementById('report-total-members').textContent = members.length;

    this.renderProfitLossReport();
  },

  renderProfitLossReport() {
    const invoices = DataManager.getInvoices();
    const expenses = DataManager.getExpenses();

    // Total income: fee payments recorded
    const totalIncome = invoices.reduce((sum, inv) => sum + (parseFloat(inv.amountPaid) || 0), 0);
    // Total operational library expenses
    const totalExpenses = expenses.reduce((sum, exp) => sum + (parseFloat(exp.amount) || 0), 0);

    const netProfit = totalIncome - totalExpenses;
    const margin = totalIncome > 0 ? Math.round((netProfit / totalIncome) * 100) : 0;

    const incomeEl = document.getElementById('pnl-total-income');
    if (incomeEl) incomeEl.textContent = '₹' + totalIncome.toLocaleString('en-IN');

    const expEl = document.getElementById('pnl-total-expenses');
    if (expEl) expEl.textContent = '₹' + totalExpenses.toLocaleString('en-IN');

    const netEl = document.getElementById('pnl-net-profit');
    if (netEl) {
      if (netProfit >= 0) {
        netEl.textContent = '+ ₹' + netProfit.toLocaleString('en-IN');
        netEl.className = 'fw-bolder mb-1 text-success';
      } else {
        netEl.textContent = '- ₹' + Math.abs(netProfit).toLocaleString('en-IN');
        netEl.className = 'fw-bolder mb-1 text-danger';
      }
    }

    const noteEl = document.getElementById('pnl-summary-note');
    if (noteEl) {
      noteEl.textContent = netProfit >= 0 ? 'Operating at a healthy profit' : 'Expenses currently exceed revenues';
    }

    const statusBadge = document.getElementById('report-pnl-status');
    if (statusBadge) {
      if (netProfit >= 0) {
        statusBadge.textContent = `Profit Margin: ${margin}%`;
        statusBadge.className = 'badge bg-success-subtle text-success border border-success-subtle fw-bold px-3 py-1.5 fs-8';
      } else {
        statusBadge.textContent = `Operating Loss: ${margin}%`;
        statusBadge.className = 'badge bg-danger-subtle text-danger border border-danger-subtle fw-bold px-3 py-1.5 fs-8';
      }
    }

    // Ratio Bar
    const grandSum = totalIncome + totalExpenses;
    const incPercent = grandSum > 0 ? Math.round((totalIncome / grandSum) * 100) : 50;
    const expPercent = grandSum > 0 ? (100 - incPercent) : 50;

    const barInc = document.getElementById('pnl-progress-income');
    const barExp = document.getElementById('pnl-progress-expenses');
    if (barInc) barInc.style.width = `${incPercent}%`;
    if (barExp) barExp.style.width = `${expPercent}%`;
  },

  exportExpensesExcel() {
    const expenses = DataManager.getExpenses();
    if (expenses.length === 0) {
      showToast('No expense records available to export!', 'warning');
      return;
    }

    const exportData = expenses.map(e => ({
      'Date': e.date,
      'Category': e.category,
      'Expense Title': e.title,
      'Amount (₹)': parseFloat(e.amount) || 0,
      'Payment Mode': e.paymentMode || 'Cash',
      'Notes / Vendor': e.notes || ''
    }));

    const worksheet = XLSX.utils.json_to_sheet(exportData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Library Expenses');

    const todayStr = formatDateISO(new Date());
    XLSX.writeFile(workbook, `Prime_Expenses_${todayStr}.xlsx`);
    showToast('Expenses exported to Excel successfully!', 'success');
  },

  exportMembersExcel() {
    const members = DataManager.getMembers();
    if (members.length === 0) {
      showToast('No member data available to export!', 'warning');
      return;
    }

    const exportData = members.map(m => {
      const info = getMemberStatusInfo(m.endingDate);
      return {
        'Seat No': m.seatNo,
        'Member Name': m.name,
        'Contact Number': m.contact,
        'Joining Date': m.joiningDate,
        'Ending Date': m.endingDate,
        'Subscription Days': m.subscriptionDays,
        'Total Fees (₹)': m.fees,
        'Fees Paid (₹)': m.feesPaid,
        'Fees Left (₹)': m.feesLeft,
        'Payment Date': m.paymentDate || '',
        'Payment Mode': m.paymentMode || '',
        'Status': info.status.toUpperCase(),
        'Days Remaining': info.daysLeft,
        'Other Info / Notes': m.otherInfo || ''
      };
    });

    const worksheet = XLSX.utils.json_to_sheet(exportData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Members Registry');

    const todayStr = formatDateISO(new Date());
    XLSX.writeFile(workbook, `Pixeline_Members_${todayStr}.xlsx`);
    showToast('Members exported to Excel file successfully!', 'success');
  },

  exportInvoicesExcel() {
    const invoices = DataManager.getInvoices();
    if (invoices.length === 0) {
      showToast('No invoice records to export!', 'warning');
      return;
    }

    const exportData = invoices.map(inv => ({
      'Invoice No': inv.invoiceNo,
      'Date': inv.date,
      'Customer Name': inv.memberName,
      'Contact': inv.memberContact,
      'Seat No': inv.seatNo,
      'Subtotal (₹)': inv.subtotal,
      'Discount (₹)': inv.discount,
      'Grand Total (₹)': inv.grandTotal,
      'Amount Paid (₹)': inv.amountPaid,
      'Balance Due (₹)': inv.balanceDue,
      'Payment Mode': inv.paymentMode,
      'Notes': inv.notes || ''
    }));

    const worksheet = XLSX.utils.json_to_sheet(exportData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Invoice History');

    const todayStr = formatDateISO(new Date());
    XLSX.writeFile(workbook, `Pixeline_Invoices_${todayStr}.xlsx`);
    showToast('Invoice history exported to Excel successfully!', 'success');
  },

  exportMembersCSV() {
    const members = DataManager.getMembers();
    if (members.length === 0) {
      showToast('No member data available to export!', 'warning');
      return;
    }

    const exportData = members.map(m => ({
      'Seat No': m.seatNo,
      'Name': m.name,
      'Contact': m.contact,
      'Joining Date': m.joiningDate,
      'Ending Date': m.endingDate,
      'Days': m.subscriptionDays,
      'Fees': m.fees,
      'Fees Paid': m.feesPaid,
      'Fees Left': m.feesLeft,
      'Payment Date': m.paymentDate || '',
      'Other Info': m.otherInfo || ''
    }));

    const csvContent = Papa.unparse(exportData);
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `Pixeline_Members_${formatDateISO(new Date())}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    showToast('Members CSV exported successfully!', 'success');
  },

  handleImportFileSelect(e) {
    const file = e.target.files[0];
    if (file) {
      this.parseImportFile(file);
    }
  },

  parseImportFile(file) {
    showToast(`Reading ${file.name}...`, 'info');
    const reader = new FileReader();

    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target.result);
        const workbook = XLSX.read(data, { type: 'array' });

        const firstSheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[firstSheetName];

        // Convert to JSON objects
        const rawJson = XLSX.utils.sheet_to_json(worksheet, { defval: '' });
        this.processRawImportData(rawJson);
      } catch (err) {
        console.error(err);
        showToast('Error parsing file. Please check file format.', 'danger');
      }
    };

    reader.readAsArrayBuffer(file);
  },

  processRawImportData(rawRows) {
    if (!rawRows || rawRows.length === 0) {
      showToast('Uploaded file is empty!', 'warning');
      return;
    }

    parsedImportRows = [];
    const existingMembers = DataManager.getMembers();
    const todayStr = formatDateISO(new Date());

    rawRows.forEach((row, idx) => {
      // Flexible Header Mapping
      const seatNo = String(row['Seat No'] || row['Seat'] || row['seatNo'] || row['Seat Number'] || '').trim().toUpperCase();
      const name = String(row['Name'] || row['Member Name'] || row['name'] || '').trim();
      const contact = String(row['Contact'] || row['Contact Number'] || row['Phone'] || '').trim();
      const joiningDate = row['Joining Date'] || row['Joining'] || todayStr;
      const endingDate = row['Ending Date'] || row['Ending'] || addDaysToDate(joiningDate, 30);
      const subscriptionDays = parseInt(row['Subscription Days'] || row['Days'] || 30, 10);
      const fees = parseFloat(row['Fees'] || row['Total Fees'] || 1200);
      const feesPaid = parseFloat(row['Fees Paid'] || row['Paid'] || fees);
      const feesLeft = Math.max(0, fees - feesPaid);
      const paymentDate = row['Payment Date'] || joiningDate;
      const otherInfo = String(row['Other Info'] || row['Notes'] || '').trim();

      // Validation logic
      let isValid = true;
      const warnings = [];

      if (!seatNo) {
        isValid = false;
        warnings.push('Missing Seat No');
      }

      if (!name) {
        isValid = false;
        warnings.push('Missing Name');
      }

      if (existingMembers.some(m => m.seatNo === seatNo)) {
        warnings.push('Seat already occupied in system (Will overwrite)');
      }

      parsedImportRows.push({
        seatNo,
        name,
        contact,
        joiningDate: formatDateISO(joiningDate),
        endingDate: formatDateISO(endingDate),
        subscriptionDays,
        fees,
        feesPaid,
        feesLeft,
        paymentDate: formatDateISO(paymentDate),
        otherInfo,
        isValid,
        warnings
      });
    });

    this.renderImportPreview();
  },

  renderImportPreview() {
    const card = document.getElementById('import-preview-card');
    const tbody = document.getElementById('import-preview-tbody');
    if (!card || !tbody) return;

    tbody.innerHTML = '';
    card.classList.remove('d-none');

    document.getElementById('import-preview-count').textContent = `${parsedImportRows.length} total rows parsed from file`;

    parsedImportRows.forEach((r, idx) => {
      const tr = document.createElement('tr');
      tr.className = r.isValid ? 'table-success-subtle' : 'table-danger-subtle';

      let validationBadge = '<span class="badge bg-success">Valid</span>';
      if (!r.isValid) {
        validationBadge = `<span class="badge bg-danger">${r.warnings.join(', ')}</span>`;
      } else if (r.warnings.length > 0) {
        validationBadge = `<span class="badge bg-warning text-dark">${r.warnings.join(', ')}</span>`;
      }

      tr.innerHTML = `
        <td>${idx + 1}</td>
        <td class="fw-bold">${r.seatNo || '-'}</td>
        <td class="fw-semibold">${r.name || '-'}</td>
        <td>${r.contact || '-'}</td>
        <td>${r.joiningDate}</td>
        <td>${r.endingDate}</td>
        <td>${r.subscriptionDays}d</td>
        <td>₹${r.fees}</td>
        <td class="text-success">₹${r.feesPaid}</td>
        <td class="text-muted" style="max-width: 120px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${r.otherInfo || '-'}</td>
        <td>${validationBadge}</td>
      `;
      tbody.appendChild(tr);
    });

    // Scroll to preview table
    card.scrollIntoView({ behavior: 'smooth' });
  },

  hideImportPreview() {
    const card = document.getElementById('import-preview-card');
    if (card) card.classList.add('d-none');
    parsedImportRows = [];
  },

  executeBulkImport() {
    const validRows = parsedImportRows.filter(r => r.isValid);
    if (validRows.length === 0) {
      showToast('No valid rows available to import!', 'warning');
      return;
    }

    let importedCount = 0;
    validRows.forEach(r => {
      DataManager.upsertMember({
        seatNo: r.seatNo,
        name: r.name,
        contact: r.contact,
        joiningDate: r.joiningDate,
        endingDate: r.endingDate,
        subscriptionDays: r.subscriptionDays,
        fees: r.fees,
        feesPaid: r.feesPaid,
        feesLeft: r.feesLeft,
        paymentDate: r.paymentDate,
        paymentMode: 'UPI / QR',
        otherInfo: r.otherInfo
      });
      importedCount++;
    });

    showToast(`Bulk Import successful! ${importedCount} members added/updated.`, 'success');

    this.hideImportPreview();
    this.renderSummary();
    DashboardModule.init();
    MembersModule.renderTable();
    SeatsModule.renderGrid();
  }
};
