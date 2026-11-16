/**
 * Hourly & Daily Walk-In Passes Module for Prime Reading Library POS
 * Monetizes vacant rotation and floating seats with:
 * - 1-Day Pass (₹100 - ₹150)
 * - 3-Day Exam Sprint Pass (₹300 - ₹400)
 * - Hourly Token (₹20 - ₹30/hr) with live countdown auto-expiry timer
 */

let passModalInstance = null;
let passTimerInterval = null;

const PassesModule = {

  init() {
    const modalEl = document.getElementById('issuePassModal');
    if (modalEl) passModalInstance = new bootstrap.Modal(modalEl);

    this.setupEventListeners();
    this.render();

    // Start live countdown interval every 60 seconds
    if (passTimerInterval) clearInterval(passTimerInterval);
    passTimerInterval = setInterval(() => {
      this.updateLiveCountdowns();
    }, 60000);
  },

  setupEventListeners() {
    const issueBtn = document.getElementById('btn-issue-pass-modal');
    if (issueBtn) issueBtn.addEventListener('click', () => this.openIssueModal());

    const passForm = document.getElementById('issue-pass-form');
    if (passForm) {
      passForm.addEventListener('submit', (e) => {
        e.preventDefault();
        this.handleSavePass();
      });
    }

    // Pass Type presets selection
    const typeSelect = document.getElementById('pass-type-select');
    if (typeSelect) {
      typeSelect.addEventListener('change', () => this.handlePassTypeChange());
    }

    const durationSelect = document.getElementById('pass-duration-select');
    if (durationSelect) {
      durationSelect.addEventListener('change', () => this.recalcPassFee());
    }

    // Filter status
    const statusFilter = document.getElementById('pass-filter-status');
    if (statusFilter) {
      statusFilter.addEventListener('change', () => this.renderTable());
    }

    // Search input
    const searchInput = document.getElementById('pass-search-input');
    if (searchInput) {
      searchInput.addEventListener('input', () => this.renderTable());
    }
  },

  handlePassTypeChange() {
    const type = document.getElementById('pass-type-select').value;
    const durContainer = document.getElementById('pass-hourly-duration-container');
    const feeInput = document.getElementById('pass-amount-input');

    if (type === 'Hourly Token') {
      if (durContainer) durContainer.classList.remove('d-none');
      this.recalcPassFee();
    } else if (type === '1-Day Pass') {
      if (durContainer) durContainer.classList.add('d-none');
      if (feeInput) feeInput.value = '120';
    } else if (type === '3-Day Exam Sprint') {
      if (durContainer) durContainer.classList.add('d-none');
      if (feeInput) feeInput.value = '320';
    }
  },

  recalcPassFee() {
    const type = document.getElementById('pass-type-select').value;
    const feeInput = document.getElementById('pass-amount-input');
    if (type === 'Hourly Token') {
      const hours = parseInt(document.getElementById('pass-duration-select').value, 10) || 2;
      let rate = 25; // ₹25/hr
      if (hours === 2) rate = 25;
      if (hours === 4) rate = 22.5; // ₹90 for 4 hrs
      if (hours === 6) rate = 21.6; // ₹130 for 6 hrs
      if (hours === 8) rate = 20;   // ₹160 for 8 hrs
      if (feeInput) feeInput.value = Math.round(rate * hours);
    }
  },

  render() {
    this.renderCards();
    this.renderTable();
  },

  renderCards() {
    const passes = DataManager.getPasses();
    const todayStr = formatDateISO(new Date());

    let activeCount = 0;
    let todayRev = 0;
    let todayPassCount = 0;

    passes.forEach(p => {
      const isToday = p.issuedAt && p.issuedAt.startsWith(todayStr);
      if (isToday) {
        todayPassCount++;
        todayRev += (parseFloat(p.amountPaid) || 0);
      }

      if (p.status === 'active') {
        const now = new Date();
        const validUntil = new Date(p.validUntil);
        if (validUntil > now) {
          activeCount++;
        } else {
          p.status = 'expired';
        }
      }
    });

    const activeEl = document.getElementById('pass-stat-active');
    if (activeEl) activeEl.textContent = activeCount;

    const revEl = document.getElementById('pass-stat-today-rev');
    if (revEl) revEl.textContent = '₹' + todayRev.toLocaleString('en-IN');

    const totalTodayEl = document.getElementById('pass-stat-today-count');
    if (totalTodayEl) totalTodayEl.textContent = todayPassCount;

    // Available Rotation Seats Count
    const members = DataManager.getMembers().filter(m => m.status !== 'vacated');
    const occupiedSeats = new Set(members.map(m => (m.seatNo || '').toUpperCase()));
    let vacantRotCount = 0;

    // 60 Boys Rotation + 20 Girls Rotation = 80 total floating seats
    for (let i = 1; i <= 60; i++) {
      if (!occupiedSeats.has(`B-ROT-${i}`)) vacantRotCount++;
    }
    for (let i = 1; i <= 20; i++) {
      if (!occupiedSeats.has(`G-ROT-${i}`)) vacantRotCount++;
    }

    const rotEl = document.getElementById('pass-stat-vacant-rot');
    if (rotEl) rotEl.textContent = `${vacantRotCount} / 80`;
  },

  renderTable() {
    const tbody = document.getElementById('passes-table-tbody');
    if (!tbody) return;

    tbody.innerHTML = '';
    const passes = DataManager.getPasses();
    const filterStatus = document.getElementById('pass-filter-status')?.value || 'ALL';
    const searchQuery = (document.getElementById('pass-search-input')?.value || '').trim().toLowerCase();

    const now = new Date();

    const filtered = passes.filter(p => {
      // Evaluate expiry
      if (p.status === 'active' && new Date(p.validUntil) <= now) {
        p.status = 'expired';
      }

      let matchStatus = true;
      if (filterStatus === 'active') matchStatus = p.status === 'active';
      else if (filterStatus === 'expired') matchStatus = p.status === 'expired';
      else if (filterStatus === 'completed') matchStatus = p.status === 'completed';

      let matchSearch = true;
      if (searchQuery) {
        matchSearch = (p.visitorName && p.visitorName.toLowerCase().includes(searchQuery)) ||
          (p.passNo && p.passNo.toLowerCase().includes(searchQuery)) ||
          (p.allocatedSeat && p.allocatedSeat.toLowerCase().includes(searchQuery)) ||
          (p.contact && p.contact.includes(searchQuery));
      }

      return matchStatus && matchSearch;
    });

    if (filtered.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="8" class="text-center py-5 text-muted fs-7">
            <i class="bi bi-ticket-detailed fs-1 d-block mb-2 text-secondary"></i>
            No walk-in passes found matching criteria.
          </td>
        </tr>
      `;
      return;
    }

    filtered.forEach(p => {
      const validUntil = new Date(p.validUntil);
      const isExpired = validUntil <= now || p.status === 'expired';
      const isCompleted = p.status === 'completed';

      let statusBadge = '<span class="badge bg-success">Active</span>';
      let countdownHTML = '';

      if (isCompleted) {
        statusBadge = '<span class="badge bg-secondary">Checked Out</span>';
        countdownHTML = '<span class="text-muted fs-9">Completed</span>';
      } else if (isExpired) {
        statusBadge = '<span class="badge bg-danger">Expired</span>';
        countdownHTML = '<span class="text-danger fw-bold fs-9">Time Up</span>';
      } else {
        const diffMs = validUntil - now;
        const diffHrs = Math.floor(diffMs / (3600 * 1000));
        const diffMins = Math.floor((diffMs % (3600 * 1000)) / (60 * 1000));

        let alertClass = 'text-success fw-bold';
        if (diffHrs === 0 && diffMins <= 30) alertClass = 'text-danger fw-bold animate-pulse';
        else if (diffHrs === 0) alertClass = 'text-warning-emphasis fw-bold';

        countdownHTML = `<span class="${alertClass} fs-8"><i class="bi bi-clock me-1"></i>${diffHrs > 0 ? `${diffHrs}h ` : ''}${diffMins}m left</span>`;
      }

      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td class="ps-3 fw-bold font-monospace text-primary">${p.passNo}</td>
        <td>
          <div class="fw-semibold text-dark">${p.visitorName}</div>
          <small class="text-muted fs-9"><i class="bi bi-telephone me-1"></i>${p.contact}</small>
        </td>
        <td><span class="badge bg-dark fs-8 px-2.5 py-1.5">${p.allocatedSeat}</span></td>
        <td>
          <span class="badge bg-light text-dark border fs-8">${p.passType}</span>
          <small class="text-muted d-block fs-9">${p.durationText}</small>
        </td>
        <td>${countdownHTML}</td>
        <td class="fw-bold text-success">₹${p.amountPaid}</td>
        <td>${statusBadge}</td>
        <td class="text-end pe-3">
          <div class="btn-group btn-group-sm">
            <button class="btn btn-outline-primary btn-print-pass" data-id="${p.id}" title="Print Pass Slip">
              <i class="bi bi-printer-fill"></i>
            </button>
            ${!isCompleted && !isExpired ? `
              <button class="btn btn-outline-success btn-extend-pass" data-id="${p.id}" title="Extend Pass (+1 Hour)">
                <i class="bi bi-plus-circle"></i>
              </button>
              <button class="btn btn-outline-secondary btn-complete-pass" data-id="${p.id}" title="Check-Out / Free Seat">
                <i class="bi bi-box-arrow-right"></i>
              </button>
            ` : ''}
          </div>
        </td>
      `;

      tbody.appendChild(tr);
    });

    // Attach row button events
    tbody.querySelectorAll('.btn-print-pass').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-id');
        this.printPassSlip(id);
      });
    });

    tbody.querySelectorAll('.btn-extend-pass').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-id');
        this.extendPass(id, 1);
      });
    });

    tbody.querySelectorAll('.btn-complete-pass').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-id');
        DataManager.completePass(id);
        showToast('Visitor pass checked out & seat released!', 'info');
        this.render();
      });
    });
  },

  updateLiveCountdowns() {
    this.renderCards();
    this.renderTable();
  },

  openIssueModal() {
    const form = document.getElementById('issue-pass-form');
    if (form) form.reset();

    const typeSelect = document.getElementById('pass-type-select');
    if (typeSelect) typeSelect.value = '1-Day Pass';
    this.handlePassTypeChange();

    // Suggest first vacant rotation seat
    this.populateVacantRotationSeats();

    const modalEl = document.getElementById('issuePassModal');
    if (modalEl) {
      const modal = bootstrap.Modal.getOrCreateInstance(modalEl);
      modal.show();
    }
  },

  populateVacantRotationSeats() {
    const seatSelect = document.getElementById('pass-seat-select');
    if (!seatSelect) return;

    seatSelect.innerHTML = '';
    const members = DataManager.getMembers().filter(m => m.status !== 'vacated');
    const occupiedSeats = new Set(members.map(m => (m.seatNo || '').toUpperCase()));

    // Also check currently active walk-in passes
    const activePasses = DataManager.getPasses().filter(p => p.status === 'active' && new Date(p.validUntil) > new Date());
    activePasses.forEach(p => occupiedSeats.add((p.allocatedSeat || '').toUpperCase()));

    // Populate Boys Rotation Seats (B-Rot-01 to B-Rot-60)
    const optGroupBoys = document.createElement('optgroup');
    optGroupBoys.label = '👦 Boys Floating Rotation Seats';
    for (let i = 1; i <= 60; i++) {
      const seatNo = `B-Rot-${i}`;
      if (!occupiedSeats.has(seatNo.toUpperCase())) {
        const opt = document.createElement('option');
        opt.value = seatNo;
        opt.textContent = `${seatNo} (Available)`;
        optGroupBoys.appendChild(opt);
      }
    }
    seatSelect.appendChild(optGroupBoys);

    // Populate Girls Rotation Seats (G-Rot-01 to G-Rot-20)
    const optGroupGirls = document.createElement('optgroup');
    optGroupGirls.label = '👧 Girls Floating Rotation Seats';
    for (let i = 1; i <= 20; i++) {
      const seatNo = `G-Rot-${i}`;
      if (!occupiedSeats.has(seatNo.toUpperCase())) {
        const opt = document.createElement('option');
        opt.value = seatNo;
        opt.textContent = `${seatNo} (Available)`;
        optGroupGirls.appendChild(opt);
      }
    }
    seatSelect.appendChild(optGroupGirls);
  },

  handleSavePass() {
    const name = document.getElementById('pass-name-input').value.trim();
    const contact = document.getElementById('pass-contact-input').value.trim();
    const seatNo = document.getElementById('pass-seat-select').value;
    const passType = document.getElementById('pass-type-select').value;
    const amount = parseFloat(document.getElementById('pass-amount-input').value) || 120;
    const payMode = document.getElementById('pass-paymode-select').value;
    const notes = document.getElementById('pass-notes-input').value.trim();
    const shouldPrint = document.getElementById('pass-print-check').checked;

    if (!name || !contact || !seatNo) {
      showToast('Please enter visitor name, contact, and allocate a seat.', 'warning');
      return;
    }

    const issuedAt = new Date();
    let validUntil = new Date();
    let durationText = '1 Full Day';

    if (passType === 'Hourly Token') {
      const hours = parseInt(document.getElementById('pass-duration-select').value, 10) || 2;
      validUntil = new Date(issuedAt.getTime() + hours * 3600 * 1000);
      durationText = `${hours} Hours`;
    } else if (passType === '1-Day Pass') {
      // Valid till midnight today (or 24 hrs)
      validUntil.setHours(23, 59, 59, 999);
      durationText = '1 Full Day (Till Midnight)';
    } else if (passType === '3-Day Exam Sprint') {
      validUntil.setDate(validUntil.getDate() + 3);
      validUntil.setHours(23, 59, 59, 999);
      durationText = '3 Days Sprint';
    }

    const pass = DataManager.createPass({
      visitorName: name,
      contact,
      allocatedSeat: seatNo,
      passType,
      durationText,
      issuedAt: issuedAt.toISOString(),
      validUntil: validUntil.toISOString(),
      amountPaid: amount,
      paymentMode: payMode,
      notes: notes || 'Walk-in study pass'
    });

    const modalEl = document.getElementById('issuePassModal');
    if (modalEl) {
      const modal = bootstrap.Modal.getInstance(modalEl);
      if (modal) modal.hide();
    }
    showToast(`Walk-In Pass ${pass.passNo} issued to ${name} on Seat ${seatNo}!`, 'success');

    this.render();
    if (window.BillingModule) BillingModule.renderHistory();
    if (window.ReportsModule) ReportsModule.renderSummary();

    if (shouldPrint) {
      this.printPassSlip(pass.id);
    }
  },

  extendPass(id, hours = 1) {
    const passes = DataManager.getPasses();
    const pass = passes.find(p => p.id === id);
    if (!pass) return;

    const currentValid = new Date(pass.validUntil);
    const newValid = new Date(currentValid.getTime() + hours * 3600 * 1000);
    pass.validUntil = newValid.toISOString();
    pass.status = 'active';
    DataManager.savePasses(passes);

    showToast(`Pass extended by +${hours} Hour! Valid till ${newValid.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`, 'success');
    this.render();
  },

  printPassSlip(id) {
    const passes = DataManager.getPasses();
    const pass = passes.find(p => p.id === id);
    if (!pass) return;

    let printSection = document.getElementById('print-section');
    if (!printSection) {
      printSection = document.createElement('div');
      printSection.id = 'print-section';
      document.body.appendChild(printSection);
    }

    const issuedDate = new Date(pass.issuedAt);
    const validUntilDate = new Date(pass.validUntil);

    printSection.innerHTML = `
      <div class="voucher-receipt-box bg-white p-3 mx-auto text-center" style="max-width: 340px; border: 2px dashed #000; font-family: 'Plus Jakarta Sans', sans-serif;">
        <img src="assets/img/prime-library-logo.png" style="max-height: 40px; object-fit: contain;">
        <div class="fw-bold mt-1 text-uppercase fs-7" style="letter-spacing: 1px;">VISITOR ACCESS PASS</div>
        <small class="text-muted d-block border-bottom pb-2 mb-2">Prime Reading Library • Quiet Study Zone</small>

        <div class="my-2 p-2 bg-light rounded border">
          <div class="text-muted fs-8">ALLOCATED SEAT</div>
          <h2 class="fw-bolder text-dark mb-0">${pass.allocatedSeat}</h2>
          <span class="badge bg-dark mt-1">${pass.passType}</span>
        </div>

        <div class="text-start fs-8 my-3">
          <div class="d-flex justify-content-between py-1 border-bottom">
            <span class="text-muted">Pass No:</span>
            <span class="fw-bold font-monospace">${pass.passNo}</span>
          </div>
          <div class="d-flex justify-content-between py-1 border-bottom">
            <span class="text-muted">Student:</span>
            <span class="fw-bold">${pass.visitorName}</span>
          </div>
          <div class="d-flex justify-content-between py-1 border-bottom">
            <span class="text-muted">Contact:</span>
            <span>${pass.contact}</span>
          </div>
          <div class="d-flex justify-content-between py-1 border-bottom">
            <span class="text-muted">Entry Time:</span>
            <span>${issuedDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true })}</span>
          </div>
          <div class="d-flex justify-content-between py-1 border-bottom">
            <span class="text-muted">Valid Until:</span>
            <span class="fw-bold text-danger">${validUntilDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true })} (${validUntilDate.toLocaleDateString()})</span>
          </div>
          <div class="d-flex justify-content-between py-1 border-bottom">
            <span class="text-muted">Fee Paid:</span>
            <strong class="text-success fs-7">₹${pass.amountPaid} (${pass.paymentMode})</strong>
          </div>
        </div>

        <!-- Library Wi-Fi credentials box -->
        <div class="p-2 border rounded bg-body-tertiary fs-9 text-start mb-2">
          <div><i class="bi bi-wifi me-1 text-primary"></i><strong>High-Speed 5G Wi-Fi:</strong></div>
          <div class="d-flex justify-content-between mt-1">
            <span>SSID: <code>PrimeLibrary_5G</code></span>
            <span>Pass: <code>StudyHard@2026</code></span>
          </div>
        </div>

        <div class="text-muted fs-9 border-top pt-2">
          Keep this pass with you at your desk. Pin-drop silence strictly enforced. Mobile on silent mode only.
        </div>
      </div>
    `;

    window.print();
    setTimeout(() => {
      if (printSection) printSection.innerHTML = '';
    }, 1200);
  }
};

window.PassesModule = PassesModule;

