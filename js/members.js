/**
 * Members Management Module for Prime Reading Library POS
 * Handles Member table rendering, multi-shift slot allocation, Add/Edit modal, Renew modal,
 * 1-click Vacate Seat & Settle Deposit, Clearance Voucher generation & print,
 * Bulk WhatsApp expiry notifications, and Bulk ID Cards A4 sheet printing.
 */

let memberModalInstance = null;
let renewModalInstance = null;
let idCardModalInstance = null;
let vacateModalInstance = null;
let clearanceVoucherModalInstance = null;
let bulkWaModalInstance = null;
let bulkIDCardModalInstance = null;
let currentActiveMemberId = null;

const MembersModule = {

  init() {
    // Bootstrap modal instances
    const memEl = document.getElementById('memberModal');
    if (memEl) memberModalInstance = new bootstrap.Modal(memEl);

    const renEl = document.getElementById('renewModal');
    if (renEl) renewModalInstance = new bootstrap.Modal(renEl);

    const cardEl = document.getElementById('idCardModal');
    if (cardEl) idCardModalInstance = new bootstrap.Modal(cardEl);

    const vacEl = document.getElementById('vacateModal');
    if (vacEl) vacateModalInstance = new bootstrap.Modal(vacEl);

    const clrEl = document.getElementById('clearanceVoucherModal');
    if (clrEl) clearanceVoucherModalInstance = new bootstrap.Modal(clrEl);

    const waEl = document.getElementById('bulkWhatsAppModal');
    if (waEl) bulkWaModalInstance = new bootstrap.Modal(waEl);

    const bCardEl = document.getElementById('bulkIDCardModal');
    if (bCardEl) bulkIDCardModalInstance = new bootstrap.Modal(bCardEl);

    this.renderTable();
    this.setupEventListeners();
  },

  setupEventListeners() {
    // Search & Filter listeners
    const searchInput = document.getElementById('member-search-input');
    const zoneFilter = document.getElementById('member-filter-zone');
    const statusFilter = document.getElementById('member-filter-status');

    if (searchInput) searchInput.addEventListener('input', () => this.renderTable());
    if (zoneFilter) zoneFilter.addEventListener('change', () => this.renderTable());
    if (statusFilter) statusFilter.addEventListener('change', () => this.renderTable());

    // Trigger Add Modal
    const addBtn = document.getElementById('btn-add-member-modal-trigger');
    if (addBtn) addBtn.addEventListener('click', () => this.openAddModal());

    const quickAddBtn = document.getElementById('btn-quick-add-member');
    if (quickAddBtn) quickAddBtn.addEventListener('click', () => this.openAddModal());

    // Member Form calculation listeners
    const joiningInput = document.getElementById('mem-joining-input');
    const daysInput = document.getElementById('mem-days-input');
    const feesInput = document.getElementById('mem-fees-input');
    const paidInput = document.getElementById('mem-paid-input');

    if (joiningInput) joiningInput.addEventListener('change', () => this.recalcMemberFormDates());
    if (daysInput) daysInput.addEventListener('input', () => this.recalcMemberFormDates());

    if (feesInput && paidInput) {
      const calcFeesLeft = () => {
        const fees = parseFloat(feesInput.value) || 0;
        const paid = parseFloat(paidInput.value) || 0;
        document.getElementById('mem-left-input').value = Math.max(0, fees - paid);
      };
      feesInput.addEventListener('input', calcFeesLeft);
      paidInput.addEventListener('input', calcFeesLeft);
    }

    // Quick Day Buttons in Member Form
    document.querySelectorAll('.mem-quick-day').forEach(btn => {
      btn.addEventListener('click', () => {
        const days = btn.getAttribute('data-days');
        document.getElementById('mem-days-input').value = days;
        this.recalcMemberFormDates();
      });
    });

    // Save Member Form Submit
    const memberForm = document.getElementById('member-form');
    if (memberForm) {
      memberForm.addEventListener('submit', (e) => {
        e.preventDefault();
        this.handleSaveMember();
      });
    }

    // Quick Day Buttons in Renew Form
    document.querySelectorAll('.renew-quick-day').forEach(btn => {
      btn.addEventListener('click', () => {
        const days = btn.getAttribute('data-days');
        document.getElementById('renew-days-input').value = days;
        this.recalcRenewFormDate();
      });
    });

    const renewDaysInput = document.getElementById('renew-days-input');
    if (renewDaysInput) renewDaysInput.addEventListener('input', () => this.recalcRenewFormDate());

    // Submit Renew Form
    const renewForm = document.getElementById('renew-form');
    if (renewForm) {
      renewForm.addEventListener('submit', (e) => {
        e.preventDefault();
        this.handleSaveRenewal();
      });
    }

    // Vacate Form Damage Deduction input
    const damageInput = document.getElementById('vacate-damage-deduction');
    if (damageInput) {
      damageInput.addEventListener('input', () => this.recalcVacateRefund());
    }

    // Vacate Form Submit
    const vacateForm = document.getElementById('vacate-form');
    if (vacateForm) {
      vacateForm.addEventListener('submit', (e) => {
        e.preventDefault();
        this.handleVacateSubmit();
      });
    }

    // Bulk WhatsApp Dashboard trigger button
    const bulkWaTrigger = document.getElementById('btn-open-bulk-wa-modal');
    if (bulkWaTrigger) {
      bulkWaTrigger.addEventListener('click', () => this.openBulkWhatsAppModal());
    }

    // ID Card Photo Upload Listener
    const idPhotoInput = document.getElementById('idcard-photo-input');
    if (idPhotoInput) {
      idPhotoInput.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (!file) return;

        if (file.size > 3 * 1024 * 1024) {
          showToast('Image file too large! Please choose an image under 3MB.', 'warning');
          return;
        }

        const reader = new FileReader();
        reader.onload = (event) => {
          const base64 = event.target.result;
          const photoImg = document.getElementById('idcard-avatar-img');
          const placeholder = document.getElementById('idcard-avatar-placeholder');
          if (photoImg) {
            photoImg.src = base64;
            photoImg.classList.remove('d-none');
          }
          if (placeholder) placeholder.classList.add('d-none');

          if (currentActiveMemberId) {
            const member = DataManager.getMemberById(currentActiveMemberId);
            if (member) {
              member.photo = base64;
              DataManager.upsertMember(member);
              showToast(`Photo saved for ${member.name}!`, 'success');
            }
          }
        };
        reader.readAsDataURL(file);
        idPhotoInput.value = '';
      });
    }
  },

  recalcMemberFormDates() {
    const joiningStr = document.getElementById('mem-joining-input').value;
    const days = parseInt(document.getElementById('mem-days-input').value, 10) || 30;

    if (joiningStr) {
      const endingStr = addDaysToDate(joiningStr, days);
      document.getElementById('mem-ending-input').value = endingStr;
    }
  },

  recalcRenewFormDate() {
    const currentEndStr = document.getElementById('renew-mem-current-end').textContent;
    const days = parseInt(document.getElementById('renew-days-input').value, 10) || 30;

    const todayStr = formatDateISO(new Date());
    let baseDateStr = todayStr;
    if (currentEndStr && new Date(currentEndStr) > new Date(todayStr)) {
      baseDateStr = currentEndStr;
    }

    const newEndStr = addDaysToDate(baseDateStr, days);
    document.getElementById('renew-new-end').value = newEndStr;
  },

  renderTable() {
    const tbody = document.getElementById('members-tbody');
    if (!tbody) return;

    tbody.innerHTML = '';
    let members = DataManager.getMembers();

    // Read Filters
    const query = (document.getElementById('member-search-input')?.value || '').toLowerCase();
    const zoneVal = document.getElementById('member-filter-zone')?.value || '';
    const statusVal = document.getElementById('member-filter-status')?.value || '';

    // Apply Filter Logic
    members = members.filter(m => {
      const seat = (m.seatNo || '').toUpperCase();
      const matchQuery = !query ||
        (m.name && m.name.toLowerCase().includes(query)) ||
        (m.seatNo && m.seatNo.toLowerCase().includes(query)) ||
        (m.contact && m.contact.includes(query));

      // Zone / Section filter
      let matchZone = true;
      if (zoneVal) {
        if (zoneVal === 'GIRL') {
          matchZone = seat.startsWith('G-') || seat.startsWith('GA') || seat.startsWith('GB');
        } else if (zoneVal === 'BOYS') {
          matchZone = seat.startsWith('B-') || (!seat.startsWith('G-') && !seat.startsWith('GA') && !seat.startsWith('GB'));
        } else if (zoneVal === 'Rotation') {
          matchZone = seat.includes('ROT');
        } else if (zoneVal.startsWith('G-') || zoneVal.startsWith('B-')) {
          matchZone = seat.startsWith(zoneVal) || (zoneVal.startsWith('B-') && seat.startsWith(zoneVal.replace('B-', '')));
        } else {
          matchZone = seat.startsWith(zoneVal) || seat.includes(zoneVal);
        }
      }

      // Status filter
      let matchStatus = true;
      if (m.status === 'vacated') {
        matchStatus = statusVal === 'vacated';
      } else {
        const info = getMemberStatusInfo(m.endingDate);
        if (statusVal === 'active') matchStatus = info.status === 'active';
        else if (statusVal === 'expiring') matchStatus = info.status === 'expiring';
        else if (statusVal === 'expired') matchStatus = info.status === 'expired';
        else if (statusVal === 'dues') matchStatus = m.feesLeft > 0;
        else if (statusVal === 'vacated') matchStatus = false;
      }

      return matchQuery && matchZone && matchStatus;
    });

    document.getElementById('member-count-badge').textContent = `${members.length} Members`;

    if (members.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="13" class="text-center py-5 text-muted fs-7">
            <i class="bi bi-inbox fs-2 d-block mb-2 text-secondary"></i>
            No members found matching criteria.
          </td>
        </tr>
      `;
      return;
    }

    members.forEach(m => {
      const isVacated = m.status === 'vacated';
      const info = getMemberStatusInfo(m.endingDate);

      let rowClass = 'member-row-active';
      let statusBadge = '<span class="badge bg-success">Active</span>';

      if (isVacated) {
        rowClass = 'member-row-vacated opacity-75';
        statusBadge = '<span class="badge bg-secondary">Vacated</span>';
      } else if (info.status === 'expiring') {
        rowClass = 'member-row-expiring';
        statusBadge = `<span class="badge bg-warning text-dark">Expiring (${info.daysLeft}d)</span>`;
      } else if (info.status === 'expired') {
        rowClass = 'member-row-expired';
        statusBadge = `<span class="badge bg-danger">Expired</span>`;
      }

      const tr = document.createElement('tr');
      tr.className = rowClass;
      tr.innerHTML = `
        <td class="ps-3 fw-bold text-primary">
          <div>${m.seatNo}</div>
          <small class="badge bg-light text-dark border fs-9">${m.shift || 'Full Day'}</small>
        </td>
        <td class="fw-semibold">${m.name}</td>
        <td>
          <a href="tel:${m.contact}" class="text-decoration-none text-body">
            <i class="bi bi-telephone text-muted me-1"></i>${m.contact}
          </a>
        </td>
        <td class="fs-8 text-muted">${m.joiningDate}</td>
        <td class="fs-8 fw-semibold">${m.endingDate}</td>
        <td class="fs-8 text-center">${m.subscriptionDays}d</td>
        <td class="fw-semibold">₹${m.fees}</td>
        <td class="text-success fw-semibold">₹${m.feesPaid}</td>
        <td class="fw-bold ${m.feesLeft > 0 ? 'text-danger' : 'text-muted'}">₹${m.feesLeft}</td>
        <td class="fs-8 text-muted">${m.paymentDate || '-'}</td>
        <td class="fs-8 text-muted" style="max-width: 140px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;" title="${m.otherInfo || ''}">${m.otherInfo || '-'}</td>
        <td>${statusBadge}</td>
        <td class="text-end pe-3">
          <div class="dropdown">
            <button class="btn btn-sm btn-outline-secondary border-0 dropdown-toggle" type="button" data-bs-toggle="dropdown">
              <i class="bi bi-three-dots-vertical"></i>
            </button>
            <ul class="dropdown-menu dropdown-menu-end shadow-sm fs-7">
              ${!isVacated ? `
                <li><a class="dropdown-item text-primary fw-semibold btn-action-transfer" href="#" data-id="${m.id}"><i class="bi bi-arrow-left-right me-2 text-primary"></i>Transfer Seat / Upgrade Plan</a></li>
                <li><a class="dropdown-item text-dark btn-action-ledger" href="#" data-id="${m.id}"><i class="bi bi-file-earmark-spreadsheet-fill me-2 text-success"></i>View Account Ledger</a></li>
                <li><a class="dropdown-item text-primary btn-action-quickpay" href="#" data-id="${m.id}"><i class="bi bi-wallet2 me-2 text-warning"></i>Collect Due / Pay Fee</a></li>
                <li><a class="dropdown-item text-success btn-action-renew" href="#" data-id="${m.id}"><i class="bi bi-arrow-repeat me-2"></i>Renew Subscription</a></li>
                <li><a class="dropdown-item text-primary btn-action-bill" href="#" data-id="${m.id}"><i class="bi bi-receipt-cutoff me-2"></i>Generate Invoice</a></li>
                <li><a class="dropdown-item text-dark btn-action-idcard" href="#" data-id="${m.id}"><i class="bi bi-person-vcard-fill me-2 text-primary"></i>View / Print ID Card</a></li>
                <li><a class="dropdown-item text-info btn-action-wa" href="#" data-id="${m.id}"><i class="bi bi-whatsapp me-2"></i>Send WhatsApp Reminder</a></li>
                <li><a class="dropdown-item text-danger fw-semibold btn-action-vacate" href="#" data-id="${m.id}"><i class="bi bi-box-arrow-left me-2"></i>Vacate Seat & Settle</a></li>
                <li><hr class="dropdown-divider"></li>
                <li><a class="dropdown-item btn-action-edit" href="#" data-id="${m.id}"><i class="bi bi-pencil-square me-2"></i>Edit Details</a></li>
              ` : `
                <li><a class="dropdown-item text-dark btn-action-ledger" href="#" data-id="${m.id}"><i class="bi bi-file-earmark-spreadsheet-fill me-2 text-success"></i>View Account Ledger</a></li>
                <li><a class="dropdown-item text-primary btn-action-voucher" href="#" data-id="${m.id}"><i class="bi bi-patch-check-fill me-2"></i>View Clearance Slip</a></li>
              `}
              <li><a class="dropdown-item text-danger btn-action-delete" href="#" data-id="${m.id}"><i class="bi bi-trash-fill me-2"></i>Delete Record</a></li>
            </ul>
          </div>
        </td>
      `;
      tbody.appendChild(tr);
    });

    // Attach row dropdown handlers
    tbody.querySelectorAll('.btn-action-transfer').forEach(a => {
      a.addEventListener('click', (e) => { e.preventDefault(); if (window.TransferUpgradeModule) TransferUpgradeModule.openModal(a.getAttribute('data-id')); });
    });
    tbody.querySelectorAll('.btn-action-ledger').forEach(a => {
      a.addEventListener('click', (e) => { e.preventDefault(); if (window.SmartLedgerModule) SmartLedgerModule.openMemberLedger(a.getAttribute('data-id')); });
    });
    tbody.querySelectorAll('.btn-action-quickpay').forEach(a => {
      a.addEventListener('click', (e) => { e.preventDefault(); if (window.SmartLedgerModule) SmartLedgerModule.openQuickPayModal(a.getAttribute('data-id')); });
    });
    tbody.querySelectorAll('.btn-action-renew').forEach(a => {
      a.addEventListener('click', (e) => { e.preventDefault(); this.openRenewModal(a.getAttribute('data-id')); });
    });
    tbody.querySelectorAll('.btn-action-bill').forEach(a => {
      a.addEventListener('click', (e) => { e.preventDefault(); BillingModule.openBillingForMember(a.getAttribute('data-id')); });
    });
    tbody.querySelectorAll('.btn-action-idcard').forEach(a => {
      a.addEventListener('click', (e) => { e.preventDefault(); this.openIDCardModal(a.getAttribute('data-id')); });
    });
    tbody.querySelectorAll('.btn-action-wa').forEach(a => {
      a.addEventListener('click', (e) => { e.preventDefault(); this.sendWhatsAppReminder(a.getAttribute('data-id')); });
    });
    tbody.querySelectorAll('.btn-action-vacate').forEach(a => {
      a.addEventListener('click', (e) => { e.preventDefault(); this.openVacateModal(a.getAttribute('data-id')); });
    });
    tbody.querySelectorAll('.btn-action-voucher').forEach(a => {
      a.addEventListener('click', (e) => {
        e.preventDefault();
        const mem = DataManager.getMemberById(a.getAttribute('data-id'));
        if (mem) this.renderClearanceVoucher(mem);
      });
    });
    tbody.querySelectorAll('.btn-action-edit').forEach(a => {
      a.addEventListener('click', (e) => { e.preventDefault(); this.openEditModal(a.getAttribute('data-id')); });
    });
    tbody.querySelectorAll('.btn-action-delete').forEach(a => {
      a.addEventListener('click', (e) => { e.preventDefault(); this.confirmDelete(a.getAttribute('data-id')); });
    });
  },

  openAddModal(prefilledSeat = '') {
    document.getElementById('memberModalLabel').textContent = prefilledSeat ? `Allocate Seat ${prefilledSeat}` : 'Add New Member';
    document.getElementById('member-form').reset();
    document.getElementById('mem-id-hidden').value = '';

    const todayStr = formatDateISO(new Date());
    document.getElementById('mem-joining-input').value = todayStr;
    document.getElementById('mem-paydate-input').value = todayStr;
    document.getElementById('mem-seat-input').value = prefilledSeat || '';
    document.getElementById('mem-days-input').value = '30';
    document.getElementById('mem-fees-input').value = '1200';
    document.getElementById('mem-paid-input').value = '1200';
    document.getElementById('mem-left-input').value = '0';

    const admEl = document.getElementById('mem-admission-input');
    if (admEl) admEl.value = '0';

    const utrEl = document.getElementById('mem-utr-input');
    if (utrEl) utrEl.value = '';

    const verEl = document.getElementById('mem-verify-check');
    if (verEl) verEl.checked = true;

    const shiftEl = document.getElementById('mem-shift-input');
    if (shiftEl) shiftEl.value = 'Full Day (24 Hours)';

    const depEl = document.getElementById('mem-deposit-input');
    if (depEl) depEl.value = '0';

    this.recalcMemberFormDates();
    if (memberModalInstance) memberModalInstance.show();
  },

  openEditModal(id) {
    const member = DataManager.getMemberById(id);
    if (!member) return;

    document.getElementById('memberModalLabel').textContent = `Edit Member - ${member.name}`;
    document.getElementById('mem-id-hidden').value = member.id;
    document.getElementById('mem-seat-input').value = member.seatNo;
    document.getElementById('mem-name-input').value = member.name;
    document.getElementById('mem-contact-input').value = member.contact;
    document.getElementById('mem-joining-input').value = member.joiningDate;
    document.getElementById('mem-ending-input').value = member.endingDate;
    document.getElementById('mem-days-input').value = member.subscriptionDays;
    document.getElementById('mem-fees-input').value = member.fees;
    document.getElementById('mem-paid-input').value = member.feesPaid;
    document.getElementById('mem-left-input').value = member.feesLeft;
    document.getElementById('mem-paydate-input').value = member.paymentDate || member.joiningDate;
    document.getElementById('mem-paymode-input').value = member.paymentMode || 'UPI / QR';
    document.getElementById('mem-info-input').value = member.otherInfo || '';

    const admEl = document.getElementById('mem-admission-input');
    if (admEl) admEl.value = member.admissionFee || 0;

    const utrEl = document.getElementById('mem-utr-input');
    if (utrEl) utrEl.value = '';

    const verEl = document.getElementById('mem-verify-check');
    if (verEl) verEl.checked = true;

    const shiftEl = document.getElementById('mem-shift-input');
    if (shiftEl) shiftEl.value = member.shift || 'Full Day (24 Hours)';

    const depEl = document.getElementById('mem-deposit-input');
    if (depEl) depEl.value = member.depositHeld || 0;

    if (memberModalInstance) memberModalInstance.show();
  },

  handleSaveMember() {
    const id = document.getElementById('mem-id-hidden').value;
    const seatNo = document.getElementById('mem-seat-input').value.trim();
    const name = document.getElementById('mem-name-input').value.trim();
    const contact = document.getElementById('mem-contact-input').value.trim();
    const joiningDate = document.getElementById('mem-joining-input').value;
    const endingDate = document.getElementById('mem-ending-input').value;
    const subscriptionDays = parseInt(document.getElementById('mem-days-input').value, 10);
    const fees = parseFloat(document.getElementById('mem-fees-input').value) || 0;
    const feesPaid = parseFloat(document.getElementById('mem-paid-input').value) || 0;
    const paymentDate = document.getElementById('mem-paydate-input').value;
    const paymentMode = document.getElementById('mem-paymode-input').value;
    const otherInfo = document.getElementById('mem-info-input').value.trim();
    const shift = (document.getElementById('mem-shift-input')?.value || 'Full Day (24 Hours)').trim();
    const depositHeld = parseFloat(document.getElementById('mem-deposit-input')?.value) || 0;
    const admissionFee = parseFloat(document.getElementById('mem-admission-input')?.value) || 0;
    const bankUtr = (document.getElementById('mem-utr-input')?.value || '').trim();
    const isVerified = document.getElementById('mem-verify-check')?.checked ?? true;

    // Check Multi-Shift slot collision (except current editing member)
    const isAvailable = DataManager.isSeatShiftAvailable(seatNo, shift, id);
    if (!isAvailable) {
      const occupants = DataManager.getMembersBySeat(seatNo).filter(m => m.id !== id);
      const occList = occupants.map(o => `${o.name} (${o.shift || 'Full Day'})`).join(', ');
      showToast(`Shift conflict on Seat ${seatNo}! Slot "${shift}" is unavailable. Currently assigned to: ${occList}`, 'danger');
      return;
    }

    const memberObj = {
      id: id || undefined,
      seatNo: seatNo.toUpperCase(),
      name,
      contact,
      joiningDate,
      endingDate,
      subscriptionDays,
      shift,
      depositHeld,
      admissionFee,
      fees,
      feesPaid,
      paymentDate,
      paymentMode,
      otherInfo
    };

    const saved = DataManager.upsertMember(memberObj);

    // If new admission, generate admission & initial seat fee invoice automatically
    if (!id && saved) {
      const invoiceItems = [];
      if (admissionFee > 0) {
        invoiceItems.push({ description: 'One-Time Admission / Registration Fee', amount: admissionFee });
      }
      invoiceItems.push({ description: `Seat Monthly Subscription (${subscriptionDays} days)`, amount: fees });

      const totalBilled = fees + admissionFee;
      DataManager.createInvoice({
        memberId: saved.id,
        memberName: saved.name,
        memberContact: saved.contact,
        seatNo: saved.seatNo,
        date: paymentDate || joiningDate,
        items: invoiceItems,
        subtotal: totalBilled,
        discount: 0,
        grandTotal: totalBilled,
        amountPaid: feesPaid,
        balanceDue: Math.max(0, totalBilled - feesPaid),
        paymentMode: paymentMode || 'Cash',
        bankUtr: bankUtr,
        verificationStatus: isVerified ? 'verified' : 'pending_verification',
        notes: `New admission for ${saved.name} (Seat ${saved.seatNo})`
      });
    }

    if (memberModalInstance) memberModalInstance.hide();
    showToast(id ? 'Member details updated successfully!' : 'New member added successfully!', 'success');

    // Auto Refresh UI Modules
    this.renderTable();
    DashboardModule.init();
    SeatsModule.renderGrid();
    BillingModule.populateMemberSelect();
    if (window.SmartLedgerModule) {
      SmartLedgerModule.updateReconciliationBadge();
      SmartLedgerModule.renderDuesTracker();
    }
  },

  openRenewModal(id) {
    const member = DataManager.getMemberById(id);
    if (!member) return;

    document.getElementById('renew-mem-id').value = member.id;
    document.getElementById('renew-mem-name').textContent = member.name;
    document.getElementById('renew-mem-seat').textContent = member.seatNo;
    document.getElementById('renew-mem-current-end').textContent = member.endingDate;

    const todayStr = formatDateISO(new Date());
    document.getElementById('renew-paydate-input').value = todayStr;
    document.getElementById('renew-days-input').value = '30';
    document.getElementById('renew-fee-input').value = member.fees || '1200';
    document.getElementById('renew-paid-input').value = member.fees || '1200';

    const utrEl = document.getElementById('renew-utr-input');
    if (utrEl) utrEl.value = '';

    const verEl = document.getElementById('renew-verify-check');
    if (verEl) verEl.checked = true;

    this.recalcRenewFormDate();
    if (renewModalInstance) renewModalInstance.show();
  },

  handleSaveRenewal() {
    const id = document.getElementById('renew-mem-id').value;
    const member = DataManager.getMemberById(id);
    if (!member) return;

    const days = parseInt(document.getElementById('renew-days-input').value, 10);
    const newEnding = document.getElementById('renew-new-end').value;
    const fee = parseFloat(document.getElementById('renew-fee-input').value) || 0;
    const paid = parseFloat(document.getElementById('renew-paid-input').value) || 0;
    const payDate = document.getElementById('renew-paydate-input').value;
    const payMode = document.getElementById('renew-paymode-input').value;
    const bankUtr = (document.getElementById('renew-utr-input')?.value || '').trim();
    const isVerified = document.getElementById('renew-verify-check')?.checked ?? true;

    member.endingDate = newEnding;
    member.subscriptionDays = (parseInt(member.subscriptionDays, 10) || 0) + days;
    member.fees = (parseFloat(member.fees) || 0) + fee;
    member.feesPaid = (parseFloat(member.feesPaid) || 0) + paid;
    member.paymentDate = payDate;
    member.paymentMode = payMode;

    DataManager.upsertMember(member);

    // Record renewal invoice
    DataManager.createInvoice({
      memberId: member.id,
      memberName: member.name,
      memberContact: member.contact,
      seatNo: member.seatNo,
      date: payDate,
      items: [
        { description: `Subscription Renewal (+${days} days)`, amount: fee }
      ],
      subtotal: fee,
      discount: 0,
      grandTotal: fee,
      amountPaid: paid,
      balanceDue: Math.max(0, fee - paid),
      paymentMode: payMode,
      bankUtr: bankUtr,
      verificationStatus: isVerified ? 'verified' : 'pending_verification',
      notes: `Renewed subscription till ${newEnding}`
    });

    if (renewModalInstance) renewModalInstance.hide();
    showToast(`Subscription renewed for ${member.name} till ${newEnding}!`, 'success');

    this.renderTable();
    DashboardModule.init();
    SeatsModule.renderGrid();
    BillingModule.renderHistory();
    if (window.SmartLedgerModule) {
      SmartLedgerModule.updateReconciliationBadge();
      SmartLedgerModule.renderDuesTracker();
    }
  },

  // 1-Click Vacate Seat & Settle Deposit
  openVacateModal(id) {
    const member = DataManager.getMemberById(id);
    if (!member) return;

    currentActiveMemberId = member.id;
    document.getElementById('vacate-mem-id').value = member.id;
    document.getElementById('vacate-mem-name').textContent = member.name;
    document.getElementById('vacate-mem-seat').textContent = member.seatNo;
    document.getElementById('vacate-mem-shift').textContent = member.shift || 'Full Day';
    document.getElementById('vacate-mem-contact').textContent = member.contact;

    const depositHeld = parseFloat(member.depositHeld) || 0;
    const unpaidDues = parseFloat(member.feesLeft) || 0;

    document.getElementById('vacate-deposit-held').textContent = `₹${depositHeld.toLocaleString('en-IN')}`;
    document.getElementById('vacate-unpaid-dues').textContent = unpaidDues > 0 ? `- ₹${unpaidDues.toLocaleString('en-IN')}` : '₹0';
    document.getElementById('vacate-damage-deduction').value = '0';
    document.getElementById('vacate-damage-reason').value = '';
    document.getElementById('vacate-date-input').value = formatDateISO(new Date());
    document.getElementById('vacate-notes-input').value = 'Locker key & ID card submitted. Seat vacated and clearance settled.';

    this.recalcVacateRefund();
    if (vacateModalInstance) vacateModalInstance.show();
  },

  recalcVacateRefund() {
    const memId = document.getElementById('vacate-mem-id').value;
    const member = DataManager.getMemberById(memId);
    if (!member) return;

    const depositHeld = parseFloat(member.depositHeld) || 0;
    const unpaidDues = parseFloat(member.feesLeft) || 0;
    const damageDeduction = parseFloat(document.getElementById('vacate-damage-deduction').value) || 0;

    const netRefund = Math.max(0, depositHeld - unpaidDues - damageDeduction);
    const netEl = document.getElementById('vacate-net-refund');
    if (netEl) {
      netEl.textContent = `₹${netRefund.toLocaleString('en-IN')}`;
      netEl.className = netRefund > 0 ? 'fs-5 fw-bolder text-success' : 'fs-5 fw-bolder text-muted';
    }
  },

  handleVacateSubmit() {
    const memId = document.getElementById('vacate-mem-id').value;
    const member = DataManager.getMemberById(memId);
    if (!member) return;

    const date = document.getElementById('vacate-date-input').value;
    const paymode = document.getElementById('vacate-paymode-input').value;
    const damageDeduction = parseFloat(document.getElementById('vacate-damage-deduction').value) || 0;
    const damageReason = document.getElementById('vacate-damage-reason').value.trim();
    const notes = document.getElementById('vacate-notes-input').value.trim();
    const shouldPrint = document.getElementById('vacate-print-check').checked;

    const depositHeld = parseFloat(member.depositHeld) || 0;
    const unpaidDues = parseFloat(member.feesLeft) || 0;
    const refundAmount = Math.max(0, depositHeld - unpaidDues - damageDeduction);

    const updatedMember = DataManager.vacateMember(memId, {
      date,
      refundAmount,
      damageDeduction,
      paymentMode: paymode,
      notes: notes + (damageReason ? ` (Deduction: ${damageReason})` : '')
    });

    if (vacateModalInstance) vacateModalInstance.hide();
    showToast(`Seat ${member.seatNo} vacated and deposit settled for ${member.name}!`, 'success');

    this.renderTable();
    DashboardModule.init();
    SeatsModule.renderGrid();
    BillingModule.renderHistory();

    if (shouldPrint && updatedMember) {
      this.renderClearanceVoucher(updatedMember);
    }
  },

  renderClearanceVoucher(member) {
    document.getElementById('clr-voucher-no').textContent = member.vacateVoucherNo || ('PRL-CLR-' + String(Date.now()).slice(-4));
    document.getElementById('clr-mem-name').textContent = member.name;
    document.getElementById('clr-mem-phone').textContent = member.contact;
    document.getElementById('clr-date').textContent = BillingModule.formatDisplayDate(member.vacateDate || formatDateISO(new Date()));
    document.getElementById('clr-seat-no').textContent = member.seatNo;
    document.getElementById('clr-shift').textContent = member.shift || 'Full Day';

    const deposit = parseFloat(member.depositHeld) || 0;
    const dues = parseFloat(member.feesLeft) || 0;
    const damage = parseFloat(member.damageDeduction) || 0;
    const netRefund = parseFloat(member.depositRefunded) || 0;

    document.getElementById('clr-deposit-amt').textContent = `₹${deposit.toLocaleString('en-IN')}`;
    document.getElementById('clr-dues-deducted').textContent = dues > 0 ? `- ₹${dues.toLocaleString('en-IN')}` : '₹0';
    document.getElementById('clr-damage-deducted').textContent = damage > 0 ? `- ₹${damage.toLocaleString('en-IN')}` : '₹0';
    document.getElementById('clr-damage-note').textContent = member.vacateNotes || 'None';
    document.getElementById('clr-net-refund').textContent = `₹${netRefund.toLocaleString('en-IN')}`;
    document.getElementById('clr-paymode').textContent = member.paymentMode || 'Cash';
    document.getElementById('clr-notes').textContent = member.vacateNotes || 'Member seat surrendered and all security obligations successfully fulfilled.';

    if (clearanceVoucherModalInstance) clearanceVoucherModalInstance.show();
  },

  printClearanceVoucher() {
    const printableArea = document.getElementById('clearance-printable-area');
    if (!printableArea) return;

    let printSection = document.getElementById('print-section');
    if (!printSection) {
      printSection = document.createElement('div');
      printSection.id = 'print-section';
      document.body.appendChild(printSection);
    }

    printSection.innerHTML = printableArea.outerHTML;
    window.print();
  },

  downloadClearancePDF() {
    const printableArea = document.getElementById('clearance-printable-area');
    if (!printableArea) return;

    const voucherNo = document.getElementById('clr-voucher-no').textContent || 'Voucher';
    const opt = {
      margin: [6, 6, 6, 6],
      filename: `Clearance_Slip_${voucherNo}.pdf`,
      image: { type: 'jpeg', quality: 0.98 },
      html2canvas: { scale: 2.5, useCORS: true, backgroundColor: '#ffffff' },
      jsPDF: { unit: 'mm', format: 'a5', orientation: 'landscape' }
    };

    showToast('Downloading Clearance Slip PDF...', 'info');
    html2pdf().set(opt).from(printableArea).save().then(() => {
      showToast('Clearance slip downloaded successfully!', 'success');
    });
  },

  // Bulk WhatsApp Expiry Notifications
  openBulkWhatsAppModal() {
    const members = DataManager.getMembers().filter(m => m.status !== 'vacated');
    const expiring = members.filter(m => {
      const info = getMemberStatusInfo(m.endingDate);
      return info.status === 'expiring' || info.status === 'expired';
    });

    const tbody = document.getElementById('bulk-wa-tbody');
    const countEl = document.getElementById('bulk-wa-count');
    if (countEl) countEl.textContent = `${expiring.length} Member${expiring.length === 1 ? '' : 's'} Expiring Today or Soon`;

    if (!tbody) return;

    if (expiring.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="6" class="text-center py-4 text-muted">
            <i class="bi bi-check-circle-fill text-success fs-3 d-block mb-2"></i>
            No subscriptions expiring within the next 3 days!
          </td>
        </tr>
      `;
    } else {
      tbody.innerHTML = '';
      expiring.forEach(m => {
        const info = getMemberStatusInfo(m.endingDate);
        const tr = document.createElement('tr');
        tr.innerHTML = `
          <td class="ps-3 fw-bold text-primary">${m.seatNo}</td>
          <td class="fw-semibold">${m.name}</td>
          <td><a href="tel:${m.contact}" class="text-decoration-none text-dark">${m.contact}</a></td>
          <td>${m.endingDate}</td>
          <td><span class="badge ${info.status === 'expired' ? 'bg-danger' : 'bg-warning text-dark'}">${info.daysLeft < 0 ? 'Expired' : info.daysLeft + 'd left'}</span></td>
          <td class="text-end pe-3">
            <button class="btn btn-sm btn-success px-2 py-1 btn-send-single-wa" data-id="${m.id}" title="Send WhatsApp">
              <i class="bi bi-whatsapp me-1"></i>Send
            </button>
          </td>
        `;
        tbody.appendChild(tr);
      });

      tbody.querySelectorAll('.btn-send-single-wa').forEach(btn => {
        btn.addEventListener('click', () => {
          this.sendWhatsAppReminder(btn.getAttribute('data-id'));
        });
      });
    }

    if (bulkWaModalInstance) bulkWaModalInstance.show();
  },

  sendBulkWhatsAppSequence() {
    const members = DataManager.getMembers().filter(m => m.status !== 'vacated');
    const expiring = members.filter(m => {
      const info = getMemberStatusInfo(m.endingDate);
      return info.status === 'expiring' || info.status === 'expired';
    });

    if (expiring.length === 0) {
      showToast('No expiring members found to notify.', 'info');
      return;
    }

    showToast(`Opening WhatsApp sequence for ${expiring.length} members...`, 'info');
    expiring.forEach((m, idx) => {
      setTimeout(() => {
        this.sendWhatsAppReminder(m.id);
      }, idx * 1200);
    });
  },

  sendWhatsAppReminder(id) {
    const member = DataManager.getMemberById(id);
    if (!member) return;

    const info = getMemberStatusInfo(member.endingDate);
    const duesMsg = member.feesLeft > 0 ? ` Outstanding dues: ₹${member.feesLeft}.` : '';

    let text = '';
    if (info.status === 'expired') {
      text = `Hello ${member.name}, your membership at Prime Reading Library (Seat ${member.seatNo}) expired on ${member.endingDate}.${duesMsg} Please renew your subscription to retain your allocated seat slot. Thank you!`;
    } else if (info.status === 'expiring') {
      text = `Hello ${member.name}, gentle reminder: your membership at Prime Reading Library (Seat ${member.seatNo}) is expiring in ${info.daysLeft} days on ${member.endingDate}.${duesMsg} Please renew in advance. Thank you!`;
    } else {
      text = `Hello ${member.name}, greeting from Prime Reading Library! Your seat ${member.seatNo} is active till ${member.endingDate}.${duesMsg} Happy studying!`;
    }

    const cleanContact = member.contact.replace(/\D/g, '');
    const phone = cleanContact.length === 10 ? `91${cleanContact}` : cleanContact;
    const url = `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
    window.open(url, '_blank');
  },

  // Bulk ID Cards Print (Multiple Cards per A4 Sheet)
  openBulkIDCardsModal() {
    this.renderBulkIDCardsPreview();
    if (bulkIDCardModalInstance) bulkIDCardModalInstance.show();
  },

  renderBulkIDCardsPreview() {
    const container = document.getElementById('bulk-idcards-print-area');
    if (!container) return;

    container.innerHTML = '';
    const layout = document.getElementById('bulk-idcard-layout-select')?.value || '4';
    const zone = document.getElementById('bulk-idcard-zone-filter')?.value || 'ALL';

    let members = DataManager.getMembers().filter(m => m.status !== 'vacated');
    if (zone === 'GIRL') {
      members = members.filter(m => (m.seatNo || '').toUpperCase().startsWith('G-'));
    } else if (zone === 'BOYS') {
      members = members.filter(m => (m.seatNo || '').toUpperCase().startsWith('B-'));
    }

    if (members.length === 0) {
      container.innerHTML = `
        <div class="text-center py-5 text-muted">
          <i class="bi bi-person-x fs-2 d-block mb-2 text-secondary"></i>
          No active members found to print.
        </div>
      `;
      return;
    }

    container.className = `bulk-a4-sheet-container bg-white p-3 mx-auto shadow-sm ${layout === '8' ? 'bulk-grid-8' : 'bulk-grid-4'}`;

    members.forEach((m, idx) => {
      const cardWrapper = document.createElement('div');
      cardWrapper.className = 'bulk-card-item';

      const qrId = `bulk-qr-${m.id}-${idx}`;

      cardWrapper.innerHTML = `
        <div class="member-idcard-box shadow-none">
          <div class="idcard-top-banner text-center p-2 text-white">
            <img src="assets/img/prime-library-logo.png" alt="Prime Library" class="idcard-logo mb-1"
              style="max-height: 30px; max-width: 180px; object-fit: contain;">
            <div class="idcard-tagline" style="font-size: 0.62rem;">MEMBER ACCESS PASS</div>
          </div>
          <div class="idcard-body p-2 text-center">
            <div class="idcard-avatar-wrapper mb-1 position-relative d-inline-block">
              <div class="idcard-avatar-circle mx-auto d-flex align-items-center justify-content-center overflow-hidden" style="width: 50px; height: 50px;">
                ${m.photo ? `<img src="${m.photo}" class="w-100 h-100 object-fit-cover" alt="Member Photo">` : `<i class="bi bi-person-fill text-primary fs-3"></i>`}
              </div>
            </div>
            <h6 class="fw-bold text-dark mb-1 fs-7">${m.name}</h6>
            <div class="idcard-seat-badge my-1">
              <span class="badge px-2.5 py-1 fs-8 rounded-pill" style="background: linear-gradient(135deg, #4b2bd6, #7952f5); color: #fff;">Seat: ${m.seatNo}</span>
            </div>
            <div class="idcard-info-table text-start my-2 px-1" style="font-size: 0.72rem;">
              <div class="d-flex justify-content-between py-0.5 border-bottom">
                <span class="text-muted">Shift:</span>
                <span class="fw-bold text-dark">${m.shift || 'Full Day'}</span>
              </div>
              <div class="d-flex justify-content-between py-0.5 border-bottom">
                <span class="text-muted">Phone:</span>
                <span class="fw-bold text-dark">${m.contact}</span>
              </div>
              <div class="d-flex justify-content-between py-0.5 border-bottom">
                <span class="text-muted">Valid Till:</span>
                <span class="fw-bold text-success">${m.endingDate}</span>
              </div>
            </div>
            <div class="idcard-qr-box my-1 p-1 bg-light rounded d-inline-block border">
              <div id="${qrId}" class="d-flex justify-content-center"></div>
            </div>
            <div class="idcard-footer-note mt-1 pt-1 border-top text-muted" style="font-size: 0.65rem;">
              Prime Reading Library • Access Pass
            </div>
          </div>
        </div>
      `;

      container.appendChild(cardWrapper);

      // Generate compact QR code
      setTimeout(() => {
        const qrEl = document.getElementById(qrId);
        if (qrEl && typeof QRCode !== 'undefined') {
          qrEl.innerHTML = '';
          try {
            new QRCode(qrEl, {
              text: `PRIME-LIB|ID:${m.id}|NAME:${m.name}|SEAT:${m.seatNo}|EXP:${m.endingDate}`,
              width: 55,
              height: 55,
              colorDark: '#1c1145',
              colorLight: '#ffffff',
              correctLevel: QRCode.CorrectLevel.M
            });
          } catch (e) {
            console.warn(e);
          }
        }
      }, 50);
    });
  },

  printBulkIDCards() {
    const printableArea = document.getElementById('bulk-idcards-print-area');
    if (!printableArea) return;

    let printSection = document.getElementById('print-section');
    if (!printSection) {
      printSection = document.createElement('div');
      printSection.id = 'print-section';
      document.body.appendChild(printSection);
    }

    printSection.innerHTML = printableArea.outerHTML;

    // Inject strict A4 sheet print styling
    let styleEl = document.getElementById('bulk-idcard-print-style');
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = 'bulk-idcard-print-style';
      document.head.appendChild(styleEl);
    }

    const layout = document.getElementById('bulk-idcard-layout-select')?.value || '4';
    styleEl.innerHTML = `
      @media print {
        @page {
          size: A4 portrait !important;
          margin: 6mm !important;
        }
        #print-section {
          display: block !important;
          width: 100% !important;
          padding: 0 !important;
          margin: 0 !important;
        }
        #print-section .bulk-a4-sheet-container {
          border: none !important;
          box-shadow: none !important;
          display: grid !important;
          grid-template-columns: repeat(2, 1fr) !important;
          gap: ${layout === '8' ? '8px' : '16px'} !important;
        }
        #print-section .bulk-card-item {
          border: 1px dashed #666666 !important;
          padding: 4px !important;
          page-break-inside: avoid !important;
          break-inside: avoid !important;
        }
      }
    `;

    window.print();

    const cleanup = () => {
      if (styleEl && styleEl.parentNode) {
        styleEl.parentNode.removeChild(styleEl);
      }
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
  },

  // Single ID Card Modal
  openIDCardModal(id) {
    const member = DataManager.getMemberById(id);
    if (!member) return;

    currentActiveMemberId = member.id;
    const statusInfo = getMemberStatusInfo(member.endingDate);

    const nameEl = document.getElementById('idcard-mem-name');
    if (nameEl) nameEl.textContent = member.name;

    const seatBadge = document.getElementById('idcard-seat-badge');
    if (seatBadge) seatBadge.textContent = `Seat: ${member.seatNo} (${member.shift || 'Full Day'})`;

    const idEl = document.getElementById('idcard-mem-id');
    if (idEl) idEl.textContent = 'PRL-' + (member.id ? member.id.slice(0, 6).toUpperCase() : '1001');

    const phoneEl = document.getElementById('idcard-mem-phone');
    if (phoneEl) phoneEl.textContent = member.contact || '-';

    const joinedEl = document.getElementById('idcard-mem-joined');
    if (joinedEl) joinedEl.textContent = member.joiningDate || '-';

    const validEl = document.getElementById('idcard-mem-valid');
    if (validEl) validEl.textContent = member.endingDate || '-';

    const statusEl = document.getElementById('idcard-mem-status');
    if (statusEl) {
      if (statusInfo.status === 'active') {
        statusEl.textContent = 'ACTIVE';
        statusEl.className = 'badge bg-success-subtle text-success fs-9';
      } else if (statusInfo.status === 'expiring') {
        statusEl.textContent = `EXPIRING (${statusInfo.daysLeft}d)`;
        statusEl.className = 'badge bg-warning-subtle text-warning-emphasis fs-9';
      } else {
        statusEl.textContent = 'EXPIRED';
        statusEl.className = 'badge bg-danger-subtle text-danger fs-9';
      }
    }

    // Photo avatar display
    const photoImg = document.getElementById('idcard-avatar-img');
    const placeholder = document.getElementById('idcard-avatar-placeholder');
    if (photoImg && placeholder) {
      if (member.photo) {
        photoImg.src = member.photo;
        photoImg.classList.remove('d-none');
        placeholder.classList.add('d-none');
      } else {
        photoImg.src = '';
        photoImg.classList.add('d-none');
        placeholder.classList.remove('d-none');
      }
    }

    // Render QR Code (compact 80x80)
    const qrContainer = document.getElementById('idcard-qr-container');
    if (qrContainer) {
      qrContainer.innerHTML = '';
      if (typeof QRCode !== 'undefined') {
        try {
          new QRCode(qrContainer, {
            text: `PRIME-LIB|ID:${member.id}|NAME:${member.name}|SEAT:${member.seatNo}|EXP:${member.endingDate}`,
            width: 80,
            height: 80,
            colorDark: '#1c1145',
            colorLight: '#ffffff',
            correctLevel: QRCode.CorrectLevel.M
          });
        } catch (err) {
          console.warn('QR Code generation error:', err);
        }
      }
    }

    if (idCardModalInstance) {
      idCardModalInstance.show();
    }
  },

  downloadIDCard() {
    const printableArea = document.getElementById('idcard-printable-area');
    if (!printableArea) return;

    const clone = printableArea.cloneNode(true);
    clone.querySelectorAll('.d-print-none').forEach(el => el.remove());

    const memName = (document.getElementById('idcard-mem-name').textContent || 'Member').trim().replace(/\s+/g, '_');
    const seatNo = (document.getElementById('idcard-seat-badge').textContent || 'Seat').replace(/[^a-zA-Z0-9_-]/g, '_');

    const tempContainer = document.createElement('div');
    tempContainer.style.position = 'fixed';
    tempContainer.style.left = '-9999px';
    tempContainer.style.top = '0';
    tempContainer.style.width = '320px';
    tempContainer.style.backgroundColor = '#ffffff';
    tempContainer.appendChild(clone);
    document.body.appendChild(tempContainer);

    const opt = {
      margin: [4, 4, 4, 4],
      filename: `Member_ID_${memName}_${seatNo}.pdf`,
      image: { type: 'jpeg', quality: 0.98 },
      html2canvas: { scale: 3, useCORS: true, backgroundColor: '#ffffff', logging: false },
      jsPDF: { unit: 'mm', format: [95, 145], orientation: 'portrait' }
    };

    showToast('Generating ID Card PDF download...', 'info');

    html2pdf().set(opt).from(clone).save().then(() => {
      if (document.body.contains(tempContainer)) document.body.removeChild(tempContainer);
      showToast('ID Card downloaded successfully!', 'success');
    }).catch(err => {
      if (document.body.contains(tempContainer)) document.body.removeChild(tempContainer);
      console.error('ID Card download error:', err);
      showToast('Error downloading ID Card.', 'danger');
    });
  },

  printIDCard() {
    const printableArea = document.getElementById('idcard-printable-area');
    if (!printableArea) return;

    let printSection = document.getElementById('print-section');
    if (!printSection) {
      printSection = document.createElement('div');
      printSection.id = 'print-section';
      document.body.appendChild(printSection);
    }

    const clone = printableArea.cloneNode(true);
    clone.querySelectorAll('.d-print-none').forEach(el => el.remove());
    printSection.innerHTML = clone.outerHTML;

    let styleEl = document.getElementById('idcard-print-single-page-style');
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = 'idcard-print-single-page-style';
      document.head.appendChild(styleEl);
    }
    styleEl.innerHTML = `
      @media print {
        @page {
          size: portrait !important;
          margin: 4mm auto !important;
        }
        html, body {
          height: 100% !important;
          max-height: 100vh !important;
          overflow: hidden !important;
        }
        #print-section {
          display: flex !important;
          justify-content: center !important;
          align-items: flex-start !important;
          width: 100% !important;
          height: auto !important;
          max-height: 100vh !important;
          overflow: hidden !important;
          page-break-after: avoid !important;
          page-break-inside: avoid !important;
          break-inside: avoid !important;
        }
        #print-section .member-idcard-box {
          width: 290px !important;
          max-height: 94vh !important;
          margin: 0 auto !important;
          box-shadow: none !important;
          border: 2px solid #1c1145 !important;
          page-break-inside: avoid !important;
          page-break-after: avoid !important;
          break-inside: avoid !important;
        }
      }
    `;

    document.body.classList.add('print-idcard-mode');
    window.print();

    const cleanup = () => {
      document.body.classList.remove('print-idcard-mode');
      if (styleEl && styleEl.parentNode) {
        styleEl.parentNode.removeChild(styleEl);
      }
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
  },

  confirmDelete(id) {
    const member = DataManager.getMemberById(id);
    if (!member) return;

    showConfirmModal(
      'Delete Member?',
      `Are you sure you want to remove <strong>${member.name}</strong> (Seat ${member.seatNo})? This action cannot be undone.`,
      'Delete Member',
      () => {
        DataManager.deleteMember(id);
        showToast(`Member ${member.name} removed successfully.`, 'info');
        this.renderTable();
        DashboardModule.init();
        SeatsModule.renderGrid();
        BillingModule.populateMemberSelect();
      }
    );
  }
};
