/**
 * Lockers Management Module for Prime Reading Library POS
 * Handles 50 visual locker units (L-01 to L-50), monthly/quarterly rentals,
 * key deposit settlement, combo discounts, and locker receipt slips.
 */

let lockerAllocateModalInstance = null;
let lockerDetailModalInstance = null;
let activeLockerSelected = null;

const LockersModule = {

  init() {
    const allocEl = document.getElementById('lockerAllocateModal');
    if (allocEl) lockerAllocateModalInstance = new bootstrap.Modal(allocEl);

    const detailEl = document.getElementById('lockerDetailModal');
    if (detailEl) lockerDetailModalInstance = new bootstrap.Modal(detailEl);

    this.setupEventListeners();
    this.render();
  },

  setupEventListeners() {
    // Allocate Locker Top Button
    const allocBtn = document.getElementById('btn-allocate-locker');
    if (allocBtn) {
      allocBtn.addEventListener('click', () => this.openAllocateModal('L-01'));
    }

    // Filter by status
    const statusFilter = document.getElementById('locker-filter-status');
    if (statusFilter) {
      statusFilter.addEventListener('change', () => this.renderGrid());
    }

    // Search locker / occupant
    const searchInput = document.getElementById('locker-search-input');
    if (searchInput) {
      searchInput.addEventListener('input', () => this.renderGrid());
    }

    // Allocate Form Submit
    const allocForm = document.getElementById('locker-allocate-form');
    if (allocForm) {
      allocForm.addEventListener('submit', (e) => {
        e.preventDefault();
        this.handleSaveAllocation();
      });
    }

    // Member selection autofill in allocate form
    const memberSelect = document.getElementById('locker-alloc-member-select');
    if (memberSelect) {
      memberSelect.addEventListener('change', (e) => {
        const memId = e.target.value;
        if (!memId) return;
        const member = DataManager.getMemberById(memId);
        if (member) {
          document.getElementById('locker-alloc-name').value = member.name;
          document.getElementById('locker-alloc-contact').value = member.contact;
          document.getElementById('locker-alloc-seat').value = member.seatNo;
        }
      });
    }

    // Duration preset buttons (1 Month, 3 Months Combo, 6 Months Combo)
    document.querySelectorAll('.locker-duration-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const months = parseInt(btn.getAttribute('data-months'), 10) || 1;
        const startStr = document.getElementById('locker-alloc-start').value || formatDateISO(new Date());
        const days = months * 30;
        document.getElementById('locker-alloc-end').value = addDaysToDate(startStr, days);

        // Calculate fee with combo discount for multi-month
        let monthlyRate = 300;
        if (months === 3) monthlyRate = 270; // 10% combo discount
        if (months === 6) monthlyRate = 250; // ~17% combo discount
        document.getElementById('locker-alloc-fee').value = monthlyRate * months;

        document.querySelectorAll('.locker-duration-btn').forEach(b => b.classList.remove('btn-primary', 'active'));
        btn.classList.add('btn-primary', 'active');
      });
    });
  },

  render() {
    this.renderCards();
    this.renderGrid();
  },

  renderCards() {
    const lockers = DataManager.getLockers();
    const todayStr = formatDateISO(new Date());

    let occupied = 0;
    let vacant = 0;
    let expiring = 0;
    let totalMonthlyRev = 0;
    let totalDeposits = 0;

    lockers.forEach(l => {
      if (l.status === 'occupied') {
        occupied++;
        totalMonthlyRev += (parseFloat(l.monthlyFee) || 300);
        totalDeposits += (parseFloat(l.depositHeld) || 0);

        if (l.endDate) {
          const info = getMemberStatusInfo(l.endDate);
          if (info.status === 'expiring' || info.status === 'expired') {
            expiring++;
          }
        }
      } else {
        vacant++;
      }
    });

    const totalEl = document.getElementById('locker-stat-total');
    if (totalEl) totalEl.textContent = lockers.length;

    const occEl = document.getElementById('locker-stat-occupied');
    if (occEl) occEl.textContent = `${occupied} (${Math.round((occupied / lockers.length) * 100)}%)`;

    const vacEl = document.getElementById('locker-stat-vacant');
    if (vacEl) vacEl.textContent = vacant;

    const revEl = document.getElementById('locker-stat-revenue');
    if (revEl) revEl.textContent = '₹' + totalMonthlyRev.toLocaleString('en-IN');

    const expEl = document.getElementById('locker-stat-expiring');
    if (expEl) expEl.textContent = expiring;

    const depEl = document.getElementById('locker-stat-deposits');
    if (depEl) depEl.textContent = '₹' + totalDeposits.toLocaleString('en-IN');
  },

  renderGrid() {
    const gridContainer = document.getElementById('locker-grid-container');
    if (!gridContainer) return;

    gridContainer.innerHTML = '';
    const lockers = DataManager.getLockers();
    const filterStatus = document.getElementById('locker-filter-status')?.value || 'ALL';
    const searchQuery = (document.getElementById('locker-search-input')?.value || '').trim().toLowerCase();

    const filtered = lockers.filter(l => {
      // Status filter
      let matchStatus = true;
      if (filterStatus === 'vacant') matchStatus = l.status === 'vacant';
      else if (filterStatus === 'occupied') matchStatus = l.status === 'occupied';
      else if (filterStatus === 'expiring') {
        if (l.status !== 'occupied' || !l.endDate) return false;
        const info = getMemberStatusInfo(l.endDate);
        matchStatus = info.status === 'expiring';
      } else if (filterStatus === 'expired') {
        if (l.status !== 'occupied' || !l.endDate) return false;
        const info = getMemberStatusInfo(l.endDate);
        matchStatus = info.status === 'expired';
      }

      // Search query filter
      let matchSearch = true;
      if (searchQuery) {
        matchSearch = (l.lockerNo && l.lockerNo.toLowerCase().includes(searchQuery)) ||
          (l.memberName && l.memberName.toLowerCase().includes(searchQuery)) ||
          (l.assignedSeat && l.assignedSeat.toLowerCase().includes(searchQuery)) ||
          (l.memberContact && l.memberContact.includes(searchQuery));
      }

      return matchStatus && matchSearch;
    });

    if (filtered.length === 0) {
      gridContainer.innerHTML = `
        <div class="col-12 text-center py-5 text-muted">
          <i class="bi bi-safe fs-1 d-block mb-2 text-secondary"></i>
          No lockers found matching criteria.
        </div>
      `;
      return;
    }

    filtered.forEach(locker => {
      const isOccupied = locker.status === 'occupied';
      let statusClass = 'locker-vacant';
      let statusBadge = '<span class="badge bg-success-subtle text-success fs-9">Vacant</span>';
      let daysBadge = '';

      if (isOccupied) {
        statusClass = 'locker-occupied';
        statusBadge = '<span class="badge bg-primary fs-9">Occupied</span>';

        if (locker.endDate) {
          const info = getMemberStatusInfo(locker.endDate);
          if (info.status === 'expiring') {
            statusClass = 'locker-expiring';
            statusBadge = `<span class="badge bg-warning text-dark fs-9">Expiring</span>`;
            daysBadge = `<span class="badge bg-warning-subtle text-dark border fs-9">${info.daysLeft}d left</span>`;
          } else if (info.status === 'expired') {
            statusClass = 'locker-expired';
            statusBadge = `<span class="badge bg-danger fs-9">Expired</span>`;
            daysBadge = `<span class="badge bg-danger-subtle text-danger border fs-9">Overdue</span>`;
          } else {
            daysBadge = `<span class="badge bg-light text-dark border fs-9">${info.daysLeft}d left</span>`;
          }
        }
      }

      const col = document.createElement('div');
      col.className = 'col-6 col-sm-4 col-md-3 col-lg-2';

      col.innerHTML = `
        <div class="card locker-box ${statusClass} border shadow-sm rounded-3 text-center p-2.5 h-100 cursor-pointer position-relative">
          <!-- Locker top vent slots -->
          <div class="locker-vents mb-1">
            <span></span><span></span><span></span>
          </div>

          <!-- Locker Number Badge -->
          <div class="locker-header mb-1">
            <span class="fw-bolder fs-6 text-dark font-monospace">${locker.lockerNo}</span>
          </div>

          <!-- Locker Door Handle & Keyhole icon -->
          <div class="locker-handle-slot my-1">
            <i class="bi ${isOccupied ? 'bi-lock-fill text-primary' : 'bi-unlock-fill text-muted'} fs-5"></i>
          </div>

          <!-- Occupant / Vacant label -->
          <div class="locker-info mt-1">
            ${isOccupied ? `
              <div class="fw-bold fs-8 text-truncate text-dark" title="${locker.memberName}">${locker.memberName.split(' ')[0]}</div>
              <small class="text-muted fs-9 d-block">${locker.assignedSeat ? `Seat ${locker.assignedSeat}` : 'Locker Only'}</small>
              <div class="mt-1">${daysBadge}</div>
            ` : `
              <div class="text-muted fs-8 fw-semibold">Available</div>
              <small class="text-success fs-9 d-block fw-bold">₹300/mo</small>
              <div class="mt-1">${statusBadge}</div>
            `}
          </div>
        </div>
      `;

      col.querySelector('.locker-box').addEventListener('click', () => {
        if (isOccupied) {
          this.openDetailModal(locker.lockerNo);
        } else {
          this.openAllocateModal(locker.lockerNo);
        }
      });

      gridContainer.appendChild(col);
    });
  },

  populateMemberSelect() {
    const select = document.getElementById('locker-alloc-member-select');
    if (!select) return;

    select.innerHTML = '<option value="">-- Choose Existing Member (Optional) --</option>';
    const members = DataManager.getMembers().filter(m => m.status !== 'vacated');

    members.forEach(m => {
      const opt = document.createElement('option');
      opt.value = m.id;
      opt.textContent = `${m.name} (Seat ${m.seatNo}) - ${m.contact}`;
      select.appendChild(opt);
    });
  },

  openAllocateModal(lockerNo) {
    activeLockerSelected = lockerNo;
    const form = document.getElementById('locker-allocate-form');
    if (form) form.reset();

    const badge = document.getElementById('locker-alloc-no-badge');
    if (badge) badge.textContent = lockerNo;

    const hidden = document.getElementById('locker-alloc-no-hidden');
    if (hidden) hidden.value = lockerNo;

    const todayStr = formatDateISO(new Date());
    const startInput = document.getElementById('locker-alloc-start');
    if (startInput) startInput.value = todayStr;

    const endInput = document.getElementById('locker-alloc-end');
    if (endInput) endInput.value = addDaysToDate(todayStr, 30);

    const feeInput = document.getElementById('locker-alloc-fee');
    if (feeInput) feeInput.value = '300';

    const depInput = document.getElementById('locker-alloc-deposit');
    if (depInput) depInput.value = '200';

    this.populateMemberSelect();

    const modalEl = document.getElementById('lockerAllocateModal');
    if (modalEl) {
      const modal = bootstrap.Modal.getOrCreateInstance(modalEl);
      modal.show();
    }
  },

  handleSaveAllocation() {
    const lockerNo = document.getElementById('locker-alloc-no-hidden')?.value;
    const memberId = document.getElementById('locker-alloc-member-select')?.value;
    const name = document.getElementById('locker-alloc-name')?.value.trim();
    const contact = document.getElementById('locker-alloc-contact')?.value.trim();
    const seat = document.getElementById('locker-alloc-seat')?.value.trim();
    const fee = parseFloat(document.getElementById('locker-alloc-fee')?.value) || 300;
    const deposit = parseFloat(document.getElementById('locker-alloc-deposit')?.value) || 200;
    const startDate = document.getElementById('locker-alloc-start')?.value;
    const endDate = document.getElementById('locker-alloc-end')?.value;
    const payMode = document.getElementById('locker-alloc-paymode')?.value;
    const notes = document.getElementById('locker-alloc-notes')?.value.trim();

    if (!name) {
      showToast('Please enter member name.', 'warning');
      return;
    }

    DataManager.allocateLocker(lockerNo, {
      memberId,
      memberName: name,
      memberContact: contact,
      assignedSeat: seat,
      monthlyFee: fee,
      depositHeld: deposit,
      startDate,
      endDate,
      paymentMode: payMode,
      notes: notes || `Key assigned for ${lockerNo}`
    });

    const modalEl = document.getElementById('lockerAllocateModal');
    if (modalEl) {
      const modal = bootstrap.Modal.getInstance(modalEl);
      if (modal) modal.hide();
    }
    showToast(`Locker ${lockerNo} allocated to ${name} successfully!`, 'success');

    this.render();
    if (window.BillingModule) BillingModule.renderHistory();
    if (window.ReportsModule) ReportsModule.renderSummary();
  },

  openDetailModal(lockerNo) {
    const lockers = DataManager.getLockers();
    const locker = lockers.find(l => l.lockerNo === lockerNo);
    if (!locker) return;

    activeLockerSelected = lockerNo;
    const info = getMemberStatusInfo(locker.endDate);

    const setText = (id, txt) => {
      const el = document.getElementById(id);
      if (el) el.textContent = txt;
    };

    setText('locker-detail-no', locker.lockerNo);
    setText('locker-detail-name', locker.memberName);
    setText('locker-detail-contact', locker.memberContact || '-');
    setText('locker-detail-seat', locker.assignedSeat || 'None');
    setText('locker-detail-start', locker.startDate || '-');
    setText('locker-detail-end', locker.endDate || '-');
    setText('locker-detail-fee', `₹${locker.monthlyFee || 300}/mo`);
    setText('locker-detail-deposit', `₹${locker.depositHeld || 200}`);
    setText('locker-detail-notes', locker.notes || 'Key issued.');

    const statusBadge = document.getElementById('locker-detail-status');
    if (statusBadge) {
      if (info.status === 'active') {
        statusBadge.textContent = `ACTIVE (${info.daysLeft}d left)`;
        statusBadge.className = 'badge bg-success';
      } else if (info.status === 'expiring') {
        statusBadge.textContent = `EXPIRING SOON (${info.daysLeft}d left)`;
        statusBadge.className = 'badge bg-warning text-dark';
      } else {
        statusBadge.textContent = `OVERDUE / EXPIRED`;
        statusBadge.className = 'badge bg-danger';
      }
    }

    const modalEl = document.getElementById('lockerDetailModal');
    if (modalEl) {
      const modal = bootstrap.Modal.getOrCreateInstance(modalEl);
      modal.show();
    }
  },

  renewActiveLocker() {
    if (!activeLockerSelected) return;
    const lockers = DataManager.getLockers();
    const locker = lockers.find(l => l.lockerNo === activeLockerSelected);
    if (!locker) return;

    const fee = parseFloat(locker.monthlyFee) || 300;

    showConfirmModal(
      `Renew Locker ${locker.lockerNo}?`,
      `Renew rental for <strong>${locker.memberName}</strong> for +30 days (Fee: ₹${fee})?`,
      'Confirm Renewal',
      () => {
        DataManager.renewLocker(locker.lockerNo, 30, fee, 'Cash');
        if (lockerDetailModalInstance) lockerDetailModalInstance.hide();
        showToast(`Locker ${locker.lockerNo} renewed for +30 days!`, 'success');
        this.render();
        if (window.BillingModule) BillingModule.renderHistory();
        if (window.ReportsModule) ReportsModule.renderSummary();
      }
    );
  },

  vacateActiveLocker() {
    if (!activeLockerSelected) return;
    const lockers = DataManager.getLockers();
    const locker = lockers.find(l => l.lockerNo === activeLockerSelected);
    if (!locker) return;

    const deposit = locker.depositHeld || 200;

    showConfirmModal(
      `Surrender Locker ${locker.lockerNo}?`,
      `Return key and refund deposit of <strong>₹${deposit}</strong> to <strong>${locker.memberName}</strong>?`,
      'Vacate & Refund',
      () => {
        DataManager.vacateLocker(locker.lockerNo, { refundDeposit: true, paymentMode: 'Cash' });
        if (lockerDetailModalInstance) lockerDetailModalInstance.hide();
        showToast(`Locker ${locker.lockerNo} vacated and deposit of ₹${deposit} settled!`, 'success');
        this.render();
        if (window.BillingModule) BillingModule.renderHistory();
        if (window.ReportsModule) ReportsModule.renderSummary();
      }
    );
  },

  printLockerSlip() {
    if (!activeLockerSelected) return;
    const lockers = DataManager.getLockers();
    const locker = lockers.find(l => l.lockerNo === activeLockerSelected);
    if (!locker) return;

    let printSection = document.getElementById('print-section');
    if (!printSection) {
      printSection = document.createElement('div');
      printSection.id = 'print-section';
      document.body.appendChild(printSection);
    }

    printSection.innerHTML = `
      <div class="voucher-receipt-box bg-white p-3 mx-auto" style="max-width: 420px; border: 2px solid #000; font-family: 'Plus Jakarta Sans', sans-serif;">
        <div class="text-center pb-2 border-bottom border-dark">
          <img src="assets/img/prime-library-logo.png" style="max-height: 42px; object-fit: contain;">
          <h6 class="fw-bold mt-1 mb-0 text-uppercase">OFFICIAL LOCKER ALLOCATION SLIP</h6>
          <small class="text-muted">Prime Reading Library • Key & Deposit Receipt</small>
        </div>
        <div class="my-3 fs-8">
          <div class="d-flex justify-content-between py-1 border-bottom">
            <strong>Locker Number:</strong>
            <span class="badge bg-dark fs-7">${locker.lockerNo}</span>
          </div>
          <div class="d-flex justify-content-between py-1 border-bottom">
            <span>Student Name:</span>
            <span class="fw-bold">${locker.memberName}</span>
          </div>
          <div class="d-flex justify-content-between py-1 border-bottom">
            <span>Allocated Seat:</span>
            <span>${locker.assignedSeat || 'Floating / Walk-in'}</span>
          </div>
          <div class="d-flex justify-content-between py-1 border-bottom">
            <span>Contact Phone:</span>
            <span>${locker.memberContact || '-'}</span>
          </div>
          <div class="d-flex justify-content-between py-1 border-bottom">
            <span>Valid Period:</span>
            <span>${locker.startDate} to <strong>${locker.endDate}</strong></span>
          </div>
          <div class="d-flex justify-content-between py-1 border-bottom">
            <span>Monthly Rental Paid:</span>
            <span class="fw-bold">₹${locker.monthlyFee || 300}</span>
          </div>
          <div class="d-flex justify-content-between py-1 border-bottom">
            <span>Refundable Key Deposit Held:</span>
            <span class="fw-bold text-success">₹${locker.depositHeld || 200}</span>
          </div>
        </div>
        <div class="border p-2 rounded bg-light fs-9 text-muted mb-3">
          <strong>Locker Rules:</strong> Key must be returned at the end of the term to receive deposit refund. Do not store cash, jewelry, or contraband. Library administration reserves right to inspect.
        </div>
        <div class="d-flex justify-content-between text-center pt-3 border-top border-dark fs-8">
          <div>
            <div style="height: 25px;"></div>
            <span class="border-top border-secondary pt-1 d-block">Student Signature</span>
          </div>
          <div>
            <div style="height: 25px;"></div>
            <span class="border-top border-secondary pt-1 d-block">Library Incharge</span>
          </div>
        </div>
      </div>
    `;

    window.print();
  }
};

window.LockersModule = LockersModule;
