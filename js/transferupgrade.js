/**
 * Member Seat Transfer, Shift Change & Plan Upgrade Module
 * Ultimate Solutions POS
 * 
 * Features:
 * 1. Move members to another seat across Boys / Girls sections
 * 2. Change shifts (Morning, Evening, Night, Full Day) with multi-shift collision checks
 * 3. Upgrade plans & subscription durations (30d, 60d, 90d, 180d, 365d)
 * 4. Transparent Pro-rata Fee Difference Calculator (Old Unused Credit vs New Plan Fee)
 * 5. Generates official Transfer & Upgrade Voucher Invoice and Clearance Slip
 */

const TransferUpgradeModule = {
  activeMember: null,
  transferModalInstance: null,
  currentCalculatedData: {},

  init() {
    this.setupModal();
    this.setupEventListeners();
  },

  setupModal() {
    const modalEl = document.getElementById('transferUpgradeModal');
    if (modalEl && typeof bootstrap !== 'undefined') {
      this.transferModalInstance = new bootstrap.Modal(modalEl);
    }
  },

  setupEventListeners() {
    // Dynamic recalculation on form changes
    const inputsToWatch = [
      'tu-target-shift',
      'tu-duration-option',
      'tu-new-fee-input',
      'tu-admin-fee-input',
      'tu-target-seat-select'
    ];

    inputsToWatch.forEach(id => {
      const el = document.getElementById(id);
      if (el) {
        el.addEventListener('change', () => this.recalculateDifference());
        el.addEventListener('input', () => this.recalculateDifference());
      }
    });

    const formEl = document.getElementById('transfer-upgrade-form');
    if (formEl) {
      formEl.addEventListener('submit', (e) => {
        e.preventDefault();
        this.handleExecuteTransfer();
      });
    }
  },

  /**
   * Open the Transfer & Upgrade Modal for a specific member
   */
  openModal(memberId) {
    const member = DataManager.getMemberById(memberId);
    if (!member) {
      showToast('Member not found!', 'danger');
      return;
    }

    this.activeMember = member;

    // 1. Populate Member Current Info
    document.getElementById('tu-member-id').value = member.id;
    document.getElementById('tu-member-name').textContent = member.name;
    document.getElementById('tu-member-phone').textContent = member.contact || '-';
    document.getElementById('tu-current-seat-badge').textContent = member.seatNo;
    document.getElementById('tu-current-shift-badge').textContent = member.shift || 'Full Day';
    document.getElementById('tu-current-cycle-display').textContent = `${BillingModule.formatDisplayDate(member.joiningDate)} to ${BillingModule.formatDisplayDate(member.endingDate)}`;
    
    // Calculate Remaining Days & Pro-rata Credit
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const end = new Date(member.endingDate || today);
    end.setHours(0, 0, 0, 0);

    const remainingDays = Math.max(0, Math.ceil((end - today) / (1000 * 60 * 60 * 24)));
    const totalDays = parseInt(member.subscriptionDays, 10) || 30;
    const baseFee = parseFloat(member.fees) || 1200;
    const dailyRate = totalDays > 0 ? (baseFee / totalDays) : 0;
    const unusedCredit = Math.round(remainingDays * dailyRate);

    document.getElementById('tu-remaining-days-badge').textContent = `${remainingDays} Days Left`;
    document.getElementById('tu-unused-credit-badge').textContent = `₹${unusedCredit.toLocaleString('en-IN')}`;
    document.getElementById('tu-current-fee-display').textContent = `₹${baseFee.toLocaleString('en-IN')}`;

    this.currentCalculatedData.remainingDays = remainingDays;
    this.currentCalculatedData.unusedCredit = unusedCredit;
    this.currentCalculatedData.dailyRate = dailyRate;

    // 2. Populate Target Seats Dropdown
    this.populateTargetSeatSelect(member.seatNo);

    // 3. Set Default Target Shift (same or user choice)
    const targetShiftEl = document.getElementById('tu-target-shift');
    if (targetShiftEl) {
      targetShiftEl.value = member.shift || 'Full Day (24 Hours)';
    }

    // 4. Default Duration Option & Rates
    const durOptEl = document.getElementById('tu-duration-option');
    if (durOptEl) durOptEl.value = 'keep_remaining';

    const newFeeInput = document.getElementById('tu-new-fee-input');
    if (newFeeInput) newFeeInput.value = baseFee;

    const adminFeeInput = document.getElementById('tu-admin-fee-input');
    if (adminFeeInput) adminFeeInput.value = '0';

    const utrInput = document.getElementById('tu-utr-input');
    if (utrInput) utrInput.value = '';

    const verifyCheck = document.getElementById('tu-verify-check');
    if (verifyCheck) verifyCheck.checked = true;

    this.recalculateDifference();

    if (this.transferModalInstance) {
      this.transferModalInstance.show();
    }
  },

  populateTargetSeatSelect(currentSeatNo) {
    const select = document.getElementById('tu-target-seat-select');
    if (!select) return;

    select.innerHTML = '';
    const allMembers = DataManager.getMembers().filter(m => m.status !== 'vacated');
    const occupiedSeatsMap = {};
    allMembers.forEach(m => {
      if (!occupiedSeatsMap[m.seatNo]) occupiedSeatsMap[m.seatNo] = [];
      occupiedSeatsMap[m.seatNo].push(m);
    });

    // Group seats by Section
    const girlsOptGroup = document.createElement('optgroup');
    girlsOptGroup.label = '👧 Girls Section (Zone A, B, Rotation)';

    const boysOptGroup = document.createElement('optgroup');
    boysOptGroup.label = '👦 Boys Section (Zone A, B, C, D, Rotation)';

    ZONE_CONFIG.forEach(zone => {
      for (let i = 1; i <= zone.count; i++) {
        let seatNo = '';
        if (zone.prefix.endsWith('-')) {
          seatNo = `${zone.prefix}${i}`;
        } else {
          seatNo = `${zone.prefix}-${String(i).padStart(2, '0')}`;
        }

        const opt = document.createElement('option');
        opt.value = seatNo;

        const occupants = occupiedSeatsMap[seatNo] || [];
        const isCurrent = seatNo === currentSeatNo;

        if (isCurrent) {
          opt.textContent = `${seatNo} (Current Seat)`;
          opt.disabled = false;
        } else if (occupants.length === 0) {
          opt.textContent = `${seatNo} - Fully Vacant`;
        } else {
          const occShifts = occupants.map(o => o.shift || 'Full Day').join(', ');
          const hasFullDay = occupants.some(o => (o.shift || '').toLowerCase().includes('full') || (o.shift || '').toLowerCase().includes('24'));
          if (hasFullDay) {
            opt.textContent = `${seatNo} - Fully Occupied (${occupants[0].name})`;
          } else {
            opt.textContent = `${seatNo} - Partial Slots: ${occShifts}`;
          }
        }

        if (zone.section === 'GIRL') {
          girlsOptGroup.appendChild(opt);
        } else {
          boysOptGroup.appendChild(opt);
        }
      }
    });

    select.appendChild(girlsOptGroup);
    select.appendChild(boysOptGroup);

    // Select current seat as starting choice
    select.value = currentSeatNo;
  },

  recalculateDifference() {
    if (!this.activeMember) return;

    const member = this.activeMember;
    const targetSeat = (document.getElementById('tu-target-seat-select')?.value || member.seatNo).trim();
    const targetShift = (document.getElementById('tu-target-shift')?.value || 'Full Day (24 Hours)').trim();
    const durationOpt = document.getElementById('tu-duration-option')?.value || 'keep_remaining';
    const adminFee = parseFloat(document.getElementById('tu-admin-fee-input')?.value) || 0;

    // Check Multi-Shift collision on target seat
    const collisionAlert = document.getElementById('tu-collision-alert');
    const submitBtn = document.getElementById('btn-execute-transfer');
    const isAvailable = DataManager.isSeatShiftAvailable(targetSeat, targetShift, member.id);

    if (!isAvailable) {
      if (collisionAlert) {
        collisionAlert.classList.remove('d-none');
        collisionAlert.innerHTML = `<i class="bi bi-exclamation-triangle-fill me-2"></i><strong>Seat Conflict!</strong> Seat ${targetSeat} is already occupied for shift "${targetShift}". Please choose a vacant seat or alternative slot.`;
      }
      if (submitBtn) submitBtn.disabled = true;
    } else {
      if (collisionAlert) collisionAlert.classList.add('d-none');
      if (submitBtn) submitBtn.disabled = false;
    }

    // Auto-adjust default fee based on shift if duration is a fresh plan
    let newDays = parseInt(member.subscriptionDays, 10) || 30;
    let newEndingDate = member.endingDate;
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    if (durationOpt === 'fresh_30') {
      newDays = 30;
      const d = new Date(today);
      d.setDate(d.getDate() + 30);
      newEndingDate = formatDateISO(d);
    } else if (durationOpt === 'fresh_60') {
      newDays = 60;
      const d = new Date(today);
      d.setDate(d.getDate() + 60);
      newEndingDate = formatDateISO(d);
    } else if (durationOpt === 'fresh_90') {
      newDays = 90;
      const d = new Date(today);
      d.setDate(d.getDate() + 90);
      newEndingDate = formatDateISO(d);
    } else {
      // keep_remaining: keep current ending date
      newEndingDate = member.endingDate;
      newDays = this.currentCalculatedData.remainingDays || 30;
    }

    document.getElementById('tu-new-ending-display').textContent = BillingModule.formatDisplayDate(newEndingDate);

    // Auto-suggest fee based on shift tier
    let newPlanFee = parseFloat(document.getElementById('tu-new-fee-input')?.value);
    if (isNaN(newPlanFee) || newPlanFee <= 0) {
      if (targetShift.includes('Full') || targetShift.includes('24')) newPlanFee = 1500;
      else if (targetShift.includes('Night')) newPlanFee = 800;
      else newPlanFee = 1000;
      document.getElementById('tu-new-fee-input').value = newPlanFee;
    }

    const unusedCredit = this.currentCalculatedData.unusedCredit || 0;
    const grossTotal = newPlanFee + adminFee;
    const netDifference = Math.max(0, grossTotal - unusedCredit);
    const advanceCredit = Math.max(0, unusedCredit - grossTotal);

    // Display Breakdowns
    document.getElementById('tu-calc-gross').textContent = '₹' + grossTotal.toLocaleString('en-IN');
    document.getElementById('tu-calc-credit').textContent = '- ₹' + unusedCredit.toLocaleString('en-IN');
    document.getElementById('tu-calc-admin').textContent = '+ ₹' + adminFee.toLocaleString('en-IN');
    
    const diffBadge = document.getElementById('tu-calc-net-difference');
    const advanceNotice = document.getElementById('tu-advance-notice');

    if (netDifference > 0) {
      diffBadge.textContent = '₹' + netDifference.toLocaleString('en-IN');
      diffBadge.className = 'fs-3 fw-black text-danger';
      if (advanceNotice) advanceNotice.classList.add('d-none');
    } else {
      diffBadge.textContent = '₹0 (No Extra Pay)';
      diffBadge.className = 'fs-3 fw-black text-success';
      if (advanceNotice) {
        advanceNotice.classList.remove('d-none');
        document.getElementById('tu-advance-amount').textContent = '₹' + advanceCredit.toLocaleString('en-IN');
      }
    }

    // Default amount paying input
    const paidInput = document.getElementById('tu-amount-paid-input');
    if (paidInput && (!paidInput.dataset.manualEdited || paidInput.dataset.manualEdited === 'false')) {
      paidInput.value = netDifference;
    }

    // Store calculated data
    this.currentCalculatedData.newSeatNo = targetSeat;
    this.currentCalculatedData.newShift = targetShift;
    this.currentCalculatedData.newDays = newDays;
    this.currentCalculatedData.newEndingDate = newEndingDate;
    this.currentCalculatedData.newPlanFee = newPlanFee;
    this.currentCalculatedData.transferFee = adminFee;
    this.currentCalculatedData.netPayable = netDifference;
  },

  showInstantUPIQR() {
    const amount = parseFloat(document.getElementById('tu-amount-paid-input')?.value) || this.currentCalculatedData.netPayable || 0;
    if (amount <= 0) {
      showToast('Amount payable is ₹0. No UPI QR needed.', 'info');
      return;
    }

    if (window.SmartLedgerModule) {
      SmartLedgerModule.openUPIPaymentModal({
        amount,
        memberName: this.activeMember?.name || 'Student',
        seatNo: this.currentCalculatedData.newSeatNo || 'Seat',
        note: `Transfer_Seat_${this.currentCalculatedData.newSeatNo}`
      });
    }
  },

  handleExecuteTransfer() {
    if (!this.activeMember) return;

    const member = this.activeMember;
    const calc = this.currentCalculatedData;
    const amountPaid = parseFloat(document.getElementById('tu-amount-paid-input')?.value) || 0;
    const paymentMode = document.getElementById('tu-payment-mode')?.value || 'UPI';
    const bankUtr = (document.getElementById('tu-utr-input')?.value || '').trim();
    const isVerified = document.getElementById('tu-verify-check')?.checked ?? true;
    const notes = (document.getElementById('tu-notes-input')?.value || '').trim();

    try {
      const result = DataManager.transferAndUpgradeMember({
        memberId: member.id,
        newSeatNo: calc.newSeatNo,
        newShift: calc.newShift,
        newDays: calc.newDays,
        newEndingDate: calc.newEndingDate,
        newPlanFee: calc.newPlanFee,
        transferFee: calc.transferFee,
        unusedCredit: calc.unusedCredit,
        netPayable: calc.netPayable,
        amountPaid,
        paymentMode,
        bankUtr,
        verificationStatus: isVerified ? 'verified' : 'pending_verification',
        notes
      });

      if (this.transferModalInstance) {
        this.transferModalInstance.hide();
      }

      showToast(`Member transferred to Seat ${calc.newSeatNo} (${calc.newShift}) successfully!`, 'success');

      // Refresh all dependent UI modules
      if (window.SeatsModule) SeatsModule.renderGrid();
      if (window.MembersModule) MembersModule.renderTable();
      if (window.BillingModule) BillingModule.renderHistory();
      if (window.DashboardModule) DashboardModule.init();
      if (window.SmartLedgerModule) {
        SmartLedgerModule.updateReconciliationBadge();
        SmartLedgerModule.renderDuesTracker();
      }

      // Prompt to view / print official transfer clearance voucher
      this.renderTransferClearanceSlip(result.member, result.transferRecord, result.invoice);

    } catch (err) {
      console.error(err);
      showToast(err.message || 'Error executing seat transfer', 'danger');
    }
  },

  renderTransferClearanceSlip(member, transfer, invoice) {
    const settings = DataManager.getSettings();
    const modalContent = `
      <div id="transfer-clearance-printable" class="p-4 bg-white text-dark rounded-4 border shadow-sm">
        <div class="d-flex justify-content-between align-items-center pb-3 mb-3 border-bottom border-dark">
          <div>
            <h4 class="fw-bold mb-0 text-dark">${settings.libraryName || 'ULTIMATE SOLUTIONS'}</h4>
            <div class="fs-8 text-muted">SEAT TRANSFER & PLAN UPGRADE CLEARANCE VOUCHER</div>
          </div>
          <div class="text-end">
            <span class="badge bg-dark fs-7 px-3 py-1.5">${transfer.voucherNo}</span>
            <div class="fs-9 text-muted mt-1">Date: ${BillingModule.formatDisplayDate(transfer.date)}</div>
          </div>
        </div>

        <div class="row g-2 mb-3 fs-8">
          <div class="col-6"><strong>Student Name:</strong> ${member.name}</div>
          <div class="col-6"><strong>Contact Phone:</strong> ${member.contact}</div>
          <div class="col-6"><strong>Previous Allocation:</strong> <span class="badge bg-secondary">${transfer.oldSeatNo} (${transfer.oldShift})</span></div>
          <div class="col-6"><strong>New Allocated Seat:</strong> <span class="badge bg-success fs-7">${transfer.newSeatNo} (${transfer.newShift})</span></div>
          <div class="col-6"><strong>New Expiry Date:</strong> ${BillingModule.formatDisplayDate(transfer.newEndingDate)}</div>
          <div class="col-6"><strong>Invoice Reference:</strong> ${invoice.invoiceNo}</div>
        </div>

        <div class="table-responsive rounded-3 border mb-3">
          <table class="table table-sm table-bordered align-middle mb-0 fs-8">
            <thead class="table-light">
              <tr>
                <th>Particulars / Financial Breakdown</th>
                <th class="text-end" style="width: 140px;">Amount (₹)</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>New Plan Subscription Charge (${transfer.newSeatNo} - ${transfer.newShift})</td>
                <td class="text-end fw-bold">₹${transfer.newPlanFee.toLocaleString('en-IN')}</td>
              </tr>
              ${transfer.transferFee > 0 ? `
                <tr>
                  <td>Administrative Transfer & Reallocation Fee</td>
                  <td class="text-end fw-bold">₹${transfer.transferFee.toLocaleString('en-IN')}</td>
                </tr>
              ` : ''}
              <tr class="table-success">
                <td><i class="bi bi-check-circle-fill text-success me-1"></i>Less: Unused Pro-rata Credit from Previous Seat (${transfer.oldSeatNo})</td>
                <td class="text-end fw-bold text-success">- ₹${transfer.unusedCredit.toLocaleString('en-IN')}</td>
              </tr>
              <tr class="table-light fw-bold">
                <td>Net Difference Payable</td>
                <td class="text-end">₹${transfer.netPayable.toLocaleString('en-IN')}</td>
              </tr>
              <tr>
                <td>Amount Paid (${transfer.paymentMode})</td>
                <td class="text-end text-success fw-bold">₹${transfer.amountPaid.toLocaleString('en-IN')}</td>
              </tr>
              ${transfer.balanceDue > 0 ? `
                <tr class="table-danger fw-bold">
                  <td>Balance Due Pending</td>
                  <td class="text-end text-danger">₹${transfer.balanceDue.toLocaleString('en-IN')}</td>
                </tr>
              ` : ''}
            </tbody>
          </table>
        </div>

        <div class="d-flex justify-content-between align-items-end pt-3 mt-4 border-top text-center fs-8 text-muted">
          <div>
            <div style="border-bottom: 1px dotted #64748b; width: 140px; margin-bottom: 4px;"></div>
            Student Signature
          </div>
          <div>
            <div style="border-bottom: 1px dotted #64748b; width: 140px; margin-bottom: 4px;"></div>
            Library Desk Authority
          </div>
        </div>
      </div>
    `;

    showCustomDetailModal('Seat Transfer & Upgrade Voucher Slip', modalContent);
  },

  // ==========================================
  // DEDICATED SEAT TRANSFER & UPGRADE PAGE METHODS
  // ==========================================
  activePageMemberId: null,
  currentPageCalculatedData: {},

  renderPage(memberId = null) {
    const selectEl = document.getElementById('tu-page-member-select');
    if (!selectEl) return;

    const allMembers = DataManager.getMembers().filter(m => m.status !== 'vacated');
    const prevVal = memberId || selectEl.value || this.activePageMemberId;

    selectEl.innerHTML = '<option value="">-- Choose Member to Transfer or Upgrade --</option>';
    allMembers.forEach(m => {
      const opt = document.createElement('option');
      opt.value = m.id;
      opt.textContent = `${m.name} (Seat ${m.seatNo || 'General'}) — ${m.shift || 'Full Day'}`;
      if (String(m.id) === String(prevVal)) opt.selected = true;
      selectEl.appendChild(opt);
    });

    const targetId = selectEl.value || (allMembers.length > 0 ? allMembers[0].id : null);
    if (targetId) {
      selectEl.value = targetId;
      this.onPageMemberSelected(targetId);
    }

    this.renderPageHistoryTable();
  },

  onPageMemberSelected(memberId) {
    if (!memberId) {
      const emptyEl = document.getElementById('tu-page-curr-empty');
      const detEl = document.getElementById('tu-page-curr-details');
      if (emptyEl) emptyEl.classList.remove('d-none');
      if (detEl) detEl.classList.add('d-none');
      return;
    }

    this.activePageMemberId = memberId;
    const member = DataManager.getMemberById(memberId);
    if (!member) return;

    const emptyEl = document.getElementById('tu-page-curr-empty');
    const detEl = document.getElementById('tu-page-curr-details');
    if (emptyEl) emptyEl.classList.add('d-none');
    if (detEl) detEl.classList.remove('d-none');

    // Populate Current Allocation Card
    const seatEl = document.getElementById('tu-page-curr-seat');
    if (seatEl) seatEl.textContent = member.seatNo || 'General';
    const shiftEl = document.getElementById('tu-page-curr-shift');
    if (shiftEl) shiftEl.textContent = member.shift || 'Full Day';
    const planEl = document.getElementById('tu-page-curr-plan');
    if (planEl) planEl.textContent = member.planName || (member.subscriptionDays ? `${member.subscriptionDays} Days` : 'Monthly');
    const expEl = document.getElementById('tu-page-curr-expiry');
    if (expEl) expEl.textContent = BillingModule.formatDisplayDate(member.endingDate);

    // Calculate Unused Credit
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const end = new Date(member.endingDate || today);
    end.setHours(0, 0, 0, 0);

    const remainingDays = Math.max(0, Math.ceil((end - today) / (1000 * 60 * 60 * 24)));
    const totalDays = parseInt(member.subscriptionDays, 10) || 30;
    const baseFee = parseFloat(member.fees) || 1200;
    const dailyRate = totalDays > 0 ? (baseFee / totalDays) : 0;
    const unusedCredit = Math.round(remainingDays * dailyRate);

    const daysEl = document.getElementById('tu-page-curr-days');
    if (daysEl) daysEl.textContent = `${remainingDays} Days Left`;
    const credEl = document.getElementById('tu-page-curr-credit');
    if (credEl) credEl.textContent = `₹${unusedCredit.toLocaleString('en-IN')}`;

    this.currentPageCalculatedData.remainingDays = remainingDays;
    this.currentPageCalculatedData.unusedCredit = unusedCredit;
    this.currentPageCalculatedData.dailyRate = dailyRate;
    this.currentPageCalculatedData.currentMember = member;

    // Populate Target Seats & Target Plans
    this.populatePageTargetSeatSelect(member.seatNo);
    this.populatePageTargetPlanSelect(member);

    // Effective Date
    const effDateInput = document.getElementById('tu-page-effective-date');
    if (effDateInput) effDateInput.value = new Date().toISOString().split('T')[0];

    // Set target shift same as current or Morning
    const shiftSelect = document.getElementById('tu-page-target-shift-select');
    if (shiftSelect && member.shift) {
      for (let i = 0; i < shiftSelect.options.length; i++) {
        if (shiftSelect.options[i].value.toLowerCase().includes(member.shift.toLowerCase()) || member.shift.toLowerCase().includes(shiftSelect.options[i].value.toLowerCase())) {
          shiftSelect.selectedIndex = i;
          break;
        }
      }
    }

    this.recalculatePageDifference();
  },

  populatePageTargetSeatSelect(currentSeatNo) {
    const select = document.getElementById('tu-page-target-seat-select');
    if (!select) return;

    select.innerHTML = '<option value="">-- Choose New Seat --</option>';
    const allMembers = DataManager.getMembers().filter(m => m.status !== 'vacated');
    const occupiedSeatsMap = {};
    allMembers.forEach(m => {
      if (!occupiedSeatsMap[m.seatNo]) occupiedSeatsMap[m.seatNo] = [];
      occupiedSeatsMap[m.seatNo].push(m);
    });

    const girlsOptGroup = document.createElement('optgroup');
    girlsOptGroup.label = '👧 Girls Section (Zone A, B)';
    const boysOptGroup = document.createElement('optgroup');
    boysOptGroup.label = '👦 Boys Section (Zone A, B, C, D)';

    ZONE_CONFIG.forEach(zone => {
      for (let i = 1; i <= zone.count; i++) {
        let seatNo = '';
        if (zone.id === 'girls_a') seatNo = `G-${i}`;
        else if (zone.id === 'girls_b') seatNo = `GB-${i}`;
        else if (zone.id === 'boys_a') seatNo = `B-${i}`;
        else if (zone.id === 'boys_b') seatNo = `BB-${i}`;
        else if (zone.id === 'boys_c') seatNo = `BC-${i}`;
        else if (zone.id === 'boys_d') seatNo = `BD-${i}`;
        else seatNo = `R-${i}`;

        if (seatNo === currentSeatNo) return;

        const occupants = occupiedSeatsMap[seatNo] || [];
        const opt = document.createElement('option');
        opt.value = seatNo;

        if (occupants.length === 0) {
          opt.textContent = `🟢 Seat ${seatNo} (Completely Vacant)`;
          opt.className = 'text-success fw-bold';
        } else {
          const occShifts = occupants.map(o => o.shift).join(', ');
          opt.textContent = `🟡 Seat ${seatNo} (Occupied: ${occShifts})`;
          opt.className = 'text-secondary';
        }

        if (zone.section === 'girls') {
          girlsOptGroup.appendChild(opt);
        } else {
          boysOptGroup.appendChild(opt);
        }
      }
    });

    select.appendChild(girlsOptGroup);
    select.appendChild(boysOptGroup);
  },

  populatePageTargetPlanSelect(member) {
    const planSelect = document.getElementById('tu-page-target-plan-select');
    if (!planSelect) return;

    planSelect.innerHTML = '';
    const plans = [
      { name: 'Same / Keep Remaining Days', days: this.currentPageCalculatedData.remainingDays, price: this.currentPageCalculatedData.unusedCredit },
      { name: 'Standard Monthly (30 Days)', days: 30, price: 1200 },
      { name: 'Quarterly Booster (90 Days)', days: 90, price: 3300 },
      { name: 'Half-Yearly Pass (180 Days)', days: 180, price: 6000 },
      { name: 'Annual Scholar (365 Days)', days: 365, price: 11000 }
    ];

    plans.forEach(p => {
      const opt = document.createElement('option');
      opt.value = p.days;
      opt.dataset.price = p.price;
      opt.dataset.name = p.name;
      opt.textContent = `${p.name} — ₹${p.price.toLocaleString('en-IN')}`;
      planSelect.appendChild(opt);
    });
  },

  onPageShiftChanged() {
    this.recalculatePageDifference();
  },

  recalculatePageDifference() {
    const member = this.currentPageCalculatedData.currentMember;
    if (!member) return;

    const targetSeat = document.getElementById('tu-page-target-seat-select')?.value;
    const targetShift = document.getElementById('tu-page-target-shift-select')?.value || 'Morning';
    const planSelect = document.getElementById('tu-page-target-plan-select');
    const selectedOption = planSelect ? planSelect.options[planSelect.selectedIndex] : null;

    const newPlanFee = selectedOption ? parseFloat(selectedOption.dataset.price || 1200) : 1200;
    const unusedCredit = this.currentPageCalculatedData.unusedCredit || 0;

    const netDifference = Math.max(0, newPlanFee - unusedCredit);
    const advanceCredit = Math.max(0, unusedCredit - newPlanFee);

    const costEl = document.getElementById('tu-page-calc-newcost');
    if (costEl) costEl.textContent = `₹${newPlanFee.toLocaleString('en-IN')}`;
    const credEl = document.getElementById('tu-page-calc-credit');
    if (credEl) credEl.textContent = `- ₹${unusedCredit.toLocaleString('en-IN')}`;

    const diffBox = document.getElementById('tu-page-diff-box');
    const diffLabel = document.getElementById('tu-page-diff-label');
    const diffAmount = document.getElementById('tu-page-diff-amount');
    const diffExpl = document.getElementById('tu-page-diff-explanation');

    if (netDifference > 0) {
      if (diffLabel) diffLabel.textContent = 'Net Payable by Student';
      if (diffAmount) {
        diffAmount.textContent = `₹${netDifference.toLocaleString('en-IN')}`;
        diffAmount.className = 'fw-bolder my-1 text-danger';
      }
      if (diffExpl) diffExpl.textContent = `Upgrade fee payable after deducting ₹${unusedCredit.toLocaleString('en-IN')} credit`;
      if (diffBox) diffBox.className = 'p-3 rounded-4 mb-3 text-center bg-danger-subtle text-danger-emphasis';
    } else if (advanceCredit > 0) {
      if (diffLabel) diffLabel.textContent = 'Credit to Student Balance';
      if (diffAmount) {
        diffAmount.textContent = `₹${advanceCredit.toLocaleString('en-IN')} Cr`;
        diffAmount.className = 'fw-bolder my-1 text-success';
      }
      if (diffExpl) diffExpl.textContent = 'Unused plan value exceeds new plan cost. Credited to student ledger.';
      if (diffBox) diffBox.className = 'p-3 rounded-4 mb-3 text-center bg-success-subtle text-success-emphasis';
    } else {
      if (diffLabel) diffLabel.textContent = 'Net Difference';
      if (diffAmount) {
        diffAmount.textContent = '₹0';
        diffAmount.className = 'fw-bolder my-1 text-dark';
      }
      if (diffExpl) diffExpl.textContent = 'Seat migration with zero additional charges.';
      if (diffBox) diffBox.className = 'p-3 rounded-4 mb-3 text-center bg-light';
    }

    const newDays = selectedOption ? parseInt(selectedOption.value, 10) : 30;
    const effDateVal = document.getElementById('tu-page-effective-date')?.value;
    const effDate = effDateVal ? new Date(effDateVal) : new Date();
    effDate.setDate(effDate.getDate() + newDays);
    const newEndingDate = effDate.toISOString().split('T')[0];

    this.currentPageCalculatedData.newSeatNo = targetSeat || member.seatNo;
    this.currentPageCalculatedData.newShift = targetShift;
    this.currentPageCalculatedData.newDays = newDays;
    this.currentPageCalculatedData.newEndingDate = newEndingDate;
    this.currentPageCalculatedData.newPlanFee = newPlanFee;
    this.currentPageCalculatedData.netPayable = netDifference;
  },

  handleExecuteTransferPage() {
    const member = this.currentPageCalculatedData.currentMember;
    if (!member) {
      showToast('Please select an active member first.', 'warning');
      return;
    }

    const targetSeat = document.getElementById('tu-page-target-seat-select')?.value;
    if (!targetSeat) {
      showToast('Please select a target seat.', 'warning');
      return;
    }

    const calc = this.currentPageCalculatedData;
    const paymentMode = document.getElementById('tu-page-payment-mode')?.value || 'Cash';
    const bankUtr = (document.getElementById('tu-page-payment-ref')?.value || '').trim();
    const reason = (document.getElementById('tu-page-reason')?.value || '').trim();

    try {
      const result = DataManager.transferAndUpgradeMember({
        memberId: member.id,
        newSeatNo: targetSeat,
        newShift: calc.newShift || member.shift,
        newDays: calc.newDays || 30,
        newEndingDate: calc.newEndingDate,
        newPlanFee: calc.newPlanFee || 0,
        transferFee: 0,
        unusedCredit: calc.unusedCredit || 0,
        netPayable: calc.netPayable || 0,
        amountPaid: paymentMode === 'Waived' ? 0 : (calc.netPayable || 0),
        paymentMode,
        bankUtr,
        verificationStatus: 'verified',
        notes: reason || `Seat transfer to ${targetSeat}`
      });

      showToast(`Member successfully migrated to Seat ${targetSeat} (${calc.newShift})!`, 'success');

      // Re-render UI
      this.renderPage(member.id);
      if (window.SeatsModule) SeatsModule.renderGrid();
      if (window.MembersModule) MembersModule.renderTable();
      if (window.BillingModule) BillingModule.renderHistory();
      if (window.DashboardModule) DashboardModule.init();
      if (window.SmartLedgerModule) {
        SmartLedgerModule.updateReconciliationBadge();
        SmartLedgerModule.renderDuesTracker();
      }

      // Show clearance slip modal
      this.renderTransferClearanceSlip(member, result.transferRecord, result.invoice);
    } catch (err) {
      console.error(err);
      showToast('Error executing transfer: ' + err.message, 'danger');
    }
  },

  renderPageHistoryTable() {
    const tbody = document.getElementById('tu-page-history-tbody');
    const countEl = document.getElementById('tu-page-history-count');
    if (!tbody) return;

    const allMembers = DataManager.getMembers();
    const allTransfers = [];

    allMembers.forEach(m => {
      if (m.transferHistory && Array.isArray(m.transferHistory)) {
        m.transferHistory.forEach(t => {
          allTransfers.push({
            ...t,
            memberName: m.name,
            memberContact: m.contact,
            memberId: m.id
          });
        });
      }
    });

    if (countEl) countEl.textContent = `${allTransfers.length} Records`;

    tbody.innerHTML = '';
    if (allTransfers.length === 0) {
      tbody.innerHTML = '<tr><td colspan="8" class="text-center py-4 text-muted">No transfer records logged yet</td></tr>';
      return;
    }

    allTransfers.reverse().forEach(t => {
      const tr = document.createElement('tr');
      const dateStr = t.timestamp ? new Date(t.timestamp).toLocaleString('en-IN') : '-';
      tr.innerHTML = `
        <td class="ps-4 text-nowrap"><span class="fw-semibold">${dateStr}</span></td>
        <td>
          <div class="fw-bold text-dark">${t.memberName}</div>
          <small class="text-muted fs-10">${t.memberContact || '-'}</small>
        </td>
        <td><span class="badge bg-secondary-subtle text-secondary">${t.oldSeatNo} (${t.oldShift})</span></td>
        <td><span class="badge bg-success-subtle text-success fw-bold">${t.newSeatNo} (${t.newShift})</span></td>
        <td><span class="fs-10 text-secondary">${t.daysRemainingAtTransfer || 0}d remaining ➔ ${t.newDays || 30}d</span></td>
        <td class="fw-bold ${t.netPayable > 0 ? 'text-danger' : 'text-success'}">₹${(t.netPayable || 0).toLocaleString('en-IN')}</td>
        <td><small class="text-muted">${t.notes || 'Seat change'}</small></td>
        <td class="pe-4 text-end">
          <button class="btn btn-outline-primary btn-sm py-0 px-2 rounded-2 fs-10" onclick="TransferUpgradeModule.renderTransferClearanceSlip(DataManager.getMemberById('${t.memberId}'), ${JSON.stringify(t).replace(/"/g, '&quot;')}, null)">
            <i class="bi bi-file-earmark-text"></i> Slip
          </button>
        </td>
      `;
      tbody.appendChild(tr);
    });
  }
};

window.TransferUpgradeModule = TransferUpgradeModule;
